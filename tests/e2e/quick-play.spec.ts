import { test, expect, type Page } from "@playwright/test";
import { chooseSetup, leaveTable, openOptions, finishSteps, selectGame, commitSetup } from "./library";
import { roomPin, server } from "./online-directory";

test.setTimeout(120000);

async function confirmStart(page: Page, game: string, mode: "ai" | "local" | "net" = "ai") {
  const dialog = await chooseSetup(page, game, mode);
  const start = dialog.getByRole("button", { name: "시작", exact: true });
  await expect(dialog.locator("#choose-title")).toHaveText(game);
  await expect(start).toBeInViewport({ ratio: .98 });
  await expect(page.locator("#board, dialog.net-lobby[open]")).toHaveCount(0);
  await start.click();
  await expect(dialog).toHaveCount(0, { timeout: 30000 });
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", error => { throw error; });
  await page.goto("/");
});

test("local chess waits for Start before opening the two-player board", async ({ page }, info) => {
  await confirmStart(page, "체스", "local");
  await expect(page.locator(".chess-game #board canvas")).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(page.locator(".chess-game .player small")).toHaveText(["플레이어 1", "플레이어 2"]);
  await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 20000 });
  await page.screenshot({ path: info.outputPath("chess-local.png"), animations: "disabled" });
});

test("a host without extra options still confirms Start before creating a four-digit room", async ({ page }, info) => {
  await server.attach(page);
  const lobby = page.locator("dialog.net-lobby[open]");
  for (const game of ["체스", "세계마블", "도둑잡기"]) {
    await confirmStart(page, game, "net");
    await roomPin(page);
    await expect(lobby.locator("h2")).toContainText(game);
    await expect(lobby).not.toContainText(/IP 주소|코드를 아는 사람|친구에게만/);
    await expect(lobby.locator("#net-room-code")).toBeInViewport({ ratio: .99 });
    await expect(lobby.locator("#net-start")).toBeInViewport({ ratio: .98 });
    if (game === "체스") await page.screenshot({ path: info.outputPath("chess-room.png"), animations: "disabled" });
    await lobby.locator("#net-cancel").click();
    await expect(page.locator("main.library")).toBeVisible();
  }
  await page.locator("#join-room").click();
  await expect(lobby.locator("#net-pin")).toHaveAttribute("maxlength", "4");
  await expect(lobby).not.toContainText(/IP 주소|코드를 아는 사람|친구에게만/);
  await page.screenshot({ path: info.outputPath("join.png"), animations: "disabled" });
});

test("setup retains AI choices, local seat counts and online match options", async ({ page }, info) => {
  await server.attach(page);
  const settings = page.locator("dialog.entry[open]");
  await chooseSetup(page, "체스", "ai");
  const levels = settings.locator("#chess-difficulty + .choice-group");
  const colors = settings.locator("#chess-color + .choice-group");
  await expect(levels).toBeVisible();
  await expect(levels.locator("[aria-pressed=true]")).toHaveCount(1);
  await expect(colors).toBeHidden();
  await levels.locator('[data-value="hard"]').click();
  await openOptions(page);
  await expect(page.locator("main.table-preparation")).toBeVisible();
  await expect(settings.locator(".chosen-mode")).toHaveCount(0);
  await expect(settings.locator("#chess-difficulty")).toHaveValue("hard");
  await expect(levels).toBeHidden();
  await expect(colors).toBeVisible();
  await expect(colors.locator("[aria-pressed=true]")).toHaveCount(0);
  await chooseSetup(page, "세계마블", "local");
  await expect(settings.locator("#tour-human-field")).toBeHidden();
  await openOptions(page);
  const seats = settings.locator('.step-picker[data-step="tour-humans"] .choice[data-value="3"]');
  await seats.click();
  await expect(settings.locator('.step-picker[data-step="tour-opponents"] .choice')).toHaveCount(2);
  await expect(settings.locator("#tour-humans")).toHaveValue("3");
  await page.screenshot({ path: info.outputPath("local-count.png"), animations: "disabled" });
  await settings.locator("#setup-back").click();
  await expect(seats).toHaveAttribute("aria-pressed", "true");
  expect(await selectGame(page, "오목", "local")).toBe(true);
  await expect(settings.locator(".rule-option, #ai-color")).toHaveCount(0);
  await expect(settings.locator("button.primary")).toBeVisible();
  await chooseSetup(page, "중력축구", "net");
  await expect(settings.locator("#so-goals + .choice-group")).toBeHidden();
  await openOptions(page);
  await expect(settings.locator("#so-goals + .choice-group")).toBeVisible();
  await expect(page.locator(".net-lobby")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("net-goals.png"), animations: "disabled" });
  await commitSetup(page);
  await roomPin(page);
  await expect(settings).toHaveCount(0);
});


