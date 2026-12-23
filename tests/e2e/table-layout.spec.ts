import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { chooseSetup, leaveTable, openOptions, leaveSetup, finishSteps, commitSetup } from "./library";

test.setTimeout(150000);
const shot = (page: Page, info: TestInfo, name: string) =>
  page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });

test("intro: wait for a decoded frame before displaying the film", async ({ page, isMobile }, info) => {
  await page.addInitScript(() => {
    localStorage.removeItem("wtg.intro.v1");
    const observer = new MutationObserver(() => {
      const film = document.querySelector<HTMLVideoElement>("#wtg-intro video");
      if (!film) return;
      observer.disconnect();
      film.dataset.initialOpacity = getComputedStyle(film).opacity;
      film.addEventListener("timeupdate", () => {
        if (film.currentTime >= 2.1) document.documentElement.dataset.introMidpoint = "yes";
      });
    });
    observer.observe(document, { subtree: true, childList: true });
  });
  await page.goto(isMobile ? "/?intro=1" : "/", { waitUntil: "domcontentloaded" });
  const film = page.locator("#wtg-intro video");
  await expect(page.locator("#app")).toHaveJSProperty("inert", true);
  await expect(film).toHaveAttribute("data-initial-opacity", "0");
  await expect(film).toHaveJSProperty("controls", false);
  await expect(film).toHaveCSS("pointer-events", "none");
  await expect(film).toHaveCSS("opacity", "1");
  await expect(film).toHaveJSProperty("duration", 5);
  expect(await film.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: info.outputPath("first-frame.png") });
  // A slow first screenshot may outlast the film. Check the playback event
  // recorded while the movie was on screen, even if the video is now gone.
  await expect(page.locator("html")).toHaveAttribute("data-intro-midpoint", "yes", { timeout: 8000 });
  if (await film.count()) await page.screenshot({ path: info.outputPath("intro.png") });
  await expect(film).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator("#app")).toHaveJSProperty("inert", false);
  if (isMobile) await expect(page.locator(".first-nickname")).toBeVisible();
  else {
    await expect(page.locator(".first-nickname")).toHaveCount(0);
    await expect(page.locator("main.library")).toBeVisible();
  }
});

async function settings(page: Page, name: string) {
  const d = await chooseSetup(page, name);
  await expect(d.locator("#choose-title")).toHaveText(name);
  await expect(d.locator(":scope > .setup-note, .feature-copy > p:not(.session-note)")).toHaveCount(0);
  await expect(d.locator("#entry-rules")).toBeVisible();
  return d;
}

test("entry: title and choices without subtitles or puzzle instructions", async ({ page }, info) => {
  await page.goto("/");
  let firstButton: { width: number; height: number; fill: string } | undefined;
  for (const [id, name] of [
    ["checkers", "체커"], ["gomoku", "오목"], ["yacht", "요트 다이스"],
    ["peg", "페그 솔리테어"], ["mole", "두더지 잡기"], ["tour", "세계마블"],
  ]) {
    const d = await settings(page, name);
    if (id === "gomoku" && page.viewportSize()!.height >= 900)
      expect((await d.boundingBox())!.height).toBeLessThanOrEqual(601);
    if (id === "peg" || id === "mole") await expect(d.locator(".stage-card:visible")).toHaveCount(0);
    const start = d.getByRole("button", { name: "시작", exact: true });
    await expect(start).toBeInViewport({ ratio: .99 });
    const exit = (await d.locator("#setup-cancel").boundingBox())!;
    const box = (await start.boundingBox())!;
    expect(Math.abs(box.y - exit.y)).toBeLessThan(1);
    expect(Math.abs(box.height - exit.height)).toBeLessThan(1);
    expect(box.x).toBeGreaterThan(exit.x + exit.width);
    const button = await start.evaluate((el: HTMLElement) => ({
      width: el.offsetWidth, height: el.offsetHeight, fill: getComputedStyle(el).backgroundColor,
    }));
    firstButton ??= button;
    expect(button).toEqual(firstButton);
    if (id === "checkers") {
      await expect(d.locator('.mode-choices button[aria-pressed="true"]')).toHaveText("AI 대전");
      await d.locator("#entry-rules").click();
      const guide = page.locator("dialog.game-guide[open]");
      await expect(guide).toBeVisible();
      await guide.getByRole("button", { name: "확인" }).click();
      await expect(d).toBeVisible();
    }
    await shot(page, info, id);
    if (id === "peg" || id === "mole") {
      await openOptions(page);
      await expect(d.locator(".stage-card:visible")).toHaveCount(id === "peg" ? 6 : 3);
      await expect(d.locator(".mode-choices")).toBeHidden();
      await expect(start).toBeHidden();
      for (const card of await d.locator(".stage-card").all()) await expect(card).toBeInViewport({ ratio: .99 });
      await shot(page, info, id + "-stages");
    }
    await leaveSetup(page);
  }
});

