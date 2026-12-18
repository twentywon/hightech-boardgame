import type { Lan, RoomAd } from "../net/lan";
import { joinOnline, onlineAvailable, type OnlineJoin } from "../net/online";

/** Both entry points default to the existing Wi-Fi method. Switching alone makes no external request. */
export function transportTabs(d: HTMLDialogElement, change: (online: boolean) => void) {
  const tabs = document.createElement("div");
  tabs.className = "net-transport";
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "연결 방식");
  tabs.innerHTML = `<button type="button" data-net="wifi" aria-pressed="true">와이파이</button>
    <button type="button" data-net="online" aria-pressed="false">온라인 멀티</button>`;
  d.querySelector("h2")!.after(tabs);
  const buttons = tabs.querySelectorAll("button");
  buttons.forEach((b) => b.onclick = () => {
    if (b.getAttribute("aria-pressed") === "true") return;
    buttons.forEach((button) => button.setAttribute("aria-pressed", String(b === button)));
    change(b.dataset.net === "online");
  });
  return (online: boolean, locked = false) => {
    tabs.hidden = locked;
    d.querySelector(".eyebrow")!.textContent = `WORLD TABLE GAMES · ${locked ? online ? "온라인 멀티" : "와이파이" : "멀티플레이"}`;
  };
}
export const onlineNotice = "다른 네트워크에서도 연결됩니다. 상대와 무료 연결 서비스에 IP 주소가 보일 수 있습니다.";
export const unavailable = "이 기기는 온라인 연결을 지원하지 않습니다. Chrome 또는 Android 시스템 WebView를 업데이트해 주세요.";

/** A single numeric field accepts typing, paste, the return key and leading zeroes. */
export const pinForm = `<form class="net-pin-form" novalidate>
  <label for="net-pin">초대 코드 4자리</label>
  <div class="net-pin-entry">
    <input id="net-pin" inputmode="numeric" enterkeyhint="go" autocomplete="off" pattern="[0-9]{4}" maxlength="4" placeholder="····" aria-describedby="net-pin-note" required>
    <button id="net-pin-join" class="primary" type="submit">참가하기</button>
  </div>
  <p id="net-pin-note" class="net-pair-note" role="status"></p>
</form>`;

export function bindPin(body: HTMLElement, lan: Lan, join: (ad: RoomAd, pin: string) => string | void) {
  return bindCode(body, "같은 와이파이에서 방을 찾는 중…", async (pin, signal) => {
    if (lan.findProblem) lan.refind();
    const ad = await lan.resolvePin(pin, signal);
    if (!signal.aborted) return join(ad, pin);
  });
}

export function bindOnline(body: HTMLElement, name: () => string, join: (target: OnlineJoin) => string | void, game?: string, id?: string) {
  return bindCode(body, "온라인 방에 연결하는 중…", async (pin, signal, note) => {
    if (!onlineAvailable()) return unavailable;
    const target = await joinOnline(pin, name(), signal, () => {
      note.textContent = "방장에게 참가를 요청했습니다. 수락을 기다리는 중…";
    }, game, id);
    if (signal.aborted) return target.link.close();
    const error = join(target);
    if (error) target.link.close();
    return error;
  });
}

function bindCode(body: HTMLElement, searching: string, submit: (pin: string, signal: AbortSignal, note: HTMLElement) => Promise<string | void>) {
  const form = body.querySelector<HTMLFormElement>(".net-pin-form");
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>("#net-pin")!;
  const button = form.querySelector<HTMLButtonElement>("#net-pin-join")!;
  const note = form.querySelector<HTMLElement>("#net-pin-note")!;
  let pending: AbortController | null = null;
  const problem = (text: string) => {
    input.setAttribute("aria-invalid", "true");
    button.disabled = false;
    note.textContent = text;
  };
  input.oninput = () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 4);
    input.removeAttribute("aria-invalid");
    pending?.abort();
    pending = null;
    button.disabled = false;
    note.textContent = "";
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const pin = input.value;
    if (pin.length !== 4) return problem("숫자 4자리를 입력해 주세요.");
    input.blur();
    input.removeAttribute("aria-invalid");
    button.disabled = true;
    note.textContent = searching;
    const request = (pending = new AbortController());
    try {
      const error = await submit(pin, request.signal, note);
      if (error && !request.signal.aborted && form.isConnected) problem(error);
    } catch (e) {
      if (!request.signal.aborted && form.isConnected) problem(e instanceof Error ? e.message : "방을 찾지 못했습니다.");
    }
  };
  return () => pending?.abort();
}
