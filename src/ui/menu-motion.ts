/** Keep the old menu visible while its replacement (including native dialogs) is laid out. */
type MenuStep = "grid" | "shelf" | "setup" | "back" | "dismiss";
let current: ViewTransition | undefined;
let capturing = false;

export function moveMenu(step: MenuStep, update: () => void) {
  // A second tap on the outgoing control must not mount another game.
  if (capturing) return;
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return update();

  if (typeof document.startViewTransition !== "function") {
    // Older WebViews can still animate the incoming surface without cloning forms or image data.
    update();
    const incoming = step === "setup" ? "dialog.entry[open]" : "main.library";
    if (step !== "back" || !document.querySelector("dialog.mode-sheet[open]")) {
      document.querySelector(incoming)?.animate?.(
        [{ opacity: .55, translate: "0 8px" }, { opacity: 1, translate: "0 0" }],
        { duration: 185, easing: "ease-out" },
      );
    }
    return;
  }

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
