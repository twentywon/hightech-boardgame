import { expect, test } from "vitest";
import { games } from "../src/core/catalog";
import { playerCount } from "../src/ui/preview";

test("player indicators include solo, pass-and-play and larger rooms", () => {
  for (const game of games) {
    const label = playerCount(game.en.toLowerCase().replaceAll(" ", "-"), game.players);
    if (game.players === "1인용") expect(label).toBe("1인");
    else expect(label).toMatch(/^1~[246]인$/);
  }
  expect(playerCount("gomoku", "2인용")).toBe("1~2인");
  expect(playerCount("world-tour", "2인용")).toBe("1~4인");
  expect(playerCount("soccer", "2인용")).toBe("1~6인");
  expect(playerCount("gravity-soccer", "2인용")).toBe("1~4인");
  expect(playerCount("continent-conquest", "2인용")).toBe("1~6인");
});
