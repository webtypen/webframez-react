# @webtypen/webframez-react

React Server Components (RSC) extension for `@webtypen/webframez-core`.

`@webtypen/webframez-react` provides:
- seamless `webframez-core` integration via `initWebframezReact(Route)`
- file-based routing for `pages/**/index.tsx`
- layout/error handling with `RouteChildren`
- client-side navigation (`Link`, `Redirect`, `useRouter`) and cookies (`useCookie`)
- server-rendered initial HTML plus RSC streaming
- a small CLI for the standard server/client build pipeline

## Requirements

- Node.js `>= 20`
- `@webtypen/webframez-core` `>=0.3.76` (optional peer for Core integration)
- React 19.x with identical versions of `react`, `react-dom` and `react-server-dom-webpack`

The framework and example use React `19.3.1`. Applications provide all three React
packages as peers. Pin them together and rebuild the client and server when
upgrading. React's [RSC bundler APIs](https://react.dev/reference/rsc/server-components)
can change between minor versions.

## Installation

```bash
npm i @webtypen/webframez-react @webtypen/webframez-core
npm i --save-exact react@19.3.1 react-dom@19.3.1 react-server-dom-webpack@19.3.1
npm i -D typescript webpack webpack-cli ts-loader
```

## Quick Start with webframez-core

```ts
// src/server.ts
import path from "node:path";
import { BaseKernelWeb, Route, WebApplication } from "@webtypen/webframez-core";
import { initWebframezReact } from "@webtypen/webframez-react";

class Kernel extends BaseKernelWeb {
  static controller = {};
  static middleware = {};
}

const ReactRoute = initWebframezReact(Route);

const app = new WebApplication();
app.boot({
  kernel: Kernel,
  routesFunction: () => {
    ReactRoute.renderReact("/react", {
      distRootDir: path.resolve(process.cwd(), "dist"),
    });
  },
});
```

Notes:
- `"/react"` is automatically registered as a catch-all route (`/react/*`).
- `basePath`, `assetsPrefix`, `rscPath`, and `clientScriptUrl` are derived automatically from the mount path unless you override them.
- `initWebframezReact(Route)` returns the extended route facade, which gives you reliable editor autocompletion for `renderReact(...)` even in monorepos or symlinked development setups.
- The package also ships module augmentation for `Route.renderReact(...)`, but using the returned `ReactRoute` variable is the most robust TypeScript setup.

## `Route.renderReact()`

Signature:

```ts
Route.renderReact(path, options)
```

Example:

```ts
Route.renderReact("/app", {
  distRootDir: path.resolve(process.cwd(), "dist"),
  method: "GET",
  routeOptions: {
    middleware: ["auth"],
  },
});
```

### Options

`distRootDir`
- Required.
- Directory containing the built client assets and generated manifests.

`pagesDir`
- Optional.
- Directory containing the compiled `pages/**` output.
- Default: `${distRootDir}/pages`

`manifestPath`
- Optional.
- Path to the React client manifest.
- Default: `${distRootDir}/react-client-manifest.json`

`assetsPrefix`
- Optional.
- Public URL prefix used to serve built client assets.
- Auto-derived from `path`.
- Example for `"/react"`: `/react/assets/`

`rscPath`
- Optional.
- Public URL for the RSC endpoint.
- Auto-derived from `path`.
- Example for `"/react"`: `/react/rsc`

`clientScriptUrl`
- Optional.
- Public URL of the browser client entry bundle.
- Auto-derived from `path`.
- Example for `"/react"`: `/react/assets/client.js`

`basePath`
- Optional.
- Basename mounted in front of all file-router paths.
- Auto-derived from `path` when `path !== "/"`.

`liveReloadPath`
- Optional.
- Enables dev live reload on a custom path or disables it explicitly with `false`.
- Automatically disabled in production mode.

