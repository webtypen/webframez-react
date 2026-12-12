var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// node_modules/@webtypen/webframez-core/dist/routing.js
var require_routing = __commonJS({
  "node_modules/@webtypen/webframez-core/dist/routing.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.appRelativePath = exports2.appPath = exports2.getBasename = exports2.normalizeBasename = void 0;
    function normalizeBasename2(value) {
      if (value == null || value === "" || value === "/")
        return "";
      if (typeof value !== "string")
        throw new Error("Router basename must be a string.");
      const base = value.trim().replace(/\/+$/, "");
      if (!base && value.trim().length <= 1)
        return "";
      if (!/^\/(?:[A-Za-z0-9_~-]+(?:\.[A-Za-z0-9_~-]+)*)(?:\/[A-Za-z0-9_~-]+(?:\.[A-Za-z0-9_~-]+)*)*$/.test(base)) {
        throw new Error("Router basename must be empty or an absolute path such as /my-app.");
      }
      return base;
    }
    exports2.normalizeBasename = normalizeBasename2;
    function getBasename2() {
      var _a, _b, _c, _d;
      const runtime = globalThis;
      return (_d = (_c = (_b = (_a = runtime.__WEBFRAMEZ_ROUTING_CONTEXT__) === null || _a === void 0 ? void 0 : _a.getStore()) !== null && _b !== void 0 ? _b : runtime.__RSC_BASENAME) !== null && _c !== void 0 ? _c : runtime.__WEBFRAMEZ_ROUTER_BASENAME__) !== null && _d !== void 0 ? _d : "";
    }
    exports2.getBasename = getBasename2;
    function appPath2(value, basename = getBasename2()) {
      const base = normalizeBasename2(basename);
      if (!base || !value.startsWith("/") || value.startsWith("//") || hasBasename(value, base))
        return value;
      return base + value;
    }
    exports2.appPath = appPath2;
    function appRelativePath2(value, basename = getBasename2()) {
      const base = normalizeBasename2(basename);
      if (!base || !hasBasename(value, base))
        return value;
      const relative = value.slice(base.length);
      return !relative || relative.startsWith("?") || relative.startsWith("#") ? "/" + relative : relative;
    }
    exports2.appRelativePath = appRelativePath2;
    function hasBasename(value, base) {
      return value === base || value.startsWith(base + "/") || value.startsWith(base + "?") || value.startsWith(base + "#");
    }
  }
});

// node_modules/@webtypen/webframez-core/routing.js
var require_routing2 = __commonJS({
  "node_modules/@webtypen/webframez-core/routing.js"(exports2, module2) {
    module2.exports = require_routing();
  }
});

// src/index.ts
var src_exports = {};
__export(src_exports, {
  RouteChildren: () => RouteChildren,
  clearRegisteredReactBuildTargets: () => clearRegisteredReactBuildTargets,
  createFileRouter: () => createFileRouter,
  createHTMLShell: () => createHTMLShell,
  createNodeRequestHandler: () => createNodeRequestHandler,
  createRSCHandler: () => createRSCHandler,
  disposeReactHtmlRenderer: () => disposeReactHtmlRenderer,
  getAuth: () => getAuth,
  getRegisteredReactBuildTargets: () => getRegisteredReactBuildTargets,
  initWebframezReact: () => initWebframezReact,
  parseSearchParams: () => parseSearchParams,
  renderHeadToString: () => renderHeadToString,
  renderReactToHtml: () => renderReactToHtml,
  resolveWebframezReactRouteOptions: () => resolveWebframezReactRouteOptions,
  sendRSC: () => sendRSC,
  setupWebframezCoreReactRoute: () => setupWebframezCoreReactRoute
});
module.exports = __toCommonJS(src_exports);

