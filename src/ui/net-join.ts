import { onlineAvailable, type OnlineJoin } from "../net/online";
import { bindOnline, nameField, onlineNotice, pinForm } from "./net-pin";
import { keepName, openQuietly, typedName } from "./net-lobby";

export const canJoin = onlineAvailable;

export function joinLabel() {
  return `<svg class="net-pin-mark" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="M3 3h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 10h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 17h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4z"/>
  </svg><span><b>참가하기</b><small>온라인 멀티 · 코드 4자리</small></span>`;
}

/** The host's game is selected only after approval. */
export function openJoin(games: ReadonlySet<string>, go: (target: OnlineJoin) => void) {
  const d = document.createElement("dialog");
  d.className = "setup-dialog net-lobby net-join";
  d.innerHTML = `<div class="eyebrow">WORLD TABLE GAMES · 온라인 멀티</div>
    <h2>참가하기</h2><p class="setup-note">${onlineNotice}</p>
    <div class="dialog-body net-body">${nameField}${pinForm}</div>
    <div class="dialog-actions"><button id="net-cancel">← 뒤로</button></div>`;
  const body = d.querySelector<HTMLElement>(".net-body")!;
  const name = body.querySelector<HTMLInputElement>("#net-name")!;
  name.value = typedName();
  keepName(body);
  document.body.append(d);
  const stop = bindOnline(body, () => name.value, (target) => {
    if (!games.has(target.game)) return "이 버전에서 참가할 수 없는 게임입니다.";
    finish();
    go(target);
  });
  function finish() {
    stop?.();
    if (d.open) d.close();
    d.remove();
  }
  d.querySelector<HTMLButtonElement>("#net-cancel")!.onclick = finish;
  d.addEventListener("close", finish, { once: true });
  openQuietly(d);
}
