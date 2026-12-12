import { recoverClientChunk } from "./chunk-recovery";
export { recoverClientChunk } from "./chunk-recovery";
import { createAuthFetch, installAuthForms, type AuthClientOptions } from "@webtypen/webframez-core/auth-client";
import React, { useEffect, useState, useRef } from "react";
import { hydrateRoot } from "react-dom/client";
import { createFromFetch, createFromReadableStream } from "react-server-dom-webpack/client";
import type { Root } from "react-dom/client";
import { RouteChildrenSlotProvider } from "@webtypen/webframez-react/route-slot";
import { normalizeHeadBasename, normalizeHeadConfig } from "./head";
import { injectRouteChildren } from "./router-runtime";
import type {
  ClientNavigationPayload,
  HeadConfig,
  HeadLinkTag,
  HeadMetaTag,
  HeadScriptTag,
} from "./types";

type ClientOptions = {
  rootId?: string;
  rscEndpoint?: string;
  auth?: AuthClientOptions | false;
};

export type RouterClient = {
  push: (href: string, options?: { prefetch?: "intent" }) => void;
  replace: (href: string) => void;
  refresh: () => void;
  refreshContext: () => void;
  prefetch?: (href: string) => void;
  invalidatePrefetch?: () => void;
};

const noopRouter: RouterClient = {
  push: () => {},
  replace: () => {},
  refresh: () => {},
  refreshContext: () => {},
};

export type CookieOptions = {
  path?: string;
  domain?: string;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
  maxAge?: number;
  expires?: Date;
};

export type CookieClient = {
  all: () => Record<string, string>;
  get: (name: string) => string | undefined;
  set: (name: string, value: string, options?: CookieOptions) => void;
  remove: (name: string, options?: Omit<CookieOptions, "maxAge" | "expires">) => void;
};

const RouterContext: React.Context<RouterClient | null> | null =
  typeof (React as unknown as { createContext?: unknown }).createContext === "function"
    ? React.createContext<RouterClient | null>(null)
    : null;
const GLOBAL_ROUTER_KEY = "__WEBFRAMEZ_ROUTER__";
const GLOBAL_BUILD_ID_KEY = "__WEBFRAMEZ_REACT_BUILD_ID";
const BUILD_ID_HEADER = "x-webframez-react-build";
const MANAGED_HEAD_SELECTOR = "[data-webframez-head='true']";

type ManagedHeadTag =
  | { tagName: "meta"; attrs: HeadMetaTag }
  | { tagName: "link"; attrs: HeadLinkTag }
  | { tagName: "script"; attrs: HeadScriptTag }
  | { tagName: "html"; attrs: { html: string } };

function scrollToTop() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }

  const scroll = () => {
    window.scrollTo({ top: 0, left: 0 });
    if (document.scrollingElement) {
      document.scrollingElement.scrollTop = 0;
    }
    document.documentElement.scrollTop = 0;
    if (document.body) {
      document.body.scrollTop = 0;
    }
  };

  if (typeof window.requestAnimationFrame === "function") {
    window.requestAnimationFrame(scroll);
    return;
  }

  window.setTimeout(scroll, 0);
}

function normalizeClientBasePath(value?: string) {
  return normalizeHeadBasename(value) ?? "";
}

function stripPathPrefix(pathname: string, prefix: string) {
  if (!prefix) {
    return pathname || "/";
  }

  if (pathname === prefix) {
    return "/";
  }

  if (pathname.startsWith(`${prefix}/`)) {
    return pathname.slice(prefix.length) || "/";
  }

  return pathname || "/";
}

