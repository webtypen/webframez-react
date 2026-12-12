import type { AuthScope, Request } from "@webtypen/webframez-core";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { RouteDataHook } from "./types.js";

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
  /** Number of lazily started HTML workers per handler, 1 by default. */
  ssrWorkers?: number;
  /** Stream Suspense boundaries as they become ready. */
  streaming?: boolean;
  onTiming?: import("./types.js").RenderTimingHook;
  onData?: RouteDataHook;
  /** Return true when the host has recorded this error separately. */
  onError?: (error: unknown, context: import("./types.js").RouteContext) => boolean | void | Promise<boolean | void>;
  auth?: string | AuthScope | (() => AuthScope);
}

export function createNodeRequestHandler(
  options: CreateNodeHandlerOptions
): ((req: IncomingMessage, res: ServerResponse) => Promise<void>) & { dispose(): void };

export function renderReactToHtml(element: unknown): Promise<string>;

export function disposeReactHtmlRenderer(): void;
