const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { transformSync } = require("esbuild");

// Use a controlled clock and transport to exercise the internal per-router cache.
const source = readFileSync(path.join(__dirname, "../src/client.tsx"), "utf8");
const start = source.indexOf("function navigationUrl(");
const end = source.indexOf("function createApp(", start);
const helpers = transformSync(source.slice(start, end), { loader: "ts" }).code;

function fixture() {
  const requests = [];
  const timers = new Map();
  let now = 0;
  const window = {
    location: new URL("https://example.test/shop/items?old=1"),
    setTimeout(callback, delay) {
      timers.set(callback, delay);
      return callback;
    },
    clearTimeout(callback) {
      timers.delete(callback);
    },
  };
  const context = {
    window, URL, AbortController,
    Date: { now: () => now },
    document: { querySelector: () => null },
    navigator: { connection: {} },
    BUILD_ID_HEADER: "x-webframez-react-build",
    getRuntimeBuildId: () => "build-a",
    resolveRscEndpoint: endpoint => endpoint,
    resolveRouteRequestPath: pathname => pathname.replace("/shop/", "/internal/"),
    createFromFetch: async response => (await response).json(),
    fetch(endpoint, options) {
      return new Promise((resolve, reject) => {
        requests.push({ endpoint, ...options, resolve, reject });
        options.signal.addEventListener("abort", () => reject(options.signal.reason));
      });
    },
  };
  const prefetch = vm.runInNewContext(helpers + '\ncreateIntentPrefetch("/shop/rsc")', context);
  return { context, prefetch, requests, timers, advance(milliseconds) { now += milliseconds; } };
}

function response({ status = 200, publicPage = true, build = "build-a", meta = [] } = {}) {
  return new Response(JSON.stringify({ version: 2, model: "public", head: { meta } }), {
    status,
    headers: {
      "Content-Type": "text/x-component; charset=utf-8",
      "X-Webframez-React-Build": build,
      ...(publicPage ? { "X-Webframez-Prefetch": "public" } : {}),
    },
  });
}

test("intent prefetch reuses one anonymous in-flight response once, including nested queries", async () => {
  const { prefetch, requests, timers } = fixture();
  prefetch.start("?next=/a?x=3#one");
  prefetch.start("/shop/items?next=/a?x=3#two");
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.equal(request.endpoint, "/shop/rsc?path=%2Finternal%2Fitems&search=%3Fnext%3D%2Fa%3Fx%3D3");
  assert.equal(request.credentials, "omit");
  assert.equal(request.mode, "same-origin");
  assert.equal(request.redirect, "error");
  assert.equal(request.headers["X-Webframez-Prefetch"], "intent");
  const signal = new AbortController().signal;
  const pending = prefetch.consume(request.endpoint, signal);
  request.resolve(response());
  assert.equal((await pending).model, "public");
  assert.equal(await prefetch.consume(request.endpoint, signal), null);
  assert.equal(request.signal.aborted, false, "remaining Suspense boundaries can still stream");
  assert.equal(timers.size, 0);
});

test("different targets, expiry, invalidation and superseding navigation cancel speculative requests", async () => {
  const { prefetch, requests, timers } = fixture();
  prefetch.start("/a");
  prefetch.start("/b");
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(timers.size, 1);
  const [[expire, delay]] = timers;
  assert.equal(delay, 5000);
  expire();
  assert.equal(requests[1].signal.aborted, true);
  prefetch.start("/c");
  prefetch.invalidate();
  assert.equal(requests[2].signal.aborted, true);
  prefetch.start("/d");
  const navigation = new AbortController();
  const pending = prefetch.consume(requests[3].endpoint, navigation.signal);
  navigation.abort();
  assert.equal(await pending, null);
  assert.equal(requests[3].signal.aborted, true);
  assert.equal(timers.size, 0);
});

test("skip fragments, external destinations, auth pages and data saver", () => {
  const { context, requests, prefetch } = fixture();
  for (const href of ["#part", "/shop/items?old=1#part", "https://other.test/", "mailto:a@example.test"]) {
    prefetch.start(href);
  }
  context.navigator.connection.saveData = true;
  prefetch.start("/a");
  context.navigator.connection.saveData = false;
  context.document.querySelector = () => ({});
  prefetch.start("/b");
  assert.equal(requests.length, 0);
});

test("rapid targeting is bounded even when requests are invalidated manually", () => {
  const { prefetch, requests, timers, advance } = fixture();
  for (let index = 0; index < 12; index += 1) {
    prefetch.start("/item/" + index);
    assert.ok(timers.size <= 1);
    assert.ok(requests.filter(request => !request.signal.aborted).length <= 1);
    if (index % 2) prefetch.invalidate();
  }
  assert.equal(requests.length, 4);
  advance(5000);
  prefetch.start("/new");
  assert.equal(requests.length, 5);
});

test("errors, changed identity, unapproved pages and stale builds fall back to normal navigation", async () => {
  for (const options of [{ status: 401 }, { status: 403 }, { status: 500 }, { publicPage: false }, { build: "build-b" }, { meta: [{ name: "webframez-auth" }] }, null]) {
    const { prefetch, requests } = fixture();
    prefetch.start("/denied");
    const [request] = requests;
    if (options) request.resolve(response(options));
    else request.reject(new Error("offline"));
    assert.equal(await prefetch.consume(request.endpoint, new AbortController().signal), null);
  }

  const { context, requests, prefetch } = fixture();
  prefetch.start("/public");
  requests[0].resolve(response());
  context.document.querySelector = () => ({});
  assert.equal(await prefetch.consume(requests[0].endpoint, new AbortController().signal), null);
});
