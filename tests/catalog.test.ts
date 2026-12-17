import { expect, it } from "vitest";
import { games } from "../src/core/catalog";
import { UPDATES } from "../src/core/updates";

it("keeps the complete catalog available and every game ID unique", () => {
  expect(new Set(games.map((g) => g.en)).size).toBe(games.length);
  expect(games.map((g) => g.name)).toEqual(expect.arrayContaining([
    "오목", "리버시", "인형뽑기", "인디언 포커", "블랙잭", "섯다", "세븐 포커", "텍사스 홀덤", "고스톱", "룰렛", "슬롯머신",
  ]));
});

it("includes every title in the unfiltered update history", () => {
  const entries = UPDATES.flatMap((day) => day.items);
  expect(entries.every((entry) => typeof entry === "string" && entry.length > 0)).toBe(true);
  expect(entries.join(" ")).toContain("고스톱");
  expect(entries.join(" ")).toContain("슬롯머신");
});
