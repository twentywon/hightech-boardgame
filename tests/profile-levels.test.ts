import { afterEach, expect, it, vi } from "vitest";
import { aiLevels, difficultyLabels, normalizeAI, ONLINE_AI, playingLevel } from "../src/core/ai";
import { setPlayerName, getPlayerName } from "../src/core/storage";
import { choose } from "../src/games/yut/ai";
import { createGame as yut, moves } from "../src/games/yut/rules";
import { createGame as tour, SPACES, wants } from "../src/games/tour/rules";
import { createNet as soccer } from "../src/games/soccer/rules";

afterEach(() => vi.unstubAllGlobals());

it("offers three AI levels and migrates both ends of the old scale", () => {
  expect(aiLevels.map(d => difficultyLabels[d])).toEqual(["쉬움", "보통", "어려움"]);
  for (const [before, now] of [["beginner", "easy"], ["expert", "hard"], ["unknown", "normal"]]) {
    expect(normalizeAI({ difficulty: before, color: "white" })).toEqual({ difficulty: now, color: "white" });
  }
  for (const value of aiLevels) {
    expect(playingLevel(value)).toBe(value);
    expect(soccer("flat", { level: value }, [true, true, false, false, false, false]).level).toBe("normal");
  }
  expect(ONLINE_AI).toBe("normal");
});

it("uses the old device name on upgrade and shares changes between rooms", () => {
  const store = new Map([["wtg.name.v1", "별빛"]]);
  vi.stubGlobal("localStorage", { getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value) });
  expect(getPlayerName()).toBe("별빛");
  setPlayerName("  하늘  ");
  expect(store.get("wtg.name.v1")).toBe("하늘");
  expect(getPlayerName()).toBe("하늘");
});

it("Yut Nori makes legal moves at each level without changing the original board", () => {
  const s = yut();
  s.throwsLeft = 0;
  s.pending = [1, 3];
  s.pieces[0][0] = 2;
  const before = structuredClone(s);
  for (const level of aiLevels) expect(moves(s)).toContainEqual(choose(s, level, () => 0));
  expect(choose(s, "easy", () => 0)).toEqual(moves(s)[0]);
  expect(choose(s, ONLINE_AI)).toEqual(choose(s));
  expect(s).toEqual(before);
});

it("World Tour adjusts how much money to keep after a purchase", () => {
  const s = tour(2);
  s.phase = "buy";
  const i = s.players[0].at = SPACES.findIndex(p => p.kind === "city");
  s.players[0].money = SPACES[i].price + 300;
  expect(aiLevels.map(level => wants(s, level))).toEqual([false, true, true]);
  s.players[0].money -= 100;
  expect(aiLevels.map(level => wants(s, level))).toEqual([false, false, true]);
  expect(wants(s)).toBe(wants(s, ONLINE_AI));
});
