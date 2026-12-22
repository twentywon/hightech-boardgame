import { expect, test } from "@playwright/test";
import { leaveTable, selectGame } from "./library";

test("illustrated openings fit the viewport, skip safely and give way to the live table", async ({ page, isMobile }, info) => {
  test.setTimeout(220000);
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  // Hold the real CSS animations for a reproducible capture, then let them finish normally.
  await page.addInitScript(() => {
    document.addEventListener("animationstart", event => {
      if (event.animationName !== "scene-reveal" || !(event.target instanceof HTMLElement)) return;
      for (const animation of event.target.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 1120;
      }
      event.target.dataset.held = "";
    });
  });
  await page.goto("/");
  for (const [game, kind] of [["오목", "gomoku"], ["요트 다이스", "yacht"], ["볼링", "bowling"], ["배틀십", "battleship"]]) {
    const setup = await selectGame(page, game);
    if (setup) await page.getByRole("button", { name: "시작", exact: true }).click();
    const scene = page.locator(".table-opening[data-scene][data-held]");
    await expect(scene).toHaveAttribute("data-kind", kind, { timeout: 30000 });
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
    await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
    await expect(page.locator(".table-opening")).toHaveCount(1);
    const size = await scene.locator("svg").boundingBox();
    expect(size).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await page.screenshot({ path: info.outputPath(`${kind}.png`) });
    if (kind === "gomoku") {
      if (isMobile) await scene.tap();
      else await scene.click();
      await expect(page.locator("#move-count")).toHaveText("0수");
    } else {
      await scene.evaluate(el => el.getAnimations({ subtree: true }).forEach(a => a.play()));
    }
    await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(kind + "-play.png") });
    await leaveTable(page);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  if (await selectGame(page, "오목")) await page.locator("dialog.entry button.primary").click();
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 50000 });
  await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
  await leaveTable(page);
  expect(errors).toEqual([]);
});
