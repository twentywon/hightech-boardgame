import type { AnyRoom } from "./net-lobby";
import { reactions } from "../net/social";
import "./net-social.css";

/** One compact control travels from the waiting room to the board and back. */
export function attachSocial<S>(room: AnyRoom<S>, lobby: HTMLDialogElement | null) {
  room.onsocialclose?.();
  const lifetime = new AbortController();
  const box = document.createElement("div");
  box.className = "net-social";
  box.innerHTML = `<button type="button" class="net-chat" aria-label="빠른 대화" aria-expanded="false">
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
      <path d="M4 16Q2 14 2 10.5 2 3 12 3t10 7.5Q22 19 12 19q-1.8 0-3.3-.4L3.5 21Z"/>
      <path stroke-linecap="round" stroke-width="2.8" d="M7.6 11h0M12 11h0M16.4 11h0"/>
    </svg></button>
    <span class="net-signal" role="img"><svg viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
      <path d="M3 13v-2m5 2V7m5 6V3"/></svg></span>
    <div class="net-reactions" role="group" aria-label="보낼 말 고르기" hidden>
      ${reactions.map((item, i) => `<button data-reaction="${i}" ${"label" in item ? `class="emoji" aria-label="${item.label}"` : ""}>${item.text}</button>`).join("")}
    </div>
    <div class="net-bubble" role="status" aria-live="polite"></div>
    <div class="net-reconnect" role="status"></div>`;
  const toggle = box.querySelector<HTMLButtonElement>(".net-chat")!;
  const panel = box.querySelector<HTMLElement>(".net-reactions")!;
  const signal = box.querySelector<HTMLElement>(".net-signal")!;
  const bubble = box.querySelector<HTMLElement>(".net-bubble")!;
  const retry = box.querySelector<HTMLElement>(".net-reconnect")!;
  let bubbleTimer = 0, countdown = 0;
  function show(text: string, name = "") {
    window.clearTimeout(bubbleTimer);
    bubble.replaceChildren();
    if (name) {
      const author = document.createElement("b");
      author.textContent = name;
      bubble.append(author);
    }
    bubble.append(text);
    bubbleTimer = window.setTimeout(() => bubble.replaceChildren(), 2350);
  }
  function open(value: boolean) {
    panel.hidden = !value;
    toggle.setAttribute("aria-expanded", String(value));
  }
  const restoreFocus = () => (box.closest(".game-layout")?.querySelector<HTMLCanvasElement>("canvas[tabindex]") ?? toggle).focus({ preventScroll: true });
  toggle.onclick = () => open(!!panel.hidden);
  panel.querySelectorAll<HTMLButtonElement>("[data-reaction]").forEach(button => {
    button.onclick = () => {
      open(false);
      if (!room.react(Number(button.dataset.reaction))) show("잠시 후 다시 보내세요.");
      restoreFocus();
    };
  });
  const capture = { signal: lifetime.signal, capture: true };
  document.addEventListener("pointerdown", e => {
    if (!panel.hidden && !box.contains(e.target as Node)) open(false);
  }, capture);
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || panel.hidden) return;
    e.preventDefault();
    e.stopPropagation();
    open(false);
    restoreFocus();
  }, capture);
  function refresh() {
    if (!lobby?.open) lobby = null;
    const target = lobby ?? (room.match && document.querySelector("#app .board-pause"));
    if (target && box.parentElement !== target) {
      open(false);
      target.append(box);
    }
    const serviceIssue = lobby?.querySelector<HTMLElement>("[data-retry-at]");
    const retryAt = Number(serviceIssue?.dataset.retryAt);
    const waiting = room.host ? !room.match && (!room.invitePin || !!serviceIssue) : !room.online;
    const away = room.host ? room.people.some(p => !p.connected) : !room.online && !room.connecting && !room.redialing && !!room.reason;
    const state = away || (serviceIssue && !retryAt) ? "offline" : waiting ? "pending" : "online";
    const label = serviceIssue ? "초대 서비스 연결 끊김" : away ? (room.host ? "연결이 끊긴 참가자가 있습니다" : "연결 끊김") : waiting ? "연결 중" : "연결됨";
    signal.dataset.state = state;
    signal.setAttribute("aria-label", label);
    signal.title = label;
    toggle.title = `빠른 대화 · ${label}`;
    toggle.disabled = waiting && !(room.host && room.guests);
    if (toggle.disabled) open(false);
    window.clearTimeout(countdown);
    if (!room.host && room.redialing) {
      const sec = room.retrySeconds;
      const text = sec ? `${sec}초 후 다시 연결` : "다시 연결 중…";
      if (retry.textContent !== text) retry.textContent = text;
      countdown = window.setTimeout(refresh, 250);
    } else retry.textContent = "";
    if (serviceIssue && retryAt) {
      const sec = Math.ceil((retryAt - Date.now()) / 1000);
      const text = sec > 0 ? `${sec}초 후 초대 서비스에 다시 연결합니다.` : "초대 서비스에 다시 연결하는 중…";
      if (serviceIssue.textContent !== text) serviceIssue.textContent = text;
      if (sec > 0) countdown = window.setTimeout(refresh, 250);
    }
  }
  room.onchat = (who, i) => show(reactions[i].text, who.id === room.me ? "나" : who.name);
  room.onsocial = refresh;
  room.onsocialclose = () => {
    lifetime.abort();
    window.clearTimeout(bubbleTimer);
    window.clearTimeout(countdown);
    box.remove();
    room.onchat = room.onsocial = room.onsocialclose = undefined;
  };
  refresh();
  return show;
}
