import { expect, test } from "vitest";
import { games } from "../src/core/catalog";
import { gameGuides } from "../src/ui/game-guides";
import { shownGuide } from "../src/ui/guide";

test("each guide shows rules, plus controls only when needed", () => {
  const ids = games.map(({ en }) => en.toLowerCase().replaceAll(" ", "-"));
  expect(Object.keys(gameGuides).sort()).toEqual(ids.sort());
  for (const id of ids) {
    const guide = gameGuides[id];
    const html = shownGuide("", id);
    expect(guide.goal, id).toBeTruthy();
    expect(guide.rules, id).toHaveLength(2);
    expect(html.includes("<h3>조작법</h3>"), id).toBe(!!guide.controls?.length);
    expect([...guide.rules, ...(guide.controls ?? [])].every((line) => line.trim().length > 0), id).toBe(true);
    expect(html, id).toMatch(/<b>목표<\/b>.+기본 규칙/s);
    expect(html, id).not.toMatch(/undefined|오른쪽 판|일시\s?정지/);
  }
});

test("water pouring explains selection order and cancellation", () => {
  const html = shownGuide("", "water-pouring");
  expect(html).toContain("물을 부을 비커를 먼저 누르고, 받을 비커를 누릅니다.");
  expect(html).toContain("Esc");
});

test("simple tap games keep the rules without a redundant controls section", () => {
  for (const id of ["checkers", "tic-tac-toe", "reversi", "old-maid"]) {
    expect(shownGuide("", id)).not.toContain("조작법");
  }
  expect(shownGuide("", "basketball")).toContain("조작법");
});
