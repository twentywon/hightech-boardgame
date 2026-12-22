import { PinAttempts, PIN_WAIT } from "./pin";
import type { GameOptions, Move } from "../games/points/types";
import { HOST_ONLY, Match, NOBODY, type NetRules } from "./match";
import { APP_VERSION, PROTOCOL, decode, encode, type RoomJoin, type LiveMessage, type Message, type NetMove, type PersonInfo, type Request, type SeatInfo, type SeatKind, type StartInfo } from "./protocol";
import { newSeed } from "./random";
import { keepAwake, letGo } from "./awake";
import { reactionDelay, validReaction } from "./social";

/**
 * A room of devices playing online: one host and up to seven guests, each guest joined to the host alone (a star).
 * Free of the page: a `Link` is anything that carries text both ways (a WebRTC data channel in the page, a pair of
 * queues in the tests). The host keeps the seats, starts the games and decides the order of moves; a guest asks
 * and is told.
 */
export interface Link {
  /** A data channel may have closed while its guest screen was being opened. */
  readonly open?: boolean;
  /** Set locally during the Internet channel handshake, never by an incoming game message. */
  readonly admission?: { id: string; name: string; resume: boolean };
  send(text: string): void;
  close(): void;
  onmessage: ((text: string) => void) | null;
  onclose: (() => void) | null;
}
export interface Ask {
  id: number;
  kind: Request;
  from: string;
}
export interface RoomEvents<S> {
  /** People came or went, or the seats changed. */
  changed?(): void;
  /** A game began (or began anew): the match is new. */
  started?(): void;
  /** A move was added to the match. */
  moved?(state: S, move: NetMove, ply: number): void;
  /** The match was rebuilt from a move list (an undo, a reconnection). */
  synced?(): void;
  /** Someone asks for an undo or a new game, and this device is one of those who answer. */
  asked?(ask: Ask): void;
  /** The request in hand was settled (granted, declined or dropped). */
  settled?(): void;
  /** A line for the status. */
  notice?(text: string): void;
  /** A move of mine was not taken, with the words why. */
  refused?(text: string): void;
  /** The host is gone (a guest's room) or a version or game did not match, with the words. */
  lost?(reason: string): void;
  /** Another device's shot as it is being made, not yet a move (`live`: a curling stone on its way, swept so far). */
  previewed?(move: Move, seat: number): void;
}
export const MOST_PEOPLE = 8;
/**
 * A ping every few seconds; a device not heard from for `SILENT` is taken for gone (a screen gone to sleep keeps its
 * channel open but answers nothing). A device whose own timers ran late (its page was busy or hidden, and browsers
 * slow the timers of hidden pages) judges nobody that round: the silence may be its own.
 */
const PING = 5000,
  SILENT = 45000;
/**
 * A guest that can open a channel to its host again by itself tries after a
 * drop, every few seconds for a couple of minutes: a brief outage or a phone put away a while costs no tap.
 */
const REDIAL_FIRST = 1000,
  REDIAL_EVERY = 3000,
  REDIAL_TRIES = 40;
/** Whether this page's own clock ran late since `last` (or the page is hidden): no one is judged silent then. */
const late = (last: number, now: number) => now - last > PING * 2.5 || (typeof document !== "undefined" && document.hidden);
/** The request's name with its object particle (무르기를, 새 게임을). */
const KIND_WORD: Record<Request, string> = { undo: "무르기를", new: "새 게임을" };
/** An id for this page's person, kept in memory only, so a device that drops can come back to its seat. */
export function personId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 14);
}
/** A name as it may be shown: trimmed, at most 12 letters, never empty. */
export const cleanName = (name: string, fallback = "플레이어") => [...(name.replace(/\s+/g, " ").trim() || fallback)].slice(0, 12).join("");

/**
 * The rooms open on this page. A page that goes away (closed, reloaded, or the app quitting through its back key's
 * 종료, which sends `wtg-exit` first) leaves them, so the others are told at once: a guest's seat goes to the host's
 * computer, and a host's room is gone for everyone (the user asked).
 */
const OPEN = new Set<{ leave(): void }>();
if (typeof addEventListener === "function")
  for (const event of ["pagehide", "wtg-exit"]) addEventListener(event, () => [...OPEN].forEach((room) => room.leave()));

