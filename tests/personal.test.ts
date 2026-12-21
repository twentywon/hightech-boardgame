import { escapeHtml } from "../src/ui/text";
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

function flakyStorage() {
  const saved = new Map<string, string>();
  let blocked = true;
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error("quota exceeded");
      saved.set(key, value);
    },
  });
  return { saved, allowWrites: () => { blocked = false; } };
}

it("keeps a nickname when only writes fail, then observes later changes from other tabs", async () => {
  const { saved, allowWrites } = flakyStorage();
  const { setPlayerName, getPlayerName } = await import("../src/core/storage");
  const key = "wtg.name.v1";
  setPlayerName(" 새별 ");
  expect(getPlayerName()).toBe("새별");
  saved.set(key, "이전 이름");
  setPlayerName("하늘");
  expect(getPlayerName()).toBe("하늘");
  allowWrites();
  setPlayerName("바람");
  expect(saved.get(key)).toBe("바람");
  saved.set(key, "별빛");
  expect(getPlayerName()).toBe("별빛");
});

it("merges unsaved online rounds with another tab's rounds, then saves each once", async () => {
  const { saved, allowWrites } = flakyStorage();
  const key = "wtg.online.results.v1";
  const external = (win: number) => saved.set(key, JSON.stringify({ version: 1, results: { chess: { win } } }));
  external(3);
  const { recordOnline, onlineScores } = await import("../src/core/personal");
  const room = { game: "chess", mySeat: 0, seats: [{ kind: "person" }, { kind: "person" }], match: { start: { round: 1 } } };
  recordOnline(room, "win");
  room.match.start.round++;
  recordOnline(room, "draw");
  expect(onlineScores().chess).toEqual({ win: 4, draw: 1, lose: 0 });
  external(5);
  expect(onlineScores().chess).toEqual({ win: 6, draw: 1, lose: 0 });
  allowWrites();
  room.match.start.round++;
  recordOnline(room, "lose");
  recordOnline(room, "lose");
  expect(onlineScores().chess).toEqual({ win: 6, draw: 1, lose: 1 });
  vi.resetModules();
  expect((await import("../src/core/personal")).onlineScores().chess).toEqual({ win: 6, draw: 1, lose: 1 });
});

it("preserves offline results by game and difficulty after a failed write", async () => {
  const { saved, allowWrites } = flakyStorage();
  const { addResult, getStats } = await import("../src/core/storage");
  const key = "wtg.gomoku.stats.v1";
  addResult("easy", "win");
  addResult("easy", "win");
  expect(getStats().easy.win).toBe(2);
  expect(getStats("another").easy.win).toBe(0);
  saved.set(key, JSON.stringify({ version: 1, easy: { win: 3 } }));
  allowWrites();
  addResult("hard", "draw");
  expect(getStats().easy.win).toBe(5);
  vi.resetModules();
  const stats = (await import("../src/core/storage")).getStats();
  expect(stats.easy.win).toBe(5);
  expect(stats.hard.draw).toBe(1);
});

it("keeps punctuation in a nickname as literal text in table labels", () => {
  expect(escapeHtml(`<A&B> "별" '봄'`)).toBe("&#60;A&#38;B&#62; &#34;별&#34; &#39;봄&#39;");
});
