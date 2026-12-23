import { expect, test, type Page } from "@playwright/test";
import { chooseSetup, openOptions } from "./library";

test.setTimeout(140000);

async function firstStep(page: Page) {
  await expect(page.locator("dialog.entry[open]:not(.table-options)")).toBeVisible();
  await expect(page.locator(".table-preparation, #setup-back, .chosen-mode, #board, .net-lobby")).toHaveCount(0);
  await expect(page.locator("main.library")).toBeVisible();
  await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", error => { throw error; });
  await page.goto("/");
});

test("back retains level and side, supports changing mode and exits separately", async ({ page }, info) => {
  const sheet = await chooseSetup(page, "장기");
  const level = sheet.locator("#jg-difficulty + .choice-group .choice").last();
  await level.click();
  await openOptions(page);
  const side = sheet.locator('.step-picker[data-step="jg-color"] .choice[data-value=white]');
  await expect(sheet.locator('.step-picker [aria-pressed=true]')).toHaveCount(0);
  await side.click();
  const formation = sheet.locator('.step-picker[data-step="jg-formation"] .choice');
  await expect(formation).toHaveCount(4);
  await expect(sheet.locator('.step-picker [aria-pressed=true]')).toHaveCount(0);
  await expect.poll(() => formation.evaluateAll(cards => new Set(cards.map(c => getComputedStyle(c).borderColor)).size)).toBe(1);
  const back = sheet.getByRole("button", { name: "뒤로", exact: true });
  await expect(back).toBeInViewport({ ratio: .99 });
  await page.screenshot({ path: info.outputPath("janggi-options.png"), animations: "disabled" });
  if (info.project.name === "mobile") await back.tap();
  else await back.click();
  await expect(side).toHaveAttribute("aria-pressed", "true");
  await side.click();
  await expect(formation.first()).toBeVisible();
  await page.goBack();
  await expect(side).toHaveAttribute("aria-pressed", "true");
  await back.click();
  await firstStep(page);
  await expect(level).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.locator(".mode-choices [data-play=ai]")).toBeFocused();
  await openOptions(page);
  await expect(side).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.locator("#entry-rules, #choose-title, #setup-cancel").filter({ visible:true })).toHaveCount(0);
  await expect(back).toBeVisible();
  await page.goBack();
  await firstStep(page);
  await sheet.locator(".mode-choices [data-play=local]").click();
  await openOptions(page);
  await expect(sheet).toHaveAttribute("data-play", "local");
  await expect(sheet.locator('.step-picker [aria-pressed=true]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await firstStep(page);
  await sheet.locator(".mode-choices [data-play=net]").click();
  await openOptions(page);
  await back.click();
  await firstStep(page);
  await sheet.locator("#setup-cancel").click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "장기 살펴보기" })).toBeFocused();
});

test("solo stage picker goes back before choosing, and a second back exits to the same page", async ({ page }) => {
  const sheet = await chooseSetup(page, "물 나누기");
  await openOptions(page);
  const stage = sheet.locator(".stage-card").nth(1);
  await expect(stage).toBeVisible();
  await expect(sheet.locator(".stage-card.current, .stage-card[aria-pressed=true]")).toHaveCount(0);
  await page.goBack();
  await firstStep(page);
  await openOptions(page);
  await expect(stage).toBeVisible();
  await expect(sheet.locator(".stage-card.current, .stage-card[aria-pressed=true]")).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "시작" })).toHaveCount(0);
  await sheet.locator("#setup-back").click();
  await firstStep(page);
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "물 나누기 살펴보기" })).toBeInViewport();
});

