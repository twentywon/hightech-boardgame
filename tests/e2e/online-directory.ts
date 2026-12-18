import type { Page, WebSocketRoute } from "@playwright/test";

/** Only the signalling endpoint is local. SDP, ICE, encryption and the game channel use Chromium itself.
 * Set PW_PEER_PORT to run against an actual local instance of the peer package instead of the wire fixture. */
export class OnlineDirectory {
  private clients = new Map<string, WebSocketRoute>();

  async attach(page: Page) {
    const port = Number(process.env.PW_PEER_PORT) || 0;
    if (!port) await page.routeWebSocket("wss://0.peerjs.com/**", (socket) => {
      const src = new URL(socket.url()).searchParams.get("id")!;
      if (this.clients.has(src)) return socket.send(JSON.stringify({ type: "ID-TAKEN" }));
      this.clients.set(src, socket);
      socket.onClose(() => { this.clients.delete(src); });
      socket.onMessage((data) => {
        const message = JSON.parse(data.toString());
        if (message.type === "HEARTBEAT") return;
        const target = this.clients.get(message.dst);
        if (target) target.send(JSON.stringify({ ...message, src }));
        else socket.send(JSON.stringify({ type: "EXPIRE", src: message.dst }));
      });
      setTimeout(() => socket.send(JSON.stringify({ type: "OPEN" })), 15);
    });

    await page.evaluate((port) => {
      const state = { servers: [] as RTCIceServer[], sockets: [] as WebSocket[], data: [] as RTCDataChannel[] };
      Object.assign(window, { peerCheck: state });
      window.WebSocket = class extends WebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          const address = new URL(url);
          if (address.hostname !== "0.peerjs.com" || address.protocol !== "wss:" || address.pathname !== "/peerjs") throw Error("Unexpected signalling endpoint");
          super(port ? `ws://127.0.0.1:${port}${address.pathname}${address.search}` : url, protocols);
          state.sockets.push(this);
        }
      };
      window.RTCPeerConnection = class extends RTCPeerConnection {
        constructor(config?: RTCConfiguration) {
          super(config);
          state.servers.push(...(config?.iceServers ?? []));
        }
        override createDataChannel(label: string, opts?: RTCDataChannelInit) {
          const channel = super.createDataChannel(label, opts);
          state.data.push(channel);
          return channel;
        }
      };
    }, port);
  }

  async status(page: Page) {
    return page.evaluate(() => {
      const { servers, sockets, data } = (window as unknown as {
        peerCheck: { servers: RTCIceServer[]; sockets: WebSocket[]; data: RTCDataChannel[] };
      }).peerCheck;
      return {
        servers: servers.flatMap((server) => server.urls),
        sockets: sockets.length,
        active: sockets.filter((s) => s.readyState === 1).length,
        channels: data.filter((ch) => ch.readyState === "open").length,
      };
    });
  }
  async drop(page: Page) {
    await page.evaluate(() => {
      const { data } = (window as unknown as { peerCheck: { data: RTCDataChannel[] } }).peerCheck;
      data[data.length - 1].close();
    });
  }
}
