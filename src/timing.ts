import type { RenderTimingHook, RenderTimingPhase } from "./types";

export async function measure<T>(hook: RenderTimingHook | undefined, phase: RenderTimingPhase, work: () => T | Promise<T>): Promise<T> {
  if (!hook) return work();
  const start = performance.now();
  try {
    return await work();
  } finally {
    try {
      const notified = hook({ phase, durationMs: performance.now() - start });
      if (notified) void Promise.resolve(notified).catch(() => {});
    } catch {
      // Telemetry must not change responses.
    }
  }
}
