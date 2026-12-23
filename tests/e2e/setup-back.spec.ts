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

test("back retains level and formation, supports changing mode and exits separately", async ({ page }, info) => {
  const sheet = await chooseSetup(page, "장기");
  const level = sheet.locator("#jg-difficulty + .choice-group .choice").last();
  await level.click();
  await openOptions(page);
  const placement = sheet.locator("#jg-formation + .choice-group .choice").last();
  await placement.click();
  const back = sheet.getByRole("button", { name: "뒤로", exact: true });
  await expect(back).toBeInViewport({ ratio: .99 });
  await page.screenshot({ path: info.outputPath("janggi-options.png"), animations: "disabled" });
  if (info.project.name === "mobile") await back.tap();
  else await back.click();
  await firstStep(page);
  await expect(level).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.locator(".mode-choices [data-play=ai]")).toBeFocused();
  await openOptions(page);
  await expect(placement).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.locator("#entry-rules, #choose-title, #setup-cancel").filter({ visible:true })).toHaveCount(0);
  await expect(back).toBeVisible();
  await page.goBack();
  await firstStep(page);
  await sheet.locator(".mode-choices [data-play=local]").click();
  await openOptions(page);
  await expect(sheet).toHaveAttribute("data-play", "local");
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

test("solo stage survives browser back, and a second back exits to the same page", async ({ page }) => {
  const sheet = await chooseSetup(page, "물 나누기");
  await openOptions(page);
  const stage = sheet.locator(".stage-card").nth(1);
  await stage.click();
  await page.goBack();
  await firstStep(page);
  await openOptions(page);
  await expect(stage).toHaveAttribute("aria-pressed", "true");
  await sheet.locator("#setup-back").click();
  await firstStep(page);
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "물 나누기 살펴보기" })).toBeInViewport();
});

test("an incomplete football team can be fixed after going back", async ({ page }) => {
  const sheet = await chooseSetup(page, "평면축구");
  await openOptions(page);
  const start = sheet.locator("#so-start");
  for (const remove of await sheet.locator(".so-camp.t1 .so-x").all()) await remove.click();
  await expect(start).toBeDisabled();
  await sheet.locator("#setup-back").click();
  await firstStep(page);
  await expect(start).toBeEnabled();
  await openOptions(page);
  await expect(start).toBeDisabled();
  await sheet.locator(".so-camp.t1 .so-add").first().click();
  await expect(start).toBeEnabled();
});

test("short landscape screens fit the starting player and both rows of stages", async ({ page }, info) => {
  await page.setViewportSize({ width: 667, height: 320 });
  for (const name of ["님 게임", "테트리스"]) {
    const sheet = await chooseSetup(page, name);
    await openOptions(page);
    const target = name === "님 게임" ? sheet.locator("#pg-set-first + .choice-group .choice").last() : sheet.locator(".stage-card").last();
    await expect(target).toBeInViewport({ ratio: .98 });
    await expect(sheet.locator("#setup-back")).toBeInViewport({ ratio: .98 });
    expect(await sheet.locator(".setup-host").evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await target.click();
    await sheet.locator("#setup-back").click();
    await firstStep(page);
    await openOptions(page);
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: info.outputPath(name + "-small.png"), animations: "disabled" });
    if (name === "테트리스") {
      await sheet.locator("button.primary").click();
      await expect(page.locator("#board canvas")).toBeVisible({ timeout: 30000 });
      await expect(page.locator("dialog.entry, .table-preparation")).toHaveCount(0);
    } else {
      await sheet.locator("#setup-back").click();
      await sheet.locator("#setup-cancel").click();
      await expect(sheet).toHaveCount(0);
    }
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