function joinBaseAndPath(basePath: string, pathname: string) {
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

function getGlobalRouteBasePath() {
  if (typeof window === "undefined") {
    return normalizeClientBasePath(
      (globalThis as { __RSC_ROUTE_BASE_PATH?: string }).__RSC_ROUTE_BASE_PATH,
    );
  }

  return normalizeClientBasePath(
    (window as Window & { __RSC_ROUTE_BASE_PATH?: string }).__RSC_ROUTE_BASE_PATH,
  );
}

function resolveRouteRequestPath(pathname: string) {
  if (typeof window === "undefined") {
    return pathname || "/";
  }

  const visibleBasename = normalizeClientBasePath(
    (window as Window & { __RSC_BASENAME?: string }).__RSC_BASENAME,
  );
  const routeBasePath = getGlobalRouteBasePath();
  const relativePath = stripPathPrefix(pathname || "/", visibleBasename);

  return joinBaseAndPath(routeBasePath, relativePath);
}

function resolveRscEndpoint(defaultEndpoint: string) {
  if (typeof window === "undefined") {
    return defaultEndpoint;
  }

  const runtimeEndpoint = (window as Window & { __RSC_ENDPOINT?: string }).__RSC_ENDPOINT;
  return typeof runtimeEndpoint === "string" && runtimeEndpoint.trim() !== ""
    ? runtimeEndpoint
    : defaultEndpoint;
}

function getRuntimeBuildId() {
  if (typeof window === "undefined") {
    return "";
  }

  const value = (window as Window & { __WEBFRAMEZ_REACT_BUILD_ID?: string })[
    GLOBAL_BUILD_ID_KEY
  ];
  return typeof value === "string" ? value : "";
}

function hasBuildMismatch(nextBuildId: string | null) {
  const currentBuildId = getRuntimeBuildId();
  return !!currentBuildId && !!nextBuildId && currentBuildId !== nextBuildId;
}

function fullReloadTo(url: URL) {
  if (typeof window === "undefined") {
    return;
  }

  window.location.assign(`${url.pathname}${url.search}${url.hash}`);
}

function readGlobalRouter() {
  if (typeof window === "undefined") {
    return null;
  }

  const value = (window as Window & { __WEBFRAMEZ_ROUTER__?: RouterClient })[GLOBAL_ROUTER_KEY];
  return value ?? null;
}

function writeGlobalRouter(router: RouterClient) {
  if (typeof window === "undefined") {
    return;
  }

  (window as Window & { __WEBFRAMEZ_ROUTER__?: RouterClient })[GLOBAL_ROUTER_KEY] = router;
}

function isThenable<T = unknown>(value: unknown): value is PromiseLike<T> {
  return (
    !!value &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

function useResolvedNode(node: React.ReactNode): React.ReactNode {
  return isThenable<React.ReactNode>(node) ? React.use(node) : node;
}

function useResolvedTreeNode(node: React.ReactNode): React.ReactNode {
  const resolvedNode = useResolvedNode(node);

  if (Array.isArray(resolvedNode)) {
    let changed = false;
    const nextChildren = resolvedNode.map((child) => {
      const nextChild = useResolvedTreeNode(child);
      if (nextChild !== child) {
        changed = true;
      }
      return nextChild;
    });

    return changed ? nextChildren : resolvedNode;
  }

  if (!React.isValidElement(resolvedNode)) {
    return resolvedNode;
  }

  const props = resolvedNode.props as { children?: React.ReactNode };
  if (!("children" in props)) {
    return resolvedNode;
  }

  const nextChildren = useResolvedTreeNode(props.children);
  if (nextChildren === props.children) {
    return resolvedNode;
  }

  if (Array.isArray(nextChildren)) {
    return React.cloneElement(resolvedNode, undefined, ...nextChildren);
  }

  return React.cloneElement(resolvedNode, undefined, nextChildren);
}

function parseBrowserCookies() {
  const result: Record<string, string> = {};
  const raw = typeof document === "undefined" ? "" : document.cookie;
  if (!raw || raw.trim() === "") {
    return result;
  }

  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    const name = eqIndex >= 0 ? trimmed.slice(0, eqIndex).trim() : trimmed;
    const value = eqIndex >= 0 ? trimmed.slice(eqIndex + 1) : "";
    if (!name) {
      continue;
    }
    result[name] = decodeURIComponent(value);
  }

  return result;
}

function buildCookieString(name: string, value: string, options: CookieOptions = {}) {
  const cookieParts = [`${name}=${encodeURIComponent(value)}`];

  if (options.path) {
    cookieParts.push(`Path=${options.path}`);
  }
  if (options.domain) {
    cookieParts.push(`Domain=${options.domain}`);
  }
  if (typeof options.maxAge === "number") {
    cookieParts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  }
  if (options.expires) {
    cookieParts.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.sameSite) {
    cookieParts.push(`SameSite=${options.sameSite}`);
  }
  if (options.secure) {
    cookieParts.push("Secure");
  }

  return cookieParts.join("; ");
}

export function useCookie(): CookieClient {
  return React.useMemo(
    () => ({
      all: () => parseBrowserCookies(),
      get: (name) => parseBrowserCookies()[name],
      set: (name, value, options) => {
        if (typeof document === "undefined") {
          return;
        }
        document.cookie = buildCookieString(name, value, options);
        readGlobalRouter()?.invalidatePrefetch?.();
      },
      remove: (name, options) => {
        if (typeof document === "undefined") {
          return;
        }
        document.cookie = buildCookieString(name, "", {
          ...(options ?? {}),
          maxAge: 0,
        });
        readGlobalRouter()?.invalidatePrefetch?.();
      },
    }),
    []
  );
}

export function useRouter(): RouterClient {
  const value = RouterContext ? React.useContext(RouterContext) : null;
  if (!value) {
    const globalRouter = readGlobalRouter();
    if (globalRouter) {
      return globalRouter;
    }
    if (typeof window === "undefined") {
      return noopRouter;
    }
    throw new Error("useRouter must be used inside mountWebframezClient()");
  }
  return value;
}

function LoaderBar({ active }: { active: boolean }) {
  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100%",
        height: 3,
        zIndex: 9999,
        transformOrigin: "left",
        transform: active ? "scaleX(1)" : "scaleX(0)",
        transition: "transform 180ms ease",
        background: "linear-gradient(90deg, #0ea5e9, #22c55e)",
      }}
    />
  );
}

