import { chooseStone } from "./table-start";
import { test, expect, type Locator } from "@playwright/test";
import { readFileSync, statSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { chooseSetup, openOptions } from "./library";

const tables = {
  "구슬치기":"puzzle", "고기 굽기":"arcade", "인디언 포커":"cards", "배드민턴":"sports",
  "요트 다이스":"dice", "리버시":"board", "오목":"east",
};
const wait = { timeout: 90000 };
for (const [title, theme] of Object.entries(tables)) {
  test(`${title} HUD and music`, async ({ page }, info) => {
    test.setTimeout(210000);
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", e => { if (/shader error|VALIDATE_STATUS|GL_INVALID_OPERATION/i.test(e.text())) errors.push(e.text().slice(0,350)); });
    const press = (l:Locator) => info.project.name === "mobile" ? l.tap(wait) : l.click(wait);
    const photo = (name:string) => page.screenshot({ path: info.outputPath(name+".png"), ...wait });
    await page.addInitScript(() => {
      const active = new Set<HTMLMediaElement>();
      const original = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function() {
        if (this.loop && this.src.startsWith("data:audio/mpeg")) active.add(this);
        return original.call(this);
      };
      Object.assign(window, { tableTracks: active });
    });
    const playing = () => page.evaluate(() =>
      [...(window as Window & { tableTracks?: Set<HTMLMediaElement> }).tableTracks!]
        .filter(a => !a.paused && a.currentTime > 0).map(a => a.src.length));
    const size = (name:string) => 4*Math.ceil(statSync("src/engine/tracks/"+name+".mp3").size / 3) + "data:audio/mpeg;base64,".length;
    await page.goto("/", wait);
    await chooseSetup(page,title);
    await openOptions(page);
    if (title === "구슬치기") await press(page.locator("dialog.entry .stage-card").nth(2));
    await press(page.locator("dialog.entry[open] button.primary"));
    if (title === "오목") await chooseStone(page);
    const canvas = page.locator("#board canvas");
    await expect(canvas).toBeVisible(wait);
    if (title !== "리버시" && title !== "오목") await expect(canvas).toHaveAttribute("data-ready","true",wait);
    await expect.poll(playing,wait).toEqual([size(theme)]);
    await photo("play");
    if (title === "구슬치기") {
      await press(page.locator(".board-assists").getByRole("button",{name:"힌트",exact:true}));
      const levels = page.locator(".puzzle-level");
      const centers = await levels.evaluateAll(nodes => {
        const box = nodes[0].parentElement!.getBoundingClientRect();
        const byRow = new Map<number,DOMRect[]>();
        for (const level of nodes) {
          const rect = level.getBoundingClientRect();
          byRow.set(rect.top,[...(byRow.get(rect.top) ?? []),rect]);
        }
        return [...byRow.values()].map(row => Math.abs(row[0].left+row[row.length-1].right-box.left-box.right));
      });
      expect(Math.max(...centers)).toBeLessThan(2);
      await photo("hint");
    }
    if (title === "고기 굽기") {
      await canvas.focus();
      for (const key of ["l","ArrowRight","Enter","ArrowRight","Enter"]) await page.keyboard.press(key);
      await page.waitForTimeout(900);
      await photo("wrap");
    }
    if (title === "배드민턴") {
      await expect(canvas).toHaveAttribute("data-phase","ready",wait);
      await canvas.focus();
      await page.keyboard.press("ArrowUp");
      await expect(canvas).toHaveAttribute("data-swung","1",wait);
      await photo("serve");
    }
    if (title === "인디언 포커") {
      const rows = page.locator(".numeric-tally li");
      await expect(rows).toHaveCount(2);
      await expect(rows.nth(0).locator("b")).toHaveText("나");
      await expect(rows.nth(1).locator("b")).not.toContainText("(컴퓨터)");
      const totals = await rows.locator('span[id^="pg-count-"]').evaluateAll(nodes => nodes.map(n=>n.getBoundingClientRect().right));
      expect(Math.abs(totals[0]-totals[1])).toBeLessThan(1);
      for (const row of await rows.all()) {
        const layout = await row.evaluate(n => {
          const name = n.querySelector("b")!, score = n.querySelector("span")!;
          const r = name.getBoundingClientRect();
          return { lines:r.height / parseFloat(getComputedStyle(name).lineHeight),
            space:score.getBoundingClientRect().left-r.right, overflow:name.scrollWidth-name.clientWidth };
        });
        expect(layout.lines).toBeLessThan(1.1);
        expect(layout.space).toBeGreaterThan(5);
        expect(layout.overflow).toBeLessThan(2);
      }
      await press(page.locator(".board-area .pg-tools").getByRole("button",{name:"이마에 얹기"}));
      await expect(canvas).toHaveAttribute("data-theirs", /\d+/,wait);
      await photo("scores");
      // Exercise the component on a live table without altering the shuffled deck or the player's balance.
      const source = stripTypeScriptTypes(readFileSync("src/ui/banner.ts","utf8"));
      await page.addScriptTag({ type: "module", content: source + "\nbankrupt(); bankrupt();" });
      const stamp = page.locator(".board-area > .bankrupt-stamp");
      await expect(stamp).toHaveCount(1);
      await expect(stamp).toHaveText("파산");
      await stamp.evaluate(el => { for (const a of el.getAnimations()) {a.currentTime=950; a.pause();} });
      const box = (await stamp.locator("strong").boundingBox())!;
      const viewport = page.viewportSize()!;
      expect(Math.abs(box.x+box.width/2-viewport.width/2)).toBeLessThan(3);
      expect(Math.abs(box.y+box.height/2-viewport.height/2)).toBeLessThan(3);
      await photo("stamp");
      await expect(stamp).toHaveCount(0,wait);
    }
    await press(page.locator("#pg-pause"));
    await expect.poll(playing,wait).toEqual([]);
    await press(page.locator("#resume"));
    await expect.poll(playing,wait).toEqual([size(theme)]);
    await press(page.locator("#pg-pause"));
    await press(page.locator(".pause-menu #back"));
    await expect.poll(playing,wait).toEqual([size("lounge")]);
    expect(errors).toEqual([]);
  });
}
