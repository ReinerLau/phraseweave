import type { EffectScope } from "vue";

import { afterEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";

import { useForegroundReload } from "./useForegroundReload";

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  setVisibility(next: DocumentVisibilityState) {
    this.visibilityState = next;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

function pageshow(persisted: boolean): Event {
  return Object.assign(new Event("pageshow"), { persisted });
}

describe("useForegroundReload", () => {
  let scope: EffectScope | undefined;

  afterEach(() => {
    scope?.stop();
    scope = undefined;
  });

  function setup() {
    const doc = new FakeDocument();
    const win = new EventTarget() as unknown as Window;
    const reload = vi.fn();
    const beforeReload = vi.fn();
    scope = effectScope();
    scope.run(() => {
      useForegroundReload({
        document: doc as unknown as Document,
        window: win,
        reload,
        beforeReload,
      });
    });
    return { doc, win, reload, beforeReload };
  }

  it("reloads once after returning from the background, saving first", () => {
    const { doc, reload, beforeReload } = setup();

    doc.setVisibility("hidden");
    doc.setVisibility("visible");

    expect(beforeReload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(beforeReload.mock.invocationCallOrder[0]).toBeLessThan(
      reload.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    );
  });

  it("does not reload when the page was never hidden", () => {
    const { doc, reload, beforeReload } = setup();

    doc.setVisibility("visible");

    expect(beforeReload).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not reload a second time for repeated visible events", () => {
    const { doc, reload } = setup();

    doc.setVisibility("hidden");
    doc.setVisibility("visible");
    doc.setVisibility("visible");

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloads when a bfcache page is restored", () => {
    const { win, reload } = setup();

    win.dispatchEvent(pageshow(true));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("ignores a normal page load", () => {
    const { win, reload } = setup();

    win.dispatchEvent(pageshow(false));

    expect(reload).not.toHaveBeenCalled();
  });

  it("stops listening after the scope is disposed", () => {
    const { doc, reload } = setup();

    scope?.stop();
    scope = undefined;

    doc.setVisibility("hidden");
    doc.setVisibility("visible");

    expect(reload).not.toHaveBeenCalled();
  });
});
