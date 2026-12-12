const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const vm = require("node:vm");
const test = require("node:test");
const { transformSync } = require("esbuild");

const projectRoot = path.resolve(__dirname, "..");
// Exercise the exact script sent to the HTML worker, without adding a public API.
const source = readFileSync(path.join(projectRoot, "src/http.ts"), "utf8");
const marker = "const INITIAL_HTML_WORKER_SCRIPT = ";
const start = source.indexOf(marker) + marker.length;
assert.ok(start >= marker.length);
const end = source.indexOf("\n`;", start) + 2;
assert.ok(end > start);
const workerScript = vm.runInNewContext(source.slice(start, end));

test("HTML worker keeps unrelated Node options and quoted paths intact", () => {
  const helper = source.slice(source.indexOf("function sanitizeInitialHtmlWorkerNodeOptions("), source.indexOf("function createInitialHtmlWorker("));
  const sanitize = vm.runInNewContext(transformSync(helper, { loader: "ts" }).code + "\nsanitizeInitialHtmlWorkerNodeOptions");
  const keep = '--conditions=react-server-extra -C custom --require "/app/my  modules/init.cjs" -r other-webframez-react/register --preserve-symlinks';

  assert.equal(sanitize(undefined), "");
  assert.equal(sanitize(keep), keep);
  assert.equal(sanitize(`--conditions react-server ${keep} -r @webtypen/webframez-react/register`), keep);
  assert.equal(sanitize(`-C react-server --require="/app/my modules/webframez-react/register.cjs" ${keep} --conditions="react-server"`), keep);
});

for (const options of [
  "--conditions react-server -r @webtypen/webframez-react/register",
  "--conditions=react-server --require=@webtypen/webframez-react/register",
  "-C react-server --require @webtypen/webframez-react/register",
]) {
  test(`HTML worker renders with NODE_OPTIONS=${options}`, () => {
    const probe = `
      const React = require("react");
      const { renderReactToHtml, disposeReactHtmlRenderer } = require("./dist/http.cjs");

      renderReactToHtml(React.createElement("b", null, "rendered"))
        .then(html => process.stdout.write(html))
        .finally(disposeReactHtmlRenderer);
    `;
    const result = spawnSync(process.execPath, ["-e", probe], {
      cwd: projectRoot,
      env: { ...process.env, NODE_ENV: "production", NODE_OPTIONS: options },
      encoding: "utf8",
      timeout: 15000,
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.equal(result.stdout, "<b>rendered</b>");
  });
}

for (const mode of ["development", "production"]) {
  test(`HTML worker resolves React DOM's private scheduler in ${mode}`, () => {
    // The app declares React DOM, but scheduler belongs to React DOM's own dependencies.
    const probe = `
      const assert = require("node:assert/strict");
      const appRequire = Module.createRequire(path.join(process.cwd(), "package.json"));
      const domRequire = Module.createRequire(appRequire.resolve("react-dom/package.json"));
      assert.ok(domRequire.resolve("scheduler"));
      assert.equal(typeof appRequire("react-dom/client").createRoot, "function");
      process.stdout.write("worker dependencies loaded");
      process.exit(0);
    `;
    const result = spawnSync(process.execPath, ["-e", workerScript + probe], {
      cwd: projectRoot,
      env: { ...process.env, NODE_ENV: mode, NODE_OPTIONS: "" },
      encoding: "utf8",
      timeout: 15000,
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.match(result.stdout, /worker dependencies loaded/);
  });
}