/** Check actual target bounds including any safe-area offsets, not just stylesheet values. */
async function inset(el: Locator, side: "left" | "right", edge: "top" | "bottom") {
  await expect(el).toBeInViewport({ ratio: 0.99 });
  const box = await el.boundingBox();
  const viewport = el.page().viewportSize()!;
  const x = side === "left" ? box!.x : viewport.width - box!.x - box!.width;
  const y = edge === "top" ? box!.y : viewport.height - box!.y - box!.height;
  expect(x).toBeGreaterThanOrEqual(edge === "top" ? 13 : 19);
  expect(y).toBeGreaterThanOrEqual(edge === "top" ? 13 : 17);
}

for (const [id, name] of [["arrows", "테트리스"], ["claw", "인형뽑기"], ["soccer", "평면축구"]]) {
  test(`controls: ${name} input, pause and return`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("/");
    const d = await settings(page, name);
    await shot(page, info, id + "-setup");
    await openOptions(page);
    if (id === "soccer") await finishSteps(page);
    else await commitSetup(page);
    await expect(page.locator("#board canvas").first()).toHaveAttribute("data-ready", "true", { timeout: 60000 });
    await inset(page.locator("#pg-pause"), "left", "top");
    await shot(page, info, id);
    const press = (target: Locator) => info.project.use.hasTouch ? target.tap() : target.click();
    const moves = () => page.locator("#move-count").innerText();
    if (id === "arrows") {
      const arrows = page.locator(".tools-arrows .board-controls");
      await inset(arrows, "left", "bottom");
      const before = await moves();
      for (const label of ["오른쪽", "돌리기", "떨어뜨리기"])
        await press(arrows.getByRole("button", { name: label, exact: true }));
      await expect.poll(moves).not.toBe(before);
    } else if (id === "claw") {
      const lever = page.locator(".pg-stick");
      const drop = page.getByRole("button", { name: "집게 내리기" });
      await inset(lever, "left", "bottom");
      await inset(drop, "right", "bottom");
      const before = await moves();
      const b = (await lever.boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * 0.95, b.y + b.height / 2, { steps: 4 });
      await page.mouse.up();
      await expect.poll(moves).not.toBe(before);
      const released = await moves();
      await press(drop);
      await expect.poll(moves).not.toBe(released);
    } else if (info.project.use.hasTouch) {
      await inset(page.locator(".so-stick"), "left", "bottom");
      await inset(page.locator(".so-kick"), "right", "bottom");
      await press(page.locator(".so-kick"));
    }
    await press(page.locator("#pg-pause"));
    await expect(page.locator(".pause-menu[open]")).toBeVisible();
    await shot(page, info, id + "-pause");
    await press(page.locator("#resume"));
    await expect(page.locator("main.game-layout")).not.toHaveAttribute("data-menu-paused", "");
    await leaveTable(page);
    expect(errors).toEqual([]);
  });
}