`method`
- Optional.
- HTTP method or methods used to register the route.
- Supported values: `"GET" | "POST" | "PUT" | "DELETE"`
- Default: `"GET"`

`routeOptions`
- Optional.
- Additional route options forwarded to `webframez-core`.
- Typical use case: middleware.

## `Head()` Assets

Inside a page, layout, or error `Head()` method you can set `basename`.
That basename is applied to `favicon` and `links[].href`, and also updates the
router basename used by `Link`, `Redirect`, and client-side navigation.

```ts
export function Head() {
  return {
    title: "Dashboard",
    basename: "/app",
    favicon: "/favicon.ico",
    links: [{ rel: "stylesheet", href: "/styles/dashboard.css" }],
  };
}
```

Absolute URLs like `https://...` or `//...` stay unchanged.

## Recommended Project Structure

```txt
pages/
  layout.tsx
  errors.tsx
  index.tsx
  about/index.tsx
src/
  server.ts
  client.tsx
  components/
dist/
```

## `tsconfig.server.json`

Compared to a standard `@webtypen/webframez-core` project, the server TypeScript config usually needs a few changes:

- enable JSX via `"jsx": "react-jsx"`
- include `pages/**/*.tsx`
- include `src/components/**/*.tsx`
- include your server entry (`src/server.ts` or `src/server.tsx`)
- exclude the browser client entry (`src/client.tsx` by default)
- add `paths` mappings for the `@webtypen/webframez-react` package and its subpaths

When you use the CLI (`webframez-react build:server` / `watch:server`), it generates a temporary `.webframez-react.tsconfig.server.json` that extends your project `tsconfig.server.json`. That means:

- your own `tsconfig.server.json` stays the source of truth
- the CLI only injects the resolved server entry and the standard RSC include/exclude rules
- you only need to customize the base config when your project structure differs from the defaults

A good starting point is the shipped default config:

- `@webtypen/webframez-react/defaults/tsconfig.server`
- `@webtypen/webframez-react/defaults/tsconfig.server.example`

