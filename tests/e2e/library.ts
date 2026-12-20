import { expect, type Page } from "@playwright/test";

/** Open the game and choose a supported mode before touching its detail settings. */
export async function selectGame(page: Page, name = "오목", mode: "ai" | "local" | "net" = "ai") {
  if (await page.locator("main.game-layout, main.entry-backdrop").count())
    await page.evaluate(() => {
      const leave = document.querySelector<HTMLButtonElement>("dialog.entry[open] #setup-cancel");
      if (leave) return leave.click();
      document.querySelector<HTMLButtonElement>("#resume")?.click();
      document.querySelectorAll("dialog").forEach((d) => d.remove());
      document.querySelector<HTMLButtonElement>("main.game-layout #back")?.click();
    });
  await page.locator("dialog.entry[open]").waitFor({ state: "detached" });
  if (await page.locator("dialog.mode-sheet[open]").count()) await page.locator(".mode-head button").click();
  const card = page.getByRole("button", { name: `${name} 살펴보기`, exact: true });
  await expect(card).toBeVisible();
  await card.click();
  if (await page.locator("dialog.mode-sheet[open]").count()) await page.locator(`.mode-choices [data-play="${mode}"]`).click();
  await expect(page.locator("dialog.entry[open]")).toBeVisible();
  // The window opens with an animation: what is in it is not to be pressed before it has come to rest.
  await page.waitForFunction(() => {
    const dialog = document.querySelector("dialog[open]");
    return !document.documentElement.dataset.menuMotion && !!dialog && dialog.getAnimations({ subtree: true }).every((animation) => animation.playState === "finished");
  });
}

/**
 * Test-only: the page's clock runs `factor` times faster (`performance.now` and the delays of `setTimeout` and
 * `setInterval`), so a whole game's animations and the computer's pauses pass quickly without any change to the game.
 * Use it for long play-throughs (a whole game against the computer); a software-drawn page otherwise needs many
 * minutes, more when several browsers run at once. Call before `page.goto`.
 */
export async function fastClock(page: Page, factor = 6) {
  await page.addInitScript((k) => {
    const now = performance.now.bind(performance),
      start = now();
    performance.now = () => start + (now() - start) * k;
    const timeout = window.setTimeout,
      interval = window.setInterval;
    window.setTimeout = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => timeout(fn, (ms ?? 0) / k, ...rest)) as typeof setTimeout;
    window.setInterval = ((fn: TimerHandler, ms?: number, ...rest: unknown[]) => interval(fn, (ms ?? 0) / k, ...rest)) as typeof setInterval;
  }, factor);
}

/** A single press of 나가기 returns to the collection. */
export async function leaveTable(page: Page) {
  await tableAction(page, "back");
  await expect(page.locator("main.library")).toBeVisible();
}

/** Open the table menu using the same controls as the player. */
export async function tableAction(page: Page, id: "rules" | "restart" | "back") {
  if (id === "rules" && await page.locator("dialog.entry[open]").count()) {
    await page.locator("dialog.entry").getByRole("button", { name: "게임 방법" }).click();
    return;
  }
  await page.locator("#pg-pause").click();
  await page.locator(`dialog.pause-menu #${id}`).click();
}
