import { expect, type Page, type WebSocketRoute } from "@playwright/test";

/** Only the signalling endpoint is local. SDP, ICE, encryption and the game channel use Chromium itself.
 * Set PW_PEER_PORT to run against an actual local instance of the peer package instead of the wire fixture. */
export class OnlineDirectory {
  private clients = new Map<string, WebSocketRoute>();

  async attach(page: Page) {
    // Allow an isolated WebRTC engine in test environments with no browser ICE routes.
    if (process.env.PW_RTC_ADAPTER) {
      const { installRTC } = await import(process.env.PW_RTC_ADAPTER);
      await installRTC(page);
    }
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
      const state = { offline: false, servers: [] as RTCIceServer[], sockets: [] as WebSocket[], data: [] as RTCDataChannel[] };
      Object.assign(window, { peerCheck: state });
      window.WebSocket = class extends WebSocket {
        constructor(url: string | URL, protocols?: string | string[]) {
          if (state.offline) throw Error("Simulated interruption");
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
  async offline(page: Page, offline: boolean) {
    await page.evaluate((value) => {
      (window as unknown as { peerCheck: { offline: boolean } }).peerCheck.offline = value;
    }, offline);
    if (offline) await this.drop(page);
  }

  async drop(page: Page) {
    await page.evaluate(() => {
      const { data } = (window as unknown as { peerCheck: { data: RTCDataChannel[] } }).peerCheck;
      data[data.length - 1].close();
    });
  }
}

export const server = new OnlineDirectory();

export async function roomPin(host: Page) {
  const digits = host.locator("#net-room-code");
  await expect(digits).toHaveText(/^\d{4}$/, { timeout: 15000 });
  return digits.innerText();
}

export async function profile(page: Page, name: string) {
  await page.locator("#personal").click();
  await page.locator("#personal-name").fill(name);
  await page.locator(".pref-close").click();
}

/** Only the collection accepts a new invitation. The host determines the game and its settings. */
export async function joinWindow(page: Page, name: string) {
  await profile(page, name);
  await page.locator("#join-room").click();
  const dialog = page.locator("dialog.net-join[open]");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#net-name")).toHaveCount(0);
}

export async function joinWithPin(host: Page, guest: Page) {
  await guest.locator("#net-pin").fill(await roomPin(host));
  await expect(guest.locator("dialog.net-lobby[open] :is(.net-seats,.net-camps)")).toBeVisible({ timeout: 30000 });
  await expect(host.locator(".net-request, [data-accept], [data-refuse]")).toHaveCount(0);
}
