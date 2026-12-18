import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { ORBIT, airHockeySubject } from "../../src/games/airhockey/layout";
import { HAND_Y, rallyCamera } from "../../src/games/pingpong/layout";
import { HALF_L } from "../../src/games/pingpong/sim";
import { selectGame } from "./library";

/*
 * 와이파이 여럿이 on a table that runs in real time: two pages of one browser, each its own device, joined by WebRTC
 * with the pairing codes pasted. The host's device runs the one table; the guest sends its hand and draws what the
 * host tells it. The real clock is kept (no `fastClock`): the stream is timed by it.
 */
test.setTimeout(300000);

/** The devices of the test under way, closed after it (two tables left running would slow the next test down). */
const open: { close(): Promise<void> }[] = [];
test.afterEach(async () => {
  for (const context of open.splice(0)) await context.close();
});
async function device(browser: Browser, info: TestInfo) {
  const use = info.project.use;
  const context = await browser.newContext({
    baseURL: use.baseURL,
    viewport: use.viewport,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    userAgent: use.userAgent,
  });
  open.push(context);
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  return { page, errors };
}
async function lobby(page: Page, game: string, name: string) {
  await selectGame(page, game);
  await page.getByLabel("와이파이 · 온라인", { exact: true }).check();
  await page.locator(".game-stage button.primary").click();
  await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
  await page.locator("#net-name").fill(name);
}
async function pair(host: Page, guest: Page, game: string, name: string) {
  await host.locator("#net-invite").click();
  const offer = host.locator("#net-offer");
  await expect(offer).toBeVisible({ timeout: 20000 });
  await lobby(guest, game, name);
  await guest.locator("#net-join").click();
  await guest.locator("#net-offer-in").fill(await offer.inputValue());
  await guest.locator("#net-accept").click();
  const answer = guest.locator("#net-answer");
  await expect(answer).toBeVisible({ timeout: 20000 });
  await host.locator("#net-answer-in").fill(await answer.inputValue());
  await host.locator("#net-connect").click();
  await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 30000 });
  await expect(host.locator(".net-people li", { hasText: name })).toBeVisible();
}
const canvasOf = (page: Page) => page.locator("main.game-layout canvas");
const pair2 = (text: string | null) => (text ?? "").split(",").map(Number);
/** Both mallets as the canvas tells them (red;blue), each [x, z]. */
async function mallets(page: Page) {
  // Not told yet (the first frames): no place, so that a poll waits on.
  const told = await canvasOf(page).getAttribute("data-mallets");
  return told ? told.split(";").map(pair2) : [[NaN, NaN], [NaN, NaN]];
}
/**
 * Where a point of the table is on a device's screen: through the same camera as the view's, which looks from the
 * long side of its own seat (seat 1 from the other long side, its goal at the left too).
 */
async function spot(page: Page, seat: 0 | 1, x: number, z: number) {
  const box = (await canvasOf(page).boundingBox())!,
    aspect = box.width / box.height,
    subject = airHockeySubject(aspect),
    camera = new PerspectiveCamera(FOV, aspect, 0.1, 120),
    distance = cameraDistance(aspect, false, subject),
    flat = Math.cos(subject.tilt) * distance,
    orbit = ORBIT + (seat ? Math.PI : 0);
  camera.position.set(Math.sin(orbit) * flat, Math.sin(subject.tilt) * distance, Math.cos(orbit) * flat);
  camera.lookAt(0, subject.lookY, 0);
  camera.updateMatrixWorld();
  const v = new Vector3(x, 0, z).project(camera);
  return { x: box.x + ((v.x + 1) / 2) * box.width, y: box.y + ((1 - v.y) / 2) * box.height };
}
/** Hovers the mouse over a point of the table (a mouse drives its mallet without a button). */
async function hover(page: Page, seat: 0 | 1, x: number, z: number, steps = 1) {
  const at = await spot(page, seat, x, z);
  await page.mouse.move(at.x, at.y, { steps });
}
/** Waits for `n` animation frames of the page's own (each frame a table may draw and tell itself anew). */
const frames = (page: Page, n: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        let k = 0;
        const next = () => (++k >= count ? done() : requestAnimationFrame(next));
        requestAnimationFrame(next);
      }),
    n,
  );
