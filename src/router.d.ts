import type { ReactNode } from "react";
import type {
  HeadConfig,
  RouteContext,
  RouteDataHook,
  RouteRequestContext,
  RouteSearchParams,
} from "./types.js";

export type ResolvedRoute = {
  statusCode: number;
  model: ReactNode;
  head: HeadConfig;
  context: RouteContext;
  contextModel?: ReactNode;
  pageModel?: ReactNode;
};

export function createFileRouter(options: { pagesDir: string; onTiming?: import("./types.js").RenderTimingHook; onData?: RouteDataHook; onError?: (error: unknown, context: RouteContext) => boolean | void | Promise<boolean | void> }): {
  resolve(input: {
    /** Resolve only pages explicitly allowing public intent requests. */
    prefetch?: boolean;
    pathname: string;
    /** Reuse compiled page modules and the route index while this build version stays unchanged. */
    routeVersion?: string;
    searchParams: RouteSearchParams;
    cookies?: Record<string, string>;
    request?: RouteRequestContext;
  }): Promise<ResolvedRoute>;
  resolveError(context: RouteContext, statusCode: number, message: string, payload?: unknown): Promise<ResolvedRoute>;
  readSearchParams(urlSearchParams: URLSearchParams): RouteSearchParams;
};

export function parseSearchParams(query: URLSearchParams): RouteSearchParams;

export function renderHeadToString(head: HeadConfig): string;

export function RouteChildren(): ReactNode;
