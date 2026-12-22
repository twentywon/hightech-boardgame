import { games } from "../core/catalog";
import { idOf } from "../net/route";
import { thumb } from "./thumbs";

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

/** Keep the first empty canvas out of sight. Never delay the real game loop or move its hit targets. */
export function revealTable(main: HTMLElement, game: string) {
  if (document.hidden || document.documentElement.dataset.capture === "1" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const picture = thumb(game);
  if (!picture) return;
  const cover = document.createElement("div");
  cover.className = "table-reveal";
  cover.setAttribute("aria-hidden", "true");
  const image = new Image();
  image.alt = "";
  image.src = picture;
  cover.append(image);
  main.append(cover);

  // Match the reveal to the game, without covering the first live input. A native
  // opening (actual cards dealt or pieces placed in 3D) takes precedence.
  cover.addEventListener("animationstart", () => {
    if (main.querySelector("[data-opening], .webgl-error") || !main.isConnected) return;
    const flourish = document.createElement("div");
    flourish.className = "table-opening";
    flourish.dataset.kind = openingFor(game);
    flourish.setAttribute("aria-hidden", "true");
    const count = flourish.dataset.kind === "sticks" ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const piece = document.createElement("i");
      piece.style.setProperty("--i", String(i));
      flourish.append(piece);
    }
    main.append(flourish);
    const clear = () => {
      flourish.remove();
      main.removeEventListener("pointerdown", clear, true);
      main.removeEventListener("keydown", clear, true);
    };
    main.addEventListener("pointerdown", clear, true);
    main.addEventListener("keydown", clear, true);
    flourish.addEventListener("animationend", event => {
      if (event.target === flourish) clear();
    });
    flourish.addEventListener("animationcancel", clear);
  }, { once: true });
  // A stopped game takes the cover with it. A renderer without a ready signal
  // gets the same fade after a bounded wait (including on older WebViews).
  cover.addEventListener("animationend", () => cover.remove(), { once: true });
}


/** Shared opening motifs, keyed by the same genre as the library. */
export function openingFor(game: string) {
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
