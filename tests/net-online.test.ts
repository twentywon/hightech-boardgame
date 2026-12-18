import { afterEach, describe, expect, test, vi } from "vitest";
import { OnlineHost, joinOnline } from "../src/net/online";
import { directOnly, dial, listen, NO_ROOM, roomAddress } from "../src/net/rendezvous";
import { GuestRoom, HostRoom, memoryLinks, personId } from "../src/net/room";
import type { PeerLink } from "../src/net/peer";
import { pointRules } from "../src/net/points";
import { tictactoe } from "../src/games/tictactoe/rules";
import type { PointGame } from "../src/games/points/types";

vi.mock("../src/net/rendezvous", async (original) => ({
  ...await original<typeof import("../src/net/rendezvous")>(),
  listen: vi.fn(), dial: vi.fn(),
}));
const rules = pointRules(tictactoe as PointGame<ReturnType<typeof tictactoe.create>>, {});
const game = { game: "tic-tac-toe", title: "틱택토", quiet: true };
const signal = () => new AbortController().signal;
const settle = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function setup(collision = false) {
  const host = new HostRoom({ ...game, name: "방장", variant: "classic", options: {}, seats: ["X", "O"].map((label) =>
    ({ label, color: "#123", kind: "open", person: null, kinds: ["computer"] })) }, rules);
  const service = new OnlineHost(host, vi.fn());
  const leave = vi.fn();
  vi.mocked(listen).mockImplementation((pin, _token, ready, accept, lost) => {
    if (collision) {
      collision = false;
      lost(true);
    } else {
      ready();
      vi.mocked(dial).mockImplementation(async (code) => {
        if (code !== pin) throw new Error(NO_ROOM);
        const [host, guest] = memoryLinks();
        accept(host as PeerLink);
        return guest as PeerLink;
      });
    }
    return leave;
  });
  service.start();
  return { host, service, leave };
}
afterEach(() => { vi.useRealTimers(); vi.resetAllMocks(); });

