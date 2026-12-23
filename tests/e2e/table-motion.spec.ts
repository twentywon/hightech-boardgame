import { frameTray, keptSpot } from "../../src/games/yacht/layout";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { cameraDistance, FOV, type Subject } from "../../src/engine/camera";
import { lodgeCamera, fanCard, holdOf } from "../../src/games/oldmaid/layout";
import { idealThrow } from "../../src/games/basketball/sim";
import { swipeFor } from "../../src/games/basketball/layout";
import { chooseSetup, openOptions } from "./library";

const games = ["요트 다이스", "인디언 포커", "도둑잡기", "물 나누기", "강 건너기", "두더지 잡기", "인형뽑기", "농구", "금화 쟁탈전"];
const longWait = { timeout: 60000 };
async function gesture(page: Page, touch: boolean, x: number, y: number, dx: number, dy: number) {
  const session = touch ? await page.context().newCDPSession(page) : null;
  if (session) await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
  }
  for (let i = 1; i <= 7; i++) {
    const p = { x: x + (dx * i) / 7, y: y + (dy * i) / 7 };
    if (session) await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
    else await page.mouse.move(p.x, p.y);
  }
  if (session) {
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
  } else await page.mouse.up();
}

for (const [id, name] of games.entries())
  test(`game input and motion / ${name}`, async ({ page }, info) => {
    test.setTimeout(160000);
    const touch = info.project.name === "mobile";
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    const press = (element: Locator) => (touch ? element.tap(longWait) : element.click(longWait));
    const canvas = page.locator("#board canvas"),
      board = page.locator("#board");
    const rest = () => expect(board).toHaveAttribute("data-animating", "false", longWait);
    const count = page.locator("#move-count");
    const moves = async () => Number((await count.textContent())?.match(/\d+/)?.[0]);
    await page.goto("/", { timeout: 80000 });
    if (name === "요트 다이스") {
      const title = page.locator(".hero h1");
      await expect(title).toHaveText("World Table Games");
      await page.evaluate(() => document.fonts.ready);
      expect(await title.evaluate((h) => {
        const style = getComputedStyle(h);
        return h.getBoundingClientRect().height <= parseFloat(style.lineHeight) + 1 && h.scrollWidth <= h.clientWidth + 1;
      })).toBe(true);
      await expect(page.locator(".hero")).not.toContainText("made by KSK");
      await page.screenshot({ path: info.outputPath("library.png") });
      await press(page.locator("#personal"));
      await press(page.locator("#update-log"));
      const log = page.locator(".update-log");
      await expect(log).toContainText("뒤로 가기를 누르면 일시정지");
      await expect(log).toContainText("착지 후 0.5초");
      await page.screenshot({ path: info.outputPath("log.png") });
      await press(page.locator(".pref-close"));
    }
    await chooseSetup(page, name);
    await openOptions(page);
    if (name === "강 건너기" || name === "물 나누기") await press(page.locator("dialog[open] .stage-card").first());
    await press(page.locator("dialog.entry[open] button.primary"));
    await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 90000 });
    await rest();
    const box = (await canvas.boundingBox())!;
    const aspect = box.width / box.height;
    expect(box.width).toBeGreaterThan(280);
    expect(box.height).toBeGreaterThan(210);
    const point = (x: number, y: number) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    const project = (v: Vector3, camera: PerspectiveCamera) => {
      camera.updateMatrixWorld();
      v.project(camera);
      return point(box.x + ((1 + v.x) * box.width) / 2, box.y + ((1 - v.y) * box.height) / 2);
    };
    const tap3 = (v: Vector3, subject: Subject & { tilt: number }) => {
      const camera = new PerspectiveCamera(FOV, aspect, 0.1, 120);
      const d = cameraDistance(aspect, false, subject);
      camera.position.set(0, Math.sin(subject.tilt) * d, Math.cos(subject.tilt) * d);
      camera.lookAt(0, subject.lookY, 0);
      return project(v, camera);
    };
    const photo = async () => {
      await page.screenshot({ path: info.outputPath(`table-${id}.png`), timeout: 60000 });
      if (process.env.PW_THUMBS && !touch && [1, 3, 5, 6, 7].includes(id)) {
        await canvas.screenshot({
          path: info.outputPath(`thumb-${id}.png`),
          style: ".board-label,.board-nav,.board-controls,.board-pause,.board-bottom,.board-hint,.pg-tools,.pg-stick,.solo-stat {visibility:hidden!important}",
          timeout: 60000,
        });
      }
    };
    switch (name) {
      case "요트 다이스": {
        const roll = page.locator("#yd-roll");
        await press(roll);
        await expect(roll).toContainText("굴리기×2", longWait);
        await rest();

        // The numbered controls are for screen readers. Find the middle of a
        // visible ivory face in the actual throw, keeping randomness enabled.
        const pickLooseDie = async () => {
          const png = await canvas.screenshot({ scale: "css", timeout: 60000 });
          const at = await page.evaluate(
            async (url) => {
              const image = new Image();
              image.src = url;
              await image.decode();
              const tmp = document.createElement("canvas");
              const w = (tmp.width = image.width),
                h = (tmp.height = image.height);
              const g = tmp.getContext("2d")!;
              g.drawImage(image, 0, 0);
              const pixels = g.getImageData(0, 0, w, h).data;
              const ivory = (x: number, y: number) => {
                const offset = (y * w + x) * 4;
                return pixels[offset] > 221 && pixels[offset + 1] > 211 && pixels[offset + 2] > 164;
              };
              let best = 0,
                point = { x: 0, y: 0 };
              const step = Math.max(1, Math.round(h * 0.004));
              for (let y = Math.floor(h * 0.45); y < h * 0.77; y += step)
                for (let x = Math.floor(w * 0.23); x < w * 0.77; x += step) {
                  if (!ivory(x, y)) continue;
                  let count = 0;
                  for (let u = -6; u <= 6; u++) for (let v = -6; v <= 6; v++) if (ivory(x + u * step, y + v * step)) count++;
                  if (count > best) {
                    point = { x, y };
                    best = count;
                  }
                }
              if (best < 55) throw Error("Could not locate any die on the felt");
              return point;
            },
            "data:image/png;base64," + png.toString("base64"),
          );
          await point(box.x + at.x, box.y + at.y);
        };
        await pickLooseDie();
        const held = page.locator('.yd-die[aria-pressed="true"]');
        await expect(held).toHaveCount(1, longWait);
        await rest();
        const first = (await held.getAttribute("id"))!;
        const die = page.locator("#" + first);
        await pickLooseDie();
        await expect(held).toHaveCount(2, longWait);
        await rest();
        const kept = await die.getAttribute("aria-label");
        await press(roll);
        await expect(roll).toContainText("굴리기×1", longWait);
        await rest();
        expect(await die.getAttribute("aria-label")).toEqual(kept);
        await photo();
        // The first pick lives at the far left, and the second slides into that spot on release.
        const camera = new PerspectiveCamera(FOV, aspect, 0.1, 80);
        frameTray(camera);
        await project(keptSpot(0), camera);
        await rest();
        await expect(die).toHaveAttribute("aria-pressed", "false");
        await expect(held).toHaveCount(1);
        await project(keptSpot(0), camera);
        await expect(held).toHaveCount(0, longWait);
        break;
      }
      case "인디언 포커": {
        const tools = page.locator(".board-area .pg-tools");
        await press(tools.getByRole("button", { name: "이마에 얹기" }));
        await expect(canvas).toHaveAttribute("data-theirs", /\d+/, longWait);
        await rest();
        await expect(canvas).toHaveAttribute("data-mine", "");
        await press(tools.getByRole("button", { name: "+ 베팅 올리기" }));
        const decide = tools.getByRole("button", { name: /^결정/ });
        await expect(decide).toContainText("베팅 1");
        await photo();
        const prev = await moves();
        await press(decide);
        await expect.poll(moves, longWait).toBeGreaterThan(prev);
        break;
      }
      case "도둑잡기": {
        const camera = new PerspectiveCamera(50, aspect, 0.1, 120);
        lodgeCamera(camera);
        await photo();
        const prev = await moves();
        await project(fanCard(holdOf(1, 0), 0, 1).centre, camera);
        await expect.poll(moves, longWait).toBeGreaterThan(prev);
        break;
      }
      case "물 나누기": {
        const subject = { half: aspect < 1 ? 5.2 : 6.4, halfZ: 1.2, height: 8.2, lookY: 3.6, tilt: 0.3 };
        await tap3(new Vector3(-3.4, 1.1, 0), subject);
        await rest();
        await tap3(new Vector3(0, 0.85, 0), subject);
        await expect(count).toHaveText("1수", longWait);
        await rest();
        await photo();
        break;
      }
      case "강 건너기": {
        const subject = { half: aspect < 1 ? 5.6 : 8, halfZ: 3.9, height: 2.4, lookY: 0.4, tilt: 1 };
        const launch = page.locator("#pg-tool-0");
        await tap3(new Vector3(-3.975, 1.19, -2.4), subject);
        await expect(launch).toBeEnabled(longWait);
        await rest();
        await tap3(new Vector3(-4.3, 0.65, 0.8), subject);
        await rest();
        await press(launch);
        await expect(count).toHaveText("1수", longWait);
        await rest();
        await photo();
        break;
      }
      case "두더지 잡기": {
        await page.goBack();
        await expect(page.locator("dialog.pause-menu")).toBeVisible(longWait);
        await expect(board).toHaveAttribute("data-paused", "true");
        const time = await count.textContent();
        await page.screenshot({ path: info.outputPath("paused.png") });
        await page.waitForTimeout(1100);
        await expect(count).toHaveText(time!);
        await page.goBack();
        await expect(board).toHaveAttribute("data-paused", "false", longWait);
        await page.goBack();
        await press(page.locator("dialog.pause-menu #resume"));
        await expect(board).toHaveAttribute("data-paused", "false", longWait);
        const prev = await moves();
        await point(box.x + box.width / 2, box.y + box.height / 2);
        await expect.poll(moves, longWait).toBeGreaterThan(prev);
        await photo();
        break;
      }
      case "인형뽑기": {
        const tries = async () => Number(/남은 횟수 (\d+)/.exec(await page.locator("#turn").innerText())?.[1]);
        const start = await tries();
        expect(start).toBeGreaterThan(0);
        await point(box.x + 0.56 * box.width, box.y + 0.45 * box.height);
        await page.waitForTimeout(800);
        await press(page.getByRole("button", { name: "집게 내리기" }));
        await expect.poll(tries, longWait).toBe(start - 1);
        await photo();
        break;
      }
      case "금화 쟁탈전": {
        await expect(canvas).toHaveAttribute("data-phase", "play", longWait);
        const swings = async () => Number((await canvas.getAttribute("data-swings"))!.split(",")[0]);
        const before = await swings();
        if (touch) await press(page.locator(".gr-strike[data-side='0']"));
        else await page.keyboard.press("f");
        await expect.poll(swings, longWait).toBe(before + 1);
        await photo();
        await page.goBack();
        await expect(canvas).toHaveAttribute("data-phase", "paused", longWait);
        await press(page.locator("dialog.pause-menu #resume"));
        await expect(canvas).toHaveAttribute("data-phase", "play", longWait);
        break;
      }
      case "농구": {
        await expect(canvas).toHaveAttribute("data-balls", "5", longWait);
        const [x, z, sx, sy] = (await canvas.getAttribute("data-tray"))!.split(";")[0].split(",").map(Number);
        const a = idealThrow(0, { x, z }),
          f = swipeFor(a.power, a.yaw, box.height);
        await gesture(page, touch, box.x + sx, box.y + sy, f.dx, f.dy);
        await expect.poll(moves, longWait).toBeGreaterThan(0);
        await expect.poll(async () => (await page.locator(".solo-stat").allTextContents()).join(""), longWait).toContain("점수2");
        await photo();
        break;
      }
    }
    expect(errors).toEqual([]);
  });
