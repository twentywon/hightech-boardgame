import { chooseStone } from "./table-start";
import { test, expect } from "@playwright/test";
import { selectGame, chooseSetup, openOptions } from "./library";
import { server, roomPin } from "./online-directory";
import { games } from "../../src/core/catalog";

test("a tile offers modes and asks game settings in a window, without navigation or a game begun", async ({ page }, info) => {
  const errors: string[] = [], workers: string[] = [];
  let navigations = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("worker", (w) => workers.push(w.url()));
  // Pages loaded (a history entry pushed for the window is no navigation).
  page.on("load", () => navigations++);
  await page.goto("/");
  const url = page.url();
  await expect(page.locator(".game-card")).toHaveCount(games.length);
  await expect(page.locator(".game-card[aria-haspopup=dialog]")).toHaveCount(games.length);
  await expect(page.getByRole("button", { name: "개발 예정" })).toHaveCount(0);
  // No panel opens in the collection any more.
  await expect(page.locator(".featured")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "시작" })).toHaveCount(0);
  await page.screenshot({ path: `test-results/${info.project.name}-collection.png`, fullPage: true });

  await chooseSetup(page, "리버시");
  const window = page.locator("dialog[open]");
  await expect(window.getByRole("heading", { name: "리버시", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "리버시 대국 설정" })).toBeVisible();
  await expect(window.getByRole("button", { name: "시작" })).toHaveCount(1);
  await expect(window.getByLabel("AI 대전", { exact: true })).toBeChecked();
  await expect(window.locator(".mode-select")).toBeHidden();
  // The lists are chosen with buttons (the user asked); the list itself follows them, unseen.
  await window.getByRole("button", { name: "쉬움", exact: true }).click();
  await expect(window.getByLabel("AI 난이도")).toHaveValue("easy");
  await expect(window.getByRole("button", { name: "쉬움", exact: true })).toHaveAttribute("aria-pressed", "true");
  await window.getByLabel("AI 난이도").selectOption("normal");
  await expect(window.getByRole("button", { name: "보통", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(window.getByLabel("플레이어 색상")).toBeHidden();
  // The collection stays visible while choosing the mode and difficulty.
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.locator("main.entry-backdrop, main.game-layout")).toHaveCount(0);
  await expect(page.locator("main.library")).toBeVisible();
  await page.screenshot({ path: `test-results/${info.project.name}-entry-reversi.png` });
  await openOptions(page);
  await expect(page.locator(".table-preparation")).toBeVisible();
  await expect(window.getByLabel("플레이어 색상")).toBeVisible();
  await expect(window.getByLabel("플레이어 색상")).toHaveValue("black");
  await expect(window.getByLabel("AI 난이도")).toBeHidden();
  await window.getByRole("button", { name: "나가기" }).click();
  await expect(page.locator("main.library")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "리버시 살펴보기" })).toBeFocused();

  // Another game: its start sits down with what was chosen in the window.
  await selectGame(page);
  await window.getByRole("button", { name: "시작", exact: true }).click();
  await chooseStone(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("canvas")).toHaveAttribute("aria-label", "3D 오목판", { timeout: 20000 });
  await expect(page.locator(".player").filter({ hasText: "컴퓨터" })).toHaveCount(1);
  expect(page.url()).toBe(url);
  expect(navigations).toBe(1);
  expect(errors).toEqual([]);
});

