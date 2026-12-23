import { expect, test } from "@playwright/test";
import { leaveTable, selectGame } from "./library";

test("only a dedicated intro uses the first-frame cover, unless motion is reduced", async ({ page, isMobile }, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    const fades: string[] = [];
    Object.assign(window, { fades });
    document.addEventListener("animationstart", event => {
      if (event.target instanceof Element && event.target.matches(".table-reveal")) fades.push(event.animationName);
    });
  });
  await page.goto("/");
  const fades = () => page.evaluate(() => (window as Window & { fades?: string[] }).fades);
  for (const [game, motion] of [["오목", true], ["2048", true], ["두더지 잡기", false]] as const) {
    await page.emulateMedia({reducedMotion: motion ? "no-preference" : "reduce"});
    const count = (await fades())!.length;
    const settings = await selectGame(page, game);
    expect(settings).toBe(game !== "2048");
    if (settings) {
      const start = game === "두더지 잡기"
        ? page.locator("dialog.table-options .stage-card.current")
        : page.getByRole("button", {name:"시작",exact:true});
      if (isMobile) await start.tap();
      else await start.click();
    }
    await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready","true",{timeout:50000});
    await expect(page.locator(".table-reveal, dialog.entry[open]")).toHaveCount(0);
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion);
    if (motion && game === "오목") {
      const seen = (await fades())!.slice(count);
      // The fallback also fades if a slow software GPU misses its first-frame deadline.
      expect(seen).toHaveLength(1);
      expect(seen[0]).toMatch(/^(ready|reveal)-board$/);
      info.annotations.push({ type: game, description: seen[0] });
    } else {
      expect((await fades())!.length).toBe(count);
    }
    await expect(page.locator("main.game-layout")).toHaveCount(1);
    if (game === "오목") {
      await page.locator("[data-stone=black]").click({timeout:30000});
      await page.screenshot({path:info.outputPath("gomoku-table.png")});
    } else await expect(page.locator(".table-opening")).toHaveCount(0);
    await leaveTable(page);
  }
  expect(errors).toEqual([]);
});
