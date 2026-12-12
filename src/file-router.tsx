import { reportRouteError, type RouteErrorHook } from "./report-error";
import { measure } from "./timing";
import fs from "node:fs";
import Module from "node:module";
import path from "node:path";
import React from "react";
import { normalizeHeadConfig } from "./head";
import { RouteChildren, injectRouteChildren } from "./router-runtime";
import type {
  AbortRouteOptions,
  ErrorModule,
  ErrorPageProps,
  HeadConfig,
  LayoutModule,
  PageDataResolver,
  PageProps,
  PageModule,
  RouteContext,
  RouteDataHook,
  RouteRequestContext,
  RouteMiddlewareConfig,
  RouteMiddlewareRegistry,
  RouteMiddlewareResult,
  RouteParams,
  RouteSearchParams,
} from "./types";

type RouteEntry = {
  filePath: string;
  segments: string[];
  staticCount: number;
  catchAllCount: number;
};

type ResolveInput = {
  prefetch?: boolean;
  pathname: string;
  routeVersion?: string;
  searchParams: RouteSearchParams;
  cookies?: Record<string, string>;
  request?: RouteRequestContext;
};

// Transitive dependencies (e.g. scheduler) must resolve from their importer.
const FORCED_PACKAGE_REQUESTS = [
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
] as const;
let forcedPackageResolutionInstalled = false;

type RouteAbort = {
  __webframezRouteAbort: true;
  statusCode: number;
  message: string;
  payload?: unknown;
};

export type ResolvedRoute = {
  statusCode: number;
  model: React.ReactNode;
  head: HeadConfig;
  context: RouteContext;
  contextModel?: React.ReactNode;
  pageModel?: React.ReactNode;
};

function normalizePathname(pathname: string) {
  const trimmed = pathname.replace(/\/+$/, "") || "/";
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

function splitSegments(pathname: string) {
  const normalized = normalizePathname(pathname);
  if (normalized === "/") {
    return [];
  }

  return normalized.slice(1).split("/").filter(Boolean);
}

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const result: string[] = [];
  const stack = [dir];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }

    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name === "index.js") {
        result.push(fullPath);
      }
    }
  }

  return result;
}

