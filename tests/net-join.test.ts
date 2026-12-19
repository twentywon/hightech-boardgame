import { describe, expect, test } from "vitest";
import { games } from "../src/core/catalog";
import { idOf, onlineGames, OWN_ONLINE } from "../src/net/route";
import type { PointConfig } from "../src/ui/point-game";

const configs = import.meta.glob<Record<string, unknown>>("../src/games/*/config.ts", { eager: true });
/** The point games with online multiplayer, by their catalog id. */
const netPoints = Object.values(configs)
  .flatMap((module) => Object.values(module))
  .filter((c): c is PointConfig<unknown> => !!c && typeof c === "object" && "english" in c && "game" in c && !!(c as PointConfig<unknown>).net)
  .map((c) => idOf(c.english));

describe("routing a four-digit invitation to its game", () => {
  const available = onlineGames((id) => netPoints.includes(id));
  test("every supported game is in the collection and can be opened from an invite", () => {
    expect(netPoints.length).toBeGreaterThanOrEqual(26);
    const supported = [...OWN_ONLINE, ...netPoints];
    expect(supported).toEqual(expect.arrayContaining(["chess", "gomoku", "janggi", "world-tour", "tic-tac-toe", "ludo", "hex-conquest", "nine-men's-morris"]));
    for (const id of supported) {
      expect(games.some((g) => idOf(g.en) === id)).toBe(true);
      expect(available.has(id)).toBe(true);
    }
  });
  test("unknown and offline games cannot be opened from an invite", () => {
    expect(available.has("minesweeper")).toBe(false);
    expect(available.has("space-chess")).toBe(false);
  });
});