function appendManagedMetaTag(meta: HeadMetaTag) {
  const element = document.createElement("meta");
  element.setAttribute("data-webframez-head", "true");

  const entries = Object.entries(meta).filter(([, value]) => Boolean(value));
  for (const [key, value] of entries) {
    element.setAttribute(key, String(value));
  }

  document.head.appendChild(element);
}

function appendManagedLinkTag(link: HeadLinkTag) {
  const element = document.createElement("link");
  element.setAttribute("data-webframez-head", "true");

  const entries = Object.entries(link).filter(([, value]) => Boolean(value));
  for (const [key, value] of entries) {
    element.setAttribute(key, String(value));
  }

  document.head.appendChild(element);
}

function appendManagedScriptTag(script: HeadScriptTag) {
  if (script.html) {
    appendManagedHtmlTag(script.html);
    return;
  }

  const element = document.createElement("script");
  element.setAttribute("data-webframez-head", "true");

  const entries = Object.entries(script).filter(
    ([key, value]) =>
      key !== "content" &&
      key !== "html" &&
      value !== undefined &&
      value !== null &&
      value !== false,
  );
  for (const [key, value] of entries) {
    if (value === true) {
      element.setAttribute(key, "");
    } else {
      element.setAttribute(key, String(value));
    }
  }
  if (script.content) {
    element.textContent = script.content;
  }

  document.head.appendChild(element);
}

function appendManagedHtmlTag(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const node of Array.from(template.content.childNodes)) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      (node as Element).setAttribute("data-webframez-head", "true");
    }
    document.head.appendChild(node);
  }
}

function createManagedHeadKey(tagName: string, attrs: Record<string, unknown>) {
  const normalizedEntries = Object.entries(attrs)
    .filter(([key, value]) => key !== "data-webframez-head" && Boolean(value))
    .map(([key, value]) => [key.toLowerCase(), String(value)] as const)
    .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey));

  return `${tagName.toLowerCase()}:${normalizedEntries
    .map(([key, value]) => `${key}=${value}`)
    .join(";")}`;
}

function createManagedElementKey(element: Element) {
  const isScript = element.tagName.toLowerCase() === "script";
  const attrs: Record<string, string | boolean> = {};
  if (isScript && element.textContent) attrs.content = element.textContent;
  for (const attr of Array.from(element.attributes)) {
    // Boolean HTML attributes serialize as empty strings in the DOM.
    attrs[attr.name] = isScript && (attr.name === "async" || attr.name === "defer") ? true : attr.value;
  }

  return createManagedHeadKey(element.tagName, attrs);
}