Example:

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "baseUrl": ".",
    "paths": {
      "@webtypen/webframez-react": [
        "./node_modules/@webtypen/webframez-react/dist/index.d.ts"
      ],
      "@webtypen/webframez-react/types": [
        "./node_modules/@webtypen/webframez-react/dist/types.d.ts"
      ],
      "@webtypen/webframez-react/router": [
        "./node_modules/@webtypen/webframez-react/dist/router.d.ts"
      ],
      "@webtypen/webframez-react/client": [
        "./node_modules/@webtypen/webframez-react/dist/client.d.ts"
      ],
      "@webtypen/webframez-react/navigation": [
        "./node_modules/@webtypen/webframez-react/dist/navigation.d.ts"
      ],
      "@webtypen/webframez-react/webframez-core": [
        "./node_modules/@webtypen/webframez-react/dist/webframez-core.d.ts"
      ]
    },
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "."
  },
  "include": [
    "src/server.ts",
    "src/server.tsx",
    "src/components/**/*.tsx",
    "pages/**/*.tsx",
    "src/types.d.ts"
  ],
  "exclude": [
    "src/client.tsx",
    "dist",
    "node_modules"
  ]
}
```

## `package.json` Scripts

Recommended scripts:

```json
{
  "scripts": {
    "build:server": "webframez-react build:server",
    "build:client": "webframez-react build:client",
    "build": "npm run build:server && npm run build:client",
    "start": "NODE_OPTIONS='--conditions react-server -r @webtypen/webframez-react/register' node start-server.cjs",
    "watch:server": "webframez-react watch:server",
    "watch:client": "webframez-react watch:client",
    "serve:watch": "NODE_OPTIONS='--conditions react-server -r @webtypen/webframez-react/register' node --watch start-server.cjs",
    "watch": "sh -c 'npm run watch:server & npm run watch:client & npm run serve:watch & wait'",
    "dev": "sh -c 'npm run watch:server & npm run watch:client & npm run serve:watch & wait'"
  }
}
```

Notes:
- `build` compiles the server output (`pages`, `server.ts`) and the browser client bundle (`client.tsx` + RSC manifests).
- `start` runs the built app in React Server mode.
- `watch` / `dev` keep TypeScript and webpack in watch mode and restart Node automatically when server output changes.
- `@webtypen/webframez-react/register` activates the React Server module register, so `"use client"` modules are treated correctly in Node and in the package's SSR worker.

If you run an existing `webframez-core` app directly with `ts-node` or `node`, use the same preload:

```json
{
  "scripts": {
    "start": "NODE_OPTIONS='--conditions react-server -r @webtypen/webframez-react/register' ts-node ./app.ts",
    "watch:app": "nodemon --exec \"NODE_OPTIONS='--conditions react-server -r @webtypen/webframez-react/register' ts-node ./app.ts\""
  }
}
```

Or via the shipped wrapper command:

```json
{
  "scripts": {
    "start": "TS_NODE_FILES=true webframez-react exec -- ts-node ./app.ts",
    "watch:app": "nodemon --exec \"TS_NODE_FILES=true webframez-react exec -- ts-node ./app.ts\""
  }
}
```

## CLI Config and Custom Entry Paths

The CLI first checks project override files and then falls back to the package defaults:

- `tsconfig.server.json`
- `webpack.client.cjs`
- `webpack.server.cjs`

If you do not want to create your own webpack config just to move `client.tsx` or `server.ts`, you can use a small project config file:

```js
// webframez-react.config.mjs
export default {
  clientEntryPath: "src/app/client.tsx",
  serverEntryPath: "src/app/server.tsx",
};
```

Supported file names:
- `webframez-react.config.mjs`
- `webframez-react.config.cjs`
- `webframez-react.config.js`
- `webframez-react.config.json`

You can also override the entry paths per command:

```bash
webframez-react build:client --client-entry=src/app/client.tsx
webframez-react build:server --server-entry=src/app/server.tsx
webframez-react watch:client --client-entry=src/app/client.tsx
webframez-react watch:server --server-entry=src/app/server.tsx
```

Notes:
- The default client entry is `src/client.tsx`.
- The default server entry is `src/server.ts`, with automatic fallback to `src/server.tsx` if present.
- `build:server:webpack` and `watch:server:webpack` also respect `serverEntryPath`.
- `build:server` and `watch:server` generate a temporary `.webframez-react.tsconfig.server.json` so custom server entry paths also work with the TypeScript compiler.

## File-Based Routing

Example:

```txt
pages/
  layout.tsx
  errors.tsx
  index.tsx
  about/index.tsx
  accounts/[username]/index.tsx
```

`pages/layout.tsx`:

```tsx
"use server";

import React from "react";
import { RouteChildren } from "@webtypen/webframez-react/router";

export default function Layout() {
  return (
    <main>
      <nav>...</nav>
      <RouteChildren />
    </main>
  );
}
```

`RouteChildren` marks where the currently resolved page should be rendered.

## Error Handling with `abort()`

Every server page gets `abort()` via `RouteContext`.

```tsx
"use server";

import type { PageProps } from "@webtypen/webframez-react/types";

export default function AccountPage({ params, abort }: PageProps) {
  if (params.username !== "jane") {
    abort({
      status: 404,
      message: `Account \"${params.username}\" not found`,
      payload: { attemptedUsername: params.username },
    });
  }

  return <section>...</section>;
}
```

Behavior:
- default without options: `404` + `"Page not found"`
- rendered through `pages/errors.tsx`
- `pathname` is provided automatically by context
- optional `payload` is forwarded to `errors.tsx`

## Client Entry

```tsx
// src/client.tsx
import { mountWebframezClient } from "@webtypen/webframez-react/client";

