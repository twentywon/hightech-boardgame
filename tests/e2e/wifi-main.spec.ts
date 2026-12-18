import { profile, server, joinWindow, joinWithPin, roomPin, approve } from "./online-directory";
import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { cellPos, tttSubject } from "../../src/games/tictactoe/layout";
import { selectGame, leaveTable } from "./library";

/** From the collection, route to the host's game after host approval. */
test.setTimeout(300000);

const moves = async (page: Page) => Number(/(\d+)/.exec(await page.locator("#move-count").innerText())?.[1] ?? 0);
const canvas = (page: Page) => page.locator("main.game-layout canvas");

/** A device of its own with the project's screen (one browser context per player). */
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
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await server.attach(page);
  return { page, errors };
}
/** The host opens a room of `game` from its setup, as before. */
async function hostRoom(page: Page, game: string, capture?: TestInfo) {
  await profile(page, "방장");
  await selectGame(page, game);
  if (game === "축구") await page.locator("#so-wifi").click();
  else {
    await page.getByLabel("온라인 방 만들기", { exact: true }).check();
    await page.locator(".game-stage button.primary").click();
  }
  await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
  await expect(page.locator("#net-name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "참가하기" })).toHaveCount(0);
  await expect(page.locator("#net-join, #net-pin, #net-pin-join")).toHaveCount(0);
  await expect(page.locator("#net-host")).toBeInViewport({ ratio: 0.99 });
  if (capture) await page.screenshot({ path: capture.outputPath("create.png"), animations: "disabled" });
  await page.locator("#net-host").click();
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

for (const [id, game] of [["ttt", "틱택토"], ["gomoku", "오목"], ["soccer", "축구"]]) {
  test(`waiting lobby returns to main after host exit and accepts a new invitation - ${id}`, async ({ browser }, info) => {
    const a = await device(browser, info), b = await device(browser, info);
    const host = a.page, guest = b.page;
    const capture = (name: string) => guest.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
    try {
      for (const round of [1, 2]) {
        await hostRoom(host, game, round === 1 ? info : undefined);
        const pin = await roomPin(host);
        await joinWindow(guest, "민수");
        await guest.locator("#net-pin").fill(pin);
        if (round === 1) await capture("invite");
        await guest.locator("#net-pin-join").click();
        await approve(host);
        await expect(guest.locator(".net-lobby h2")).toHaveText(game, { timeout: 15000 });
        await expect(guest.locator(game === "축구" ? ".net-camps .so-row.me" : ".net-seat").filter({ hasText: "나" })).toBeVisible();
        await expect(host.locator(game === "축구" ? ".net-camps .so-row" : ".net-people li").filter({ hasText: "민수" })).toBeVisible();
        await expect(guest.locator("#net-pin, #net-join, #net-host, #net-start")).toHaveCount(0);
        await capture(round === 1 ? "waiting" : "rejoined");

        // Both an orderly close and a tab disappearing before the guest can receive a bye.
        if (round === 1) await host.locator("#net-cancel").click();
        else await host.close();
        await expect(guest.locator("#join-room")).toBeInViewport({ ratio: 0.98, timeout: 15000 });
        await expect(guest.locator("dialog[open], main.entry-backdrop, main.game-layout")).toHaveCount(0);
        await expect.poll(async () => (await server.status(guest)).channels).toBe(0);
        if (round === 1) await capture("home");
      }
      expect(a.errors).toEqual([]);
      expect(b.errors).toEqual([]);
    } finally {
      await host.context().close();
      await guest.context().close();
    }
  });
}

test("four-digit main screen invitation routes straight to the host's game", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
    host = a.page,
    guest = b.page;
  await hostRoom(host, "틱택토");
  await expect(guest.locator("#join-room")).toHaveText("참가하기");
  await guest.screenshot({ path: info.outputPath("home.png"), animations: "disabled" });
  await joinWindow(guest, "민수");
  await expect(guest.locator(".net-join")).not.toContainText("QR");
  await guest.locator("#net-pin").fill(await roomPin(host));
  await guest.screenshot({ path: info.outputPath("entry.png"), animations: "disabled" });
  await guest.locator("#net-pin-join").click();
  await approve(host);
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

test("in the app: the host leaving ends the room for everyone, and the guest is taken back to the collection", async ({ browser }, info) => {
  const a = await device(browser, info),
    b = await device(browser, info),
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
  await expect.poll(() => server.status(host).then((s) => s.active)).toBe(0);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("online four-digit invitation, approval, direct play and automatic return", async ({ browser }, info) => {
  const a = await device(browser, info);
  const b = await device(browser, info);
  const host = a.page, guest = b.page;
  await profile(host, "방장");
  await selectGame(host, "틱택토");
  await host.getByLabel("온라인 방 만들기", { exact: true }).check();
  await host.locator(".game-stage button.primary").click();
  await expect(host.locator("[data-net], .net-transport, .net-qr, #net-invite")).toHaveCount(0);
  await expect(host.locator("dialog.net-lobby")).not.toContainText("와이파이");
  await expect(host.locator("dialog.net-lobby")).toContainText("온라인 멀티");
  await expect(host.locator("#net-name")).toHaveCount(0);
  expect((await server.status(host)).sockets).toBe(0);
  await expect(host.locator("#net-host")).toBeInViewport({ ratio: 0.99 });
  await expect(host.locator("#net-join, #net-pin, #net-pin-join")).toHaveCount(0);
  await host.screenshot({ path: info.outputPath("online-mode.png"), animations: "disabled" });
  await host.locator("#net-host").click();
  const pin = await roomPin(host);
  expect((await server.status(host)).active).toBe(1);
  await joinWindow(guest, "민수");
  await expect(guest.locator(".net-join")).not.toContainText(/와이파이|QR/);
  await expect(guest.locator("[data-net], #net-offer-in")).toHaveCount(0);
  expect((await server.status(guest)).sockets).toBe(0);
  await expect(guest.locator("#net-name")).toHaveCount(0);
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
  await server.attach(page);
  await selectGame(page, "틱택토");
  await page.locator('.mode-select input[value="local"]').check();
  await page.locator(".game-stage button.primary").click();
  await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await tap(page, 4);
  await agree([page], 1);
  await tap(page, 0);
  await agree([page], 2);
  expect((await server.status(page)).sockets).toBe(0);
});

for (const inPlay of [false, true]) {
  test(`personal: host removes one player ${inPlay ? "during play" : "in the lobby and plays a new invitation"}`, async ({ browser }, info) => {
    const a = await device(browser, info), b = await device(browser, info);
    const host = a.page, guest = b.page;
    const admit = async () => {
      await joinWindow(guest, "민수");
      await joinWithPin(host, guest);
      await expect(guest.locator(".net-seat").nth(1)).toContainText("나", { timeout: 20000 });
      await expect(guest.locator("[data-kick]")).toHaveCount(0);
    };
    const start = async () => {
      await host.locator("#net-start").click();
      for (const page of [host, guest])
        await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    };
    try {
      await hostRoom(host, "틱택토");
      await admit();
      if (inPlay) {
        await start();
        await host.locator("#pg-pause").click();
        await host.locator("dialog.pause-menu #net-room").click();
      }
      await host.locator("[data-kick]").click();
      await host.locator("[data-keep]").click();
      await host.locator("[data-kick]").click();
      await expect(host.locator("[data-remove]")).toHaveCSS("background-color", /rgb\((165, 57, 36|131, 40, 23)\)/);
      await host.screenshot({ path: info.outputPath("kick.png"), animations: "disabled" });
      await host.locator("[data-remove]").click();
      await expect(guest.locator("#join-room")).toBeVisible({ timeout: 15000 });
      await expect(guest.locator("dialog[open]")).toHaveCount(0);
      await expect(host.locator(".net-seat").nth(1)).toHaveClass(inPlay ? /computer/ : /open/);
      await guest.locator("#personal").click();
      await guest.locator("#online-history").click();
      await expect(guest.locator(".no-matches")).toBeVisible();
      await guest.locator(".pref-close").click();
      if (!inPlay) {
        await admit();
        await start();
        const players = [host, guest];
        for (const [index, cell] of [4, 0, 3, 1, 5].entries()) {
          await tap(players[index % 2], cell);
          await agree(players, index + 1);
        }
        for (const page of [guest, host]) {
          await page.locator("#finale-other").click({ timeout: 15000 });
          await page.locator("#personal").click();
          await page.locator("#online-history").click();
          await expect(page.locator(".record-list tbody tr td")).toHaveText(["틱택토", ...(page === host ? ["1", "0", "0"] : ["0", "0", "1"])]);
        }
        await host.screenshot({ path: info.outputPath("records.png"), animations: "disabled" });
      }
      expect(a.errors).toEqual([]);
      expect(b.errors).toEqual([]);
    } finally {
      await host.context().close();
      await guest.context().close();
    }
  });
}

test("profile: names from settings, code-only invitation and normal stand-in after hard chess", async ({ browser }, info) => {
  const a = await device(browser, info), b = await device(browser, info);
  const host = a.page, guest = b.page;
  try {
    await profile(host, "다온");
    await selectGame(host, "체스");
    await host.getByLabel("AI 대전", { exact: true }).check();
    await host.locator("#chess-difficulty").selectOption("hard");
    await host.getByLabel("온라인 방 만들기", { exact: true }).check();
    await expect(host.locator("#chess-options")).toBeHidden();
    await host.locator("#chess-start").click();
    await expect(host.locator("#net-name")).toHaveCount(0);
    await host.screenshot({ path: info.outputPath("create.png"), animations: "disabled" });
    await host.locator("#net-host").click();
    await joinWindow(guest, "여름");
    await guest.locator("#net-pin").fill(await roomPin(host));
    await guest.screenshot({ path: info.outputPath("pin.png"), animations: "disabled" });
    await guest.locator("#net-pin-join").click();
    await expect(host.locator(".net-request")).toContainText("여름", { timeout: 30000 });
    await approve(host);
    await expect(guest.locator(".net-people")).toContainText("다온", { timeout: 20000 });
    await expect(host.locator(".net-people")).toContainText("여름");
    await host.screenshot({ path: info.outputPath("players.png"), animations: "disabled" });
    await host.locator("#net-start").click();
    for (const p of [host, guest]) await expect(p.locator("#turn")).toHaveAttribute("data-difficulty", "normal", { timeout: 30000 });
    expect([...a.errors, ...b.errors]).toEqual([]);
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});
