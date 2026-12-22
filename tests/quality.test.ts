import { expect, test } from "vitest";
import { FrameBudget } from "../src/engine/quality";

test("one busy frame and an idle or hidden interval don't degrade a board", () => {
  const budget = new FrameBudget();
  for (let i = 0; i < 72; i++) budget.sample(i % 9 ? 16 : 96);
  expect(budget.nextRatio(2)).toBe(2);
  for (const idle of [0, 1200]) {
    for (let i = 0; i < 30; i++) budget.sample(51);
    budget.sample(idle);
  }
  expect(budget.nextRatio(2)).toBe(2);
});

test("sustained slow animation steps down once per window and preserves native resolution", () => {
  const budget = new FrameBudget();
  for (let i = 0; i < 36; i++) budget.sample(50);
  expect(budget.nextRatio(1.8)).toBeCloseTo(1.314);
  expect(budget.nextRatio(1.314)).toBe(1.314);
  for (let i = 0; i < 36; i++) budget.sample(90);
  expect(budget.nextRatio(1.314)).toBe(1);
  expect(new FrameBudget().nextRatio(2)).toBe(2);
});
