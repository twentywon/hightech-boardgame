import { test, expect, type Page } from "@playwright/test";
import { tableAction, chooseSetup, openOptions, fastClock, selectGame, leaveTable, finishSteps } from "./library";

const canvas = (page: Page) => page.locator("#board canvas");
const dialog = (page: Page) => page.locator("dialog[open]");
const choose = (page: Page, select: string, value: string) => dialog(page).locator(`#${select} + .choice-group .choice[data-value="${value}"]`).click();
const step = (page: Page, id: string) => dialog(page).locator(`.step-picker[data-step="${id}"] .choice`);
/** Each player's place on the pitch (x, y), as the canvas tells it. */
async function men(page: Page) {
  return ((await canvas(page).getAttribute("data-men")) ?? "").split(";").map((p) => p.split(",").map(Number));
}
async function enter(page: Page, play: "ai" | "local" = "ai", title="평면축구", level: "normal" | "hard" = "normal") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const first = await chooseSetup(page, title, play);
  await expect(first.locator(".so-room")).toBeHidden();
  await expect(first.locator("#so-goals + .choice-group")).toBeHidden();
  if (play === "ai") {
    await expect(first.locator("#so-level-field .choice:last-child")).toBeInViewport({ ratio: .98 });
    await choose(page, "so-difficulty", level);
  }
  await openOptions(page);
  await expect(page.locator("dialog.table-options[open]")).toBeVisible();
  if (play === "ai") {
    await expect(dialog(page).locator("#so-difficulty")).toHaveValue(level);
    await expect(dialog(page).locator("#so-level-field")).toBeHidden();
  }
  return errors;
}

for (const [title, mode, cap] of [["평면축구", "flat", 3], ["중력축구", "gravity", 2]] as const) {
  test(`soccer split: ${mode} has its own teams, goals and controls`, async ({ page, isMobile }, info) => {
    test.setTimeout(90000);
    const errors = await enter(page,"ai",title);
    await expect(step(page, "so-team")).toHaveText(["레드", "블루"]);
    await expect(dialog(page).locator("#so-start, .so-room").filter({visible: true})).toHaveCount(0);
    await expect(dialog(page)).not.toContainText(/관전|시간 제한|무제한/);
    await expect(dialog(page).locator("#so-mode,#so-minutes,.so-camp.wait")).toHaveCount(0);
    await step(page, "so-team").first().click();
    await expect(step(page, "so-red")).toHaveCount(cap);
    await step(page, "so-red").first().click();
    await expect(step(page, "so-blue")).toHaveCount(cap);
    await step(page, "so-blue").last().click();
    await expect(step(page, "so-goals")).toHaveText(["3골","5골","7골"]);
    const normal = page.viewportSize()!;
    const compact = isMobile ? {width:640,height:320} : {width:1280,height:720};
    for (const [size, suffix] of [[compact,"-compact"],[normal,"-setup"]] as const) {
      await page.setViewportSize(size);
      await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity));
      await page.screenshot({path:info.outputPath(mode+suffix+".png"),animations:"disabled"});
      if (size.height >= 900) {
        const bounds = (await dialog(page).boundingBox())!;
        expect.soft(bounds.height).toBeLessThan(size.height - 40);
      }
      const overflow = await dialog(page).evaluate(d =>
        [d, ...d.querySelectorAll(".step-picker")].map(e =>
          [e.className, e.scrollHeight-e.clientHeight, e.scrollWidth-e.clientWidth]).filter(([, y, x]) => +y>1 || +x>1)
      );
      expect.soft(overflow, `${title} ${size.width}×${size.height}`).toEqual([]);
      for (const selector of ["#setup-back",".step-picker .choice:last-child"])
        await expect.soft(dialog(page).locator(selector).last()).toBeInViewport({ratio:.98});
    }
    await step(page, "so-goals").nth(1).click();
    await expect(canvas(page)).toHaveAttribute("data-ready","true",{timeout:45000});
    await expect(page.locator(".table-reveal")).toHaveCount(0);
    await expect(canvas(page)).toHaveAttribute("data-mode",mode);
    await expect(canvas(page)).toHaveAttribute("data-mine","0");
    expect(await men(page)).toHaveLength(1 + cap);
    await expect(page.locator(".so-board")).toContainText("레드");
    await page.screenshot({path:info.outputPath(mode+"-game.png"),animations:"disabled"});
    if (isMobile) {
      await expect(page.locator(".so-stick")).toBeVisible();
      await page.getByRole("button",{name:"차기"}).tap();
    }
    const before = await men(page);
    await page.keyboard.down("KeyD");
    await expect.poll(async () => (await men(page))[0][0], {timeout:15000}).toBeGreaterThan(before[0][0]+.2);
    await page.keyboard.up("KeyD");
    await leaveTable(page);
    expect(errors).toEqual([]);
  });
}

