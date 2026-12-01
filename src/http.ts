import { reportRouteError, type RouteErrorHook } from "./report-error";
import type { AuthScope, Request } from "@webtypen/webframez-core";
import React from "react";
import { AuthProvider } from "@webtypen/webframez-react/auth";
import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn, type ChildProcess } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  brotliCompress,
  constants as zlibConstants,
  createBrotliCompress,
  createGzip,
  gzip,
} from "node:zlib";
import { promisify } from "node:util";
import { createHTMLShell, renderRSCToString, sendRSC } from "./server";
import { createFileRouter, parseSearchParams, renderHeadToString } from "./router";
import type {
  ClientNavigationPayload,
  RouteContext,
  RouteDataHook,
  RouteRequestContext,
} from "./types";

const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);

export type WebframezReactRoutePath = `/${string}` | "/";
export type WebframezReactAssetsPrefix = `${WebframezReactRoutePath}/` | "/";

export interface CreateNodeHandlerPathsOptions {
  distRootDir: string;
  pagesDir?: string;
  manifestPath?: string;
}

export interface CreateNodeHandlerRoutingOptions {
  assetsPrefix?: WebframezReactAssetsPrefix;
  rscPath?: WebframezReactRoutePath;
  clientScriptUrl?: WebframezReactRoutePath;
  basePath?: WebframezReactRoutePath;
  liveReloadPath?: WebframezReactRoutePath | false;
}

export interface CreateNodeHandlerOptions
  extends CreateNodeHandlerPathsOptions,
    CreateNodeHandlerRoutingOptions {
  onData?: RouteDataHook;
  onError?: RouteErrorHook;
  auth?: string | AuthScope | (() => AuthScope);
}

type CoreRequestBridge = {
  env?: unknown;
  website?: unknown;
  __webframezReactContext?: {
    pathname: string;
    params: RouteContext["params"];
    request: RouteRequestContext;
    data?: {
      env?: unknown;
      website?: unknown;
      is_env_website_request?: unknown;
      is_website_domain_request?: unknown;
      website_base_path?: unknown;
      website_route_base_path?: unknown;
      website_transport_base_path?: unknown;
    };
  };
};

type IncomingMessageWithCoreBridge = IncomingMessage & {
  __webframezCoreRequest?: CoreRequestBridge;
};

function attachResolvedContextToCoreRequest(
  req: IncomingMessage,
  context?: RouteContext,
) {
  if (!context) {
    return;
  }

  const coreRequest = (req as IncomingMessageWithCoreBridge).__webframezCoreRequest;
  if (!coreRequest) {
    return;
  }

  const data =
    context.data && typeof context.data === "object"
      ? (context.data as Record<string, unknown>)
      : undefined;
  const env = data?.env;
  const website = data?.website;

  coreRequest.__webframezReactContext = {
    pathname: context.pathname,
    params: context.params,
    request: context.request,
    data: data
      ? {
          env,
          website,
          is_env_website_request: data.is_env_website_request,
          is_website_domain_request: data.is_website_domain_request,
          website_base_path: data.website_base_path,
          website_route_base_path: data.website_route_base_path,
          website_transport_base_path: data.website_transport_base_path,
        }
      : undefined,
  };

  if (!coreRequest.env && env) {
    coreRequest.env = env;
  }
  if (!coreRequest.website && website) {
    coreRequest.website = website;
  }
}

function createInitialHtmlErrorMarkup(message: string) {
  return `<main style="font-family:system-ui,sans-serif;padding:24px"><h1 style="margin:0 0 12px">500</h1><p style="margin:0">${message}</p></main>`;
}

function createClientAssetVersion(distRootDir: string) {
  try {
    const stat = fs.statSync(path.join(distRootDir, "client.js"));
    return `${Math.floor(stat.mtimeMs)}-${stat.size}`;
  } catch {
    return "";
  }
}

function createBuildId(distRootDir: string, manifestPath: string) {
  const clientVersion = createClientAssetVersion(distRootDir);
  try {
    const stat = fs.statSync(manifestPath);
    return `${clientVersion}:${Math.floor(stat.mtimeMs)}-${stat.size}`;
  } catch {
    return clientVersion;
  }
}

