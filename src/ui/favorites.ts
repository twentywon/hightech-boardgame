const key = "wtg.favorites.v1";
let favorites = new Set<string>();
let unsaved = false;

/** A blocked quota still leaves this visit's choices intact. */
export function readFavorites() {
  if (!unsaved) {
    try {
      const ids: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(ids)) favorites = new Set(ids.filter((id): id is string => typeof id === "string"));
    } catch { /* Use this tab's last known list. */ }
  }
  return favorites;
}

export function toggleFavorite(id: string) {
  const ids = readFavorites();
  if (!ids.delete(id)) ids.add(id);
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
    unsaved = false;
  } catch { unsaved = true; }
  return ids.has(id);
}

export const starIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2.5 15 9l7 .85-5.2 4.87L18.4 22 12 18.3 5.6 22l1.6-7.28L2 9.85 9 9Z" stroke-linejoin="round" stroke-width="1.9" stroke="currentColor"/></svg>';

/** Swipe, click, and long press share one card. Only a stationary hold toggles the star. */
export function favoriteGestures(rail: HTMLElement, change: (id: string) => void) {
  let hold: { pointer: number; x: number; y: number; timer: number } | undefined;
  let consumed = false;
  function cancel() {
    if (hold) window.clearTimeout(hold.timer);
    hold = undefined;
  }
  rail.addEventListener("pointerdown", e => {
    cancel();
    if (!e.isPrimary || e.button) return;
    consumed = false;
    const card = (e.target as Element).closest<HTMLElement>(".game-card");
    const id = card?.closest<HTMLElement>(".game-entry")?.dataset.game;
    if (!card || !id) return;
    const timer = window.setTimeout(() => {
      if (!card.isConnected || !hold) return;
      consumed = true;
      change(id);
      hold = undefined;
    }, 510);
    hold = { pointer:e.pointerId, x:e.clientX, y:e.clientY, timer };
  });
  rail.addEventListener("pointermove", e => {
    if (hold && Math.hypot(hold.x-e.clientX, hold.y-e.clientY) > 7) cancel();
  });
  for (const event of ["pointercancel","pointerup","lostpointercapture","pointerleave","scroll"])
    rail.addEventListener(event, cancel);
  rail.addEventListener("contextmenu", e => {
    if ((e.target as Element).closest(".game-card")) e.preventDefault();
  });
  rail.addEventListener("click", e => {
    if (!consumed || !e.detail) return;
    consumed = false;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  rail.addEventListener("keydown", e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.code !== "KeyF") return;
    const id = (e.target as Element).closest<HTMLElement>(".game-entry")?.dataset.game;
    if (id) { e.preventDefault(); change(id); }
  });
}
