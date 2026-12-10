import { beforeEach, describe, expect, it } from "vitest";
import { applyNames, localNames, namesText, ORIGINAL_NAMES, rename } from "../src/core/names";
import { BAKED_NAMES } from "../src/core/game-names";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

describe("관리자 모드 game names", () => {
  let list: { name: string; en: string }[];
  beforeEach(() => {
    store.clear();
    list = [
      { name: "오목", en: "GOMOKU" },
      { name: "체스", en: "CHESS" },
    ];
    applyNames(list);
  });

  it("a renamed game keeps its new name on the device and in the list", () => {
    rename(list, "GOMOKU", "  오목   명인전 ");
    expect(list[0].name).toBe("오목 명인전");
    expect(localNames()).toEqual({ GOMOKU: "오목 명인전" });
    const again = [{ name: "오목", en: "GOMOKU" }];
    applyNames(again);
    expect(again[0].name).toBe("오목 명인전");
    expect(JSON.parse(namesText())).toEqual({ ...BAKED_NAMES, GOMOKU: "오목 명인전" });
  });

  it("an empty name gives the original back", () => {
    rename(list, "CHESS", "서양 장기");
    rename(list, "CHESS", "");
    expect(list[1].name).toBe("체스");
    expect(ORIGINAL_NAMES.CHESS).toBe("체스");
    expect(localNames()).toEqual({});
  });

  it("the catalog's every name is original unless the build carries a change", async () => {
    const { allGames } = await import("../src/core/catalog");
    for (const g of allGames) expect(g.name).toBe(BAKED_NAMES[g.en] || ORIGINAL_NAMES[g.en]);
  });
});