function appendAssetVersion(url: string, version: string) {
  if (!version) {
    return url;
  }

  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}v=${encodeURIComponent(version)}`;
}

function isWithinDirectory(filePath: string, directory: string) {
  return filePath === directory || filePath.startsWith(`${directory}${path.sep}`);
}

function isCompressibleAsset(ext: string) {
  return [".js", ".mjs", ".json", ".css", ".svg", ".txt", ".html"].includes(ext);
}

function isHashedAssetPath(filePath: string) {
  return /-[a-f0-9]{12,}\.[cm]?js$/i.test(path.basename(filePath));
}

function setAssetContentType(res: ServerResponse, ext: string) {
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

function getPreferredContentEncoding(req: IncomingMessage, ext: string, fileSize: number) {
  if (!isCompressibleAsset(ext) || fileSize < 1024) {
    return "";
  }

  const qualities = new Map<string, number>();
  for (const entry of String(req.headers["accept-encoding"] || "").toLowerCase().split(",")) {
    const [name, ...parameters] = entry.trim().split(";");
    if (!name) continue;
    const qualityParameter = parameters.find(parameter => /^\s*q\s*=/.test(parameter));
    const quality = qualityParameter === undefined ? 1 : Number(qualityParameter.split("=")[1].trim());
    qualities.set(name, Number.isFinite(quality) && quality >= 0 && quality <= 1 ? quality : 0);
  }

  const brotliQuality = qualities.get("br") ?? qualities.get("*") ?? 0;
  const gzipQuality = qualities.get("gzip") ?? qualities.get("*") ?? 0;
  if (brotliQuality > 0 && brotliQuality >= gzipQuality) return "br";
  if (gzipQuality > 0) return "gzip";
  return "";
}

async function sendTextResponse(
  req: IncomingMessage,
  res: ServerResponse,
  body: string,
  options: {
    statusCode?: number;
    contentType: string;
    cacheControl?: string;
    compress?: boolean;
  },
) {
  const bodyBuffer = Buffer.from(body);
  const contentEncoding = options.compress === false
    ? ""
    : getPreferredContentEncoding(req, ".html", bodyBuffer.length);

  const output = contentEncoding === "br"
    ? await compressBrotli(bodyBuffer, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })
    : contentEncoding === "gzip"
      ? await compressGzip(bodyBuffer)
      : bodyBuffer;
  if (res.destroyed) return;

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

type InitialHtmlFlightPayload = {
  flightData: string;
  moduleMap: Record<string, { "*": { id: string | number; chunks?: Array<string | number>; name?: string; async?: boolean } }>;
};

type InitialHtmlWorkerRequest = {
  id: number;
  type: "render-flight";
  payload: InitialHtmlFlightPayload;
};

type InitialHtmlWorkerResponse =
  | {
      id: number;
      ok: true;
      html: string;
    }
  | {
      id: number;
      ok: false;
      error: string;
    };

const INITIAL_HTML_WORKER_SCRIPT = `
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { Readable, Writable } = require("node:stream");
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

function renderHtml(model) {
  return new Promise((resolve, reject) => {
    let didError = false;
    const chunks = [];
    const writable = new Writable({
      write(chunk, _encoding, callback) {
        const normalized =
          typeof chunk === "string" ? Buffer.from(chunk) : Buffer.from(chunk);
        chunks.push(normalized);
        callback();
      }
    });

    writable.on("finish", () => {
      if (didError) {
        reject(new Error("Initial HTML stream finished after a render error."));
        return;
      }

      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    writable.on("error", reject);

    const stream = reactDomServer.renderToPipeableStream(model, {
      onAllReady() {
        stream.pipe(writable);
      },
      onError(error) {
        didError = true;
        reject(error);
      }
    });
  });
}

function createReadableStreamFromString(value) {
  const encoder = new TextEncoder();

  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(value));
      controller.close();
    }
  });
}

async function decodeFlightPayloadFromString(flightData, moduleMap) {
  const serverConsumerManifest = {
    moduleMap: moduleMap || {},
    serverModuleMap: null,
    moduleLoading: null
  };

  if (typeof reactServerDomClientNode.createFromNodeStream === "function") {
    return await reactServerDomClientNode.createFromNodeStream(
      Readable.from([Buffer.from(flightData)]),
      serverConsumerManifest
    );
  }

  if (typeof reactServerDomClientNode.createFromReadableStream === "function") {
    return await reactServerDomClientNode.createFromReadableStream(
      createReadableStreamFromString(flightData),
      { serverConsumerManifest }
    );
  }

  throw new Error(
    "react-server-dom-webpack/client.node does not provide createFromNodeStream or createFromReadableStream."
  );
}

async function renderHtmlFromFlightData(flightData, moduleMap) {
  const payload = await decodeFlightPayloadFromString(flightData, moduleMap);

  const model =
    payload && typeof payload === "object" && "model" in payload
      ? payload.model
      : payload;

  const basename =
    payload &&
    typeof payload === "object" &&
    payload.head &&
    typeof payload.head.basename === "string"
      ? payload.head.basename
      : "";

  const routingContext = globalThis.__WEBFRAMEZ_ROUTING_CONTEXT__ ??=
    new (require("node:async_hooks").AsyncLocalStorage)();
  return routingContext.run(basename, async () => {
    const previousBasename = globalThis.__RSC_BASENAME;
    globalThis.__RSC_BASENAME = basename;
    try {
      // Match the client fragment: the loader occupies slot 1 even before mounting.
      // Keeping the model in slot 2 preserves React useId across SSR and hydration.
      return await renderHtml(React.createElement(React.Fragment, null, null, model));
    } finally {
      globalThis.__RSC_BASENAME = previousBasename;
    }
  });
}