function readSearchParams(urlSearchParams: URLSearchParams): RouteSearchParams {
  const output: RouteSearchParams = {};

  for (const [key, value] of urlSearchParams) {
    if (!Object.hasOwn(output, key)) {
      Object.defineProperty(output, key, { value, enumerable: true, writable: true, configurable: true });
    } else {
      const current = output[key];
      if (Array.isArray(current)) current.push(value);
      else output[key] = [current, value];
    }
  }

  return output;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MANAGED_HEAD_ATTR = "data-webframez-head";

function createManagedAttributes() {
  return `${MANAGED_HEAD_ATTR}="true"`;
}

function shouldForcePackageResolution(request: string) {
  return FORCED_PACKAGE_REQUESTS.some(
    (candidate) => request === candidate || request.startsWith(`${candidate}/`),
  );
}

function installForcedPackageResolution() {
  if (forcedPackageResolutionInstalled) {
    return;
  }

  const moduleWithPrivateResolver = Module as typeof Module & {
    _resolveFilename: (
      request: string,
      parent: NodeModule | null | undefined,
      isMain: boolean,
      options?: Record<string, unknown>,
    ) => string;
    _nodeModulePaths: (from: string) => string[];
  };
  const originalResolveFilename = moduleWithPrivateResolver._resolveFilename;
  const rootParent = {
    id: "__webframez_react_runtime__",
    filename: path.join(process.cwd(), "__webframez_react_runtime__.js"),
    path: process.cwd(),
    paths: moduleWithPrivateResolver._nodeModulePaths(process.cwd()),
  } as NodeModule & { paths: string[] };

  moduleWithPrivateResolver._resolveFilename = function patchedResolveFilename(
    request,
    parent,
    isMain,
    options,
  ) {
    if (typeof request === "string" && shouldForcePackageResolution(request)) {
      try {
        return originalResolveFilename.call(this, request, rootParent, false, options);
      } catch {
        // Fall through to Node's default resolver.
      }
    }

    return originalResolveFilename.call(this, request, parent, isMain, options);
  };
  forcedPackageResolutionInstalled = true;
}

function toRouteEntry(pagesDir: string, filePath: string): RouteEntry | null {
  const normalized = filePath.replace(/\\/g, "/");
  if (!normalized.endsWith("/index.js")) {
    return null;
  }

  const relativeDir = path
    .dirname(path.relative(pagesDir, filePath))
    .replace(/\\/g, "/");
  const segments = relativeDir === "." ? [] : relativeDir.split("/").filter(Boolean);
  const staticCount = segments.filter((segment) => !segment.startsWith("[")).length;
  const catchAllCount = segments.filter(
    (segment) => segment.startsWith("[...") && segment.endsWith("]"),
  ).length;

  return {
    filePath,
    segments,
    staticCount,
    catchAllCount,
  };
}

function matchRoute(entry: RouteEntry, targetSegments: string[]): RouteParams | null {
  const params: RouteParams = {};

  for (let index = 0; index < entry.segments.length; index += 1) {
    const routeSegment = entry.segments[index];
    const isCatchAll =
      routeSegment.startsWith("[...") && routeSegment.endsWith("]");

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

function mergeHead(...configs: Array<HeadConfig | undefined>) {
  const merged: HeadConfig = {
    meta: [],
    links: [],
    scripts: [],
    html: [],
  };

  for (const candidate of configs) {
    const config = normalizeHeadConfig(candidate, merged.basename);
    if (!config) {
      continue;
    }
    const hasOwn = (key: keyof HeadConfig) =>
      Object.prototype.hasOwnProperty.call(config, key);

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
      merged.html?.push(...(Array.isArray(config.html) ? config.html : [config.html]));
    }
    if (config.bodyStartHtml) {
      merged.bodyStartHtml = [merged.bodyStartHtml, config.bodyStartHtml]
        .filter(Boolean)
        .join("\n");
    }
    if (config.bodyEndHtml) {
      merged.bodyEndHtml = [merged.bodyEndHtml, config.bodyEndHtml]
        .filter(Boolean)
        .join("\n");
    }
  }

  return merged;
}

function renderGenericAttributes(entry: Record<string, unknown>, excluded: string[] = []) {
  return Object.entries(entry)
    .filter(
      ([key, value]) =>
        !excluded.includes(key) &&
        value !== undefined &&
        value !== null &&
        value !== false,
    )
    .map(([key, value]) =>
      value === true ? key : `${key}=\"${escapeHtml(String(value))}\"`,
    )
    .join(" ");
}

export function renderHeadToString(head: HeadConfig) {
  const normalizedHead = normalizeHeadConfig(head) ?? head;
  const tags: string[] = [];

  if (normalizedHead.description) {
    tags.push(
      `<meta ${createManagedAttributes()} name=\"description\" content=\"${escapeHtml(normalizedHead.description)}\" />`
    );
  }

  if (normalizedHead.favicon) {
    tags.push(
      `<link ${createManagedAttributes()} rel=\"icon\" href=\"${escapeHtml(normalizedHead.favicon)}\" />`
    );
  }

  for (const meta of normalizedHead.meta ?? []) {
    const attrs = Object.entries(meta)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => `${key}=\"${escapeHtml(String(value))}\"`)
      .join(" ");
    tags.push(`<meta ${createManagedAttributes()} ${attrs} />`);
  }

  for (const link of normalizedHead.links ?? []) {
    const attrs = Object.entries(link)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => `${key}=\"${escapeHtml(String(value))}\"`)
      .join(" ");
    tags.push(`<link ${createManagedAttributes()} ${attrs} />`);
  }

  for (const script of normalizedHead.scripts ?? []) {
    if (script.html) {
      tags.push(script.html);
      continue;
    }

    const attrs = renderGenericAttributes(script as Record<string, unknown>, [
      "content",
      "html",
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

// A fresh virtual parent on invalidation lets Node collect old module.children
// graphs, including on watch reloads. Only compiled code is shared across requests.
function createPageLoader(pagesDir: string) {
  const parent = path.resolve(pagesDir, "__webframez_pages__.cjs");
  const load = Module.createRequire(parent);
  const loaded = new Map<string, unknown>();
  const files = new Map<string, boolean>();
  const root = (fs.existsSync(pagesDir) ? fs.realpathSync(pagesDir) : path.resolve(pagesDir)) + path.sep;

  function exists(filename: string) {
    if (!files.has(filename)) files.set(filename, fs.existsSync(filename));
    return files.get(filename)!;
  }

  function resolveModule<T>(filename: string): T {
    if (!loaded.has(filename)) loaded.set(filename, load(path.resolve(filename)));
    return loaded.get(filename) as T;
  }

  function invalidate() {
    const seen = new Set<NodeModule>();
    function visit(entry: NodeModule | undefined) {
      if (!entry || seen.has(entry) || !entry.filename.startsWith(root)) return;
      seen.add(entry);
      for (const child of entry.children) visit(child);
      if (load.cache[entry.filename] === entry) delete load.cache[entry.filename];
    }

    for (const filename of loaded.keys()) {
      // The file may already have been deleted by a rebuild.
      const relative = path.relative(pagesDir, filename);
      visit(load.cache[path.join(root, relative)] ?? load.cache[path.resolve(filename)]);
    }
    loaded.clear();
  }

  return { resolveModule, invalidate, exists };
}

async function resolveHead<TContext extends RouteContext | ErrorPageProps>(
  candidate: { Head?: (context: TContext) => HeadConfig | Promise<HeadConfig> },
  context: TContext
) {
  if (!candidate.Head) {
    return undefined;
  }

  return candidate.Head(context);
}

async function resolvePageData<TData>(
  candidate: { Data?: PageDataResolver<TData> },
  context: RouteContext
) {
  if (!candidate.Data) {
    return undefined;
  }

  return candidate.Data(context);
}

function findBestMatch(entries: RouteEntry[], pathname: string) {
  const targetSegments = splitSegments(pathname);

  // buildRouteEntries already sorts the most specific routes first.
  for (const entry of entries) {
    const params = matchRoute(entry, targetSegments);
    if (params) {
      return { entry, params };
    }
  }

  return null;
}

function normalizeAbortStatus(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 404;
  }

  const normalized = Math.trunc(value);
  if (normalized < 100 || normalized > 599) {
    return 404;
  }

  return normalized;
}

function createAbort(options?: AbortRouteOptions): RouteAbort {
  return {
    __webframezRouteAbort: true,
    statusCode: normalizeAbortStatus(options?.status),
    message: options?.message?.trim() || "Page not found",
    payload: options?.payload,
  };
}

function isRouteAbort(value: unknown): value is RouteAbort {
  if (!value || typeof value !== "object") {
    return false;
  }

  try {
    return (value as RouteAbort).__webframezRouteAbort === true;
  } catch {
    return false;
  }
}

export function createFileRouter(options: { pagesDir: string; onData?: RouteDataHook; onError?: RouteErrorHook; onTiming?: import("./types").RenderTimingHook }) {
  installForcedPackageResolution();

  const pagesDir = options.pagesDir;
  const onData = options.onData;
  const layoutPath = path.join(pagesDir, "layout.js");
  const errorPath = path.join(pagesDir, "errors.js");
  const middlewaresPath = path.join(pagesDir, "middlewares.js");
  let loader = createPageLoader(pagesDir);
  let routeIndex: { version?: string; entries: RouteEntry[] } | undefined;

  function buildRouteEntries(version?: string) {
    if (version !== undefined && routeIndex?.version === version) {
      return routeIndex.entries;
    }

    if (routeIndex) {
      loader.invalidate();
      loader = createPageLoader(pagesDir);
    }
    const files = walkFiles(pagesDir);
    const entries = files
      .map((filePath) => toRouteEntry(pagesDir, filePath))
      .filter((entry): entry is RouteEntry => entry !== null)
      .sort((a, b) => {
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

  async function renderError(
    context: RouteContext,
    statusCode: number,
    message: string,
    payload?: unknown
  ): Promise<ResolvedRoute> {
    const errorProps: ErrorPageProps = {
      ...context,
      statusCode,
      message,
      payload,
    };

    const layoutModule = loader.exists(layoutPath)
      ? loader.resolveModule<LayoutModule>(layoutPath)
      : null;

    if (!loader.exists(errorPath)) {
      const fallback = (
        <main style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
          <h1>{statusCode}</h1>
          <p>{message}</p>
        </main>
      );

      return {
        statusCode,
        model: fallback,
        head: {
          title: `${statusCode} - ${message}`,
        },
        context: errorProps,
      };
    }

    const errorModule = loader.resolveModule<ErrorModule>(errorPath);
    const errorNode = await errorModule.default(errorProps);

    const layoutHead = layoutModule
      ? await resolveHead(layoutModule, context)
      : undefined;
    const errorHead = await resolveHead(errorModule, errorProps);

    const layoutNode = layoutModule
      ? await layoutModule.default(context)
      : null;
    const model = layoutNode
      ? injectRouteChildren(layoutNode, errorNode)
      : errorNode;
    const contextModel = layoutNode
      ? injectRouteChildren(layoutNode, <RouteChildren />)
      : undefined;

    return {
      statusCode,
      model,
      contextModel,
      pageModel: errorNode,
      head: mergeHead(layoutHead, errorHead),
      context: errorProps,
    };
  }

  function normalizeMiddlewareNames(config?: RouteMiddlewareConfig) {
    if (!config) {
      return [];
    }

    return Array.isArray(config) ? config : [config];
  }

  function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (!value || typeof value !== "object") {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  }

  function mergeRouteData(currentData: unknown, nextData: RouteMiddlewareResult | unknown) {
    if (typeof nextData === "undefined") {
      return currentData;
    }

    if (isPlainObject(currentData) && isPlainObject(nextData)) {
      return {
        ...currentData,
        ...nextData,
      };
    }

    return nextData;
  }

  async function resolveMiddlewares(
    config: RouteMiddlewareConfig | undefined,
    context: RouteContext,
  ) {
    const middlewareNames = normalizeMiddlewareNames(config);
    const requiresNamedMiddleware = middlewareNames.length > 0;

    if (!loader.exists(middlewaresPath)) {
      if (!requiresNamedMiddleware) {
        return context;
      }

      throw createAbort({
        status: 500,
        message: `Invalid middleware '${middlewareNames[0]}'`,
      });
    }

    const middlewareModule = loader.resolveModule<{ middlewares?: RouteMiddlewareRegistry }>(
      middlewaresPath,
    );
    const registry = middlewareModule.middlewares;
    if (!registry) {
      if (!requiresNamedMiddleware) {
        return context;
      }

      throw createAbort({
        status: 500,
        message: `Invalid middleware '${middlewareNames[0]}'`,
      });
    }

    const orderedMiddlewareNames =
      typeof registry["*"] === "function"
        ? ["*", ...middlewareNames]
        : middlewareNames;

    if (orderedMiddlewareNames.length === 0) {
      return context;
    }

    let nextContext: RouteContext = context;
    for (const middlewareName of orderedMiddlewareNames) {
      const middleware = registry[middlewareName];
      if (typeof middleware !== "function") {
        throw createAbort({
          status: 500,
          message: `Invalid middleware '${middlewareName}'`,
        });
      }

      nextContext.request.signal?.throwIfAborted();
      const middlewareData = await middleware(nextContext);
      nextContext = {
        ...nextContext,
        data: mergeRouteData(nextContext.data, middlewareData),
      };
    }

    return nextContext;
  }

  async function resolve(input: ResolveInput): Promise<ResolvedRoute> {
    const pathname = normalizePathname(input.pathname);
    const contextBase: RouteContext = {
      pathname,
      params: {},
      searchParams: input.searchParams,
      cookies: input.cookies ?? {},
      request: input.request ?? {
        host: null,
        pathname,
        originalPathname: pathname,
        headers: {},
      },
      abort: (options?: AbortRouteOptions) => {
        throw createAbort(options);
      },
    };
    let activeContext: RouteContext = contextBase;

    try {
      const entries = buildRouteEntries(input.routeVersion);
      const match = findBestMatch(entries, pathname);

      if (!match) {
        if (input.prefetch) return { statusCode: 204, model: null, head: {}, context: contextBase };
        return renderError(contextBase, 404, "Page not found");
      }

      const context: RouteContext = {
        ...contextBase,
        params: match.params,
      };
      activeContext = context;

      const pageModule = loader.resolveModule<PageModule>(match.entry.filePath);
      if (input.prefetch && pageModule.prefetch !== true) {
        return { statusCode: 204, model: null, head: {}, context };
      }
      const layoutModule = loader.exists(layoutPath)
        ? loader.resolveModule<LayoutModule>(layoutPath)
        : null;
      const middlewareContext = await measure(options.onTiming, "middleware", () => resolveMiddlewares(pageModule.middlewares, context));
      activeContext = middlewareContext;

      context.request.signal?.throwIfAborted();
      const pageData = await measure(options.onTiming, "data", () => resolvePageData(pageModule, middlewareContext));
      context.request.signal?.throwIfAborted();
      const pageContext: PageProps = {
        ...middlewareContext,
        data: mergeRouteData(middlewareContext.data, pageData),
      };
      activeContext = pageContext;

      const onDataResult =
        typeof onData === "function" ? await onData(pageContext) : undefined;
      const eventContext: PageProps = {
        ...pageContext,
        data: mergeRouteData(pageContext.data, onDataResult),
      };
      activeContext = eventContext;

      context.request.signal?.throwIfAborted();
      const pageNode = await pageModule.default(eventContext);
      context.request.signal?.throwIfAborted();
      const layoutHead = layoutModule
        ? await resolveHead(layoutModule, eventContext)
        : undefined;
      const pageHead = await resolveHead(pageModule, eventContext);

      const layoutNode = layoutModule
        ? await layoutModule.default(eventContext)
        : null;
      const model = layoutNode
        ? injectRouteChildren(layoutNode, pageNode)
        : pageNode;
      const contextModel = layoutNode
        ? injectRouteChildren(layoutNode, <RouteChildren />)
        : undefined;

      return {
        statusCode: 200,
        model,
        contextModel,
        pageModel: pageNode,
        head: mergeHead(layoutHead, pageHead),
        context: eventContext,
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
    readSearchParams,
  };
}

export function parseSearchParams(query: URLSearchParams): RouteSearchParams {
  return readSearchParams(query);
}
