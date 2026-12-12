import { isUtf8 } from "node:buffer";
import { Writable } from "node:stream";
import { renderToPipeableStream } from "react-server-dom-webpack/server";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ClientNavigationPayload, CreateHtmlShellOptions, SendRSCOptions } from "./types";

function defaultOnError(err: unknown) {
  console.error("[webframez-react] RSC render error", err);
}

export function createHTMLShell(options: CreateHtmlShellOptions = {}) {
  const { start, end } = createShellParts(options);
  return start + (options.rootHtml ?? "") + end;
}

export function createShellParts(options: CreateHtmlShellOptions) {
  const {
    title = "RSC App",
    rscEndpoint = "/rsc",
    clientScriptUrl = "/client.js",
    buildId = "",
    headTags = "",
    bodyClassName = "",
    bodyStartHtml = "",
    bodyEndHtml = "",
    initialFlightData = "",
    basename = "",
    routeBasePath = "",
    liveReloadPath,
    liveReloadServerId,
  } = options;

  const escapedInitialFlightData = initialFlightData
    ? JSON.stringify(initialFlightData)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029")
    : '""';

  const liveReloadScript =
    liveReloadPath && liveReloadServerId
      ? `<script>
(() => {
  const endpoint = ${JSON.stringify(liveReloadPath)};
  let currentServerId = ${JSON.stringify(liveReloadServerId)};

  const connect = () => {
    const source = new EventSource(endpoint);

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const nextServerId =
          data && typeof data.serverId === "string" ? data.serverId : "";

        if (nextServerId && nextServerId !== currentServerId) {
          currentServerId = nextServerId;
          window.location.reload();
        }
      } catch {
        // Ignore malformed payloads in dev mode.
      }
    };

    source.onerror = () => {
      source.close();
      setTimeout(connect, 350);
    };
  };

  connect();
})();
</script>`
      : "";

  const start = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    ${headTags}
  </head>
  <body${bodyClassName ? ` class="${bodyClassName.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"` : ""}>
    ${bodyStartHtml}
    <div id="root">`;
  const end = `</div>
    ${bodyEndHtml}
    <script>window.__RSC_ENDPOINT = "${rscEndpoint}";</script>
    <script>window.__RSC_BASENAME = "${basename}";</script>
    <script>window.__RSC_ROUTE_BASE_PATH = "${routeBasePath}";</script>
    <script>window.__WEBFRAMEZ_REACT_BUILD_ID = "${buildId}";</script>
    <script>window.__RSC_INITIAL_PAYLOAD = ${escapedInitialFlightData};</script>
    <script type="module" src="${clientScriptUrl}"></script>
    ${liveReloadScript}
  </body>
</html>`;
  return { start, end };
}

// Preserve the existing text format for ordinary pages. Flight can contain
// arbitrary binary rows, for which a UTF-8 round trip would change byte lengths.
export function encodeInitialFlight(bytes: Buffer) {
  return isUtf8(bytes) ? bytes.toString("utf8") : "wfz:base64:" + bytes.toString("base64");
}

export function renderFlight(
  payload: ClientNavigationPayload,
  options: Pick<SendRSCOptions, "moduleMap" | "onError"> & {
    signal?: AbortSignal;
    onChunk?: (chunk: Buffer) => void;
  } = {},
) {
  const { moduleMap = {}, onError = defaultOnError, signal, onChunk } = options;
  return new Promise<Buffer>((resolve, reject) => {
    signal?.throwIfAborted();
    const chunks: Buffer[] = [];
    const output = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(chunk);
        onChunk?.(chunk);
        callback();
      },
    });
    const stream = renderToPipeableStream(payload, moduleMap, {
      onError: (error: unknown) => { if (!signal?.aborted) onError(error); },
    });
    const abort = () => {
      reject(signal?.reason);
      stream.abort(signal?.reason);
      output.destroy();
    };
    signal?.addEventListener("abort", abort, { once: true });
    output.on("close", () => signal?.removeEventListener("abort", abort));
    output.on("error", reject);
    output.on("finish", () => resolve(Buffer.concat(chunks)));
    stream.pipe(output);
  });
}

export function sendRSC(
  res: ServerResponse,
  model: unknown,
  options: SendRSCOptions = {}
) {
  const {
    moduleMap = {},
    onError = defaultOnError,
    statusCode = 200,
    contentType = "text/x-component",
  } = options;

  res.statusCode = statusCode;
  res.setHeader("Content-Type", contentType);
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  const stream = renderToPipeableStream(model, moduleMap, {
    onError: (error: unknown) => { if (!res.destroyed) onError(error); },
  });
  res.once("close", () => {
    if (!res.writableFinished) stream.abort();
  });
  stream.pipe(res);

  return stream;
}

export function createRSCHandler(options: {
  rscPath?: string;
  getModel: (req: IncomingMessage) => Promise<unknown> | unknown;
  moduleMap?: Record<string, unknown>;
  onError?: (error: unknown) => void;
}): (req: IncomingMessage, res: ServerResponse) => Promise<boolean> {
  const {
    rscPath = "/rsc",
    getModel,
    moduleMap = {},
    onError = defaultOnError,
  } = options;

  if (typeof getModel !== "function") {
    throw new Error("createRSCHandler requires a getModel(req) function");
  }

  return async function rscHandler(req, res) {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (url.pathname !== rscPath) {
      return false;
    }

    try {
      const model = await getModel(req);
      sendRSC(res, model, { moduleMap, onError });
      return true;
    } catch (err) {
      onError(err);
      res.statusCode = 500;
      res.setHeader("Content-Type", "text/plain");
      res.end("RSC render error");
      return true;
    }
  };
}
