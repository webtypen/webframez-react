const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const childProcess = require("node:child_process");
const { once } = require("node:events");
const { Readable } = require("node:stream");

if (!process.execArgv.includes("--conditions=react-server")) {
  test("React server runtime", () => {
    const child = childProcess.spawnSync(process.execPath, ["--conditions=react-server", "--test", __filename], {
      env: { ...process.env, NODE_ENV: "production", NODE_TEST_CONTEXT: undefined },
      timeout: 90000,
      encoding: "utf8",
    });
    assert.equal(child.status, 0, String(child.error ?? "") + child.stdout + child.stderr);
    assert.match(child.stdout, /runtime checks completed/);
  });
} else {
  const { createNodeRequestHandler } = require("../dist/http.cjs");
  const { createFromNodeStream } = require("react-server-dom-webpack/client.node");

  async function fixture(t, options = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "webframez-ssr-"));
    const pages = path.join(root, "pages");
    fs.mkdirSync(pages);
    fs.symlinkSync(path.resolve(__dirname, "../node_modules"), path.join(root, "node_modules"), "dir");
    const manifest = path.join(root, "react-client-manifest.json");
    fs.writeFileSync(manifest, "{}");
    const errors = [];
    const metrics = [];
    const handler = createNodeRequestHandler({
      distRootDir: root,
      onError: (error, ctx) => { errors.push(ctx.pathname); return true; },
      onTiming: metric => { metrics.push(metric); },
      ...options,
    });
    const server = http.createServer((req, res) => {
      handler(req, res).catch(error => {
        errors.push(String(error));
        res.statusCode = 500;
        res.end("Server failure");
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
      handler.dispose();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
      fs.rmSync(root, { force: true, recursive: true });
    });

    function page(name, source) {
      fs.mkdirSync(path.join(pages, name), { recursive: true });
      fs.writeFileSync(path.join(pages, name, "index.js"), 'const React = require("react");\n' + source);
    }

    return { page, manifest, handler, errors, metrics, base: "http://127.0.0.1:" + server.address().port };
  }

  function trackWorkers(t) {
    const spawn = childProcess.spawn;
    const children = [];
    const jobs = [];
    t.mock.method(childProcess, "spawn", (...args) => {
      const child = spawn(...args);
      children.push(child);
      const send = child.send.bind(child);
      child.send = (message, ...rest) => {
        if (message.type === "render-flight") jobs.push({ pid: child.pid, manifest: !!message.payload.moduleMap });
        return send(message, ...rest);
      };
      return child;
    });
    return { children, jobs };
  }

  test("bad HTML affects only its own job and workers receive a manifest once per generation", async t => {
    const { children, jobs } = trackWorkers(t);
    const { page, base, errors, metrics, manifest } = await fixture(t);
    page("", 'exports.default = () => "good";');
    page("bad", 'exports.default = () => React.createElement("img", null, "invalid");');
    assert.match(await (await fetch(base)).text(), /good/);
    const [bad, good] = await Promise.all([fetch(base + "/bad"), fetch(base)]);
    assert.equal(bad.status, 500);
    assert.equal(good.status, 200);
    assert.match(await good.text(), /good/);
    assert.deepEqual(errors, ["/bad"]);
    assert.equal(children.length, 1);
    assert.deepEqual(jobs.map(job => job.manifest), [true, false, false]);
    fs.writeFileSync(manifest, "{ }");
    assert.equal((await fetch(base)).status, 200);
    assert.equal(children.length, 2);
    assert.equal(jobs.at(-1).manifest, true);
    assert.deepEqual(new Set(metrics.map(m => m.phase)), new Set(["route", "data", "middleware", "flight", "html"]));
    assert.ok(metrics.every(m => m.durationMs >= 0));
  });

  test("binary Flight rows reach HTML and the hydration decoder byte for byte", async t => {
    const { page, base, errors } = await fixture(t);
    page("", 'exports.default = () => React.createElement("span", { "data-bytes": new Uint8Array([0, 128, 255, 42]) }, "hi");');
    const html = await (await fetch(base)).text();
    assert.match(html, /data-bytes="0,128,255,42"/);
    const initial = JSON.parse(html.match(/window\.__RSC_INITIAL_PAYLOAD = (.*?);<\/script>/)[1]);
    assert.ok(initial.startsWith("wfz:base64:"));
    const stream = Readable.from([Buffer.from(initial.slice("wfz:base64:".length), "base64")]);
    const payload = await createFromNodeStream(stream, { moduleMap: {}, serverModuleMap: null, moduleLoading: null });
    assert.deepEqual([...payload.model.props["data-bytes"]], [0, 128, 255, 42]);
    assert.deepEqual(errors, []);
  });

  test("only public pages can be prefetched and data stays request scoped", async t => {
    const { page, base } = await fixture(t);
    page("", 'exports.prefetch = true; exports.default = () => "public";');
    page("private", 'exports.default = () => { throw new Error("must not run"); };');
    page("memo", 'exports.default = async ctx => (await Promise.all([ctx.request.memo("k", () => ctx.cookies.user), ctx.request.memo("k", () => "wrong")])).join("-");');
    const intent = { "X-Webframez-Prefetch": "intent" };
    const accepted = await fetch(base + "/rsc?path=/", { headers: intent });
    assert.equal(accepted.headers.get("X-Webframez-Prefetch"), "public");
    for (const [pathname, headers] of [["/private", intent], ["/", { ...intent, cookie: "user=a" }], ["/", { ...intent, authorization: "none" }]]) {
      const refused = await fetch(base + "/rsc?path=" + pathname, { headers });
      assert.equal(refused.status, 204);
      assert.equal(refused.headers.has("X-Webframez-Prefetch"), false);
    }
    for (const user of ["a", "b"]) {
      const rsc = await fetch(base + "/rsc?path=/memo", { headers: { cookie: "user=" + user } });
      assert.ok((await rsc.text()).includes(user + "-" + user));
    }
  });

  test("Suspense shell is visible before server data resolves and a second worker serves parallel HTML", { timeout: 30000 }, async t => {
    const { children } = trackWorkers(t);
    const { page, base, errors } = await fixture(t, { streaming: true, ssrWorkers: 2 });
    let release;
    globalThis.webframezTestGate = new Promise(resolve => { release = resolve; });
    t.after(() => { release(); delete globalThis.webframezTestGate; });
    page("fast", 'exports.default = () => "parallel";');
    page("", `
      async function Slow() { await globalThis.webframezTestGate; return "slow-result"; }
      exports.default = () => React.createElement("div", null, "shell", React.createElement(React.Suspense, { fallback: "waiting" }, React.createElement(Slow)));
    `);
    const response = await fetch(base);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    while (!text.includes("waiting")) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += decoder.decode(chunk.value, { stream: true });
    }
    assert.match(text, /waiting/);
    assert.doesNotMatch(text, /slow-result/);
    assert.match(await (await fetch(base + "/fast")).text(), /parallel/);
    assert.equal(children.length, 2);
    release();
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += decoder.decode(chunk.value, { stream: true });
    }
    assert.match(text, /slow-result/);
    assert.match(text, /__RSC_INITIAL_PAYLOAD/);
    assert.deepEqual(errors, []);
  });

  test("client disconnect aborts data and prevents subsequent page work", { timeout: 15000 }, async t => {
    const { page, base, errors } = await fixture(t);
    let enter, exit;
    const started = new Promise(resolve => { enter = resolve; });
    const ended = new Promise(resolve => { exit = resolve; });
    globalThis.webframezTestAbort = { enter, exit, render: false };
    t.after(() => { delete globalThis.webframezTestAbort; });
    page("", `
      exports.Data = ({ request }) => new Promise(resolve => {
        globalThis.webframezTestAbort.enter();
        request.signal.addEventListener("abort", () => { globalThis.webframezTestAbort.exit(); resolve({}); });
      });
      exports.default = () => { globalThis.webframezTestAbort.render = true; return "late"; };
    `);
    const controller = new AbortController();
    const result = fetch(base, { signal: controller.signal }).catch(error => error.name);
    await started;
    controller.abort();
    await ended;
    assert.equal(await result, "AbortError");
    assert.equal(globalThis.webframezTestAbort.render, false);
    assert.deepEqual(errors, []);
  });

  test("a lost renderer is replaced once, with its own manifest", async t => {
    const { children, jobs } = trackWorkers(t);
    const { page, base, errors } = await fixture(t);
    page("", 'exports.default = () => "recovered";');
    assert.equal((await fetch(base)).status, 200);
    const lost = children[0];
    const original = lost.send.bind(lost);
    lost.send = (message, ...args) => {
      if (message.type !== "render-flight") return original(message, ...args);
      lost.kill();
      return false;
    };
    assert.match(await (await fetch(base)).text(), /recovered/);
    assert.equal(children.length, 2);
    assert.deepEqual(jobs.map(job => job.manifest), [true, true]);
    assert.deepEqual(errors, []);
  });

  test("mounts share shutdown listeners and disposing the last mount releases them", () => {
    const listeners = () => ["exit", "SIGINT", "SIGTERM"].map(signal => process.listenerCount(signal));
    const before = listeners();
    const handlers = Array.from({ length: 16 }, () => createNodeRequestHandler({ distRootDir: "." }));
    assert.deepEqual(listeners(), before.map(n => n + 1));
    for (const handler of handlers) handler.dispose();
    assert.deepEqual(listeners(), before);
  });

  test("runtime checks completed", () => {
    assert.throws(() => createNodeRequestHandler({ distRootDir: ".", ssrWorkers: 0 }), RangeError);
  });
}