test("changing football sides after going back preserves the chosen team sizes", async ({ page }) => {
  const sheet = await chooseSetup(page, "평면축구");
  await openOptions(page);
  const pick = (id: string, value: string) => sheet.locator(`.step-picker[data-step="so-${id}"] .choice[data-value="${value}"]`);
  await pick("team","0").click();
  await pick("red","3").click();
  await expect(pick("blue","1")).toBeVisible();
  await expect(sheet.locator('.step-picker [aria-pressed=true]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(pick("red","3")).toHaveAttribute("aria-pressed","true");
  await sheet.locator("#setup-back").click();
  await pick("team","1").click();
  await expect(pick("red","3")).toHaveAttribute("aria-pressed","true");
  await expect(pick("red","3")).toContainText("AI 3명");
  await sheet.locator("#setup-back").click();
  await sheet.locator("#setup-back").click();
  await firstStep(page);
  await openOptions(page);
  await expect(pick("team","1")).toHaveAttribute("aria-pressed","true");
});

test("short landscape screens fit the starting player and both rows of stages", async ({ page }, info) => {
  await page.setViewportSize({ width: 667, height: 320 });
  for (const name of ["님 게임", "테트리스"]) {
    const sheet = await chooseSetup(page, name);
    await openOptions(page);
    if (name === "님 게임") {
      await sheet.locator('.step-picker .choice[data-value="nim"]').click();
      const rings = sheet.locator('.step-picker[data-step="pg-set-rings"]');
      await expect(rings.locator(".choice")).toHaveCount(46);
      await expect(rings.locator("[aria-pressed=true]")).toHaveCount(0);
      await expect(rings.locator(".choice").last()).toBeInViewport({ ratio:.99 });
      await rings.locator('[data-value="50"]').click();
      await sheet.locator("#setup-back").click();
      await expect(rings.locator('[aria-pressed=true]')).toHaveText("50");
      await page.screenshot({ path: info.outputPath("nim-small.png"), animations: "disabled" });
      await rings.locator('[data-value="5"]').click();
      await sheet.locator('.step-picker[data-step="pg-set-most"] .choice').first().click();
      await expect(sheet.locator('.step-picker[data-step="pg-set-misere"] [aria-pressed=true]')).toHaveCount(0);
      await sheet.locator('.step-picker[data-step="pg-set-misere"] .choice').first().click();
      await expect(sheet.locator('.step-picker[data-step="pg-set-first"] .choice').last()).toBeInViewport({ ratio:.99 });
      await expect(sheet.getByRole("button", { name:/^(시작|다음)$/ })).toHaveCount(0);
      continue;
    }
    const target = sheet.locator(".stage-card").last();
    await expect(target).toBeInViewport({ ratio: .98 });
    await expect(sheet.locator("#setup-back")).toBeInViewport({ ratio: .98 });
    expect(await sheet.locator(".setup-host").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await sheet.locator("#setup-back").click();
    await firstStep(page);
    await openOptions(page);
    await expect(target).toBeVisible();
    await page.screenshot({ path: info.outputPath(name + "-small.png"), animations: "disabled" });
    await target.click();
    await expect(page.locator("#board canvas")).toBeVisible({ timeout: 30000 });
    await expect(page.locator("dialog.entry, .table-preparation")).toHaveCount(0);
  }
});

test("gomoku back releases the live board before changing mode and starting", async ({ page }, info) => {
  const sheet = await chooseSetup(page, "오목", "local");
  await sheet.locator("#start").click();
  const picker = page.locator("dialog.stone-picker[open]");
  await expect(picker).toBeVisible({ timeout: 45000 });
  await page.screenshot({ path: info.outputPath("stone-options.png"), animations: "disabled" });
  await picker.locator("#setup-back").click();
  await firstStep(page);
  await expect(sheet.locator(".mode-choices [data-play=local]")).toHaveAttribute("aria-pressed", "true");
  await sheet.locator(".mode-choices [data-play=ai]").click();
  await sheet.locator("#start").click();
  await picker.locator("[data-stone=black]").click({ timeout: 45000 });
  await expect(page.locator("#board canvas")).toHaveCount(1);
  await expect(page.locator("#move-count")).toHaveText("0수");
});
