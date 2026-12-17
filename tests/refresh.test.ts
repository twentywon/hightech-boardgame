import { describe, expect, it, vi } from "vitest";
import { allGames } from "../src/core/catalog";
import { autoQuality } from "../src/engine/quality";
import { dealPose } from "../src/games/cards/deal";

describe("table refresh", () => {
  it("keeps identifiers stable while updating titles and removing retired games", () => {
    const names = Object.fromEntries(allGames.map((game) => [game.en, game.name]));
    expect(names).toMatchObject({ "NUMBER CODE": "다빈치 코드", "TRAIN TRACKS": "기찻길 퍼즐", "MARBLE PUSH": "아발론", "ARCHER DUEL": "주몽게임" });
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

  it("deals from the stack to the exact slot and finishes the flip before landing", () => {
    for (const direction of [-1, 1]) {
      expect(dealPose(0, direction).travel).toBe(0);
      expect(dealPose(0, direction).flip).toBe(0);
      expect(dealPose(0.42, direction).lift).toBeGreaterThan(0.98);
      expect(dealPose(0.82, direction).flip).toBe(1);
      const end = dealPose(1, direction);
      expect(end.travel).toBe(1);
      for (const v of [end.lift, end.yaw, end.pitch]) expect(v).toBeCloseTo(0);
    }
  });
});