async function openHelp(page: Page, title: string, touch: boolean) {
  const button = page.getByRole("button", { name: "게임 방법", exact: true });
  await expect(button).toHaveId("pg-help");
  const pause = (await page.locator("#pg-pause").boundingBox())!;
  const help = (await button.boundingBox())!;
  expect(help.x).toBeGreaterThan(pause.x + pause.width);
  expect(help.y).toBeCloseTo(pause.y, 0);
  expect(help.width).toBeGreaterThanOrEqual(44);
  await expect(button).toBeInViewport({ ratio: .99 });
  if (touch) await button.tap();
  else await button.click();
  const guide = page.locator("dialog.game-guide[open]");
  await expect(guide.locator("h2")).toHaveText(title);
  await expect(guide.locator(".guide-goal")).toBeVisible();
  await expect(page.locator("dialog.pause-menu")).toHaveCount(0);
  await expect(page.locator("main.game-layout[data-menu-paused]")).toHaveCount(1);
  return guide;
}

for (const name of ["2048", "프리셀"]) {
  test(`${name} waits for Start even without options and returns to the same game after help`, async ({ page }, info) => {
    await confirmStart(page, name);
    const canvas = page.locator("#board canvas").first();
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
    if (name === "2048") {
      await canvas.focus();
      for (const key of ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"]) {
        await page.keyboard.press(key);
        await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 15000 });
        if (await page.locator("#move-count").textContent() !== "0수") break;
      }
      await expect(page.locator("#move-count")).not.toHaveText("0수");
    }
    const original = await canvas.elementHandle();
    await page.screenshot({ path: info.outputPath("solo.png"), animations: "disabled" });
    const guide = await openHelp(page, name, info.project.name === "mobile");
    await page.screenshot({ path: info.outputPath("solo-help.png"), animations: "disabled" });
    if (name === "2048") await page.goBack();
    else await guide.getByRole("button", { name: "확인" }).click();
    await expect(guide).toHaveCount(0);
    await expect(page.locator("[data-menu-paused]")).toHaveCount(0);
    expect(await original!.evaluate(element => element.isConnected)).toBe(true);
    await leaveTable(page);
  });
}

test("table help shows the new janggi draws without points and two passes end the game", async ({ page }, info) => {
  expect(await selectGame(page, "장기", "local")).toBe(true);
  await page.locator('.step-picker[data-step="jg-formation"] .choice').first().click();
  await expect(page.locator(".step-picker")).toHaveAttribute("data-step", "jg-formation-2");
  await finishSteps(page);
  await expect(page.locator("#board canvas")).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  const players = page.locator(".janggi-game .player");
  await expect(players).toHaveCount(2);
  await expect(players.locator("b")).toHaveCount(0);
  await expect(page.locator(".game-sidebar")).not.toContainText(/\d+점|점수/);
  await page.screenshot({ path: info.outputPath("janggi.png"), animations: "disabled" });
  const guide = await openHelp(page, "장기", info.project.name === "mobile");
  await guide.locator("summary").filter({ hasText: "무승부" }).click();
  await expect(guide).toContainText("200수");
  await expect(guide).not.toContainText(/점수|1\.5 덤/);
  await guide.locator(".dialog-actions button").click();
  await expect(page.locator("[data-menu-paused]")).toHaveCount(0);
  const pass = page.locator("#jg-pass");
  await pass.click();
  await expect(page.locator("#move-count")).toHaveText("1수");
  await expect(pass).toBeEnabled({timeout: 20000});
  await pass.click();
  await expect(page.locator("#jg-final")).toContainText("무승부 — 양쪽 한수쉼");
  await expect(page.locator(".board-finale")).toContainText("무승부", {timeout: 15000});
  await page.screenshot({ path: info.outputPath("janggi-draw.png"), animations: "disabled" });
  await page.goBack();
  await expect(page.locator("main.library")).toBeVisible();
  await expect(page.locator(".board-finale, dialog.pause-menu")).toHaveCount(0);
});