const goals = async (page: Page) => Number(/(\d+)/.exec(await page.locator("#move-count").innerText())?.[1] ?? 0);

test("air hockey on two devices: the guest's hand moves its mallet on the host, each sees the table from its own side, and a goal shows on both", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await lobby(host, "에어하키", "방장");
  await host.locator("#net-host").click();
  await pair(host, guest, "에어하키", "민수");
  await expect(host.locator(".net-seat").nth(0)).toContainText("나");
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvasOf(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  // Each device names its own seat 나, by the mallets' colours, and says which mallet is its own.
  await expect(host.locator("#pg-side-0")).toContainText("나 (빨강)");
  await expect(host.locator("#pg-side-1")).toContainText("민수 (파랑)");
  await expect(guest.locator("#pg-side-1")).toContainText("나 (파랑)");
  await expect(guest.locator("#turn")).toContainText("내 말렛은 파랑입니다");

  // The guest's mouse over its own half (seen from its side) sends its blue mallet there on the host's table.
  await hover(guest, 1, 1.4, -2.2);
  await expect.poll(async () => (await mallets(host))[1][0], { timeout: 15000 }).toBeGreaterThan(1.1);
  const [, blue] = await mallets(host);
  expect(blue[1]).toBeLessThan(-1.8);
  // And its own screen draws it there too (its own mallet is drawn where its hand is, not where the host last told).
  await expect.poll(async () => (await mallets(guest))[1][0], { timeout: 15000 }).toBeGreaterThan(1.1);
  // The host's red mallet goes where the host's mouse is, and the guest sees it there.
  await hover(host, 0, -1.2, 3.2);
  await expect.poll(async () => (await mallets(guest))[0][0], { timeout: 15000 }).toBeLessThan(-0.9);

  // A goal: whoever has the puck in their half drives their mallet through it toward the other goal, until one goes in.
  for (let attempt = 0; attempt < 8 && (await goals(host)) === 0; attempt++) {
    const [px, pz] = pair2(await canvasOf(host).getAttribute("data-puck")),
      seat: 0 | 1 = pz >= 0 ? 0 : 1,
      page = seat === 0 ? host : guest,
      ahead = seat === 0 ? -1 : 1,
      x = Math.max(-1.6, Math.min(1.6, px));
    // Behind the puck (from my own end), away from it first, then straight through it at speed.
    await hover(page, seat, x, -ahead * 3.6);
    await page.waitForTimeout(250);
    await hover(page, seat, x, pz - ahead * 0.9);
    await page.waitForTimeout(350);
    await hover(page, seat, x, pz + ahead * 1.3, 3);
    await expect.poll(() => goals(host), { timeout: 4000 }).toBeGreaterThan(0).catch(() => {});
  }
  // The goal is on both scoreboards (the puck stays in play: the two agree whatever else goes in meanwhile).
  const board = async (page: Page) => `${await goals(page)}:${(await page.locator(".ah-points").allInnerTexts()).join("-")}`;
  await expect.poll(async () => (await board(guest)) === (await board(host)) && (await goals(host)) >= 1, { timeout: 15000 }).toBe(true);
  expect((await host.locator(".ah-points").allInnerTexts()).map(Number).reduce((x, y) => x + y)).toBeGreaterThanOrEqual(1);
  // A pause on the guest's device stops the table on both.
  await canvasOf(guest).focus();
  await guest.keyboard.press("p");
  for (const page of [host, guest]) await expect(page.locator("#board")).toHaveAttribute("data-paused", "true", { timeout: 10000 });
  // The canvas tells the table every 6 frames (seconds apart on a crowded machine): after 8 frames of the host's own,
  // what it tells is the paused table, and it stays so while the guest's hand moves.
  const told = async () => `${await canvasOf(host).getAttribute("data-puck")}|${await canvasOf(host).getAttribute("data-mallets")}`;
  await frames(host, 8);
  const held = await told();
  await hover(guest, 1, -1.2, -3);
  await host.waitForTimeout(1500);
  await frames(host, 8);
  expect(await told()).toBe(held);
  await canvasOf(host).focus();
  await host.keyboard.press("p");
  for (const page of [host, guest]) await expect(page.locator("#board")).toHaveAttribute("data-paused", "false", { timeout: 10000 });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

/** Opens a room of `game` on the host, pairs the guest and starts: both tables are laid. */
async function begin(host: Page, guest: Page, game: string) {
  await lobby(host, game, "방장");
  await host.locator("#net-host").click();
  await pair(host, guest, game, "민수");
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvasOf(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
}

test("table soccer on two devices: offered over Wi-Fi though it has no two at one screen, the guest's keys push its yellow rods on the host", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await selectGame(host, "테이블 사커");
  // Against the computer or over Wi-Fi; no 로컬 2인.
  await expect(host.getByLabel("로컬 2인", { exact: true })).toHaveCount(0);
  await begin(host, guest, "테이블 사커");
  await expect(guest.locator("#pg-side-1")).toContainText("나 (노랑)");
  await expect(host.locator("#pg-side-1")).toContainText("민수 (노랑)");
  const slides = async (page: Page) => ((await canvasOf(page).getAttribute("data-slides")) ?? "NaN;NaN").split(";").map(Number);
  // Seen from its own end, ↓ pulls the guest's rods toward it: on the host's table they go the other way across.
  await canvasOf(guest).focus();
  await guest.keyboard.down("ArrowDown");
  await expect.poll(async () => (await slides(host))[1], { timeout: 15000 }).toBeLessThan(-0.2);
  await guest.keyboard.up("ArrowDown");
  // The guest's own screen has them there too.
  await expect.poll(async () => (await slides(guest))[1], { timeout: 10000 }).toBeLessThan(-0.2);
  // The host's rods are its own: they did not move with the guest's keys.
  expect(Math.abs((await slides(host))[0])).toBeLessThan(0.05);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("table tennis on two devices: the guest stands behind the far end, its mouse moves its blue paddle on the host, and its press tosses its serve there and its stroke serves it", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await begin(host, guest, "탁구");
  // Blue serves first: the guest is told it is its serve.
  await expect(guest.locator("#turn")).toContainText("내 서브");
  await expect(host.locator("#turn")).toContainText("상대 서브");
  const paddles = async (page: Page) => ((await canvasOf(page).getAttribute("data-paddles")) ?? "NaN,NaN;NaN,NaN").split(";").map(pair2);
  // A point behind the far end, as the guest's eye sees it (turned round, from behind that end).
  const box = (await canvasOf(guest).boundingBox())!,
    camera = new PerspectiveCamera(50, box.width / box.height, 0.05, 80);
  rallyCamera(camera, box.width / box.height, 0, 0, 1);
  const v = new Vector3(0.45, HAND_Y, -HALF_L - 0.3).project(camera),
    at = { x: box.x + ((v.x + 1) / 2) * box.width, y: box.y + ((1 - v.y) / 2) * box.height };
  await guest.mouse.move(at.x, at.y, { steps: 4 });
  await expect.poll(async () => (await paddles(host))[1][0], { timeout: 15000 }).toBeGreaterThan(0.25);
  expect((await paddles(host))[1][1]).toBeLessThan(-HALF_L);
  // The host's hall tosses the ball when the guest presses (watched every frame: a toss lasts half a second).
  const tossed = host.waitForFunction(() => document.querySelector<HTMLCanvasElement>("main.game-layout canvas")?.dataset.phase === "toss", null, { polling: "raf", timeout: 20000 });
  await guest.mouse.down();
  await guest.mouse.up();
  await tossed;
  // And the toss is struck: the guest's keyboard stroke (Space while the ball is up) serves it on the host's hall. The
  // user found a guest's serve never went (its tossed ball was struck only on the near end's serve). Tossed again
  // until a stroke lands in time, the machine here being slow.
  const served = host.waitForFunction(() => document.querySelector<HTMLCanvasElement>("main.game-layout canvas")?.dataset.phase === "rally", null, { polling: "raf", timeout: 60000 });
  let struck = false;
  served.then(() => (struck = true)).catch(() => {});
  await canvasOf(guest).focus();
  for (let k = 0; k < 12 && !struck; k++) {
    await expect.poll(async () => (await canvasOf(guest).getAttribute("data-phase")) === "ready" || struck, { timeout: 10000 }).toBe(true);
    if (struck) break;
    await guest.keyboard.press(" ");
    await expect.poll(async () => (await canvasOf(guest).getAttribute("data-phase")) !== "ready" || struck, { timeout: 5000 }).toBe(true).catch(() => {});
    await guest.waitForTimeout(150 + 60 * (k % 4));
    await guest.keyboard.press(" ");
    await guest.waitForTimeout(600);
  }
  await served;
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("table tennis on two devices by touch: the guest's finger tosses its serve and its swipe serves it on the host; a tap tosses the next", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "fingers are the phone's");
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await begin(host, guest, "탁구");
  await expect(guest.locator("#turn")).toContainText("내 서브");
  const paddles = async (page: Page) => ((await canvasOf(page).getAttribute("data-paddles")) ?? "NaN,NaN;NaN,NaN").split(";").map(pair2);
  const box = (await canvasOf(guest).boundingBox())!,
    camera = new PerspectiveCamera(50, box.width / box.height, 0.05, 80);
  rallyCamera(camera, box.width / box.height, 0, 0, 1);
  const screen = (x: number, z: number) => {
    const v = new Vector3(x, HAND_Y, z).project(camera);
    return { x: box.x + ((v.x + 1) / 2) * box.width, y: box.y + ((1 - v.y) / 2) * box.height };
  };
  // The host's hall watched every frame (a toss lasts half a second): what phases it goes through.
  const phases = () =>
    host.evaluate(() => {
      const w = window as unknown as { phases?: string[] };
      if (!w.phases) {
        w.phases = [];
        const look = () => {
          const phase = document.querySelector<HTMLCanvasElement>("main.game-layout canvas")?.dataset.phase ?? "";
          if (w.phases![w.phases!.length - 1] !== phase) w.phases!.push(phase);
          requestAnimationFrame(look);
        };
        look();
      }
      return w.phases;
    });
  await phases();
  // A finger put down tosses the guest's serve; pushed forward, the blue paddle follows it on the host and strikes the
  // ball. The user found a guest's serve never went (its toss was struck only on the near end's serve).
  const cdp = await guest.context().newCDPSession(guest),
    from = screen(-0.3, -HALF_L - 0.3),
    to = screen(-0.3, -HALF_L + 0.3);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  await expect.poll(async () => (await phases()).includes("toss"), { timeout: 15000 }).toBe(true);
  for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 6, y: from.y + ((to.y - from.y) * k) / 6, id: 1 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  // Tossed again by a slow machine's late swipe, the ball may have fallen first: tossed and swiped until it is served.
  for (let k = 0; k < 8 && !(await phases()).includes("rally"); k++) {
    await expect.poll(async () => (await canvasOf(guest).getAttribute("data-phase")) === "ready" || (await phases()).includes("rally"), { timeout: 10000 }).toBe(true);
    if ((await phases()).includes("rally")) break;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y, id: 3 + k }] });
    await guest.waitForTimeout(80 * (k % 4));
    for (let j = 1; j <= 3; j++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * j) / 3, y: from.y + ((to.y - from.y) * j) / 3, id: 3 + k }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  expect(await phases()).toContain("rally");
  // The point over and the guest's serve again, a finger drawn across moves the blue paddle there, and a tap tosses it.
  await expect.poll(async () => `${await canvasOf(guest).getAttribute("data-phase")}|${await canvasOf(guest).getAttribute("data-server")}`, { timeout: 30000 }).toBe("ready|1");
  const across = screen(0.45, -HALF_L - 0.3);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: across.x, y: across.y, id: 19 }] });
  await expect.poll(async () => (await paddles(host))[1][0], { timeout: 15000 }).toBeGreaterThan(0.25);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await canvasOf(guest).getAttribute("data-phase")) === "ready", { timeout: 15000 }).toBe(true);
  await host.evaluate(() => ((window as unknown as { phases: string[] }).phases.length = 0));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: across.x, y: across.y, id: 20 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await phases()).includes("toss"), { timeout: 15000 }).toBe(true);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("badminton on two devices: the guest stands behind the far end, its strokes return the host's serve and its jump shows on the host", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await begin(host, guest, "배드민턴");
  // Red (the host) serves first; the guest is told the other serves, and stands behind the far end.
  await expect(host.locator("#turn")).toContainText("내 서브");
  await expect(guest.locator("#turn")).toContainText("상대 서브");
  const data = (page: Page) => page.evaluate(() => ({ ...document.querySelector<HTMLCanvasElement>("main.game-layout canvas")!.dataset }));
  const triple = (t: string | undefined) => (t ?? "NaN,NaN,NaN").split(",").map(Number);
  await expect.poll(async () => triple((await data(guest)).me)[2], { timeout: 15000 }).toBeLessThan(0);
  // The host serves long; the guest strikes it back with its keys as it comes, and jumps once while it flies.
  await canvasOf(host).focus();
  await host.keyboard.press("ArrowUp");
  await canvasOf(guest).focus();
  let returned = false,
    jumped = false;
  const start = Date.now();
  while (Date.now() - start < 90000 && !(returned && jumped)) {
    const d = await data(guest),
      s = triple(d.shuttle),
      me = triple(d.me);
    if ((await data(host)).phase === "ready" && (await data(host)).server === "0") {
      await canvasOf(host).focus();
      await host.keyboard.press("ArrowUp");
      await canvasOf(guest).focus();
    }
    if (d.phase === "flying" && d.hitter === "0" && s[2] < 0) {
      if (!jumped) {
        await guest.locator(".bd-jump").dispatchEvent("pointerdown");
        jumped = await expect
          .poll(async () => triple((await data(host)).players?.split(";")[1])[1], { timeout: 4000 })
          .toBeGreaterThan(0)
          .then(() => true)
          .catch(() => false);
      } else if (Math.hypot(s[0] - me[0], s[2] - me[2]) < 2.4) await guest.keyboard.press("ArrowUp");
    }
    if ((await data(host)).hitter === "1" && (await data(host)).phase === "flying") returned = true;
    await guest.waitForTimeout(40);
  }
  if (process.env.SHOT_DIR) for (const [name, page] of [["host", host], ["guest", guest]] as const) await page.screenshot({ path: `${process.env.SHOT_DIR}/bd-wifi-${name}-${info.project.name}.png` });
  expect(jumped).toBe(true);
  expect(returned).toBe(true);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("gold raid on two devices: the guest's keys run, jump and strike its blue bandit on the host, each follows its own bandit, and both see the same valley", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await begin(host, guest, "금화 쟁탈전");
  const data = (page: Page) => page.evaluate(() => ({ ...document.querySelector<HTMLCanvasElement>("main.game-layout canvas")!.dataset }));
  const men = async (page: Page) => ((await data(page)).men ?? "NaN,NaN;NaN,NaN").split(";").map((m) => m.split(",").map(Number));
  const counts = async (page: Page, key: string) => ((await data(page))[key] ?? "NaN,NaN").split(",").map(Number);
  /** A key held (or let go) on a device, as its document hears it. */
  const key = (page: Page, code: string, down: boolean) => page.evaluate(([c, d]) => void document.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { code: c as string, bubbles: true })), [code, down] as const);
  // Each device knows its own bandit: the host red (seat 0), the guest blue; the board names 나 and 상대.
  await expect(canvasOf(host)).toHaveAttribute("data-mine", "0");
  await expect(canvasOf(guest)).toHaveAttribute("data-mine", "1");
  await expect(host.locator(".gr-hud .gr-s0 b")).toHaveText("나");
  await expect(host.locator(".gr-hud .gr-s1 b")).toHaveText("상대");
  await expect(guest.locator(".gr-hud .gr-s1 b")).toHaveText("나");
  await expect(guest.locator(".gr-hud .gr-s0 b")).toHaveText("상대");
  await expect(guest.locator("#turn")).toContainText("내 산적은 파랑");
  for (const page of [host, guest]) await expect(page.locator(".gr-map .gr-map-castle")).toHaveCount(2);
  // No split screen over Wi-Fi: each eye is on its own end of the valley (the guest's at the right).
  await expect(canvasOf(guest)).toHaveAttribute("data-split", "false");
  await expect.poll(async () => Number((await data(guest)).eye), { timeout: 15000 }).toBeGreaterThanOrEqual(Number((await data(host)).eye));
  // The guest's ← runs blue toward the middle on the host's valley, and its own screen shows it there.
  const blue = (await men(host))[1][0];
  await key(guest, "ArrowLeft", true);
  await expect.poll(async () => (await men(host))[1][0], { timeout: 60000 }).toBeLessThan(blue - 1.2);
  await key(guest, "ArrowLeft", false);
  await expect.poll(async () => Math.abs((await men(guest))[1][0] - (await men(host))[1][0]), { timeout: 15000 }).toBeLessThan(0.3);
  // Its jump and its strike happen on the host (and are heard back on the guest).
  await key(guest, "ArrowUp", true);
  await key(guest, "ArrowUp", false);
  await expect.poll(async () => (await counts(host, "jumps"))[1], { timeout: 15000 }).toBeGreaterThan(0);
  await key(guest, "ArrowDown", true);
  await key(guest, "ArrowDown", false);
  await expect.poll(async () => (await counts(host, "swings"))[1], { timeout: 15000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await counts(guest, "swings"))[1], { timeout: 15000 }).toBeGreaterThan(0);
  // The host's own D runs red, and the guest sees it run.
  const red = (await men(guest))[0][0];
  await key(host, "KeyD", true);
  await expect.poll(async () => (await men(guest))[0][0], { timeout: 60000 }).toBeGreaterThan(red + 1.2);
  await key(host, "KeyD", false);
  // Both valleys agree on the treasuries and the target.
  await expect.poll(async () => (await data(guest)).gold, { timeout: 15000 }).toBe((await data(host)).gold);
  expect((await data(guest)).target).toBe((await data(host)).target);
  // On a touch screen each has one lever and 치기, in its own colour.
  if (info.project.name === "mobile") {
    await expect(guest.locator(".gr-pad .gr-stick")).toHaveCount(1);
    expect(await guest.locator(".gr-pad .gr-stick").evaluate((el) => (el as HTMLElement).style.getPropertyValue("--side"))).not.toBe(await host.locator(".gr-pad .gr-stick").evaluate((el) => (el as HTMLElement).style.getPropertyValue("--side")));
  }
  if (process.env.SHOT_DIR) for (const [name, page] of [["host", host], ["guest", guest]] as const) await page.screenshot({ path: `${process.env.SHOT_DIR}/gr-wifi-${name}-${info.project.name}.png` });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
