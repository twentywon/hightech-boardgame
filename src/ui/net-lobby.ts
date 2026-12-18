import { GuestRoom, HostRoom, cleanName, type Link } from "../net/room";
import { answerInvite, invite, webrtcAvailable, type PeerLink } from "../net/peer";
import { qrSvg } from "../net/qr";
import { codeProblem, gameTag, readInvite, PREFIX } from "../net/sdp";
import { cameraProblem, scan } from "../net/scan";
import type { NetRules } from "../net/match";
import type { Camps } from "../net/points";
import type { SeatInfo, SeatKind } from "../net/protocol";
import { LOCAL_APP, appLan, joinProblem } from "../net/lan";
import { OnlineHost, onlineAvailable, type OnlineJoin } from "../net/online";
import { bindPin, bindOnline, pinForm, onlineNotice, unavailable, transportTabs } from "./net-pin";
import { games } from "../core/catalog";
import { idOf } from "../net/route";
import type { GameOptions } from "../games/points/types";
import { getPlayerName, setPlayerName } from "../core/storage";
import { modal } from "./dialog";

/** Android LAN and online play use separate PIN namespaces. Offline browser pairing uses QR offers. */
export type AnyRoom<S> = HostRoom<S> | GuestRoom<S>;
export interface LobbyOptions<S> {
  game: string;
  title: string;
  variant: string;
  options: GameOptions;
  seats: SeatInfo[];
  /** The fewest people seated before the host may start. */
  least: number;
  rules: NetRules<S>;
  /** The seats are two teams, shown as two camps with the watchers between them (축구). */
  camps?: Camps;
  /** A room already made (the 방 button during a game). */
  room?: AnyRoom<S>;
  /** A room was made: the screen listens to it from now on. */
  opened(room: AnyRoom<S>): void;
  /** The window was closed while no game of its room had begun. */
  cancelled(room: AnyRoom<S> | null): void;
}
export interface Lobby {
  readonly dialog: HTMLDialogElement;
  refresh(): void;
  close(): void;
}
/** The name typed last; it is kept on the device (`getPlayerName`), so every game's room and the collection's
 * 참가하기 window start with it (the user asked). */
let lastName = getPlayerName();
export const typedName = () => getPlayerName() || lastName;
/** Keeps what is typed in the name field (#net-name) as it is typed, so a name set once comes back in every room. */
export function keepName(body: HTMLElement) {
  body.addEventListener("input", (e) => {
    const field = e.target as HTMLInputElement;
    if (field.id === "net-name") setPlayerName(cleanName(field.value, "").trim());
  });
}
/**
 * The host left, and the room with it (the user asked: "방장이 방을 나가면 방이 폭파"): the guest's room has been left
 * by the caller; the guest is told, and 확인 takes it back to the collection.
 */
export function roomGone() {
  document.querySelectorAll<HTMLDialogElement>("dialog.net-lobby").forEach((d) => {
    d.close();
    d.remove();
  });
  modal("방이 없어졌습니다", "<p>방장이 방을 나가서 이 방은 끝났습니다. 컬렉션으로 돌아갑니다.</p>", [
    { text: "확인", action: () => document.querySelector<HTMLButtonElement>("#back")?.click() },
  ]);
}
/**
 * The window opens with nothing focused: a name field focused at once would bring the phone's keyboard up over the
 * window (the user asked). The dialog itself takes the focus, so the keyboard keys still work from there.
 */
export function openQuietly(d: HTMLDialogElement) {
  d.tabIndex = -1;
  d.showModal();
  if (document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
  d.focus({ preventScroll: true });
}
/**
 * A room the collection's 참가하기 chose (`src/ui/net-join.ts`): the next room window of that game opens as a guest
 * with this name and joins at once, at the app's `address` or by the host's two-way `offer`, with no 참가하기 to press.
 */
export interface JoinPlan {
  game: string;
  name: string;
  address?: string;
  roomId?: string;
  pin?: string;
  offer?: string;
  online?: OnlineJoin;
}
const onlineRooms = new WeakSet<object>();
let planned: JoinPlan | null = null;
export function planJoin(plan: JoinPlan | null) {
  planned = plan;
}
/** Whether a plan is still waiting for its room window (none opened: the game has no Wi-Fi play after all). */
export const joinPending = () => !!planned;
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KIND_WORD: Partial<Record<SeatKind, string>> = { open: "비어 있음", computer: "컴퓨터", closed: "닫힘" };

async function copy(text: string, field: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Without the clipboard (a page opened from a file): the text is selected for the person's own copy.
    field?.focus();
    field?.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    }
  }
}

