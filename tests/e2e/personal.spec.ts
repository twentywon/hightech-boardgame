import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { selectGame } from "./library";

test.setTimeout(160000);
const capture = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
const back = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event("wtg-back")); });

test("personal: launch film, independent audio, nickname, history, updates and app exit", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const media: HTMLAudioElement[] = [];
    const nativePlay = HTMLAudioElement.prototype.play;
    Object.assign(window, { musicAttempts: media });
    HTMLAudioElement.prototype.play = function () {
      media.push(this);
      return nativePlay.call(this);
    };
  });
  await page.goto("/?intro=1", { waitUntil: "domcontentloaded" });
  const film = page.locator("#wtg-intro video");
  const attempts = () => page.evaluate(() => (window as unknown as { musicAttempts: HTMLAudioElement[] }).musicAttempts.length);
  const sounding = () => page.evaluate(() => (window as unknown as { musicAttempts: HTMLAudioElement[] }).musicAttempts.some(a => !a.paused));
  await expect(film).toBeVisible();
  await expect.poll(attempts).toBeGreaterThan(0);
  await page.waitForFunction(() => (document.querySelector("video")?.currentTime ?? 0) > 1.45, null, { timeout: 4500 });
  await expect(film).toHaveJSProperty("duration", 3);
  if (process.env.APP_AUTOPLAY) expect(await sounding()).toBe(true);
  await page.screenshot({ path: info.outputPath("intro.png") });
  await expect(page.locator("#wtg-intro")).toHaveCount(0, { timeout: 5000 });
  await expect(page.locator("#join-room")).toHaveText("참가하기");
  await capture(page, info, "main");
  await page.locator("#personal").click();
  await expect.poll(sounding).toBe(true);
  await page.locator("#personal-name").fill("은하");
  const bgm = page.getByRole("switch", { name: "배경음" });
  const sound = page.getByRole("switch", { name: "효과음" });
  await sound.click();
  await expect(sound).not.toBeChecked();
  await expect(bgm).toBeChecked();
  expect(await sounding()).toBe(true);
  await capture(page, info, "settings");
  await bgm.click();
  await expect.poll(sounding).toBe(false);
  await page.locator("#online-history").click();
  await expect(page.locator(".no-matches")).toBeVisible();
  await back(page);
  await page.locator("#update-log").click();
  await expect(page.locator(".update-log")).toContainText("개인 설정");
  await capture(page, info, "log");
  await page.locator(".pref-close").click();
  await page.goto("/");
  expect(await attempts()).toBe(0);
  await page.locator("#personal").click();
  await expect(bgm).not.toBeChecked();
  await expect(sound).not.toBeChecked();
  await expect(page.locator("#personal-name")).toHaveValue("은하");
  await bgm.click();
  await sound.click();
  await expect.poll(sounding).toBe(true);
  await back(page);
  await page.locator("#join-room").click();
  await expect(page.locator("#net-name")).toHaveValue("은하");
  await back(page);
  await expect(page.locator(".net-lobby")).toHaveCount(0);
  await back(page);
  await expect(page.locator(".exit-sheet")).toBeVisible();
  await capture(page, info, "exit");
  await page.locator("#exit-cancel").click();
  await expect(page.locator(".exit-sheet")).toHaveCount(0);
  await page.evaluate(() => window.addEventListener("wtg-exit", () => document.body.dataset.exit = "confirmed"));
  await back(page);
  await page.locator("#exit-confirm").click();
  await expect(page.locator("body")).toHaveAttribute("data-exit", "confirmed");
  expect(errors).toEqual([]);
});

test("personal: available mode icons and guides for a board, two dice games and a solo puzzle", async ({ page }, info) => {
  await page.goto("/");
  const all = ["컴퓨터 대전", "로컬 멀티", "온라인 방 만들기"];
  const cases: [string, string, string[], boolean][] = [
    ["checkers", "체커", all, false], ["yacht", "요트 다이스", ["혼자 하기", ...all], true],
    ["tour", "세계 일주", all.slice(1), true], ["pour", "물 나누기", [], true],
    ["oldmaid", "도둑잡기", [all[0], all[2]], false],
  ];
  for (const [id, name, modes, controls] of cases) {
    await selectGame(page, name);
    const entry = page.locator("dialog.entry[open]");
    const buttons = entry.locator(".mode-select label:visible");
    await expect(buttons).toHaveText(modes);
    await expect(buttons.locator(".choice-icon svg")).toHaveCount(modes.length);
    expect(await buttons.evaluateAll(items => items.every(i => i.scrollWidth <= i.clientWidth + 2))).toBe(true);
    if (id === "checkers" || id === "tour") {
      const choices = entry.locator(id === "tour" ? "#tour-here .choice" : "#pg-level-field .choice");
      await expect(choices.first()).toBeVisible();
      for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 0.97 });
    }
    await capture(page, info, id);
    await page.locator("#entry-rules").click();
    await expect(page.locator(".game-guide h3")).toHaveText(controls ? ["기본 규칙", "조작법"] : ["기본 규칙"]);
    if (id === "checkers" || id === "pour") await capture(page, info, id + "-help");
    await page.locator(".game-guide .dialog-actions button").first().click();
    await page.locator("#setup-cancel").click();
  }
});