// src/server.ts
var import_node_buffer = require("node:buffer");
var import_node_stream = require("node:stream");
var import_server = require("react-server-dom-webpack/server");
function defaultOnError(err) {
  console.error("[webframez-react] RSC render error", err);
}
function createHTMLShell(options = {}) {
  const { start, end } = createShellParts(options);
  return start + (options.rootHtml ?? "") + end;
}
function createShellParts(options) {
  const {
    title = "RSC App",
    rscEndpoint = "/rsc",
    clientScriptUrl = "/client.js",
    buildId = "",
    headTags = "",
    bodyClassName = "",
    bodyStartHtml = "",
    bodyEndHtml = "",
    initialFlightData = "",
    basename = "",
    routeBasePath = "",
    liveReloadPath,
    liveReloadServerId
  } = options;
  const escapedInitialFlightData = initialFlightData ? JSON.stringify(initialFlightData).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029") : '""';
  const liveReloadScript = liveReloadPath && liveReloadServerId ? `<script>
(() => {
  const endpoint = ${JSON.stringify(liveReloadPath)};
  let currentServerId = ${JSON.stringify(liveReloadServerId)};

  const connect = () => {
    const source = new EventSource(endpoint);

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const nextServerId =
          data && typeof data.serverId === "string" ? data.serverId : "";

        if (nextServerId && nextServerId !== currentServerId) {
          currentServerId = nextServerId;
          window.location.reload();
        }
      } catch {
        // Ignore malformed payloads in dev mode.
      }
    };

    source.onerror = () => {
      source.close();
      setTimeout(connect, 350);
    };
  };

  connect();
})();
</script>` : "";
  const start = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    ${headTags}
  </head>
  <body${bodyClassName ? ` class="${bodyClassName.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"` : ""}>
    ${bodyStartHtml}
    <div id="root">`;
  const end = `</div>
    ${bodyEndHtml}
    <script>window.__RSC_ENDPOINT = "${rscEndpoint}";</script>
    <script>window.__RSC_BASENAME = "${basename}";</script>
    <script>window.__RSC_ROUTE_BASE_PATH = "${routeBasePath}";</script>
    <script>window.__WEBFRAMEZ_REACT_BUILD_ID = "${buildId}";</script>
    <script>window.__RSC_INITIAL_PAYLOAD = ${escapedInitialFlightData};</script>
    <script type="module" src="${clientScriptUrl}"></script>
    ${liveReloadScript}
  </body>
</html>`;
  return { start, end };
}
function encodeInitialFlight(bytes) {
  return (0, import_node_buffer.isUtf8)(bytes) ? bytes.toString("utf8") : "wfz:base64:" + bytes.toString("base64");
}
function renderFlight(payload, options = {}) {
  const { moduleMap = {}, onError = defaultOnError, signal, onChunk } = options;
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const chunks = [];
    const output = new import_node_stream.Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk);
        onChunk?.(chunk);
        callback();
      }
    });
    const stream = (0, import_server.renderToPipeableStream)(payload, moduleMap, {
      onError: (error) => {
        if (!signal?.aborted)
          onError(error);
      }
    });
    const abort = () => {
      reject(signal?.reason);
      stream.abort(signal?.reason);
      output.destroy();
    };
    signal?.addEventListener("abort", abort, { once: true });
    output.on("close", () => signal?.removeEventListener("abort", abort));
    output.on("error", reject);
    output.on("finish", () => resolve(Buffer.concat(chunks)));
    stream.pipe(output);
  });
}
function sendRSC(res, model, options = {}) {
  const {
    moduleMap = {},
    onError = defaultOnError,
    statusCode = 200,
    contentType = "text/x-component"
  } = options;
  res.statusCode = statusCode;
  res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  const stream = (0, import_server.renderToPipeableStream)(model, moduleMap, {
    onError: (error) => {
      if (!res.destroyed)
        onError(error);
    }
  });
  res.once("close", () => {
    if (!res.writableFinished)
      stream.abort();
  });
  stream.pipe(res);
  return stream;
}
function createRSCHandler(options) {
  const {
    rscPath = "/rsc",
    getModel,
    moduleMap = {},
    onError = defaultOnError
  } = options;
  if (typeof getModel !== "function") {
    throw new Error("createRSCHandler requires a getModel(req) function");
  }
  return async function rscHandler(req, res) {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname !== rscPath) {
      return false;
    }
    try {
      const model = await getModel(req);
      sendRSC(res, model, { moduleMap, onError });
      return true;
    } catch (err) {
      onError(err);
      res.statusCode = 500;
      res.setHeader("Content-Type", "text/plain");
      res.end("RSC render error");
      return true;
    }
  };
}

// src/report-error.ts
var reported = /* @__PURE__ */ new WeakMap();
async function reportRouteError(error, context, hook) {
  const request = context.request || context;
  let seen = reported.get(request);
  if (!seen)
    reported.set(request, seen = /* @__PURE__ */ new Set());
  if (seen.has(error))
    return;
  seen.add(error);
  try {
    if (await hook?.(error, context) === true)
      return;
  } catch (hookError) {
    console.error("[webframez-react] Error hook failed", hookError);
  }
  try {
    const { ErrorHandler } = await import("@webtypen/webframez-core");
    if (ErrorHandler?.report) {
      await ErrorHandler.report(error, { scope: "controller", source: "webframez-react.render", controller: { routePath: context.pathname.split(/[?#]/)[0] } });
      return;
    }
  } catch (reportError) {
    console.error("[webframez-react] Could not report render error", reportError);
  }
  console.error("[webframez-react] Render failed", error);
}

// src/timing.ts
async function measure(hook, phase, work) {
  if (!hook)
    return work();
  const start = performance.now();
  try {
    return await work();
  } finally {
    try {
      const notified = hook({ phase, durationMs: performance.now() - start });
      if (notified)
        void Promise.resolve(notified).catch(() => {
        });
    } catch {
    }
  }
}

// src/file-router.tsx
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_module = __toESM(require("node:module"), 1);
var import_node_path = __toESM(require("node:path"), 1);

// src/head.ts
var ABSOLUTE_ASSET_URL_PATTERN = /^(?:[a-zA-Z][a-zA-Z\d+\-.]*:|\/\/|#)/;
function normalizeHeadBasename(value) {
  if (typeof value !== "string") {
    return void 0;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }
  return trimmed.replace(/\/+$/, "");
}
function resolveHeadAssetUrl(assetUrl, basename) {
  const normalizedAssetUrl = assetUrl.trim();
  const normalizedBasename = normalizeHeadBasename(basename);
  if (!normalizedAssetUrl || !normalizedBasename) {
    return normalizedAssetUrl;
  }
  if (ABSOLUTE_ASSET_URL_PATTERN.test(normalizedAssetUrl)) {
    return normalizedAssetUrl;
  }
  if (normalizedAssetUrl.startsWith("/")) {
    return normalizedAssetUrl;
  }
  if (normalizedBasename !== "/" && (normalizedAssetUrl === normalizedBasename || normalizedAssetUrl.startsWith(`${normalizedBasename}/`))) {
    return normalizedAssetUrl;
  }
  if (normalizedBasename === "/") {
    return normalizedAssetUrl.startsWith("/") ? normalizedAssetUrl : `/${normalizedAssetUrl}`;
  }
  if (normalizedAssetUrl.startsWith("/")) {
    return `${normalizedBasename}${normalizedAssetUrl}`;
  }
  return `${normalizedBasename}/${normalizedAssetUrl}`;
}
function normalizeHeadConfig(head, inheritedBasename) {
  if (!head) {
    return void 0;
  }
  const effectiveBasename = normalizeHeadBasename(head.basename) ?? normalizeHeadBasename(inheritedBasename);
  const normalizedRouteBasePath = normalizeHeadBasename(head.routeBasePath);
  const normalizedTransportBasePath = normalizeHeadBasename(
    head.transportBasePath
  );
  const normalizedHead = {
    ...head,
    ...effectiveBasename !== void 0 ? { basename: effectiveBasename } : {},
    ...normalizedRouteBasePath !== void 0 ? { routeBasePath: normalizedRouteBasePath } : {},
    ...normalizedTransportBasePath !== void 0 ? { transportBasePath: normalizedTransportBasePath } : {}
  };
  if (normalizedHead.favicon) {
    normalizedHead.favicon = resolveHeadAssetUrl(
      normalizedHead.favicon,
      effectiveBasename
    );
  }
  if (normalizedHead.links) {
    normalizedHead.links = normalizedHead.links.map((link) => ({
      ...link,
      href: resolveHeadAssetUrl(link.href, effectiveBasename)
    }));
  }
  if (normalizedHead.scripts) {
    normalizedHead.scripts = normalizedHead.scripts.map((script) => ({
      ...script,
      ...script.src ? { src: resolveHeadAssetUrl(script.src, effectiveBasename) } : {}
    }));
  }
  return normalizedHead;
}

// src/router-runtime.tsx
var import_react = __toESM(require("react"), 1);
var ROUTE_CHILDREN_TAG = "webframez-route-children";
var ROUTE_CHILDREN_SENTINEL = "__webframezRouteChildren";
var ROUTE_CHILDREN_DISPLAY_NAME = "WebframezRouteChildren";
var ROUTE_CHILDREN_SLOT_SENTINEL = "__webframezRouteChildrenSlot";
var ROUTE_CHILDREN_SLOT_DISPLAY_NAME = "WebframezRouteChildrenSlot";
var RouteChildrenImpl = () => import_react.default.createElement(ROUTE_CHILDREN_TAG);
RouteChildrenImpl.displayName = ROUTE_CHILDREN_DISPLAY_NAME;
RouteChildrenImpl[ROUTE_CHILDREN_SENTINEL] = true;
var RouteChildren = RouteChildrenImpl;
function isRouteChildrenType(type) {
  if (type === ROUTE_CHILDREN_TAG || type === RouteChildren) {
    return true;
  }
  if (!type || typeof type !== "function" && typeof type !== "object") {
    return false;
  }
  try {
    const candidate = type;
    return candidate[ROUTE_CHILDREN_SENTINEL] === true || candidate.displayName === ROUTE_CHILDREN_DISPLAY_NAME || candidate.name === "RouteChildren";
  } catch {
    return false;
  }
}
function isRouteChildrenSlotType(type) {
  if (!type || typeof type !== "function" && typeof type !== "object") {
    return false;
  }
  try {
    const candidate = type;
    return candidate[ROUTE_CHILDREN_SLOT_SENTINEL] === true || candidate.displayName === ROUTE_CHILDREN_SLOT_DISPLAY_NAME || candidate.name === "RouteChildrenSlot";
  } catch {
    return false;
  }
}
function isReactElementLike(node) {
  if (!node || typeof node !== "object") {
    return false;
  }
  try {
    return "type" in node && "props" in node;
  } catch {
    return false;
  }
}
function injectRouteChildren(node, routeChildren) {
  if (node === null || node === void 0 || typeof node === "boolean") {
    return node;
  }
  if (Array.isArray(node)) {
    let changed = false;
    const next = node.map((child) => {
      const injected = injectRouteChildren(child, routeChildren);
      if (injected !== child) {
        changed = true;
      }
      return injected;
    });
    return changed ? next : node;
  }
  if (isReactElementLike(node) && (isRouteChildrenType(node.type) || isRouteChildrenSlotType(node.type))) {
    return routeChildren;
  }
  const isValidElement = import_react.default.isValidElement(node);
  if (!isValidElement && !isReactElementLike(node)) {
    return node;
  }
  if (isValidElement && (isRouteChildrenType(node.type) || isRouteChildrenSlotType(node.type))) {
    return routeChildren;
  }
  const props = node.props ?? {};
  if (!("children" in props)) {
    return node;
  }
  const nextChildren = injectRouteChildren(props.children, routeChildren);
  if (nextChildren === props.children) {
    return node;
  }
  if (isValidElement) {
    if (Array.isArray(nextChildren)) {
      return import_react.default.cloneElement(node, void 0, ...nextChildren);
    }
    return import_react.default.cloneElement(node, void 0, nextChildren);
  }
  const elementLike = node;
  const nextProps = {
    ...elementLike.props ?? {},
    children: nextChildren,
    ...elementLike.key !== void 0 && elementLike.key !== null ? { key: elementLike.key } : {}
  };
  return import_react.default.createElement(elementLike.type, nextProps);
}

// src/file-router.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var FORCED_PACKAGE_REQUESTS = [
  "@webtypen/webframez-core",
  "@webtypen/webframez-react",
  "react",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom",
  "react-dom/client",
  "react-dom/server",
  "react-dom/server.node",
  "react-server-dom-webpack",
  "react-server-dom-webpack/server",
  "react-server-dom-webpack/client",
  "react-server-dom-webpack/client.node"
];
var forcedPackageResolutionInstalled = false;
function normalizePathname(pathname) {
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}
function splitSegments(pathname) {
  const normalized = normalizePathname(pathname);
  if (normalized === "/") {
    return [];
  }
  return normalized.slice(1).split("/").filter(Boolean);
}
function walkFiles(dir) {
  if (!import_node_fs.default.existsSync(dir)) {
    return [];
  }
  const result = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    for (const entry of import_node_fs.default.readdirSync(current, { withFileTypes: true })) {
      const fullPath = import_node_path.default.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name === "index.js") {
        result.push(fullPath);
      }
    }
  }
  return result;
}
function readSearchParams(urlSearchParams) {
  const output = {};
  for (const [key, value] of urlSearchParams) {
    if (!Object.hasOwn(output, key)) {
      Object.defineProperty(output, key, { value, enumerable: true, writable: true, configurable: true });
    } else {
      const current = output[key];
      if (Array.isArray(current))
        current.push(value);
      else
        output[key] = [current, value];
    }
  }
  return output;
}
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");
}
var MANAGED_HEAD_ATTR = "data-webframez-head";
function createManagedAttributes() {
  return `${MANAGED_HEAD_ATTR}="true"`;
}
function shouldForcePackageResolution(request) {
  return FORCED_PACKAGE_REQUESTS.some(
    (candidate) => request === candidate || request.startsWith(`${candidate}/`)
  );
}
function installForcedPackageResolution() {
  if (forcedPackageResolutionInstalled) {
    return;
  }
  const moduleWithPrivateResolver = import_node_module.default;
  const originalResolveFilename = moduleWithPrivateResolver._resolveFilename;
  const rootParent = {
    id: "__webframez_react_runtime__",
    filename: import_node_path.default.join(process.cwd(), "__webframez_react_runtime__.js"),
    path: process.cwd(),
    paths: moduleWithPrivateResolver._nodeModulePaths(process.cwd())
  };
  moduleWithPrivateResolver._resolveFilename = function patchedResolveFilename(request, parent, isMain, options) {
    if (typeof request === "string" && shouldForcePackageResolution(request)) {
      try {
        return originalResolveFilename.call(this, request, rootParent, false, options);
      } catch {
      }
    }
    return originalResolveFilename.call(this, request, parent, isMain, options);
  };
  forcedPackageResolutionInstalled = true;
}
function toRouteEntry(pagesDir, filePath) {
  const normalized = filePath.replace(/\\/g, "/");
  if (!normalized.endsWith("/index.js")) {
    return null;
  }
  const relativeDir = import_node_path.default.dirname(import_node_path.default.relative(pagesDir, filePath)).replace(/\\/g, "/");
  const segments = relativeDir === "." ? [] : relativeDir.split("/").filter(Boolean);
  const staticCount = segments.filter((segment) => !segment.startsWith("[")).length;
  const catchAllCount = segments.filter(
    (segment) => segment.startsWith("[...") && segment.endsWith("]")
  ).length;
  return {
    filePath,
    segments,
    staticCount,
    catchAllCount
  };
}
function matchRoute(entry, targetSegments) {
  const params = {};
  for (let index = 0; index < entry.segments.length; index += 1) {
    const routeSegment = entry.segments[index];
    const isCatchAll = routeSegment.startsWith("[...") && routeSegment.endsWith("]");
    if (isCatchAll) {
      const paramName = routeSegment.slice(4, -1);
      if (!paramName || index !== entry.segments.length - 1) {
        return null;
      }
      const restSegments = targetSegments.slice(index);
      if (restSegments.length === 0) {
        return null;
      }
      params[paramName] = restSegments.map((segment) => decodeURIComponent(segment));
      return params;
    }
    const targetSegment = targetSegments[index];
    if (typeof targetSegment !== "string") {
      return null;
    }
    if (routeSegment.startsWith("[") && routeSegment.endsWith("]")) {
      const paramName = routeSegment.slice(1, -1);
      if (!paramName) {
        return null;
      }
      params[paramName] = decodeURIComponent(targetSegment);
      continue;
    }
    if (routeSegment !== targetSegment) {
      return null;
    }
  }
  if (entry.segments.length !== targetSegments.length) {
    return null;
  }
  return params;
}
function mergeHead(...configs) {
  const merged = {
    meta: [],
    links: [],
    scripts: [],
    html: []
  };
  for (const candidate of configs) {
    const config = normalizeHeadConfig(candidate, merged.basename);
    if (!config) {
      continue;
    }
    const hasOwn = (key) => Object.prototype.hasOwnProperty.call(config, key);
    if (config.title) {
      merged.title = config.title;
    }
    if (config.description) {
      merged.description = config.description;
    }
    if (hasOwn("bodyClassName")) {
      merged.bodyClassName = config.bodyClassName;
    }
    if (hasOwn("basename")) {
      merged.basename = config.basename;
    }
    if (hasOwn("routeBasePath")) {
      merged.routeBasePath = config.routeBasePath;
    }
    if (hasOwn("transportBasePath")) {
      merged.transportBasePath = config.transportBasePath;
    }
    if (config.favicon) {
      merged.favicon = config.favicon;
    }
    if (config.meta) {
      merged.meta?.push(...config.meta);
    }
    if (config.links) {
      merged.links?.push(...config.links);
    }
    if (config.scripts) {
      merged.scripts?.push(...config.scripts);
    }
    if (config.html) {
      merged.html?.push(...Array.isArray(config.html) ? config.html : [config.html]);
    }
    if (config.bodyStartHtml) {
      merged.bodyStartHtml = [merged.bodyStartHtml, config.bodyStartHtml].filter(Boolean).join("\n");
    }
    if (config.bodyEndHtml) {
      merged.bodyEndHtml = [merged.bodyEndHtml, config.bodyEndHtml].filter(Boolean).join("\n");
    }
  }
  return merged;
}
function renderGenericAttributes(entry, excluded = []) {
  return Object.entries(entry).filter(
    ([key, value]) => !excluded.includes(key) && value !== void 0 && value !== null && value !== false
  ).map(
    ([key, value]) => value === true ? key : `${key}="${escapeHtml(String(value))}"`
  ).join(" ");
}
function renderHeadToString(head) {
  const normalizedHead = normalizeHeadConfig(head) ?? head;
  const tags = [];
  if (normalizedHead.description) {
    tags.push(
      `<meta ${createManagedAttributes()} name="description" content="${escapeHtml(normalizedHead.description)}" />`
    );
  }
  if (normalizedHead.favicon) {
    tags.push(
      `<link ${createManagedAttributes()} rel="icon" href="${escapeHtml(normalizedHead.favicon)}" />`
    );
  }
  for (const meta of normalizedHead.meta ?? []) {
    const attrs = Object.entries(meta).filter(([, value]) => Boolean(value)).map(([key, value]) => `${key}="${escapeHtml(String(value))}"`).join(" ");
    tags.push(`<meta ${createManagedAttributes()} ${attrs} />`);
  }
  for (const link of normalizedHead.links ?? []) {
    const attrs = Object.entries(link).filter(([, value]) => Boolean(value)).map(([key, value]) => `${key}="${escapeHtml(String(value))}"`).join(" ");
    tags.push(`<link ${createManagedAttributes()} ${attrs} />`);
  }
  for (const script of normalizedHead.scripts ?? []) {
    if (script.html) {
      tags.push(script.html);
      continue;
    }
    const attrs = renderGenericAttributes(script, [
      "content",
      "html"
    ]);
    const content = script.content ? String(script.content) : "";
    tags.push(`<script ${createManagedAttributes()} ${attrs}>${content}</script>`);
  }
  for (const html of normalizedHead.html ?? []) {
    if (typeof html === "string" && html.trim() !== "") {
      tags.push(html);
    }
  }
  return tags.join("\n");
}
function createPageLoader(pagesDir) {
  const parent = import_node_path.default.resolve(pagesDir, "__webframez_pages__.cjs");
  const load = import_node_module.default.createRequire(parent);
  const loaded = /* @__PURE__ */ new Map();
  const files = /* @__PURE__ */ new Map();
  const root = (import_node_fs.default.existsSync(pagesDir) ? import_node_fs.default.realpathSync(pagesDir) : import_node_path.default.resolve(pagesDir)) + import_node_path.default.sep;
  function exists(filename) {
    if (!files.has(filename))
      files.set(filename, import_node_fs.default.existsSync(filename));
    return files.get(filename);
  }
  function resolveModule(filename) {
    if (!loaded.has(filename))
      loaded.set(filename, load(import_node_path.default.resolve(filename)));
    return loaded.get(filename);
  }
  function invalidate() {
    const seen = /* @__PURE__ */ new Set();
    function visit(entry) {
      if (!entry || seen.has(entry) || !entry.filename.startsWith(root))
        return;
      seen.add(entry);
      for (const child of entry.children)
        visit(child);
      if (load.cache[entry.filename] === entry)
        delete load.cache[entry.filename];
    }
    for (const filename of loaded.keys()) {
      const relative = import_node_path.default.relative(pagesDir, filename);
      visit(load.cache[import_node_path.default.join(root, relative)] ?? load.cache[import_node_path.default.resolve(filename)]);
    }
    loaded.clear();
  }
  return { resolveModule, invalidate, exists };
}
async function resolveHead(candidate, context) {
  if (!candidate.Head) {
    return void 0;
  }
  return candidate.Head(context);
}
async function resolvePageData(candidate, context) {
  if (!candidate.Data) {
    return void 0;
  }
  return candidate.Data(context);
}
function findBestMatch(entries, pathname) {
  const targetSegments = splitSegments(pathname);
  for (const entry of entries) {
    const params = matchRoute(entry, targetSegments);
    if (params) {
      return { entry, params };
    }
  }
  return null;
}
function normalizeAbortStatus(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 404;
  }
  const normalized = Math.trunc(value);
  if (normalized < 100 || normalized > 599) {
    return 404;
  }
  return normalized;
}
function createAbort(options) {
  return {
    __webframezRouteAbort: true,
    statusCode: normalizeAbortStatus(options?.status),
    message: options?.message?.trim() || "Page not found",
    payload: options?.payload
  };
}
function isRouteAbort(value) {
  if (!value || typeof value !== "object") {
    return false;
  }
  try {
    return value.__webframezRouteAbort === true;
  } catch {
    return false;
  }
}
function createFileRouter(options) {
  installForcedPackageResolution();
  const pagesDir = options.pagesDir;
  const onData = options.onData;
  const layoutPath = import_node_path.default.join(pagesDir, "layout.js");
  const errorPath = import_node_path.default.join(pagesDir, "errors.js");
  const middlewaresPath = import_node_path.default.join(pagesDir, "middlewares.js");
  let loader = createPageLoader(pagesDir);
  let routeIndex;
  function buildRouteEntries(version) {
    if (version !== void 0 && routeIndex?.version === version) {
      return routeIndex.entries;
    }
    if (routeIndex) {
      loader.invalidate();
      loader = createPageLoader(pagesDir);
    }
    const files = walkFiles(pagesDir);
    const entries = files.map((filePath) => toRouteEntry(pagesDir, filePath)).filter((entry) => entry !== null).sort((a, b) => {
      if (b.staticCount !== a.staticCount) {
        return b.staticCount - a.staticCount;
      }
      if (a.catchAllCount !== b.catchAllCount) {
        return a.catchAllCount - b.catchAllCount;
      }
      return b.segments.length - a.segments.length;
    });
    routeIndex = { version, entries };
    return entries;
  }
  async function renderError(context, statusCode, message, payload) {
    const errorProps = {
      ...context,
      statusCode,
      message,
      payload
    };
    const layoutModule = loader.exists(layoutPath) ? loader.resolveModule(layoutPath) : null;
    if (!loader.exists(errorPath)) {
      const fallback = /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", { style: { fontFamily: "system-ui, sans-serif", padding: 24 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", { children: statusCode }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: message })
      ] });
      return {
        statusCode,
        model: fallback,
        head: {
          title: `${statusCode} - ${message}`
        },
        context: errorProps
      };
    }
    const errorModule = loader.resolveModule(errorPath);
    const errorNode = await errorModule.default(errorProps);
    const layoutHead = layoutModule ? await resolveHead(layoutModule, context) : void 0;
    const errorHead = await resolveHead(errorModule, errorProps);
    const layoutNode = layoutModule ? await layoutModule.default(context) : null;
    const model = layoutNode ? injectRouteChildren(layoutNode, errorNode) : errorNode;
    const contextModel = layoutNode ? injectRouteChildren(layoutNode, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RouteChildren, {})) : void 0;
    return {
      statusCode,
      model,
      contextModel,
      pageModel: errorNode,
      head: mergeHead(layoutHead, errorHead),
      context: errorProps
    };
  }
  function normalizeMiddlewareNames(config) {
    if (!config) {
      return [];
    }
    return Array.isArray(config) ? config : [config];
  }
  function isPlainObject(value) {
    if (!value || typeof value !== "object") {
      return false;
    }
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }
  function mergeRouteData(currentData, nextData) {
    if (typeof nextData === "undefined") {
      return currentData;
    }
    if (isPlainObject(currentData) && isPlainObject(nextData)) {
      return {
        ...currentData,
        ...nextData
      };
    }
    return nextData;
  }
  async function resolveMiddlewares(config, context) {
    const middlewareNames = normalizeMiddlewareNames(config);
    const requiresNamedMiddleware = middlewareNames.length > 0;
    if (!loader.exists(middlewaresPath)) {
      if (!requiresNamedMiddleware) {
        return context;
      }
      throw createAbort({
        status: 500,
        message: `Invalid middleware '${middlewareNames[0]}'`
      });
    }
    const middlewareModule = loader.resolveModule(
      middlewaresPath
    );
    const registry = middlewareModule.middlewares;
    if (!registry) {
      if (!requiresNamedMiddleware) {
        return context;
      }
      throw createAbort({
        status: 500,
        message: `Invalid middleware '${middlewareNames[0]}'`
      });
    }
    const orderedMiddlewareNames = typeof registry["*"] === "function" ? ["*", ...middlewareNames] : middlewareNames;
    if (orderedMiddlewareNames.length === 0) {
      return context;
    }
    let nextContext = context;
    for (const middlewareName of orderedMiddlewareNames) {
      const middleware = registry[middlewareName];
      if (typeof middleware !== "function") {
        throw createAbort({
          status: 500,
          message: `Invalid middleware '${middlewareName}'`
        });
      }
      nextContext.request.signal?.throwIfAborted();
      const middlewareData = await middleware(nextContext);
      nextContext = {
        ...nextContext,
        data: mergeRouteData(nextContext.data, middlewareData)
      };
    }
    return nextContext;
  }
  async function resolve(input) {
    const pathname = normalizePathname(input.pathname);
    const contextBase = {
      pathname,
      params: {},
      searchParams: input.searchParams,
      cookies: input.cookies ?? {},
      request: input.request ?? {
        host: null,
        pathname,
        originalPathname: pathname,
        headers: {}
      },
      abort: (options2) => {
        throw createAbort(options2);
      }
    };
    let activeContext = contextBase;
    try {
      const entries = buildRouteEntries(input.routeVersion);
      const match = findBestMatch(entries, pathname);
      if (!match) {
        if (input.prefetch)
          return { statusCode: 204, model: null, head: {}, context: contextBase };
        return renderError(contextBase, 404, "Page not found");
      }
      const context = {
        ...contextBase,
        params: match.params
      };
      activeContext = context;
      const pageModule = loader.resolveModule(match.entry.filePath);
      if (input.prefetch && pageModule.prefetch !== true) {
        return { statusCode: 204, model: null, head: {}, context };
      }
      const layoutModule = loader.exists(layoutPath) ? loader.resolveModule(layoutPath) : null;
      const middlewareContext = await measure(options.onTiming, "middleware", () => resolveMiddlewares(pageModule.middlewares, context));
      activeContext = middlewareContext;
      context.request.signal?.throwIfAborted();
      const pageData = await measure(options.onTiming, "data", () => resolvePageData(pageModule, middlewareContext));
      context.request.signal?.throwIfAborted();
      const pageContext = {
        ...middlewareContext,
        data: mergeRouteData(middlewareContext.data, pageData)
      };
      activeContext = pageContext;
      const onDataResult = typeof onData === "function" ? await onData(pageContext) : void 0;
      const eventContext = {
        ...pageContext,
        data: mergeRouteData(pageContext.data, onDataResult)
      };
      activeContext = eventContext;
      context.request.signal?.throwIfAborted();
      const pageNode = await pageModule.default(eventContext);
      context.request.signal?.throwIfAborted();
      const layoutHead = layoutModule ? await resolveHead(layoutModule, eventContext) : void 0;
      const pageHead = await resolveHead(pageModule, eventContext);
      const layoutNode = layoutModule ? await layoutModule.default(eventContext) : null;
      const model = layoutNode ? injectRouteChildren(layoutNode, pageNode) : pageNode;
      const contextModel = layoutNode ? injectRouteChildren(layoutNode, /* @__PURE__ */ (0, import_jsx_runtime.jsx)(RouteChildren, {})) : void 0;
      return {
        statusCode: 200,
        model,
        contextModel,
        pageModel: pageNode,
        head: mergeHead(layoutHead, pageHead),
        context: eventContext
      };
    } catch (error) {
      activeContext.request.signal?.throwIfAborted();
      if (isRouteAbort(error)) {
        return renderError(activeContext, error.statusCode, error.message, error.payload);
      }
      await reportRouteError(error, activeContext, options.onError);
      return renderError(activeContext, 500, "Internal server error");
    }
  }
  return {
    resolve,
    resolveError: renderError,
    readSearchParams
  };
}
function parseSearchParams(query) {
  return readSearchParams(query);
}

// src/http.ts
var import_react2 = __toESM(require("react"), 1);
var import_auth = require("@webtypen/webframez-react/auth");
var import_node_async_hooks = require("node:async_hooks");
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var import_node_url = require("node:url");
var import_node_child_process = require("node:child_process");
var import_node_zlib = require("node:zlib");
var import_node_util = require("node:util");
var import_node_events = require("node:events");
var compressBrotli = (0, import_node_util.promisify)(import_node_zlib.brotliCompress);
var compressGzip = (0, import_node_util.promisify)(import_node_zlib.gzip);
function attachResolvedContextToCoreRequest(req, context) {
  if (!context) {
    return;
  }
  const coreRequest = req.__webframezCoreRequest;
  if (!coreRequest) {
    return;
  }
  const data = context.data && typeof context.data === "object" ? context.data : void 0;
  const env = data?.env;
  const website = data?.website;
  coreRequest.__webframezReactContext = {
    pathname: context.pathname,
    params: context.params,
    request: context.request,
    data: data ? {
      env,
      website,
      is_env_website_request: data.is_env_website_request,
      is_website_domain_request: data.is_website_domain_request,
      website_base_path: data.website_base_path,
      website_route_base_path: data.website_route_base_path,
      website_transport_base_path: data.website_transport_base_path
    } : void 0
  };
  if (!coreRequest.env && env) {
    coreRequest.env = env;
  }
  if (!coreRequest.website && website) {
    coreRequest.website = website;
  }
}
function createInitialHtmlErrorMarkup(message) {
  return `<main style="font-family:system-ui,sans-serif;padding:24px"><h1 style="margin:0 0 12px">500</h1><p style="margin:0">${message}</p></main>`;
}
function createClientAssetVersion(distRootDir) {
  try {
    const stat = import_node_fs2.default.statSync(import_node_path2.default.join(distRootDir, "client.js"));
    return `${Math.floor(stat.mtimeMs)}-${stat.size}`;
  } catch {
    return "";
  }
}
function createBuildId(distRootDir, manifestPath) {
  const clientVersion = createClientAssetVersion(distRootDir);
  try {
    const stat = import_node_fs2.default.statSync(manifestPath);
    return `${clientVersion}:${Math.floor(stat.mtimeMs)}-${stat.size}`;
  } catch {
    return clientVersion;
  }
}
function appendAssetVersion(url, version) {
  if (!version) {
    return url;
  }
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${encodeURIComponent(version)}`;
}
function isWithinDirectory(filePath, directory) {
  return filePath === directory || filePath.startsWith(`${directory}${import_node_path2.default.sep}`);
}
function isCompressibleAsset(ext) {
  return [".js", ".mjs", ".json", ".css", ".svg", ".txt", ".html"].includes(ext);
}
function isHashedAssetPath(filePath) {
  return /-[a-f0-9]{12,}\.[cm]?js$/i.test(import_node_path2.default.basename(filePath));
}
function setAssetContentType(res, ext) {
  if (ext === ".js" || ext === ".mjs") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  } else if (ext === ".json") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
  } else if (ext === ".css") {
    res.setHeader("Content-Type", "text/css; charset=utf-8");
  } else if (ext === ".svg") {
    res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  }
}
function getPreferredContentEncoding(req, ext, fileSize) {
  if (!isCompressibleAsset(ext) || fileSize < 1024) {
    return "";
  }
  const qualities = /* @__PURE__ */ new Map();
  for (const entry of String(req.headers["accept-encoding"] || "").toLowerCase().split(",")) {
    const [name, ...parameters] = entry.trim().split(";");
    if (!name)
      continue;
    const qualityParameter = parameters.find((parameter) => /^\s*q\s*=/.test(parameter));
    const quality = qualityParameter === void 0 ? 1 : Number(qualityParameter.split("=")[1].trim());
    qualities.set(name, Number.isFinite(quality) && quality >= 0 && quality <= 1 ? quality : 0);
  }
  const brotliQuality = qualities.get("br") ?? qualities.get("*") ?? 0;
  const gzipQuality = qualities.get("gzip") ?? qualities.get("*") ?? 0;
  if (brotliQuality > 0 && brotliQuality >= gzipQuality)
    return "br";
  if (gzipQuality > 0)
    return "gzip";
  return "";
}
async function sendTextResponse(req, res, body, options) {
  const bodyBuffer = Buffer.from(body);
  const contentEncoding = options.compress === false ? "" : getPreferredContentEncoding(req, ".html", bodyBuffer.length);
  const output = contentEncoding === "br" ? await compressBrotli(bodyBuffer, { params: { [import_node_zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }) : contentEncoding === "gzip" ? await compressGzip(bodyBuffer) : bodyBuffer;
  if (res.destroyed)
    return;
  res.statusCode = options.statusCode ?? 200;
  res.setHeader("Content-Type", options.contentType);
  if (options.cacheControl) {
    res.setHeader("Cache-Control", options.cacheControl);
  }
  res.setHeader("Vary", "Accept-Encoding");
  if (contentEncoding) {
    res.setHeader("Content-Encoding", contentEncoding);
  }
  res.end(output);
}
var INITIAL_HTML_WORKER_SCRIPT = `
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { Readable, Writable, PassThrough } = require("node:stream");
const reactServerDomClientNode = require("react-server-dom-webpack/client.node");

const originalResolveFilename = Module._resolveFilename;
const rootParent = {
  id: "__webframez_react_worker__",
  filename: path.join(process.cwd(), "__webframez_react_worker__.js"),
  path: process.cwd(),
  paths: Module._nodeModulePaths(process.cwd()),
};
// Transitive dependencies (e.g. scheduler) must resolve from their importer.
const forcedPackageRequests = [
  "@webtypen/webframez-core",
  "@webtypen/webframez-react",
  "react",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "react-dom",
  "react-dom/client",
  "react-dom/server",
  "react-dom/server.node",
  "react-server-dom-webpack",
  "react-server-dom-webpack/server",
  "react-server-dom-webpack/client",
  "react-server-dom-webpack/client.node",
];

function shouldForcePackageResolution(request) {
  return forcedPackageRequests.some((candidate) =>
    request === candidate || request.startsWith(candidate + "/")
  );
}

Module._resolveFilename = function(request, parent, isMain, options) {
  if (typeof request === "string" && shouldForcePackageResolution(request)) {
    return originalResolveFilename.call(this, request, rootParent, false, options);
  }
  return originalResolveFilename.call(this, request, parent, isMain, options);
};

const reactDomPkg = require.resolve("react-dom/package.json", {
  paths: [process.cwd()]
});
const reactDomServer = require(path.join(path.dirname(reactDomPkg), "server.node.js"));
const React = require("react");
globalThis.__webpack_chunk_load__ = function __webframezNoopChunkLoad() {
  return Promise.resolve();
};
function normalizeWebframezRequireCandidate(candidate) {
  const stagingMarker = path.join(".webframez-build", "");
  const runtimeMarkers = [path.join("app", ""), path.join("modules", "")];
  const stagingIndex = candidate.indexOf(stagingMarker);
  if (stagingIndex >= 0 || candidate.startsWith("./build/")) {
    for (const runtimeMarker of runtimeMarkers) {
      const markerIndex = candidate.indexOf(runtimeMarker, Math.max(0, stagingIndex));
      if (markerIndex < 0) {
        continue;
      }

      const relativeRuntimePath = candidate.slice(markerIndex);
      const runtimeCandidates = [
        path.resolve(process.cwd(), relativeRuntimePath),
        path.resolve(process.cwd(), "build", relativeRuntimePath)
      ];
      const cwdParts = process.cwd().split(path.sep);
      const buildsIndex = cwdParts.lastIndexOf("builds");
      if (buildsIndex > 0) {
        const projectRoot = cwdParts.slice(0, buildsIndex).join(path.sep) || path.sep;
        runtimeCandidates.push(path.resolve(projectRoot, "build", relativeRuntimePath));
      }

      const runtimeCandidate = runtimeCandidates.find((candidatePath) => fs.existsSync(candidatePath));
      if (runtimeCandidate) {
        return runtimeCandidate;
      }
    }
  }

  // Resolve framework references against this deployment, including manifests
  // produced in a different pnpm workspace or on a different operating system.
  const portableCandidate = candidate.split(String.fromCharCode(92)).join("/");
  const frameworkDistDir = "node_modules/@webtypen/webframez-react/dist/";
  for (const moduleName of ["navigation", "route-slot"]) {
    if (portableCandidate.endsWith(frameworkDistDir + moduleName + ".js") ||
        portableCandidate.endsWith(frameworkDistDir + moduleName + ".cjs")) {
      return require.resolve("@webtypen/webframez-react/" + moduleName, { paths: [process.cwd()] });
    }
  }
  return candidate;
}

globalThis.__webpack_require__ = function __webframezNodeRequire(id) {
  if (typeof id !== "string") {
    return require(id);
  }

  const directRequireTarget = normalizeWebframezRequireCandidate(id);
  if (directRequireTarget !== id) {
    return require(directRequireTarget);
  }

  if (id.startsWith("./")) {
    const relativeId = id.slice(2);
    const candidates = [
      path.resolve(process.cwd(), relativeId),
      path.resolve(process.cwd(), "..", relativeId)
    ];
    for (const candidate of candidates) {
      const requireTarget = normalizeWebframezRequireCandidate(candidate);
      try {
        return require(requireTarget);
      } catch (error) {
        const missingCandidate =
          error &&
          error.code === "MODULE_NOT_FOUND" &&
          typeof error.message === "string" &&
          (error.message.includes("'" + candidate + "'") ||
            error.message.includes("'" + requireTarget + "'"));
        if (!missingCandidate) {
          throw error;
        }
      }
    }
  }

  return require(id);
};

const jobs = new Map();
let manifest;
const routingContext = globalThis.__WEBFRAMEZ_ROUTING_CONTEXT__ ??=
  new (require("node:async_hooks").AsyncLocalStorage)();

function renderHtml(model, job) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const output = new Writable({
      write(chunk, encoding, done) {
        if (!job.streaming) {
          chunks.push(chunk);
          done();
          return;
        }
        // Only one unacknowledged HTML chunk per job, even for slow clients.
        job.ack = done;
        process.send({ id: job.id, chunk }, error => {
          if (error) output.destroy(error);
        });
      }
    });
    job.output = output;
    output.on("finish", () => resolve(job.streaming ? "" : Buffer.concat(chunks).toString("utf8")));
    output.on("error", reject);
    const pipe = () => job.stream.pipe(output);
    job.stream = reactDomServer.renderToPipeableStream(model, {
      onShellReady: job.streaming ? pipe : undefined,
      onAllReady: job.streaming ? undefined : pipe,
      onShellError: reject,
      onError: reject
    });
  });
}

async function render(job, moduleMap) {
  const consumer = { moduleMap, serverModuleMap: null, moduleLoading: null };
  const payload = typeof reactServerDomClientNode.createFromNodeStream === "function"
    ? await reactServerDomClientNode.createFromNodeStream(job.input, consumer)
    : await reactServerDomClientNode.createFromReadableStream(Readable.toWeb(job.input), { serverConsumerManifest: consumer });
  if (!jobs.has(job.id)) return;
  const model = payload && typeof payload === "object" && "model" in payload ? payload.model : payload;
  const basename = typeof payload?.head?.basename === "string" ? payload.head.basename : "";
  // The client reserves slot 1 for the loader. Match that shape for useId.
  return routingContext.run(basename, () => renderHtml(React.createElement(React.Fragment, null, null, model), job));
}

function finish(job, reply) {
  if (!jobs.delete(job.id)) return;
  if (!reply?.ok) {
    job.input.destroy();
    job.stream?.abort();
    job.output?.destroy();
    job.ack?.();
  }
  if (reply && process.connected) process.send({ id: job.id, ...reply });
}

process.on("message", message => {
  const { id, type } = message;
  if (type !== "render-flight") {
    const job = jobs.get(id);
    if (!job) return;
    if (type === "cancel") finish(job);
    if (type === "flight-chunk") job.input.write(message.chunk);
    if (type === "flight-end") job.input.end();
    if (type === "ack") {
      const ack = job.ack;
      job.ack = undefined;
      ack?.();
    }
    return;
  }

  const { moduleMap, flightData } = message.payload;
  if (moduleMap) manifest = moduleMap;
  const job = { id, streaming: flightData === undefined, input: flightData === undefined ? new PassThrough() : Readable.from([flightData]) };
  jobs.set(id, job);
  render(job, manifest).then(
    html => finish(job, { ok: true, html }),
    error => finish(job, { ok: false, error: error?.stack || String(error) }),
  );
});
`;
function normalizeBasePath(basePath) {
  if (!basePath || basePath === "/") {
    return "";
  }
  const withLeadingSlash = basePath.startsWith("/") ? basePath : `/${basePath}`;
  return withLeadingSlash.endsWith("/") ? withLeadingSlash.slice(0, -1) : withLeadingSlash;
}
function normalizeRequestHostValue(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const firstValue = trimmed.split(",")[0]?.trim() || "";
  if (!firstValue) {
    return null;
  }
  if (firstValue.startsWith("[")) {
    const closingIndex = firstValue.indexOf("]");
    if (closingIndex > 0) {
      return firstValue.slice(1, closingIndex).toLowerCase();
    }
  }
  return firstValue.replace(/:\d+$/, "").toLowerCase();
}
function getRequestHost(req) {
  const candidates = [
    req.headers["x-forwarded-host"],
    req.headers["x-original-host"],
    req.headers.host
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      for (const singleValue of candidate) {
        if (typeof singleValue !== "string") {
          continue;
        }
        const normalized2 = normalizeRequestHostValue(singleValue);
        if (normalized2) {
          return normalized2;
        }
      }
      continue;
    }
    if (typeof candidate !== "string") {
      continue;
    }
    const normalized = normalizeRequestHostValue(candidate);
    if (normalized) {
      return normalized;
    }
  }
  return null;
}
async function resolveAuthScope(resolver) {
  if (typeof resolver === "string") {
    const { Auth } = await import("@webtypen/webframez-core");
    return Auth.scope(resolver);
  }
  return typeof resolver === "function" ? resolver() : resolver;
}
async function createRouteRequestContext(req, pathname, originalPathname, authResolver, response, signal) {
  const context = {
    host: getRequestHost(req),
    pathname,
    originalPathname,
    headers: req.headers
  };
  const coreRequest = req.__webframezCoreRequest;
  let request = coreRequest;
  if (!request && authResolver) {
    const { Request } = await import("@webtypen/webframez-core");
    request = Object.assign(new Request(), { method: req.method || "GET", headers: req.headers });
  }
  const auth = await resolveAuthScope(authResolver);
  if (auth && request) {
    const { Response } = await import("@webtypen/webframez-core");
    await auth.resolve(request, response ? new Response().setServerResponse(response) : void 0);
  }
  signal?.throwIfAborted();
  const values = /* @__PURE__ */ new Map();
  function memo(key, load) {
    signal?.throwIfAborted();
    if (typeof request?.memo === "function")
      return request.memo(key, load);
    if (!values.has(key)) {
      const result = Promise.resolve().then(load);
      values.set(key, result);
      result.catch(() => values.delete(key));
    }
    return values.get(key);
  }
  Object.defineProperties(context, {
    signal: { value: signal, enumerable: false },
    memo: { value: memo, enumerable: false },
    req: { value: request, enumerable: false },
    auth: { get: () => request?.auth ?? null, enumerable: false }
  });
  if (auth)
    Object.defineProperty(context, "authClient", { value: auth.browserConfiguration, enumerable: false });
  return context;
}
async function wrapAuthModel(model, context, authResolver) {
  if (!authResolver || model === void 0)
    return model;
  const auth = await resolveAuthScope(authResolver);
  const snapshot = auth.snapshot(context.request.auth);
  const session = snapshot?.session;
  const boundary = session ? JSON.stringify([session.issuer, session.subject, session.environment, session.scope]) : "anonymous";
  return import_react2.default.createElement(import_auth.AuthProvider, { key: boundary, auth: snapshot, children: model });
}
function stripBasePath(pathname, basePath) {
  if (!basePath) {
    return pathname;
  }
  if (pathname === basePath) {
    return "/";
  }
  if (pathname.startsWith(`${basePath}/`)) {
    return pathname.slice(basePath.length) || "/";
  }
  return pathname;
}
function normalizeRuntimeBasePath(value) {
  if (typeof value !== "string") {
    return void 0;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }
  return trimmed.replace(/\/+$/, "");
}
function joinRuntimeBasePath(basePath, pathname) {
  const normalizedPath = !pathname || pathname === "/" ? "/" : pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (!basePath) {
    return normalizedPath;
  }
  return normalizedPath === "/" ? basePath : `${basePath}${normalizedPath}`;
}
function joinRuntimeAssetPath(basePath, pathname) {
  const normalizedBasePath = normalizeRuntimeBasePath(basePath) ?? "";
  const normalizedPath = !pathname || pathname === "/" ? "/" : pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (normalizedBasePath && (normalizedPath === normalizedBasePath || normalizedPath.startsWith(`${normalizedBasePath}/`))) {
    return normalizedPath;
  }
  return joinRuntimeBasePath(normalizedBasePath, normalizedPath);
}
function sanitizeInitialHtmlWorkerNodeOptions(rawNodeOptions) {
  const tokens = rawNodeOptions?.match(/(?:[^\s"]|"(?:\\.|[^"\\])*")+/g) ?? [];
  const kept = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const option = /^(--conditions|-C|--require|-r)(?:=(.*))?$/.exec(tokens[index].replaceAll('"', ""));
    if (option) {
      const [, flag, inlineValue] = option;
      const value = inlineValue ?? tokens[index + 1]?.replaceAll('"', "");
      const serverOnly = flag === "--conditions" || flag === "-C" ? value === "react-server" : /(?:^|[\\/])webframez-react[\\/]register(?:\.cjs)?$/.test(value ?? "");
      if (serverOnly) {
        if (inlineValue === void 0)
          index += 1;
        continue;
      }
    }
    kept.push(tokens[index]);
  }
  return kept.join(" ");
}
function createInitialHtmlWorker(version) {
  const child = (0, import_node_child_process.spawn)(process.execPath, ["-e", INITIAL_HTML_WORKER_SCRIPT], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_OPTIONS: sanitizeInitialHtmlWorkerNodeOptions(process.env.NODE_OPTIONS) },
    stdio: ["ignore", "ignore", "pipe", "ipc"],
    serialization: "advanced"
  });
  let nextId = 0;
  let draining = false;
  let closed = false;
  let stderr = "";
  const pending = /* @__PURE__ */ new Map();
  function close(error) {
    if (closed)
      return;
    closed = true;
    for (const job of pending.values())
      job.finish(error);
    if (!child.killed && child.exitCode === null)
      child.kill();
  }
  function send(message) {
    if (closed)
      return;
    try {
      child.send(message, (error) => {
        if (error)
          close(new WorkerDisconnected(error.message));
      });
    } catch (error) {
      close(new WorkerDisconnected(String(error)));
    }
  }
  child.stderr?.on("data", (chunk) => {
    stderr = (stderr + chunk.toString("utf8")).slice(-8192);
  });
  child.on("error", (error) => close(new WorkerDisconnected(error.message)));
  child.on("exit", (code, signal) => close(new WorkerDisconnected("HTML worker exited (" + (signal ?? code) + ") " + stderr)));
  child.on("disconnect", () => close(new WorkerDisconnected("HTML worker disconnected")));
  child.on("message", (message) => {
    const job = pending.get(message.id);
    if (!job)
      return;
    if ("chunk" in message) {
      job.write(message.chunk).then(() => {
        if (pending.has(message.id))
          send({ id: message.id, type: "ack" });
      }, (error) => job.finish(error));
    } else if (message.ok) {
      job.finish(void 0, message.html);
    } else {
      job.finish(new Error(message.error));
    }
  });
  function render(payload, produce) {
    const id = ++nextId;
    const { signal, onChunk, flightData } = payload;
    const cancel = () => pending.get(id)?.finish(signal?.reason ?? new Error("Render cancelled"));
    const result = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pending.get(id)?.finish(new Error("Initial HTML worker timed out"));
        retire();
      }, 1e4);
      function finish(error, html) {
        if (!pending.delete(id))
          return;
        clearTimeout(timeout);
        signal?.removeEventListener("abort", cancel);
        if (error) {
          send({ type: "cancel", id });
          reject(error);
        } else {
          resolve(html ?? "");
        }
        if (draining && !pending.size)
          close(new Error("HTML worker retired"));
      }
      pending.set(id, { finish, write: onChunk });
      signal?.addEventListener("abort", cancel, { once: true });
      send({ id, type: "render-flight", payload: { flightData, moduleMap: id === 1 ? payload.moduleMap : void 0 } });
    });
    if (!produce)
      return result;
    const input = produce((chunk) => {
      if (pending.has(id))
        send({ type: "flight-chunk", id, chunk });
    }).then(() => {
      if (pending.has(id))
        send({ type: "flight-end", id });
    }, (error) => pending.get(id)?.finish(error));
    return Promise.all([result, input]).then(([html]) => html);
  }
  function retire() {
    draining = true;
    if (!pending.size)
      close(new Error("HTML worker retired"));
  }
  return {
    version,
    render,
    retire,
    close,
    get available() {
      return !closed && !draining;
    },
    get active() {
      return pending.size;
    }
  };
}
var WorkerDisconnected = class extends Error {
};
function createHtmlPool(size = 1) {
  if (!Number.isInteger(size) || size < 1 || size > 32) {
    throw new RangeError("ssrWorkers must be an integer from 1 to 32");
  }
  const workers = /* @__PURE__ */ new Set();
  let disposed = false;
  function acquire(version) {
    if (disposed)
      throw new Error("HTML renderer disposed");
    let best;
    let count = 0;
    for (const worker of workers) {
      if (!worker.available || worker.version !== version) {
        worker.retire();
        if (!worker.active)
          workers.delete(worker);
        continue;
      }
      count++;
      if (!best || worker.active < best.active)
        best = worker;
    }
    if (best && (!best.active || count >= size))
      return best;
    const next = createInitialHtmlWorker(version);
    workers.add(next);
    return next;
  }
  return {
    async renderFromFlightData(payload, produce) {
      payload.signal?.throwIfAborted();
      try {
        return await acquire(payload.version).render(payload, produce);
      } catch (error) {
        if (produce || !(error instanceof WorkerDisconnected))
          throw error;
        payload.signal?.throwIfAborted();
        return acquire(payload.version).render(payload);
      }
    },
    dispose() {
      disposed = true;
      for (const worker of workers)
        worker.close(new Error("Initial HTML worker disposed"));
      workers.clear();
    }
  };
}
var routingRuntime = globalThis;
var basenameContext = routingRuntime.__WEBFRAMEZ_ROUTING_CONTEXT__ ??= new import_node_async_hooks.AsyncLocalStorage();
function withRequestBasename(basename, fn) {
  return basenameContext.run(basename, fn);
}
function parseCookies(rawCookieHeader) {
  const raw = Array.isArray(rawCookieHeader) ? rawCookieHeader.join("; ") : rawCookieHeader ?? "";
  const output = {};
  if (!raw || raw.trim() === "") {
    return output;
  }
  for (const pair of raw.split(";")) {
    const part = pair.trim();
    if (!part) {
      continue;
    }
    const eqIndex = part.indexOf("=");
    const name = eqIndex >= 0 ? part.slice(0, eqIndex).trim() : part.trim();
    const value = eqIndex >= 0 ? part.slice(eqIndex + 1).trim() : "";
    if (!name) {
      continue;
    }
    output[name] = decodeURIComponent(value);
  }
  return output;
}
function normalizeClientManifest(manifest, options) {
  const normalized = { ...manifest };
  const candidateNodeModulesDirs = /* @__PURE__ */ new Set([
    import_node_path2.default.resolve(options.cwd, "node_modules"),
    import_node_path2.default.resolve(options.distRootDir, "..", "..", "node_modules")
  ]);
  const addAlias = (aliasKey, value) => {
    if (!(aliasKey in normalized)) {
      normalized[aliasKey] = value;
    }
  };
  for (const [key, value] of Object.entries(manifest)) {
    const hashIndex = key.indexOf("#");
    const moduleKey = hashIndex < 0 ? key : key.slice(0, hashIndex);
    const exportSuffix = hashIndex < 0 ? "" : key.slice(hashIndex);
    if (!import_node_path2.default.isAbsolute(moduleKey) && !moduleKey.includes(":") && !moduleKey.startsWith("file://")) {
      const runtimePaths = [import_node_path2.default.resolve(options.cwd, moduleKey)];
      if (options.pagesDir) {
        const pageMarker = import_node_path2.default.relative(options.cwd, options.pagesDir).split(import_node_path2.default.sep).join("/") + "/";
        const pageIndex = moduleKey.indexOf(pageMarker);
        if (pageIndex >= 0 && !pageMarker.startsWith("../")) {
          runtimePaths.push(import_node_path2.default.resolve(options.pagesDir, moduleKey.slice(pageIndex + pageMarker.length)));
        }
      }
      const allowedRoots = [options.distRootDir, ...options.pagesDir ? [options.pagesDir] : [], ...candidateNodeModulesDirs];
      for (const runtimePath of runtimePaths) {
        const insideArtifact = allowedRoots.some((root) => {
          const relative = import_node_path2.default.relative(import_node_path2.default.resolve(root), runtimePath);
          return relative !== "" && relative !== ".." && !relative.startsWith(`..${import_node_path2.default.sep}`) && !import_node_path2.default.isAbsolute(relative);
        });
        if (insideArtifact) {
          addAlias(`${runtimePath}${exportSuffix}`, value);
          addAlias(`${(0, import_node_url.pathToFileURL)(runtimePath).href}${exportSuffix}`, value);
        }
      }
    }
    if (!key.startsWith("file://")) {
      continue;
    }
    let absolutePath = "";
    try {
      absolutePath = (0, import_node_url.fileURLToPath)(moduleKey);
    } catch {
      continue;
    }
    const marker = `${import_node_path2.default.sep}node_modules${import_node_path2.default.sep}`;
    const markerIndex = absolutePath.lastIndexOf(marker);
    if (markerIndex < 0) {
      continue;
    }
    const relativeModulePath = absolutePath.slice(markerIndex + marker.length);
    const relativeModulePathPosix = relativeModulePath.split(import_node_path2.default.sep).join("/");
    addAlias(`./node_modules/${relativeModulePathPosix}${exportSuffix}`, value);
    addAlias(`node_modules/${relativeModulePathPosix}${exportSuffix}`, value);
    addAlias(`${absolutePath}${exportSuffix}`, value);
    for (const nodeModulesDir of candidateNodeModulesDirs) {
      const aliasPath = import_node_path2.default.join(nodeModulesDir, relativeModulePath);
      addAlias(`${aliasPath}${exportSuffix}`, value);
      addAlias(`${(0, import_node_url.pathToFileURL)(aliasPath).href}${exportSuffix}`, value);
    }
  }
  return normalized;
}
function createServerConsumerManifest(manifest) {
  const consumerManifest = {};
  const normalizeWorkerModuleId = (requestKey, rawModuleId) => {
    if (typeof rawModuleId === "string" && rawModuleId.trim() !== "") {
      const isStagingModuleId = rawModuleId.startsWith("./.webframez-build/") || rawModuleId.includes(`${import_node_path2.default.sep}.webframez-build${import_node_path2.default.sep}`);
      const isRuntimeBuildKey = requestKey.startsWith("file://") || requestKey.startsWith("/") && requestKey.includes(`${import_node_path2.default.sep}build${import_node_path2.default.sep}app${import_node_path2.default.sep}`);
      if (isStagingModuleId && isRuntimeBuildKey) {
        if (requestKey.startsWith("file://")) {
          try {
            return (0, import_node_url.fileURLToPath)(requestKey);
          } catch {
            return rawModuleId;
          }
        }
        return requestKey;
      }
      return rawModuleId;
    }
    if (typeof rawModuleId !== "number" || !Number.isFinite(rawModuleId)) {
      return null;
    }
    if (!requestKey || requestKey.trim() === "") {
      return String(rawModuleId);
    }
    if (requestKey.startsWith("file://")) {
      try {
        return (0, import_node_url.fileURLToPath)(requestKey);
      } catch {
        return String(rawModuleId);
      }
    }
    if (requestKey.startsWith("/")) {
      return requestKey;
    }
    if (requestKey.startsWith("./")) {
      return requestKey;
    }
    if (requestKey.startsWith("node_modules/") || requestKey.startsWith("build/")) {
      return `./${requestKey}`;
    }
    return requestKey;
  };
  const addReference = (lookupKey, exportName, reference) => {
    if (!lookupKey || lookupKey.trim() === "") {
      return;
    }
    const normalizedExportName = exportName || "*";
    consumerManifest[lookupKey] ??= {};
    if (normalizedExportName in consumerManifest[lookupKey]) {
      return;
    }
    consumerManifest[lookupKey][normalizedExportName] = reference;
  };
  for (const [key, value] of Object.entries(manifest)) {
    if (!value || typeof value !== "object") {
      continue;
    }
    const entry = value;
    const workerModuleId = normalizeWorkerModuleId(key, entry.id);
    if (!workerModuleId) {
      continue;
    }
    const reference = {
      id: workerModuleId,
      chunks: Array.isArray(entry.chunks) ? entry.chunks : [],
      name: entry.name ?? "*",
      ...entry.async ? { async: entry.async } : {}
    };
    const hashIndex = key.lastIndexOf("#");
    const keyWithoutExport = hashIndex > -1 ? key.slice(0, hashIndex) : key;
    const keyExportName = hashIndex > -1 ? key.slice(hashIndex + 1) : "";
    const manifestExportName = typeof entry.name === "string" && entry.name !== "*" ? entry.name : "";
    const exportNames = new Set(
      [keyExportName, manifestExportName].filter((name) => name.trim() !== "")
    );
    addReference(
      key,
      "*",
      keyExportName ? { ...reference, name: keyExportName } : reference
    );
    addReference(keyWithoutExport, "*", reference);
    for (const exportName of exportNames) {
      const exportReference = {
        ...reference,
        name: exportName
      };
      addReference(keyWithoutExport, exportName, exportReference);
      addReference(key, "*", exportReference);
    }
    if (typeof entry.id === "number" && Number.isFinite(entry.id)) {
      addReference(String(entry.id), "*", reference);
      for (const exportName of exportNames) {
        addReference(String(entry.id), exportName, {
          ...reference,
          name: exportName
        });
      }
    } else if (typeof entry.id === "string" && entry.id.trim() !== "") {
      addReference(entry.id, "*", reference);
      for (const exportName of exportNames) {
        addReference(entry.id, exportName, {
          ...reference,
          name: exportName
        });
      }
    }
  }
  return consumerManifest;
}
function createManifestLoader(options) {
  let cache = null;
  return () => {
    const stat = import_node_fs2.default.statSync(options.manifestPath);
    const cacheKey = `${stat.mtimeMs}-${stat.size}-${stat.ino}`;
    if (cache && cache.cacheKey === cacheKey) {
      return cache;
    }
    const moduleMap = normalizeClientManifest(
      JSON.parse(import_node_fs2.default.readFileSync(options.manifestPath, "utf-8")),
      {
        distRootDir: options.distRootDir,
        pagesDir: options.pagesDir,
        cwd: options.cwd
      }
    );
    cache = {
      cacheKey,
      buildId: createBuildId(options.distRootDir, options.manifestPath),
      moduleMap,
      serverConsumerModuleMap: createServerConsumerManifest(moduleMap)
    };
    return cache;
  };
}
var disposers = /* @__PURE__ */ new Set();
function disposeHandlers() {
  for (const dispose of disposers)
    dispose();
}
function trackHandler(dispose) {
  if (disposers.size === 0) {
    process.once("exit", disposeHandlers);
    process.on("SIGINT", disposeHandlers);
    process.on("SIGTERM", disposeHandlers);
  }
  disposers.add(dispose);
}
function untrackHandler(dispose) {
  if (!disposers.delete(dispose) || disposers.size)
    return;
  process.removeListener("exit", disposeHandlers);
  process.removeListener("SIGINT", disposeHandlers);
  process.removeListener("SIGTERM", disposeHandlers);
}
function createNodeRequestHandler(options) {
  const devServerId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const distRootDir = import_node_path2.default.resolve(options.distRootDir);
  const pagesDir = import_node_path2.default.resolve(options.pagesDir ?? import_node_path2.default.join(distRootDir, "pages"));
  const manifestPath = import_node_path2.default.resolve(
    options.manifestPath ?? import_node_path2.default.join(distRootDir, "react-client-manifest.json")
  );
  const basePath = normalizeBasePath(options.basePath);
  const assetsPrefix = options.assetsPrefix ?? `${basePath}/assets/`;
  const rscPath = options.rscPath ?? `${basePath}/rsc`;
  const clientScriptUrl = options.clientScriptUrl ?? `${basePath}/assets/client.js`;
  const nodeEnv = process.env.NODE_ENV || "";
  const runningInWatchMode = Array.isArray(process.execArgv) && process.execArgv.includes("--watch");
  const cacheRouteIndex = nodeEnv === "production" && !runningInWatchMode;
  const liveReloadEnabled = options.liveReloadPath !== false && (nodeEnv === "development" || runningInWatchMode);
  const liveReloadPath = !liveReloadEnabled ? "" : options.liveReloadPath ?? `${basePath || ""}/__webframez_live_reload`;
  const liveReloadClients = /* @__PURE__ */ new Set();
  const router = createFileRouter({ pagesDir, onData: options.onData, onError: options.onError, onTiming: options.onTiming });
  const getManifestState = createManifestLoader({
    distRootDir,
    pagesDir,
    manifestPath,
    cwd: process.cwd()
  });
  const initialHtmlWorker = createHtmlPool(options.ssrWorkers);
  const disposeRequestResources = () => {
    for (const response of liveReloadClients)
      response.end();
    liveReloadClients.clear();
    untrackHandler(disposeRequestResources);
    initialHtmlWorker.dispose();
  };
  trackHandler(disposeRequestResources);
  const handleRequest = async (req, res, signal) => {
    if (!req.url) {
      res.statusCode = 400;
      res.end("Bad request");
      return;
    }
    const url = new URL(req.url, "http://localhost");
    const requestCookies = parseCookies(req.headers.cookie);
    if (liveReloadPath && url.pathname === liveReloadPath) {
      const accept = String(req.headers.accept || "");
      if (accept.includes("text/event-stream")) {
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        if (typeof res.flushHeaders === "function") {
          res.flushHeaders();
        }
        res.write(`retry: 400
`);
        res.write(`data: ${JSON.stringify({ serverId: devServerId })}

`);
        liveReloadClients.add(res);
        const heartbeat = setInterval(() => {
          if (!res.writableEnded && !res.destroyed) {
            res.write(`: ping

`);
          }
        }, 15e3);
        const cleanup = () => {
          clearInterval(heartbeat);
          liveReloadClients.delete(res);
        };
        req.on("close", cleanup);
        res.on("close", cleanup);
        return;
      }
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.end(JSON.stringify({ serverId: devServerId, clients: liveReloadClients.size }));
      return;
    }
    if (url.pathname === rscPath) {
      const manifestState2 = getManifestState();
      const pathname = stripBasePath(url.searchParams.get("path") || "/", basePath);
      const prefetch = req.headers["x-webframez-prefetch"] === "intent";
      if (prefetch && (req.method !== "GET" || options.auth || req.headers.cookie || req.headers.authorization || res.hasHeader("Set-Cookie") || req.__webframezCoreRequest?.auth)) {
        res.statusCode = 204;
        res.setHeader("Cache-Control", "no-store");
        res.end();
        return;
      }
      const requestContext = await createRouteRequestContext(
        req,
        pathname,
        url.searchParams.get("path") || "/",
        options.auth,
        res,
        signal
      );
      const search = new URLSearchParams(url.searchParams.get("search") || "");
      const resolved2 = await measure(
        options.onTiming,
        "route",
        () => router.resolve({
          pathname,
          prefetch,
          routeVersion: cacheRouteIndex ? manifestState2.cacheKey : void 0,
          searchParams: parseSearchParams(search),
          cookies: requestCookies,
          request: requestContext
        })
      );
      if (prefetch && (resolved2.statusCode !== 200 || res.hasHeader("Set-Cookie") || requestContext.auth)) {
        res.statusCode = 204;
        res.setHeader("Cache-Control", "no-store");
        res.end();
        return;
      }
      resolved2.head = { ...resolved2.head, basename: resolved2.head.basename ?? basePath };
      const authClient2 = requestContext.authClient;
      if (authClient2)
        resolved2.head.meta = [...resolved2.head.meta || [], { name: "webframez-auth", content: JSON.stringify(authClient2) }];
      attachResolvedContextToCoreRequest(req, resolved2.context);
      const version2 = req.headers["x-webframez-rsc-version"] === "2";
      const payload = {
        model: await wrapAuthModel(resolved2.model, resolved2.context, options.auth),
        head: resolved2.head,
        ...version2 ? { version: 2, format: "model" } : {
          contextModel: await wrapAuthModel(resolved2.contextModel, resolved2.context, options.auth),
          pageModel: resolved2.pageModel
        }
      };
      signal.throwIfAborted();
      if (prefetch) {
        res.setHeader("X-Webframez-Prefetch", "public");
      }
      res.setHeader("Vary", "X-Webframez-RSC-Version, X-Webframez-Prefetch");
      res.setHeader("X-Webframez-React-Build", manifestState2.buildId);
      sendRSC(res, payload, {
        moduleMap: manifestState2.moduleMap,
        statusCode: resolved2.statusCode,
        onError: (error) => {
          void reportRouteError(error, resolved2.context, options.onError);
        }
      });
      return;
    }
    if (url.pathname.startsWith(assetsPrefix)) {
      const relative = url.pathname.slice(assetsPrefix.length);
      const filePath = import_node_path2.default.resolve(distRootDir, relative);
      if (!isWithinDirectory(filePath, distRootDir)) {
        res.statusCode = 400;
        res.end("Invalid path");
        return;
      }
      const ext = import_node_path2.default.extname(filePath);
      let stat;
      try {
        stat = await import_node_fs2.default.promises.stat(filePath);
        if (!stat.isFile()) {
          throw new Error("Asset path is not a file");
        }
      } catch {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
      setAssetContentType(res, ext);
      const isDevelopmentAsset = nodeEnv !== "production";
      const isVersionedClientAsset = import_node_path2.default.basename(filePath) === "client.js" && url.searchParams.has("v");
      const canCacheLongTerm = !isDevelopmentAsset && (isHashedAssetPath(filePath) || isVersionedClientAsset);
      res.setHeader(
        "Cache-Control",
        canCacheLongTerm ? "public, max-age=31536000, immutable" : "no-store, no-cache, must-revalidate, proxy-revalidate"
      );
      res.setHeader("Vary", "Accept-Encoding");
      const contentEncoding = !isDevelopmentAsset ? getPreferredContentEncoding(req, ext, stat.size) : "";
      let sourcePath = filePath;
      if (contentEncoding) {
        const compressedPath = `${filePath}.${contentEncoding === "br" ? "br" : "gz"}`;
        try {
          const compressedStat = await import_node_fs2.default.promises.stat(compressedPath);
          if (compressedStat.isFile() && compressedStat.mtimeMs >= stat.mtimeMs) {
            sourcePath = compressedPath;
          }
        } catch {
        }
      }
      const stream = import_node_fs2.default.createReadStream(sourcePath, { signal });
      stream.on("error", () => {
        if (signal.aborted)
          return;
        if (!res.headersSent) {
          res.statusCode = 404;
        }
        res.end("Not found");
      });
      if (sourcePath !== filePath) {
        res.setHeader("Content-Encoding", contentEncoding);
        stream.pipe(res);
      } else if (contentEncoding === "br") {
        res.setHeader("Content-Encoding", "br");
        stream.pipe((0, import_node_zlib.createBrotliCompress)({ params: { [import_node_zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })).pipe(res);
      } else if (contentEncoding === "gzip") {
        res.setHeader("Content-Encoding", "gzip");
        stream.pipe((0, import_node_zlib.createGzip)()).pipe(res);
      } else {
        stream.pipe(res);
      }
      return;
    }
    const routeRequest = await createRouteRequestContext(req, stripBasePath(url.pathname, basePath), url.pathname, options.auth, res, signal);
    const manifestState = getManifestState();
    let resolved = await measure(
      options.onTiming,
      "route",
      () => router.resolve({
        pathname: stripBasePath(url.pathname, basePath),
        routeVersion: cacheRouteIndex ? manifestState.cacheKey : void 0,
        searchParams: parseSearchParams(url.searchParams),
        cookies: requestCookies,
        request: routeRequest
      })
    );
    resolved.head = { ...resolved.head, basename: resolved.head.basename ?? basePath };
    const authClient = routeRequest.authClient;
    if (authClient)
      resolved.head.meta = [...resolved.head.meta || [], { name: "webframez-auth", content: JSON.stringify(authClient) }];
    attachResolvedContextToCoreRequest(req, resolved.context);
    const initialPayload = {
      version: 2,
      format: "model",
      model: await wrapAuthModel(resolved.model, resolved.context, options.auth),
      head: resolved.head
    };
    const renderErrors = [];
    const report = (error) => {
      if (!signal.aborted)
        renderErrors.push(reportRouteError(error, resolved.context, options.onError));
    };
    const responseOptions = {
      statusCode: resolved.statusCode,
      contentType: "text/html; charset=utf-8",
      cacheControl: "no-store, no-cache, must-revalidate, proxy-revalidate",
      compress: nodeEnv === "production"
    };
    const shell = () => {
      const transport = normalizeRuntimeBasePath(resolved.head.transportBasePath) ?? normalizeRuntimeBasePath(basePath) ?? "";
      return {
        title: resolved.head.title || "Webframez React",
        headTags: renderHeadToString(resolved.head),
        bodyClassName: resolved.head.bodyClassName || "",
        clientScriptUrl: appendAssetVersion(joinRuntimeAssetPath(transport, clientScriptUrl), manifestState.buildId),
        buildId: manifestState.buildId,
        rscEndpoint: joinRuntimeBasePath(transport, "/rsc"),
        basename: normalizeRuntimeBasePath(resolved.head.basename) ?? normalizeRuntimeBasePath(basePath) ?? "",
        routeBasePath: normalizeRuntimeBasePath(resolved.head.routeBasePath) ?? "",
        bodyStartHtml: resolved.head.bodyStartHtml || "",
        bodyEndHtml: resolved.head.bodyEndHtml || "",
        liveReloadPath: liveReloadPath || void 0,
        liveReloadServerId: liveReloadPath ? devServerId : void 0
      };
    };
    const workerOptions = {
      moduleMap: manifestState.serverConsumerModuleMap,
      version: manifestState.cacheKey,
      signal
    };
    const flightOptions = {
      moduleMap: manifestState.moduleMap,
      signal,
      onError: report
    };
    try {
      if (options.streaming && req.method === "GET" && resolved.statusCode === 200) {
        const { start } = createShellParts(shell());
        const rendering = new AbortController();
        const abort = () => rendering.abort();
        signal.addEventListener("abort", abort, { once: true });
        let flightData2;
        try {
          await measure(options.onTiming, "html", () => initialHtmlWorker.renderFromFlightData({
            ...workerOptions,
            onChunk: async (chunk) => {
              signal.throwIfAborted();
              if (!res.headersSent) {
                res.statusCode = resolved.statusCode;
                res.setHeader("Content-Type", responseOptions.contentType);
                res.setHeader("Cache-Control", responseOptions.cacheControl);
                res.write(start);
              }
              if (!res.write(chunk))
                await (0, import_node_events.once)(res, "drain", { signal });
            }
          }, async (onChunk) => {
            flightData2 = await measure(options.onTiming, "flight", () => renderFlight(initialPayload, {
              ...flightOptions,
              signal: rendering.signal,
              onChunk
            }));
          }));
          signal.throwIfAborted();
          const parts = createShellParts({ ...shell(), initialFlightData: encodeInitialFlight(flightData2) });
          if (!res.headersSent) {
            await sendTextResponse(req, res, parts.start + parts.end, responseOptions);
          } else {
            res.end(parts.end);
          }
        } finally {
          signal.removeEventListener("abort", abort);
          rendering.abort();
        }
        return;
      }
      let flightData = await measure(options.onTiming, "flight", () => renderFlight(initialPayload, flightOptions));
      if (renderErrors.length) {
        await Promise.all(renderErrors);
        resolved = await router.resolveError(resolved.context, 500, "Internal server error");
        responseOptions.statusCode = resolved.statusCode;
        flightData = await renderFlight({ version: 2, format: "model", model: resolved.model, head: resolved.head }, flightOptions);
      }
      const rootHtml = await measure(options.onTiming, "html", () => initialHtmlWorker.renderFromFlightData({
        ...workerOptions,
        flightData
      }));
      signal.throwIfAborted();
      await sendTextResponse(req, res, createHTMLShell({
        ...shell(),
        rootHtml,
        initialFlightData: encodeInitialFlight(flightData)
      }), responseOptions);
    } catch (error) {
      if (signal.aborted)
        return;
      if (!renderErrors.length)
        report(error);
      await Promise.all(renderErrors);
      if (res.headersSent) {
        res.destroy();
        return;
      }
      await sendTextResponse(req, res, createInitialHtmlErrorMarkup("Failed to render initial React HTML."), {
        ...responseOptions,
        statusCode: 500
      });
    }
  };
  async function handler(req, res) {
    const controller = new AbortController();
    const abort = () => {
      if (!res.writableFinished)
        controller.abort();
    };
    req.once("aborted", abort);
    res.once("close", abort);
    const cleanup = () => {
      req.off("aborted", abort);
      res.off("close", abort);
      res.off("finish", cleanup);
      res.off("close", cleanup);
    };
    res.once("finish", cleanup);
    res.once("close", cleanup);
    if (req.aborted || res.destroyed)
      abort();
    try {
      if (!controller.signal.aborted) {
        await withRequestBasename(basePath, () => handleRequest(req, res, controller.signal));
      }
    } catch (error) {
      if (!controller.signal.aborted)
        throw error;
    }
  }
  return Object.assign(handler, { dispose: disposeRequestResources });
}
var standaloneHtmlWorker;
async function renderReactToHtml(element) {
  if (!standaloneHtmlWorker) {
    standaloneHtmlWorker = createHtmlPool();
    process.once("exit", disposeReactHtmlRenderer);
  }
  const flightData = await renderFlight({ model: element }, {
    moduleMap: {},
    onError: (error) => {
      console.error("[webframez-react] HTML render failed", error);
    }
  });
  return standaloneHtmlWorker.renderFromFlightData({ flightData, moduleMap: {}, version: "standalone" });
}
function disposeReactHtmlRenderer() {
  process.removeListener("exit", disposeReactHtmlRenderer);
  standaloneHtmlWorker?.dispose();
  standaloneHtmlWorker = void 0;
}

// src/paths.ts
var import_routing = __toESM(require_routing2(), 1);

// src/webframez-core.ts
var import_node_path3 = __toESM(require("node:path"), 1);
function normalizeMountPath(path4) {
  const trimmed = (path4 || "").trim();
  let normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (normalized.endsWith("/**")) {
    normalized = normalized.slice(0, -3);
  } else if (normalized.endsWith("/*")) {
    normalized = normalized.slice(0, -2);
  }
  while (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized || "/";
}
var REGISTRY_KEY = "__WEBFRAMEZ_REACT_BUILD_TARGETS__";
function getBuildTargetsRegistry() {
  const globalWithRegistry = globalThis;
  if (!globalWithRegistry[REGISTRY_KEY]) {
    globalWithRegistry[REGISTRY_KEY] = [];
  }
  return globalWithRegistry[REGISTRY_KEY];
}
function toRouteKey(mountPath) {
  const trimmed = mountPath.replace(/^\/+|\/+$/g, "");
  return trimmed || "root";
}
function toPascalCase(value) {
  return value.split(/[^A-Za-z0-9]+/).filter(Boolean).map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`).join("");
}
function getOutputRoot() {
  const configured = process.env.WEBFRAMEZ_REACT_OUT_DIR;
  if (configured) {
    return import_node_path3.default.resolve(process.cwd(), configured);
  }
  const isTsNodeRuntime = process.execArgv.some((arg) => arg.includes("ts-node/register")) || process.env.TS_NODE_FILES === "true" || typeof require !== "undefined" && typeof require.extensions[".ts"] === "function";
  if (isTsNodeRuntime && import_node_path3.default.basename(process.cwd()) !== "build") {
    return import_node_path3.default.resolve(process.cwd(), "build");
  }
  return process.cwd();
}
function resolveFromProjectRoot(value) {
  return import_node_path3.default.resolve(process.cwd(), value);
}
function resolveFromOutputRoot(value) {
  return import_node_path3.default.resolve(getOutputRoot(), value);
}
function buildRenderDefaults(routePathValue) {
  const mountPath = normalizeMountPath(routePathValue);
  const routeKey = toRouteKey(mountPath);
  const routeDirName = toPascalCase(routeKey) || routeKey;
  const routePath = mountPath === "/" ? "/*" : `${mountPath}/*`;
  const srcPath = import_node_path3.default.join("app", routeDirName, "react");
  const pagesDir = srcPath;
  const distRootDir = import_node_path3.default.join("webframez-react", routeKey);
  const styleSrcPath = import_node_path3.default.join("app", routeDirName, "assets", "scss");
  if (mountPath === "/") {
    return {
      path: mountPath,
      routePath,
      routeKey,
      srcPath: resolveFromProjectRoot(srcPath),
      distRootDir: resolveFromOutputRoot(distRootDir),
      pagesDir: resolveFromOutputRoot(pagesDir),
      manifestPath: resolveFromOutputRoot(import_node_path3.default.join(distRootDir, "react-client-manifest.json")),
      styleSrcPath: resolveFromProjectRoot(styleSrcPath),
      basePath: void 0,
      assetsPrefix: void 0,
      rscPath: void 0,
      clientScriptUrl: void 0
    };
  }
  return {
    path: mountPath,
    routePath,
    routeKey,
    srcPath: resolveFromProjectRoot(srcPath),
    distRootDir: resolveFromOutputRoot(distRootDir),
    pagesDir: resolveFromOutputRoot(pagesDir),
    manifestPath: resolveFromOutputRoot(import_node_path3.default.join(distRootDir, "react-client-manifest.json")),
    styleSrcPath: resolveFromProjectRoot(styleSrcPath),
    basePath: mountPath,
    assetsPrefix: `${mountPath}/assets/`,
    rscPath: `${mountPath}/rsc`,
    clientScriptUrl: `${mountPath}/assets/client.js`
  };
}
function runtimeRoutePaths(routePath, options, basename = (0, import_routing.getBasename)(), groupPrefix = "") {
  const localMount = normalizeMountPath(options.basePath ?? `${groupPrefix}${normalizeMountPath(routePath)}`);
  const basePath = normalizeMountPath((0, import_routing.appPath)(localMount, basename)).replace(/\/$/, "");
  return {
    basePath,
    assetsPrefix: options.assetsPrefix !== void 0 ? (0, import_routing.appPath)(options.assetsPrefix, basename) : `${basePath}/assets/`,
    rscPath: options.rscPath !== void 0 ? (0, import_routing.appPath)(options.rscPath, basename) : `${basePath}/rsc`,
    clientScriptUrl: options.clientScriptUrl !== void 0 ? (0, import_routing.appPath)(options.clientScriptUrl, basename) : `${basePath}/assets/client.js`,
    liveReloadPath: typeof options.liveReloadPath === "string" ? (0, import_routing.appPath)(options.liveReloadPath, basename) : options.liveReloadPath
  };
}
async function waitForResponseFinish(res) {
  if (res.writableEnded || res.destroyed) {
    return;
  }
  await new Promise((resolve, reject) => {
    const onFinish = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      resolve();
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      res.off("finish", onFinish);
      res.off("close", onClose);
      res.off("error", onError);
    };
    res.on("finish", onFinish);
    res.on("close", onClose);
    res.on("error", onError);
  });
}
function normalizeMethods(method) {
  if (!method) {
    return ["GET"];
  }
  return Array.isArray(method) ? method : [method];
}
function registerByMethod(route, method, path4, component, routeOptions) {
  if (method === "GET") {
    route.get(path4, component, routeOptions);
    return;
  }
  if (method === "POST") {
    route.post(path4, component, routeOptions);
    return;
  }
  if (method === "PUT") {
    route.put(path4, component, routeOptions);
    return;
  }
  route.delete(path4, component, routeOptions);
}
function registerRouteRenderer(route, methodName) {
  route.extend(methodName, () => {
    return (routePathValue, options = {}) => {
      const defaults = buildRenderDefaults(routePathValue);
      const {
        method,
        routeOptions,
        srcPath,
        distRootDir,
        pagesDir,
        manifestPath,
        basePath,
        assetsPrefix,
        rscPath,
        clientScriptUrl,
        clientEntryPath,
        styleSrcPath,
        ...nodeHandlerOptions
      } = options;
      const resolvedDistRootDir = distRootDir ?? defaults.distRootDir;
      const resolvedPagesDir = pagesDir ?? defaults.pagesDir;
      const resolvedManifestPath = manifestPath ?? import_node_path3.default.join(resolvedDistRootDir, "react-client-manifest.json");
      const resolvedTarget = {
        path: defaults.path,
        routePath: defaults.routePath,
        routeKey: defaults.routeKey,
        srcPath: srcPath ? resolveFromProjectRoot(srcPath) : defaults.srcPath,
        distRootDir: resolvedDistRootDir,
        pagesDir: resolvedPagesDir,
        manifestPath: resolvedManifestPath,
        assetsPrefix: assetsPrefix ?? defaults.assetsPrefix,
        rscPath: rscPath ?? defaults.rscPath,
        clientScriptUrl: clientScriptUrl ?? defaults.clientScriptUrl,
        clientEntryPath: clientEntryPath ? resolveFromProjectRoot(clientEntryPath) : void 0,
        styleSrcPath: styleSrcPath ? resolveFromProjectRoot(styleSrcPath) : defaults.styleSrcPath
      };
      getBuildTargetsRegistry().push(resolvedTarget);
      if (process.env.WEBFRAMEZ_REACT_CAPTURE_ROUTES === "1") {
        return;
      }
      const handleNodeRequest = createNodeRequestHandler({
        ...nodeHandlerOptions,
        distRootDir: resolvedTarget.distRootDir,
        pagesDir: resolvedTarget.pagesDir,
        manifestPath: resolvedTarget.manifestPath,
        ...runtimeRoutePaths(routePathValue, options, route.basename ?? (0, import_routing.getBasename)(), route.tempGroupPrefix ?? "")
      });
      const methods = normalizeMethods(method);
      for (const currentMethod of methods) {
        registerByMethod(
          route,
          currentMethod,
          defaults.routePath,
          async (req, res) => {
            if (!req.message || !res.res) {
              throw new Error(
                `Route.${methodName} only supports node/http requests`
              );
            }
            const message = req.message;
            message.__webframezCoreRequest = req;
            try {
              await handleNodeRequest(message, res.res);
            } finally {
              delete message.__webframezCoreRequest;
            }
            await waitForResponseFinish(res.res);
          },
          routeOptions
        );
      }
    };
  });
}
function resolveWebframezReactRouteOptions(routePathValue, options = {}) {
  const defaults = buildRenderDefaults(routePathValue);
  const distRootDir = options.distRootDir ?? defaults.distRootDir;
  const pagesDir = options.pagesDir ?? defaults.pagesDir;
  const manifestPath = options.manifestPath ?? import_node_path3.default.join(distRootDir, "react-client-manifest.json");
  return {
    path: defaults.path,
    routePath: defaults.routePath,
    routeKey: defaults.routeKey,
    srcPath: options.srcPath ? resolveFromProjectRoot(options.srcPath) : defaults.srcPath,
    distRootDir,
    pagesDir,
    manifestPath,
    ...runtimeRoutePaths(routePathValue, options),
    clientEntryPath: options.clientEntryPath ? resolveFromProjectRoot(options.clientEntryPath) : void 0,
    styleSrcPath: options.styleSrcPath ? resolveFromProjectRoot(options.styleSrcPath) : defaults.styleSrcPath,
    onTiming: options.onTiming,
    streaming: options.streaming,
    ssrWorkers: options.ssrWorkers,
    auth: options.auth,
    onData: options.onData,
    onError: options.onError
  };
}
function getRegisteredReactBuildTargets() {
  return [...getBuildTargetsRegistry()];
}
function clearRegisteredReactBuildTargets() {
  getBuildTargetsRegistry().length = 0;
}
function initWebframezReact(route) {
  if (!route || typeof route.extend !== "function") {
    throw new Error(
      "initWebframezReact requires a webframez-core Route facade"
    );
  }
  if (typeof route.renderReact !== "function") {
    registerRouteRenderer(route, "renderReact");
  }
  if (typeof route.reactRender !== "function") {
    registerRouteRenderer(route, "reactRender");
  }
  return route;
}
var setupWebframezCoreReactRoute = initWebframezReact;

// src/auth-server.ts
function getAuth(context) {
  return context.request?.auth ?? null;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  RouteChildren,
  clearRegisteredReactBuildTargets,
  createFileRouter,
  createHTMLShell,
  createNodeRequestHandler,
  createRSCHandler,
  disposeReactHtmlRenderer,
  getAuth,
  getRegisteredReactBuildTargets,
  initWebframezReact,
  parseSearchParams,
  renderHeadToString,
  renderReactToHtml,
  resolveWebframezReactRouteOptions,
  sendRSC,
  setupWebframezCoreReactRoute
});
