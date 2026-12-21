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
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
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
  // A stopped game takes the cover with it. A renderer without a ready signal
  // gets the same fade after a bounded wait (including on older WebViews).
  cover.addEventListener("animationend", () => cover.remove(), { once: true });
}
