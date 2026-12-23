import { expect, test, type Locator } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { cameraDistance, FOV } from "../../src/engine/camera";
import { pourSubject, vesselXs } from "../../src/games/pour/layout";
import { chooseSetup, openOptions } from "./library";

const wait = { timeout: 60000 };

const games: { name: string; stage?: 1 | 4 }[] = [
  { name: "물 나누기", stage: 1 }, { name: "물 나누기", stage: 4 },
  { name: "체스" }, { name: "도둑잡기" }, { name: "요트 다이스" }, { name: "두더지 잡기" }, { name: "농구" },
];

for (const { name, stage } of games)
  test(`instructions, pause and exit / ${name}${stage ? " " + stage : ""}`, async ({ page }, info) => {
    test.setTimeout(160000);
    const touch = info.project.name === "mobile";
    const press = (button: Locator) => touch ? button.tap(wait) : button.click(wait);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", async (d) => { errors.push(d.message()); await d.dismiss(); });
    await page.goto("/");
    await chooseSetup(page, name);
    const guide = page.locator("dialog.game-guide[open]");
    const body = guide.locator(".dialog-body");
    const closeGuide = () => press(guide.locator(".dialog-actions button"));
    const fits = () => body.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    await press(page.locator("#entry-rules"));
    await expect(guide.locator("h2")).toHaveText(name);
    await expect(guide.locator(".guide-goal")).toContainText("목표");
    await expect(guide.locator("h3")).toHaveText(name === "도둑잡기" ? ["기본 규칙"] : ["기본 규칙", "조작법"]);
    const instructions = await body.textContent();
    expect(await fits()).toBe(true);
    if (name === "체스") {
      const details = guide.locator("details").first();
      await press(details.locator("summary"));
      await expect(details.locator("dd").first()).toBeVisible();
      expect(await fits()).toBe(true);
    }
    await page.screenshot({ path: info.outputPath("help.png"), ...wait });
    await closeGuide();
    await expect(page.locator("dialog.entry[open]")).toBeVisible();
    await openOptions(page);
    if (stage) {
      // The tallest possible beaker for each layout: 16/12/8 litres and 18/12/10/4 litres.
      await page.evaluate((draws) => {
        const next = crypto.getRandomValues.bind(crypto);
        crypto.getRandomValues = ((buffer: Uint32Array<ArrayBuffer>) => {
          if (!(buffer instanceof Uint32Array) || buffer.length !== 1 || !draws.length) return next(buffer);
          buffer[0] = Math.floor(draws.shift()! * 4294967296);
          return buffer;
        }) as typeof crypto.getRandomValues;
      }, stage === 1 ? [0.987, 0.73, 0.63, 0.46] : [0.987, 0.61, 0.86, 0.3, 0.16]);
      await press(page.locator(`dialog.entry .stage-card[data-stage="${stage}"]`));
    }
    await press(page.locator("dialog.entry[open] button.primary"));
    const board = page.locator("#board"), canvas = board.locator("canvas");
    await expect(canvas).toBeVisible(wait);
    if (name === "물 나누기") {
      await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
      const rest = () => expect(board).toHaveAttribute("data-animating", "false", wait);
      await rest();
      const box = (await canvas.boundingBox())!, aspect = box.width / box.height;
      const xs = vesselXs(stage === 4 ? 4 : 3);
      const subject = pourSubject(aspect, xs.length);
      const camera = new PerspectiveCamera(FOV, aspect, 0.1, 120);
      const distance = cameraDistance(aspect, false, subject);
      camera.position.set(0, Math.sin(subject.tilt) * distance, Math.cos(subject.tilt) * distance);
      camera.lookAt(0, subject.lookY, 0);
      camera.updateMatrixWorld();
      const pick = async (x: number, y: number) => {
        const v = new Vector3(x, y, 0).project(camera);
        const px = box.x + ((1 + v.x) * box.width) / 2, py = box.y + ((1 - v.y) * box.height) / 2;
        if (touch) await page.touchscreen.tap(px, py);
        else await page.mouse.click(px, py);
      };
      await pick(xs[0], 1.1);
      await rest();
      await pick(xs[1], 0.85);
      await expect(page.locator("#move-count")).toHaveText("1수", wait);
      await rest();
      await page.screenshot({ path: info.outputPath("lab.png"), ...wait });
      if (!touch) await canvas.screenshot({
        path: info.outputPath("lab-thumb.png"),
        style: ".board-label,.board-nav,.board-controls,.board-pause,.board-bottom,.board-hint,.pg-tools,.pg-stick,.solo-stat {visibility:hidden!important}",
        ...wait,
      });
    }
    if (name === "두더지 잡기") await expect(canvas).toHaveAttribute("data-ready", "true", wait);
    const pause = page.locator("#pg-pause"), menu = page.locator("dialog.pause-menu[open]");
    if (name === "물 나누기") await page.goBack();
    else await press(pause);
    await expect(menu).toBeVisible(wait);
    const exit = menu.locator("#back");
    await expect(exit).toHaveCSS("border-top-style", "solid");
    await expect(exit).toHaveCSS("border-top-width", "1px");
    if (name === "물 나누기") await page.screenshot({ path: info.outputPath("pause.png"), ...wait });
    const time = name === "두더지 잡기" ? await page.locator("#move-count").textContent() : null;
    await press(menu.locator("#rules"));
    await expect(guide).toBeVisible(wait);
    expect(await body.textContent()).toBe(instructions);
    expect(await fits()).toBe(true);
    if (time !== null) {
      await page.waitForTimeout(1200);
      await expect(board).toHaveAttribute("data-paused", "true");
      await expect(page.locator("#move-count")).toHaveText(time);
    }
    await closeGuide();
    await press(pause);
    await press(exit);
    await expect(page.locator("main.library")).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
