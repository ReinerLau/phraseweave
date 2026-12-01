import { describe, expect, it, vi } from "vitest";

import { createShadowCue, CUE_MS } from "./cue";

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
  start = vi.fn();
  stop = vi.fn();
}

class FakeAudioContext {
  state: AudioContextState = "running";
  currentTime = 0;
  destination = {};
  gains: FakeGain[] = [];
  oscillators: FakeOscillator[] = [];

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
    const oscillator = new FakeOscillator();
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
