import type { AuthClientOptions } from "@webtypen/webframez-core/auth-client.js";
import type { Root } from "react-dom/client";

export type ClientOptions = {
  rootId?: string;
  rscEndpoint?: string;
  auth?: AuthClientOptions | false;
};

export type RouterClient = {
  push: (href: string, options?: { prefetch?: "intent" }) => void;
  replace: (href: string) => void;
  refresh: () => void;
  refreshContext: () => void;
  /** Start one anonymous public-page request for a later push(href, { prefetch: "intent" }). */
  prefetch?: (href: string) => void;
  /** Discard public-page data after a mutation. Refresh and navigation invalidate it automatically. */
  invalidatePrefetch?: () => void;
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

export function mountWebframezClient(options?: ClientOptions): Root;

export function useRouter(): RouterClient;

export function useCookie(): CookieClient;

export { useAuth } from "@webtypen/webframez-react/auth";
export type { ClientAuth } from "@webtypen/webframez-react/auth";

/** Retry a stale/missing chunk once per build and URL. */
export declare function recoverClientChunk(error: unknown): boolean;
