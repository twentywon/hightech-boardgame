import { expect, test } from "@playwright/test";
import { chooseSetup, openOptions } from "./library";

test("the original still thumbnail and player count stay in place until Start", async ({ page }, info) => {
  test.setTimeout(120000);
  await page.goto("/");
  for (const [game, count] of [["요트 다이스", "1~2인"], ["세계마블", "1~4인"], ["2048", "1인"]]) {
    const sheet = await chooseSetup(page, game);
    await expect(sheet.locator(".preview-players")).toHaveText(count);
    const photo = sheet.locator("img.mode-preview");
    await photo.evaluate(img => (img as HTMLImageElement).decode());
    await expect(photo).toBeVisible();
    await expect(sheet.locator("canvas, video")).toHaveCount(0);
    await expect(page.locator(".game-layout")).toHaveCount(0);
    if (game === "2048") await page.screenshot({path:info.outputPath("solo-start.png")});
    await sheet.locator("#setup-cancel").click();
    await expect(sheet).toHaveCount(0);
  }
});

test("short landscape screens fit both janggi questions and their back controls", async ({ page }, info) => {
  test.setTimeout(120000);
  await page.goto("/");
  const sheet = await chooseSetup(page, "장기");
  await expect(sheet.locator("#jg-level")).toBeVisible();
  await expect(sheet.locator("#jg-formation + .choice-group")).toBeHidden();
  await page.screenshot({path:info.outputPath("janggi-mode.png")});
  await openOptions(page);
  await expect(sheet.locator("#jg-level")).toBeHidden();
  await expect(sheet.locator(".mode-choices")).toBeHidden();
  await expect(page.locator("main.library, #board")).toHaveCount(0);
  for (const [id, count] of [["jg-color", 3], ["jg-formation", 4]] as const) {
    const choices = sheet.locator(`.step-picker[data-step="${id}"] .choice`);
    await expect(choices).toHaveCount(count);
    await expect(sheet.getByRole("button", { name: /^(시작|다음)$/ })).toHaveCount(0);
    for (const [width, height] of [[667,320], [844,390], [1280,720]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => document.getAnimations().filter(a => (a.effect as KeyframeEffect)?.target?.closest("dialog")).every(a => a.playState === "finished"));
      await expect(sheet.locator("#setup-back")).toBeInViewport({ ratio:.98 });
      for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio:.98 });
      expect(await sheet.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      await page.screenshot({path:info.outputPath(`janggi-${id}-${width}.png`)});
    }
    if (id === "jg-color") await choices.first().click();
  }
});

test("join accepts keypad, correction and keyboard without opening a room for partial codes", async ({ page, isMobile }, info) => {
  await page.goto("/");
  await page.locator("#join-room").click();
  const pin = page.locator("#net-pin");
  for (const key of ["0","1","3","back","8"]) {
    const button = page.locator(`[data-digit="${key}"]`);
    if (isMobile) await button.tap();
    else await button.click();
  }
  await expect(pin).toHaveValue("018");
  await expect(page.locator(".join-digits span")).toHaveText(["0","1","8",""]);
  await expect(page.locator("#net-pin-note")).toBeEmpty();
  await page.screenshot({path:info.outputPath("join.png")});
  await page.locator("[data-digit=clear]").click();
  await expect(pin).toHaveValue("");
  await pin.fill("２a6");
  await expect(pin).toHaveValue("26");
  await pin.press("Enter");
  await expect(page.locator("#net-pin-note")).toContainText("4자리");
  await page.locator("#net-cancel").click();
  await expect(page.locator("dialog.net-join")).toHaveCount(0);
});
