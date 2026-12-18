import { GuestRoom, HostRoom, cleanName } from "../net/room";
import type { NetRules } from "../net/match";
import type { Camps } from "../net/points";
import type { SeatInfo, SeatKind } from "../net/protocol";
import { OnlineHost, onlineAvailable, type OnlineJoin } from "../net/online";
import { nameField, onlineNotice, unavailable } from "./net-pin";
import type { GameOptions } from "../games/points/types";
import { getPlayerName, setPlayerName } from "../core/storage";
import { modal } from "./dialog";

export type AnyRoom<S> = HostRoom<S> | GuestRoom<S>;
/** The collection hands an approved guest straight to the selected game's room. */
export interface TableController {
  join(plan: OnlineJoin): void;
  rules(): void;
  dispose(): void;
}
export interface LobbyOptions<S> {
  join?: OnlineJoin;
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
export const typedName = getPlayerName;
/** Keeps what is typed in the name field (#net-name) as it is typed, so a name set once comes back in every room. */
export function keepName(body: HTMLElement) {
  body.addEventListener("input", (e) => {
    const field = e.target as HTMLInputElement;
    if (field.id === "net-name") setPlayerName(cleanName(field.value, "").trim());
  });
}
/** A waiting guest has no table or back button. During a match keep the existing end-of-room notice. */
export function roomGone(started: boolean, back: () => void, kicked: boolean) {
  if (kicked) {
    document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(d => { d.close(); d.remove(); });
    back();
    const note = document.createElement("div");
    note.className = "room-dismissal";
    note.setAttribute("role", "status");
    note.textContent = "방장이 나를 퇴장시켰습니다.";
    document.body.append(note);
    setTimeout(() => note.remove(), 3000);
    return;
  }
  if (!started) return back();
  const dialog = modal("방이 없어졌습니다", "<p>방장이 방을 나가서 이 방은 끝났습니다. 컬렉션으로 돌아갑니다.</p>", [
    { text: "확인", action: back },
  ]);
  dialog.addEventListener("cancel", back, { once: true });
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
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const KIND_WORD: Partial<Record<SeatKind, string>> = { open: "비어 있음", computer: "컴퓨터", closed: "닫힘" };

export function openLobby<S>(o: LobbyOptions<S>): Lobby {
  let room: AnyRoom<S> | null = o.room ?? null;
  let service: OnlineHost<S> | undefined;
  let closed = false, busy = false, pairNote = "";
  const d = document.createElement("dialog");
  d.className = "setup-dialog net-lobby";
  d.innerHTML = `<div class="eyebrow">WORLD TABLE GAMES · 온라인 멀티</div>
    <h2></h2><p class="setup-note"></p><div class="dialog-body net-body"></div>
    <div class="dialog-actions"><button id="net-cancel">← 뒤로</button></div>`;
  d.querySelector("h2")!.textContent = o.title;
  const body = d.querySelector<HTMLElement>(".net-body")!,
    cancel = d.querySelector<HTMLButtonElement>("#net-cancel")!;
  const hint = d.querySelector<HTMLElement>(".setup-note")!;
  keepName(body);
  document.body.append(d);
  const started = () => !!room?.match;
  const host = () => (room?.host ? (room as HostRoom<S>) : null);
  const guest = () => (room && !room.host ? (room as GuestRoom<S>) : null);
  const close = () => {
    closed = true;
    if (d.open) d.close();
    d.remove();
  };
  const finish = () => {
    if (closed) return;
    close();
    if (!started()) o.cancelled(room);
  };
  cancel.onclick = finish;
  d.addEventListener("close", finish);
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    finish();
  });

  let confirming: string | null = null;
  const removal = (id: string, name: string) => confirming === id
    ? `<button type="button" data-remove="${escape(id)}" aria-label="${escape(name)} 퇴장 확인">퇴장 확인</button><button type="button" data-keep>취소</button>`
    : `<button type="button" data-kick="${escape(id)}" aria-label="${escape(name)} 퇴장">퇴장</button>`;

