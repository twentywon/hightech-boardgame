import { openOptions } from "./library";
import { test, expect } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { cellPos, tttSubject } from "../../src/games/tictactoe/layout";

test.use({ timezoneId: "Asia/Seoul" });

test("daily game launches and earns a profile medal only after a finished round", async ({ page, isMobile }, info) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const click = (selector: string) => isMobile ? page.locator(selector).tap() : page.locator(selector).click();
  const capture = (name: string) => page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  // A Monday with a 3 × 3 game in the rotation. Only the calendar is fixed, animations keep running.
  await page.clock.setFixedTime(new Date("2026-12-21T12:00:00+09:00"));
  await page.goto("/");
  await click("#daily-game");
  await expect(page.locator(".daily-card h3")).toHaveText("틱택토");
  await expect(page.locator(".daily-card")).toHaveAttribute("data-complete", "false");
  await capture("daily");
  await click(".daily-start");
  await click('.mode-choices [data-play="local"]');
  await openOptions(page);
  await page.locator("#pg-variant").selectOption("classic");
  await click(".game-stage button.primary");
  const canvas = page.locator("#board canvas");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("wtg.progress.v1") || "{}"));
  expect((await saved()).days).toBe(0);
  const box = (await canvas.boundingBox())!;
  const aspect = box.width / box.height;
  const subject = tttSubject("classic", aspect);
  const camera = new PerspectiveCamera(FOV, aspect, 0.1, 120);
  const distance = cameraDistance(aspect, false, subject);
  camera.position.set(0, Math.sin(subject.tilt) * distance, Math.cos(subject.tilt) * distance);
  camera.lookAt(0, subject.lookY, 0);
  camera.updateMatrixWorld();
  let moves = 0;
  for (const cell of [0, 3, 1, 4, 2]) {
    await expect(page.locator("#board")).toHaveAttribute("data-animating", "false");
    // The brief guard against double taps can outlast the board's animation.
    if (moves > 0) await expect(page.locator("#pg-undo")).toBeEnabled();
    const p = cellPos("classic", cell);
    const v = new Vector3(p.x, p.y + 0.05, p.z).project(camera);
    const x = box.x + (v.x + 1) * box.width / 2, y = box.y + (1 - v.y) * box.height / 2;
    if (isMobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await expect(page.locator("#move-count")).toHaveText(++moves + "수");
  }
  await expect(page.locator(".board-finale")).toBeVisible({ timeout: 15000 });
  const data = await saved();
  expect(data.days).toBe(1);
  expect(data.rows["tic-tac-toe"]).toMatchObject({ plays: 1, finished: 1, ai: {} });
  await click("#finale-other");
  await click("#personal");
  await click("#vibration");
  await expect(page.locator("#vibration")).not.toBeChecked();
  await capture("personal");
  await click("#play-history");
  await expect(page.locator(".play-list tbody tr")).toContainText("틱택토");
  await capture("records");
  await click(".pref-back");
  await click("#profile-medals");
  await expect(page.locator('[data-badge="crown"]')).toBeDisabled();
  await click('[data-badge="sun"]');
  await expect(page.locator('[data-badge="sun"]')).toHaveAttribute("aria-pressed", "true");
  await capture("medals");
  await click(".pref-close");
  await page.reload();
  await expect(page.locator("#personal .player-medal")).toBeVisible();
  await click("#personal");
  await expect(page.locator("#vibration")).not.toBeChecked();
  await click(".pref-close");
  await click("#daily-game");
  await expect(page.locator(".daily-card")).toHaveAttribute("data-complete", "true");
  expect(errors).toEqual([]);
});
