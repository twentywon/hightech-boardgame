import { expect, it } from "vitest";
import { games } from "../src/core/catalog";
import { UPDATES } from "../src/core/updates";

it("keeps the complete catalog available and every game ID unique", () => {
  expect(new Set(games.map((g) => g.en)).size).toBe(games.length);
  const titles = games.map((game) => game.name);
  expect(titles).toHaveLength(106);
  expect(titles).toEqual(expect.arrayContaining(["오목", "리버시", "러시안 룰렛", "인디언 포커", "훌라", "슬롯 카", "인형뽑기"]));
  for (const gone of ["블랙잭", "섯다", "세븐 포커", "텍사스 홀덤", "고스톱", "룰렛", "슬롯머신"]) {
    expect(titles).not.toContain(gone);
  }
});

it("lists the new lobby track and keeps update entries nonempty", () => {
  expect(UPDATES.every((day) => day.items.length > 0 && day.items.every((item) => item.trim()))).toBe(true);
  expect(UPDATES[0].items.join(" ")).toContain("뒤로 가기를 누르면 일시정지");
  expect(UPDATES.flatMap((day) => day.items).join(" ")).toContain("Windows on the Square");
});
