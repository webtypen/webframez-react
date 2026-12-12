import type { RouteFacade } from "@webtypen/webframez-core";
import type { CreateNodeHandlerOptions } from "./http.js";

export type WebframezCoreRouteMethod = "GET" | "POST" | "PUT" | "DELETE";
export type WebframezCoreRouteMiddleware = string | string[];

export interface WebframezCoreRouteRegistrationOptions {
  middleware?: WebframezCoreRouteMiddleware;
  domains?: string | string[];
  [key: string]: unknown;
}

export interface WebframezCoreReactRenderRouteOptions
  extends Partial<CreateNodeHandlerOptions> {
  srcPath?: string;
  clientEntryPath?: string;
  styleSrcPath?: string;
  method?: WebframezCoreRouteMethod | WebframezCoreRouteMethod[];
  routeOptions?: WebframezCoreRouteRegistrationOptions;
}

export type WebframezReactBuildTarget = {
  path: string;
  routePath: string;
  routeKey: string;
  srcPath: string;
  distRootDir: string;
  pagesDir: string;
  manifestPath: string;
  assetsPrefix?: string;
  rscPath?: string;
  clientScriptUrl?: string;
  clientEntryPath?: string;
  styleSrcPath?: string;
};

export interface WebframezCoreRouteFacadeExtensions {
  renderReact(path: string, options?: WebframezCoreReactRenderRouteOptions): void;
  reactRender(path: string, options?: WebframezCoreReactRenderRouteOptions): void;
}

// Augment the defining module; the package root re-exports this same class.
// Also augmenting the root creates conflicting polymorphic `this` types.
declare module "@webtypen/webframez-core/dist/Router/Route.js" {
  interface RouteFacade extends WebframezCoreRouteFacadeExtensions {}
}

declare module "webframez-core/dist/Router/Route.js" {
  interface RouteFacade extends WebframezCoreRouteFacadeExtensions {}
}

// A linked app and the framework can resolve separate copies of Core.
// Only require the public registration methods used before augmentation.
type CoreRouteFacade = Pick<RouteFacade, "get" | "post" | "put" | "delete"> & {
  extend(name: string, factory: () => (...args: any[]) => any): unknown;
};

export function initWebframezReact<T extends CoreRouteFacade>(
  route: T,
): T & WebframezCoreRouteFacadeExtensions;

export const setupWebframezCoreReactRoute: typeof initWebframezReact;

export function resolveWebframezReactRouteOptions(
  path: string,
  options?: WebframezCoreReactRenderRouteOptions,
): CreateNodeHandlerOptions & WebframezReactBuildTarget;

export function getRegisteredReactBuildTargets(): WebframezReactBuildTarget[];

export function clearRegisteredReactBuildTargets(): void;