process.on("message", async (message) => {
  if (!message || message.type !== "render-flight") {
    return;
  }

  try {
    const html = await renderHtmlFromFlightData(
      message.payload.flightData || "",
      message.payload.moduleMap || {},
    );

    if (typeof process.send === "function") {
      process.send({ id: message.id, ok: true, html });
    }
  } catch (error) {
    const formatted = error && (error.stack || String(error))
      ? (error.stack || String(error))
      : "Unknown SSR worker error";
    if (typeof process.send === "function") {
      process.send({ id: message.id, ok: false, error: formatted });
    }
  }
});
`;

function normalizeBasePath(basePath?: string) {
  if (!basePath || basePath === "/") {
    return "";
  }

  const withLeadingSlash = basePath.startsWith("/") ? basePath : `/${basePath}`;
  return withLeadingSlash.endsWith("/")
    ? withLeadingSlash.slice(0, -1)
    : withLeadingSlash;
}

function normalizeRequestHostValue(value: string) {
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

function getRequestHost(req: IncomingMessage) {
  const candidates = [
    req.headers["x-forwarded-host"],
    req.headers["x-original-host"],
    req.headers.host,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      for (const singleValue of candidate) {
        if (typeof singleValue !== "string") {
          continue;
        }

        const normalized = normalizeRequestHostValue(singleValue);
        if (normalized) {
          return normalized;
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

async function resolveAuthScope(resolver?: CreateNodeHandlerOptions["auth"]): Promise<AuthScope | undefined> {
  if (typeof resolver === "string") {
    const { Auth } = await import("@webtypen/webframez-core");
    return Auth.scope(resolver);
  }
  return typeof resolver === "function" ? resolver() : resolver;
}

async function createRouteRequestContext(
  req: IncomingMessage,
  pathname: string,
  originalPathname: string,
  authResolver?: CreateNodeHandlerOptions["auth"],
  response?: ServerResponse,
): Promise<RouteRequestContext> {
  const context: RouteRequestContext = {
    host: getRequestHost(req),
    pathname,
    originalPathname,
    headers: req.headers,
  };
  const coreRequest = (req as IncomingMessageWithCoreBridge).__webframezCoreRequest as Request | undefined;
  let request = coreRequest;
  if (!request && authResolver) {
    const { Request } = await import("@webtypen/webframez-core");
    request = Object.assign(new Request(), { method: req.method || "GET", headers: req.headers });
  }
  const auth = await resolveAuthScope(authResolver);
  if (auth && request) {
    const { Response } = await import("@webtypen/webframez-core");
    await auth.resolve(request, response ? new Response().setServerResponse(response) : undefined);
  }
  Object.defineProperties(context, {
    req: { value: request, enumerable: false },
    auth: { get: () => request?.auth ?? null, enumerable: false },
  });
  if (auth) Object.defineProperty(context, "authClient", { value: auth.browserConfiguration, enumerable: false });
  return context;
}

async function wrapAuthModel(model: React.ReactNode, context: RouteContext, authResolver?: CreateNodeHandlerOptions["auth"]): Promise<React.ReactNode> {
  if (!authResolver || model === undefined) return model;
  const auth = await resolveAuthScope(authResolver);
  const snapshot = auth!.snapshot(context.request.auth);
  const session = snapshot?.session;
  const boundary = session ? JSON.stringify([session.issuer, session.subject, session.environment, session.scope]) : "anonymous";
  return React.createElement(AuthProvider, { key: boundary, auth: snapshot }, model);
}

function stripBasePath(pathname: string, basePath: string) {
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

function normalizeRuntimeBasePath(value?: string | null) {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed === "/") {
    return "";
  }

  return trimmed.replace(/\/+$/, "");
}

function joinRuntimeBasePath(basePath: string, pathname: string) {
  const normalizedPath =
    !pathname || pathname === "/"
      ? "/"
      : pathname.startsWith("/")
        ? pathname
        : `/${pathname}`;

  if (!basePath) {
    return normalizedPath;
  }

  return normalizedPath === "/" ? basePath : `${basePath}${normalizedPath}`;
}

function joinRuntimeAssetPath(basePath: string, pathname: string) {
  const normalizedBasePath = normalizeRuntimeBasePath(basePath) ?? "";
  const normalizedPath =
    !pathname || pathname === "/"
      ? "/"
      : pathname.startsWith("/")
        ? pathname
        : `/${pathname}`;

  if (
    normalizedBasePath &&
    (normalizedPath === normalizedBasePath ||
      normalizedPath.startsWith(`${normalizedBasePath}/`))
  ) {
    return normalizedPath;
  }

  return joinRuntimeBasePath(normalizedBasePath, normalizedPath);
}

function sanitizeInitialHtmlWorkerNodeOptions(rawNodeOptions?: string) {
  if (!rawNodeOptions || rawNodeOptions.trim() === "") {
    return "";
  }

  return rawNodeOptions
    .replace(/(^|\s)--conditions\s+react-server(?=\s|$)/g, " ")
    .replace(/(^|\s)-r\s+(\S*webframez-react\/register)(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function createInitialHtmlWorker(_pagesDir: string) {
  let child: ChildProcess | null = null;
  let nextRequestId = 1;
  let stderrBuffer = "";
  const pending = new Map<
    number,
    {
      resolve: (html: string) => void;
      reject: (error: Error) => void;
      timeout: NodeJS.Timeout;
    }
  >();

  const rejectPending = (error: Error) => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timeout);
      entry.reject(error);
    }
    pending.clear();
  };

  const stopWorker = () => {
    if (!child) {
      return;
    }

    child.removeAllListeners();
    if (!child.killed) {
      child.kill();
    }
    child = null;
  };

  const startWorker = () => {
    if (child && child.connected && !child.killed) {
      return child;
    }

    stderrBuffer = "";
    child = spawn(process.execPath, ["-e", INITIAL_HTML_WORKER_SCRIPT], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_OPTIONS: sanitizeInitialHtmlWorkerNodeOptions(process.env.NODE_OPTIONS),
      },
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    });

    child.on("message", (message: InitialHtmlWorkerResponse) => {
      if (!message || typeof message.id !== "number") {
        return;
      }

      const entry = pending.get(message.id);
      if (!entry) {
        return;
      }

      pending.delete(message.id);
      clearTimeout(entry.timeout);

      if (message.ok) {
        entry.resolve(message.html);
        return;
      }

      entry.reject(new Error(message.error));
    });

    child.stderr?.on("data", (chunk) => {
      stderrBuffer = `${stderrBuffer}${chunk.toString("utf8")}`.slice(-8_192);
    });

    child.on("exit", (code, signal) => {
      const suffix = stderrBuffer.trim() !== ""
        ? `\n${stderrBuffer.trim()}`
        : "";
      rejectPending(
        new Error(
          `[webframez-react] Initial HTML worker exited (${signal ?? code ?? "unknown"})${suffix}`,
        ),
      );
      child = null;
    });

    child.on("error", (error) => {
      rejectPending(error instanceof Error ? error : new Error(String(error)));
      child = null;
    });

    return child;
  };

  return {
    renderFromFlightData(payload: InitialHtmlFlightPayload) {
      const activeChild = startWorker();
      const requestId = nextRequestId++;

      return new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => {
          rejectPending(new Error("[webframez-react] Initial HTML worker timed out"));
          stopWorker();
        }, 10_000);

        pending.set(requestId, { resolve, reject, timeout });

        const request: InitialHtmlWorkerRequest = {
          id: requestId,
          type: "render-flight",
          payload,
        };

        activeChild.send(request, (error) => {
          if (!error) {
            return;
          }

          const entry = pending.get(requestId);
          if (!entry) {
            return;
          }

          pending.delete(requestId);
          clearTimeout(entry.timeout);
          entry.reject(error instanceof Error ? error : new Error(String(error)));
        });
      });
    },
    dispose() {
      rejectPending(new Error("[webframez-react] Initial HTML worker disposed"));
      stopWorker();
    },
  };
}

// Shared across bundled entry points; async requests keep their own mount path.
const routingRuntime = globalThis as typeof globalThis & {
  __WEBFRAMEZ_ROUTING_CONTEXT__?: AsyncLocalStorage<string>;
};
const basenameContext = routingRuntime.__WEBFRAMEZ_ROUTING_CONTEXT__ ??= new AsyncLocalStorage<string>();
function withRequestBasename<T>(basename: string, fn: () => T): T {
  return basenameContext.run(basename, fn);
}

function parseCookies(rawCookieHeader?: string | string[]) {
  const raw = Array.isArray(rawCookieHeader)
    ? rawCookieHeader.join("; ")
    : rawCookieHeader ?? "";
  const output: Record<string, string> = {};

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

function normalizeClientManifest(
  manifest: Record<string, unknown>,
  options: {
    distRootDir: string;
    pagesDir?: string;
    cwd: string;
  },
) {
  const normalized: Record<string, unknown> = { ...manifest };
  const candidateNodeModulesDirs = new Set<string>([
    path.resolve(options.cwd, "node_modules"),
    path.resolve(options.distRootDir, "..", "..", "node_modules"),
  ]);
  const addAlias = (aliasKey: string, value: unknown) => {
    if (!(aliasKey in normalized)) {
      normalized[aliasKey] = value;
    }
  };

  for (const [key, value] of Object.entries(manifest)) {
    // Build manifests also contain project-relative aliases. Resolve those at
    // runtime: the artifact may have moved from a CI checkout to another host.
    const hashIndex = key.indexOf("#");
    const moduleKey = hashIndex < 0 ? key : key.slice(0, hashIndex);
    const exportSuffix = hashIndex < 0 ? "" : key.slice(hashIndex);
    if (!path.isAbsolute(moduleKey) && !moduleKey.includes(":") && !moduleKey.startsWith("file://")) {
      const runtimePaths = [path.resolve(options.cwd, moduleKey)];
      if (options.pagesDir) {
        const pageMarker = path.relative(options.cwd, options.pagesDir).split(path.sep).join("/") + "/";
        const pageIndex = moduleKey.indexOf(pageMarker);
        if (pageIndex >= 0 && !pageMarker.startsWith("../")) {
          runtimePaths.push(path.resolve(options.pagesDir, moduleKey.slice(pageIndex + pageMarker.length)));
        }
      }
      const allowedRoots = [options.distRootDir, ...(options.pagesDir ? [options.pagesDir] : []), ...candidateNodeModulesDirs];
      for (const runtimePath of runtimePaths) {
        const insideArtifact = allowedRoots.some((root) => {
          const relative = path.relative(path.resolve(root), runtimePath);
          return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
        });
        if (insideArtifact) {
          addAlias(`${runtimePath}${exportSuffix}`, value);
          addAlias(`${pathToFileURL(runtimePath).href}${exportSuffix}`, value);
        }
      }
    }
    if (!key.startsWith("file://")) {
      continue;
    }

    let absolutePath = "";
    try {
      absolutePath = fileURLToPath(moduleKey);
    } catch {
      continue;
    }

    const marker = `${path.sep}node_modules${path.sep}`;
    const markerIndex = absolutePath.lastIndexOf(marker);
    if (markerIndex < 0) {
      continue;
    }

    const relativeModulePath = absolutePath.slice(markerIndex + marker.length);
    const relativeModulePathPosix = relativeModulePath.split(path.sep).join("/");
    addAlias(`./node_modules/${relativeModulePathPosix}${exportSuffix}`, value);
    addAlias(`node_modules/${relativeModulePathPosix}${exportSuffix}`, value);
    addAlias(`${absolutePath}${exportSuffix}`, value);

    for (const nodeModulesDir of candidateNodeModulesDirs) {
      const aliasPath = path.join(nodeModulesDir, relativeModulePath);
      addAlias(`${aliasPath}${exportSuffix}`, value);
      addAlias(`${pathToFileURL(aliasPath).href}${exportSuffix}`, value);
    }
  }

  return normalized;
}

function createServerConsumerManifest(
  manifest: Record<string, unknown>,
) {
  type ClientManifestEntry = {
    id?: string | number;
    chunks?: Array<string | number>;
    name?: string;
    async?: boolean;
  };

  type ServerConsumerEntry = {
    id: string;
    chunks?: Array<string | number>;
    name?: string;
    async?: boolean;
  };

  const consumerManifest: Record<string, Record<string, ServerConsumerEntry>> = {};

  const normalizeWorkerModuleId = (requestKey: string, rawModuleId: unknown): string | null => {
    if (typeof rawModuleId === "string" && rawModuleId.trim() !== "") {
      const isStagingModuleId =
        rawModuleId.startsWith("./.webframez-build/") ||
        rawModuleId.includes(`${path.sep}.webframez-build${path.sep}`);
      const isRuntimeBuildKey =
        requestKey.startsWith("file://") ||
        (requestKey.startsWith("/") && requestKey.includes(`${path.sep}build${path.sep}app${path.sep}`));

      if (isStagingModuleId && isRuntimeBuildKey) {
        if (requestKey.startsWith("file://")) {
          try {
            return fileURLToPath(requestKey);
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
        return fileURLToPath(requestKey);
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

  const addReference = (lookupKey: string, exportName: string, reference: ServerConsumerEntry) => {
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

    const entry = value as ClientManifestEntry;
    const workerModuleId = normalizeWorkerModuleId(key, entry.id);
    if (!workerModuleId) {
      continue;
    }

    const reference: ServerConsumerEntry = {
      id: workerModuleId,
      chunks: Array.isArray(entry.chunks) ? entry.chunks : [],
      name: entry.name ?? "*",
      ...(entry.async ? { async: entry.async } : {}),
    };

    const hashIndex = key.lastIndexOf("#");
    const keyWithoutExport = hashIndex > -1 ? key.slice(0, hashIndex) : key;
    const keyExportName = hashIndex > -1 ? key.slice(hashIndex + 1) : "";
    const manifestExportName =
      typeof entry.name === "string" && entry.name !== "*" ? entry.name : "";
    const exportNames = new Set<string>(
      [keyExportName, manifestExportName].filter((name) => name.trim() !== ""),
    );

    addReference(
      key,
      "*",
      keyExportName ? { ...reference, name: keyExportName } : reference,
    );
    addReference(keyWithoutExport, "*", reference);

    for (const exportName of exportNames) {
      const exportReference = {
        ...reference,
        name: exportName,
      };
      addReference(keyWithoutExport, exportName, exportReference);
      addReference(key, "*", exportReference);
    }

    if (typeof entry.id === "number" && Number.isFinite(entry.id)) {
      addReference(String(entry.id), "*", reference);
      for (const exportName of exportNames) {
        addReference(String(entry.id), exportName, {
          ...reference,
          name: exportName,
        });
      }
    } else if (typeof entry.id === "string" && entry.id.trim() !== "") {
      addReference(entry.id, "*", reference);
      for (const exportName of exportNames) {
        addReference(entry.id, exportName, {
          ...reference,
          name: exportName,
        });
      }
    }
  }

  return consumerManifest;
}

function createManifestLoader(options: {
  distRootDir: string;
  pagesDir: string;
  manifestPath: string;
  cwd: string;
}) {
  let cache:
    | {
        cacheKey: string;
        buildId: string;
        moduleMap: Record<string, unknown>;
        serverConsumerModuleMap: Record<string, Record<string, {
          id: string;
          chunks?: Array<string | number>;
          name?: string;
          async?: boolean;
        }>>;
      }
    | null = null;

  return () => {
    const stat = fs.statSync(options.manifestPath);
    const cacheKey = `${Math.floor(stat.mtimeMs)}-${stat.size}`;
    if (cache && cache.cacheKey === cacheKey) {
      return cache;
    }

    const moduleMap = normalizeClientManifest(
      JSON.parse(fs.readFileSync(options.manifestPath, "utf-8")),
      {
        distRootDir: options.distRootDir,
        pagesDir: options.pagesDir,
        cwd: options.cwd,
      },
    );

    cache = {
      cacheKey,
      buildId: createBuildId(options.distRootDir, options.manifestPath),
      moduleMap,
      serverConsumerModuleMap: createServerConsumerManifest(moduleMap),
    };

    return cache;
  };
}

export function createNodeRequestHandler(options: CreateNodeHandlerOptions) {
  const devServerId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const distRootDir = path.resolve(options.distRootDir);
  const pagesDir = path.resolve(options.pagesDir ?? path.join(distRootDir, "pages"));
  const manifestPath = path.resolve(
    options.manifestPath ?? path.join(distRootDir, "react-client-manifest.json")
  );
  const basePath = normalizeBasePath(options.basePath);
  const assetsPrefix = options.assetsPrefix ?? `${basePath}/assets/`;
  const rscPath = options.rscPath ?? `${basePath}/rsc`;
  const clientScriptUrl = options.clientScriptUrl ?? `${basePath}/assets/client.js`;
  const nodeEnv = process.env.NODE_ENV || "";
  const runningInWatchMode = Array.isArray(process.execArgv) && process.execArgv.includes("--watch");
  const liveReloadEnabled =
    options.liveReloadPath !== false && (nodeEnv === "development" || runningInWatchMode);
  const liveReloadPath =
    !liveReloadEnabled
      ? ""
      : options.liveReloadPath ?? `${basePath || ""}/__webframez_live_reload`;
  const liveReloadClients = new Set<ServerResponse>();

  const router = createFileRouter({ pagesDir, onData: options.onData, onError: options.onError });
  const getManifestState = createManifestLoader({
    distRootDir,
    pagesDir,
    manifestPath,
    cwd: process.cwd(),
  });
  const initialHtmlWorker = createInitialHtmlWorker(pagesDir);
  const disposeRequestResources = () => {
    // End development streams so the host's server.close() can finish.
    for (const response of liveReloadClients) response.end();
    liveReloadClients.clear();
    initialHtmlWorker.dispose();
  };

  process.once("exit", disposeRequestResources);
  process.on("SIGINT", disposeRequestResources);
  process.on("SIGTERM", disposeRequestResources);

  const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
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

        res.write(`retry: 400\n`);
        res.write(`data: ${JSON.stringify({ serverId: devServerId })}\n\n`);

        liveReloadClients.add(res);
        const heartbeat = setInterval(() => {
          if (!res.writableEnded && !res.destroyed) {
            res.write(`: ping\n\n`);
          }
        }, 15_000);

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
      const manifestState = getManifestState();
      const pathname = stripBasePath(url.searchParams.get("path") || "/", basePath);
      const requestContext = await createRouteRequestContext(
        req,
        pathname,
        url.searchParams.get("path") || "/",
        options.auth,
        res,
      );
      const search = new URLSearchParams(url.searchParams.get("search") || "");
      let resolved = await withRequestBasename(basePath, () =>
        router.resolve({
          pathname,
          searchParams: parseSearchParams(search),
          cookies: requestCookies,
          request: requestContext,
        })
      );
      resolved.head = { ...resolved.head, basename: resolved.head.basename ?? basePath };
      const authClient = (requestContext as RouteRequestContext & { authClient?: object }).authClient;
      if (authClient) resolved.head.meta = [...(resolved.head.meta || []), { name: "webframez-auth", content: JSON.stringify(authClient) }];
      attachResolvedContextToCoreRequest(req, resolved.context);

      const version2 = req.headers["x-webframez-rsc-version"] === "2";
      const payload: ClientNavigationPayload = {
        model: await wrapAuthModel(resolved.model, resolved.context, options.auth),
        head: resolved.head,
        ...(version2 ? { version: 2 as const, format: "model" as const } : {
          contextModel: await wrapAuthModel(resolved.contextModel, resolved.context, options.auth),
          pageModel: resolved.pageModel,
        }),
      };
      res.setHeader("Vary", "X-Webframez-RSC-Version");
      res.setHeader("X-Webframez-React-Build", manifestState.buildId);
      sendRSC(res, payload, {
        moduleMap: manifestState.moduleMap,
        statusCode: resolved.statusCode,
        onError: error => { void reportRouteError(error, resolved.context, options.onError); },
      });
      return;
    }

    if (url.pathname.startsWith(assetsPrefix)) {
      const relative = url.pathname.slice(assetsPrefix.length);
      const filePath = path.resolve(distRootDir, relative);
      if (!isWithinDirectory(filePath, distRootDir)) {
        res.statusCode = 400;
        res.end("Invalid path");
        return;
      }

      const ext = path.extname(filePath);
      let stat: fs.Stats;
      try {
        stat = await fs.promises.stat(filePath);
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
      const isVersionedClientAsset = path.basename(filePath) === "client.js" && url.searchParams.has("v");
      const canCacheLongTerm = !isDevelopmentAsset && (isHashedAssetPath(filePath) || isVersionedClientAsset);
      res.setHeader(
        "Cache-Control",
        canCacheLongTerm
          ? "public, max-age=31536000, immutable"
          : "no-store, no-cache, must-revalidate, proxy-revalidate",
      );
      res.setHeader("Vary", "Accept-Encoding");

      const contentEncoding = !isDevelopmentAsset
        ? getPreferredContentEncoding(req, ext, stat.size)
        : "";
      let sourcePath = filePath;
      if (contentEncoding) {
        const compressedPath = `${filePath}.${contentEncoding === "br" ? "br" : "gz"}`;
        try {
          const compressedStat = await fs.promises.stat(compressedPath);
          // Never serve an older build's compressed content for a changed asset.
          if (compressedStat.isFile() && compressedStat.mtimeMs >= stat.mtimeMs) {
            sourcePath = compressedPath;
          }
        } catch {
          // Missing sidecars retain the existing streaming compression fallback.
        }
      }

      const stream = fs.createReadStream(sourcePath);
      stream.on("error", () => {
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
        stream.pipe(createBrotliCompress({ params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })).pipe(res);
      } else if (contentEncoding === "gzip") {
        res.setHeader("Content-Encoding", "gzip");
        stream.pipe(createGzip()).pipe(res);
      } else {
        stream.pipe(res);
      }
      return;
    }

    const routeRequest = await createRouteRequestContext(req, stripBasePath(url.pathname, basePath), url.pathname, options.auth, res);
    let resolved = await withRequestBasename(basePath, () =>
      router.resolve({
        pathname: stripBasePath(url.pathname, basePath),
        searchParams: parseSearchParams(url.searchParams),
        cookies: requestCookies,
        request: routeRequest,
      })
    );
    resolved.head = { ...resolved.head, basename: resolved.head.basename ?? basePath };
    const authClient = (routeRequest as RouteRequestContext & { authClient?: object }).authClient;
    if (authClient) resolved.head.meta = [...(resolved.head.meta || []), { name: "webframez-auth", content: JSON.stringify(authClient) }];
    attachResolvedContextToCoreRequest(req, resolved.context);

    const initialPayload: ClientNavigationPayload = {
      version: 2, format: "model",
      model: await wrapAuthModel(resolved.model, resolved.context, options.auth),
      head: resolved.head,
    };
    const manifestState = getManifestState();
    const renderErrors: Promise<void>[] = [];
    let initialFlightData = await renderRSCToString(initialPayload, {
      moduleMap: manifestState.moduleMap,
      onError: error => { renderErrors.push(reportRouteError(error, resolved.context, options.onError)); },
    });
    await Promise.all(renderErrors);
    if (renderErrors.length) {
      resolved = await router.resolveError(resolved.context, 500, "Internal server error");
      initialFlightData = await renderRSCToString({ version: 2, format: "model", model: resolved.model, head: resolved.head }, {
        moduleMap: manifestState.moduleMap,
        onError: error => { void reportRouteError(error, resolved.context, options.onError); },
      });
    }
    const transportBasePath =
      normalizeRuntimeBasePath(resolved.head.transportBasePath) ??
      normalizeRuntimeBasePath(basePath) ??
      "";
    const shellClientScriptUrl = appendAssetVersion(
      joinRuntimeAssetPath(
        transportBasePath,
        clientScriptUrl,
      ),
      manifestState.buildId,
    );
    const shellRscEndpoint = joinRuntimeBasePath(transportBasePath, "/rsc");
    const shellBasename =
      normalizeRuntimeBasePath(resolved.head.basename) ??
      normalizeRuntimeBasePath(basePath) ??
      "";
    const shellRouteBasePath =
      normalizeRuntimeBasePath(resolved.head.routeBasePath) ?? "";
    let rootHtml: string;
    try {
      rootHtml = await initialHtmlWorker.renderFromFlightData({
        flightData: initialFlightData,
        moduleMap: manifestState.serverConsumerModuleMap,
      });
    } catch (error) {
      if (!renderErrors.length) await reportRouteError(error, resolved.context, options.onError);
      try {
        initialHtmlWorker.dispose();
        rootHtml = await initialHtmlWorker.renderFromFlightData({
          flightData: initialFlightData,
          moduleMap: manifestState.serverConsumerModuleMap,
        });
      } catch (retryError) {
        console.error("[webframez-react] Retry for initial HTML failed", retryError);
        try {
          initialHtmlWorker.dispose();
          rootHtml = await initialHtmlWorker.renderFromFlightData({
            flightData: initialFlightData,
            moduleMap: manifestState.serverConsumerModuleMap,
          });
        } catch (flightRenderError) {
          console.error("[webframez-react] Flight-to-HTML render failed", flightRenderError);
          await sendTextResponse(
            req,
            res,
            createInitialHtmlErrorMarkup("Failed to render initial React HTML."),
            {
              statusCode: 500,
              contentType: "text/html; charset=utf-8",
              compress: nodeEnv === "production",
            },
          );
          return;
        }
      }
    }

    await sendTextResponse(
      req,
      res,
      createHTMLShell({
        title: resolved.head.title || "Webframez React",
        headTags: renderHeadToString(resolved.head),
        bodyClassName: resolved.head.bodyClassName || "",
        clientScriptUrl: shellClientScriptUrl,
        buildId: manifestState.buildId,
        rscEndpoint: shellRscEndpoint,
        rootHtml,
        initialFlightData,
        basename: shellBasename,
        routeBasePath: shellRouteBasePath,
        bodyStartHtml: resolved.head.bodyStartHtml || "",
        bodyEndHtml: resolved.head.bodyEndHtml || "",
        liveReloadPath: liveReloadPath || undefined,
        liveReloadServerId: liveReloadPath ? devServerId : undefined,
      }),
      {
        statusCode: resolved.statusCode,
        contentType: "text/html; charset=utf-8",
        cacheControl: "no-store, no-cache, must-revalidate, proxy-revalidate",
        compress: nodeEnv === "production",
      },
    );
  };
  return (req: IncomingMessage, res: ServerResponse) => withRequestBasename(basePath, () => handleRequest(req, res));
}


let standaloneHtmlWorker: ReturnType<typeof createInitialHtmlWorker> | undefined;
/** Render server React elements (including async components) without hydration. */
export async function renderReactToHtml(element: unknown): Promise<string> {
  if (!standaloneHtmlWorker) {
    standaloneHtmlWorker = createInitialHtmlWorker(process.cwd());
    process.once("exit", disposeReactHtmlRenderer);
  }
  const flightData = await renderRSCToString({model: element} as ClientNavigationPayload, {
    moduleMap: {},
    onError: (error: unknown) => { console.error("[webframez-react] HTML render failed", error); },
  });
  return standaloneHtmlWorker.renderFromFlightData({flightData, moduleMap: {}});
}

/** Release the lazily created HTML worker during server shutdown. */
export function disposeReactHtmlRenderer(): void {
  process.removeListener("exit", disposeReactHtmlRenderer);
  standaloneHtmlWorker?.dispose();
  standaloneHtmlWorker = undefined;
}
