import type { AuthContext, Model } from "@webtypen/webframez-core";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { CreateHtmlShellOptions, RouteRequestContext, SendRSCOptions } from "./types.js";
export type { CreateNodeHandlerOptions } from "./http.js";

export * from "./types.js";
export { createFileRouter, parseSearchParams, renderHeadToString, RouteChildren } from "./router.js";
export type { ResolvedRoute } from "./router.js";
export * from "./webframez-core.js";

export function createHTMLShell(options?: CreateHtmlShellOptions): string;

export function sendRSC(
  res: ServerResponse,
  model: unknown,
  options?: SendRSCOptions
): unknown;

export function createRSCHandler(options: {
  rscPath?: string;
  getModel: (req: IncomingMessage) => Promise<unknown> | unknown;
  moduleMap?: Record<string, unknown>;
  onError?: (error: unknown) => void;
}): (req: IncomingMessage, res: ServerResponse) => Promise<boolean>;

export { createNodeRequestHandler } from "./http.js";

export { renderReactToHtml, disposeReactHtmlRenderer } from "./http.js";

export declare function getAuth<TUser extends Model = Model>(context: { request: RouteRequestContext }): AuthContext<TUser> | null;
