import { describe, expect, it, vi } from "vitest";
import { games } from "../src/core/catalog";
import { autoQuality } from "../src/engine/quality";

describe("table refresh", () => {
  it("keeps identifiers stable while updating titles and removing retired games", () => {
    const names = Object.fromEntries(games.map((game) => [game.en, game.name]));
    expect(names).toMatchObject({ "NUMBER CODE": "다빈치 코드", "TRAIN TRACKS": "기찻길 퍼즐", "MARBLE PUSH": "구슬 밀어내기", "ARCHER DUEL": "주몽게임" });
    expect(names).not.toHaveProperty("COIN PUSHER");
    expect(names).not.toHaveProperty("ERA WAR");
  });

  it("caps rendering cost for smaller devices", () => {
    try {
      for (const [cores, memory, expected] of [[2, 8, "low"], [8, 2, "low"], [8, 8, "high"], [8, undefined, "high"]] as const) {
        vi.stubGlobal("navigator", { hardwareConcurrency: cores, deviceMemory: memory });
        expect(autoQuality()).toBe(expected);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
