/** Retry a stale/missing chunk once per build and URL, then leave a usable error view. */
export function recoverClientChunk(error: unknown): boolean {
    if (typeof window === "undefined" || !/ChunkLoadError|Loading chunk .*failed|Failed to fetch dynamically imported module/i.test(String((error as Error)?.name) + ":" + String((error as Error)?.message))) return false;
    const build = (window as any).__WEBFRAMEZ_REACT_BUILD_ID || "unknown";
    const key = "webframez-chunk-retry:" + build + ":" + window.location.pathname + window.location.search;
    try {
        if (window.sessionStorage.getItem(key)) return false;
        window.sessionStorage.setItem(key, "1");
    } catch {
        // Without persistent storage an automatic reload could loop indefinitely.
        return false;
    }
    window.location.reload();
    return true;
}