function collectManagedHeadTags(head: HeadConfig): ManagedHeadTag[] {
  const tags: ManagedHeadTag[] = [];

  if (head.description) {
    tags.push({
      tagName: "meta",
      attrs: {
        name: "description",
        content: head.description,
      },
    });
  }

  if (head.favicon) {
    tags.push({
      tagName: "link",
      attrs: {
        rel: "icon",
        href: head.favicon,
      },
    });
  }

  for (const meta of head.meta ?? []) {
    tags.push({ tagName: "meta", attrs: meta });
  }

  for (const link of head.links ?? []) {
    tags.push({ tagName: "link", attrs: link });
  }

  for (const script of head.scripts ?? []) {
    tags.push({ tagName: "script", attrs: script });
  }

  for (const html of head.html ?? []) {
    if (typeof html === "string" && html.trim() !== "") {
      tags.push({ tagName: "html", attrs: { html } });
    }
  }

  return tags;
}

function applyHead(head: HeadConfig) {
  if (typeof document === "undefined") {
    return;
  }

  const normalizedHead = normalizeHeadConfig(head) ?? head;
  document.body.className = normalizedHead.bodyClassName || "";

  document.title = normalizedHead.title || "Webframez React";

  const missingTags = new Map(
    collectManagedHeadTags(normalizedHead).map(tag => [createManagedHeadKey(tag.tagName, tag.attrs), tag] as const),
  );

  for (const managedNode of document.head.querySelectorAll(MANAGED_HEAD_SELECTOR)) {
    if (!missingTags.delete(createManagedElementKey(managedNode))) {
      managedNode.remove();
    }
  }

  for (const tag of missingTags.values()) {
    if (tag.tagName === "meta") {
      appendManagedMetaTag(tag.attrs);
    } else if (tag.tagName === "link") {
      appendManagedLinkTag(tag.attrs);
    } else if (tag.tagName === "script") {
      appendManagedScriptTag(tag.attrs);
    } else {
      appendManagedHtmlTag(tag.attrs.html);
    }
  }
}

function applyHeadRuntimeGlobals(head: HeadConfig) {
  if (typeof window === "undefined") {
    return;
  }

  const normalizedBasename = normalizeHeadBasename(head.basename);
  const normalizedRouteBasePath = normalizeHeadBasename(
    head.routeBasePath,
  );
  const normalizedTransportBasePath = normalizeHeadBasename(
    head.transportBasePath,
  );
  (window as Window & { __RSC_BASENAME?: string }).__RSC_BASENAME = normalizedBasename ?? "";
  (window as Window & { __RSC_ROUTE_BASE_PATH?: string }).__RSC_ROUTE_BASE_PATH =
    normalizedRouteBasePath ?? "";
  if (normalizedTransportBasePath !== undefined) {
    (window as Window & { __RSC_ENDPOINT?: string }).__RSC_ENDPOINT =
      joinBaseAndPath(normalizedTransportBasePath, "/rsc");
  }
}