mountWebframezClient();
```

Optional:

```tsx
mountWebframezClient({
  rootId: "root",
  rscEndpoint: "/react/rsc",
});
```

## Navigation

```tsx
"use client";

import React from "react";
import { Link, Redirect } from "@webtypen/webframez-react/navigation";

export function Nav() {
  return (
    <>
      <Link to="/">Home</Link>
      <Link to="/about">About</Link>
    </>
  );
}

export function Guard({ loggedIn }: { loggedIn: boolean }) {
  if (!loggedIn) {
    return <Redirect to="/login" replace />;
  }

  return null;
}
```

Notes:
- `Link` and `Redirect` automatically use the basename from `Route.renderReact()`.
- You can override it per usage via `basename`.

## Router and Cookies in Client Components

```tsx
"use client";

import React from "react";
import { useCookie, useRouter } from "@webtypen/webframez-react/client";

export default function LoginAction() {
  const cookie = useCookie();
  const router = useRouter();

  return (
    <button
      onClick={() => {
        cookie.set("logged_in", "1", { path: "/react", sameSite: "Lax" });
        router.refresh();
      }}
    >
      Login
    </button>
  );
}
```

## Public Entrypoints

- `@webtypen/webframez-react`
  - `initWebframezReact`
  - `createNodeRequestHandler`
  - `createFileRouter`
  - `createHTMLShell`
  - `sendRSC`
  - `createRSCHandler`
- `@webtypen/webframez-react/webframez-core`
  - `initWebframezReact`
- `@webtypen/webframez-react/router`
  - `RouteChildren`
- `@webtypen/webframez-react/client`
  - `mountWebframezClient`, `useRouter`, `useCookie`
- `@webtypen/webframez-react/navigation`
  - `Link`, `Redirect`
- `@webtypen/webframez-react/types`
  - `RouteContext`, `PageProps`, `ErrorPageProps`, `AbortRouteOptions`, ...

## Package Build

Build the package itself:

```bash
npm run build
```

Watch mode for package development:

```bash
npm run build:watch
```

## Persistent navigation in consuming applications

Use the host router's Link component for URLs. Keep the Suite renderer mounted
across paths inside one authorized project; do not add `key={path}` or conditionally
unmount it while reloading project context. Revalidate/reset the context when the
project changes, and continue enforcing authorization on every server request.
Only the page content resets for a new screen. The renderer retains its layout and
prior page while a same-project request is pending, with stale interactions disabled.

For webframez-react, configure the DOM link adapter at the host boundary:

```tsx
import React from "react";
import { Link } from "@webtypen/webframez-react/navigation";

const SuiteLink = React.forwardRef<HTMLAnchorElement,
  React.AnchorHTMLAttributes<HTMLAnchorElement>
>(function SuiteLink({ href, ...props }, ref) {
  return <Link {...props} ref={ref} to={href || "#"} basename="" />;
});

// Inside an already authorized project context; paths are fully qualified.
<NativeDesignProvider
  key={projectId}
  suite={{ endpoint: "/manager", navigation: {
    pathname, linkComponent: SuiteLink,
    onNavigate: to => router.push(to),
  } }}
>
  <WebframezSuiteRenderer />
