import { expect, test } from "@playwright/test";
import { gameGuides } from "../../src/ui/game-guides";

test("anchored player list, illustrated mode preview and direct return to the grid", async ({ page, isMobile }, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("wtg.collection.view.v1","shelf"));
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const sheet = page.locator("dialog.mode-sheet[open]");
  const entry = page.locator("dialog.entry[open]");
  const settle = () => page.waitForFunction(() => !document.documentElement.dataset.menuMotion &&
    !document.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity));
  async function capture(name: string) {
    await settle();
    await page.screenshot({ path: info.outputPath(name+".png"), animations:"disabled" });
  }
  await expect(page.locator("main.library")).toHaveAttribute("data-view","grid");
  await expect(page.locator(".shelf-track,.collection-views,.library select")).toHaveCount(0);
  await capture("home");
  const firstCard = await page.locator(".game-card").first().elementHandle();
  const people = page.getByRole("combobox",{name:"인원"});
  const menu = page.getByRole("listbox");
  if (isMobile) await people.tap();
  else await people.click();
  await expect(menu).toBeInViewport({ratio:.99});
  await expect(menu.getByRole("option")).toHaveText(["인원 전체","1인용","2인용"]);
  await capture("player-list");
  const a = (await people.boundingBox())!, b = (await menu.boundingBox())!;
  expect(Math.abs(b.x+b.width-a.x-a.width)).toBeLessThan(3);
  expect(b.y).toBeGreaterThanOrEqual(a.y+a.height-1);
  const two = page.getByRole("option",{name:"2인용"});
  if (isMobile) await two.tap();
  else await two.click();
  await expect(menu).toBeHidden();
  await expect(people).toContainText("2인용");
  await people.press("Enter");
  await people.press("Home");
  await people.press("Enter");
  await expect(people).toHaveText("인원 전체");
  expect(await firstCard!.evaluate(card => card.isConnected)).toBe(true);
  await people.click();
  await people.press("Escape");
  await expect(menu).toBeHidden();

  for (const [title, id, mode] of [
    ["택틱스코어","tactical-battle","ai"],["요트 다이스","yacht-dice","ai"],["오목","gomoku","ai"],["세계마블","world-tour","local"],
    ["평면축구","soccer","net"],["중력축구","gravity-soccer","net"],["루미큐브","tile-rummy","ai"],
  ]) {
    const card = button(title+" 살펴보기");
    await card.click();
    await expect(sheet).toBeVisible();
    await settle();
    const exit = (await sheet.locator("#setup-cancel").boundingBox())!;
    const close = (await sheet.getByRole("button", { name:"닫기" }).boundingBox())!;
    const panel = (await sheet.locator(".mode-content").boundingBox())!;
    expect(panel.x + panel.width - close.x - close.width).toBeLessThan(20);
    expect(close.y - panel.y).toBeLessThan(20);
    expect(exit.x - panel.x).toBeLessThan(44);
    expect(panel.y + panel.height - exit.y - exit.height).toBeLessThan(44);
    await sheet.getByRole("button", { name:"게임방법" }).click();
    const guide = page.locator("dialog.game-guide[open]");
    await expect(guide.locator("h2")).toHaveText(title);
    await guide.locator(".dialog-actions button").click();
    await expect(sheet.locator(".mode-return")).toHaveText("나가기");
    await expect(sheet.locator("#choose-title")).toHaveText(title);
    await expect(sheet.locator("#choose-goal")).toHaveText(gameGuides[id].goal);
    await sheet.locator("img").evaluate(img => (img as HTMLImageElement).decode());
    await capture("preview-"+id);
    const preview = await sheet.locator("img").elementHandle();
    const bubble = (await sheet.locator(".mode-head").boundingBox())!;
    const modes = (await sheet.locator(".mode-choices").boundingBox())!;
    const photo = (await sheet.locator("img").boundingBox())!;
    expect((await sheet.boundingBox())!.width).toBeGreaterThan(page.viewportSize()!.width * .78);
    expect(bubble.x + bubble.width).toBeLessThan(modes.x);
    expect((await sheet.locator("#choose-goal").boundingBox())!.y).toBeGreaterThan(photo.y + photo.height);
    expect(photo.width / photo.height).toBeCloseTo(4 / 3, 1);
    expect(modes.y).toBeGreaterThan(bubble.y + bubble.height * .2);
    expect(await sheet.evaluate(el => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    for (const element of await sheet.locator("img, p, button").all())
      await expect.soft(element).toBeInViewport({ratio:.98});
    if (id === "gomoku") {
      await sheet.locator(".mode-choices").evaluate(row => {
        row.addEventListener("transitionrun", event => {
          if (event.target === row && (event as TransitionEvent).propertyName === "top") row.dataset.raised = "yes";
        });
      });
    }
    await sheet.locator('button[data-play="'+mode+'"]').click();
    await expect(entry).toHaveAttribute("data-play",mode);
    await settle();
    expect(await firstCard!.evaluate(card => card.isConnected)).toBe(true);
    await expect(page.locator("main.entry-backdrop, main.game-layout, #board")).toHaveCount(0);
    await expect(entry.locator("#choose-title")).toHaveText(title);
    expect(await entry.locator(".mode-preview").evaluate((img, original) => img === original, preview)).toBe(true);
    expect(await entry.locator(".mode-preview").boundingBox()).toEqual(photo);
    if (id === "gomoku") await expect(entry.locator(".mode-choices")).toHaveAttribute("data-raised", "yes");
    const raised = (await entry.locator(".mode-choices").boundingBox())!;
    if (await entry.evaluate(el => el.hasAttribute("data-level"))) {
      expect(raised.y).toBeLessThan(modes.y - 30);
      expect((await entry.locator(".setup-host").boundingBox())!.y).toBeGreaterThan(raised.y + raised.height);
      await expect(entry.locator(".setup-host .choice-group:visible")).toHaveCount(1);
      await expect(entry.locator(".setup-host .choice:visible")).toHaveText(["쉬움", "보통", "어려움"]);
    } else {
      // No AI level to choose. The large mode buttons stay centered above Start.
      await expect(entry.locator(".setup-host .choice-group:visible")).toHaveCount(0);
      expect(raised.height).toBeGreaterThanOrEqual(modes.height * .8);
      expect(raised.y + raised.height).toBeLessThan((await button("시작").boundingBox())!.y);
    }
    await expect(entry.locator(".stage-card:visible, .pg-number:visible, .so-camps:visible")).toHaveCount(0);
    await expect(entry.locator("#choose-goal")).toHaveText(gameGuides[id].goal);
    await expect(entry.locator('.mode-choices button[aria-pressed="true"]')).toHaveText(mode === "ai" ? "AI 대전" : mode === "local" ? "로컬 멀티" : "온라인 방 만들기");
    await expect(entry.locator(".mode-head")).toBeInViewport({ratio:.98});
    expect(await entry.locator("#setup-cancel").boundingBox()).toEqual(exit);
    await expect(entry.locator("#entry-rules, .mode-close")).toHaveCount(2);
    await expect(entry.locator("#setup-cancel")).toHaveText("나가기");
    await expect(button("시작")).toBeInViewport({ratio:.98});
    if (mode==="net") await expect(entry.locator("#so-camps")).toBeHidden();
    await capture("setup-"+id);
    if (title==="세계마블") await page.goBack();
    else await entry.locator(id === "gomoku" ? ".mode-close" : "#setup-cancel").click();
    await expect(page.locator("main.library")).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await expect(card).toBeFocused();
    await expect(card).toBeInViewport({ratio:.98});
    await settle();
  }
  if (isMobile) {
    await page.setViewportSize({width:640,height:320});
    await button("토끼와 사냥개 살펴보기").click();
    await expect(sheet).toBeVisible();
    await capture("preview-small");
    for (const element of await sheet.locator("img, p, button").all())
      await expect.soft(element).toBeInViewport({ratio:.98});
    await button("나가기").click();
    await expect(sheet).toHaveCount(0);
    await settle();
  }
  await page.emulateMedia({reducedMotion:"reduce"});
  await button("오목 살펴보기").click();
  await expect(sheet).toBeVisible();
  await button("나가기").click();
  await expect(sheet).toHaveCount(0);
  expect(errors).toEqual([]);
});