test("collection keeps its filters, supports keyboard/touch, and leaving a table comes back to its tile", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "보드게임", exact: true }).click();
  const gomoku = page.getByRole("button", { name: "오목 살펴보기", exact: true });
  await gomoku.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog[open]")).toBeVisible();
  // Escape closes the window and comes back to the collection, at the tile; so does the browser's back.
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(gomoku).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.goBack();
  await expect(page.locator("main.library")).toHaveCount(1);
  const reversi = page.getByRole("button", { name: "리버시 살펴보기" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator(".grid-page").first().locator(".game-entry")).toHaveCount(12);
  await expect(page.locator(".grid-genres [aria-pressed=true]")).toHaveAttribute("data-category", "보드게임");
  const people = page.locator(".grid-party [role=combobox]");
  const filter = async (label: string) => {
    await people.click();
    await page.getByRole("option", { name: label, exact:true }).click();
  };
  await page.getByRole("button", { name: "전체", exact: true }).click();
  // Games for one and games for two can be told apart, and looked at separately.
  await filter("1인용");
  await expect(page.getByRole("button", { name: "스파이더 살펴보기" })).toBeVisible();
  await expect(page.getByRole("button", { name: "오목 살펴보기", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "퍼즐게임", exact: true }).click();
  await expect(page.getByRole("button", { name: "스파이더 살펴보기" })).toBeHidden();
  await expect(page.getByRole("button", { name: "2048 살펴보기" })).toBeVisible();
  await filter("2인용");
  await expect(page.locator(".game-entry:not([hidden])")).toHaveCount(0);
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await filter("인원 전체");
  await expect(page.getByRole("button", { name: "오목 살펴보기", exact: true })).toHaveAttribute("aria-description", /2인용/);
  // A tap on a tile enters its game too.
  if (info.project.name === "mobile") {
    await reversi.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => new Promise<boolean>((done) => { const y = scrollY; setTimeout(() => done(scrollY === y), 300); }));
    const box = (await reversi.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  } else await reversi.click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.reload();
  await expect(page.locator(".featured")).toHaveCount(0);
  await expect(page.locator("main.library")).toHaveCount(1);
});

test("inline game selections keep independent preferences when storage writes are blocked", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("wtg.name.v1", "이전 이름");
    Storage.prototype.setItem = () => { throw Error("Storage disabled"); };
  });
  await page.goto("/");
  await page.locator("#personal").click();
  await expect(page.locator("#personal-name")).toHaveValue("이전 이름");
  await page.locator("#personal-name").fill("새 이름");
  await page.locator(".pref-close").click();
  await page.locator("#personal").click();
  await expect(page.locator("#personal-name")).toHaveValue("새 이름");
  await page.locator(".pref-close").click();
  await selectGame(page);
  await page.getByLabel("AI 난이도").selectOption("hard");
  await expect(page.getByLabel("플레이어 색상")).toHaveCount(0);
  await chooseSetup(page, "리버시");
  await expect(page.getByLabel("AI 난이도")).toHaveValue("normal");
  await page.getByLabel("AI 난이도").selectOption("easy");
  await selectGame(page);
  await expect(page.getByLabel("AI 난이도")).toHaveValue("hard");
  await expect(page.getByLabel("플레이어 색상")).toHaveCount(0);
  await chooseSetup(page, "리버시");
  await expect(page.getByLabel("AI 난이도")).toHaveValue("easy");
});

