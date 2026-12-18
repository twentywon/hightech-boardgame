import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { cellPos, tttSubject } from "../../src/games/tictactoe/layout";
import { selectGame } from "./library";
import { FakeWifi, joinWithPin, roomPin } from "./fake-app";

/** Two Android bridges on a simulated Wi-Fi. Only the host and guest UIs provide the code. */
test.setTimeout(300000);

const moves = async (page: Page) => Number(/(\d+)/.exec(await page.locator("#move-count").innerText())?.[1] ?? 0);

/** A phone of its own on the fake Wi-Fi at `ip`, with the project's screen and the page errors it hears. */
async function phone(browser: Browser, info: TestInfo, wifi: FakeWifi, ip: string) {
  const use = info.project.use;
  const context = await browser.newContext({
    baseURL: use.baseURL,
    viewport: use.viewport,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    userAgent: use.userAgent,
  });
  await wifi.attach(context, ip);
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
async function cellAt(page: Page, cell: number) {
  const box = (await page.locator("main.game-layout canvas").boundingBox())!,
    aspect = box.width / box.height,
    subject = tttSubject("classic", aspect),
    camera = new PerspectiveCamera(FOV, aspect, 0.1, 120),
    distance = cameraDistance(aspect, false, subject),
    flat = Math.cos(subject.tilt) * distance;
  camera.position.set(0, Math.sin(subject.tilt) * distance, flat);
  camera.lookAt(0, subject.lookY, 0);
  camera.updateMatrixWorld();
  const p = cellPos("classic", cell),
    v = new Vector3(p.x, p.y + 0.05, p.z).project(camera);
  return { x: box.x + ((v.x + 1) / 2) * box.width, y: box.y + ((1 - v.y) / 2) * box.height };
}
async function tap(page: Page, cell: number) {
  const at = await cellAt(page, cell);
  await page.mouse.click(at.x, at.y);
}
async function agree(pages: Page[], count: number) {
  for (const page of pages) {
    await expect.poll(() => moves(page), { timeout: 30000 }).toBe(count);
    await expect(page.locator("#board")).not.toHaveAttribute("data-animating", "true", { timeout: 30000 });
  }
}

test("four-digit app invitation, incorrect codes, play and automatic reconnect", async ({ browser }, info) => {
  const wifi = new FakeWifi();
  const a = await phone(browser, info, wifi, "192.168.0.12"),
    b = await phone(browser, info, wifi, "192.168.0.23"),
    host = a.page,
    guest = b.page;
  await lobby(host, "틱택토", "방장");
  await host.locator("#net-host").click();
  const pin = await roomPin(host);
  await expect(host.locator("#net-qr, #net-address, #net-invite, .net-qr")).toHaveCount(0);
  await expect(host.locator("#net-start")).toBeInViewport({ ratio: 1 });
  await host.screenshot({ path: info.outputPath("host.png"), animations: "disabled" });
  await lobby(guest, "틱택토", "민수");
  await guest.locator("#net-join").click();
  const input = guest.locator("#net-pin");
  await expect(input).toHaveAttribute("inputmode", "numeric");
  await expect(guest.locator(".net-room, #net-scan-room, #net-address-in")).toHaveCount(0);
  await input.fill("3x0");
  await expect(input).toHaveValue("30");
  await input.press("Enter");
  await expect(guest.locator("#net-pin-note")).toContainText("4자리");
  await input.fill(pin === "0000" ? "0001" : "0000");
  await guest.locator("#net-pin-join").click();
  await expect(guest.locator("#net-pin-note")).toContainText("방을 찾지 못했습니다", { timeout: 12000 });
  await expect(host.locator(".net-people li")).toHaveCount(1);
  await guest.screenshot({ path: info.outputPath("error.png"), animations: "disabled" });
  await input.fill(pin);
  await input.press("Enter");
  await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 15000 });
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
  await expect(host.locator(".net-people li", { hasText: "민수" })).toBeVisible();
  await expect.poll(() => wifi.services.get([...wifi.services.keys()].find((k) => k.startsWith("wtg-"))!)?.attrs.p).toBe("2");

  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(page.locator("main.game-layout canvas")).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  const attrs = () => [...wifi.services.values()][0]?.attrs;
  await expect.poll(() => attrs()?.on).toBe("1");
  expect(attrs()?.k).toBeUndefined();
  await tap(host, 4);
  await agree([host, guest], 1);
  await tap(guest, 0);
  await agree([host, guest], 2);

  // The guest's Wi-Fi drops while the host is to move, for a while: both are told, the room stays announced, and
  // the guest tries again by itself.
  wifi.drop(guest, true);
  await expect.poll(() => attrs()?.p, { timeout: 15000 }).toBe("1");
  wifi.restore(guest);
  await expect.poll(() => attrs()?.p, { timeout: 30000 }).toBe("2");
  expect(await moves(guest)).toBe(2);
  await tap(host, 8);
  await agree([host, guest], 3);
  await tap(guest, 2);
  await agree([host, guest], 4);
  await guest.screenshot({ path: info.outputPath("reconnected.png"), animations: "disabled" });
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("table tennis in the app: the guest's finger moves its blue paddle on the host and its tap tosses its serve", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "fingers are the phone's");
  const wifi = new FakeWifi();
  const a = await phone(browser, info, wifi, "192.168.0.12"),
    b = await phone(browser, info, wifi, "192.168.0.23"),
    host = a.page,
    guest = b.page;
  await lobby(host, "탁구", "방장");
  await host.locator("#net-host").click();
  await lobby(guest, "탁구", "민수");
  await guest.locator("#net-join").click();
  await joinWithPin(host, guest);
  await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 15000 });
  await host.locator("#net-start").click();
  const canvasOf = (page: Page) => page.locator("main.game-layout canvas");
  for (const page of [host, guest]) await expect(canvasOf(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(guest.locator("#turn")).toContainText("내 서브");
  const paddles = async () => ((await canvasOf(host).getAttribute("data-paddles")) ?? "NaN,NaN;NaN,NaN").split(";").map((p) => p.split(",").map(Number));
  const box = (await canvasOf(guest).boundingBox())!,
    cdp = await guest.context().newCDPSession(guest),
    from = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.75 },
    to = { x: box.x + box.width * 0.62, y: box.y + box.height * 0.75 };
  const before = (await paddles())[1][0];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
  for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 6, y: to.y, id: 1 }] });
  await expect.poll(async () => Math.abs((await paddles())[1][0] - before), { timeout: 15000 }).toBeGreaterThan(0.15);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const tossed = host.waitForFunction(() => document.querySelector<HTMLCanvasElement>("main.game-layout canvas")?.dataset.phase === "toss", null, { polling: "raf", timeout: 20000 });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: to.x, y: to.y, id: 2 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await tossed;
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("yut nori for four in the app: the host starts the game with three guests and every phone lays the yard and plays on", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "the app is the phone's");
  const wifi = new FakeWifi();
  const phones = [await phone(browser, info, wifi, "192.168.0.12"), await phone(browser, info, wifi, "192.168.0.23"), await phone(browser, info, wifi, "192.168.0.34"), await phone(browser, info, wifi, "192.168.0.45")],
    pages = phones.map((p) => p.page),
    [host] = pages;
  await lobby(host, "윷놀이", "방장");
  await host.locator("#net-host").click();
  for (const [k, name] of ["민수", "지아", "하늘"].entries()) {
    const guest = pages[k + 1];
    await lobby(guest, "윷놀이", name);
    await guest.locator("#net-join").click();
    await joinWithPin(host, guest);
    await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 15000 });
    await expect(host.locator(".net-people li", { hasText: name })).toBeVisible({ timeout: 15000 });
  }
  await host.locator("#net-start").click({ noWaitAfter: true, timeout: 120000 });
  for (const page of pages) await expect(page.locator("main.game-layout canvas")).toBeVisible({ timeout: 120000 });
  await expect.poll(() => host.evaluate(() => document.querySelectorAll(".yut-sides li").length), { timeout: 60000 }).toBe(4);
  const turnOf = () => host.locator("#board").getAttribute("data-turn");
  for (let k = 0; k < 4; k++) {
    for (const page of pages) await expect(page.locator("#board")).not.toHaveAttribute("data-animating", "true", { timeout: 60000 });
    // What every phone must agree on: whose turn, the throws waiting to be used and the move count (a throw moves no piece).
    const yard = (page: Page) => page.evaluate(() => [document.getElementById("board")!.dataset.turn, document.getElementById("yut-pending")?.textContent, document.getElementById("move-count")?.textContent].join(" | "));
    const mover = pages[Number(await turnOf())],
      before = await yard(host);
    const choice = mover.locator("#yut-moves button:not([disabled])");
    if (await choice.count()) await choice.first().evaluate((b) => (b as HTMLButtonElement).click());
    else {
      await expect(mover.locator("#yut-throw")).toBeEnabled({ timeout: 60000 });
      await mover.locator("#yut-throw").first().evaluate((el) => (el as HTMLElement).click());
    }
    await expect.poll(() => yard(host), { timeout: 60000 }).not.toBe(before);
    for (const page of pages) await expect.poll(() => yard(page), { timeout: 30000 }).toBe(await yard(host));
  }
  for (const p of phones) expect(p.errors).toEqual([]);
});

