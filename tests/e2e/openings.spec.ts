import { expect, test, type Locator, type Page } from "@playwright/test";
import { games } from "../../src/core/catalog";
import { commitSetup, chooseSetup, leaveTable, selectGame, leaveSetup } from "./library";

async function checkFilm(page: Page) {
  const film = page.locator(".table-opening video.playing");
  await expect(film).toBeVisible({ timeout: 15000 });
  await expect(film).toHaveJSProperty("paused", true, { timeout: 15000 });
  expect(await film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(.1);
  const original = ["chess", "gomoku", "reversi"].includes((await page.locator(".table-opening").getAttribute("data-kind"))!);
  expect(await film.evaluate((v: HTMLVideoElement) =>
    [v.videoWidth, v.videoHeight, v.duration, v.muted, v.playsInline, v.controls, v.currentSrc.startsWith("data:video/mp4")]))
    .toEqual([...(original ? [1280, 720] : [1120, 630]), 3, true, true, false, true]);
  await film.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 1.56;
  });
  await page.waitForFunction(() => !document.querySelector<HTMLVideoElement>(".table-opening video")?.seeking);
}

async function holdScenes(page: Page) {
  // Hold the real CSS animations for a reproducible capture, then let them finish normally.
  await page.addInitScript(() => {
    // Pause on insertion. With software WebGL the first animation event
    // can arrive only after the compositor has already finished the fade.
    new MutationObserver(records => {
      for (const record of records) for (const layer of record.addedNodes) {
        if (!(layer instanceof HTMLElement) || !layer.matches(".table-opening[data-scene]")) continue;
        for (const animation of layer.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = 1540;
        }
        // The board's first WebGL draw may take longer than the entire movie.
        // Stop after playback starts, before "ended" can reveal the title.
        const video = layer.querySelector("video");
        if (video) video.addEventListener("timeupdate", function pauseOnce() {
          if (video.currentTime <= .1) return;
          video.removeEventListener("timeupdate", pauseOnce);
          video.pause();
        });
        layer.dataset.held = "";
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

async function checkTitle(scene: Locator, name: string) {
  const title = scene.locator(".opening-title");
  await expect(title).toHaveCount(0);
  // Keep only the parent's fade paused for the screenshot. The actual video
  // ending (or bowling's SVG animation) must trigger the title by itself.
  await scene.evaluate(async el => {
    const film = el.querySelector("video");
    if (film) await film.play();
    else el.querySelector(":scope > svg")!.getAnimations({ subtree: true }).forEach(a => a.play());
  });
  await expect(scene).toHaveAttribute("data-hold", "", { timeout: 15000 });
  await expect(title).toHaveAttribute("aria-label", name);
  await title.evaluate(async el => {
    await Promise.all(el.getAnimations({ subtree: true })
      .filter(a => a.effect?.getTiming().iterations === 1).map(a => a.finished));
  });
  await expect(title).toBeInViewport({ ratio: .99 });
  const offset = await title.evaluate(el => {
    const { x, width } = el.getBoundingClientRect();
    return Math.abs((x + width / 2) / innerWidth - .5);
  });
  expect(offset).toBeGreaterThan(.1);
}

test("illustrated openings fit the viewport, skip safely and give way to the live table", async ({ page, isMobile }, info) => {
  test.setTimeout(260000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await holdScenes(page);
  await page.goto("/");
  for (const [game, kind] of [["오목", "gomoku"], ["리버시", "reversi"], ["요트 다이스", "yacht"], ["볼링", "bowling"], ["배틀십", "battleship"]]) {
    const setup = await chooseSetup(page, game);
    const twoSteps = (await setup.getAttribute("data-details")) !== null;
    await setup.getByRole("button", { name: "시작", exact: true }).click();
    const scene = page.locator(".table-opening[data-scene][data-held]");
    await expect(scene).toHaveAttribute("data-kind", kind, { timeout: 30000 });
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
    if (twoSteps) await expect(page.locator("#board, dialog.entry[open]")).toHaveCount(0);
    else await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
    await expect(page.locator(".table-opening")).toHaveCount(1);
    const filmed = kind !== "bowling";
    if (filmed) await checkFilm(page);
    const size = await scene.locator(filmed ? "video" : ":scope > svg").boundingBox();
    expect(size).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await page.screenshot({ path: info.outputPath(`${kind}.png`) });
    await checkTitle(scene, game);
    await page.screenshot({ path: info.outputPath(`${kind}-title.png`) });
    if (kind === "gomoku") {
      if (isMobile) await scene.tap();
      else await scene.click();
      await expect(page.locator("#move-count")).toHaveText("0수");
      await page.locator("[data-stone=black]").click();
    } else {
      await scene.evaluate(el => el.getAnimations().forEach(a => a.play()));
    }
    await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0, { timeout: 12000 });
    if (twoSteps) {
      await expect(setup).toHaveClass(/table-options/);
      await commitSetup(page);
      await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
      await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
    }
    await page.screenshot({ path: info.outputPath(kind + "-play.png") });
    await leaveTable(page);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  if (await selectGame(page, "오목")) await page.locator("dialog.entry button.primary").click();
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
  await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
  await page.locator("[data-stone=black]").click();
  await leaveTable(page);
  expect(errors).toEqual([]);
});

test("opening skips consume keys, release pointer events and wait for a stone choice before the first move", async ({ page, isMobile }) => {
  test.setTimeout(160000);
  await holdScenes(page);
  await page.goto("/");
  const scene = page.locator(".table-opening[data-scene][data-held]");
  const canvas = page.locator("#board canvas").first();
  const count = page.locator("#move-count");
  async function start(mode: "ai" | "local") {
    await selectGame(page, "오목", mode);
    await expect(page.locator("#ai-color, #allow-33")).toHaveCount(0);
    await page.locator("dialog.entry[open] button.primary.entry-start").click();
    await expect(scene).toHaveAttribute("data-kind", "gomoku", { timeout: 30000 });
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 50000 });
  }

  await start("local");
  await canvas.focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter"); // Holding the skip key must not also place a stone.
  await page.keyboard.up("Enter");
  await expect(scene).toHaveCount(0);
  await expect(count).toHaveText("0수");
  await page.locator("[data-stone=black]").click();
  await leaveTable(page);

  await start("local");
  await scene.evaluate(el => {
    const fade = el.getAnimations()[0];
    fade.currentTime = Number(fade.effect!.getComputedTiming().endTime) - 50;
  });
  await expect(scene).toHaveCSS("pointer-events", "none");
  await expect(page.locator(".stone-picker")).toHaveCount(0);
  await scene.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.play()));
  await expect(scene).toHaveCount(0);
  await page.locator("[data-stone=black]").click();
  if (isMobile) await canvas.tap();
  else await canvas.click();
  await expect(count).toHaveText("1수");
  await leaveTable(page);

  await start("ai");
  // Keep the opening up beyond the usual first AI turn on an empty board.
  await page.waitForTimeout(1400);
  await expect(count).toHaveText("0수");
  await page.keyboard.press("Space");
  await expect(scene).toHaveCount(0);
  await page.locator("[data-stone=white]").click();
  await expect(count).toHaveText("1수", { timeout: 10000 });
  await leaveTable(page);
});

test("the final frame holds the title until dismissal or skip, before the first choice", async ({ page, isMobile }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const name = "주사위 대륙 쟁탈전";
  const film = page.locator(".table-opening video.playing");
  const title = page.locator(".table-opening[data-hold] .opening-title");
  const choices = page.locator("dialog.table-options[open]");
  // Use normal playback and fade timing, including the second visit.
  for (const skip of [false, true]) {
    const entry = await chooseSetup(page, name);
    await entry.locator("button.primary").click();
    await expect(film).toBeVisible({ timeout: 30000 });
    await expect(title).toHaveCount(0);
    await expect(title).toHaveAttribute("aria-label", name, { timeout: 15000 });
    await expect(film).toHaveJSProperty("ended", true);
    await expect(choices).toHaveCount(0);
    if (skip) {
      if (isMobile) await page.locator(".table-opening").tap();
      else await page.keyboard.press("Enter");
      await expect(title).toHaveCount(0, { timeout: 900 });
    }
    await expect(choices).toBeVisible({ timeout: 12000 });
    await expect(page.locator(".table-opening")).toHaveCount(0);
    await expect(choices.locator(".step-picker [aria-pressed=true]")).toHaveCount(0);
    await leaveSetup(page);
  }
  expect(errors).toEqual([]);
});

// The viewport test above follows four films and bowling through to the live table.
// Split the rest into batches so that a failed launch doesn't mask the remaining films.
function batches(categories: string[], size: number) {
  const films = games.filter(game => categories.includes(game.category))
    .map(({ name, en }) => [name, en.toLowerCase().replaceAll(" ", "-")])
    .filter(([, kind]) => !["gomoku", "reversi", "battleship", "yacht-dice"].includes(kind));
  return Array.from({ length: Math.ceil(films.length / size) }, (_, i) => films.slice(i * size, (i + 1) * size));
}

for (const { group, batch } of [
  ...batches(["보드게임"], 6).map(batch => ({ group: "board", batch })),
  ...batches(["카드게임", "주사위게임"], 4).map(batch => ({ group: "card and dice", batch })),
]) {
  test(`${group} films play and skip before options or play · ${batch.map(([name]) => name).join(", ")}`, async ({ page }, info) => {
    test.setTimeout(320000);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await holdScenes(page);
    await page.goto("/");
    for (const [name, kind] of batch) {
      // Solitaire games have no mode sheet. chooseSetup opens their Start screen directly.
      const local = ["yut-nori", "world-tour", "snakes-and-ladders"].includes(kind);
      const entry = await chooseSetup(page, name, local ? "local" : "ai");
      await expect(page.locator("html")).toHaveAttribute("data-game", kind);
      const twoSteps = await entry.getAttribute("data-details") !== null;
      await entry.locator("button.primary").click();
      const opening = page.locator(".table-opening[data-held]");
      await expect(opening).toHaveAttribute("data-kind", kind, { timeout: 45000 });
      await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
      if (twoSteps) await expect(page.locator("dialog.entry[open], #board")).toHaveCount(0);
      await checkFilm(page);
      await expect(opening.locator("video").first()).toBeInViewport({ratio:.99});
      await page.screenshot({path:info.outputPath(kind + ".png")});
      await checkTitle(opening, name);
      await page.screenshot({path:info.outputPath(kind + "-title.png")});
      if (info.project.name === "mobile") await opening.tap();
      else await page.keyboard.press("Enter");
      await expect(opening).toHaveCount(0);
      if (twoSteps) {
        // A skip tap above a colour or formation must not also commit it.
        await expect(entry).toBeVisible();
        await expect(entry.locator(".mode-choices")).toBeHidden();
        await expect(page.locator("#board, main.library")).toHaveCount(0);
        if (kind === "janggi") {
          await expect(entry.locator(".step-picker")).toHaveAttribute("data-step", "jg-color");
          await expect(entry.getByRole("button", { name: /^(시작|다음)$/ })).toHaveCount(0);
        }
        if (group === "card and dice") {
          await expect(entry).toHaveClass(/table-options/);
          await page.screenshot({ path: info.outputPath(kind + "-setup.png") });
          await commitSetup(page);
        }
      }
      if (group === "card and dice") {
        await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
        await expect(page.locator("html")).toHaveAttribute("data-game", kind);
        await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
        await page.screenshot({ path: info.outputPath(kind + "-play.png") });
      }
      if (twoSteps && group === "board") await leaveSetup(page);
      else await leaveTable(page);
      await expect(page.locator("main.library")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