test("the sheet offers only supported modes, applies them to settings and starts the chosen game", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await server.attach(page);
  const sheet = page.locator("dialog.mode-sheet[open]");
  const dialog = page.locator("dialog.entry[open]");
  await page.getByRole("button", { name: "도둑잡기 살펴보기", exact: true }).click();
  await expect(sheet.locator(".mode-choices button")).toHaveText(["AI 대전", "온라인 방 만들기"]);
  await sheet.getByRole("button", { name: "온라인 방 만들기" }).click();
  await expect(page.locator("dialog.net-lobby")).toHaveCount(0);
  await dialog.getByRole("button", { name: "시작", exact: true }).click();
  await roomPin(page);
  await expect(dialog).toHaveCount(0);
  await page.locator("#net-cancel").click();
  await expect(page.locator("main.library")).toBeVisible();
  await selectGame(page, "중력축구", "net");
  await expect(dialog.locator("#so-wifi")).toBeHidden();
  await expect(dialog.locator("#so-camps")).toBeHidden();
  await expect(dialog.locator("#so-level-field")).toBeHidden();
  await dialog.locator("#setup-cancel").click();
  await expect(page.locator("main.library")).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await selectGame(page, "세계마블", "local");
  await expect(dialog.locator("#tour-human-field")).toBeVisible();
  await dialog.locator("#tour-human-field").getByRole("button", { name: "3명" }).click();
  await expect(dialog.locator("#tour-humans")).toHaveValue("3");
  await page.screenshot({ path: info.outputPath("local.png"), animations: "disabled" });
  await dialog.locator("#setup-cancel").click();
  await selectGame(page, "세계마블", "ai");
  await expect(dialog.locator("#tour-human-field")).toBeHidden();
  await expect(dialog.locator("#tour-here")).toBeVisible();
  await selectGame(page, "오목", "local");
  await expect(dialog.locator("#ai-options")).toBeHidden();
  await dialog.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  await expect(page.locator("main.game-layout #board canvas")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".player").filter({ hasText: "플레이어 2" })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("miniature pages fit all 107 titles and support gestures, dots, keys and returning from setup", async ({ page }, info) => {
  test.setTimeout(100000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  const rail = page.locator("#game-rail");
  const dots = page.locator(".grid-dots button");
  const pages = page.locator(".grid-page");
  const current = (index: number) => expect(dots.nth(index)).toHaveAttribute("aria-current", "true");
  const ready = async (index: number) => {
    await current(index);
    const group = pages.nth(index);
    await expect(group).toBeInViewport({ ratio: .998 });
    await group.locator("img").evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
  };
  const capture = async (name: string) => {
    await page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  };
  await expect(dots).toHaveCount(Math.ceil(games.length / 12));
  await ready(0);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator(".grid-prev")).toBeDisabled();
  await capture("grid-home");
  await expect(rail.locator(".mini-title")).toHaveText(games.map(g => g.name));
  const fit = async () => {
    const layout = await rail.evaluate(el => {
      const problems: string[] = [];
      const entries = [...el.querySelectorAll<HTMLElement>(".game-entry")];
      for (const entry of entries) {
        const cell = entry.getBoundingClientRect();
        const name = entry.querySelector(".mini-title")!.getBoundingClientRect();
        const model = entry.querySelector("img")!;
        if (!getComputedStyle(model).filter.includes("drop-shadow")) problems.push(entry.textContent!);
        const img = model.getBoundingClientRect();
        if (name.left < cell.left - 1 || name.right > cell.right + 1 || name.bottom > cell.bottom + 1 ||
            img.height < 30 || img.top < cell.top - 1 || img.bottom > name.top + 1)
          problems.push(entry.textContent!);
      }
      return { problems, count: entries.length, height: document.documentElement.scrollHeight - innerHeight,
        width: document.documentElement.scrollWidth - innerWidth };
    });
    expect.soft(layout).toEqual({ problems: [], count: games.length, height: 0, width: 0 });
    for (const btn of await page.locator(".grid-genres button, .grid-party, #personal, .grid-pager").all())
      await expect.soft(btn).toBeInViewport({ ratio: .98 });
  };
  await fit();
  const box = (await rail.boundingBox())!;
  const x = (n: number) => box.x + box.width * n;
  const y = box.y + box.height * .3;
  if (info.project.name === "mobile") {
    const cdp = await page.context().newCDPSession(page);
    for (let i = 0; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: i ? "touchMove" : "touchStart",
        touchPoints: [{ x: x(.8 - i * .08), y }] });
      await page.waitForTimeout(25);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x(.8), y);
    await page.mouse.down();
    await page.mouse.move(x(.25), y, { steps: 10 });
    await page.mouse.up();
  }
  await expect(dots.first()).toHaveAttribute("aria-current", "false");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.waitForTimeout(650);
  await dots.first().click();
  await ready(0);
  for (let i = 1; i < Math.ceil(games.length / 12); i++) {
    await page.locator(".grid-next").click();
    await ready(i);
    await capture(`grid-${i + 1}`);
    await expect(pages.nth(i).locator(".game-card")).toHaveCount(Math.min(12, games.length - i * 12));
  }
  await expect(page.locator(".grid-next")).toBeDisabled();
  await capture("grid-last");
  await dots.nth(1).click();
  await ready(1);
  await selectGame(page, "세계마블", "local");
  await page.locator("#setup-cancel").click();
  await expect(page.locator("dialog.mode-sheet")).toHaveCount(0);
  await ready(1);
  await expect(page.locator("#select-game-15")).toBeFocused();
  await page.keyboard.press("Home");
  await ready(0);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#select-game-6")).toBeFocused();
  await page.keyboard.press("PageDown");
  await ready(1);
  await page.locator(".grid-prev").click();
  await ready(0);
  if (info.project.name === "mobile") {
    await page.setViewportSize({ width: 640, height: 320 });
    await fit();
    await capture("small");
  }
  expect(errors).toEqual([]);
});
