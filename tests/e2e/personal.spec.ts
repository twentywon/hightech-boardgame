import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { openOptions } from "./library";

test.setTimeout(160000);
const capture = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
const back = (page: Page) => page.evaluate(() => { window.dispatchEvent(new Event("wtg-back")); });

test("profile: five seconds of silence, first name, sound preferences and relaunch", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const media: HTMLAudioElement[] = [];
    const nativePlay = HTMLAudioElement.prototype.play;
    const effects: boolean[] = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      effects.push(!!document.getElementById("wtg-intro"));
      start.call(this, when);
    };
    const duringIntro: boolean[] = [];
    Object.assign(window, { musicAttempts: media, effects, duringIntro });
    HTMLAudioElement.prototype.play = function () {
      duringIntro.push(!!document.getElementById("wtg-intro"));
      media.push(this);
      return nativePlay.call(this);
    };
  });
  await page.goto("/?intro=1", { waitUntil: "domcontentloaded" });
  const film = page.locator("#wtg-intro video");
  const attempts = () => page.evaluate(() => (window as unknown as { musicAttempts: HTMLAudioElement[] }).musicAttempts.length);
  const sounding = () => page.evaluate(() => (window as unknown as { musicAttempts: HTMLAudioElement[] }).musicAttempts.some(a => !a.paused));
  await expect(film).toBeVisible();
  const chimes = () => page.evaluate(() => (window as unknown as { effects: boolean[] }).effects);
  await page.waitForFunction(() => (document.querySelector("video")?.currentTime ?? 0) > 2.45, null, { timeout: 6000 });
  await expect(film).toHaveJSProperty("duration", 5);
  expect(await attempts()).toBe(0);
  expect(await chimes()).toEqual([]);
  // Capturing the frame may finish after the movie. Record the actual time
  // of each play request so the rest of the intro is covered as well.
  await page.screenshot({ path: info.outputPath("intro.png") });
  await expect(page.locator("#wtg-intro")).toHaveCount(0, { timeout: 6000 });
  await expect.poll(attempts).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as unknown as { duringIntro: boolean[] }).duringIntro)).not.toContain(true);
  if (process.env.APP_AUTOPLAY) {
    await expect.poll(sounding).toBe(true);
    await expect.poll(async () => (await chimes()).length).toBeGreaterThan(0);
  }
  expect(await chimes()).not.toContain(true);
  const first = page.locator(".first-nickname");
  const start = first.getByRole("button", { name: "시작하기" });
  await expect(first).toBeVisible();
  await capture(page, info, "first");
  await page.locator("#first-name").fill("   ");
  await expect(start).toBeDisabled();
  await page.locator("#first-name").fill("봄날");
  await start.click();
  await expect(page.locator("#join-room")).toHaveText("참가하기");
  await expect(page.locator("#join-room svg")).toBeVisible();
  await capture(page, info, "main");
  await page.locator("#personal").click();
  await expect.poll(sounding).toBe(true);
  await expect(page.locator("#personal-name")).toHaveValue("봄날");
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
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(film).toBeVisible();
  await expect(page.locator("#wtg-intro")).toHaveCount(0, { timeout: 8000 });
  await expect(first).toHaveCount(0);
  expect(await attempts()).toBe(0);
  expect(await chimes()).toEqual([]);
  await page.locator("#personal").click();
  await expect(bgm).not.toBeChecked();
  await expect(sound).not.toBeChecked();
  await expect(page.locator("#personal-name")).toHaveValue("은하");
  await bgm.click();
  await sound.click();
  await expect.poll(sounding).toBe(true);
  await back(page);
  await page.locator("#join-room").click();
  await expect(page.locator("#net-name")).toHaveCount(0);
  await expect(page.locator(".net-join input")).toHaveCount(1);
  await capture(page, info, "join");
  await back(page);
  await expect(page.locator(".net-lobby")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("personal: exit stays separate from the profile", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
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
  const all = ["AI 대전", "로컬 멀티", "온라인 방 만들기"];
  const cases: [string, string, string[], boolean][] = [
    ["checkers", "체커", all, false], ["yacht", "요트 다이스", all, true],
    ["tour", "세계마블", all, true], ["pour", "물 나누기", [], true],
    ["oldmaid", "도둑잡기", [all[0], all[2]], false],
  ];
  for (const [id, name, modes, controls] of cases) {
    await page.getByRole("button", { name: `${name} 살펴보기`, exact: true }).click();
    const entry = page.locator("dialog.entry[open]");
    const buttons = page.locator(".mode-choices button");
    await expect(buttons).toHaveText(modes);
    await expect(buttons.locator("svg")).toHaveCount(modes.length);
    expect(await buttons.evaluateAll(items => items.every(i => i.scrollWidth <= i.clientWidth + 2))).toBe(true);
    if (modes.length) await buttons.first().click();
    if (id === "checkers" || id === "tour") {
      const choices = entry.locator(id === "tour" ? "#tour-difficulty-field .choice" : "#pg-level-field .choice");
      await expect(choices).toHaveCount(3);
      await expect(entry.locator("#tour-opponents + .choice-group")).toBeHidden();
      for (const choice of await choices.all()) await expect(choice).toBeInViewport({ ratio: 0.97 });
    }
    await capture(page, info, id);
    await page.locator("#entry-rules").click();
    await expect(page.locator(".game-guide h3")).toHaveText(controls ? ["기본 규칙", "조작법"] : ["기본 규칙"]);
    if (id === "checkers" || id === "pour") await capture(page, info, id + "-help");
    await page.locator(".game-guide .dialog-actions button").first().click();
    if (id === "tour") {
      await openOptions(page);
      await expect(entry.locator("#tour-difficulty-field")).toBeHidden();
      const counts = entry.locator("#tour-opponents + .choice-group .choice");
      await expect(counts).toHaveCount(3);
      for (const count of await counts.all()) await expect(count).toBeInViewport({ ratio: .97 });
    }
    await page.locator("#setup-cancel").click();
    await expect(page.locator("main.library")).toBeVisible();
  }
});