test("soccer: against the computer, a match to three goals ends with the result", async ({ page }) => {
  test.setTimeout(240000);
  await fastClock(page);
  const errors = await enter(page, "ai", "평면축구", "hard");
  await finishSteps(page, { "so-goals": "3" });
  await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 60000 });
  await expect(canvas(page)).toHaveAttribute("data-mode", "flat");
  await expect(page.locator(".so-note")).toContainText("킥오프");
  // I stand still: the kickoff opens after its wait and the computer scores.
  await expect(page.locator(".board-finale")).toBeVisible({ timeout: 200000 });
  await expect(page.locator(".board-finale")).toContainText("패배");
  await expect(page.locator("#pg-final")).toContainText("컴퓨터가 이겼습니다. 블루 팀이 3 대 0으로 이겼습니다.");
  await expect(page.locator(".so-score")).toContainText("0:3");
  expect(errors).toEqual([]);
});

test("soccer: two people at one keyboard, W A S D for me and the arrows for 2P, on both pitches", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "A phone has one person a device.");
  test.setTimeout(180000);
  const errors = await enter(page, "local");
  await finishSteps(page);
  await expect(canvas(page)).toHaveAttribute("data-ready", "true", { timeout: 60000 });
  await expect(canvas(page)).toHaveAttribute("data-mine", "0");
  await expect(canvas(page)).toHaveAttribute("data-second", "1");
  const before = await men(page);
  await page.keyboard.down("KeyW");
  await page.keyboard.down("ArrowDown");
  await expect.poll(async () => (await men(page))[0][1], { timeout: 20000 }).toBeGreaterThan(before[0][1] + 0.5);
  await expect.poll(async () => (await men(page))[1][1], { timeout: 20000 }).toBeLessThan(before[1][1] - 0.5);
  await page.keyboard.up("KeyW");
  await page.keyboard.up("ArrowDown");
  // Paused, nothing moves.
  await page.locator("#pg-pause").click();
  await expect(page.locator("#board")).toHaveAttribute("data-paused", "true");
  const held = await canvas(page).getAttribute("data-men");
  await page.waitForTimeout(600);
  expect(await canvas(page).getAttribute("data-men")).toBe(held);
  await page.locator("#resume").click();
  await tableAction(page, "back");
  await selectGame(page, "중력축구", "local");
  await finishSteps(page);
  await expect(canvas(page)).toHaveAttribute("data-mode", "gravity", { timeout: 60000 });
  await expect(canvas(page)).toHaveAttribute("data-second", "1");
  const ground = await men(page);
  await page.keyboard.down("ArrowUp");
  await expect.poll(async () => (await men(page))[1][1], { timeout: 20000 }).toBeGreaterThan(ground[1][1] + 0.4);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.down("KeyD");
  await expect.poll(async () => (await men(page))[0][0], { timeout: 20000 }).toBeGreaterThan(ground[0][0] + 0.5);
  await page.keyboard.up("KeyD");
  expect(errors).toEqual([]);
});

test("soccer: two local players can join blue together without an extra team size question", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "A phone has one person a device.");
  test.setTimeout(90000);
  const errors = await enter(page, "local", "중력축구");
  await step(page, "so-team").last().click();
  await step(page, "so-team-2").last().click();
  await step(page, "so-red").first().click();
  // Both blue slots are occupied. The goal limit is the last choice.
  await step(page, "so-goals").last().click();
  await expect(canvas(page)).toHaveAttribute("data-names", "컴퓨터,나,2P", {timeout: 60000});
  await expect(canvas(page)).toHaveAttribute("data-mine", "1");
  await expect(canvas(page)).toHaveAttribute("data-second", "2");
  expect(errors).toEqual([]);
});
