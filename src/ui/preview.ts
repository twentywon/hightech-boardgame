import "./preview.css";

// The collection filter groups all multiplayer titles together as "2인용".
// Count people across all supported modes, including the online room.
const fourSeats = new Set([
  "yut-nori", "world-tour", "snakes-and-ladders", "ludo", "one-card", "old-maid",
  "number-code", "hex-conquest", "slot-car", "gravity-soccer", "hula", "territory", "russian-roulette",
]);

export function playerCount(id: string, group: string) {
  if (group === "1인용") return "1인";
  const max = id === "soccer" || id === "continent-conquest" ? 6 : fourSeats.has(id) ? 4 : 2;
  return `1~${max}인`;
}

/** Keep the original still photograph and overlay only the player count. */
export function mountPreview(dialog: HTMLDialogElement, id: string, group: string) {
  const frame = dialog.querySelector<HTMLElement>(".preview-frame")!;
  const badge = document.createElement("span");
  badge.className = "preview-players";
  badge.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <circle cx="9" cy="8" r="3.6"/><path d="M2.5 20v-1a6.5 5 0 0113 0v1 M16 5a3.5 3.5 0 010 6.5 M18 14.5q4 1 3.5 5.5"/>
  </svg>${playerCount(id, group)}`;
  frame.append(badge);
}
