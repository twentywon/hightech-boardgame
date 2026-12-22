import { drawMove } from "./preview-moves";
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

/** One short silent move over the existing photograph. No second game instance or external media. */
export function mountPreview(dialog: HTMLDialogElement, id: string, group: string, hasPhoto: boolean) {
  const frame = dialog.querySelector<HTMLElement>(".preview-frame")!;
  const image = frame.querySelector("img")!;
  const badge = document.createElement("span");
  badge.className = "preview-players";
  badge.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
    <circle cx="9" cy="8" r="3.6"/><path d="M2.5 20v-1a6.5 5 0 0113 0v1 M16 5a3.5 3.5 0 010 6.5 M18 14.5q4 1 3.5 5.5"/>
  </svg>${playerCount(id, group)}`;
  frame.append(badge);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (!hasPhoto || reduced.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "preview-motion";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(2, 2);
  frame.append(canvas);

  let start = 0, last = 0;
  function animate(now: number) {
    // The setup can go away via Cancel, a direct launch, browser Back or joining a room.
    if (!dialog.isConnected || !dialog.open || reduced.matches) return;
    requestAnimationFrame(animate);
    if (!image.complete || !image.naturalWidth || now - last < 1000 / 24) return;
    last = now;
    start ||= now;
    const t = ((now - start) % 4400) / 4400;
    ctx!.clearRect(0, 0, 320, 240);
    drawMove(id, ctx!, image, t);
    canvas.style.opacity = String(Math.min(1, t * 12, (1 - t) * 10));
  }
  requestAnimationFrame(animate);
}
