import { modernScenes } from "./openings/modern";
import { strategyScenes } from "./openings/strategy";
import { classicScenes } from "./openings/classics";
import { reversi } from "./openings/reversi";
import { gomoku } from "./openings/gomoku";
import { yacht } from "./openings/yacht";
import { bowling } from "./openings/bowling";
import { battleship } from "./openings/battleship";

const scenes: Partial<Record<string, () => string>> = { gomoku, reversi, yacht, bowling, battleship, ...classicScenes, ...strategyScenes, ...modernScenes };

/** Keep the old menu visible while its replacement (including native dialogs) is laid out. */
let current: ViewTransition | undefined;
let capturing = false;

export function canTransition() {
  return typeof document.startViewTransition === "function" && !document.hidden &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function moveMenu(update: () => void, step: "dismiss" | "launch" = "dismiss") {
  // A second tap on the outgoing control must not mount another game.
  if (capturing) return;
  if (!canTransition()) return update();

  const root = document.documentElement;
  root.dataset.menuMotion = step;
  capturing = true;
  const transition = document.startViewTransition(() => {
    try { update(); }
    finally { capturing = false; }
  });
  current = transition;
  // A quick reversal or rotation can skip a snapshot. The update still runs exactly once.
  transition.ready.catch(() => {});
  const done = () => {
    if (current !== transition) return;
    delete root.dataset.menuMotion;
    current = undefined;
  };
  transition.finished.then(done, done);
}

// A visit starts in the collection or when a room switches games. Replaying a
// round rebuilds the table without returning to either of those entry points.
let pendingVisit: string | null = null;
export function beginTableVisit(game: string | null) {
  pendingVisit = game;
}

export function revealTable(main: HTMLElement, game: string) {
  const first = pendingVisit === game;
  pendingVisit = null;
  const kind = openingFor(game);
  if (!first || !kind) return;
  const scene = scenes[kind]!;
  if (document.hidden || document.documentElement.dataset.capture === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  // The setup photograph is already available. No WebGL readiness wait here.
  if (main.classList.contains("table-preparation")) return showOpening(main, kind, scene());
  const cover = document.createElement("div");
  cover.className = "table-reveal";
  cover.setAttribute("aria-hidden", "true");
  cover.dataset.kind = kind;
  cover.addEventListener("pointerdown", () => cover.remove(), { once: true });
  cover.addEventListener("animationstart", () => {
    if (!cover.isConnected || main.hasAttribute("data-menu-paused") || main.querySelector("[data-opening], .webgl-error")) return;
    showOpening(main, kind, scene());
    cover.remove();
  }, { once: true });
  cover.addEventListener("animationend", () => cover.remove(), { once: true });
  main.append(cover);
}

// The initial focus can be on the body, a button, or the canvas. Consume the
// skip before a focused control can turn the same keystroke into a game move.
let skipKey = "";
export function handleOpeningKey(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  if (!event.repeat) skipKey = "";
  const layer = document.querySelector<HTMLElement>(".table-opening[data-scene], .table-reveal[data-kind]");
  if (layer?.getClientRects().length && getComputedStyle(layer).pointerEvents !== "none" && !document.querySelector("dialog[open]")) {
    skipKey = event.key;
    layer.remove();
  } else if (!event.repeat || skipKey !== event.key) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}

function showOpening(main: HTMLElement, kind: string, scene: string) {
  const layer = document.createElement("div");
  layer.className = "table-opening";
  layer.dataset.kind = kind;
  layer.dataset.scene = "";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = scene;
  layer.addEventListener("pointerdown", () => layer.remove(), { once: true });
  const finish = (event: AnimationEvent) => {
    if (event.target === layer) layer.remove();
  };
  layer.addEventListener("animationend", finish);
  layer.addEventListener("animationcancel", finish);
  main.append(layer);
}

export function openingFor(game: string) {
  const kind = game === "yacht-dice" ? "yacht" : game;
  return Object.hasOwn(scenes, kind) ? kind : null;
}
