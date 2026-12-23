import { expect, test, type Locator } from "@playwright/test";
import { worldMap } from "../../src/games/conquest/world";
import { finishSteps, chooseSetup, openOptions } from "./library";

const wait = { timeout: 90000 };
for (const game of ["두더지 잡기", "인형뽑기", "요트 다이스", "주사위 대륙 쟁탈전"]) {
  test(game, async ({ page }, info) => {
    test.setTimeout(240000);
    const mobile = info.project.name === "mobile";
    const press = (element: Locator) => mobile ? element.tap(wait) : element.click(wait);
    const photo = (file: string) => page.screenshot({ path: info.outputPath(file + ".png"), ...wait });
    const errors: string[] = [], downloads: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/", wait);
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && (r.resourceType() === "image" || /\/assets\/models\/|\.(?:glb|webp|png|jpe?g)(?:\?|$)/i.test(r.url()))) downloads.push(r.url());
    });
    await chooseSetup(page, game);
    await openOptions(page);
    const dialog = page.locator("dialog.entry");
    const board = page.locator("#board"), canvas = board.locator("canvas");
    const rest = () => expect(board).toHaveAttribute("data-animating", "false", wait);
    if (game === "주사위 대륙 쟁탈전") {
      await expect(dialog.locator("#cq-map, #cq-size, #cq-setup")).toHaveCount(0);
      await expect(dialog).not.toContainText(/무작위 지도|무작위 배치|영토 고르기/);
    }
    await photo("setup");
    if (game !== "주사위 대륙 쟁탈전") {
      const modes = game === "요트 다이스";
      const cards = dialog.locator(modes ? "#yd-ai .choice" : ".stage-grid .stage-card");
      await expect(cards).toHaveCount(3);
      const geometry = await cards.evaluateAll((nodes) => {
        const row = nodes.map(n => n.getBoundingClientRect());
        const first = row[0], last = row[row.length - 1];
        const dialog = nodes[0].closest("dialog")!;
        const panel = dialog.querySelector(".entry-panel")!.getBoundingClientRect();
        const footer = dialog.querySelector(".entry-actions")!.getBoundingClientRect();
        const gap = row[1].left - first.right;
        return [first.left - panel.left - (panel.right - last.right), ...row.flatMap((card, i) => [
          card.width - first.width, card.top - first.top, Math.max(0, card.bottom - (footer.height ? footer.top : panel.bottom)),
          i ? card.left - row[i - 1].right - gap : 0,
        ])];
      });
      for (const delta of geometry) expect(Math.abs(delta)).toBeLessThanOrEqual(1);
    }
    if (game === "두더지 잡기") await press(dialog.locator(".stage-card").nth(1));
    else if (game === "인형뽑기") await press(dialog.locator('.stage-card[aria-pressed="true"]'));
    else if (game === "주사위 대륙 쟁탈전") await finishSteps(page);
    else await press(page.locator("dialog.entry[open] button.primary"));

    await expect(canvas).toHaveAttribute("data-ready", "true", wait);
    await rest();
    const box = (await canvas.boundingBox())!;
    const tap = (x: number, y: number) => mobile ? page.touchscreen.tap(box.x + x, box.y + y) : page.mouse.click(box.x + x, box.y + y);
    switch (game) {
      case "두더지 잡기": {
        const moves = async () => Number((await page.locator("#move-count").textContent())?.match(/\d+/)?.[0]);
        const start = await moves();
        await tap(box.width / 2, box.height / 2);
        await expect.poll(moves, wait).toBeGreaterThan(start);
        break;
      }
      case "인형뽑기": {
        const tries = async () => Number(/남은 횟수 (\d+)/.exec(await page.locator("#turn").innerText())?.[1]);
        const start = await tries();
        expect(start).toBeGreaterThan(0);
        await tap(box.width * 0.56, box.height * 0.45);
        await page.waitForTimeout(800);
        await press(page.getByRole("button", { name: "집게 내리기" }));
        await page.waitForTimeout(1400);
        await photo("drop");
        await expect.poll(tries, wait).toBe(start - 1);
        break;
      }
      case "요트 다이스": {
        const roll = page.locator("#yd-roll");
        await press(roll);
        await expect(roll).toHaveText("굴리기×2", wait);
        await rest();
        break;
      }
      case "주사위 대륙 쟁탈전": {
        await expect(board).toHaveAttribute("data-phase", "claim", wait);
        await expect(page.locator("#cq-auto")).toBeVisible(wait);
        const places: [number, number][] = JSON.parse((await canvas.getAttribute("data-places"))!);
        expect(places).toHaveLength(worldMap().territories.length);
        await tap(...places[Math.floor(places.length / 2)]);
        await expect.poll(async () => (await canvas.getAttribute("data-owners"))!.split(",").filter(o => o === "0").length, wait).toBe(1);
        await expect(board).toHaveAttribute("data-turn", "0", wait);
        await rest();
        await photo("claim");
        await press(page.locator("#cq-auto"));
        await expect(board).toHaveAttribute("data-phase", "reinforce", wait);
        break;
      }
    }
    await photo("play");
    expect(errors).toEqual([]);
    expect(downloads).toEqual([]);
  });
}