abstract class Room<S> {
  /** A controller normally leaves its room on disposal. Only a synchronous table
   * change transfers ownership of the room (including its transport) instead. */
  protected transferring = false;
  onrelease?: () => void;
  handoff(open: () => void) {
    if (this.transferring || !OPEN.has(this)) return;
    this.transferring = true;
    try {
      this.onsocialclose?.();
      open();
    } finally {
      this.transferring = false;
    }
  }
  /** At the boundary between two controllers no state, callbacks or live input
   * from the previous rules may be reused. The links only capture this room. */
  protected replaceTable(game: string, title: string, rules: NetRules<S>) {
    this.match = null;
    this.start = null;
    this.pending = null;
    this.events = {};
    this.onlive = null;
    this.seats = [];
    for (const person of this.people) person.ready = false;
    this.table = { game, title, rules };
  }
  get game() { return this.table.game; }
  get title() { return this.table.title; }
  get rules() { return this.table.rules; }
  people: PersonInfo[] = [];
  seats: SeatInfo[] = [];
  start: StartInfo | null = null;
  match: Match<S> | null = null;
  /** The request waiting for answers, and who has still to answer. */
  pending: (Ask & { waiting: string[] }) | null = null;
  events: RoomEvents<S> = {};
  /** Shared by the lobby and the table without replacing a game's own events. */
  onsocial?: () => void;
  onsocialclose?: () => void;
  onchat?: (who: PersonInfo, choice: number) => void;
  private readonly chatAfter = new Map<string, number>();
  protected allowChat(id: string, choice: number) {
    const now = Date.now();
    if (!validReaction(choice) || !this.person(id)?.connected || now < (this.chatAfter.get(id) ?? 0)) return false;
    // A lobby can outlive many different guests. Retain only its current senders.
    if (this.chatAfter.size >= MOST_PEOPLE) for (const key of this.chatAfter.keys()) if (!this.person(key)) this.chatAfter.delete(key);
    this.chatAfter.set(id, now + reactionDelay);
    return true;
  }
  /** A real-time table's messages (`live`, `input`, `hold`), for its session (`live.ts`); `from` is the guest's id on the host. */
  onlive: ((message: LiveMessage, from: string | null) => void) | null = null;
  protected timer: ReturnType<typeof setInterval> | null = null;
  abstract readonly host: boolean;
  constructor(
    readonly me: string,
    private table: { game: string; title: string; rules: NetRules<S> },
  ) {
    OPEN.add(this);
    keepAwake(this);
  }
  /** The seat a person sits on, or null. */
  seatOf(id: string): number | null {
    const i = this.seats.findIndex((s) => s.kind === "person" && s.person === id);
    return i < 0 ? null : i;
  }
  get mySeat(): number | null {
    return this.seatOf(this.me);
  }
  person(id: string | null) {
    return this.people.find((p) => p.id === id) ?? null;
  }
  /** Who sits on a seat, in words: 나, a name, 컴퓨터, or nothing. */
  nameOf(seat: number): string {
    const s = this.seats[seat];
    if (!s) return "";
    if (s.kind === "computer") return "컴퓨터";
    if (s.kind !== "person") return "";
    return s.person === this.me ? "나" : (this.person(s.person)?.name ?? "");
  }
  /** The seat's person is away (dropped, not come back yet). */
  away(seat: number): boolean {
    const s = this.seats[seat];
    return !!s && s.kind === "person" && !this.person(s.person)?.connected;
  }
  /** Whether this device must answer the request in hand. */
  get mustAnswer() {
    return !!this.pending?.waiting.includes(this.me);
  }
  protected parse(text: string): Message | null {
    return decode(text);
  }
  abstract leave(): void;
}

