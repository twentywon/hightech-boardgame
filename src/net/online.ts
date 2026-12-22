import { cleanName, MOST_PEOPLE, personId, type HostRoom, type Link } from "./room";
import { APP_VERSION, PROTOCOL } from "./protocol";
import { dial, DIRECT_ERROR, listen, NO_ROOM, SERVICE_ERROR } from "./rendezvous";
import { newPin, PinAttempts, PIN_WAIT } from "./pin";
import { webrtcAvailable, type PeerLink } from "./peer";

export const onlineAvailable = () => webrtcAvailable() && typeof WebSocket !== "undefined";
const attempts = new PinAttempts();
const CLOSED = "게임이 시작됐거나 방이 가득 찼습니다.";
const VERSION = "두 기기 모두 최신 버전으로 업데이트해 주세요.";
const WAIT = "연결 시간이 지났습니다. 다시 시도해 주세요.";
const HANDSHAKE_MS = 6000;

function read(text: string): Record<string, unknown> | null {
  if (text.length > 768) return null;
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object") return value;
  } catch { /* Invalid control message. */ }
  return null;
}

/** Invitation lifetime follows the room, including after the lobby window goes away. */
export class OnlineHost<S> {
  private token = personId() + personId();
  private pin = newPin();
  private disconnect?: () => void;
  private retry?: ReturnType<typeof setTimeout>;
  private negotiating = new Set<() => void>();
  private reserved = false;
  issue = "";
  retryAt = 0;
  constructor(private room: HostRoom<S>, private changed: () => void) {
    room.invitePin = ""; // Block new arrivals until the directory confirms our code.
    room.onstate = () => {
      if (room.left) {
        clearTimeout(this.retry);
        this.disconnect?.();
        for (const cancel of this.negotiating) cancel();
        room.onstate = null;
      } else if (room.match) {
        this.changed = () => {};
      }
    };
  }
  get code() {
    return !this.room.left && !this.room.match && !this.issue ? this.room.invitePin ?? "" : "";
  }
  /** The same invitation now belongs to the next game's lobby. */
  watch(render: () => void) {
    this.changed = render;
  }
  start(tries = 0) {
    if (this.room.left) return;
    clearTimeout(this.retry);
    this.disconnect?.();
    this.issue = "";
    this.retryAt = 0;
    const failed = (taken: boolean) => {
      if (this.room.left) return;
      if (!this.reserved && taken && tries < 8) {
        this.pin = newPin();
        this.retry = setTimeout(() => this.start(tries + 1), 150);
        return;
      }
      const reconnect = this.reserved && tries < 40;
      this.issue = reconnect ? "초대 서비스에 다시 연결하고 있습니다." : SERVICE_ERROR;
      if (reconnect) {
        const delay = 3000;
        this.retryAt = Date.now() + delay;
        this.retry = setTimeout(() => this.start(tries + 1), delay);
      }
      this.changed();
    };
    try {
      this.disconnect = listen(this.pin, this.token, () => {
        this.reserved = true;
        this.room.invitePin = this.pin;
        this.issue = "";
        tries = 0;
        this.changed();
      }, (link) => this.handshake(link), failed);
    } catch { failed(false); }
  }

  /** Identify the table over WebRTC. HostRoom checks the PIN or return ticket before seating anyone. */
  private handshake(link: PeerLink) {
    const room = this.room;
    if (room.left || this.negotiating.size >= 8) return link.close();
    const release = () => {
      clearTimeout(timer);
      this.negotiating.delete(cancel);
      link.onmessage = link.onclose = null;
    };
    const cancel = () => { release(); link.close(); };
    const refuse = (reason: string) => {
      release();
      try { link.send(JSON.stringify({ reason })); } catch { return link.close(); }
      setTimeout(() => link.close(), 200);
    };
    const timer = setTimeout(cancel, HANDSHAKE_MS);
    this.negotiating.add(cancel);
    link.onclose = cancel;
    link.onmessage = (text) => {
      const hello = read(text);
      if (!hello || typeof hello.id !== "string" || !/^[a-z0-9]{14}$/.test(hello.id) || typeof hello.name !== "string") return cancel();
      if (hello.app !== APP_VERSION || hello.v !== PROTOCOL) return refuse(VERSION);
      if (hello.game && hello.game !== room.game) return refuse("다른 게임의 방입니다. 첫 화면의 참가하기에서 코드를 입력하세요.");
      const id = hello.id, name = cleanName(hello.name), resume = hello.resume === true;
      if (id === room.me || !room.invitePin) return refuse(NO_ROOM);
      if (resume) {
        if (!room.person(id)) return refuse(NO_ROOM);
      } else if (room.match || room.people.length >= MOST_PEOPLE || room.person(id)) {
        return refuse(CLOSED);
      }
      release();
      link.admission = { id, name, resume };
      try {
        link.send(JSON.stringify({ room: room.me, game: room.game, app: APP_VERSION, v: PROTOCOL }));
        room.connect(link);
      } catch { link.close(); }
    };
  }
}

export interface OnlineJoin {
  game: string;
  id: string;
  name: string;
  room: string;
  pin: string;
  link: Link;
  redial(game?: string): Promise<Link>;
}

/** Adapt a new or returning channel to the existing guest and its ticket. */
async function request(pin: string, name: string, id: string, game?: string, room?: string, signal?: AbortSignal) {
  const link = await dial(pin, signal);
  return new Promise<{ room: string; game: string; link: Link }>((resolve, reject) => {
    const clear = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      link.onmessage = link.onclose = null;
    };
    const fail = (reason: string) => { clear(); link.close(); reject(new Error(reason)); };
    const abort = () => fail("참가를 취소했습니다.");
    const timer = setTimeout(() => fail(WAIT), HANDSHAKE_MS);
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
    link.onclose = () => fail(DIRECT_ERROR);
    try {
      link.send(JSON.stringify({ v: PROTOCOL, app: APP_VERSION, id, name, game, resume: !!room }));
    } catch { return fail(DIRECT_ERROR); }
    link.onmessage = (text) => {
      const answer = read(text);
      if (typeof answer?.reason === "string") return fail(answer.reason.slice(0, 96));
      if (answer?.v !== PROTOCOL || answer.app !== APP_VERSION) return fail(VERSION);
      if (typeof answer.room !== "string" || !/^[a-z0-9]{14}$/.test(answer.room) || (room && room !== answer.room) ||
          typeof answer.game !== "string" || (game && answer.game !== game)) return fail(NO_ROOM);
      clear();
      resolve({ link, room: answer.room, game: answer.game });
    };
  });
}

export async function joinOnline(pin: string, name: string, signal: AbortSignal, game?: string, id = personId()): Promise<OnlineJoin> {
  if (!/^[0-9]{4}$/.test(pin)) throw new Error("숫자 4자리를 입력해 주세요.");
  if (attempts.blocked()) throw new Error(PIN_WAIT);
  name = cleanName(name);
  try {
    const joined = await request(pin, name, id, game, undefined, signal);
    const { room, game: chosen } = joined;
    attempts.clear();
    return {
      ...joined, id, name, pin,
      redial: async (current = chosen) => (await request(pin, name, id, current, room)).link,
    };
  } catch (error) {
    if (!signal.aborted && error instanceof Error && error.message === NO_ROOM) attempts.fail();
    throw error;
  }
}
