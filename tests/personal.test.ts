import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it("keeps the two audio options independent after reloading", async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k), setItem: (k: string, v: string) => saved.set(k, v) });
  const prefs = await import("../src/core/personal");
  expect(prefs.audioOn("music")).toBe(true);
  prefs.setAudio("effects", false);
  vi.resetModules();
  const restored = await import("../src/core/personal");
  expect(restored.audioOn("music")).toBe(true);
  expect(restored.audioOn("effects")).toBe(false);
});

it("counts completed online rounds once and skips spectators or computer-only opposition", async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k), setItem: (k: string, v: string) => saved.set(k, v) });
  const { recordOnline, onlineScores } = await import("../src/core/personal");
  const start = { round: 1, seats: [{ kind: "person" }, { kind: "computer" }] };
  const room = { game: "checkers", mySeat: 0, seats: start.seats.map(s => ({ ...s })), match: { start } };
  recordOnline(room, "win");
  start.seats[1].kind = "person";
  // The last human opponent was removed during a round that started with two people.
  recordOnline(room, "win");
  room.seats[1].kind = "person";
  recordOnline({ ...room, mySeat: null }, "win");
  expect(onlineScores().checkers).toBeUndefined();
  recordOnline(room, "win");
  room.match = { start: { ...start } };
  recordOnline(room, "win");
  room.match.start.round++;
  recordOnline(room, "draw");
  recordOnline({ ...room }, "lose");
  vi.resetModules();
  expect((await import("../src/core/personal")).onlineScores().checkers).toEqual({ win: 1, draw: 1, lose: 1 });
});
