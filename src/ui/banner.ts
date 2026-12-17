/**
 * Repeats the status line inside the game screen, on the player's side of
 * the table, so the game can be followed without looking at the side panel.
 * The panel's live region remains the accessible source; this copy is hidden
 * from assistive technology.
 */
/** True while the collection's thumbnails are being captured: tables are shown without selection marks. */
export const capturing = () => document.documentElement.dataset.capture === "1";
export function mirrorStatus() {
  queueMicrotask(() => {
    const host = document.querySelector(".board-area"),
      text = document.getElementById("turn")?.textContent ?? "";
    if (!host) return;
    let hint = host.querySelector<HTMLElement>(".board-hint");
    if (!hint) {
      hint = document.createElement("div");
      hint.className = "board-hint";
      hint.setAttribute("aria-hidden", "true");
      host.append(hint);
    }
    if (hint.textContent !== text) hint.textContent = text;
    hint.hidden = !text;
  });
}

/**
 * A short, showy line in the middle of the table for something worth a
 * cheer (a piece taken). It is decoration: the status line says the same.
 */
export function cheer(text: string) {
  // The same heavy white letters as a check (the user asked for one look).
  shout(text);
}

/** A word across the middle of the table, white and heavy, for a moment: check in chess, 장군 in janggi. */
export function shout(text: string) {
  const board = document.querySelector<HTMLElement>(".board-area");
  if (!board || capturing()) return;
  board.querySelector(".board-shout")?.remove();
  const el = document.createElement("div");
  el.className = "board-shout";
  el.setAttribute("aria-hidden", "true");
  el.textContent = text;
  board.append(el);
  setTimeout(() => el.remove(), 1500);
}

/** A short ink impression at the centre, or a lasting mark beside an eliminated traveller. */
export function bankrupt(target?: HTMLElement, impact?: () => void) {
  if (capturing()) return;
  const host = target ?? document.querySelector<HTMLElement>(".board-area");
  if (!host || host.querySelector(":scope > .bankrupt-stamp")) return;
  const seal = document.createElement("div");
  seal.className = `bankrupt-stamp${target ? " small" : ""}`;
  seal.setAttribute("aria-hidden", "true");
  seal.innerHTML = "<strong>파산</strong>";
  host.append(seal);
  if (!target) {
    // A few short, uneven ink streaks spring out at the instant the rim strikes.
    for (let i = 0; i < 16; i++) {
      const mark = document.createElement("i");
      mark.style.setProperty("--angle", `${i * 22.5 + 11}deg`);
      mark.style.setProperty("--reach", `${0.26 + .1 * (i % 4)}em`);
      seal.append(mark);
    }
    setTimeout(() => { if (seal.isConnected) impact?.(); }, 210);
    setTimeout(() => seal.remove(), 2700);
  }
}
