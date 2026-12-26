const MEDIA_PLAY_EVENT = "rokhsati:media-play";

/**
 * Notify all other media players on the page that a new source started playing
 * so they can pause/stop immediately.
 */
export function notifyMediaPlay(sourceId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ sourceId: string }>(MEDIA_PLAY_EVENT, {
      detail: { sourceId },
    }),
  );
}

/**
 * Subscribe to media-play events from other players. Returns an unsubscribe function.
 */
export function onOtherMediaPlay(
  ownSourceId: string,
  onStop: () => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<{ sourceId?: string }>;
    if (customEvent.detail?.sourceId !== ownSourceId) {
      onStop();
    }
  };

  window.addEventListener(MEDIA_PLAY_EVENT, handler);
  return () => {
    window.removeEventListener(MEDIA_PLAY_EVENT, handler);
  };
}
