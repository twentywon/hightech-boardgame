import { chooseStone } from "./table-start";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { server } from "./online-directory";
import { commitSetup, chooseSetup, leaveSetup, openOptions, selectGame } from "./library";

test.setTimeout(150000);
const capture = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
const mode = (page: Page, value: string) => page.locator(`dialog.entry .mode-select input[value="${value}"]`);
const start = (page: Page) => page.getByRole("button", { name: "시작", exact: true });
const ready = async (page: Page) => {
  await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 40000 });
  await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0, { timeout: 20000 });
  await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 20000 });
};
async function entry(page: Page, name: string) {
  const sheet = await chooseSetup(page, name);
  await expect(start(page)).toBeInViewport({ ratio: .98 });
  if (await mode(page, "ai").count()) await expect(mode(page, "ai")).toBeChecked();
  if (await sheet.evaluate(el => el.hasAttribute("data-details"))) await openOptions(page);
}
async function hud(page: Page) {
  const scores = page.locator(".hud .game-sidebar");
  await expect(scores).toBeInViewport({ ratio: .97 });
  const bounds = await scores.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(17);
  expect(await scores.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  expect((await page.locator("#pg-pause").boundingBox())!.height).toBeGreaterThanOrEqual(48);
  for (const button of await page.locator(".board-controls button:visible:not(.sr-only)").all()) {
    const box = await button.boundingBox();
    if (!box || box.width < 4) continue;
    expect(box.height).toBeGreaterThanOrEqual(40);
    await expect(button).toBeInViewport({ ratio: .98 });
    expect(box.x >= bounds!.x + bounds!.width || box.y + box.height <= bounds!.y || box.y >= bounds!.y + bounds!.height).toBeTruthy();
  }
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", e => { throw e; });
  await page.goto("/");
});

test("world marble separates AI and local seats, caps four and keeps room settings separate", async ({ page }, info) => {
  await server.attach(page);
  expect(await selectGame(page, "세계마블", "net")).toBe(false);
  await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
  await page.locator("#net-cancel").click();
  await entry(page, "세계마블");
  const people = page.locator("#tour-humans"), ai = page.locator("#tour-opponents");
  await expect(page.locator("#tour-human-field")).toBeHidden();
  await expect(ai.locator("option")).toHaveText(["1명", "2명", "3명"]);
  await page.locator('#tour-opponents + .choice-group button[data-value="3"]').click();
  await ready(page);
  await expect(page.locator("#tour-players li")).toHaveCount(4);
  await capture(page, info, "marble-ai");
  await selectGame(page, "세계마블", "local");
  await expect(people).toHaveValue("2");
  await expect(page.locator("#tour-difficulty-field")).toBeHidden();
  const humans = page.locator('.step-picker[data-step="tour-humans"] .choice');
  const bots = page.locator('.step-picker[data-step="tour-opponents"] .choice');
  await expect(humans).toHaveText(["2명", "3명", "4명"]);
  await humans.first().click();
  await expect(bots).toHaveText(["0명", "1명", "2명"]);
  await page.locator("#setup-back").click();
  // Four players fill the table, so there is no AI count left to choose.
  await humans.last().click();
  await ready(page);
  await expect(page.locator("#tour-players li")).toHaveCount(4);
  await expect(page.locator("#tour-players")).not.toContainText("컴퓨터");
  await selectGame(page, "세계마블", "local");
  await humans.nth(1).click();
  await expect(bots).toHaveText(["0명", "1명"]);
  await expect(people).toHaveValue("3");
  await expect(start(page)).toHaveCount(0);
  await capture(page, info, "marble-local");
  await bots.last().click();
  await ready(page);
  await expect(page.locator("#tour-players li")).toHaveCount(4);
  await expect(page.locator("#tour-players")).toContainText("플레이어 3");
  await expect(page.locator("#tour-players")).toContainText("컴퓨터 1");
  await capture(page, info, "marble-play");
  await hud(page);
  await entry(page, "세계마블");
  await commitSetup(page);
  await ready(page);
  await expect(page.locator("#tour-players li")).toHaveCount(2);
  await expect(page.locator("#tour-players")).toContainText("컴퓨터 1");
});

