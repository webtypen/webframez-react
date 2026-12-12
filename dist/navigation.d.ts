import type React from "react";

export type LinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  basename?: string;
  /** Opt in only for public, non-personalized pages that also export const prefetch = true. */
  prefetch?: "intent" | false;
};

export const Link: React.ForwardRefExoticComponent<LinkProps & React.RefAttributes<HTMLAnchorElement>>;

export type RedirectProps = {
  to: string;
  basename?: string;
  replace?: boolean;
};

export function Redirect(props: RedirectProps): null;
