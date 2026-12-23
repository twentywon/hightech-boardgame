import "./stone-picker.css";
import { setupBackButton } from "./dialog";

/** Arm the selector on the live table, once the illustration (if any) has left.
 * Observe this table only: a table replaced during launch can never open a stale picker. */
export function pickStone(main: HTMLElement, local: boolean, choose: (color: "black" | "white") => void, exit: () => void, previous: () => void) {
  const d = document.createElement("dialog");
  d.className = "stone-picker";
  d.setAttribute("aria-labelledby", "stone-heading");
  d.innerHTML = `<h2 id="stone-heading">${local ? "플레이어 1의 돌 선택" : "내 돌 선택"}</h2>
    <div class="stone-options">
      <button data-stone="black"><i aria-hidden="true"></i><b>흑돌</b><span>선공</span></button>
      <button data-stone="white"><i aria-hidden="true"></i><b>백돌</b><span>후공</span></button>
    </div>
    <button class="stone-exit" aria-label="나가기"><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg></button>`;
  const leave = () => {
    d.remove();
    exit();
  };
  const back = setupBackButton(() => {
    d.close();
    d.remove();
    previous();
  });
  d.prepend(back);
  d.oncancel = event => { event.preventDefault(); back.click(); };
  d.querySelector<HTMLButtonElement>(".stone-exit")!.onclick = leave;
  d.querySelectorAll<HTMLButtonElement>("[data-stone]").forEach(button => {
    button.onclick = () => {
      d.close();
      d.remove();
      choose(button.dataset.stone === "black" ? "black" : "white");
    };
  });
  function present() {
    if (d.isConnected) return;
    if (main.querySelector(".table-opening, .table-reveal") || main.hasAttribute("data-menu-paused")) return;
    observer.disconnect();
    if (!main.isConnected || main.querySelector(".webgl-error")) return;
    main.append(d);
    d.showModal();
  }
  const observer = new MutationObserver(present);
  observer.observe(main, { childList: true, attributeFilter: ["data-menu-paused"] });
  // The new-game dialog closes after its click handler returns.
  queueMicrotask(present);
}