</NativeDesignProvider>
```

Screen definitions remain JSON-serializable: links use `to`/`path`; React Link
components belong in the consuming application's adapter, never in server schemas.
See `AGENTS.md` for the navigation invariants and regression-test requirements.


## Core router basename

With the updated Core router, set `application.router.basename` in the Core
configuration. `initWebframezReact(Route).renderReact("/", options)` inherits it;
no duplicate `basePath`, `assetsPrefix`, `rscPath`, `clientScriptUrl`, or
`Head.basename` is needed. Nested render routes and `Route.group` prefixes are
included in the runtime mount while build target names and directories stay
stable. Explicit external asset URLs remain unchanged. Without Core, the Node
handler still supports `basePath` and explicit transport URLs.

For API calls, form actions, raw links and redirects in shared/client code:

```ts
import { appPath, appRelativePath, getBasename } from "@webtypen/webframez-react/paths";
fetch(appPath("/api/items"));
```

These browser-safe helpers bundle Core's URL logic and read the runtime mount;
no server dependencies are included. `Link` and `Redirect` inherit it
implicitly. Server requests use an async-local context, and HTML rendering and
client navigation receive the same basename through the Flight head and HTML
shell. External URLs and already-prefixed URLs are preserved.

## File route discovery

The production HTTP handler indexes page paths and their matching order once per
client manifest. When adding, removing or moving a page, rebuild the manifest or
restart the server. Middleware, data loading and rendering run on every request.
Development and watch mode scan the page directory on each request.

Standalone `createFileRouter` callers can pass `routeVersion` to `resolve` to reuse
the index until the version changes. Omit it for live file discovery.

## Response compression

Production HTML responses use asynchronous Brotli/Gzip compression. HTML, status,
cookies and cache headers retain their existing behavior, and rejected encodings
(`q=0`) are respected. Development responses remain uncompressed.

Production assets automatically use adjacent `.br` or `.gz` files when the negotiated
encoding matches and the compressed file is at least as recent as the original.
Generate these files after building the original assets. Missing or older sidecars
fall back to streaming compression; no configuration change is required. Asset
metadata reads are asynchronous. Existing immutable caching for versioned assets
and `Vary: Accept-Encoding` remain in place.

### Rendering, caching and cancellation

Production reuses the compiled page, layout, error and middleware modules for the
lifetime of a build. Keep user data in the request context. Module-level variables
are shared, just like other Node modules. The file router invalidates its module
graph and file index together on a version change. Rebuild the manifest or restart
the process when changing pages. Watch mode reloads code on every request.

```ts
const handler = createNodeRequestHandler({
  distRootDir: "./dist",
  ssrWorkers: 2,
  streaming: true,
  onTiming({ phase, durationMs }) {
    metrics.record(phase, durationMs);
  },
});
server.once("close", handler.dispose);
```

These options also work with `Route.renderReact`. The default is one lazy HTML
worker and a buffered, compressible response. A pool starts more workers on
overlapping requests up to `ssrWorkers` (1–32 per handler). Each process has
its own memory footprint. Start small and measure under representative load.
Each worker receives a manifest once per build. A component error affects only
its own request. Buffered jobs retry once if a worker disconnects.

With `streaming: true`, successful GET pages can send HTML and Suspense fallbacks
while async Server Components resolve. Put slow work inside a component under
`Suspense`. Middleware, `Data`, the page function and head resolution run before
the shell. Streaming responses are sent uncompressed to avoid buffering. After
headers have been sent, a render failure closes the partial response. There is
no retry of partially delivered HTML. Hydration uses the final Flight payload.
Binary Flight rows that cannot round-trip through UTF-8 use Base64 automatically.
Deploy the matching client bundle and server together.

`onTiming` receives durations in milliseconds for `route`, `middleware`, `data`,
`flight` and `html`. Route time includes middleware and Data. Flight and HTML
overlap in streaming mode. Do not sum those samples. The callback never receives
request data. The HTTP handler exposes a non-enumerable `request.signal` for
cancellable I/O and `request.memo(key, load)` to share identical reads within
one request. They are optional on manually constructed route contexts.

### Public link prefetch

Opt in at both ends only for side-effect-free public pages whose anonymous
response is correct for every visitor.

```tsx
// In the destination page module
export const prefetch = true;