describe("four-digit online multiplayer", () => {
  test("only STUN, scoped codes with leading zeroes, reissue an occupied number", async () => {
    expect(roomAddress("0012")).toMatch(/-0012$/);
    expect(directOnly.iceServers!.length).toBeGreaterThan(0);
    for (const server of directOnly.iceServers!) expect(server).toEqual({ urls: expect.stringMatching(/^stun:/) });
    vi.useFakeTimers();
    const { host, service, leave } = setup(true);
    expect(service.code).toBe("");
    await vi.advanceTimersByTimeAsync(200);
    expect(listen).toHaveBeenCalledTimes(2);
    expect(service.code).toMatch(/^\d{4}$/);
    host.leave();
    expect(leave).toHaveBeenCalled();
  });
  test("rejects unknown codes and wrong games, cleans up cancellations, declines and expired requests", async () => {
    vi.useFakeTimers();
    const { host, service } = setup();
    const pin = service.code!;
    await expect(joinOnline("123", "나", signal(), vi.fn())).rejects.toThrow("4자리");
    await expect(joinOnline(pin === "0000" ? "1111" : "0000", "나", signal(), vi.fn())).rejects.toThrow(NO_ROOM);
    await expect(joinOnline(pin, "나", signal(), vi.fn(), "chess")).rejects.toThrow("다른 게임");
    const cancel = new AbortController();
    const abort = joinOnline(pin, "민수", cancel.signal, vi.fn());
    await settle();
    expect(service.waiting.size).toBe(1);
    cancel.abort();
    await expect(abort).rejects.toThrow("취소");
    await settle();
    expect(service.waiting.size).toBe(0);
    const declined = joinOnline(pin, "민수", signal(), vi.fn());
    await settle();
    [...service.waiting.values()][0].decide(false);
    await expect(declined).rejects.toThrow("거절");
    const expired = expect(joinOnline(pin, "시간", signal(), vi.fn())).rejects.toThrow("시간");
    await vi.advanceTimersByTimeAsync(46000);
    await expired;
    expect(service.waiting.size).toBe(0);
    expect(host.people).toHaveLength(1);
    host.leave();
  });
  test("a correct code without an approved channel cannot admit a guest", async () => {
    const { service, host } = setup();
    const guest = new GuestRoom({ ...game, name: "민수" }, rules);
    const [a, b] = memoryLinks();
    host.connect(a);
    guest.usePin(host.me, service.code);
    guest.connect(b);
    await settle();
    expect(guest.reason).toContain("수락");
    expect(host.guests).toBe(0);
    guest.leave();
    host.leave();
  });
  test("approval is bound to the requested name and identity", async () => {
    const { service, host } = setup();
    const id = personId(), pin = service.code!;
    const pending = joinOnline(pin, "민수", signal(), vi.fn(), undefined, id);
    await settle();
    service.waiting.get(id)!.decide(true);
    const target = await pending;
    const guest = new GuestRoom({ ...game, name: "다른 사람" }, rules, id);
    guest.usePin(target.room, pin);
    guest.connect(target.link);
    await settle();
    expect(host.guests).toBe(0);
    expect(guest.reason).toContain("참가자 정보");
    guest.leave();
    host.leave();
  });
  test.each(["leave", "drop", "early close"])("pre-game %s releases the guest without redialling", async (end) => {
    const { service, host } = setup();
    const pin = service.code!;
    const pending = joinOnline(pin, "민수", signal(), vi.fn());
    await settle();
    const request = [...service.waiting.values()][0];
    request.decide(true);
    const target = await pending;
    const guest = new GuestRoom({ ...game, name: target.name }, rules, target.id);
    guest.usePin(target.room, pin);
    const lost = vi.fn();
    guest.events = { lost };
    guest.redial = vi.fn(target.redial);
    if (end === "early close") {
      host.leave();
      await settle();
    }
    guest.connect(target.link);
    await settle();
    if (end !== "early close") {
      expect(guest.online).toBe(true);
      expect(guest.match).toBeNull();
      if (end === "leave") host.leave();
      else target.link.onclose?.();
      await settle();
    }
    expect(lost).toHaveBeenCalledTimes(1);
    expect(guest.hostLeft).toBe(end === "leave");
    expect(guest.redialing).toBe(false);
    expect(guest.online).toBe(false);
    expect(guest.connecting).toBe(false);
    guest.leave();
    host.leave();
  });
  test.each([false, true])("host removes only the chosen guest, started=%s", async (started) => {
    const { host, service } = setup();
    const pin = service.code!;
    async function enter(name: string) {
      const pending = joinOnline(pin, name, signal(), vi.fn());
      await settle();
      [...service.waiting.values()][0].decide(true);
      const target = await pending;
      const guest = new GuestRoom({ ...game, name }, rules, target.id);
      guest.usePin(target.room, pin);
      guest.redial = vi.fn(target.redial);
      guest.connect(target.link);
      await settle();
      return { guest, target };
    }
    const { guest, target } = await enter("손님");
    const other = await enter("관전");
    if (started) { host.begin(); await settle(); }
    expect(host.kick(host.me)).toBe(false);
    expect(host.kick(guest.me)).toBe(true);
    expect(host.kick(guest.me)).toBe(false);
    await settle();
    expect(guest.kicked).toBe(true);
    expect(guest.online).toBe(false);
    expect(guest.redialing).toBe(false);
    expect(guest.redial).not.toHaveBeenCalled();
    expect(host.seats[1].kind).toBe(started ? "computer" : "open");
    expect(other.guest.seats[1].kind).toBe(host.seats[1].kind);
    expect(other.guest.online).toBe(true);
    expect(host.guests).toBe(1);
    expect(host.left).toBe(false);
    await expect(target.redial()).rejects.toThrow(NO_ROOM);
    guest.leave();
    other.guest.leave();
    host.leave();
  });
  test("host approval, game lock, and return only with the original ticket", async () => {
    const { service, host } = setup();
    const guest = new GuestRoom({ ...game, name: "민수" }, rules);
    const pin = service.code!;
    const pending = joinOnline(pin, guest.name, signal(), vi.fn(), guest.game, guest.me);
    await settle();
    expect(host.people).toHaveLength(1);
    expect(service.waiting.get(guest.me)?.name).toBe("민수");
    service.waiting.get(guest.me)!.decide(true);
    const target = await pending;
    guest.usePin(target.room, pin);
    guest.connect(target.link);
    await settle();
    expect(host.guests).toBe(1);
    host.begin();
    await settle();
    expect(service.code).toBe("");
    expect(guest.match).toBeTruthy();
    await expect(joinOnline(pin, "늦은 참가", signal(), vi.fn())).rejects.toThrow("게임이 시작");
    const impostor = new GuestRoom({ ...game, name: "민수" }, rules, guest.me);
    impostor.usePin(target.room, pin);
    impostor.connect(await target.redial());
    await settle();
    expect(impostor.connected).toBe(false);
    expect(guest.connected).toBe(true);
    guest.connect(await target.redial());
    await settle();
    expect(guest.connected).toBe(true);
    expect(host.guests).toBe(1);
    expect(guest.mySeat).toBe(1);
    impostor.leave();
    guest.leave();
    host.leave();
  });
});