export function openLobby<S>(o: LobbyOptions<S>): Lobby {
  let room: AnyRoom<S> | null = o.room ?? null,
    stopScan: (() => void) | null = null,
    closed = false,
    // The pairing in hand: the host's invite for the next guest, or a guest's answer.
    pairing: { link: PeerLink; accept?: (answer: string) => Promise<string | null>; code: string } | null = null,
    pairNote = "",
    busy = false;
  const lan = appLan(LOCAL_APP);
  let online = room ? onlineRooms.has(room) : !!planned?.online;
  let service: OnlineHost<S> | undefined;
  let stopFind: (() => void) | null = null;
  let stopPin: (() => void) | undefined;
  const unwatch = lan?.watch(() => lanChanged()) ?? null;
  const d = document.createElement("dialog");
  d.className = "setup-dialog net-lobby";
  d.innerHTML = `<div class="eyebrow">WORLD TABLE GAMES · 멀티플레이</div><h2></h2><p class="setup-note">${lan ? "같은 와이파이에 연결된 앱끼리 함께 플레이합니다." : "같은 와이파이에 있는 기기끼리 QR 코드로 바로 연결합니다."}</p><div class="dialog-body net-body"></div><div class="dialog-actions"><button id="net-cancel">← 뒤로</button></div>`;
  d.querySelector("h2")!.textContent = o.title;
  const body = d.querySelector<HTMLElement>(".net-body")!,
    cancel = d.querySelector<HTMLButtonElement>("#net-cancel")!;
  const hint = d.querySelector<HTMLElement>(".setup-note")!;
  const wifiNotice = hint.textContent;
  const updateTabs = transportTabs(d, (next) => {
    if (room) return;
    online = next;
    render();
  });
  keepName(body);
  document.body.append(d);
  const started = () => !!room?.match;
  const host = () => (room?.host ? (room as HostRoom<S>) : null);
  const guest = () => (room && !room.host ? (room as GuestRoom<S>) : null);
  const finish = () => {
    if (closed) return;
    closed = true;
    stopScan?.();
    stopPin?.();
    stopFind?.();
    unwatch?.();
    // A pairing never finished is let go (a link that opened belongs to the room by now).
    if (pairing && !(pairing.link as PeerLink).open) pairing.link.close();
    pairing = null;
    if (d.open) d.close();
    d.remove();
    if (!started()) o.cancelled(room);
  };
  cancel.onclick = finish;
  d.addEventListener("close", finish);
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    finish();
  });

  /** Who is in the room. */
  const peopleList = () =>
    room
      ? `<ul class="net-people" aria-label="방에 있는 사람">${room.people
          .map((p) => `<li class="${p.connected ? "" : "away"}"><b>${escape(p.name)}</b>${p.id === room!.me ? " <small>(나)</small>" : ""}${p.host ? " <small>방장</small>" : ""}${p.connected ? "" : " <small>연결 끊김</small>"}</li>`)
          .join("")}</ul>`
      : "";
  /** Who sits where; the host may make a seat a computer's or closed, anyone may take an open one. */
  const seatList = () => {
    if (!room) return "";
    const fixed = started();
    return `<ul class="net-seats" aria-label="자리">${room.seats
      .map((s, i) => {
        const who = s.kind === "person" ? (s.person === room!.me ? "나" : escape(room!.person(s.person)?.name ?? "")) : KIND_WORD[s.kind];
        const sit = !fixed && (s.kind === "open" || (room!.host && s.kind !== "person")) && room!.mySeat !== i ? `<button class="net-sit" data-seat="${i}">앉기</button>` : "";
        const stand = !fixed && room!.mySeat === i ? `<button class="net-stand" data-seat="${i}">일어나기</button>` : "";
        const kinds =
          !fixed && room!.host && s.kind !== "person"
            ? [...s.kinds, "open" as SeatKind]
                .filter((k) => k !== s.kind)
                .map((k) => `<button class="net-kind" data-seat="${i}" data-kind="${k}">${k === "open" ? "비우기" : KIND_WORD[k]}</button>`)
                .join("")
            : "";
        return `<li class="net-seat ${s.kind}" data-seat="${i}"><i class="net-dot" style="background:${escape(s.color)}"></i><b>${escape(s.label)}</b><span class="net-who">${who}${room!.away(i) ? " (연결 끊김)" : ""}</span><span class="net-seat-actions">${sit}${stand}${kinds}</span></li>`;
      })
      .join("")}</ul>`;
  };
  /**
   * The seats as two camps (축구, the user asked for a two-camp waiting room): a column for each team and one between
   * them for who only watches, each person a row (mine in gold), each computer a row. A column's head moves me (or,
   * for the host, the row picked) into it; the host adds a computer to a team's empty place and takes one away.
   */
  let picked: string | null = null;
  const campsBlock = () => {
    const c = o.camps!,
      r = room!,
      seats = r.seats,
      fixed = started(),
      isHost = r.host,
      chosen = isHost ? (picked && (picked.startsWith("cpu:") ? seats[Number(picked.slice(4))]?.kind === "computer" : r.person(picked)) ? picked : r.me) : r.me,
      seated = new Set(seats.filter((x) => x.kind === "person").map((x) => x.person));
    const personRow = (id: string, away: boolean) => {
      const p = r.person(id),
        mine = id === r.me;
      return `<li><button type="button" class="so-row person${mine ? " me" : ""}${chosen === id ? " picked" : ""}" data-pick="${escape(id)}" ${!isHost || fixed ? "disabled" : ""} aria-pressed="${chosen === id}"><i class="so-mark" aria-hidden="true"></i><span>${mine ? "나" : escape(p?.name ?? "")}${p?.host ? " <small>방장</small>" : ""}${away ? " <small>연결 끊김</small>" : ""}</span></button></li>`;
    };
    const column = (team: 0 | 1 | null) => {
      const rows: string[] = [];
      let count = 0,
        cap = 0;
      if (team === null) for (const p of r.people) {
        if (!seated.has(p.id)) rows.push(personRow(p.id, !p.connected));
      }
      else
        seats.forEach((seat, i) => {
          if (c.teamOf(i) !== team) return;
          cap++;
          if (seat.kind === "person" && seat.person) {
            count++;
            rows.push(personRow(seat.person, r.away(i)));
          } else if (seat.kind === "computer") {
            count++;
            const id = `cpu:${i}`;
            rows.push(`<li><button type="button" class="so-row cpu${chosen === id ? " picked" : ""}" data-pick="${id}" ${!isHost || fixed ? "disabled" : ""} aria-pressed="${chosen === id}"><i class="so-mark" aria-hidden="true"></i><span>컴퓨터</span></button>${isHost && !fixed ? `<button type="button" class="so-x net-kind" data-seat="${i}" data-kind="open" aria-label="컴퓨터 빼기">×</button>` : ""}</li>`);
          } else rows.push(`<li class="so-empty">${isHost && !fixed && seat.kinds.includes("computer") ? `<button type="button" class="so-add net-kind" data-seat="${i}" data-kind="computer" aria-label="빈자리에 컴퓨터 넣기">+ 컴퓨터</button>` : "<span>빈자리</span>"}</li>`);
        });
      const name = team === null ? "관전 · 대기" : c.names[team],
        cls = team === null ? "wait" : `t${team}`;
      return `<section class="so-camp ${cls}"><button type="button" class="so-camp-head" data-camp="${team === null ? "wait" : team}" ${fixed ? "disabled" : ""}>${name}${team === null ? "" : ` <small>${count}/${cap}</small>`}</button><ul class="so-list" aria-label="${name}">${rows.join("") || (team === null ? `<li class="so-none">없음</li>` : "")}</ul></section>`;
    };
    const why = !fixed && isHost ? (c.problem?.(seats) ?? null) : null;
    return `<div class="so-room net-camps"><div class="so-room-top"><div class="so-room-title"><b>${escape(o.title)} 대기실</b><small>${escape(c.label?.(seats) ?? "")}</small></div></div><div class="so-camps">${column(0)}${column(null)}${column(1)}</div><p class="so-room-note">${fixed ? "경기 중입니다." : escape(why ?? (isHost ? "이름을 누른 뒤 레드·관전·블루 머리를 누르면 그쪽으로 옮깁니다. 빈자리에는 컴퓨터를 넣을 수 있습니다." : "레드나 블루 머리를 누르면 그 팀에 들어갑니다. 관전을 누르면 구경만 합니다."))}</p></div>`;
  };
  /** A camp's head pressed: me (or the host's picked row) into that team, or to the watchers. */
  function toCamp(to: 0 | 1 | null) {
    const c = o.camps!,
      r = room!,
      h = host(),
      id = h ? (picked ?? r.me) : r.me;
    if (started()) return;
    const free = (team: 0 | 1) => r.seats.findIndex((seat, i) => c.teamOf(i) === team && seat.kind === "open");
    if (id.startsWith("cpu:")) {
      const from = Number(id.slice(4));
      if (!h || r.seats[from]?.kind !== "computer") return;
      if (to === null) {
        h.setKind(from, "open");
        picked = null;
        return;
      }
      if (c.teamOf(from) === to) return;
      const target = free(to);
      if (target < 0) return;
      h.setKind(from, "open");
      h.setKind(target, "computer");
      picked = `cpu:${target}`;
      return;
    }
    const at = r.seatOf(id);
    if (to === null) {
      if (at === null) return;
      if (h) h.sit(null, id);
      else (r as GuestRoom<S>).sit(null);
      return;
    }
    if (at !== null && c.teamOf(at) === to) return;
    const target = free(to);
    if (target < 0) return note(`${c.names[to]} 팀에 빈자리가 없습니다.`);
    if (h) h.sit(target, id);
    else (r as GuestRoom<S>).sit(target);
  }
  /** A code shown as a QR picture, as text and with a copy button. */
  const codeBlock = (code: string, id: string, what: string) =>
    `<div class="net-code"><div class="net-qr-box">${qrSvg(code, `${what} QR 코드`)}</div><label class="net-text">${what} (글자로)<textarea id="${id}" readonly rows="3" spellcheck="false">${escape(code)}</textarea></label><button class="net-copy" data-copy="${id}">코드 복사</button></div>`;
  /** A field to paste a code into, with the camera beside it; the camera button names whose QR it reads (the user asked). */
  const pasteBlock = (id: string, what: string, go: string, goId: string, scan: string) =>
    `<div class="net-paste"><label>${what}<textarea id="${id}" rows="2" spellcheck="false" autocapitalize="characters" placeholder="${PREFIX}…"></textarea></label><div class="net-paste-actions"><button class="net-scan-start" data-for="${id}">${scan}</button><button id="${goId}" class="net-go">${go}</button></div><div class="net-scan" hidden><video playsinline muted></video><button class="net-scan-stop">그만 찍기</button></div></div>`;

  const members = () => {
    if (o.camps) return campsBlock();
    const count = room?.host ? ` <small>${room.people.length}/8</small>` : "";
    return `<div class="net-members"><section><h3>자리</h3>${seatList()}</section><section><h3>사람${count}</h3>${peopleList()}</section></div>`;
  };
  const pinCard = () => {
    if (started()) return "";
    if (service) {
      const code = service.code;
      const approval = Array.from(service.waiting.values(), ({ id, name }) => `
        <div class="net-request" role="status">
          <span><b>${escape(name)}</b> 님의 참가 요청</span>
          <button data-refuse="${id}">거절</button><button class="primary" data-accept="${id}">수락</button>
        </div>`).join("");
      const card = code ? `<span>온라인 코드</span><strong id="net-room-code" data-code="${code}">${code}</strong>
        <small>첫 화면의 <b>참가하기 → 온라인 멀티</b>에서 입력하세요.</small>`
        : service.issue ? `<p class="net-problem">${escape(service.issue)}</p><button id="net-reopen">다시 연결</button>`
        : "온라인 코드를 만드는 중…";
      return `<section class="net-pin-card" aria-live="polite">${card}</section>${approval}`;
    }
    if (!lan) return "";
    const code = lan.address && !lan.problem ? host()?.lanPin : "";
    const issue = lan.problem || lan.findProblem;
    return `<section class="net-pin-card" aria-live="polite">
      ${code ? `<span>초대 코드</span><strong id="net-room-code" data-code="${code}">${code}</strong>
        <small>첫 화면의 <b>참가하기</b>에서 입력하세요.</small>` : !issue ? "초대 코드를 만드는 중…" : ""}
      ${issue ? `<p class="net-problem">${escape(issue)}</p>` : ""}
    </section>`;
  };

  function render() {
    if (closed) return;
    stopScan?.();
    stopScan = null;
    updateTabs(online, !!room);
    hint.textContent = online ? (room ? "아는 사람의 참가 요청만 수락하세요. 게임이 시작되면 초대가 끝납니다." : onlineNotice) : wifiNotice;
    hint.hidden = online && !!room && (!room.host || started());
    const net = online ? onlineAvailable() : webrtcAvailable() || !!lan;
    const byCode = online || !!lan;
    let html = "",
      finding = false;
    if (!room) {
      html = net
        ? `<label class="net-name-field">내 이름<input id="net-name" maxlength="12" value="${escape(typedName())}" placeholder="플레이어" autocomplete="nickname"></label><div class="net-roles"><button id="net-host" class="net-role"><b>방 만들기</b><small>${online ? "4자리 코드를 공유하고 참가 요청을 수락하세요." : lan ? "함께할 사람에게 초대 코드 4자리를 알려 주세요." : "이 기기가 방장이 됩니다. 다른 기기를 한 대씩 연결하고 시작합니다."}</small></button><button id="net-join" class="net-role"><b>참가하기</b><small>${online ? "방장의 온라인 코드 4자리를 입력하세요." : lan ? "방장이 알려 준 숫자 4자리를 입력하세요." : "방장의 기기에 나온 QR 코드를 읽어 들어갑니다. 같은 게임을 고른 뒤 누르세요."}</small></button></div>`
        : online ? `<p class="net-problem">${unavailable}</p>` : `<p class="net-problem">이 브라우저에서는 기기끼리 바로 연결(WebRTC)을 쓸 수 없습니다. 최신 Chrome에서 열어 주세요.</p>`;
    } else if (room.host) {
      const h = room as HostRoom<S>,
        problem = h.startProblem(o.least) ?? o.camps?.problem?.(h.seats) ?? null;
      // While a device is being paired its codes come first (the QR code must be in view to be read).
      const status = started()
          ? `<p class="net-status">${byCode ? "게임이 시작되어 초대가 끝났습니다. 연결이 끊기면 자동으로 다시 연결합니다." : "게임 중입니다. 연결이 끊긴 사람은 다음 사람 연결로 다시 들어올 수 있습니다."}</p>`
          : byCode ? "" : `<p class="net-status">방을 열었습니다. 다음 사람 연결을 눌러 기기를 한 대씩 연결하세요.</p>`,
        room_ = members(),
        pair = pairing
          ? `<section class="net-pair"><h3>다음 사람 연결</h3><ol class="net-steps"><li>참가할 기기에서 같은 게임 → 와이파이 · 온라인 → 와이파이 → 참가하기를 누르고 '방장 QR 찍기'로 이 QR 코드를 찍습니다.</li><li>그 기기에 나온 답 QR 코드를 '참가자 QR 찍기'로 찍거나, 답 코드를 붙여 넣고 연결을 누릅니다.</li></ol>${codeBlock(pairing.code, "net-offer", "초대 코드")}${pasteBlock("net-answer-in", "참가하는 기기의 답 코드", "연결", "net-connect", "참가자 QR 찍기")}<p class="net-pair-note" role="status">${escape(pairNote)}</p></section>`
          : !byCode
            ? `<button id="net-invite" class="net-invite" ${busy || room.people.length >= 8 ? "disabled" : ""}>${busy ? "초대 코드를 만드는 중…" : "다음 사람 연결"}</button>${pairNote ? `<p class="net-pair-note" role="status">${escape(pairNote)}</p>` : ""}`
            : pairNote
              ? `<p class="net-pair-note" role="status">${escape(pairNote)}</p>`
              : "",
        begin = started() ? "" : `<p class="net-problem" ${problem ? "" : "hidden"}>${escape(problem ?? "")}</p><button id="net-start" class="primary" ${problem ? "disabled" : ""}>시작</button>`;
      html = pairing ? pair + room_ + begin : status + pinCard() + room_ + pair + begin;
    } else {
      const g = room as GuestRoom<S>;
      finding = byCode && !g.online && !g.match && !g.redialing && !g.connecting && !busy;
      const status = g.online
        ? started()
          ? "게임 중입니다."
          : `${escape(g.hostName)} 님의 방입니다. 자리를 확인하고 시작을 기다리세요.`
        : pairing
          ? "방장이 '참가자 QR 찍기'로 아래 답 QR 코드를 찍게 하거나, 답 코드를 복사해 방장에게 보내세요. 연결되면 자리가 나옵니다."
          : byCode
            ? escape(g.connecting ? "연결하는 중…" : pairNote || g.reason || "방장이 알려 준 숫자 4자리를 입력하세요.")
            : g.match
              ? `${escape(g.reason || "방장과의 연결이 끊겼습니다.")} 방장이 다음 사람 연결을 누르면 새 초대 코드로 다시 참가하세요.`
              : g.reason
                ? `${escape(g.reason)} 다시 하려면 새 초대 코드를 넣으세요.`
                : "'방장 QR 찍기'로 방장의 기기에 나온 초대 QR 코드를 찍거나, 초대 코드를 붙여 넣으세요.";
      html =
        `<p class="net-status" role="status">${status}</p>` +
        (g.online
          ? members()
          : pairing
            ? `<section class="net-pair">${codeBlock(pairing.code, "net-answer", "답 코드")}<p class="net-pair-note" role="status">${escape(pairNote)}</p></section>`
            : byCode
              ? finding ? pinForm : g.match && !g.redialing && !g.connecting && !busy ? `<button id="net-retry" class="primary">다시 연결</button>` : ""
              : `<section class="net-pair">${pasteBlock("net-offer-in", "방장의 초대 코드", "다음", "net-accept", "방장 QR 찍기")}<p class="net-pair-note" role="status">${escape(pairNote)}</p></section>`);
    }
    stopPin?.();
    if (finding && !online && !stopFind) stopFind = lan!.find();
    else if (!finding && stopFind) {
      stopFind();
      stopFind = null;
    }
    body.innerHTML = html;
    cancel.textContent = started() ? "닫기" : "← 뒤로";
    // Keep Start within reach even when the seats scroll on a landscape phone.
    if (byCode) {
      const actions = cancel.parentElement!;
      actions.querySelector("#net-start")?.remove();
      const start = body.querySelector("#net-start");
      if (start) actions.append(start);
    }
    bind();
  }
  function lanChanged() {
    if (closed || online) return;
    const card = body.querySelector(".net-pin-card");
    if (card) card.outerHTML = pinCard();
  }
  /** Keep the original device's ticket on a retry, even after invitations close. */
  function join(address: string, roomId: string, pin: string) {
    const g = guest();
    if (!g || !lan || busy) return;
    g.usePin(roomId, pin);
    const app = lan;
    g.redial = () => app.dial(address);
    connectGuest();
  }
  function enterOnline(target: OnlineJoin) {
    const g = guest();
    if (!g || closed) return target.link.close();
    onlineRooms.add(g);
    g.usePin(target.room, target.pin);
    g.redialDuringLobby = false;
    g.redial = target.redial;
    g.connect(target.link);
    render();
  }
  function connectGuest() {
    const g = guest();
    if (!g?.redial || busy || g.online) return;
    busy = true;
    pairNote = "연결하는 중…";
    render();
    g.redial().then(
      (link) => {
        busy = false;
        if (closed || g.online) return link.close();
        pairNote = "";
        g.connect(link);
        render();
      },
      () => {
        busy = false;
        pairNote = online ? "다시 연결하지 못했습니다. 방장의 인터넷 연결을 확인해 주세요." : "연결하지 못했습니다. 같은 와이파이에서 기기 간 연결이 허용되는지 확인해 주세요.";
        render();
      },
    );
  }

  const onPress = (selector: string, fn: () => void) => {
    const button = d.querySelector<HTMLButtonElement>(selector);
    if (button) button.onclick = fn;
  };
  function bind() {
    onPress("#net-host", () => {
      lastName = cleanName(body.querySelector<HTMLInputElement>("#net-name")!.value);
      room = new HostRoom({ game: o.game, title: o.title, name: lastName, variant: o.variant, options: o.options, seats: o.seats }, o.rules);
      o.opened(room);
      if (online) {
        onlineRooms.add(room);
        service = new OnlineHost(room, render);
        service.start();
      } else void lan?.host(room as HostRoom<unknown>);
      render();
    });
    onPress("#net-join", () => {
      lastName = cleanName(body.querySelector<HTMLInputElement>("#net-name")!.value);
      room = new GuestRoom({ game: o.game, title: o.title, name: lastName }, o.rules);
      if (online) onlineRooms.add(room);
      o.opened(room);
      render();
    });
    onPress("#net-invite", startInvite);
    onPress("#net-connect", () => takeAnswer(body.querySelector<HTMLTextAreaElement>("#net-answer-in")!.value));
    onPress("#net-accept", () => takeOffer(body.querySelector<HTMLTextAreaElement>("#net-offer-in")!.value));
    onPress("#net-start", () => host()?.begin());
    onPress("#net-retry", connectGuest);
    onPress("#net-reopen", () => { service?.start(); render(); });
    for (const [id, request] of service?.waiting ?? []) {
      onPress(`[data-accept="${id}"]`, () => request.decide(true));
      onPress(`[data-refuse="${id}"]`, () => request.decide(false));
    }
    const g = guest();
    if (online && g) stopPin = bindOnline(body, () => g.name, enterOnline, o.game, g.me);
    else if (!online && lan) stopPin = bindPin(body, lan, (ad, pin) => {
      const problem = joinProblem(ad, lan.self, o.game);
      if (problem) return ad.game === o.game ? problem : `${ad.title} 방입니다. 첫 화면의 참가하기에서 입력해 주세요.`;
      join(ad.address, ad.id, pin);
    });
    body.querySelectorAll<HTMLButtonElement>(".net-sit").forEach((b) => (b.onclick = () => sit(Number(b.dataset.seat))));
    body.querySelectorAll<HTMLButtonElement>(".net-stand").forEach((b) => (b.onclick = () => sit(null)));
    body.querySelectorAll<HTMLButtonElement>(".net-kind").forEach((b) => (b.onclick = () => host()?.setKind(Number(b.dataset.seat), b.dataset.kind as SeatKind)));
    body.querySelectorAll<HTMLButtonElement>(".so-row[data-pick]").forEach(
      (b) =>
        (b.onclick = () => {
          picked = b.dataset.pick ?? null;
          render();
        }),
    );
    body.querySelectorAll<HTMLButtonElement>(".so-camp-head").forEach((b) => (b.onclick = () => toCamp(b.dataset.camp === "wait" ? null : (Number(b.dataset.camp) as 0 | 1))));
    body.querySelectorAll<HTMLButtonElement>(".net-copy").forEach(
      (b) =>
        (b.onclick = async () => {
          const field = body.querySelector<HTMLTextAreaElement>(`#${b.dataset.copy}`);
          const done = await copy(field?.value ?? "", field);
          b.textContent = done ? "복사했습니다" : "글자를 길게 눌러 복사하세요";
        }),
    );
    body.querySelectorAll<HTMLButtonElement>(".net-scan-start").forEach((b) => {
      const problem = cameraProblem();
      if (problem) {
        b.disabled = true;
        b.title = problem;
      }
      b.onclick = () => {
        const box = b.closest(".net-paste")!,
          view = box.querySelector<HTMLElement>(".net-scan")!,
          video = view.querySelector("video")!,
          field = box.querySelector<HTMLTextAreaElement>("textarea")!;
        view.hidden = false;
        stopScan?.();
        stopScan = scan(
          video,
          (text) => !codeProblem(text),
          (text) => {
            view.hidden = true;
            field.value = text;
            box.querySelector<HTMLButtonElement>(".net-go")?.click();
          },
          (words) => {
            view.hidden = true;
            note(words);
          },
        );
        view.querySelector<HTMLButtonElement>(".net-scan-stop")!.onclick = () => {
          stopScan?.();
          view.hidden = true;
        };
      };
    });
  }
  const note = (text: string) => {
    pairNote = text;
    const line = body.querySelector(".net-pair-note");
    if (line) line.textContent = text;
    else render();
  };
  function sit(seat: number | null) {
    if (room?.host) (room as HostRoom<S>).sit(seat);
    else (room as GuestRoom<S>)?.sit(seat);
  }
  /** The host makes an offer for the next guest. */
  async function startInvite() {
    const h = host();
    if (!h || busy) return;
    busy = true;
    pairNote = "";
    render();
    try {
      const made = await invite(o.game);
      if (closed) return made.link.close();
      pairing = made;
      made.link.opened.then(
        () => {
          if (pairing?.link === made.link) pairing = null;
          h.connect(made.link as Link);
          pairNote = "연결되었습니다. 다음 사람이 있으면 다시 누르세요.";
          render();
        },
        () => {
          if (pairing?.link !== made.link) return;
          pairing = null;
          pairNote = "연결하지 못했습니다. 두 기기가 같은 와이파이에 있는지 확인하고 다시 해 보세요.";
          render();
        },
      );
    } catch {
      pairNote = "초대 코드를 만들지 못했습니다.";
    }
    busy = false;
    render();
  }
  async function takeAnswer(code: string) {
    const h = host(),
      p = pairing;
    if (!h || !p?.accept) return;
    const problem = codeProblem(code);
    if (problem) return note(problem);
    note("연결하는 중…");
    const refused = await p.accept(code.trim());
    if (refused) return note(refused);
    // On one Wi-Fi it opens within a second or two; if it never does the two devices cannot see each other.
    setTimeout(() => {
      if (pairing?.link === p.link && !p.link.open) note("아직 연결되지 않았습니다. 두 기기가 같은 와이파이에 있는지, 학교·회사 와이파이가 기기끼리의 연결을 막지 않는지 확인하세요.");
    }, 12000);
  }
  async function takeOffer(code: string) {
    const g = guest();
    if (!g || busy) return;
    const problem = codeProblem(code);
    if (problem) return note(problem);
    // An invite names its game: one of another game is not answered here.
    const tag = readInvite(code).tag;
    if (tag && tag !== gameTag(o.game)) {
      const other = games.find((g) => gameTag(idOf(g.en)) === tag)?.name ?? tag;
      return note(`다른 게임의 초대 코드입니다: ${other}. 첫 화면(게임 컬렉션)의 참가하기에서 넣으면 그 게임으로 바로 들어갑니다.`);
    }
    busy = true;
    note("답 코드를 만드는 중…");
    const made = await answerInvite(code.trim());
    busy = false;
    if (typeof made === "string") return note(made);
    if (closed) return made.link.close();
    pairing = made;
    pairNote = "";
    made.link.opened.then(
      () => {
        pairing = null;
        pairNote = "";
        g.connect(made.link as Link);
        render();
      },
      () => {
        if (pairing?.link !== made.link) return;
        pairing = null;
        pairNote = "연결하지 못했습니다. 방장에게 새 초대 코드를 받아 다시 해 보세요.";
        render();
      },
    );
    render();
  }

  // Chosen in the collection's 참가하기: a guest at once, joining the room it chose.
  const plan = !room && planned?.game === o.game ? planned : null;
  planned = null;
  if (plan) {
    lastName = plan.name;
    room = new GuestRoom({ game: o.game, title: o.title, name: lastName }, o.rules, plan.online?.id);
    o.opened(room);
  }
  render();
  openQuietly(d);
  if (plan?.online) enterOnline(plan.online);
  else if (plan?.offer) void takeOffer(plan.offer);
  else if (plan?.address && plan.roomId && plan.pin) join(plan.address, plan.roomId, plan.pin);
  return {
    dialog: d,
    refresh() {
      // Typing in a field is not interrupted: only what the room shows is drawn again.
      if (closed) return;
      const typing = body.querySelector<HTMLTextAreaElement>("#net-answer-in, #net-offer-in");
      if (typing?.value && !room?.match) {
        const seats = body.querySelector(".net-seats"),
          people = body.querySelector(".net-people"),
          camps = body.querySelector(".net-camps");
        if (seats) seats.outerHTML = seatList();
        if (people) people.outerHTML = peopleList();
        if (camps) camps.outerHTML = campsBlock();
        bind();
        return;
      }
      render();
    },
    close() {
      closed = true;
      stopScan?.();
      stopPin?.();
      stopFind?.();
      unwatch?.();
      if (d.open) d.close();
      d.remove();
    },
  };
}