export interface HostSetup {
  badge?: string;
  /** Team rooms admit players only while there is an available spot. */
  requireSeat?: boolean;
  game: string;
  title: string;
  name: string;
  variant: string;
  options: GameOptions;
  seats: SeatInfo[];
  /** No timers (tests). */
  quiet?: boolean;
}
/** The host's room: it admits guests, keeps the seats, starts games and puts every move in order. */
export class HostRoom<S> extends Room<S> {
  /** Online rooms require the channel handshake. Only in-memory rooms omit the PIN. */
  invitePin: string | null = null;
  private readonly tickets = new Map<string, string>();
  private readonly attempts = new PinAttempts();
  readonly host = true;
  variant: string;
  options: GameOptions;
  private links = new Map<Link, string | null>();
  private heard = new Map<Link, number>();
  private asks = 0;
  private closed = false;
  /**
   * Called after the people, the seats or the game changed, and once the room is left, besides `events` (which the
   * screens set): the online invitation service follows the room here.
   */
  onstate: (() => void) | null = null;
  /** Whether the room was left (closed for everyone). */
  get left() {
    return this.closed;
  }
  private changed() {
    this.events.changed?.();
    this.onstate?.();
    this.onsocial?.();
  }
  private requireSeat: boolean;
  private round = 0;
  /** Only a finished match can be replaced. Spectators also get a seat in the next lobby. */
  canChange(capacity: number) {
    return !this.closed && this.match?.toMove === NOBODY && this.people.filter(p => p.connected).length <= capacity;
  }
  rematch() {
    if (this.closed || this.match?.toMove !== NOBODY) return false;
    this.begin();
    return true;
  }
  changeGame<Next>(setup: Omit<HostSetup, "name">, rules: NetRules<Next>) {
    if (!this.transferring || setup.game === this.game || !this.canChange(setup.seats.length)) return null;
    for (const p of this.people) if (!p.connected) this.tickets.delete(p.id);
    this.people = this.people.filter(p => p.connected);
    const next = this as unknown as HostRoom<Next>;
    next.replaceTable(setup.game, setup.title, rules);
    this.variant = setup.variant;
    this.options = setup.options;
    this.requireSeat = !!setup.requireSeat;
    this.seats = setup.seats.map((seat, i) => i < this.people.length
      ? { ...seat, kind: "person", person: this.people[i].id }
      : { ...seat, kind: "open", person: null });
    this.broadcast({ t: "change", game: this.game, round: this.round });
    this.broadcast(this.seatsMessage());
    this.onstate?.();
    return next;
  }
  constructor(setup: HostSetup, rules: NetRules<S>, me = personId()) {
    super(me, { game: setup.game, title: setup.title, rules });
    this.variant = setup.variant;
    this.requireSeat = !!setup.requireSeat;
    this.options = setup.options;
    this.seats = setup.seats.map((s) => ({ ...s }));
    this.people = [{ id: me, name: cleanName(setup.name), host: true, connected: true, badge: setup.badge }];
    const open = this.seats.findIndex((s) => s.kind === "open");
    if (open >= 0) this.seats[open] = { ...this.seats[open], kind: "person", person: me };
    if (!setup.quiet && typeof setInterval !== "undefined") this.timer = setInterval(() => this.beat(), PING);
  }
  /** A new channel to a guest: it is let in once it says hello. */
  connect(link: Link) {
    if (this.closed) return link.close();
    this.links.set(link, null);
    this.heard.set(link, Date.now());
    link.onclose = () => this.drop(link);
    // Installing this listener can synchronously deliver a buffered hello or bye.
    link.onmessage = (text) => this.receive(link, text);
  }
  private detach(link: Link) {
    this.links.delete(link);
    this.heard.delete(link);
    link.onclose = link.onmessage = null;
  }
  /** How many guests are connected now. */
  get guests() {
    return [...this.links.values()].filter(Boolean).length;
  }
  private send(link: Link, message: Message | string) {
    try {
      link.send(typeof message === "string" ? message : encode(message));
    } catch {
      // A channel closing as it is written to is noticed by its own close.
    }
  }
  private broadcast(message: Message, skip?: Link) {
    // All guests receive the same snapshot, including on high-frequency live tables.
    let encoded: string | undefined;
    for (const [link, id] of this.links) if (id && link !== skip) this.send(link, encoded ??= encode(message));
  }
  private seatsMessage(): Message {
    return { t: "seats", seats: this.seats, people: this.people };
  }
  private hello(): Message {
    return { t: "hello", v: PROTOCOL, app: APP_VERSION, role: "host", game: this.game, title: this.title, name: this.people[0].name, id: this.me };
  }
  private refuse(link: Link, reason: string) {
    this.send(link, { t: "bye", reason });
    this.detach(link);
    link.close();
  }
  react(choice: number) {
    return !this.closed && this.relay(this.me, choice);
  }
  /** Only a link's admitted owner may speak through it. Never forward arbitrary fields from the wire. */
  private relay(id: string, choice: number) {
    if (!this.allowChat(id, choice)) return false;
    this.broadcast({ t: "react", from: id, choice });
    this.onchat?.(this.person(id)!, choice);
    return true;
  }
  private readonly readyAfter = new WeakMap<PersonInfo, number>();
  private receive(link: Link, text: string) {
    if (!this.links.has(link)) return;
    this.heard.set(link, Date.now());
    const m = this.parse(text);
    if (!m) return;
    const id = this.links.get(link) ?? null;
    if (m.t === "hello") return id ? this.resync(link) : this.admit(link, m);
    if (!id) return;
    const who = this.person(id)!;
    switch (m.t) {
      case "react":
        this.relay(id, m.choice);
        return;
      case "ready": {
        // Allow immediate cancellation, but do not flood the other devices with repeated toggles.
        const now = Date.now(), next = this.readyAfter.get(who) ?? 0;
        if (this.match || this.seatOf(id) === null || !!who.ready === m.value || next > now + 350) return;
        this.readyAfter.set(who, Math.max(now, next) + 350);
        who.ready = m.value;
        this.broadcast(this.seatsMessage());
        return this.changed();
      }
      case "sit":
        return this.sit(m.seat, id);
      case "move": {
        if (!this.match || !this.start || m.round !== this.start.round) return this.send(link, { t: "refuse", round: m.round, ply: m.ply, text: "지난 게임의 수입니다." });
        const seat = this.seatOf(id);
        // Where seats choose at once (`NetRules.movers`), the others' moves may have come in since this device sent
        // its own: it is tried on the game as it stands now, as each seat's choice is its own.
        const concurrent = !!this.rules.movers && m.ply < this.match.ply && seat !== null && this.match.movers.includes(seat);
        if (m.ply !== this.match.ply && !concurrent) {
          this.send(link, { t: "refuse", round: m.round, ply: m.ply, text: "그 사이에 판이 바뀌었습니다. 다시 맞췄습니다." });
          return this.resync(link);
        }
        const text = seat === null ? "자리에 앉지 않았습니다. 구경만 할 수 있습니다." : this.record(m.move, seat, false);
        if (text) this.send(link, { t: "refuse", round: m.round, ply: m.ply, text });
        return;
      }
      case "shot": {
        // A shot on its way, from the seat to move only: passed on to everyone else, kept nowhere.
        const seat = this.seatOf(id);
        if (!this.match || !this.start || m.round !== this.start.round || m.ply !== this.match.ply || seat === null || seat !== this.match.toMove) return;
        this.broadcast({ t: "shot", round: m.round, ply: m.ply, move: m.move, seat }, link);
        return this.events.previewed?.(m.move, seat);
      }
      case "request": {
        const text = this.request(m.kind, id);
        if (text) this.send(link, { t: "notice", text });
        return;
      }
      case "answer":
        return this.answered(m.id, m.yes, id);
      case "ping":
        if (!m.echo) this.send(link, { t: "ping", at: m.at, echo: true });
        return;
      // A real-time table's controls and pauses go to its session (`live.ts`), outside the move list.
      case "input":
      case "hold":
        return this.onlive?.(m, id);
      case "bye":
        this.detach(link);
        link.close();
        return this.gone(who, `${who.name} 님이 나갔습니다.`);
    }
  }
  /** A guest's hello: refused for another version or game, else let in (back to its seat if it had one). */
  private admit(link: Link, m: Extract<Message, { t: "hello" }>) {
    if (m.v !== PROTOCOL || m.app !== APP_VERSION)
      return this.refuse(link, `방장의 기기와 버전이 다릅니다(방장 ${APP_VERSION}, 이 기기 ${m.app}). 두 기기 모두 업데이트하세요.`);
    if (m.role !== "guest") return this.refuse(link, "방장끼리는 연결할 수 없습니다. 한 사람은 참가하기를 고르세요.");
    if (m.game !== this.game) return this.refuse(link, `방장은 '${this.title}' 방을 열었습니다. 첫 화면에서 참가하기를 고르세요.`);
    const name = cleanName(m.name);
    let who = this.person(m.id);
    const gate = link.admission;
    if (gate && (gate.id !== m.id || (!gate.resume && gate.name !== name))) return this.refuse(link, "연결할 때 보낸 참가자 정보와 다릅니다.");
    if (who?.host) return this.refuse(link, "방장과 같은 기기 번호로 참가할 수 없습니다.");
    if (this.invitePin !== null) {
      if (!gate) return this.refuse(link, "연결 정보를 확인할 수 없습니다. 코드를 다시 입력해 주세요.");
      // The room id is public. Only the original device can reclaim an occupied seat.
      const returning = who && m.join?.room === this.me && this.tickets.get(m.id) === m.join.ticket;
      if (gate.resume && !returning) return this.refuse(link, "원래 기기에서만 다시 연결할 수 있습니다.");
      if (!returning) {
        if (this.attempts.blocked(gate.id)) return this.refuse(link, PIN_WAIT);
        if (this.match || !this.invitePin) return this.refuse(link, "지금은 새로 참가할 수 없습니다.");
        if (who || m.join?.room !== this.me || m.join.pin !== this.invitePin) {
          this.attempts.fail(gate.id);
          return this.refuse(link, "초대 코드가 맞지 않습니다. 방장의 코드를 확인해 주세요.");
        }
        this.attempts.clear(gate.id);
      }
    }
    const back = !!who;
    if (!who) {
      if (this.requireSeat && (this.match || !this.seats.some(s => s.kind === "open"))) return this.refuse(link, "팀에 빈자리가 없습니다.");
      if (this.people.length >= MOST_PEOPLE) return this.refuse(link, `방이 가득 찼습니다(${MOST_PEOPLE}명).`);
      let unique = name,
        n = 2;
      while (this.people.some((p) => p.name === unique)) unique = `${name}${n++}`;
      who = { id: m.id, name: unique, host: false, connected: true, badge: m.badge };
      this.people.push(who);
      if (this.invitePin !== null && m.join) this.tickets.set(m.id, m.join.ticket);
    }
    // An older channel of the same person is let go.
    for (const [other, id] of this.links)
      if (other !== link && id === who.id) {
        this.detach(other);
        other.close();
        // The replacement can arrive before the old link reports its loss. Like a normal drop,
        // it cannot answer an outstanding request it never received.
        this.cancelFor(who.id, `${who.name} 님이 다시 연결되어 요청을 취소했습니다.`);
      }
    who.connected = true;
    this.links.set(link, who.id);
    this.send(link, this.hello());
    // Someone new takes the first open seat until the game begins.
    if (!back && !this.match) {
      const open = this.seats.findIndex((s) => s.kind === "open");
      if (open >= 0) this.seats[open] = { ...this.seats[open], kind: "person", person: who.id };
    }
    this.broadcast(this.seatsMessage());
    if (this.match) this.resync(link);
    this.tell(back ? `${who.name} 님이 다시 연결되었습니다.` : `${who.name} 님이 들어왔습니다.`, link);
    this.changed();
  }
  private resync(link: Link) {
    // A shot game's state goes with it: the guest takes the host's numbers over its own replay (`settled.ts`).
    if (this.match && this.start) this.send(link, { t: "resync", start: this.start, moves: this.match.moves, ...this.settledState() });
  }
  /** The host's state for a game whose rules are `settled`, as a message carries it. */
  private settledState(): { settled?: object } {
    return this.rules.settled && this.match ? { settled: this.match.state as object } : {};
  }
  /** My shot as it is being made (`live`), for everyone else to watch; it is a move only once `play` makes it. */
  preview(move: Move) {
    if (!this.match || !this.start || this.match.toMove !== this.mySeat) return;
    this.broadcast({ t: "shot", round: this.start.round, ply: this.match.ply, move, seat: this.mySeat! });
  }
  /** A line for every status but the one of `skip` (a returning person is not told of their own return). */
  private tell(text: string, skip?: Link) {
    this.broadcast({ t: "notice", text }, skip);
    this.events.notice?.(text);
  }
  /** Host action only. Revoke the return ticket before letting the channel drain its final message. */
  kick(id: string) {
    const who = this.person(id);
    if (this.closed || !who?.connected || who.host) return false;
    this.tickets.delete(id);
    for (const [link, guest] of this.links) {
      if (guest !== id) continue;
      this.detach(link);
      this.send(link, { t: "bye", reason: "방장이 나를 퇴장시켰습니다.", kicked: true });
      setTimeout(() => link.close(), 250);
    }
    this.gone(who, `${who.name} 님이 퇴장했습니다.`, true);
    return true;
  }
  /** A channel closed: its person is away (the seat waits, or the computer stands in, as the screen decides). */
  private drop(link: Link) {
    const id = this.links.get(link);
    this.detach(link);
    const who = id ? this.person(id) : null;
    if (!who || [...this.links.values()].includes(who.id)) return;
    this.gone(who, `${who.name} 님의 연결이 끊겼습니다.`);
  }
  private gone(who: PersonInfo, text: string, kicked = false) {
    who.connected = false;
    // Only a dropped channel keeps a return ticket. A removed seat stays in play as a computer.
    if (!this.match || kicked) {
      const seat = this.seatOf(who.id);
      if (seat !== null) this.seats[seat] = { ...this.seats[seat], kind: this.match ? "computer" : "open", person: null };
      this.people = this.people.filter((p) => p !== who);
      this.tickets.delete(who.id);
    }
    this.cancelFor(who.id, `${who.name} 님이 없어 요청을 취소했습니다.`);
    this.broadcast(this.seatsMessage());
    this.tell(text);
    this.changed();
  }
  private lastBeat = Date.now();
  private beat() {
    const now = Date.now();
    if (late(this.lastBeat, now)) for (const link of this.heard.keys()) this.heard.set(link, now);
    this.lastBeat = now;
    for (const [link, id] of this.links) {
      if (now - (this.heard.get(link) ?? now) > SILENT) {
        link.onclose = null;
        link.close();
        this.drop(link);
        continue;
      }
      if (id) this.send(link, { t: "ping", at: now, echo: false });
    }
  }
  /** Takes a seat (null: only watch). Only before a game. */
  sit(seat: number | null, id = this.me) {
    if (this.match) return;
    const target = seat === null ? null : this.seats[seat];
    if (this.requireSeat && !target) return;
    if (target && target.kind === "person" && target.person !== id) return;
    if (target && target.kind !== "open" && target.kind !== "person" && id !== this.me) return;
    const was = this.seatOf(id);
    const who = this.person(id);
    if (who?.ready && was !== seat) who.ready = false;
    if (was !== null) this.seats[was] = { ...this.seats[was], kind: "open", person: null };
    if (seat !== null && target) this.seats[seat] = { ...this.seats[seat], kind: "person", person: id };
    this.broadcast(this.seatsMessage());
    this.changed();
  }
  /** The host makes a seat open, a computer's or closed (as the game allows). */
  setKind(seat: number, kind: SeatKind) {
    const s = this.seats[seat];
    if (this.match || !s || (this.requireSeat && s.kind === "person") || (kind !== "open" && !s.kinds.includes(kind))) return;
    this.seats[seat] = { ...s, kind, person: null };
    this.broadcast(this.seatsMessage());
    this.changed();
  }
  /** Why the game cannot begin yet, or null. `least`: the fewest people seated; `closable`: an open seat counts as closed. */
  startProblem(least = 2): string | null {
    const people = this.seats.filter((s) => s.kind === "person").length;
    if (people < least) return `자리에 앉은 사람이 ${least}명 이상이어야 합니다.`;
    const open = this.seats.filter((s) => s.kind === "open" && !s.kinds.includes("closed")).length;
    if (open) return "빈자리가 있습니다. 사람을 더 연결하거나 컴퓨터로 정하세요.";
    return null;
  }
  /** Starts a game with the seats as they are (open seats that may be closed are closed). */
  begin(variant = this.variant, options = this.options) {
    for (const p of this.people) if (p.ready) p.ready = false;
    this.variant = variant;
    this.options = options;
    this.seats = this.seats.map((s) => (s.kind === "open" ? { ...s, kind: s.kinds.includes("closed") ? "closed" : "computer", person: null } : s));
    this.start = {
      round: ++this.round,
      variant,
      options,
      seed: newSeed(),
      seats: this.seats.map((s) => ({ kind: s.kind === "person" ? "person" : s.kind === "computer" ? "computer" : "closed", person: s.person })),
    };
    this.pending = null;
    this.match = new Match(this.rules, this.start);
    this.broadcast(this.seatsMessage());
    this.broadcast({ t: "start", start: this.start });
    this.events.started?.();
    this.onsocial?.();
    this.onstate?.();
  }
  /** A move made on the host's device: its own seat's, a host-only one, or a computer seat's. Null, or why not. */
  play(move: Move, seat: number): string | null {
    if (!this.match) return "게임이 시작되지 않았습니다.";
    // `seat` is the seat it is made for: one of `movers` (several may move at once in some games, `NetRules.movers`).
    const as = this.match.toMove === HOST_ONLY ? HOST_ONLY : seat,
      mine = as === HOST_ONLY || as === this.mySeat || this.seats[as]?.kind === "computer" || this.away(as);
    return mine ? this.record(move, as, true) : "상대 차례입니다.";
  }
  /** A real-time table's message to every guest (`live.ts`). */
  sendLive(message: LiveMessage) {
    this.broadcast(message);
  }
  /** Draw the salt on the host, check and record the move, then tell everyone. */
  private record(move: Move, seat: number, host: boolean): string | null {
    const match = this.match!,
      ply = match.ply,
      salt = newSeed(),
      refusal = match.commit(move, seat, host, salt);
    if (refusal) return refusal;
    this.broadcast({ t: "move", round: this.start!.round, ply, move, seat, salt, ...this.settledState() });
    this.events.moved?.(match.state, match.moves[ply], ply);
    return null;
  }
  /** An undo or a new game asked (by me, or by a guest): granted at once when nobody else is to answer. */
  request(kind: Request, from = this.me): string | null {
    if (!this.match) return "게임이 시작되지 않았습니다.";
    if (this.pending) return "다른 요청에 대한 대답을 기다리는 중입니다.";
    const seat = this.seatOf(from);
    if (seat === null) return "자리에 앉은 사람만 요청할 수 있습니다.";
    if (kind === "undo" && this.match.undoFor(seat) === null) return "아직 무를 수가 없습니다.";
    const waiting = this.seats.filter((s) => s.kind === "person" && s.person !== from && this.person(s.person)?.connected).map((s) => s.person!);
    const ask = { id: ++this.asks, kind, from };
    if (!waiting.length) {
      this.grant(ask);
      return null;
    }
    this.pending = { ...ask, waiting };
    this.broadcast({ t: "request", ...ask });
    if (waiting.includes(this.me)) this.events.asked?.(ask);
    const who = this.person(from)!;
    this.events.notice?.(from === this.me ? `${KIND_WORD[kind]} 요청했습니다. 대답을 기다립니다.` : `${who.name} 님이 ${KIND_WORD[kind]} 요청했습니다.`);
    return null;
  }
  /** My own answer to the request in hand. */
  answer(id: number, yes: boolean) {
    this.answered(id, yes, this.me);
  }
  private answered(id: number, yes: boolean, from: string) {
    const ask = this.pending;
    if (!ask || ask.id !== id || !ask.waiting.includes(from)) return;
    this.broadcast({ t: "answer", id, yes, from });
    if (!yes) return this.dropRequest(`${this.person(from)?.name ?? ""} 님이 ${KIND_WORD[ask.kind]} 거절했습니다.`);
    ask.waiting = ask.waiting.filter((w) => w !== from);
    if (!ask.waiting.length) {
      this.pending = null;
      this.grant(ask);
      this.events.settled?.();
    }
  }
  private cancelFor(from: string, text: string) {
    const ask = this.pending;
    if (!ask || (ask.from !== from && !ask.waiting.includes(from))) return;
    // Explicitly settle the vote by id. Status messages can include arbitrary nicknames.
    this.broadcast({ t: "answer", id: ask.id, yes: false, from });
    this.dropRequest(text);
  }
  private dropRequest(text: string) {
    if (!this.pending) return;
    this.pending = null;
    this.tell(text);
    this.events.settled?.();
  }
  private grant(ask: Ask) {
    if (ask.kind === "new") return this.begin();
    const match = this.match!,
      length = match.undoFor(this.seatOf(ask.from) ?? -9);
    if (length === null) return;
    match.truncate(length);
    for (const link of this.links.keys()) if (this.links.get(link)) this.resync(link);
    this.events.synced?.();
    this.tell(`${this.person(ask.from)?.name ?? ""} 님의 수를 물렀습니다.`);
  }
  leave() {
    if (this.transferring) return;
    this.onrelease?.();
    OPEN.delete(this);
    letGo(this);
    if (this.closed) return;
    this.closed = true;
    this.onsocialclose?.();
    // The host leaving ends the room for everyone: no guest waits for it to come back.
    this.broadcast({ t: "bye", reason: "방장이 방을 나가 방이 없어졌습니다.", closed: true });
    for (const link of this.links.keys()) {
      this.detach(link);
      link.close();
    }
    this.tickets.clear();
    if (this.timer) clearInterval(this.timer);
    this.onstate?.();
  }
}

