import type { AuthContext, Request } from "@webtypen/webframez-core";
import type React from "react";

export type RouteParams = Record<string, string | string[]>;
export type RouteSearchParams = Record<string, string | string[]>;
export type RouteRequestHeaders = Record<string, string | string[] | undefined>;

export type RenderTimingPhase = "route" | "middleware" | "data" | "flight" | "html";
export type RenderTimingHook = (sample: { phase: RenderTimingPhase; durationMs: number }) => void | Promise<void>;

export type RouteRequestContext = {
  /** Available in the HTTP runtime. These fields are never serialized. */
  signal?: AbortSignal;
  memo?: <T>(key: string, load: () => T | Promise<T>) => Promise<T>;
  /** Server-only values, omitted from client payloads. */
  auth?: AuthContext | null;
  req?: Request;
  host: string | null;
  pathname: string;
  originalPathname: string;
  headers: RouteRequestHeaders;
};

export type AbortRouteOptions = {
  status?: number;
  message?: string;
  payload?: unknown;
};

export type RouteContext<TData = any> = {
  pathname: string;
  params: RouteParams;
  searchParams: RouteSearchParams;
  cookies: Record<string, string>;
  request: RouteRequestContext;
  data?: TData;
  abort: (options?: AbortRouteOptions) => never;
};

export type InferPageData<TDataResolver> =
  TDataResolver extends (...args: any[]) => any
    ? Awaited<ReturnType<TDataResolver>>
    : TDataResolver;
export type PageProps<TData = any> = RouteContext<InferPageData<TData>>;
export type PagePropsFromData<TDataResolver extends (...args: any[]) => any> =
  PageProps<InferPageData<TDataResolver>>;

export type ErrorPageProps<TData = any> = RouteContext<TData> & {
  statusCode: number;
  message: string;
  payload?: unknown;
};

export type HeadMetaTag = {
  name?: string;
  property?: string;
  content: string;
  httpEquiv?: string;
  charset?: string;
};

export type HeadLinkTag = {
  rel: string;
  href: string;
  type?: string;
  sizes?: string;
  media?: string;
};

export type HeadScriptTag = {
  id?: string;
  src?: string;
  type?: string;
  async?: boolean;
  defer?: boolean;
  content?: string;
  html?: string;
  integrity?: string;
  crossOrigin?: string;
  referrerPolicy?: string;
};

export type HeadConfig = {
  title?: string;
  description?: string;
  bodyClassName?: string;
  basename?: string;
  routeBasePath?: string;
  transportBasePath?: string;
  favicon?: string;
  meta?: HeadMetaTag[];
  links?: HeadLinkTag[];
  scripts?: HeadScriptTag[];
  html?: string[];
  bodyStartHtml?: string;
  bodyEndHtml?: string;
};

export type ClientNavigationPayload = {
  model: React.ReactNode;
  head: HeadConfig;
  contextModel?: React.ReactNode;
  pageModel?: React.ReactNode;
} & ({ version?: undefined; format?: undefined } | {
  version: 2;
  format: "model";
  contextModel?: never;
  pageModel?: never;
});

export type HeadResolver<TContext = RouteContext> = (
  context: TContext,
) => HeadConfig | Promise<HeadConfig>;

export type PageDataResolver<TData = any> = (
  context: RouteContext,
) => TData | Promise<TData>;

export type RouteDataHookResult = Record<string, unknown> | undefined | void;
export type RouteDataHook<TData = any> = (
  context: RouteContext<TData>,
) => RouteDataHookResult | Promise<RouteDataHookResult>;

export type RouteMiddlewareResult = Record<string, unknown> | undefined | void;
export type RouteMiddlewareResolver<TData = any> = (
  context: RouteContext<TData>,
) => RouteMiddlewareResult | Promise<RouteMiddlewareResult>;
export type RouteMiddlewareRegistry = Record<string, RouteMiddlewareResolver<any>>;
export type RouteMiddlewareConfig = string | string[];

export type PageModule<TData = any> = {
  default: (
    props: PageProps<TData>,
  ) => React.ReactNode | Promise<React.ReactNode>;
  Head?: HeadResolver<PageProps<TData>>;
  Data?: PageDataResolver<TData>;
  middlewares?: RouteMiddlewareConfig;
  /** Public, credential-independent page. Allow explicit intent prefetch. */
  prefetch?: boolean;
};

export type LayoutModule = {
  default: (props: RouteContext) => React.ReactNode | Promise<React.ReactNode>;
  Head?: HeadResolver<RouteContext>;
};

export type ErrorModule = {
  default: (
    props: ErrorPageProps,
  ) => React.ReactNode | Promise<React.ReactNode>;
  Head?: HeadResolver<ErrorPageProps>;
};

export type CreateHtmlShellOptions = {
  title?: string;
  rscEndpoint?: string;
  clientScriptUrl?: string;
  buildId?: string;
  headTags?: string;
  bodyClassName?: string;
  bodyStartHtml?: string;
  bodyEndHtml?: string;
  rootHtml?: string;
  initialFlightData?: string;
  basename?: string;
  routeBasePath?: string;
  liveReloadPath?: string;
  liveReloadServerId?: string;
};

export type SendRSCOptions = {
  moduleMap?: Record<string, unknown>;
  onError?: (error: unknown) => void;
  statusCode?: number;
  contentType?: string;
};
