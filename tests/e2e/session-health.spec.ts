import { chooseStone } from "./table-start";
import { expect, test } from "@playwright/test";
import { leaveTable, selectGame } from "./library";

test("tapping the film skips immediately and opens first nickname only once", async ({ page, isMobile }) => {
  await page.goto("/?intro=1", { waitUntil: "domcontentloaded" });
  const intro = page.locator("#wtg-intro");
  await expect(intro.getByRole("button", { name: "건너뛰기" })).toBeVisible();
  if (isMobile) await intro.tap();
  else await intro.getByRole("button").click();
  await expect(intro).toHaveCount(0, { timeout: 1000 });
  await expect(page.locator("#app")).toHaveJSProperty("inert", false);
  await expect(page.locator(".first-nickname")).toBeVisible();
  // Let the original deadline pass. Neither the audio nor the prompt should run twice.
  await page.waitForTimeout(5050);
  await expect(page.locator(".first-nickname")).toHaveCount(1);
  await expect(page.locator(".mode-sheet")).toHaveCount(0);
});

test("repeated entry and exit release inactive canvases and game layouts @alone", async ({ page }, info) => {
  test.setTimeout(360000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const samples = [];
  for (const name of ["오목", "2048", "프리셀", "오목", "2048", "프리셀", "오목", "2048"]) {
    if (await selectGame(page, name, "local")) await page.locator("dialog.entry button.primary").click();
    if (name === "오목") await chooseStone(page);
    await expect(page.locator("#board canvas")).toHaveAttribute("data-ready", "true", { timeout: 30000 });
    await page.evaluate(() => {
      const w = window as Window & { inactive?: WeakRef<Element>[] };
      const refs = w.inactive ??= [];
      for (const node of document.querySelectorAll("#board canvas, main.game-layout")) refs.push(new WeakRef(node));
    });
    await leaveTable(page);
    await expect(page.locator("main.game-layout, canvas")).toHaveCount(0);
    await page.waitForTimeout(250);
    await page.requestGC();
    const counters = await cdp.send("Memory.getDOMCounters");
    const heap = await cdp.send("Runtime.getHeapUsage");
    const retained = await page.evaluate(() => {
      const w = window as Window & { inactive?: WeakRef<Element>[] };
      return w.inactive!.filter(ref => ref.deref()).length;
    });
    samples.push({name, ...counters, heapMB: Math.round(heap.usedSize/1048576), retained});
  }
  await info.attach("session", {body:JSON.stringify(samples),contentType:"application/json"});
  console.log("Session samples", JSON.stringify(samples));
  // Browsers can still hold the last canvas briefly. A chain of older boards would grow.
  expect(samples.at(-1)!.retained).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
  await cdp.detach();
});
