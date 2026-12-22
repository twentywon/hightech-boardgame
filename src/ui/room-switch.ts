import type { OnlineHost } from "../net/online";
import type { AnyRoom, LobbyOptions } from "./net-lobby";
import { games } from "../core/catalog";
import { idOf } from "../net/route";
import { thumb } from "./thumbs";
import { escapeHtml } from "./text";
import "./room-switch.css";

type Router = {
  /** The number of seats with this table's remembered settings, or zero for offline games. */
  capacity(id: string): number;
  open(id: string, guest: boolean): void;
};
type Active = { room: AnyRoom<unknown>; service?: OnlineHost<unknown> };
let router: Router;
let active: Active | undefined;
let moving: (Active & { game: string }) | undefined;

export function installRoomRouter(r: Router) {
  router = r;
}

/** Only the room belonging to this table can drive its end-of-game controls. */
export function bindRoom<S>(room: AnyRoom<S>, service?: OnlineHost<S>) {
  active = { room, service };
  room.onrelease = () => {
    if (active?.room === room) active = undefined;
  };
  if (!room.host) room.onchangegame = id => switchTo(id);
}

/** The new controller always supplies its own rules, seat definitions and hooks.
 * No names, PINs or links are recreated by either side. */
export function takeRoom<S>(o: LobbyOptions<S>, render: () => void) {
  if (!moving || moving.game !== o.game) return;
  const { room, service } = moving;
  const next = room.host ? room.changeGame({ ...o, requireSeat: !!o.camps }, o.rules)
    : room.changeGame(o.game, o.title, o.rules);
  if (!next) throw new Error("이 방에서 게임을 바꿀 수 없습니다.");
  moving = undefined;
  service?.watch(render);
  return { room: next, service: service as OnlineHost<S> | undefined };
}

function switchTo(id: string) {
  if (moving || !active) return;
  const { room } = active;
  const capacity = router.capacity(id);
  if (!capacity || room.game === id || (room.host && !room.canChange(capacity))) return;
  moving = { ...active, game: id };
  try {
    room.handoff(() => router.open(id, !room.host));
  } finally {
    // Failure to acquire the room must not orphan the invitation or its channels.
    if (moving) room.leave();
    moving = undefined;
  }
}

export function roomActions(): { rematch?: () => void; changeGame?: () => void } | null {
  const room = active?.room;
  if (!room?.match) return null;
  if (!room.host) return {};
  return {
    rematch: () => { room.rematch(); },
    changeGame: () => chooseGame(room),
  };
}

function chooseGame(room: AnyRoom<unknown>) {
  if (!room.host || !room.canChange(8)) return;
  const dialog = document.createElement("dialog");
  dialog.className = "room-picker";
  dialog.setAttribute("aria-labelledby", "room-picker-title");
  const choices = games.flatMap(g => {
    const id = idOf(g.en);
    if (id === room.game || !room.canChange(router.capacity(id))) return [];
    return [`<button data-next="${escapeHtml(id)}"><img alt="" src="${thumb(id) ?? ""}"><span>${escapeHtml(g.name)}</span></button>`];
  });
  const count = room.people.filter(p => p.connected).length;
  dialog.innerHTML = `<div class="room-picker-heading"><div><h2 id="room-picker-title">다른 게임 선택</h2><p>현재 방의 ${count}명이 함께 대기실로 이동합니다.</p></div>
    <button class="room-picker-close" aria-label="닫기">×</button></div>
    <div class="room-titles">${choices.join("") || "<p>현재 인원으로 함께 할 수 있는 다른 게임이 없습니다.</p>"}</div>`;
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.querySelector<HTMLButtonElement>(".room-picker-close")!.onclick = () => dialog.close();
  dialog.querySelectorAll<HTMLButtonElement>("[data-next]").forEach(button => {
    button.onclick = () => {
      dialog.close();
      if (room === active?.room) switchTo(button.dataset.next!);
    };
  });
  document.body.append(dialog);
  dialog.showModal();
}
