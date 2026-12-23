import { chooseStone } from "./table-start";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { finishSteps, expectAssists, selectGame, tableAction } from "./library";

const wait = { timeout: 40000 };
const settled = (page: Page) => expect(page.locator("#board")).toHaveAttribute("data-animating", "false", wait);
const photo = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });

async function enter(page: Page, game: string, local = false) {
  const hasSetup = await selectGame(page, game, local ? "local" : "ai");
  if (game === "물 나누기" || game === "슬라이딩 퍼즐") await page.locator("dialog.entry .stage-card").first().click();
  if (game === "장기") await finishSteps(page);
  else if (hasSetup) await page.getByRole("button", { name: "시작", exact: true }).click();
  const canvas = page.locator("#board canvas").first();
  await expect(canvas).toBeVisible(wait);
  if (game !== "리버시" && game !== "요트 다이스") await expect(canvas).toHaveAttribute("data-ready", "true", wait);
  await expect(page.locator(".table-opening, .table-reveal")).toHaveCount(0, wait);
  if (game !== "리버시") await settled(page);
  await page.waitForTimeout(550);
  return canvas;
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", error => { throw error; });
  await page.goto("/");
});

for (const game of ["오목", "장기"]) {
  test("touch cards: " + game + " 보조 버튼과 무르기", async ({ page }, info) => {
    const touch = info.project.name === "mobile";
    if (game === "오목") {
      await selectGame(page, game, "local");
      await page.getByRole("button", { name: "시작", exact: true }).click();
      await chooseStone(page);
      const canvas = page.locator("#board canvas").first();
      await expect(canvas).toBeVisible(wait);
      await page.waitForTimeout(550);
      if (touch) await canvas.tap();
      else await canvas.click();
    } else {
      await enter(page, game, true);
      await expectAssists(page, ["undo", "hint", "jg-pass", "jg-clear"]);
      await page.locator("#jg-pass").click();
      await settled(page);
    }
    await expect(page.locator("#move-count")).toHaveText("1수", wait);
    await expectAssists(page, ["undo"]);
    await expect(page.locator("#undo")).toBeEnabled(wait);
    await photo(page, info, game === "오목" ? "gomoku" : "janggi");
    if (touch) await page.locator("#undo").tap();
    else await page.locator("#undo").click();
    await expect(page.locator("#move-count")).toHaveText("0수", wait);
  });
}

test("touch cards: 스파이더 카드 더미와 힌트", async ({ page }, info) => {
  const canvas = await enter(page, "스파이더");
  await expectAssists(page, ["sp-undo", "sp-hint"]);
  const table = (await canvas.boundingBox())!, row = (await page.locator(".board-assists").boundingBox())!;
  expect(table.y + table.height).toBeLessThanOrEqual(row.y);
  await page.locator("#sp-hint").click();
  await expect(page.locator("#turn")).not.toHaveText("");
  await photo(page, info, "spider");
});

test("touch cards: precise ship placement, rotation, overlap, undo and handoff", async ({ page }, info) => {
  test.setTimeout(120000);
  const canvas = await enter(page, "배틀십", true);
  const screen = (counts: string) => expect(canvas).toHaveAttribute("data-shown", counts, wait);
  const confirm = page.locator("#sea-confirm");
  const box = (await canvas.boundingBox())!;
  const touch = info.project.name === "mobile";
  const tap = (x: number, y: number) => page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y);
  await screen("0,0");
  await expectAssists(page, ["pg-undo"]);
  if (touch) {
    await expect(confirm).toBeDisabled();
    await tap(.44, .32);
    await expect(confirm).toBeEnabled();
    // A drag replaces the previous preview. Releasing it still must not place anything.
    const session = await page.context().newCDPSession(page);
    for (const type of ["touchStart", "touchMove", "touchEnd"] as const) {
      const x = type === "touchStart" ? .44 : .51;
      await session.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] :
        [{ x: box.x + box.width * x, y: box.y + box.height * .43 }] });
    }
    await session.detach();
    await page.locator("#pg-tool-0").tap();
    await expect(page.locator("#turn")).toContainText("세로");
    await expect(confirm).toBeEnabled();
    await screen("0,0");
    await photo(page, info, "sea");
    await confirm.tap();
    await screen("1,0");
    await page.waitForTimeout(300);
    await tap(.51, .43);
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveText("위치 겹침");
    await photo(page, info, "overlap");
    await tap(.46, .36);
    await expect(confirm).toBeEnabled();
    await confirm.tap();
    await screen("2,0");
  } else {
    await expect(confirm).toBeHidden();
    await page.mouse.click(box.x + box.width * .22, box.y + box.height * .36);
    await screen("1,0");
    await photo(page, info, "sea");
  }
  await page.waitForTimeout(320);
  await page.locator("#pg-undo").click();
  await screen(touch ? "1,0" : "0,0");
  const auto = page.locator("#pg-tool-1");
  for (const player of [2, 1]) {
    await page.waitForTimeout(300);
    await auto.click();
    const curtain = page.locator(".turn-cover");
    await expect(curtain).toContainText("플레이어 " + player, wait);
    await screen("0,0");
    await expect(canvas).toBeHidden();
    await curtain.getByRole("button").click();
    if (player === 2 && touch) {
      await tap(.5, .35);
      await expect(confirm).toBeEnabled();
      await screen("0,0");
      await confirm.tap();
      await screen("0,1");
    }
  }
  await screen("5,0");
  await expect(confirm).toBeHidden();
  await photo(page, info, "battle");
  await expectAssists(page, ["pg-undo"]);
});

