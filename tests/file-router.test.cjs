const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createFileRouter } = require("../dist/router.cjs");

function fixture(t) {
  const pagesDir = fs.mkdtempSync(path.join(os.tmpdir(), "webframez-routes-"));
  t.after(() => fs.rmSync(pagesDir, { recursive: true, force: true }));

  function page(route, code) {
    const dir = path.join(pagesDir, route);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.js"), code);
  }

  const router = createFileRouter({ pagesDir });
  return { pagesDir, page, router };
}

test("the file router reuses a versioned index with fresh middleware, data and params on every request", async t => {
  const { pagesDir, page, router } = fixture(t);
  fs.writeFileSync(path.join(pagesDir, "middlewares.js"), 'exports.middlewares = { "*": ctx => ({ user: ctx.cookies.user }) };');
  page("items/new", 'exports.default = () => "new item";');
  page("items/[id]", `
    exports.Data = ctx => ({ item: ctx.params.id });
    exports.default = ctx => ctx.data.user + ":" + ctx.data.item;
  `);
  page("items/[...path]", 'exports.default = ctx => ctx.params.path.join("|");');

  const readDir = t.mock.method(fs, "readdirSync");
  const scans = () => readDir.mock.calls.filter(call => call.arguments[0] === pagesDir).length;
  function resolve(pathname, user, routeVersion = "1") {
    return router.resolve({ pathname, routeVersion, cookies: { user }, searchParams: {} });
  }

  assert.equal((await resolve("/items/new", "a")).model, "new item");
  assert.equal((await resolve("/items/11", "a")).model, "a:11");
  assert.equal((await resolve("/items/22", "b")).model, "b:22");
  assert.equal((await resolve("/items/blue%20box/b", "b")).model, "blue box|b");
  assert.equal(scans(), 1);

  page("added", 'exports.default = () => "found";');
  assert.equal((await resolve("/added", "b", "2")).model, "found");
  assert.equal(scans(), 2);
});

test("unversioned routers discover new files during development", async t => {
  const { page, router } = fixture(t);
  const input = { pathname: "/live", searchParams: {} };
  assert.equal((await router.resolve(input)).statusCode, 404);
  page("live", 'exports.default = () => "new page";');
  assert.equal((await router.resolve(input)).model, "new page");
});

test("one module graph per build, including nested dependencies, with isolated requests", async t => {
  const { pagesDir, page, router } = fixture(t);
  const dependency = path.join(pagesDir, "value.js");
  fs.writeFileSync(dependency, 'module.exports = "v1";');
  fs.writeFileSync(path.join(pagesDir, "middlewares.js"), 'exports.middlewares = { "*": ctx => ({ user: ctx.cookies.user }) };');
  fs.writeFileSync(path.join(pagesDir, "layout.js"), 'exports.default = () => null;');
  page("", 'const version = require("./value"); let calls = 0; exports.default = ctx => [version, ++calls, ctx.data.user].join(":");');

  const resolve = (routeVersion, user) => router.resolve({ routeVersion, pathname: "/", cookies: { user }, searchParams: {} });
  const first = await resolve("1", "a");
  assert.equal(first.model, "v1:1:a");
  fs.writeFileSync(dependency, 'module.exports = "v2";');
  const current = require.cache[require.resolve(path.join(pagesDir, "index.js"))];
  for (let i = 2; i <= 1000; i++) {
    assert.equal((await resolve("1", i % 2 ? "a" : "b")).model, "v1:" + i + ":" + (i % 2 ? "a" : "b"));
  }
  assert.equal(require.cache[current.filename], current);
  assert.equal((await resolve("2", "b")).model, "v2:1:b");
  assert.notEqual(require.cache[current.filename], current);
  fs.writeFileSync(dependency, 'module.exports = "watch";');
  assert.equal((await resolve(undefined, "a")).model, "watch:1:a");
  fs.writeFileSync(dependency, 'module.exports = "watch2";');
  assert.equal((await resolve(undefined, "b")).model, "watch2:1:b");
});

test("repeated search params keep order including inherited property names", () => {
  const { parseSearchParams } = require("../dist/router.cjs");
  const values = parseSearchParams(new URLSearchParams("a=1&a=2&__proto__=x&constructor=y&a=3"));
  assert.deepEqual(values, { a: ["1", "2", "3"], ["__proto__"]: "x", constructor: "y" });
});
