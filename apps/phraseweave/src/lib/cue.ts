/**
 * Short live-synthesized tones that bracket the shadowing window.
 *
 * The tones are generated with Web Audio so the app shell stays free of extra
 * audio files and course packs do not need to carry them. Their audible length
 * is CUE_MS; the player waits this long before starting the shadow timer so the
 * tone finishes before the user is expected to speak.
 *
 * Browsers pause the audio context on their own when the operating system
 * interrupts the page (phone call, screen lock, switching apps). WebKit exposes
 * that as "interrupted" instead of "suspended"; either way the context has to
 * be resumed explicitly, otherwise every later cue is silent until a reload.
 * iOS also occasionally rejects the first resume() right after the page comes
 * back, so a rejected resume is retried for a short while.
 */

import { isAudioDebugEnabled, logAudioDebug } from "./audioDebug";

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

/** WebKit reports OS interruptions as "interrupted"; the DOM lib omits it. */
type CueContextState = AudioContextState | "interrupted";

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}

const RECOVERY_DELAY_MS = 250;
/** iOS can reject resume() while the audio session is still coming back. */
const MAX_RECOVERY_ATTEMPTS = 4;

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

function contextState(audio: AudioContext): CueContextState {
  return audio.state as CueContextState;
}

export function createShadowCue(
  createContext: () => AudioContext | undefined = defaultContextFactory,
): ShadowCue {
  let context: AudioContext | undefined;
  const voices: Voice[] = [];
  let recoveryTimer: ReturnType<typeof setTimeout> | undefined;
  let recoveryAttempts = 0;
  let cueToken = 0;
  let levelProbe: { audio: AudioContext; node: AnalyserNode } | undefined;

  function clearRecovery() {
    if (recoveryTimer !== undefined) {
      clearTimeout(recoveryTimer);
      recoveryTimer = undefined;
    }
  }

  function detach(audio: AudioContext) {
    try {
      audio.removeEventListener("statechange", handleStateChange);
    } catch {
      // A context that is already gone cannot keep a listener.
    }
  }

  function handleStateChange() {
    const audio = context;
    if (!audio) return;
    const state = contextState(audio);
    logAudioDebug("context.state", { state });
    if (state === "running" || state === "closed") {
      clearRecovery();
      recoveryAttempts = 0;
      return;
    }
    // The platform paused the context behind our back; try to bring it back
    // even without a user gesture, and let resumeOnce() retry if it fails.
    recoveryAttempts = 0;
    scheduleRecovery();
  }

  function ensureContext(): AudioContext | undefined {
    if (context && contextState(context) === "closed") {
      // The browser closed it (for example after resetting media services);
      // only a fresh context can play again.
      logAudioDebug("context.replace", { from: "closed" });
      dropLevelProbe();
      detach(context);
      context = undefined;
    }
    if (!context) {
      try {
        context = createContext();
      } catch {
        context = undefined;
      }
      if (context) {
        logAudioDebug("context.create", { state: contextState(context) });
        try {
          context.addEventListener("statechange", handleStateChange);
        } catch {
          // Older WebKit lacks the event; recovery falls back to unlock/play.
        }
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

  function dropLevelProbe() {
    if (!levelProbe) return;
    try {
      levelProbe.node.disconnect();
    } catch {
      // The old context may already be gone.
    }
    levelProbe = undefined;
  }

  function levelProbeFor(audio: AudioContext): AnalyserNode | undefined {
    if (!isAudioDebugEnabled()) return undefined;
    if (levelProbe && levelProbe.audio !== audio) dropLevelProbe();
    if (!levelProbe) {
      try {
        const node = audio.createAnalyser();
        node.fftSize = 2048;
        node.connect(audio.destination);
        levelProbe = { audio, node };
      } catch {
        levelProbe = undefined;
      }
    }
    return levelProbe?.node;
  }

  function sampleLevel(audio: AudioContext, kind: CueKind) {
    const probe = levelProbe;
    if (!probe || probe.audio !== audio) return;
    const buffer = new Float32Array(probe.node.fftSize);
    let peak = 0;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      try {
        probe.node.getFloatTimeDomainData(buffer);
        for (const value of buffer) peak = Math.max(peak, Math.abs(value));
      } catch {
        // A probe on a dying context is not worth reporting.
      }
      if (Date.now() - startedAt < 360) return;
      clearInterval(timer);
      // A rendered level here means Web Audio produced the tone; whether the
      // speaker plays it depends on the audio session, which is logged too.
      logAudioDebug("cue.level", {
        kind,
        peak: Number(peak.toFixed(4)),
        state: contextState(audio),
        currentTime: Number(audio.currentTime.toFixed(3)),
      });
    }, 60);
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
    // Diagnostics route the cue through an analyser; the normal path connects
    // straight to the speakers.
    const probe = levelProbeFor(audio);
    if (probe) gain.connect(probe);
    else gain.connect(audio.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + durationSeconds + 0.01);

    voices.push({ oscillator, gain });
  }

  function scheduleCue(audio: AudioContext, kind: CueKind) {
    const now = audio.currentTime + 0.01;
    // Two notes: rising for "start shadowing", falling for "shadowing over".
    const notes = kind === "start" ? [523.25, 659.25] : [659.25, 440];
    const noteSeconds = 0.12;
    const gapSeconds = 0.04;
    notes.forEach((frequency, index) => {
      scheduleNote(audio, frequency, now + index * (noteSeconds + gapSeconds), noteSeconds);
    });
    logAudioDebug("cue.notes", {
      kind,
      notes: notes.length,
      currentTime: Number(audio.currentTime.toFixed(3)),
    });
    sampleLevel(audio, kind);
  }

  function resumeOnce(audio: AudioContext): Promise<boolean> {
    if (contextState(audio) === "running") return Promise.resolve(true);
    if (contextState(audio) === "closed") return Promise.resolve(false);
    logAudioDebug("resume.start", { state: contextState(audio) });
    try {
      return Promise.resolve(audio.resume()).then(
        () => {
          const running = contextState(audio) === "running";
          logAudioDebug("resume.settled", { running, state: contextState(audio) });
          return running;
        },
        (cause) => {
          logAudioDebug("resume.settled", {
            running: false,
            state: contextState(audio),
            error: String(cause),
          });
          return false;
        },
      );
    } catch (cause) {
      logAudioDebug("resume.settled", {
        running: false,
        state: contextState(audio),
        error: String(cause),
      });
      return Promise.resolve(false);
    }
  }

  function scheduleRecovery() {
    if (recoveryTimer !== undefined) return;
    const audio = context;
    if (!audio) return;
    if (contextState(audio) === "running" || contextState(audio) === "closed") return;
    if (recoveryAttempts >= MAX_RECOVERY_ATTEMPTS) return;
    recoveryAttempts += 1;
    logAudioDebug("recovery.schedule", { attempt: recoveryAttempts, state: contextState(audio) });
    recoveryTimer = setTimeout(() => {
      recoveryTimer = undefined;
      const current = context;
      if (!current) return;
      if (contextState(current) === "running" || contextState(current) === "closed") return;
      void resumeOnce(current).then((running) => {
        if (running) {
          recoveryAttempts = 0;
          return;
        }
        scheduleRecovery();
      });
    }, RECOVERY_DELAY_MS);
  }

  function recover(audio: AudioContext): Promise<boolean> {
    if (contextState(audio) === "running") {
      clearRecovery();
      recoveryAttempts = 0;
      return Promise.resolve(true);
    }
    if (contextState(audio) === "closed") return Promise.resolve(false);
    return resumeOnce(audio).then((running) => {
      if (running) {
        clearRecovery();
        recoveryAttempts = 0;
      } else {
        scheduleRecovery();
      }
      return running;
    });
  }

  function play(kind: CueKind) {
    const audio = ensureContext();
    if (!audio) return;
    silenceVoices();
    const token = ++cueToken;
    logAudioDebug("cue.play", {
      kind,
      state: contextState(audio),
      currentTime: Number(audio.currentTime.toFixed(3)),
    });
    if (contextState(audio) === "running") {
      scheduleCue(audio, kind);
      return;
    }
    logAudioDebug("cue.defer", { kind, state: contextState(audio) });
    // Play once the resumed context is actually running; a cue scheduled on a
    // paused context would be lost without ever sounding.
    void recover(audio).then((running) => {
      if (token !== cueToken) {
        logAudioDebug("cue.dropped", { kind, reason: "stopped" });
        return;
      }
      if (!running || context !== audio) {
        logAudioDebug("cue.dropped", { kind, reason: "resume-failed" });
        return;
      }
      try {
        scheduleCue(audio, kind);
      } catch {
        // A cue failure must never interrupt the loop; only the sound is lost.
      }
    });
  }

  function unlock() {
    const audio = ensureContext();
    if (!audio) return;
    logAudioDebug("cue.unlock", { state: contextState(audio) });
    recoveryAttempts = 0;
    if (contextState(audio) === "running") return;
    void recover(audio);
  }

  function stop() {
    cueToken += 1;
    silenceVoices();
  }

  function dispose() {
    cueToken += 1;
    clearRecovery();
    silenceVoices();
    const audio = context;
    context = undefined;
    if (!audio) return;
    logAudioDebug("context.dispose", { state: contextState(audio) });
    dropLevelProbe();
    detach(audio);
    if (contextState(audio) === "closed") return;
    try {
      void audio.close().catch(() => undefined);
    } catch {
      // Closing an already-closed context is fine.
    }
  }

  return { unlock, play, stop, dispose };
}
