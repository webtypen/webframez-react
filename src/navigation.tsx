"use client";

import React from "react";
import { getBasename } from "./paths";

type BasenameOption = {
  basename?: string;
};

type RouterLike = {
  push: (href: string, options?: { prefetch?: "intent" }) => void;
  replace: (href: string) => void;
  prefetch?: (href: string) => void;
};

function getClientRouter(): RouterLike | null {
  if (typeof window === "undefined") {
    return null;
  }

  const value = (window as Window & { __WEBFRAMEZ_ROUTER__?: RouterLike }).__WEBFRAMEZ_ROUTER__;
  return value ?? null;
}

function withLeadingSlash(value: string) {
  return value.startsWith("/") ? value : `/${value}`;
}

function normalizeBase(base?: string) {
  if (!base || base.trim() === "" || base === "/") {
    return "";
  }

  const withSlash = withLeadingSlash(base.trim());
  return withSlash.endsWith("/") ? withSlash.slice(0, -1) : withSlash;
}

function isExternal(href: string) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(href) || href.startsWith("//");
}

function navigateWithClientRouter(href: string, mode: "push" | "replace" = "push") {
  const router = getClientRouter();
  if (router) {
    router[mode](href);
    return;
  }

  window.setTimeout(() => {
    const nextRouter = getClientRouter();
    if (nextRouter) {
      nextRouter[mode](href);
      return;
    }

    if (mode === "replace") {
      window.location.replace(href);
    } else {
      window.location.assign(href);
    }
  }, 0);
}

function resolveHref(to: string, basename?: string) {
  if (!to || to.trim() === "") {
    return "/";
  }

  const trimmed = to.trim();
  if (isExternal(trimmed) || trimmed.startsWith("#") || trimmed.startsWith("?")) {
    return trimmed;
  }

  const suffixStart = trimmed.search(/[?#]/);
  const pathname = withLeadingSlash(suffixStart < 0 ? trimmed : trimmed.slice(0, suffixStart));
  const base = normalizeBase(basename);

  let resolvedPath = pathname;
  if (base && pathname !== "/" && !pathname.startsWith(`${base}/`) && pathname !== base) {
    resolvedPath = `${base}${pathname}`;
  } else if (base && pathname === "/") {
    resolvedPath = base;
  }

  return suffixStart < 0 ? resolvedPath : resolvedPath + trimmed.slice(suffixStart);
}

export type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  basename?: string;
  /** Opt in only for public, non-personalized pages that also export const prefetch = true. */
  prefetch?: "intent" | false;
};

export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, basename, prefetch, onClick, ...rest }, ref) {
  const resolvedHref = resolveHref(to, basename ?? getBasename());
  const isServerRender = typeof window === "undefined";
  const internal = (rest.download == null || rest.download === false) && (!rest.target || rest.target === "_self")
    && !isExternal(resolvedHref) && !resolvedHref.startsWith("#");
  const intent = !isServerRender && internal && prefetch === "intent";

  return (
    <a
      {...rest}
      ref={ref}
      href={resolvedHref}
      onPointerEnter={intent ? event => {
        rest.onPointerEnter?.(event);
        if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
          getClientRouter()?.prefetch?.(resolvedHref);
        }
      } : rest.onPointerEnter}
      onFocus={intent ? event => {
        rest.onFocus?.(event);
        if (!event.defaultPrevented) getClientRouter()?.prefetch?.(resolvedHref);
      } : rest.onFocus}
      onClick={
        isServerRender
          ? undefined
          : (event) => {
              onClick?.(event);
              if (event.defaultPrevented) {
                return;
              }
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                return;
              }
              if (!internal) return;

              event.preventDefault();
              const router = intent && getClientRouter();
              if (router) router.push(resolvedHref, { prefetch: "intent" });
              else navigateWithClientRouter(resolvedHref);
            }
      }
    />
  );
});

export type RedirectProps = BasenameOption & {
  to: string;
  replace?: boolean;
};

export function Redirect({ to, basename, replace = true }: RedirectProps) {
  const resolvedHref = resolveHref(to, basename ?? getBasename());

  if (typeof window !== "undefined") {
    if (new URL(resolvedHref, window.location.href).href !== window.location.href) {
      setTimeout(() => {
        if (isExternal(resolvedHref)) {
          if (replace) {
            window.location.replace(resolvedHref);
          } else {
            window.location.assign(resolvedHref);
          }
          return;
        }

        navigateWithClientRouter(resolvedHref, replace ? "replace" : "push");
      }, 0);
    }
  }

  return null;
}
