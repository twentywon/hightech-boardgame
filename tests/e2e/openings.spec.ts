import { expect, test, type Page } from "@playwright/test";
import { games } from "../../src/core/catalog";
import { commitSetup, chooseSetup, leaveTable, selectGame, leaveSetup } from "./library";

async function checkFilm(page: Page) {
  const film = page.locator(".table-opening video.playing");
  await expect(film).toBeVisible({ timeout: 15000 });
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(.1);
  const original = ["chess", "gomoku", "reversi"].includes((await page.locator(".table-opening").getAttribute("data-kind"))!);
  expect(await film.evaluate((v: HTMLVideoElement) =>
    [v.videoWidth, v.videoHeight, v.duration, v.muted, v.playsInline, v.controls, v.currentSrc.startsWith("data:video/mp4")]))
    .toEqual([...(original ? [1280, 720] : [1120, 630]), 3, true, true, false, true]);
  await film.evaluate((v: HTMLVideoElement) => {
    v.pause();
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
        layer.dataset.held = "";
      }
    }).observe(document, { childList: true, subtree: true });
  });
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
    const size = await scene.locator(filmed ? "video" : "svg").boundingBox();
    expect(size).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await page.screenshot({ path: info.outputPath(`${kind}.png`) });
    if (kind === "gomoku") {
      if (isMobile) await scene.tap();
      else await scene.click();
      await expect(page.locator("#move-count")).toHaveText("0수");
      await page.locator("[data-stone=black]").click();
    } else {
      await scene.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.play()));
    }
    await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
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
  const seek = (time: number) => scene.evaluate((el, ms) => {
    for (const a of el.getAnimations({ subtree: true })) a.currentTime = ms;
  }, time);
  await seek(3010);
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

// The viewport test above also follows these three films through to the live board.
const boards = games.filter(game => game.category === "보드게임")
  .map(({name, en}) => [name, en.toLowerCase().replaceAll(" ", "-")])
  .filter(([,kind]) => !["gomoku", "reversi", "battleship"].includes(kind));

// Split up the collection so that a failed launch doesn't mask the remaining films.
for (let i = 0; i < boards.length; i += 6) {
  const batch = boards.slice(i, i + 6);
  test(`board films play and skip before options or play · ${batch.map(([name]) => name).join(", ")}`, async ({ page }, info) => {
    test.setTimeout(320000);
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await holdScenes(page);
    await page.goto("/");
    for (const [name,kind] of batch) {
      const entry = await chooseSetup(page, name, kind === "yut-nori" ? "local" : "ai");
      const twoSteps = await entry.getAttribute("data-details") !== null;
      await entry.locator("button.primary").click();
      const opening = page.locator(".table-opening[data-held]");
      await expect(opening).toHaveAttribute("data-kind", kind, { timeout: 45000 });
      await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
      await checkFilm(page);
      await expect(opening.locator("video").first()).toBeInViewport({ratio:.99});
      await page.screenshot({path:info.outputPath(kind + ".png")});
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
        await leaveSetup(page);
      } else await leaveTable(page);
      await expect(page.locator("main.library")).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}
