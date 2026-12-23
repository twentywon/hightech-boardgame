import { deviceContexts } from "./devices";
import { profile, server, joinWindow, joinWithPin, roomPin } from "./online-directory";
import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { FOV, cameraDistance } from "../../src/engine/camera";
import { cellPos, tttSubject } from "../../src/games/tictactoe/layout";
import { chooseSetup, fastClock, selectGame, leaveTable } from "./library";

const newDevice = deviceContexts();

/** From the collection, enter the host's lobby as soon as the fourth digit is entered. */
test.setTimeout(300000);

const moves = async (page: Page) => Number(/(\d+)/.exec(await page.locator("#move-count").innerText())?.[1] ?? 0);
const canvas = (page: Page) => page.locator("main.game-layout canvas");

/** A device of its own with the project's screen (one browser context per player). */
async function device(browser: Browser, info: TestInfo, fast = false) {
  const context = await newDevice(browser, info);
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Keep enough real time for signalling and reading the short chat bubbles.
  if (fast) await fastClock(page, 2);
  await page.goto("/");
  await server.attach(page);
  return { page, errors };
}
/** The host opens a room of `game` from its setup, as before. */
async function hostRoom(page: Page, game: string, capture?: TestInfo) {
  await profile(page, "방장");
  if (await selectGame(page, game, "net")) await page.locator("dialog.entry button.primary").click();
  await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
  await expect(page.locator("#net-name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "참가하기" })).toHaveCount(0);
  await expect(page.locator("#net-join, #net-pin, #net-pin-join")).toHaveCount(0);
  await expect(page.locator("#net-host")).toHaveCount(0);
  await roomPin(page);
  await expect(page.locator("#net-start")).toBeInViewport({ ratio: 0.98 });
  if (capture) await page.screenshot({ path: capture.outputPath("create.png"), animations: "disabled" });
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

for (const [id, game] of [["ttt", "틱택토"], ["gomoku", "오목"], ["soccer", "평면축구"]]) {
  test(`waiting lobby returns to main after host exit and accepts a new invitation - ${id}`, async ({ browser }, info) => {
    const a = await device(browser, info), b = await device(browser, info);
    const host = a.page, guest = b.page;
    const capture = (name: string) => guest.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
    try {
      for (const round of [1, 2]) {
        await hostRoom(host, game, round === 1 ? info : undefined);
        const pin = await roomPin(host);
        await joinWindow(guest, "민수");
        if (round === 1) {
          await guest.locator("#net-pin").fill(pin.slice(0, 3));
          await capture("invite");
          expect((await server.status(guest)).sockets).toBe(0);
          await guest.locator("#net-pin").press(pin[3]);
        } else await guest.locator("#net-pin").fill(pin);
        await expect(host.locator(".net-request, [data-accept], [data-refuse]")).toHaveCount(0);
        await expect(guest.locator(".net-lobby h2")).toHaveText(game, { timeout: 15000 });
        await expect(guest.locator(game === "평면축구" ? ".net-camps .so-row.me" : ".net-seat").filter({ hasText: "나" })).toBeVisible();
        await expect(host.locator(game === "평면축구" ? ".net-camps .so-row" : ".net-people li").filter({ hasText: "민수" })).toBeVisible();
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
  await expect(guest.locator("dialog.net-lobby:not(.net-join) .net-seats")).toBeVisible({ timeout: 20000 });
  await expect(guest.locator("dialog.net-lobby h2")).toHaveText("틱택토");
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
  await expect(guest.locator("dialog.entry")).toHaveCount(0);
  await expect(host.locator(".net-people li", { hasText: "민수" })).toBeVisible();
  await guest.screenshot({ path: info.outputPath("seats.png"), animations: "disabled" });
  await host.screenshot({ path: info.outputPath("ready.png"), animations: "disabled" });
  await host.locator("#net-start").click();
  for (const page of [host, guest]) {
    await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
  }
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
  for (const page of [host, guest]) {
    await expect(canvas(page)).toBeVisible({ timeout: 30000 });
    await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
  }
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
  for (const page of [host, guest]) {
    await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
  }
  await tap(host, 4);
  await agree([host, guest], 1);
  await leaveTable(host);
  const gone = guest.locator("dialog[open]", { hasText: "방이 없어졌습니다" });
  await expect(gone).toBeVisible({ timeout: 15000 });
  await expect(gone).toContainText("방장이 방을 나가서 이 방은 끝났습니다");
  if (info.project.name === "mobile") await guest.goBack();
  else await gone.getByRole("button", { name: "확인" }).click();
  await expect(guest.locator("main.game-layout, dialog[open]")).toHaveCount(0);
  await expect(guest.locator("#join-room")).toBeVisible();
  await expect.poll(() => server.status(host).then((s) => s.active)).toBe(0);
  expect(a.errors).toEqual([]);
  expect(b.errors).toEqual([]);
});

test("online four-digit invitation, immediate entry, direct play and automatic return", async ({ browser }, info) => {
  const a = await device(browser, info);
  const b = await device(browser, info);
  const host = a.page, guest = b.page;
  await profile(host, "방장");
  await selectGame(host, "틱택토", "net");
  await host.locator(".game-stage button.primary").click();
  await expect(host.locator("[data-net], .net-transport, .net-qr, #net-invite")).toHaveCount(0);
  await expect(host.locator("dialog.net-lobby")).not.toContainText("와이파이");
  await expect(host.locator("dialog.net-lobby")).toContainText("온라인 멀티");
  await expect(host.locator("#net-name")).toHaveCount(0);
  await expect(host.locator("#net-host, .net-request")).toHaveCount(0);
  await expect(host.locator("#net-join, #net-pin, #net-pin-join")).toHaveCount(0);
  await host.screenshot({ path: info.outputPath("online-mode.png"), animations: "disabled" });
  const pin = await roomPin(host);
  expect((await server.status(host)).active).toBe(1);
  await joinWindow(guest, "민수");
  await expect(guest.locator(".net-join")).not.toContainText(/와이파이|QR/);
  await expect(guest.locator("[data-net], #net-offer-in")).toHaveCount(0);
  expect((await server.status(guest)).sockets).toBe(0);
  await expect(guest.locator("#net-name")).toHaveCount(0);
  const digits = guest.locator("#net-pin");
  await expect(digits).toBeInViewport({ ratio: 0.99 });
  await expect(guest.locator("#net-pin-join, #net-pin-retry:visible")).toHaveCount(0);
  await digits.fill(pin === "0000" ? "0001" : "0000");
  await expect(guest.locator("#net-pin-note")).toContainText("방을 찾지 못했습니다", { timeout: 15000 });
  await expect(host.locator(".net-people li")).toHaveCount(1);
  await expect(guest.locator("#net-pin-retry")).toBeVisible();
  await digits.fill(pin.slice(0, 3));
  await expect(guest.locator("#net-pin-retry")).toBeHidden();
  await guest.screenshot({ path: info.outputPath("online-code.png"), animations: "disabled" });
  await digits.press(pin[3]);
  await expect(guest.locator(".net-seat").nth(1)).toContainText("나", { timeout: 25000 });
  await expect(host.locator(".net-people")).toContainText("민수");
  await expect(host.locator(".net-request, [data-accept], [data-refuse]")).toHaveCount(0);
  await expect(host.locator("#net-start")).toBeInViewport({ ratio: 1 });
  await host.screenshot({ path: info.outputPath("online-host.png"), animations: "disabled" });
  await host.locator("#net-start").click();
  for (const p of [host, guest]) {
    await expect(canvas(p)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    await expect(p.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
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
  await selectGame(page, "틱택토", "local");
  await page.locator(".game-stage button.primary").click();
  await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
  await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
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
      for (const page of [host, guest]) {
        await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
        await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
      }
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
    await chooseSetup(host, "체스");
    await expect(host.locator("dialog.entry")).toHaveAttribute("data-play", "ai");
    await host.locator('#chess-difficulty + .choice-group [data-value="hard"]').click();
    await expect(host.locator("#chess-difficulty")).toHaveValue("hard");
    expect(await selectGame(host, "체스", "net")).toBe(false);
    await expect(host.locator("dialog.net-lobby[open]")).toBeVisible();
    await expect(host.locator("#net-name")).toHaveCount(0);
    await host.screenshot({ path: info.outputPath("create.png"), animations: "disabled" });
    await joinWindow(guest, "여름");
    await guest.locator("#net-pin").fill(await roomPin(host));
    await guest.screenshot({ path: info.outputPath("pin.png"), animations: "disabled" });
    await expect(host.locator(".net-people")).toContainText("여름", { timeout: 30000 });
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

test("same online room across rematch, game change and reconnection", async ({ browser }, info) => {
  // Keep the board animation and network timeouts on the same real clock.
  const a = await device(browser, info), b = await device(browser, info);
  const host = a.page, guest = b.page, pair = [host, guest];
  const capture = (name: string) => host.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
  const start = async () => {
    await guest.locator("#net-ready").click();
    await expect(guest.locator("#net-ready")).toHaveAttribute("aria-pressed", "true");
    await expect(host.locator(".net-ready-mark").first()).toBeVisible();
    await host.locator("#net-start").click();
    for (const page of pair) {
      await expect(canvas(page)).toBeVisible({ timeout: 30000 });
      await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
    }
  };
  const win = async () => {
    for (const page of pair) {
      await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 30000 });
      await expect(page.locator(".table-reveal, .table-opening")).toHaveCount(0, { timeout: 30000 });
    }
    for (const [i, cell] of [4, 0, 3, 1, 5].entries()) {
      await tap(pair[i % 2], cell);
      await agree(pair, i + 1);
    }
    await expect(host.locator("#finale-change")).toBeVisible({ timeout: 15000 });
    await expect(guest.locator("#finale-other")).toBeVisible({ timeout: 15000 });
    await expect(guest.locator("#finale-again, #finale-change")).toHaveCount(0);
  };
  try {
    await hostRoom(host, "틱택토");
    const pin = await roomPin(host);
    await host.evaluate(() => {
      Object.defineProperty(navigator, "share", {
        value: async (data: ShareData) => { document.body.dataset.shared = JSON.stringify(data); },
      });
    });
    await host.locator("#net-share").click();
    await expect(host.locator("body")).toHaveAttribute("data-shared", JSON.stringify({ text: `World Table Games 초대 코드 ${pin}` }));
    await joinWindow(guest, "민수");
    await joinWithPin(host, guest);
    const sockets = (await server.status(guest)).sockets;
    await host.locator(".net-chat").click();
    await host.locator('[data-reaction="4"]').click();
    await expect(guest.locator(".net-bubble")).toContainText("안녕하세요!");
    await start();
    await guest.locator(".net-chat").click();
    await guest.locator('[data-reaction="1"]').click();
    await expect(host.locator(".net-bubble")).toContainText("👍");
    await capture("chat");
    await win();
    await capture("result");
    await host.locator("#finale-again").click();
    for (const page of pair) await expect(page.locator(".board-finale")).toHaveCount(0);
    await win();
    await host.locator("#finale-change").click();
    const picker = host.locator(".room-picker[open]");
    await expect(picker).toBeVisible();
    await expect(picker.locator('[data-next="tic-tac-toe"], [data-next="2048"]')).toHaveCount(0);
    // Scrollable rows must keep both the picture and its label inside every tile.
    await picker.locator("img").evaluateAll(imgs => Promise.all(imgs.map(img => (img as HTMLImageElement).decode())));
    expect(await picker.locator("[data-next]").evaluateAll(buttons => buttons.filter(button => {
      const box = button.getBoundingClientRect();
      const label = button.querySelector("span")!.getBoundingClientRect();
      return label.bottom > box.bottom + 1 || label.right > box.right + 1;
    }).map(b => b.textContent))).toEqual([]);
    await capture("pick");
    await picker.locator(".room-picker-close").click();
    await host.locator("#finale-change").click();
    await picker.locator('[data-next="gomoku"]').click();
    for (const page of pair) {
      await expect(page.locator("dialog.net-lobby h2")).toHaveText("오목", { timeout: 15000 });
      await expect(page.locator(".net-chat")).toHaveCount(1);
      await expect(page.locator(".board-finale, dialog.entry, .net-join")).toHaveCount(0);
    }
    expect(await roomPin(host)).toBe(pin);
    await expect(guest.locator("#net-ready")).toHaveAttribute("aria-pressed", "false");
    await expect(guest.locator(".net-seat").nth(1)).toContainText("나");
    expect((await server.status(guest)).sockets).toBe(sockets);
    await capture("same-room");
    await start();
    await keyed(host, ["Enter"], 1);
    await agree(pair, 1);
    await keyed(guest, ["ArrowRight", "Enter"], 2);
    await agree(pair, 2);
    // Drop during the host's turn, so no AI can take the guest's next input.
    await server.drop(guest);
    await expect.poll(async () => {
      const now = await server.status(guest);
      return now.sockets > sockets && now.channels === 1;
    }, { timeout: 30000 }).toBe(true);
    await expect(guest.locator(".net-signal")).toHaveAttribute("data-state", "online");
    await agree(pair, 2);
    await keyed(host, ["ArrowDown", "Enter"], 3);
    await agree(pair, 3);
    await keyed(guest, ["ArrowLeft", "ArrowLeft", "Enter"], 4);
    await agree(pair, 4);
    expect(a.errors).toEqual([]);
    expect(b.errors).toEqual([]);
  } finally {
    await guest.context().close();
    await host.context().close();
  }
});