// In a component linking to that page
<Link to="/catalog" prefetch="intent">Catalog</Link>
```

Pointer intent or focus can start an anonymous RSC request. The server requires
the page export and skips unapproved pages before middleware and Data. Auth,
cookies, redirects, failures and mismatched builds disable reuse. The client
keeps one target for up to five seconds and starts at most four requests per
five seconds. It decodes the response on navigation. Submit, refresh, cookie
helper changes, storage events and page hide discard it. After custom mutations
or account changes call `router.invalidatePrefetch?.()` or `router.refresh()`.
Never opt in for personalized or protected content. Continue checking permissions
in every route and API.

### Shared client chunks and build-time compression

The default client build extracts shared asynchronous dependencies into reusable
chunks. The Flight manifest includes every dependency of a client reference; the
initial `client.js` bootstrap remains self-contained. Deploy the complete
`dist/chunks` directory together with the matching manifests and bootstrap.

Production client builds emit Brotli (`.br`, quality 6) and Gzip (`.gz`) sidecars
for emitted JavaScript/CSS assets of at least 1 KiB. The HTTP handler serves fresh
sidecars directly. Dynamic HTML and assets without a fresh sidecar use Brotli
quality 4 so requests never pay for Brotli's default maximum compression level.
CSS produced separately from Webpack uses this streaming fallback unless the
consumer build also provides sidecars. Development builds do not emit sidecars.

`tests/shared-chunks.test.cjs` builds real Flight references, loads their emitted
chunks and checks shared module state, deduplicated downloads and decompression.

## Fehlerkanal und eigene Fehlerablagen

Ab 0.0.59 melden Router-, Data- und React-Rendergrenzen unerwartete Exceptions über `ErrorHandler.report` an einen vorhandenen Core. Ohne Core bleibt das Konsolenlogging erhalten. Erwartete `abort(...)`-Antworten werden nicht als Exceptions gemeldet. Der aktive Seitenkontext bleibt für die Fehlerseite erhalten.

`onError(error, context)` ist für `createFileRouter`, `createNodeRequestHandler` und `Route.renderReact` verfügbar. Der Hook darf asynchron sein. Nur `true` bedeutet: Die Anwendung hat den Fehler separat übernommen und verhindert damit die zentrale Meldung. Ohne `true` erfolgt normales Reporting. Ein fehlerhafter Hook unterdrückt die ursprüngliche Exception nicht. Website-Integrationen können hier `WebsiteCodeErrors.handle(error, context)` einsetzen. Vertrauliche Fehlertexte gehören nicht in öffentliche Fehlerseiten.


### Persistent server compilation

With `WEBFRAMEZ_BUILD_CACHE_DIRECTORY` and Core 0.3.94 or newer, `build:server`
uses Core's incremental, atomic compiler without booting application configuration.
The original tsconfig output path is retained. Watch commands, explicit TypeScript
flags and older Core versions retain the existing tsc path. WSM supplies the cache
location automatically; Force Clear removes the incremental state.


### Website delivery protocol

Clients negotiate navigation version 2 with `X-Webframez-RSC-Version: 2`.
Version 2 and initial hydration contain `{version: 2, format: "model", model, head}`;
legacy navigation keeps its original full and split trees. Refresh and context refresh
use the same protocol. Auth scopes key their provider by issuer, subject, environment
and scope; hosts with their own auth must key their layout by their verified boundary.

Optional Client Components remain Flight references with hashed chunks. For production
bundle analysis set `WEBFRAMEZ_REACT_STATS_FILE` to a file **outside** the public asset
directory when running the normal client/routes build. Stats contain module names and
sizes, never source text. Keep every chunk referenced by a released manifest available
for that build; an in-flight client can still request an older hashed asset.

`recoverClientChunk(error)` reloads once per build and URL when a chunk is unavailable.
The root boundary supplies a retry view if recovery fails. Component-level boundaries
can call the same helper. No response or customer props are stored by this helper.

Run `npm test` and `npm run test:browser`. The browser test accepts
`WEBFRAMEZ_BROWSER_DRIVER` (installed Puppeteer package) and
`PUPPETEER_EXECUTABLE_PATH` (Chrome executable), and tests real SSR, hydration,
persistent layouts, rapid navigation, errors, redirects and missing chunks.
