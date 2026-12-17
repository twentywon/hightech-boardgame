import { expect, test } from "vitest";
import { games } from "../src/core/catalog";
import { gameGuides } from "../src/ui/game-guides";
import { shownGuide } from "../src/ui/guide";

test("each library game has one short goal, rules and its own controls", () => {
  const ids = games.map(({ en }) => en.toLowerCase().replaceAll(" ", "-"));
  expect(Object.keys(gameGuides).sort()).toEqual(ids.sort());
  for (const id of ids) {
    const guide = gameGuides[id];
    const html = shownGuide("", id);
    expect(guide.goal, id).toBeTruthy();
    expect(guide.rules, id).toHaveLength(2);
    expect(guide.controls.length, id).toBeGreaterThan(0);
    expect([...guide.rules, ...guide.controls].every((line) => line.trim().length > 0), id).toBe(true);
    expect(html, id).toMatch(/<b>목표<\/b>.+기본 규칙.+조작법/s);
    expect(html, id).not.toMatch(/undefined|오른쪽 판|일시\s?정지/);
  }
});

test("water pouring explains selection order and cancellation", () => {
  const html = shownGuide("", "water-pouring");
  expect(html).toContain("물을 부을 비커를 먼저 누르고, 받을 비커를 누릅니다.");
  expect(html).toContain("Esc");
});
