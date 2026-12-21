import { test, expect, type Page } from "@playwright/test";
import { selectGame } from "./library";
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
    }).observe(document.body, { childList: true });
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
