import { expect, test, type Locator } from "@playwright/test";
import { leaveTable, openOptions } from "./library";

test("game settings sound follows effects and plays only once per game selection", async ({ page, isMobile }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    const start = OscillatorNode.prototype.start;
    let tones = 0;
    OscillatorNode.prototype.start = function (when) {
      tones++;
      start.call(this, when);
    };
    Object.assign(window, { countTones: () => tones });
  });
  const tones = () => page.evaluate(() => (window as Window & typeof globalThis & { countTones(): number }).countTones());
  const press = (target: Locator) => isMobile ? target.tap() : target.click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const sheet = page.locator("dialog.mode-sheet[open]");
  const entry = page.locator("dialog.entry[open]");
  const toggleEffects = async (enabled: boolean) => {
    await press(page.locator("#personal"));
    const effects = page.getByRole("switch", { name: "효과음" });
    await press(effects);
    await expect(effects).toBeChecked({ checked: enabled });
    await press(page.locator(".pref-close"));
  };

  await page.goto("/");
  await toggleEffects(false);
  const muted = await tones();
  await press(button("오목 살펴보기"));
  await expect(sheet).toBeVisible();
  await press(sheet.getByRole("button", { name: "나가기" }));
  await expect(sheet).toHaveCount(0);
  expect(await tones()).toBe(muted);

  await toggleEffects(true);
  const before = await tones();
  await press(button("오목 살펴보기"));
  await expect(sheet).toBeVisible();
  const original = await sheet.elementHandle();
  const after = await tones();
  expect(after).toBeGreaterThan(before);
  await press(sheet.locator('.mode-choices [data-play="ai"]'));
  await expect(entry).toHaveAttribute("data-play", "ai");
  await press(entry.locator('.mode-choices [data-play="local"]'));
  await expect(entry).toHaveAttribute("data-play", "local");
  await expect(entry.locator(".rule-option, #ai-color")).toHaveCount(0);
  await expect(entry.locator("button.primary")).toBeVisible();
  expect(await entry.evaluate((dialog, first) => dialog === first, original)).toBe(true);
  await press(entry.locator("#setup-cancel"));
  await expect(entry).toHaveCount(0);
  expect(await tones()).toBe(after);

  await press(button("아케이드게임"));
  const solo = button("두더지 잡기 살펴보기");
  const beforeSolo = await tones();
  await press(solo);
  await expect(entry).toBeVisible();
  await expect(entry.locator(".mode-choices")).toBeHidden();
  await expect(entry.locator(".stage-card:visible")).toHaveCount(0);
  await entry.locator(".mode-preview").evaluate(img => (img as HTMLImageElement).decode());
  await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
  await page.screenshot({ path: info.outputPath("setup-solo.png"), animations: "disabled" });
  expect((await tones()) - beforeSolo).toBe(after - before);
  await openOptions(page);
  await expect(entry.locator(".stage-card:visible")).toHaveCount(3);
  await expect(page.locator("main.table-preparation")).toBeVisible();
  expect((await tones()) - beforeSolo).toBe(after - before);
  await press(entry.locator('.stage-card[data-stage="2"]'));
  await expect(entry.locator(".stage-card.current")).toHaveAttribute("data-stage", "2");
  await expect(page.locator("#board")).toHaveCount(0);
  await press(entry.locator("button.primary"));
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 60000 });
  await leaveTable(page);
  await expect(page.locator("main.library")).toHaveAttribute("data-view", "grid");
  await expect(solo).toBeVisible();
  expect(errors).toEqual([]);
});