for (const [game, id] of [["프리셀", "freecell"], ["원카드", "onecard"], ["인디언 포커", "indian"], ["물 나누기", "puzzle"], ["슬라이딩 퍼즐", "slide"]]) {
  test("touch cards: " + game, async ({ page }, info) => {
    test.setTimeout(90000);
    const canvas = await enter(page, game);
    if (game === "인디언 포커") {
      await page.getByRole("button", { name: "이마에 얹기" }).click();
      await expect(page.locator("#turn")).toContainText("상대 카드는", wait);
      await settled(page);
    }
    await photo(page, info, id);
    if (game === "프리셀") {
      await expect(page.locator(".game-sidebar")).not.toContainText("딜");
      await expectAssists(page, ["pc-hint", "pc-undo"]);
      await page.locator("#pc-hint").click();
      await expect(page.locator("#turn")).not.toHaveText("", wait);
    }
    if (game === "물 나누기" || game === "슬라이딩 퍼즐") {
      const table = (await canvas.boundingBox())!, buttons = (await page.locator(".board-assists").boundingBox())!;
      expect(table.y + table.height).toBeLessThanOrEqual(buttons.y);
      await expectAssists(page, ["pg-undo", "pz-hint", "pz-restart", "pz-new"]);
      await page.locator("#pz-hint").click();
      await expect(page.locator("#turn")).toContainText("힌트");
    }
  });
}

test("touch cards: Reversi and the four pause actions", async ({ page }, info) => {
  const canvas = await enter(page, "리버시", true);
  await expect(page.locator("#hints,.hint-toggle")).toHaveCount(0);
  await photo(page, info, "reversi");
  await expectAssists(page, ["undo"]);
  await canvas.press("Enter");
  await expect(page.locator("#move-count")).toHaveText("1수", wait);
  await page.locator("#undo").click();
  await expect(page.locator("#move-count")).toHaveText("0수");
  await page.locator("#pg-pause").click();
  const dialog = page.locator(".pause-menu");
  await expect(dialog).toBeVisible();
  await photo(page, info, "pause");
  const positions = await dialog.locator("button").evaluateAll(buttons => buttons.map(b => {
    const r = b.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y)];
  }));
  expect(new Set(positions.map(p => p[0])).size).toBe(2);
  expect(new Set(positions.map(p => p[1])).size).toBe(2);
  await expect(dialog.locator("button svg")).toHaveCount(4);
  await dialog.locator("#resume").click();
  await expect(dialog).toHaveCount(0);
  await tableAction(page, "rules");
  await expect(page.locator("dialog.game-guide")).not.toContainText("합법 수 안내");
  await page.getByRole("button", { name: "확인", exact: true }).click();
  await tableAction(page, "restart");
  await page.locator("#setup-cancel").click();
  await tableAction(page, "back");
  await expect(page.locator("main.game-layout")).toHaveCount(0);
});

test("touch cards: Yacht roll count stays on one line", async ({ page }, info) => {
  test.setTimeout(90000);
  await enter(page, "요트 다이스", true);
  const roll = page.locator("#yd-roll");
  for (const count of [3, 2, 1, 0]) {
    await expect(roll).toHaveText("굴리기×" + count, wait);
    expect(await roll.evaluate(b => getComputedStyle(b).whiteSpace === "nowrap" && b.scrollWidth <= b.clientWidth)).toBe(true);
    if (count === 2) await photo(page, info, "yacht");
    if (count) {
      await roll.click();
      await settled(page);
    }
  }
  await expect(roll).toBeDisabled();
});
