import { test, expect, type Page } from "@playwright/test";
import { leaveTable, selectGame } from "./library";
import { roomPin, server } from "./online-directory";

test.setTimeout(120000);

async function observeEntries(page: Page) {
  // Count even short-lived setup dialogs that would be missed by a final screenshot.
  await page.evaluate(() => {
    let count = 0;
    new MutationObserver(changes => {
      for (const change of changes) for (const node of change.addedNodes) {
        if (node instanceof HTMLDialogElement && node.classList.contains("entry")) count++;
      }
    }).observe(document.body, { childList: true, subtree: true });
    Object.assign(window, { countEntries: () => count });
  });
  return () => page.evaluate(() => (window as Window & typeof globalThis & { countEntries(): number }).countEntries());
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", error => { throw error; });
  await page.goto("/");
});

test("quick play goes from local chess to a two-player board without mounting setup", async ({ page }, info) => {
  const entries = await observeEntries(page);
  expect(await selectGame(page, "체스", "local")).toBe(false);
  await expect(page.locator(".chess-game #board canvas")).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await expect(page.locator(".chess-game .player small")).toHaveText(["플레이어 1", "플레이어 2"]);
  await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 20000 });
  expect(await entries()).toBe(0);
  await page.screenshot({ path: info.outputPath("chess-local.png"), animations: "disabled" });
});

test("quick play opens the host lobby directly and keeps four-digit participation", async ({ page }, info) => {
  await server.attach(page);
  const entries = await observeEntries(page);
  const lobby = page.locator("dialog.net-lobby[open]");
  for (const game of ["체스", "세계마블", "도둑잡기"]) {
    expect(await selectGame(page, game, "net")).toBe(false);
    await roomPin(page);
    await expect(lobby.locator("h2")).toContainText(game);
    await expect(lobby).not.toContainText(/IP 주소|코드를 아는 사람|친구에게만/);
    await expect(lobby.locator("#net-room-code")).toBeInViewport({ ratio: .99 });
    await expect(lobby.locator("#net-start")).toBeInViewport({ ratio: .98 });
    if (game === "체스") await page.screenshot({ path: info.outputPath("chess-room.png"), animations: "disabled" });
    await lobby.locator("#net-cancel").click();
    await expect(page.locator("main.library")).toBeVisible();
  }
  expect(await entries()).toBe(0);
  await page.locator("#join-room").click();
  await expect(lobby.locator("#net-pin")).toHaveAttribute("maxlength", "4");
  await expect(lobby).not.toContainText(/IP 주소|코드를 아는 사람|친구에게만/);
  await page.screenshot({ path: info.outputPath("join.png"), animations: "disabled" });
});

test("quick play retains AI choices, local seat counts and online match options", async ({ page }, info) => {
  await server.attach(page);
  const settings = page.locator("dialog.entry[open]");
  expect(await selectGame(page, "체스", "ai")).toBe(true);
  await expect(settings.locator("#chess-options .choice-group").first()).toBeVisible();
  expect(await selectGame(page, "세계마블", "local")).toBe(true);
  await settings.locator("#tour-human-field").getByRole("button", { name: "3명" }).click();
  await expect(settings.locator("#tour-humans")).toHaveValue("3");
  await page.screenshot({ path: info.outputPath("local-count.png"), animations: "disabled" });
  expect(await selectGame(page, "오목", "local")).toBe(true);
  await expect(settings.locator(".rule-option")).toBeVisible();
  expect(await selectGame(page, "중력축구", "net")).toBe(true);
  await expect(settings.locator("#so-goals + .choice-group")).toBeVisible();
  await expect(page.locator(".net-lobby")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("net-goals.png"), animations: "disabled" });
  await settings.locator("#so-start").click();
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
  test(`quick play opens ${name} directly, offers help and returns to the same game`, async ({ page }, info) => {
    const entries = await observeEntries(page);
    expect(await selectGame(page, name)).toBe(false);
    const canvas = page.locator("#board canvas").first();
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
    expect(await entries()).toBe(0);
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
  await expect(page.locator("#jg-rival")).toBeVisible();
  await page.locator("#jg-start").click();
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
    await page.locator("dialog.entry button.primary").click();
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
  expect(await selectGame(page, "물 나누기")).toBe(true);
  const stage = page.locator("dialog.entry .stage-card").first();
  await expect(stage).toBeVisible();
  await page.locator("#entry-rules").click();
  const guide = page.locator("dialog.game-guide[open]");
  await expect(guide.locator("h2")).toHaveText("물 나누기");
  await guide.locator(".dialog-actions button").click();
  await stage.click();
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 60000 });
  await openHelp(page, "물 나누기", info.project.name === "mobile");
  await page.keyboard.press("Escape");
  await expect(guide).toHaveCount(0);
  await leaveTable(page);
});
