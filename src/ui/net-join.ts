import "./net-join.css";
import { onlineAvailable, type OnlineJoin } from "../net/online";
import { bindOnline, pinForm } from "./net-pin";
import { openQuietly } from "./net-lobby";

export const canJoin = onlineAvailable;

export function joinLabel() {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6M3 12h12m-5-5 5 5-5 5"/></svg>참가하기`;
}

/** The code selects the host’s game directly from the collection. */
export function openJoin(games: ReadonlySet<string>, go: (target: OnlineJoin) => void) {
  const d = document.createElement("dialog");
  d.className = "setup-dialog net-lobby net-join";
  d.setAttribute("aria-labelledby", "join-heading");
  d.innerHTML = `<div class="dialog-body net-body">${pinForm}</div>
    <button id="net-cancel" aria-label="닫기"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12 M6 18 18 6"/></svg></button>`;
  const body = d.querySelector<HTMLElement>(".net-body")!;
  document.body.append(d);
  const stop = bindOnline(body, (target) => {
    if (!games.has(target.game)) return "이 버전에서 참가할 수 없는 게임입니다.";
    finish();
    return go(target);
  });
  function finish() {
    stop?.();
    if (d.open) d.close();
    d.remove();
  }
  d.querySelector<HTMLButtonElement>("#net-cancel")!.onclick = finish;
  d.addEventListener("close", finish, { once: true });
  openQuietly(d);
  if (matchMedia("(pointer:fine)").matches) body.querySelector<HTMLInputElement>("#net-pin")!.focus({ preventScroll: true });
}
