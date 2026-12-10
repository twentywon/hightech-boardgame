import { test, expect } from "@playwright/test";

// 관리자 모드 (secret; the user asked): the red dot turns it on, a pencil renames a game, the name stays.
test("the red dot opens 관리자 모드; a game renamed keeps its name after a reload and on its table", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".rename-game")).toHaveCount(0);
  await page.locator("#admin-dot").click();
  await expect(page.locator('[data-rename="GOMOKU"]')).toBeVisible();
  await page.locator('[data-rename="GOMOKU"]').click();
  await expect(page.locator("dialog.entry[open]")).toHaveCount(0);
  await page.locator("#admin-name").fill("오목 명인전");
  await page.locator("#admin-save").click();
  await expect(page.locator('[data-game="gomoku"] .card-title')).toContainText("오목 명인전");
  await page.locator("#admin-export").click();
  await expect(page.locator("#admin-text")).toHaveValue(/"GOMOKU": "오목 명인전"/);
  await page.locator("#admin-close").click();
  await page.reload();
  // The mode itself is not kept; the name is.
  await expect(page.locator(".rename-game")).toHaveCount(0);
  await expect(page.locator('[data-game="gomoku"] .card-title')).toHaveText("오목 명인전");
  await page.locator('[data-game="gomoku"] .game-card').click();
  await page.getByRole("button", { name: "테이블에 앉기" }).click();
  await expect(page.locator(".game-top h1")).toContainText("오목 명인전");
  // 원래 이름 gives the original back.
  await page.goto("/");
  await page.locator("#admin-dot").click();
  await page.locator('[data-rename="GOMOKU"]').click();
  await page.locator("#admin-reset").click();
  await expect(page.locator('[data-game="gomoku"] .card-title')).toContainText("오목");
  await expect(page.locator('[data-game="gomoku"] .card-title')).not.toContainText("명인전");
});
