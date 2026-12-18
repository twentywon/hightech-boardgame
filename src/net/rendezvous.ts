import { PeerLink } from "./peer";
import { personId } from "./room";

/**
 * PeerServer's public, account-free signalling protocol. Only SDP and ICE go
 * through the socket. No TURN, credentials, metered relay or backend fallback.
 * The installed game and the offline/LAN paths never open this socket.
 */
const SERVER = "wss://0.peerjs.com/peerjs";
export const directOnly: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun.cloudflare.com:3478" }],
};
export const roomAddress = (pin: string) => `wtg-online-v1-${pin}`;
const guestAddress = () => "wtg-guest-" + personId();
export const SERVICE_ERROR = "무료 연결 서비스에 접속할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.";
export const DIRECT_ERROR = "두 기기를 직접 연결할 수 없습니다. 다른 와이파이나 모바일 데이터로 시도해 주세요.";
export const NO_ROOM = "온라인 방을 찾지 못했습니다. 방장의 코드와 연결 방식을 확인해 주세요.";

interface Payload {
  type: "data";
  connectionId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
interface Signal {
  type: string;
  src: string;
  payload?: Payload;
}

/** The heartbeat keeps the room id reserved. Dropping this socket never drops established channels. */
class Directory {
  private socket: WebSocket;
  private heartbeat?: ReturnType<typeof setInterval>;
  private deadline: ReturnType<typeof setTimeout>;
  constructor(id: string, token: string, opened: () => void, receive: (m: Signal) => void, lost: (taken: boolean) => void) {
    const query = new URLSearchParams({ key: "peerjs", id, token, version: "1.5.5" });
    const socket = this.socket = new WebSocket(`${SERVER}?${query}`);
    const fail = (taken = false) => {
      this.close();
      lost(taken);
    };
    this.deadline = setTimeout(fail, 10000);
    socket.onclose = socket.onerror = () => fail();
    socket.onmessage = ({ data }) => {
      if (typeof data !== "string" || data.length > 65536) return;
      let m: Signal;
      try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m.type !== "string") return;
      if (m.type === "ID-TAKEN" || m.type === "ERROR") return fail(m.type === "ID-TAKEN");
      if (m.type === "OPEN" && !this.heartbeat) {
        clearTimeout(this.deadline);
        this.heartbeat = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"HEARTBEAT"}');
        }, 5000);
        opened();
      } else if (this.heartbeat && typeof m.src === "string") receive(m);
    };
  }
  send(type: string, dst: string, payload: Payload) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify({ type, dst, payload }));
  }
  close() {
    clearTimeout(this.deadline);
    clearInterval(this.heartbeat);
    this.socket.onclose = this.socket.onerror = this.socket.onmessage = null;
    this.socket.close();
  }
}

/** Trickle ICE so a slow or blocked STUN server doesn't delay a usable route. */
class Handshake {
  private pc = new RTCPeerConnection(directOnly);
  readonly link = new PeerLink(this.pc);
  private queued: RTCIceCandidateInit[] = [];
  private received = 0;
  private remoteSet = false;
  private timer = setTimeout(() => this.stop(), 16500);

  constructor(private directory: Directory, private remote: string, readonly id: string) {
    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) directory.send("CANDIDATE", remote, { type: "data", connectionId: id, candidate: candidate.toJSON() });
    };
    this.pc.ondatachannel = ({ channel }) => {
      if (this.link.open || channel.label !== "wtg") channel.close();
      else this.link.bind(channel);
    };
    const settled = () => {
      clearTimeout(this.timer);
      this.pc.onicecandidate = null;
      this.pc.ondatachannel = null;
    };
    this.link.opened.then(settled, () => { settled(); this.link.close(); });
  }
  private async local(answer: boolean) {
    const sdp = answer ? await this.pc.createAnswer() : await this.pc.createOffer();
    await this.pc.setLocalDescription(sdp);
    const payload = { type: "data" as const, connectionId: this.id, sdp, label: "wtg", reliable: true, serialization: "none" };
    this.directory.send(answer ? "ANSWER" : "OFFER", this.remote, payload);
  }
  offer() {
    this.link.bind(this.pc.createDataChannel("wtg", { ordered: true }));
    void this.local(false).catch(() => this.stop());
  }
  async describe(sdp: RTCSessionDescriptionInit) {
    try {
      await this.pc.setRemoteDescription(sdp);
      this.remoteSet = true;
      for (const candidate of this.queued) this.add(candidate);
      this.queued = [];
      if (sdp.type === "offer") await this.local(true);
    } catch { this.stop(); }
  }
  candidate(c: RTCIceCandidateInit) {
    if (++this.received > 64 || typeof c.candidate !== "string" || c.candidate.length > 2048) return;
    if (this.remoteSet) this.add(c);
    else this.queued.push(c);
  }
  private add(c: RTCIceCandidateInit) {
    void this.pc.addIceCandidate(c).catch(() => {}); // Other interfaces can still work.
  }
  stop() {
    this.link.close();
  }
}

/** While listening, at most eight simultaneous negotiations. Hand over an open link exactly once. */
export function listen(pin: string, token: string, ready: () => void, incoming: (link: PeerLink) => void, lost: (taken: boolean) => void) {
  const calls = new Map<string, Handshake>();
  const stop = () => {
    directory.close();
    for (const call of calls.values()) call.stop();
    calls.clear();
  };
  const directory = new Directory(roomAddress(pin), token, ready, ({ type, src, payload }) => {
    if (!/^wtg-guest-[a-z0-9]{14}$/.test(src) || !payload || !/^[a-z0-9]{14}$/.test(payload.connectionId)) return;
    const call = calls.get(src);
    if (type === "OFFER" && payload.sdp?.type === "offer" && !call && calls.size < 8) {
      const next = new Handshake(directory, src, payload.connectionId);
      calls.set(src, next);
      next.link.opened.then(() => {
        if (calls.delete(src)) incoming(next.link);
      }, () => calls.delete(src));
      void next.describe(payload.sdp);
    } else if (type === "CANDIDATE" && call?.id === payload.connectionId && payload.candidate) {
      call.candidate(payload.candidate);
    }
  }, (taken) => { stop(); lost(taken); });
  return stop;
}

/** The guest needs no signalling socket after opening the encrypted data channel. */
export function dial(pin: string, signal?: AbortSignal): Promise<PeerLink> {
  return new Promise((resolve, reject) => {
    let call: Handshake | undefined, done = false;
    const host = roomAddress(pin);
    const abort = () => finish("취소했습니다.");
    const finish = (reason?: string) => {
      if (done) return;
      done = true;
      signal?.removeEventListener("abort", abort);
      directory.close();
      if (reason || !call) {
        call?.stop();
        reject(new Error(reason || DIRECT_ERROR));
      } else resolve(call.link);
    };
    const directory = new Directory(guestAddress(), personId() + personId(), () => {
      try {
        call = new Handshake(directory, host, personId());
        call.link.opened.then(() => finish(), () => finish(DIRECT_ERROR));
        call.offer();
      } catch { finish(DIRECT_ERROR); }
    }, ({ type, src, payload }) => {
      if (src !== host || !call) return;
      if (type === "EXPIRE" || type === "LEAVE") return finish(NO_ROOM);
      if (payload?.connectionId !== call.id) return;
      if (type === "ANSWER" && payload.sdp?.type === "answer") void call.describe(payload.sdp);
      if (type === "CANDIDATE" && payload.candidate) call.candidate(payload.candidate);
    }, () => finish(SERVICE_ERROR));
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}
