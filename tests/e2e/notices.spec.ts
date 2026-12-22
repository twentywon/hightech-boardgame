import { chooseStone } from "./table-start";
import { test, expect, type Locator } from "@playwright/test";
import { selectGame } from "./library";

for (const game of ["배드민턴", "윷놀이", "요트 다이스", "인디언 포커", "오목"]) {
  test(`${game} table notices`, async ({page}, info) => {
    test.setTimeout(150000);
    const wait = { timeout: 60000 };
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    const press = (b: Locator) => info.project.name === "mobile" ? b.tap(wait) : b.click(wait);
    const photo = (name: string) => page.screenshot({path: info.outputPath(name + ".png"), ...wait});
    await page.goto("/",wait);
    await selectGame(page,game);
    await press(page.locator(".game-stage button.primary").first());
    if (game === "오목") await chooseStone(page);
    const board = page.locator("#board");
    const canvas = board.locator("canvas");
    const hint = page.locator(".board-area > .board-hint");
    await expect(canvas).toBeVisible(wait);
    if (game === "배드민턴") {
      await expect(canvas).toHaveAttribute("data-ready","true",wait);
      const tip = page.locator(".bd-tip");
      await expect(tip).toBeVisible(wait);
      await expect(hint).toBeHidden();
      await photo("serve");
      await canvas.press("ArrowUp");
      await expect(canvas).toHaveAttribute("data-swung","1",wait);
      await expect(tip).toBeHidden(wait);
      await expect(canvas).toHaveAttribute("data-hitter","1",wait);
      await photo("return");
    } else {
      await expect(hint).toBeVisible(wait);
      await expect(hint).toHaveAttribute("aria-hidden","true");
      const geometry = await hint.evaluate(el => {
        const area = el.closest(".board-area")!.getBoundingClientRect();
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return {
          offset:Math.abs((rect.left+rect.right-area.left-area.right)/2),
          fits:el.scrollWidth<=el.clientWidth+1 && rect.right<=area.right && rect.left>=area.left,
          font:parseFloat(style.fontSize), events:style.pointerEvents,
        };
      });
      expect(geometry.offset).toBeLessThan(2);
      expect(geometry.fits).toBe(true);
      expect(geometry.font).toBeGreaterThanOrEqual(13);
      expect(geometry.events).toBe("none");
      await page.waitForTimeout(220);
      await photo("cue");
      if (game === "오목") {
        const initial = await page.locator("#turn").textContent();
        await expect(hint).toBeHidden({timeout:11000});
        expect(await page.locator("#turn").textContent()).toBe(initial);
        await photo("quiet");
      }
      if (game === "윷놀이") {
        await expect(hint.locator("strong")).toContainText("차례");
        await expect(canvas).toHaveAttribute("data-ready","true",wait);
        // Keyboard equivalent of tapping the sticks in the yard.
        await page.locator("#yut-throw").press("Enter");
        await expect(board).toHaveAttribute("data-animating","false",wait);
      }
      if (game === "요트 다이스" || game === "인디언 포커") {
        const action = game === "요트 다이스" ? page.locator("#yd-roll")
          : page.locator(".board-area .pg-tools").getByRole("button",{name:"이마에 얹기"});
        await press(action);
        await expect(hint).toContainText(game === "요트 다이스" ? "남길 주사위" : "상대 카드",wait);
        await expect(hint).toBeVisible(wait);
        await page.waitForTimeout(220);
        await photo("next");
      }
    }
    expect(errors).toEqual([]);
  });
}