function createReadableStreamFromString(value: string) {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const prefix = "wfz:base64:";
      const bytes = value.startsWith(prefix)
        ? Uint8Array.from(atob(value.slice(prefix.length)), char => char.charCodeAt(0))
        : encoder.encode(value);
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function readInitialPayload(): Promise<ClientNavigationPayload> | null {
  if (typeof window === "undefined") {
    return null;
  }

  const value = (window as Window & { __RSC_INITIAL_PAYLOAD?: unknown }).__RSC_INITIAL_PAYLOAD;
  if (typeof value !== "string" || value === "") {
    return null;
  }

  delete (window as Window & { __RSC_INITIAL_PAYLOAD?: unknown }).__RSC_INITIAL_PAYLOAD;
  return createFromReadableStream(
    createReadableStreamFromString(value)
  ) as Promise<ClientNavigationPayload>;
}

function createInitialResponse(rscEndpoint: string) {
  const endpoint = resolveRscEndpoint(rscEndpoint);
  const requestPath = resolveRouteRequestPath(window.location.pathname);

  return (
    readInitialPayload() ??
    (createFromFetch(
      fetch(
        `${endpoint}?path=${encodeURIComponent(requestPath)}&search=${encodeURIComponent(window.location.search)}`,
        {
          cache: "no-store",
          credentials: "same-origin",
          headers: {
            Accept: "text/x-component",
            "X-Webframez-RSC-Version": "2",
          },
        }
      )
    ) as Promise<ClientNavigationPayload>)
  );
}

function navigationUrl(href: string) {
  const base = href.startsWith("?") || href.startsWith("#") ? window.location.href : window.location.origin;
  return new URL(href, base);
}

function flightUrl(url: URL, rscEndpoint: string) {
  const endpoint = resolveRscEndpoint(rscEndpoint);
  const requestPath = resolveRouteRequestPath(url.pathname);
  return `${endpoint}?path=${encodeURIComponent(requestPath)}&search=${encodeURIComponent(url.search)}`;
}

function requestFlight(endpoint: string, signal: AbortSignal, prefetch = false) {
  return fetch(endpoint, {
    signal,
    cache: "no-store",
    credentials: prefetch ? "omit" : "same-origin",
    ...(prefetch ? { mode: "same-origin", redirect: "error" } as const : {}),
    headers: {
      Accept: "text/x-component",
      "X-Webframez-RSC-Version": "2",
      ...(prefetch ? { "X-Webframez-Prefetch": "intent" } : {}),
    },
  });
}

// Keep only the most recent public intent, scoped to this mounted router.
function createIntentPrefetch(rscEndpoint: string) {
  const ttl = 5_000;
  const starts: number[] = [];
  let current: {
    endpoint: string;
    buildId: string;
    expires: number;
    timer: number;
    controller: AbortController;
    response: Promise<Response | null>;
  } | null = null;

  function invalidate() {
    if (!current) return;
    window.clearTimeout(current.timer);
    current.controller.abort();
    current = null;
  }

  function allowed() {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const runtime = window as Window & { __WEBFRAMEZ_AUTH_FETCH_INSTALLED__?: boolean };
    return !connection?.saveData && !document.hidden && !runtime.__WEBFRAMEZ_AUTH_FETCH_INSTALLED__
      && !document.querySelector('meta[name="webframez-auth"]');
  }

  function start(href: string) {
    const buildId = getRuntimeBuildId();
    if (!buildId || !allowed() || href.startsWith("#")) return;
    const url = navigationUrl(href);
    if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;

    const endpoint = flightUrl(url, rscEndpoint);
    const now = Date.now();
    if (current?.endpoint === endpoint && current.buildId === buildId && current.expires > now) return;
    invalidate();

    // Aborting a request cannot undo work already started on the server.
    while (starts.length && starts[0] <= now - ttl) starts.shift();
    if (starts.length >= 4) return;
    starts.push(now);

    const controller = new AbortController();
    const response = requestFlight(endpoint, controller.signal, true).then(result => {
      if (result.status === 200 && !result.redirected && result.headers.get("X-Webframez-Prefetch") === "public"
        && result.headers.get(BUILD_ID_HEADER) === buildId && result.headers.get("Content-Type")?.split(";")[0] === "text/x-component") {
        return result;
      }
      controller.abort();
      return null;
    }).catch(() => null);
    current = { endpoint, buildId, expires: now + ttl, timer: window.setTimeout(invalidate, ttl), controller, response };
  }

  async function consume(endpoint: string, signal: AbortSignal) {
    const entry = current;
    if (!entry || entry.endpoint !== endpoint || entry.expires <= Date.now() || !allowed()) {
      invalidate();
      return null;
    }

    // A click promotes the request to a navigation. Its lifetime now follows the navigation signal.
    window.clearTimeout(entry.timer);
    signal.addEventListener("abort", invalidate, { once: true });
    try {
      const response = await entry.response;
      if (!response || current !== entry || entry.buildId !== getRuntimeBuildId()) return null;

      // Decode only on click, never execute page modules on hover.
      const payload = await (createFromFetch(Promise.resolve(response)) as Promise<ClientNavigationPayload>);
      if (current !== entry || !allowed() || payload.version !== 2 || payload.head.meta?.some(meta => meta.name === "webframez-auth")) return null;
      current = null;
      return payload;
    } catch {
      return null;
    } finally {
      signal.removeEventListener("abort", invalidate);
      if (current === entry) invalidate();
    }
  }

  return { start, consume, invalidate };
}

function createApp(initialResponse: Promise<ClientNavigationPayload>, rscEndpoint: string, rootId: string) {
  const prefetch = createIntentPrefetch(rscEndpoint);

  return function App() {
    const initialPayload = React.use(initialResponse);
    const hasInitialSplitTree =
      typeof initialPayload.contextModel !== "undefined" &&
      typeof initialPayload.pageModel !== "undefined";
    const [tree, setTree] = useState<React.ReactNode>(initialPayload.model);
    const [contextTree, setContextTree] = useState<React.ReactNode | undefined>(
      initialPayload.contextModel,
    );
    const [pageTree, setPageTree] = useState<React.ReactNode | undefined>(
      initialPayload.pageModel,
    );
    const [head, setHead] = useState<HeadConfig>(initialPayload.head);
    const [pending, setPending] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [renderSplitTree, setRenderSplitTree] = useState(hasInitialSplitTree);

    const navigationRequest = useRef<AbortController | null>(null);
    const currentRoute = useRef(window.location.pathname + window.location.search);

    async function fetchRoutePayload(url: URL, signal: AbortSignal, useIntent: boolean) {
      const endpoint = flightUrl(url, rscEndpoint);
      if (useIntent) {
        const payload = await prefetch.consume(endpoint, signal);
        if (payload) return payload;
        if (signal.aborted) throw signal.reason;
      } else {
        prefetch.invalidate();
      }

      const fetchResponse = await requestFlight(endpoint, signal);

      if (hasBuildMismatch(fetchResponse.headers.get(BUILD_ID_HEADER))) {
        fullReloadTo(url);
        return await new Promise<ClientNavigationPayload>(() => {});
      }

      const response = createFromFetch(Promise.resolve(fetchResponse));

      return await (response as Promise<ClientNavigationPayload>);
    }

    async function navigate(url: URL, mode: "push" | "replace" | "none" = "push", useIntent = false) {
      navigationRequest.current?.abort();
      const request = new AbortController();
      navigationRequest.current = request;
      setPending(true);

      try {
        const nextPayload = await fetchRoutePayload(url, request.signal, useIntent);
        if (request.signal.aborted || navigationRequest.current !== request) return;
        applyHeadRuntimeGlobals(nextPayload.head);
        setHead(nextPayload.head);
        setTree(nextPayload.model);
        setContextTree(nextPayload.contextModel);
        setPageTree(nextPayload.pageModel);
        setRenderSplitTree(false);

        currentRoute.current = url.pathname + url.search;
        const nextHref = currentRoute.current + url.hash;
        if (mode === "replace") {
          history.replaceState(null, "", nextHref);
          scrollToTop();
        } else if (mode === "push") {
          history.pushState(null, "", nextHref);
          scrollToTop();
        }
      } catch (error) {
        if (request.signal.aborted || navigationRequest.current !== request) return;
        setContextTree(undefined);
        setPageTree(undefined);
        setRenderSplitTree(false);
        console.error("[webframez-react] Failed to render route", error);
        fullReloadTo(url);
        setTree(<p>Failed to load route.</p>);
      } finally {
        if (navigationRequest.current === request) {
          // A resolved Flight root can still have pending Suspense boundaries.
          navigationRequest.current = null;
          setPending(false);
        }
      }
    }

    async function refreshContext() {
      await navigate(new URL(window.location.href), "none");
    }

    useEffect(() => {
      applyHead(head);
    }, [head]);

    useEffect(() => {
      const root = document.getElementById(rootId);
      if (!root || !pending) return;
      root.setAttribute("aria-busy", "true");
      const blockStaleAction = (event: Event) => {
        const target = event.target as Element | null;
        if (event.type === "click" && target?.closest?.("a[href]")) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      root.addEventListener("click", blockStaleAction, true);
      root.addEventListener("submit", blockStaleAction, true);
      return () => {
        root.removeAttribute("aria-busy");
        root.removeEventListener("click", blockStaleAction, true);
        root.removeEventListener("submit", blockStaleAction, true);
      };
    }, [pending]);

    useEffect(() => {
      setMounted(true);

      const onPopState = () => {
        const url = new URL(window.location.href);
        if (url.pathname + url.search === currentRoute.current) {
          // Fragment navigation is native. Cancel a superseded request on history traversal.
          navigationRequest.current?.abort();
          return;
        }
        void navigate(url, "none");
      };

      window.addEventListener("popstate", onPopState);
      window.addEventListener("pagehide", prefetch.invalidate);
      window.addEventListener("storage", prefetch.invalidate);
      document.addEventListener("submit", prefetch.invalidate, true);

      return () => {
        window.removeEventListener("popstate", onPopState);
        window.removeEventListener("pagehide", prefetch.invalidate);
        window.removeEventListener("storage", prefetch.invalidate);
        document.removeEventListener("submit", prefetch.invalidate, true);
        prefetch.invalidate();
        navigationRequest.current?.abort();
      };
    }, []);

    const routerValue = React.useMemo<RouterClient>(
      () => ({
        prefetch: (href: string) => {
          if (!navigationRequest.current) prefetch.start(href);
        },
        invalidatePrefetch: prefetch.invalidate,
        push: (href, options) => {
          void navigate(navigationUrl(href), "push", options?.prefetch === "intent");
        },
        replace: (href: string) => {
          void navigate(navigationUrl(href), "replace");
        },
        refresh: () => {
          void navigate(new URL(window.location.href), "none");
        },
        refreshContext: () => {
          void refreshContext();
        },
      }),
      []
    );
    writeGlobalRouter(routerValue);

    const resolvedContextTree = useResolvedTreeNode(contextTree);
    const resolvedPageTree = useResolvedTreeNode(pageTree);
    const renderedTree =
      renderSplitTree && typeof pageTree !== "undefined"
        ? resolvedContextTree
          ? (
              <RouteChildrenSlotProvider page={resolvedPageTree}>
                {injectRouteChildren(resolvedContextTree, resolvedPageTree)}
              </RouteChildrenSlotProvider>
            )
          : resolvedPageTree
        : tree;

    const content = (
      <>
        {mounted ? <LoaderBar active={pending} /> : null}
        {renderedTree ?? <p style={{ padding: 24 }}>Loading...</p>}
      </>
    );

    if (!RouterContext) {
      return content;
    }

    return (
      <RouterContext.Provider value={routerValue}>
        {content}
      </RouterContext.Provider>
    );
  };
}

class ClientRootBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error: unknown) { recoverClientChunk(error); }

  render() {
    return this.state.failed
      ? <p role="alert">The page could not be loaded. <button onClick={() => window.location.reload()}>Reload</button></p>
      : this.props.children;
  }
}

