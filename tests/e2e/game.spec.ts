import { test, expect, type Page } from "@playwright/test";
import { tableAction, selectGame } from "./library";
import { chooseStone } from "./table-start";

test("menu, actual WebGL moves, pause and the new-game dialog", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "World Table Games", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "개발 예정" })).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-menu.png`,
    fullPage: true,
  });
  await selectGame(page, "오목", "local");
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  const canvas = page.locator("canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(500);
  const bounds = (await canvas.boundingBox())!;
  const mobile = info.project.name === "mobile";
  if (mobile) {
    await page.touchscreen.tap(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
  } else
    await canvas.click({
      position: { x: bounds.width / 2, y: bounds.height / 2 },
    });
  await expect(page.locator("#move-count")).toHaveText("1수");
  await expect(page.locator("#turn")).toContainText("백돌");
  await page.waitForTimeout(400);
  if (!mobile) {
    await canvas.click({
      position: { x: bounds.width / 2, y: bounds.height / 2 },
    });
    await expect(page.locator("#move-count")).toHaveText("1수");
  }
  await page.screenshot({
    path: `test-results/${info.project.name}-game.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  // Nothing is kept across a reload: no game is offered to continue.
  await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  await expect(page.locator("#settings, #camera")).toHaveCount(0);
  // The new-game dialog can be left without losing the game.
  await tableAction(page, "restart");
  await expect(page.locator("#allow-33, #ai-color")).toHaveCount(0);
  await page.getByRole("dialog").getByRole("button", { name: "계속하기" }).click();
  await expect(page.locator("#move-count")).toHaveText("1수");
  await tableAction(page, "restart");
  await page.getByRole("dialog").getByRole("button", { name: "새 게임 시작" }).click();
  await chooseStone(page, "white");
  await expect(page.locator(".player").first()).toContainText("플레이어 2");
  await expect(page.locator(".player").last()).toContainText("플레이어 1");
  await expect(page.locator("#move-count")).toHaveText("0수");
  await expect(page.getByRole("button", { name: /힌트/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("AI responds with default settings", async ({ page }, info) => {
  await page.goto("/");
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  const canvas = page.locator("canvas");
  await canvas.focus();
  // Initial software WebGL uploads precede Worker startup. Bound that separately
  // from the AI response instead of charging both to the default 5s assertion.
  const began = Date.now();
  const worker = page.waitForEvent("worker", { timeout: 15000 });
  await page.keyboard.press("Enter");
  await worker;
  await info.attach("ai-worker-start-delay", {
    body: JSON.stringify({ elapsedMs: Date.now() - began }),
    contentType: "application/json",
  });
  await expect(page.locator("#move-count")).toHaveText("2수");
  await expect(page.locator("#turn")).toContainText("흑돌");
});

test("three difficulties, white opening, next-game policy and persisted preferences", async ({
  page,
}, info) => {
  await page.goto("/");
  await selectGame(page);
  await expect(page.locator("#ai-options")).toBeVisible();
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await expect(page.locator("#ai-difficulty")).toHaveValue("normal");
  await expect(page.locator("#ai-difficulty").locator("option")).toHaveCount(3);
  await page.locator("#ai-difficulty + .choice-group [data-value=hard]").click();
  await expect(page.locator("#ai-color, #allow-33")).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-ai-options.png`,
    fullPage: true,
  });
  await page.reload();
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await expect(page.locator("#ai-difficulty")).toHaveValue("hard");
  await page.getByRole("button", { name: "시작" }).click();
  await expect(page.locator("dialog.stone-picker")).toBeVisible({ timeout: 45000 });
  const openingWorker = page.waitForEvent("worker", { timeout: 15000 });
  await chooseStone(page, "white");
  await openingWorker;
  await expect(page.locator(".player").first()).toContainText(
    "컴퓨터 · 어려움",
  );
  await expect(page.locator("#move-count")).toHaveText("1수");
  await expect(page.locator("#turn")).toContainText("백돌");
  // The dialog opens on the mode being played and applies its choices to the next game.
  await tableAction(page, "restart");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("AI 대전", { exact: true })).toBeChecked();
  await dialog.locator("#ai-difficulty + .choice-group [data-value=easy]").click();
  await dialog.getByRole("button", { name: "새 게임 시작" }).click();
  await expect(page.locator("dialog.stone-picker")).toBeVisible({ timeout: 45000 });
  const restartWorker = page.waitForEvent("worker", { timeout: 15000 });
  await chooseStone(page, "white");
  await restartWorker;
  await expect(page.locator(".player").first()).toContainText("컴퓨터 · 쉬움");
  await expect(page.locator("#move-count")).toHaveText("1수");
});

/** Sits down against the expert as black and plays the centre, so that it starts thinking. */
async function provoke(page: Page) {
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await page.locator("#ai-difficulty + .choice-group [data-value=hard]").click();
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  await page.locator("canvas").focus();
  await expect(async () => {
    await page.keyboard.press("Enter");
    await expect(page.locator("#move-count")).not.toHaveText("0수", { timeout: 500 });
  }).toPass({ timeout: 15000 });
}
// @alone: it measures how evenly frames come, which other browsers running beside it would spoil.
test("expert Worker keeps animation frames alive; menu and a new game discard old work @alone", async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await page.goto("/");
  await provoke(page);
  await expect
    .poll(() => workers.length, { timeout: 15000 })
    .toBeGreaterThan(0);
  const ticks = await page.evaluate(async () => {
    const gaps: number[] = [];
    let last = performance.now(),
      alive = true;
    function tick(t: number) {
      gaps.push(t - last);
      last = t;
      if (alive) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    await new Promise((r) => setTimeout(r, 1600));
    alive = false;
    return { count: gaps.length, max: Math.max(...gaps) };
  });
  await info.attach("worker-frame-measurement", {
    body: JSON.stringify(ticks),
    contentType: "application/json",
  });
  expect(ticks.count).toBeGreaterThan(5);
  expect(ticks.max).toBeLessThan(1000);
  await expect(page.locator("#move-count")).toHaveText("2수", { timeout: 20000 });
  // Start another expert calculation, then begin a fresh local game from the dialog.
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(async () => {
    await page.keyboard.press("Enter");
    await expect(page.locator("#move-count")).toHaveText("3수", { timeout: 500 });
  }).toPass({ timeout: 15000 });
  await tableAction(page, "restart");
  await page.getByRole("dialog").getByLabel("로컬 멀티", { exact: true }).check();
  await page.getByRole("dialog").getByRole("button", { name: "새 게임 시작" }).click();
  await chooseStone(page);
  await expect(page.locator("#move-count")).toHaveText("0수");
  await page.waitForTimeout(3400);
  await expect(page.locator("#move-count")).toHaveText("0수");
  // The same when leaving for the collection in the middle of a search.
  await tableAction(page, "back");
  await expect(page.locator("main.library")).toBeVisible();
  await provoke(page);
  await tableAction(page, "back");
  await expect(page.locator("main.library")).toBeVisible();
  await selectGame(page, "오목", "local");
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  await page.waitForTimeout(3400);
  await expect(page.locator("#move-count")).toHaveText("0수");
});

test("stone choices appear only on the board and can be cancelled before play", async ({ page }, info) => {
  test.setTimeout(120000);
  await page.goto("/");
  await selectGame(page);
  await expect(page.locator("#ai-color, #allow-33, dialog.stone-picker, #board")).toHaveCount(0);
  await page.locator("dialog.entry #start").click();
  const picker = page.locator("main.game-layout dialog.stone-picker");
  await expect(picker).toBeVisible({ timeout: 45000 });
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator("#move-count")).toHaveText("0수");
  await expect(page.locator("dialog.entry, .table-opening")).toHaveCount(0);
  await expect(picker.locator("[data-stone]")).toHaveCount(2);
  await expect(picker.locator("[data-stone=black]")).toContainText("선공");
  await expect(picker.locator("[data-stone=white]")).toContainText("후공");
  await page.screenshot({ path: info.outputPath("on-board-colour.png") });
  await expect(picker.getByRole("button", { name: /닫기|나가기/ })).toHaveCount(0);
  await picker.getByRole("button", { name: "뒤로" }).click();
  await page.locator("#setup-cancel").click();
  await expect(page.locator("main.library")).toBeVisible();
  await expect(page.locator("dialog.stone-picker, #board")).toHaveCount(0);
});

test("double threes are allowed without a rule toggle", async ({ page }) => {
  await page.goto("/");
  await selectGame(page, "오목", "local");
  await expect(page.locator("#allow-33")).toHaveCount(0);
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  await page.locator("canvas").focus();
  const count = page.locator("#move-count");
  /** Walks the cursor from the centre and places a stone there. */
  const put = async (keys: string[], moves: number) => {
    // Past the input lock, so that no key of the walk is dropped.
    await page.waitForTimeout(450);
    await expect(async () => {
      for (const key of keys) await page.keyboard.press(key);
      await page.keyboard.press("Enter");
      await expect(count).toHaveText(`${moves}수`, { timeout: 500 });
    }).toPass({ timeout: 15000 });
  };
  const far = (side: string) => Array<string>(5).fill(side);
  await put(["ArrowUp"], 1);
  await put(far("ArrowLeft"), 2);
  await put(["ArrowDown"], 3);
  await put([...far("ArrowLeft"), "ArrowUp"], 4);
  await put(["ArrowLeft"], 5);
  await put([...far("ArrowLeft"), "ArrowDown"], 6);
  await put(["ArrowRight"], 7);
  await put(far("ArrowRight"), 8);
  // H8 makes an open three across and another down.
  await put([], 9);
});

test("AI selection remains usable when storage writes are blocked", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Storage disabled");
    };
  });
  await page.goto("/");
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await page.locator("#ai-difficulty + .choice-group [data-value=hard]").click();
  // Leaving the window and coming back keeps the difficulty in memory.
  await selectGame(page);
  await expect(page.locator("input[name=mode][value=ai]")).toBeChecked();
  await expect(page.locator("#ai-difficulty")).toHaveValue("hard");
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page, "white");
  await expect(page.locator(".player").first()).toContainText(
    "컴퓨터 · 어려움",
  );
  await expect(page.locator("#move-count")).toHaveText("1수");
});