  /** Who is in the room. */
  const peopleList = () =>
    room
      ? `<ul class="net-people" aria-label="방에 있는 사람">${room.people
          .map((p) => `<li class="${p.connected ? "" : "away"}"><b>${escape(p.name)}</b>${p.id === room!.me ? " <small>(나)</small>" : ""}${p.host ? " <small>방장</small>" : ""}${p.connected ? "" : " <small>연결 끊김</small>"}${room!.host && !p.host && p.connected ? removal(p.id, p.name) : ""}</li>`)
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

  const members = () => {
    if (o.camps) return campsBlock() + (room?.host && room.people.length > 1 ? peopleList() : "");
    const count = room?.host ? ` <small>${room.people.length}/8</small>` : "";
    return `<div class="net-members"><section><h3>자리</h3>${seatList()}</section><section><h3>사람${count}</h3>${peopleList()}</section></div>`;
  };
  const pinCard = () => {
    if (!service || started()) return "";
    const code = service.code;
    const approval = Array.from(service.waiting.values(), ({ id, name }) => `
      <div class="net-request" role="status">
        <span><b>${escape(name)}</b> 님의 참가 요청</span>
        <button data-refuse="${id}">거절</button><button class="primary" data-accept="${id}">수락</button>
      </div>`).join("");
    const card = code ? `<span>온라인 코드</span><strong id="net-room-code" data-code="${code}">${code}</strong>
      <small>첫 화면의 <b>참가하기</b>에서 입력하세요.</small>`
      : service.issue ? `<p class="net-problem">${escape(service.issue)}</p><button id="net-reopen">다시 연결</button>`
      : "온라인 코드를 만드는 중…";
    return `<section class="net-pin-card" aria-live="polite">${card}</section>${approval}`;
  };

  function render() {
    if (closed) return;
    hint.hidden = !!room && (!room.host || started());
    hint.textContent = room ? "아는 사람의 참가 요청만 수락하세요. 게임이 시작되면 초대가 끝납니다." : onlineNotice;
    const actions = cancel.parentElement!;
    actions.querySelector("#net-start, #net-host")?.remove();
    cancel.textContent = started() ? "닫기" : "← 뒤로";
    if (!room) {
      if (onlineAvailable()) {
        body.innerHTML = `${nameField}<p class="net-status">방을 만들면 공유할 4자리 코드가 표시됩니다.</p>`;
        body.querySelector<HTMLInputElement>("#net-name")!.value = typedName();
        actions.insertAdjacentHTML("beforeend", `<button id="net-host" class="primary">방 만들기</button>`);
      } else body.innerHTML = `<p class="net-problem">${unavailable}</p>`;
    } else if (room.host) {
      const h = room as HostRoom<S>;
      const problem = h.startProblem(o.least) ?? o.camps?.problem?.(h.seats) ?? null;
      body.innerHTML = (started() ? `<p class="net-status">게임 중입니다. 연결이 끊기면 자동으로 다시 연결합니다.</p>` : pinCard()) + members();
      if (!started()) {
        if (problem) body.insertAdjacentHTML("beforeend", `<p class="net-problem">${escape(problem)}</p>`);
        // Keep Start within reach when several requests or seats need scrolling.
        actions.insertAdjacentHTML("beforeend", `<button id="net-start" class="primary" ${problem ? "disabled" : ""}>시작</button>`);
      }
    } else {
      const g = room as GuestRoom<S>;
      const status = g.online
        ? started() ? "게임 중입니다." : `${g.hostName} 님의 방입니다. 자리를 확인하고 시작을 기다리세요.`
        : g.connecting || busy ? "연결하는 중…" : pairNote || g.reason || "연결하는 중…";
      const content = g.online ? members() : g.match && !g.connecting && !g.redialing && !busy
        ? `<button id="net-retry" class="primary">다시 연결</button>` : "";
      body.innerHTML = `<p class="net-status" role="status">${escape(status)}</p>${content}`;
    }
    bind();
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
        pairNote = "다시 연결하지 못했습니다. 방장의 인터넷 연결을 확인해 주세요.";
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
      const lastName = cleanName(body.querySelector<HTMLInputElement>("#net-name")!.value);
      room = new HostRoom({ game: o.game, title: o.title, name: lastName, variant: o.variant, options: o.options, seats: o.seats }, o.rules);
      o.opened(room);
      service = new OnlineHost(room, render);
      service.start();
      render();
    });
    onPress("#net-start", () => { confirming = null; host()?.begin(); });
    body.querySelectorAll<HTMLButtonElement>("[data-kick]").forEach(button => {
      button.onclick = () => { confirming = button.dataset.kick!; render(); };
    });
    onPress("[data-keep]", () => { confirming = null; render(); });
    onPress("[data-remove]", () => {
      const id = confirming;
      confirming = null;
      if (id && host()?.kick(id)) picked = null;
      else render();
    });
    onPress("#net-retry", connectGuest);
    onPress("#net-reopen", () => { service?.start(); render(); });
    for (const [id, request] of service?.waiting ?? []) {
      onPress(`[data-accept="${id}"]`, () => request.decide(true));
      onPress(`[data-refuse="${id}"]`, () => request.decide(false));
    }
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
  }
  function note(text: string) {
    const line = body.querySelector(".so-room-note");
    if (line) line.textContent = text;
  }
  function sit(seat: number | null) {
    if (room?.host) (room as HostRoom<S>).sit(seat);
    else (room as GuestRoom<S>)?.sit(seat);
  }

  const plan = o.join;
  if (plan) {
    const g = new GuestRoom({ game: o.game, title: o.title, name: plan.name }, o.rules, plan.id);
    room = g;
    o.opened(g);
    g.usePin(plan.room, plan.pin);
    g.redial = plan.redial;
    // A buffered close can be delivered by connect itself. Let the screen own this lobby before that happens.
    queueMicrotask(() => {
      if (closed) return plan.link.close();
      g.connect(plan.link);
      render();
    });
  }
  render();
  openQuietly(d);
  return { dialog: d, refresh: render, close };
}