export function mountWebframezClient(options: ClientOptions = {}) {
  const rootId = options.rootId ?? "root";
  const rootEl = document.getElementById(rootId);
  if (!rootEl) {
    throw new Error(`Missing #${rootId} element`);
  }

  const authMeta = document.querySelector<HTMLMetaElement>('meta[name="webframez-auth"]');
  const runtime = window as Window & { __WEBFRAMEZ_AUTH_FETCH_INSTALLED__?: boolean };
  if (options.auth !== false && authMeta && !runtime.__WEBFRAMEZ_AUTH_FETCH_INSTALLED__) {
    const config: AuthClientOptions = { ...JSON.parse(authMeta.content), ...options.auth };
    window.fetch = createAuthFetch(config, window.fetch.bind(window));
    installAuthForms(config);
    runtime.__WEBFRAMEZ_AUTH_FETCH_INSTALLED__ = true;
  }

  const endpointFromGlobal = (window as Window & { __RSC_ENDPOINT?: string }).__RSC_ENDPOINT;
  const rscEndpoint = options.rscEndpoint ?? endpointFromGlobal ?? "/rsc";

  const initialResponse = Promise.resolve(createInitialResponse(rscEndpoint)).then((payload) => {
    if (payload?.head) {
      applyHeadRuntimeGlobals(payload.head);
    }

    return payload;
  });
  const App = createApp(initialResponse, rscEndpoint, rootId);
  return hydrateRoot(rootEl, <ClientRootBoundary><App /></ClientRootBoundary>);
}

export { useAuth } from "@webtypen/webframez-react/auth";
export type { ClientAuth } from "@webtypen/webframez-react/auth";
