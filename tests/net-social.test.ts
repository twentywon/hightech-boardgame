import { afterEach, expect, test, vi } from "vitest";
import { tictactoe } from "../src/games/tictactoe/rules";
import { pointRules } from "../src/net/points";
import { APP_VERSION, decode, encode, PROTOCOL, type SeatInfo } from "../src/net/protocol";
import { GuestRoom, HostRoom, memoryLinks } from "../src/net/room";
import { reactionDelay, reactions } from "../src/net/social";
import { shareRoomCode } from "../src/ui/net-pin";

const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const group = async () => {
  const setup = { game: "tic-tac-toe", title: "틱택토" };
  const seats: SeatInfo[] = ["X", "O"].map(label => ({ label, color: "#333", kind: "open", person: null, kinds: [] }));
  const rules = pointRules(tictactoe, {});
  const host = new HostRoom({ ...setup, seats, name: "주인", badge: "crown", variant: "", options: {}, quiet: true }, rules, "host");
  const guest = new GuestRoom({ ...setup, name: "손님", badge: "compass" }, rules, "guest");
  const [local, remote] = memoryLinks();
  host.connect(local);
  guest.connect(remote);
  await settle();
  return { host, guest, local, remote, close() { guest.leave(); host.leave(); } };
};
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the host accepts only seated guests' readiness, resets it on seat change, and shares only badge IDs", async () => {
  vi.useFakeTimers();
  const { host, guest, remote, close } = await group();
  try {
    expect(guest.person("host")?.badge).toBe("crown");
    expect(host.person("guest")?.badge).toBe("compass");
    guest.setReady(true);
    await settle();
    expect(host.person("guest")?.ready).toBe(true);
    expect(guest.person("guest")?.ready).toBe(true);
    guest.setReady(false);
    await settle();
    expect(host.person("guest")?.ready).toBe(false);
    vi.advanceTimersByTime(500);
    guest.setReady(true);
    guest.sit(null);
    await settle();
    expect(host.person("guest")?.ready).toBe(false);
    vi.advanceTimersByTime(500);
    remote.send(encode({ t: "ready", value: true }));
    await settle();
    expect(host.person("guest")?.ready).toBe(false);
    guest.sit(1);
    await settle();
    expect(host.startProblem()).toBeNull();
    host.begin();
    remote.send(encode({ t: "ready", value: true }));
    await settle();
    expect(host.person("guest")?.ready).toBe(false);
  } finally { close(); }
});

test("quick reactions use channel identity, are rate-limited and stay separate from game moves", async () => {
  vi.useFakeTimers();
  const { host, guest, remote, close } = await group();
  try {
    const received = vi.fn(), echoed = vi.fn();
    host.onchat = received;
    guest.onchat = echoed;
    remote.send(encode({ t: "react", from: host.me, choice: 2 }));
    remote.send(encode({ t: "react", from: host.me, choice: 3 }));
    await settle();
    expect(received).toHaveBeenCalledExactlyOnceWith(host.person("guest"), 2);
    expect(echoed).toHaveBeenCalledExactlyOnceWith(guest.person("guest"), 2);
    host.begin();
    await settle();
    expect(host.react(4)).toBe(true);
    expect(host.react(3)).toBe(false);
    expect(guest.react(99)).toBe(false);
    vi.advanceTimersByTime(reactionDelay);
    expect(guest.react(5)).toBe(true);
    expect(guest.react(1)).toBe(false);
    await settle();
    expect(echoed).toHaveBeenCalledWith(guest.person("host"), 4);
    expect(received).toHaveBeenLastCalledWith(host.person("guest"), 5);
    expect(host.match?.moves).toHaveLength(0);
    expect(guest.match?.moves).toHaveLength(0);
  } finally { close(); }
});

test("invalid reaction IDs, ready flags and badge markup are rejected", () => {
  const read = (value: object) => decode(JSON.stringify({ v: PROTOCOL, ...value }));
  for (const choice of [-1, .5, reactions.length, "hello"]) expect(read({ t: "react", from: "me", choice })).toBeNull();
  expect(read({ t: "ready", value: 1 })).toBeNull();
  expect(read({ t: "hello", app: APP_VERSION, role: "guest", game: "g", title: "t", name: "n", id: "i", badge: "<svg/>" })).toBeNull();
  expect(read({ t: "seats", seats: [], people: [{ id: "i", name: "n", host: true, connected: true, badge: "a".repeat(17) }] })).toBeNull();
});

test("the countdown tracks real retry delays and stops when the guest leaves", async () => {
  vi.useFakeTimers();
  const { host, guest, local, close } = await group();
  try {
    host.begin();
    await settle();
    guest.redial = vi.fn(async () => { throw Error("offline"); });
    local.close();
    await settle();
    expect(guest.retrySeconds).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(guest.redial).toHaveBeenCalledOnce();
    expect(guest.retrySeconds).toBe(3);
    await vi.advanceTimersByTimeAsync(1000);
    expect(guest.retrySeconds).toBe(2);
    guest.leave();
    expect(guest.retrySeconds).toBe(0);
    await vi.advanceTimersByTimeAsync(4000);
    expect(guest.redial).toHaveBeenCalledOnce();
  } finally { close(); }
});

test("share preserves leading zeros and does not copy when a person cancels sharing", async () => {
  const text = (textContent: string) => ({ textContent }) as HTMLElement;
  const code = vi.fn(), share = vi.fn(), writeText = vi.fn();
  vi.stubGlobal("window", { wtgShare: { code } });
  vi.stubGlobal("navigator", { share, clipboard: { writeText } });
  await shareRoomCode(text("007"));
  await shareRoomCode(text("0071"));
  expect(code).toHaveBeenCalledExactlyOnceWith("0071");
  expect(share).not.toHaveBeenCalled();
  vi.stubGlobal("window", {});
  await shareRoomCode(text("0071"));
  expect(share).toHaveBeenCalledWith({ text: "World Table Games 초대 코드 0071" });
  share.mockRejectedValueOnce(new DOMException("cancel", "AbortError"));
  await shareRoomCode(text("0071"));
  expect(writeText).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  expect(await shareRoomCode(text("0071"))).toContain("복사");
  expect(writeText).toHaveBeenCalledExactlyOnceWith("0071");
});
