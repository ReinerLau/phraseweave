import { describe, expect, it, vi } from "vitest";

import { createShadowCue, CUE_MS } from "./cue";

type CueContextState = AudioContextState | "interrupted";

function audioParam() {
  return {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
  };
}

class FakeGain {
  gain = audioParam();
  connect = vi.fn();
  disconnect = vi.fn();
}

class FakeOscillator {
  type = "sine";
  frequency = audioParam();
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn((_when?: number) => {
    // Model the platform: a note scheduled while the context is not running
    // never reaches the speakers, even if its start() calls the same.
    if (this.owner.state === "running") this.owner.audibleNotes += 1;
  });
  stop = vi.fn((_when?: number) => {});

  constructor(private owner: FakeAudioContext) {}
}

class FakeAudioContext {
  currentTime = 0;
  destination = {};
  audibleNotes = 0;
  gains: FakeGain[] = [];
  oscillators: FakeOscillator[] = [];
  listeners = new Set<() => void>();
  private currentState: CueContextState = "running";

  get state(): CueContextState {
    return this.currentState;
  }

  set state(next: CueContextState) {
    if (this.currentState === next) return;
    this.currentState = next;
    for (const listener of [...this.listeners]) listener();
  }

  addEventListener = vi.fn((type: string, listener: () => void) => {
    if (type === "statechange") this.listeners.add(listener);
  });
  removeEventListener = vi.fn((type: string, listener: () => void) => {
    if (type === "statechange") this.listeners.delete(listener);
  });

  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
  createGain = vi.fn(() => {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  });
  createOscillator = vi.fn(() => {
    if (this.currentState === "closed") throw new Error("InvalidStateError");
    const oscillator = new FakeOscillator(this);
    this.oscillators.push(oscillator);
    return oscillator;
  });
}

function asContext(context: FakeAudioContext): AudioContext {
  return context as unknown as AudioContext;
}

describe("createShadowCue", () => {
  it("creates a context and resumes it when unlocked", () => {
    const context = new FakeAudioContext();
    context.state = "suspended";
    const cue = createShadowCue(() => asContext(context));

    cue.unlock();

    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it("resumes a context the operating system interrupted", () => {
    // iOS Safari reports "interrupted" after the screen locks, a call, or a
    // switch to another app. It is not "suspended", so it must be recovered
    // too; otherwise every later cue is silent until the page reloads.
    const context = new FakeAudioContext();
    context.state = "interrupted";
    const cue = createShadowCue(() => asContext(context));

    cue.unlock();

    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it("recovers an interrupted context before playing a cue", async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext();
    context.state = "interrupted";
    const cue = createShadowCue(() => asContext(context));

    cue.play("start");

    await vi.advanceTimersByTimeAsync(0);

    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.audibleNotes).toBe(2);
  });

  it("resumes on its own after the system interrupts a running context", async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext();
    const cue = createShadowCue(() => asContext(context));
    cue.unlock();

    context.state = "interrupted";
    await vi.advanceTimersByTimeAsync(300);

    expect(context.resume).toHaveBeenCalled();
    expect(context.state).toBe("running");
  });

  it("retries a rejected resume and plays again once the context is back", async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext();
    context.state = "interrupted";
    let attempts = 0;
    context.resume.mockImplementation(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("still interrupted");
      context.state = "running";
    });

    const cue = createShadowCue(() => asContext(context));
    cue.play("start");
    await vi.advanceTimersByTimeAsync(0);
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(context.audibleNotes).toBe(0);

    await vi.advanceTimersByTimeAsync(300);
    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(context.state).toBe("running");

    cue.play("end");
    expect(context.audibleNotes).toBe(2);
  });

  it("stops retrying after dispose", async () => {
    vi.useFakeTimers();
    const context = new FakeAudioContext();
    context.state = "interrupted";
    context.resume.mockRejectedValue(new Error("still interrupted"));
    const cue = createShadowCue(() => asContext(context));

    cue.unlock();
    await vi.advanceTimersByTimeAsync(0);
    expect(context.resume).toHaveBeenCalledTimes(1);

    cue.dispose();
    await vi.advanceTimersByTimeAsync(5_000);

    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it("schedules two rising notes for the start cue", () => {
    const context = new FakeAudioContext();
    const cue = createShadowCue(() => asContext(context));

    cue.play("start");

    expect(context.oscillators).toHaveLength(2);
    expect(
      context.oscillators.map((oscillator) => oscillator.frequency.setValueAtTime.mock.calls[0][0]),
    ).toEqual([523.25, 659.25]);

    const [first, second] = context.oscillators;
    const firstStart = first.start.mock.calls[0][0] as number;
    const secondStart = second.start.mock.calls[0][0] as number;
    expect(secondStart).toBeGreaterThan(firstStart);
    expect(Math.round((second.stop.mock.calls[0][0] as number) * 1000)).toBeLessThanOrEqual(CUE_MS);
  });

  it("schedules two falling notes for the end cue", () => {
    const context = new FakeAudioContext();
    const cue = createShadowCue(() => asContext(context));

    cue.play("end");

    expect(
      context.oscillators.map((oscillator) => oscillator.frequency.setValueAtTime.mock.calls[0][0]),
    ).toEqual([659.25, 440]);
  });

  it("stops the notes that are still sounding", () => {
    const context = new FakeAudioContext();
    const cue = createShadowCue(() => asContext(context));

    cue.play("start");
    cue.stop();

    for (const oscillator of context.oscillators) {
      expect(oscillator.stop).toHaveBeenCalledTimes(2);
      expect(oscillator.disconnect).toHaveBeenCalled();
    }
  });

  it("closes the context on dispose", () => {
    const context = new FakeAudioContext();
    const cue = createShadowCue(() => asContext(context));

    cue.unlock();
    cue.dispose();

    expect(context.close).toHaveBeenCalledTimes(1);
  });

  it("creates a fresh context when the browser closed the old one", async () => {
    vi.useFakeTimers();
    const first = new FakeAudioContext();
    const second = new FakeAudioContext();
    second.state = "suspended";
    const factory = vi.fn(() => asContext(first));
    const cue = createShadowCue(factory);
    cue.unlock();

    first.state = "closed";
    factory.mockReturnValue(asContext(second));
    cue.play("start");
    await vi.advanceTimersByTimeAsync(0);

    expect(factory).toHaveBeenCalledTimes(2);
    expect(second.audibleNotes).toBe(2);
  });

  it("is a silent no-op without a context", () => {
    const cue = createShadowCue(() => undefined);

    expect(() => {
      cue.unlock();
      cue.play("start");
      cue.stop();
      cue.dispose();
    }).not.toThrow();
  });

  it("is a silent no-op when the context cannot be created", () => {
    const cue = createShadowCue(() => {
      throw new Error("no audio");
    });

    expect(() => {
      cue.unlock();
      cue.play("end");
    }).not.toThrow();
  });
});
