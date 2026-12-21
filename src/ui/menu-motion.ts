/** Keep the old menu visible while its replacement (including native dialogs) is laid out. */
let current: ViewTransition | undefined;
let capturing = false;

export function moveMenu(update: () => void) {
  // A second tap on the outgoing control must not mount another game.
  if (capturing) return;
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return update();

  if (typeof document.startViewTransition !== "function") return update();

  const root = document.documentElement;
  root.dataset.menuMotion = "dismiss";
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