test("battleship hides both boards for each handoff, keeps hits and changes sides on misses", async ({ page }, info) => {
  await entry(page, "배틀십");
  expect(await selectGame(page, "배틀십", "local")).toBe(false);
  const canvas = page.locator("#board canvas").first(), cover = page.locator(".turn-cover");
  const shown = (counts: string) => expect(canvas).toHaveAttribute("data-shown", counts, { timeout: 20000 });
  async function hit(...keys: string[]) {
    await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 20000 });
    await page.waitForTimeout(260);
    await canvas.focus();
    for (const key of [...keys, "Enter"]) await page.keyboard.press(key);
  }
  async function pass(player: number) {
    await expect(cover).toBeVisible({ timeout: 20000 });
    await expect(cover).toContainText(`플레이어 ${player}`);
    await expect(canvas).toBeHidden();
    await shown("0,0");
    await page.keyboard.press("Escape");
    await expect(cover).toBeVisible();
    await cover.getByRole("button", { name: "내 해도 보기" }).click();
    await expect(canvas).toBeVisible();
    await expect(page.locator("#pg-undo")).toBeDisabled();
  }
  await ready(page);
  await capture(page, info, "sea-first");
  await hud(page);
  for (const side of [0, 1]) {
    for (let i=0;i<5;i++) {
      await hit(i ? "ArrowDown" : "ArrowRight");
      if (i < 4) await shown(side ? `0,${i+1}` : `${i+1},0`);
      if (i === 2) await capture(page, info, side ? "sea-red" : "sea-blue");
    }
    if (side === 0) await capture(page, info, "sea-cover");
    await pass(side ? 1 : 2);
  }
  await shown("5,0");
  await capture(page, info, "sea-battle");
  await hit("ArrowRight");
  await ready(page);
  await expect(page.locator("#turn")).toContainText("명중");
  await expect(cover).toHaveCount(0);
  await shown("5,0");
  await hit("ArrowUp");
  await pass(2);
  await shown("0,5");
  await capture(page, info, "sea-second");
  await hit("ArrowLeft");
  await ready(page);
  await expect(page.locator("#turn")).toContainText("명중");
  await shown("0,5");
});

test("twist previews both players' marbles before turning", async ({ page }, info) => {
  await entry(page, "돌림 오목");
  expect(await selectGame(page, "돌림 오목", "local")).toBe(false);
  await ready(page);
  await page.locator("#board canvas").first().focus();
  for (const key of ["ArrowRight", "Enter"]) await page.keyboard.press(key);
  await expect(page.locator("#turn")).toContainText("돌릴 판");
  await capture(page, info, "twist-black");
  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "Enter"]) await page.keyboard.press(key);
  await expect(page.locator("#move-count")).toHaveText("1수", { timeout: 30000 });
  await ready(page);
  for (const key of ["ArrowLeft", "ArrowLeft", "Enter"]) await page.keyboard.press(key);
  await expect(page.locator("#turn")).toContainText("돌릴 판");
  await capture(page, info, "twist-white");
});

test("first settings use AI and one start label, including stage pickers", async ({ page }, info) => {
  for (const name of ["오목", "체스", "장기", "리버시", "주사위 대륙 쟁탈전", "요트 다이스", "물 나누기", "두더지 잡기", "평면축구"]) {
    const dialog = await chooseSetup(page, name);
    if (await mode(page, "ai").count()) await expect(mode(page, "ai")).toBeChecked();
    await expect(start(page)).toBeInViewport({ ratio: .98 });
    await expect(dialog.locator(".stage-card:visible, .pg-number:visible, .so-camps:visible")).toHaveCount(0);
    await openOptions(page);
    if (["장기", "주사위 대륙 쟁탈전", "평면축구"].includes(name)) {
      await expect(dialog.locator(".step-picker .choice").first()).toBeInViewport({ ratio: .98 });
      await expect(dialog.getByRole("button", { name: /^(시작|다음)$/ })).toHaveCount(0);
    } else if (await dialog.evaluate(el => el.classList.contains("table-options"))) {
      await expect(dialog.locator(".choice:visible, .stage-card:visible").first()).toBeInViewport({ ratio:.98 });
      await expect(start(page)).toHaveCount(0);
    } else await expect(start(page)).toBeInViewport({ ratio: .98 });
    await expect(dialog).not.toContainText(/선택한 설정은|상차림은|꺼면 열린|끄면 열린|전적 ·|혼자 하기/);
    if (name === "요트 다이스") await expect(dialog.locator(".mode-select label")).toHaveText(["AI 대전", "로컬 멀티", "온라인 방 만들기"]);
    if (["장기","오목","요트 다이스","주사위 대륙 쟁탈전"].includes(name)) await capture(page, info, name);
    if (name === "오목") {
      await selectGame(page, "오목", "local");
      await leaveSetup(page);
      await entry(page, name);
    }
    await leaveSetup(page);
  }
});
test("scores, enlarged play controls and pause are usable on the board", async ({ page }, info) => {
  for (const [name, id] of [["오목", "gomoku"], ["리버시", "reversi"], ["돌림 오목", "twist"], ["요트 다이스", "yacht"]]) {
    await entry(page, name);
    await commitSetup(page);
    await expect(page.locator("#board canvas").first()).toBeVisible({ timeout: 30000 });
    if (id === "gomoku") await chooseStone(page);
    await page.waitForTimeout(1200);
    await capture(page, info, id + "-hud");
    if (id === "gomoku" || id === "reversi") await hud(page);
    await page.locator("#pg-pause").click();
    await expect(page.locator("#resume")).toBeVisible();
    await page.locator("#resume").click();
  }
});
