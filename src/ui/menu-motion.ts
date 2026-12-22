import { games } from "../core/catalog";
import { idOf } from "../net/route";
import { thumb } from "./thumbs";
import { gomoku } from "./openings/gomoku";
import { yacht } from "./openings/yacht";
import { bowling } from "./openings/bowling";
import { battleship } from "./openings/battleship";

const scenes: Partial<Record<string, () => string>> = { gomoku, yacht, bowling, battleship };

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
  const scene = scenes[kind];
  if (scene && !first) return;
  if (document.hidden || document.documentElement.dataset.capture === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cover = document.createElement("div");
  cover.className = "table-reveal";
  cover.setAttribute("aria-hidden", "true");
  if (scene) {
    // Hold the opening's own background through the menu transition and GPU
    // warm-up. The illustration starts moving only when the board can paint.
    cover.dataset.kind = kind;
    cover.addEventListener("pointerdown", () => cover.remove(), { once: true });
  } else {
    const picture = thumb(game);
    if (!picture) return;
    const image = new Image();
    image.alt = "";
    image.src = picture;
    cover.append(image);
  }
  cover.addEventListener("animationstart", () => {
    if (!cover.isConnected || main.hasAttribute("data-menu-paused") || main.querySelector("[data-opening], .webgl-error")) return;
    showOpening(main, kind, scene?.());
    if (scene) cover.remove();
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

function showOpening(main: HTMLElement, kind: string, scene?: string) {
  const flourish = document.createElement("div");
  flourish.className = "table-opening";
  flourish.dataset.kind = kind;
  flourish.setAttribute("aria-hidden", "true");
  if (scene) {
    flourish.dataset.scene = "";
    flourish.innerHTML = scene; // Only the static artwork from scenes above.
    // The layer receives the entire skip gesture. During the final fade it
    // stops hit testing, so a fresh pointerdown goes directly to the board.
    flourish.addEventListener("pointerdown", () => flourish.remove(), { once: true });
  } else {
    const count = kind === "sticks" ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const piece = document.createElement("i");
      piece.style.setProperty("--i", String(i));
      flourish.append(piece);
    }
  }
  const clear = () => {
    flourish.remove();
    main.removeEventListener("pointerdown", clear, true);
    main.removeEventListener("keydown", clear, true);
  };
  const finish = (event: AnimationEvent) => {
    if (event.target === flourish) clear();
  };
  if (!scene) {
    main.addEventListener("pointerdown", clear, true);
    main.addEventListener("keydown", clear, true);
  }
  flourish.addEventListener("animationend", finish);
  flourish.addEventListener("animationcancel", finish);
  main.append(flourish);
}

/** Bespoke scenes take precedence over the shared motifs. */
export function openingFor(game: string) {
  if (game === "gomoku" || game === "bowling" || game === "battleship") return game;
  if (game === "yacht-dice") return "yacht";
  if (game === "yut-nori") return "sticks";
  if (game === "continent-conquest") return "dice";
  const category = games.find(item => idOf(item.en) === game)?.category;
  switch (category) {
    case "카드게임": return "cards";
    case "주사위게임": return "dice";
    case "스포츠게임": return "sprint";
    case "퍼즐게임": return "tiles";
    case "아케이드게임": return "coins";
    default: return "stones";
  }
}
