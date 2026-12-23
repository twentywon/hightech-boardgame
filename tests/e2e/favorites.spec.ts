import { test, expect } from "@playwright/test";

test("favorites distinguish a hold from a swipe, persist, and restrict random play", async ({ page, isMobile }, info) => {
  await page.goto("/");
  const list = page.locator(".game-entry");
  const card = (id: string) => page.locator(`[data-game="${id}"] .game-card`);
  const star = page.locator('[data-game="gomoku"] .grid-star');
  const tab = page.getByRole("button", { name: "즐겨찾기", exact: true });
  const random = page.locator(".grid-random");
  await expect(card("gomoku")).toBeInViewport();
  const rect = (await card("gomoku").boundingBox())!;
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x+22, y);
  await page.waitForTimeout(570);
  await page.mouse.up();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  if (isMobile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {type:"touchStart", touchPoints:[{x,y}]});
    await page.waitForTimeout(650);
    await cdp.send("Input.dispatchTouchEvent", {type:"touchEnd", touchPoints:[]});
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(630);
    await page.mouse.up();
  }
  await expect(star).toHaveAttribute("aria-pressed","true");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await card("janggi").press("f");
  await page.reload();
  await expect(star).toHaveAttribute("aria-pressed","true");
  await page.screenshot({ path: info.outputPath("home.png") });
  await tab.click();
  await expect(list).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("favorites.png") });
  await page.locator('[data-game="janggi"] .grid-star').click();
  await expect(list).toHaveCount(1);
  await random.click();
  await expect(page.locator("#choose-title")).toHaveText("오목");
  await page.locator(".mode-return").click();
  await star.click();
  await expect(random).toBeHidden();
  await expect(page.locator(".empty-games")).toBeVisible();
  await page.locator(".empty-games button").click();
  await expect(list).toHaveCount(107);
});