for (const [name, hud] of [["두더지 잡기", ""], ["배드민턴", "aside.game-sidebar"], ["땅따먹기", ".ld-clock"]]) {
  test(`table help pauses ${name} directly and keeps the controls clear`, async ({ page }, info) => {
    expect(await selectGame(page, name)).toBe(true);
    if (name === "두더지 잡기") await expect(page.locator(".stage-card")).toHaveCount(3);
    if (name === "땅따먹기") await finishSteps(page);
    else await commitSetup(page);
    const board = page.locator("#board");
    await expect(board.locator("canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 60000 });
    if (hud) {
      const label = page.locator(hud);
      await expect(label).toBeVisible();
      const control = (await page.locator("#pg-help").boundingBox())!;
      expect((await label.boundingBox())!.x).toBeGreaterThan(control.x + control.width);
    }
    await page.screenshot({ path: info.outputPath("timed.png"), animations: "disabled" });
    const guide = await openHelp(page, name, info.project.name === "mobile");
    await expect(board).toHaveAttribute("data-paused", "true");
    const time = await page.locator("#move-count").textContent();
    await page.waitForTimeout(1150);
    await expect(board).toHaveAttribute("data-paused", "true");
    await expect(page.locator("#move-count")).toHaveText(time!);
    await guide.locator(".dialog-actions button").click();
    await expect(board).toHaveAttribute("data-paused", "false");
    await leaveTable(page);
  });
}

test("table help preserves the water puzzle's stage picker and its instructions", async ({ page }, info) => {
  await chooseSetup(page, "물 나누기");
  const stage = page.locator("dialog.entry .stage-card").first();
  await expect(stage).toBeHidden();
  await page.locator("#entry-rules").click();
  const guide = page.locator("dialog.game-guide[open]");
  await expect(guide.locator("h2")).toHaveText("물 나누기");
  await guide.locator(".dialog-actions button").click();
  await openOptions(page);
  await expect(stage).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#board")).toHaveCount(0);
  await expect(page.locator("dialog.entry button.primary")).toBeHidden();
  await stage.click();
  await expect(page.locator("dialog.entry")).toHaveCount(0);
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 60000 });
  await openHelp(page, "물 나누기", info.project.name === "mobile");
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await leaveTable(page);
});

test("the final online choice opens the room once, including branches that have no more questions", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await server.attach(page);
  const lobby = page.locator("dialog.net-lobby[open]");
  for (const [game, answers] of [
    ["님 게임", { "pg-variant": "31" }],
    ["주사위 대륙 쟁탈전", { "cq-mode": "turns" }],
    ["다빈치 코드", { "pg-set-jokers": "false", "pg-set-helper": "true" }],
  ] as const) {
    await selectGame(page, game, "net");
    await expect(lobby).toHaveCount(0);
    await finishSteps(page, answers);
    await roomPin(page);
    await expect(lobby).toHaveCount(1);
    await expect(lobby.locator("h2")).toContainText(game);
    await expect(page.locator("dialog.entry, #board")).toHaveCount(0);
    await lobby.locator("#net-cancel").click();
    await expect(page.locator("main.library")).toBeVisible();
  }
});