export interface GuestSetup {
  badge?: string;
  game: string;
  title: string;
  name: string;
  quiet?: boolean;
}
/** A guest's room: it follows the host, and asks the host for everything it does. */
export class GuestRoom<S> extends Room<S> {
  /** The page accepts only IDs from its installed online game catalog. */
  onchangegame?: (game: string) => void;
  changeGame<Next>(game: string, title: string, rules: NetRules<Next>) {
    if (!this.transferring || !this.online || game === this.game) return null;
    const next = this as unknown as GuestRoom<Next>;
    next.replaceTable(game, title, rules);
    return next;
  }
  readonly host = false;
  hostName = "";
  name: string;
  private link: Link | null = null;
  private heard = 0;
  private left = false;
  /** The host left, and the room with it (rather than refusing this device or the channel failing). */
  private ended = false;
  kicked = false;
  connected = false;
  /** Why the host was lost, in words ("" while connected). */
  reason = "";
  /** Reconnect to the original table once the game has started and its seats are locked. */
  redial: (() => Promise<Link>) | null = null;
  /** Whether a return by `redial` is under way. */
  redialing = false;
  private retryAt = 0;
  get retrySeconds() {
    return Math.max(0, Math.ceil((this.retryAt - Date.now()) / 1000));
  }
  private retry: ReturnType<typeof setTimeout> | null = null;
  /** I left the room: nothing is tried again. */
  private quit = false;
  private readonly quiet: boolean;
  private readonly badge?: string;
  constructor(setup: GuestSetup, rules: NetRules<S>, me = personId()) {
    super(me, { game: setup.game, title: setup.title, rules });
    this.badge = setup.badge;
    this.quiet = !!setup.quiet;
    this.name = cleanName(setup.name);
    if (!setup.quiet && typeof setInterval !== "undefined") this.timer = setInterval(() => this.beat(), PING);
  }
  /** A channel to the host (again, after a drop): hello, and the host answers with the room as it stands. */
  connect(link: Link) {
    if (this.link) {
      this.link.onclose = this.link.onmessage = null;
      this.link.close();
    }
    this.connected = false;
    this.pending = null;
    this.left = false;
    this.quit = false;
    this.stopRedial();
    this.link = link;
    this.heard = Date.now();
    link.onclose = () => this.lose("방장과의 연결이 끊겼습니다.");
    link.onmessage = (text) => this.receive(text);
    if (this.link !== link) return; // A buffered bye was delivered while installing the listener.
    if (link.open === false) return this.lose("방장과의 연결이 끊겼습니다.");
    this.greet();
    // A hello the host did not answer (a busy page, a channel that opened on one side first) is said again.
    let tries = 0;
    const again = () => {
      if (this.link !== link || this.connected || ++tries > 6) return;
      this.greet();
      setTimeout(again, 2500);
    };
    if (typeof setTimeout !== "undefined" && !this.quiet) setTimeout(again, 2500);
  }
  private join?: RoomJoin;
  usePin(room: string, pin: string) {
    const ticket = this.join?.room === room ? this.join.ticket : personId() + personId();
    this.join = { room, pin, ticket };
  }
  private greet() {
    this.say({ t: "hello", v: PROTOCOL, app: APP_VERSION, role: "guest", game: this.game, title: this.title, name: this.name, id: this.me, join: this.join, badge: this.badge });
  }
  private say(message: Message) {
    try {
      this.link?.send(encode(message));
    } catch {
      // Noticed by the channel's own close.
    }
  }
  private lose(reason: string) {
    if (!this.link) return;
    this.link.onclose = null;
    this.link.onmessage = null;
    this.link.close();
    this.link = null;
    this.connected = false;
    // A channel that failed (not the host leaving, nor refusing this device) is opened again by itself where it can.
    const back = !!this.redial && !!this.match && !this.left && !this.ended && !this.quit && !this.quiet && typeof setTimeout !== "undefined";
    this.reason = back ? `${reason} 다시 연결하는 중…` : reason;
    for (const p of this.people) if (p.host) p.connected = false;
    this.pending = null;
    if (back) this.comeBack(0);
    this.events.lost?.(this.reason);
    this.events.changed?.();
    this.onsocial?.();
  }
  /** One more try at the host by `redial`, a while after the last. */
  private comeBack(tries: number) {
    this.redialing = true;
    const delay = tries ? REDIAL_EVERY : REDIAL_FIRST;
    this.retryAt = Date.now() + delay;
    this.retry = setTimeout(
      () => {
        this.retry = null;
        const redial = this.redial;
        if (!redial || this.link || this.quit || this.left || this.ended) return this.stopRedial();
        const failed = () => {
          if (this.link || this.quit) return;
          if (tries + 1 >= REDIAL_TRIES) {
            this.stopRedial();
            this.reason = this.reason.replace(" 다시 연결하는 중…", "");
            this.events.lost?.(this.reason);
            return this.events.changed?.();
          }
          this.comeBack(tries + 1);
        };
        redial().then((link) => {
          // Back in the meantime or gone: this channel is not needed.
          if (this.link || this.quit) return link.close();
          this.connect(link);
          this.events.changed?.();
        }, failed);
      },
      delay,
    );
  }
  private stopRedial() {
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.redialing = false;
    this.retryAt = 0;
  }
  private lastBeat = Date.now();
  private beat() {
    const now = Date.now();
    if (late(this.lastBeat, now)) this.heard = now;
    this.lastBeat = now;
    if (!this.link) return;
    if (now - this.heard > SILENT) return this.lose("방장의 기기에서 대답이 없습니다.");
    this.say({ t: "ping", at: Date.now(), echo: false });
  }
  private receive(text: string) {
    this.heard = Date.now();
    const m = this.parse(text);
    if (!m) return;
    switch (m.t) {
      case "react":
        if (this.online && this.allowChat(m.from, m.choice)) this.onchat?.(this.person(m.from)!, m.choice);
        return;
      case "hello":
        if (m.v !== PROTOCOL || m.app !== APP_VERSION || (this.join && this.join.room !== m.id)) {
          this.say({ t: "bye", reason: "버전이 다릅니다." });
          // Not a channel that failed: nothing is tried again.
          this.left = true;
          return this.lose(`방장의 기기와 버전이 다릅니다(방장 ${m.app}, 이 기기 ${APP_VERSION}). 두 기기 모두 업데이트하세요.`);
        }
        this.hostName = m.name;
        this.connected = true;
        this.reason = "";
        this.onsocial?.();
        return this.events.changed?.();
      case "seats":
        this.seats = m.seats;
        this.people = m.people;
        this.onsocial?.();
        // Older hosts only sent an updated roster and a notice when a voter left.
        if (this.pending && [this.pending.from, ...this.pending.waiting].some(id => !this.person(id)?.connected)) {
          this.pending = null;
          this.events.settled?.();
        }
        return this.events.changed?.();
      case "change":
        if (!this.online || this.start?.round !== m.round || m.game === this.game) return;
        this.onchangegame?.(m.game);
        // Never apply a different game's messages through the old rules.
        if (this.game !== m.game) {
          this.left = true;
          this.ended = true;
          this.lose("새 게임을 열 수 없습니다.");
        }
        return;
      case "start":
        this.start = m.start;
        this.pending = null;
        this.match = new Match(this.rules, m.start);
        this.events.started?.();
        return this.onsocial?.();
      case "resync": {
        const fresh = !this.start || this.start.round !== m.start.round || this.start.seed !== m.start.seed;
        this.start = m.start;
        const match = fresh || !this.match ? new Match(this.rules, m.start) : this.match;
        match.replay(m.moves, m.settled);
        this.match = match;
        if (fresh) this.events.started?.();
        else this.events.synced?.();
        return this.onsocial?.();
      }
      case "move": {
        if (!this.match || !this.start || m.round !== this.start.round || m.ply < this.match.ply) return;
        // A move missed: the host is asked for the whole list again.
        if (m.ply > this.match.ply) return this.greet();
        const state = this.match.push(m.move, m.seat, m.salt ?? 0, m.settled);
        if (!state) return this.greet();
        return this.events.moved?.(state, this.match.moves[m.ply], m.ply);
      }
      case "refuse":
        return this.events.refused?.(m.text);
      case "shot":
        if (!this.match || !this.start || m.round !== this.start.round || m.ply !== this.match.ply) return;
        return this.events.previewed?.(m.move, m.seat);
      case "request": {
        const waiting = this.seats.filter((s) => s.kind === "person" && s.person !== m.from && this.person(s.person)?.connected).map((s) => s.person!);
        this.pending = { id: m.id, kind: m.kind, from: m.from, waiting };
        if (waiting.includes(this.me)) this.events.asked?.(m);
        else if (m.from !== this.me) this.events.notice?.(`${this.person(m.from)?.name ?? ""} 님이 ${KIND_WORD[m.kind]} 요청했습니다.`);
        else this.events.notice?.(`${KIND_WORD[m.kind]} 요청했습니다. 대답을 기다립니다.`);
        return;
      }
      case "answer":
        if (this.pending && this.pending.id === m.id) {
          if (!m.yes) this.pending = null;
          else this.pending.waiting = this.pending.waiting.filter((w) => w !== m.from);
          if (!this.pending || !this.pending.waiting.length) {
            this.pending = null;
            this.events.settled?.();
          }
        }
        return;
      case "notice":
        return this.events.notice?.(m.text);
      case "bye":
        this.left = true;
        this.ended = !!m.closed;
        this.kicked = !!m.kicked;
        return this.lose(m.reason);
      case "ping":
        if (!m.echo) this.say({ t: "ping", at: m.at, echo: true });
        return;
      // A real-time table's state and pauses go to its session (`live.ts`).
      case "live":
      case "hold":
        return this.onlive?.(m, null);
    }
  }
  /** A real-time table's message to the host (`live.ts`). */
  sendLive(message: LiveMessage) {
    if (this.online) this.say(message);
  }
  get connecting() {
    return !!this.link && !this.connected;
  }
  /** Whether a channel to the host is open. */
  get online() {
    return !!this.link && this.connected;
  }
  /** The host closed the room (rather than the channel failing). */
  get dismissed() {
    return this.left;
  }
  /** The host left and the room is gone: there is nothing to come back to (the user asked). */
  get hostLeft() {
    return this.ended;
  }
  sit(seat: number | null) {
    this.say({ t: "sit", seat });
  }
  setReady(value: boolean) {
    if (this.online && !this.match && this.mySeat !== null) this.say({ t: "ready", value });
  }
  private nextSend = 0;
  react(choice: number) {
    if (!this.online || !validReaction(choice) || Date.now() < this.nextSend) return false;
    this.nextSend = Date.now() + reactionDelay;
    this.say({ t: "react", choice, from: this.me });
    return true;
  }
  /**
   * Sends a move of mine to the host, once it is seen to be mine and legal here: null, or why it may not be made. It
   * is played here only when the host tells it back, with the salt of its chance.
   */
  play(move: Move): string | null {
    if (!this.online) return "방장과 연결되어 있지 않습니다.";
    if (!this.match || !this.start) return "게임이 시작되지 않았습니다.";
    const seat = this.mySeat;
    if (seat === null) return "구경하는 중입니다.";
    const tried = this.match.try(move, seat, false);
    if ("text" in tried) return tried.text;
    this.say({ t: "move", round: this.start.round, ply: this.match.ply, move, seat });
    return null;
  }
  /** My shot as it is being made (`live`), sent to the host for everyone else to watch. */
  preview(move: Move) {
    if (!this.online || !this.match || !this.start || this.match.toMove !== this.mySeat) return;
    this.say({ t: "shot", round: this.start.round, ply: this.match.ply, move, seat: this.mySeat! });
  }
  request(kind: Request): string | null {
    if (!this.online) return "방장과 연결되어 있지 않습니다.";
    if (this.pending) return "다른 요청에 대한 대답을 기다리는 중입니다.";
    const seat = this.mySeat;
    if (seat === null) return "자리에 앉은 사람만 요청할 수 있습니다.";
    if (kind === "undo" && this.match?.undoFor(seat) == null) return "아직 무를 수가 없습니다.";
    this.say({ t: "request", id: 0, kind, from: this.me });
    return null;
  }
  answer(id: number, yes: boolean) {
    this.say({ t: "answer", id, yes, from: this.me });
    if (!yes) this.pending = null;
  }
  leave() {
    if (this.transferring) return;
    this.onrelease?.();
    OPEN.delete(this);
    letGo(this);
    this.quit = true;
    this.onsocialclose?.();
    this.stopRedial();
    if (this.link) {
      this.say({ t: "bye", reason: `${this.name} 님이 나갔습니다.` });
      this.link.onclose = null;
      this.link.onmessage = null;
      this.link.close();
      this.link = null;
    }
    this.connected = false;
    if (this.timer) clearInterval(this.timer);
  }
}

/** Two ends of a channel in memory, each message delivered a moment later (as a data channel would): for tests. */
export function memoryLinks(): [Link, Link] {
  const make = (): Link & { other?: Link; open: boolean } => ({
    open: true,
    onmessage: null,
    onclose: null,
    send(text: string) {
      if (!this.open) throw new Error("closed");
      const other = this.other as Link & { open: boolean };
      queueMicrotask(() => other.open && other.onmessage?.(text));
    },
    close() {
      if (!this.open) return;
      this.open = false;
      const other = this.other as Link & { open: boolean };
      queueMicrotask(() => {
        if (!other.open) return;
        other.open = false;
        other.onclose?.();
      });
    },
  });
  const a = make(),
    b = make();
  a.other = b;
  b.other = a;
  return [a, b];
}