test("yut nori in the app: a phone whose Wi-Fi drops comes back to its seat by itself, without a tap, once the Wi-Fi is back", async ({ browser }, info) => {
  test.skip(info.project.name !== "mobile", "the app is the phone's");
  const wifi = new FakeWifi();
  const a = await phone(browser, info, wifi, "192.168.0.12"),
    b = await phone(browser, info, wifi, "192.168.0.23"),
    host = a.page,
    guest = b.page;
  await lobby(host, "윷놀이", "방장");
  await host.locator("#net-host").click();
  await lobby(guest, "윷놀이", "민수");
  await guest.locator("#net-join").click();
  await joinWithPin(host, guest);
  await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 15000 });
  await host.locator("#net-start").click({ noWaitAfter: true, timeout: 120000 });
  for (const page of [host, guest]) await expect(page.locator("main.game-layout canvas")).toBeVisible({ timeout: 120000 });
  const yard = (page: Page) => page.evaluate(() => [document.getElementById("board")!.dataset.turn, document.getElementById("yut-pending")?.textContent, document.getElementById("move-count")?.textContent].join(" | "));
  const rest = (page: Page) => expect(page.locator("#board")).not.toHaveAttribute("data-animating", "true", { timeout: 60000 });
  // The guest's Wi-Fi goes for a while: both are told, and the host's computer stands in for the guest meanwhile.
  await rest(guest);
  wifi.drop(guest, true);
  await expect(guest.locator("#turn")).toContainText("방장과의 연결이 끊겼습니다", { timeout: 15000 });
  await expect(guest.locator("#turn")).toContainText("다시 연결하는 중", { timeout: 15000 });
  await expect(host.locator(".yut-sides")).toContainText("민수", { timeout: 15000 });
  await guest.waitForTimeout(4000);
  // The Wi-Fi is back: the guest returns to its own seat with no tap, and both yards agree.
  wifi.restore(guest);
  await expect(guest.locator("#turn")).not.toContainText("끊겼습니다", { timeout: 20000 });
  await expect(guest.locator("#yut-side-1")).toContainText("나 (홍)");
  await rest(host);
  await rest(guest);
  await expect.poll(async () => (await yard(guest)) === (await yard(host)), { timeout: 30000 }).toBe(true);
  // And it plays on: the next of its turns is its own again.
  for (let k = 0; k < 16 && (await host.locator("#board").getAttribute("data-turn")) !== "1"; k++) {
    await rest(host);
    const before = await yard(host),
      choice = host.locator("#yut-moves button:not([disabled])");
    if ((await host.locator("#board").getAttribute("data-turn")) !== "0") break;
    if (await choice.count()) await choice.first().evaluate((el) => (el as HTMLButtonElement).click());
    else await host.locator("#yut-throw").first().evaluate((el) => (el as HTMLElement).click());
    await expect.poll(() => yard(host), { timeout: 60000 }).not.toBe(before);
  }
  await rest(guest);
  await expect(guest.locator("#board")).toHaveAttribute("data-turn", "1", { timeout: 60000 });
  await expect(guest.locator("#yut-throw")).toBeEnabled({ timeout: 30000 });
  const before = await yard(guest);
  await guest.locator("#yut-throw").first().evaluate((el) => (el as HTMLElement).click());
  await expect.poll(() => yard(host), { timeout: 60000 }).not.toBe(before);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});
