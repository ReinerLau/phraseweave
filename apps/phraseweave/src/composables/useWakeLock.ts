import { onScopeDispose, ref } from "vue";

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
}

interface WakeLockNavigator {
  wakeLock?: {
    request(type: "screen"): Promise<WakeLockSentinelLike>;
  };
}

export function useWakeLock() {
  const supported =
    typeof navigator !== "undefined" && !!(navigator as unknown as WakeLockNavigator).wakeLock;
  const active = ref(false);
  let sentinel: WakeLockSentinelLike | undefined;

  async function request() {
    if (!supported || sentinel) return;
    try {
      sentinel = await (navigator as unknown as WakeLockNavigator).wakeLock!.request("screen");
      active.value = true;
      sentinel.addEventListener("release", () => {
        sentinel = undefined;
        active.value = false;
      });
    } catch {
      active.value = false;
    }
  }

  async function release() {
    const current = sentinel;
    sentinel = undefined;
    active.value = false;
    if (current && !current.released) {
      await current.release().catch(() => undefined);
    }
  }

  function onVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.visibilityState === "hidden") {
      void release();
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  onScopeDispose(() => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    void release();
  });

  return { supported, active, request, release };
}
