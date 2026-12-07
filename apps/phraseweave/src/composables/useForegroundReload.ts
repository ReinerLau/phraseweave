import { onScopeDispose } from "vue";

export interface ForegroundReloadOptions {
  /** Persist anything that must survive the reload, such as the progress index. */
  beforeReload?: () => void;
  /** Test seam; defaults to window.location.reload(). */
  reload?: () => void;
  /** Test seam; defaults to document. */
  document?: Document;
  /** Test seam; defaults to window. */
  window?: Window;
}

/**
 * Reload the player page once when the app comes back from the background.
 *
 * iOS can leave Web Audio's output dead after an app switch even when the
 * context still reports "running", so a resumed context cannot be trusted.
 * Rebuilding the whole document is the reliable recovery the user already
 * confirmed with a manual refresh (see ADR 0059). The listener lives in the
 * player view, so the catalog never restarts.
 */
export function useForegroundReload(options: ForegroundReloadOptions = {}) {
  const doc = options.document ?? (typeof document === "undefined" ? undefined : document);
  if (!doc) return;
  // Bind the narrowed document so the event callbacks keep the non-null type.
  const targetDoc: Document = doc;
  const win = options.window ?? (typeof window === "undefined" ? undefined : window);
  const reload = options.reload ?? (() => window.location.reload());

  let hidden = false;
  let reloaded = false;

  function reloadOnce() {
    if (reloaded) return;
    reloaded = true;
    try {
      options.beforeReload?.();
    } catch {
      // A failed save must not block the reload.
    }
    reload();
  }

  function onVisibilityChange() {
    if (targetDoc.visibilityState === "hidden") {
      hidden = true;
      return;
    }
    if (targetDoc.visibilityState !== "visible" || !hidden) return;
    hidden = false;
    reloadOnce();
  }

  function onPageShow(event: PageTransitionEvent) {
    if (!event.persisted) return;
    reloadOnce();
  }

  targetDoc.addEventListener("visibilitychange", onVisibilityChange);
  win?.addEventListener("pageshow", onPageShow);

  onScopeDispose(() => {
    targetDoc.removeEventListener("visibilitychange", onVisibilityChange);
    win?.removeEventListener("pageshow", onPageShow);
  });
}
