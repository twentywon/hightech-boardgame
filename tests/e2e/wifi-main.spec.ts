import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { cellPos, tttSubject } from "../../src/games/tictactoe/layout";
import { selectGame, leaveTable } from "./library";
import { OnlineDirectory } from "./online-directory";
import { FakeWifi, joinWithPin, roomPin } from "./fake-app";

/** From the collection, route to the host's game by Android code or browser offer. */
test.setTimeout(300000);

const moves = async (page: Page) => Number(/(\d+)/.exec(await page.locator("#move-count").innerText())?.[1] ?? 0);
const canvas = (page: Page) => page.locator("main.game-layout canvas");

/** A device of its own with the project's screen (a phone on the fake Wi-Fi at `ip`, or a plain browser). */
async function device(browser: Browser, info: TestInfo, wifi: FakeWifi | null, ip = "") {
  const use = info.project.use;
  const context = await browser.newContext({
    baseURL: use.baseURL,
    viewport: use.viewport,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    userAgent: use.userAgent,
  });
  if (wifi) await wifi.attach(context, ip);
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  return { page, errors };
}
/** The host opens a room of `game` from its setup, as before. */
async function hostRoom(page: Page, game: string) {
  await selectGame(page, game);
  await page.getByLabel("와이파이 · 온라인", { exact: true }).check();
  await page.locator(".game-stage button.primary").click();
  await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
  await page.locator("#net-name").fill("방장");
  await page.locator("#net-host").click();
}
/** The collection's 참가하기 window, my name typed. */
async function joinWindow(page: Page, name: string) {
  await page.locator("#join-room").click();
  await expect(page.locator("dialog.net-join[open]")).toBeVisible();
  await page.locator("dialog.net-join #net-name").fill(name);
}
async function cellAt(page: Page, cell: number) {
  const box = (await canvas(page).boundingBox())!,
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
/** Keys on the table's canvas, again until the move is made (a table still settling takes none). */
async function keyed(page: Page, keys: string[], count: number) {
  await expect(async () => {
    await canvas(page).focus();
    for (const key of keys) await page.keyboard.press(key);
    await expect.poll(() => moves(page), { timeout: 2000 }).toBe(count);
  }).toPass({ timeout: 30000 });
}

test("four-digit main screen invitation routes straight to the host's game", async ({ browser }, info) => {
  const wifi = new FakeWifi();
  const a = await device(browser, info, wifi, "192.168.0.12"),
    b = await device(browser, info, wifi, "192.168.0.23"),
    host = a.page,
    guest = b.page;
  await hostRoom(host, "틱택토");
  await expect(guest.locator("#join-room")).toContainText("4자리");
  await guest.screenshot({ path: info.outputPath("home.png"), animations: "disabled" });
  await joinWindow(guest, "민수");
  await expect(guest.locator(".net-join")).not.toContainText("QR");
  await guest.locator("#net-pin").fill(await roomPin(host));
  await guest.screenshot({ path: info.outputPath("entry.png"), animations: "disabled" });
  await guest.locator("#net-pin-join").click();
  await expect(guest.locator("dialog.net-lobby:not(.net-join) .net-seats")).toBeVisible({ timeout: 20000 });
  await expect(guest.locator("dialog.net-lobby h2")).toHaveText("틱택토");
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
  await expect(guest.locator("dialog.entry")).toHaveCount(0);
  await expect(host.locator(".net-people li", { hasText: "민수" })).toBeVisible();
  await guest.screenshot({ path: info.outputPath("seats.png"), animations: "disabled" });
  await host.screenshot({ path: info.outputPath("ready.png"), animations: "disabled" });
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await tap(host, 4);
  await agree([host, guest], 1);
  await tap(guest, 0);
  await agree([host, guest], 2);

  // Back: the collection again, and the host is told the guest left.
  await leaveTable(guest);
  await expect(guest.locator("#join-room")).toBeVisible();
  await leaveTable(host);
  await hostRoom(host, "오목");
  await joinWindow(guest, "민수");
  await joinWithPin(host, guest);
  await expect(guest.locator("dialog.net-lobby:not(.net-join) .net-seats")).toBeVisible({ timeout: 20000 });
  await expect(guest.locator("dialog.net-lobby h2")).toHaveText("오목");
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvas(page)).toBeVisible({ timeout: 30000 });
  await keyed(host, ["Enter"], 1);
  await agree([host, guest], 1);
  await keyed(guest, ["ArrowRight", "Enter"], 2);
  await agree([host, guest], 2);
  await leaveTable(guest);
  await expect(guest.locator("#join-room")).toBeVisible();
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("in a browser: the guest pastes the host's invite on the main screen and lands in that game's room; an old invite asks to open the game first", async ({ browser }, info) => {
  const a = await device(browser, info, null),
    b = await device(browser, info, null),
    host = a.page,
    guest = b.page;
  await hostRoom(host, "틱택토");
  await host.locator("#net-invite").click();
  const offer = host.locator("#net-offer");
  await expect(offer).toBeVisible({ timeout: 20000 });
  const invite = await offer.inputValue();
  expect(invite).toMatch(/^WTGG:TIC-TAC-TOE\/WTG1/);

  await joinWindow(guest, "민수");
  // The same code without its game (as an older device makes it) cannot say where to go.
  await guest.locator("dialog.net-join #net-offer-in").fill(invite.replace(/^WTGG:[^/]*\//, ""));
  await guest.locator("dialog.net-join #net-accept").click();
  await expect(guest.locator("dialog.net-join .net-pair-note")).toContainText("게임이 적혀 있지 않습니다");
  await guest.locator("dialog.net-join #net-offer-in").fill(invite);
  await guest.locator("dialog.net-join #net-accept").click();
  const answer = guest.locator("#net-answer");
  await expect(answer).toBeVisible({ timeout: 20000 });
  await expect(guest.locator("dialog.net-lobby h2")).toHaveText("틱택토");
  await host.locator("#net-answer-in").fill(await answer.inputValue());
  await host.locator("#net-connect").click();
  await expect(guest.locator(".net-seats")).toBeVisible({ timeout: 30000 });
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await tap(host, 4);
  await agree([host, guest], 1);
  await tap(guest, 0);
  await agree([host, guest], 2);
  await leaveTable(guest);
  await expect(guest.locator("#join-room")).toBeVisible();
  await expect(host.locator("#turn")).toContainText("민수 님이 나갔습니다", { timeout: 15000 });
  // The seat of the guest who left is played by the host's computer (the user asked).
  await tap(host, 8);
  await agree([host], 4);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("in the app: the host leaving ends the room for everyone, and the guest is taken back to the collection", async ({ browser }, info) => {
  const wifi = new FakeWifi();
  const a = await device(browser, info, wifi, "192.168.0.12"),
    b = await device(browser, info, wifi, "192.168.0.23"),
    host = a.page,
    guest = b.page;
  await hostRoom(host, "틱택토");
  await joinWindow(guest, "민수");
  await joinWithPin(host, guest);
  await expect(guest.locator("dialog.net-lobby:not(.net-join) .net-seats")).toBeVisible({ timeout: 20000 });
  await host.locator("#net-start").click();
  for (const page of [host, guest]) await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await tap(host, 4);
  await agree([host, guest], 1);
  await leaveTable(host);
  const gone = guest.locator("dialog[open]", { hasText: "방이 없어졌습니다" });
  await expect(gone).toBeVisible({ timeout: 15000 });
  await expect(gone).toContainText("방장이 방을 나가서 이 방은 끝났습니다");
  await gone.getByRole("button", { name: "확인" }).click();
  await expect(guest.locator("#join-room")).toBeVisible();
  await expect.poll(() => wifi.services.size).toBe(0);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("online four-digit invitation, approval, direct play and automatic return", async ({ browser }, info) => {
  // Separate fake Wi-Fi networks, without any room relay between them.
  const hostLan = new FakeWifi(), guestLan = new FakeWifi();
  const a = await device(browser, info, hostLan, "192.168.1.42");
  const b = await device(browser, info, guestLan, "192.168.2.31");
  const host = a.page, guest = b.page, server = new OnlineDirectory();
  await server.attach(host);
  await server.attach(guest);
  await selectGame(host, "틱택토");
  await host.getByLabel("와이파이 · 온라인", { exact: true }).check();
  await host.locator(".game-stage button.primary").click();
  await host.getByRole("button", { name: "온라인 멀티", exact: true }).click();
  await host.locator("#net-name").fill("방장");
  expect((await server.status(host)).sockets).toBe(0);
  for (const role of await host.locator(".net-role").all()) {
    await expect(role).toBeInViewport({ ratio: 0.99 });
    expect(await role.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await host.screenshot({ path: info.outputPath("online-mode.png"), animations: "disabled" });
  await host.locator("#net-host").click();
  const pin = await roomPin(host);
  expect(hostLan.services.size).toBe(0);
  await joinWindow(guest, "민수");
  await guest.locator("[data-net=online]").click();
  await expect(guest.locator("#net-name")).toHaveValue("민수");
  await guest.locator("#net-pin").fill(pin);
  await expect(guest.locator("#net-pin-join")).toBeInViewport({ ratio: 0.99 });
  await guest.screenshot({ path: info.outputPath("online-code.png"), animations: "disabled" });
  await guest.locator("#net-pin-join").click();
  await expect(host.locator(".net-request")).toContainText("민수", { timeout: 30000 });
  await expect(host.locator(".net-people")).not.toContainText("민수");
  await expect(guest.locator("#net-pin-note")).toContainText("수락");
  await host.screenshot({ path: info.outputPath("online-approval.png"), animations: "disabled" });
  await host.locator("[data-refuse]").click();
  await expect(guest.locator("#net-pin-note")).toContainText("거절", { timeout: 10000 });
  await guest.locator("#net-pin-join").click();
  await expect(host.locator("[data-accept]")).toBeVisible({ timeout: 30000 });
  await host.locator("[data-accept]").click();
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나", { timeout: 25000 });
  await expect(host.locator(".net-people")).toContainText("민수");
  await expect(host.locator("#net-start")).toBeInViewport({ ratio: 1 });
  await host.screenshot({ path: info.outputPath("online-host.png"), animations: "disabled" });
  await host.locator("#net-start").click();
  for (const p of [host, guest]) {
    await expect(canvas(p)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    const { servers } = await server.status(p);
    expect(servers.length).toBeGreaterThan(0);
    for (const url of servers) expect(url).toMatch(/^stun:/);
  }
  await expect.poll(async () => (await server.status(guest)).active).toBe(0);
  await tap(host, 4);
  await agree([host, guest], 1);
  await tap(guest, 0);
  await agree([host, guest], 2);
  const before = (await server.status(guest)).sockets;
  await server.drop(guest);
  await expect.poll(async () => {
    const { sockets, channels } = await server.status(guest);
    return sockets > before && channels === 1;
  }, { timeout: 35000 }).toBe(true);
  await agree([host, guest], 2);
  await tap(host, 8);
  await agree([host, guest], 3);
  await tap(guest, 2);
  await agree([host, guest], 4);
  await guest.screenshot({ path: info.outputPath("online-game.png"), animations: "disabled" });
  await leaveTable(host);
  await expect.poll(async () => (await server.status(host)).active).toBe(0);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
  await host.context().close();
  await guest.context().close();
});

test("local pair still plays on one screen without a signalling socket", async ({ page }) => {
  await page.goto("/");
  const directory = new OnlineDirectory();
  await directory.attach(page);
  await selectGame(page, "틱택토");
  await page.locator('.mode-select input[value="local"]').check();
  await page.locator(".game-stage button.primary").click();
  await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await tap(page, 4);
  await agree([page], 1);
  await tap(page, 0);
  await agree([page], 2);
  expect((await directory.status(page)).sockets).toBe(0);
});
