// The Flight package does not publish declarations for these entry points.
// Only describe the wire operations used by this runtime.
declare module "react-server-dom-webpack/server" {
  export function renderToPipeableStream(
    model: unknown,
    manifest: Record<string, unknown>,
    options: { onError: (error: unknown) => void },
  ): {
    pipe(destination: import("node:stream").Writable): void;
    abort(reason?: unknown): void;
  };
}

declare module "react-server-dom-webpack/client" {
  export function createFromFetch(response: Promise<Response>): PromiseLike<unknown>;
  export function createFromReadableStream(stream: ReadableStream<Uint8Array>): PromiseLike<unknown>;
}
