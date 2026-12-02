import type { LessonItem } from "../lib/types";

interface MediaSessionLike {
  metadata: unknown;
  setActionHandler(action: string, handler: (() => void) | null): void;
}

export function useMediaSession() {
  const session =
    typeof navigator !== "undefined"
      ? (navigator as unknown as { mediaSession?: MediaSessionLike }).mediaSession
      : undefined;

  function update(
    lessonTitle: string,
    item: LessonItem | undefined,
    index: number,
    total: number,
    options: { exposeEnglish: boolean } = { exposeEnglish: true },
  ) {
    if (!session || typeof MediaMetadata === "undefined") return;
    session.metadata = new MediaMetadata({
      title: options.exposeEnglish ? item?.english ?? "Phraseweave" : "Phraseweave",
      artist: `${lessonTitle} · ${Math.min(index + 1, total)}/${total}`,
      album: "Phraseweave",
    });
  }

  function setHandlers(handlers: {
    play?: () => void;
    pause?: () => void;
    next?: () => void;
    previous?: () => void;
  }) {
    if (!session) return;
    const safe = (name: string, handler?: () => void) => {
      try {
        session.setActionHandler(name, handler ?? null);
      } catch {
        // Unsupported action names differ between browsers; ignore them.
      }
    };
    safe("play", handlers.play);
    safe("pause", handlers.pause);
    safe("nexttrack", handlers.next);
    safe("previoustrack", handlers.previous);
  }

  return { update, setHandlers };
}
