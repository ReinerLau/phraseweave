/**
 * Short live-synthesized tones that bracket the shadowing window.
 *
 * The tones are generated with Web Audio so the app shell stays free of extra
 * audio files and course packs do not need to carry them. Their audible length
 * is CUE_MS; the player waits this long before starting the shadow timer so the
 * tone finishes before the user is expected to speak.
 */

/** Audible length of one start/end cue, including both notes and the release. */
export const CUE_MS = 300;

export type CueKind = "start" | "end";

export interface ShadowCue {
  /** Create/resume the audio context. Call from a user gesture. */
  unlock(): void;
  /** Play one cue; a no-op when the browser cannot synthesize audio. */
  play(kind: CueKind): void;
  /** Silence a cue that is still sounding. */
  stop(): void;
  dispose(): void;
}

type AudioContextConstructor = new () => AudioContext;

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}

function defaultContextFactory(): AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  const Constructor: AudioContextConstructor | undefined =
    (window.AudioContext as AudioContextConstructor | undefined) ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!Constructor) return undefined;
  try {
    return new Constructor();
  } catch {
    return undefined;
  }
}

export function createShadowCue(
  createContext: () => AudioContext | undefined = defaultContextFactory,
): ShadowCue {
  let context: AudioContext | undefined;
  const voices: Voice[] = [];

  function ensureContext(): AudioContext | undefined {
    if (!context) {
      try {
        context = createContext();
      } catch {
        context = undefined;
      }
    }
    return context;
  }

  function silenceVoices() {
    for (const voice of voices) {
      try {
        voice.oscillator.stop();
      } catch {
        // The note may already have stopped on its own schedule.
      }
      try {
        voice.oscillator.disconnect();
      } catch {
        // Disconnecting twice is harmless on every supported browser.
      }
      try {
        voice.gain.disconnect();
      } catch {
        // Same as above.
      }
    }
    voices.length = 0;
  }

  function scheduleNote(
    audio: AudioContext,
    frequency: number,
    startAt: number,
    durationSeconds: number,
  ) {
    const oscillator = audio.createOscillator();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, startAt);

    const gain = audio.createGain();
    // A short attack and release keep the sine wave from clicking.
    const peak = 0.2;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(peak, startAt + 0.01);
    gain.gain.setValueAtTime(peak, startAt + Math.max(0.011, durationSeconds - 0.04));
    gain.gain.linearRampToValueAtTime(0.0001, startAt + durationSeconds);

    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + durationSeconds + 0.01);

    voices.push({ oscillator, gain });
  }

  function play(kind: CueKind) {
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
    silenceVoices();

    const now = audio.currentTime + 0.01;
    // Two notes: rising for "start shadowing", falling for "shadowing over".
    const notes = kind === "start" ? [523.25, 659.25] : [659.25, 440];
    const noteSeconds = 0.12;
    const gapSeconds = 0.04;
    notes.forEach((frequency, index) => {
      scheduleNote(audio, frequency, now + index * (noteSeconds + gapSeconds), noteSeconds);
    });
  }

  function unlock() {
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === "suspended") void audio.resume().catch(() => undefined);
  }

  function stop() {
    silenceVoices();
  }

  function dispose() {
    silenceVoices();
    const audio = context;
    context = undefined;
    if (audio) void audio.close().catch(() => undefined);
  }

  return { unlock, play, stop, dispose };
}
