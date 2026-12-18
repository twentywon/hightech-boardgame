import type { Link } from "./room";

export const webrtcAvailable = () => typeof RTCPeerConnection !== "undefined";

/** A data channel as a `Link`, with a promise for its opening. */
export class PeerLink implements Link {
  admission?: Link["admission"];
  onclose: (() => void) | null = null;
  private listener: ((text: string) => void) | null = null;
  /** Messages that came before anyone listened (the other side may open and speak first): kept, then handed on. */
  private early: string[] = [];
  get onmessage() {
    return this.listener;
  }
  set onmessage(fn: ((text: string) => void) | null) {
    this.listener = fn;
    while (fn && this.listener === fn && this.early.length) fn(this.early.shift()!);
  }
  private channel: RTCDataChannel | null = null;
  private done = false;
  readonly opened: Promise<void>;
  private resolve!: () => void;
  private reject!: (error: Error) => void;
  constructor(readonly pc: RTCPeerConnection) {
    this.opened = new Promise((resolve, reject) => {
      this.resolve = resolve;
      this.reject = reject;
    });
    // The opening's failure is told by `opened`; nobody need wait on it for the page to stay quiet.
    this.opened.catch(() => {});
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") this.end();
    });
  }
  bind(channel: RTCDataChannel) {
    this.channel = channel;
    channel.onopen = () => this.resolve();
    channel.onmessage = (e) => {
      if (typeof e.data !== "string") return;
      if (this.listener) this.listener(e.data);
      else if (this.early.length < 64) this.early.push(e.data);
    };
    channel.onclose = () => this.end();
    if (channel.readyState === "open") this.resolve();
  }
  get open() {
    return this.channel?.readyState === "open";
  }
  send(text: string) {
    if (!this.channel || this.channel.readyState !== "open") throw new Error("closed");
    this.channel.send(text);
  }
  private end() {
    if (this.done) return;
    this.done = true;
    this.reject(new Error("closed"));
    this.pc.close();
    this.onclose?.();
  }
  close() {
    this.done = true;
    this.reject(new Error("closed"));
    try {
      this.channel?.close();
      this.pc.close();
    } catch {
      // Already gone.
    }
  }
}
