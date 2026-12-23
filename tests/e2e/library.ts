import { expect, type Locator, type Page } from "@playwright/test";

/** The table has Back only. Exit to the collection from the first step. */
export async function leaveSetup(page: Page) {
  const sheet = page.locator("dialog.entry[open]");
  while (await sheet.locator("#setup-back").count()) {
    await sheet.locator("#setup-back").click();
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
  }
  await sheet.locator("#setup-cancel").click();
  await expect(sheet).toHaveCount(0);
}

/** Choose a mode and return the open setup dialog before the player presses Start. */
export async function chooseSetup(page: Page, name = "오목", mode: "ai" | "local" | "net" = "ai") {
  if (await page.locator("dialog.entry[open]").count()) await leaveSetup(page);
  if (await page.locator("main.game-layout, main.entry-backdrop").count())
    await page.evaluate(() => {
      const leave = document.querySelector<HTMLButtonElement>("dialog.net-lobby[open] #net-cancel");
      if (leave) return leave.click();
      document.querySelector<HTMLButtonElement>("#resume")?.click();
      document.querySelectorAll("dialog").forEach((d) => d.remove());
      document.querySelector<HTMLButtonElement>("main.game-layout #back")?.click();
    });
  await page.locator("dialog.entry[open]").waitFor({ state: "detached" });
  if (await page.locator("dialog.mode-sheet[open]").count()) await page.locator(".mode-close").click();
  const card = page.getByRole("button", { name: `${name} 살펴보기`, exact: true });
  await expect(card).toBeVisible();
  await card.click();
  if (await page.locator("dialog.mode-sheet[open]").count()) await page.locator(`.mode-choices [data-play="${mode}"]`).click();
  const entry = page.locator("dialog.entry[open]");
  const next = mode === "net" ? "dialog.net-lobby[open]" : "main.game-layout";
  await expect(entry.or(page.locator(next))).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => {
    const dialog = document.querySelector("dialog.entry[open]");
    return !document.documentElement.dataset.menuMotion && (!dialog ||
      dialog.getAnimations({ subtree: true }).every(animation => animation.playState === "finished"));
  });
  await expect(entry).toBeVisible();
  await expect(entry.locator("button.primary")).toBeVisible();
  return entry;
}

/** Advance the mode sheet only when the game has options to choose at the table. */
export async function openOptions(page: Page) {
  const first = page.locator("dialog.entry[open][data-details]:not(.table-options)");
  if (await first.count()) {
    await first.locator("button.primary").click();
    await expect(page.locator("dialog.table-options[open]")).toBeVisible({ timeout: 45000 });
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
  }
}

/** Stop at the last configurable step, or confirm a game with no options. */
export async function selectGame(page: Page, name = "오목", mode: "ai" | "local" | "net" = "ai") {
  const entry = await chooseSetup(page, name, mode);
  if (await entry.evaluate(el => el.hasAttribute("data-details"))) {
    await openOptions(page);
    return true;
  }
  if (name === "오목" || !await entry.evaluate(el => el.classList.contains("confirm-only"))) return true;
  await entry.locator("button.primary").click();
  await expect(entry).toHaveCount(0, { timeout: 30000 });
  return false;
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
    await page.locator("dialog.entry #entry-rules").click();
    return;
  }
  await page.locator("#pg-pause").click();
  await page.locator(`dialog.pause-menu #${id}`).click();
}

/** The shared row sits inside the screen margin and must not cover a HUD or another action. */
export async function expectAssists(page: Page, ids: string[]) {
  const group = page.getByRole("group", { name: "보조 조작" });
  for (const id of ids) await expect(group.locator("#" + id)).toBeInViewport({ ratio: .99 });
  const metrics = await group.evaluate(el => {
    const r = el.getBoundingClientRect();
    const obstacles = document.querySelectorAll(".game-sidebar, .board-controls button:not(.sr-only), #move-count");
    const overlap = [...obstacles].filter(item => {
      const b = item.getBoundingClientRect();
      return b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
    }).map(item => item.id || item.className);
    return { right: innerWidth - r.right, bottom: innerHeight - r.bottom, overlap };
  });
  expect.soft(metrics.right).toBeGreaterThanOrEqual(14);
  expect.soft(metrics.right).toBeLessThan(45);
  expect.soft(metrics.bottom).toBeGreaterThan(8);
  expect.soft(metrics.bottom).toBeLessThan(40);
  expect.soft(metrics.overlap).toEqual([]);
}

/** Tap a stage or the option matching the form's cached value. The table
 * initially shows every option as unpressed. */
export async function commitSetup(page: Page, press: (control: Locator) => Promise<void> = control => control.click()) {
  const sheet = page.locator("dialog.entry[open]");
  if (!await sheet.count()) return;
  if (await sheet.locator(".step-picker").count()) return finishSteps(page);
  if (await sheet.evaluate(el => el.classList.contains("table-options"))) {
    await expect(sheet.getByRole("button", { name: /^(시작|다음)$/ })).toHaveCount(0);
    const stages = sheet.locator(".stage-card:visible");
    if (await stages.count()) return press(stages.first());
    const group = sheet.locator(".choice-group:visible");
    const index = await group.evaluate(el => (el.previousElementSibling as HTMLSelectElement).selectedIndex);
    await press(group.locator(".choice").nth(index));
  } else {
    await press(sheet.locator("button.primary"));
  }
}

/** Choose the requested values in order, retaining the current value of unspecified fields. */
export async function finishSteps(page: Page, values: Record<string, string> = {}) {
  const sheet = page.locator("dialog.table-options[open]");
  const question = sheet.locator(".step-picker");
  await expect(question).toBeVisible();
  const remaining = new Set(Object.keys(values));
  while (await question.count()) {
    const id = (await question.getAttribute("data-step"))!;
    const value = values[id] ?? await sheet.locator("#" + id).evaluate((field: HTMLSelectElement | HTMLInputElement) =>
      field.type === "checkbox" ? String((field as HTMLInputElement).checked) : field.value);
    const button = question.locator(`.choice[data-value="${value}"]`);
    await expect(button).toBeInViewport({ ratio: .98 });
    await button.click();
    await expect(sheet.locator(`.step-picker[data-step="${id}"]`)).toHaveCount(0);
    remaining.delete(id);
  }
  expect([...remaining]).toEqual([]);
  await expect(sheet).toHaveCount(0);
}
