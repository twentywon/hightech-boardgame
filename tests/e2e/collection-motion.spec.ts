import { expect, test } from "@playwright/test";

const record = !!process.env.WTG_RECORD_MENUS;
if (record) test.use({ video: { mode: "on", size: { width: 864, height: 360 } } });

test("mobile menu transitions between grid, tabletop, mode sheet, Gomoku and World Marble settings", async ({ page, isMobile }, info) => {
  test.skip(!isMobile, "Landscape phone layout");
  test.setTimeout(100_000);
  const errors: string[] = [], motion: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await page.exposeFunction("trackMenuAnimation", (name: string) => motion.push(name));
  await page.evaluate(() => {
    const log = (window as Window & { trackMenuAnimation?: (name: string) => void }).trackMenuAnimation;
    document.addEventListener("animationstart", e => {
      if (["menu-swap", "mode-up", "setup-in"].includes(e.animationName)) log?.(e.animationName);
    });
  });
  const library = page.locator("main.library");
  const sheet = page.locator("dialog.mode-sheet[open]");
  const detail = page.locator("dialog.entry[open]");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const settle = async () => {
    await page.waitForFunction(() => !document.documentElement.dataset.menuMotion &&
      !document.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity));
  };
  const capture = async (name: string) => {
    await settle();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].filter(img => {
        const b = img.getBoundingClientRect();
        return b.width > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth;
      }).map(img => img.decode()));
    });
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
    if (record) await page.waitForTimeout(850);
  };
  const checkDetail = async (name: string) => {
    await settle();
    await expect.soft(detail.locator(":scope > h2")).toHaveText(name);
    await expect.soft(detail.locator(".mode-select")).toBeHidden();
    await expect.soft(detail.locator("#setup-cancel")).toBeInViewport({ ratio: .98 });
    await expect.soft(button("시작")).toBeInViewport({ ratio: .98 });
    const clipped = await detail.locator(".choice:visible,.rule-option:visible").evaluateAll(nodes =>
      nodes.filter(node => {
        const b = node.getBoundingClientRect();
        const host = node.closest(".setup-host")!.getBoundingClientRect();
        return b.top < host.top - 1 || b.bottom > host.bottom + 1 || b.left < host.left - 1 || b.right > host.right + 1;
      }).map(node => node.textContent?.trim()));
    expect.soft(clipped).toEqual([]);
  };

  await expect(library).toHaveAttribute("data-view", "grid");
  await capture("01-grid");
  await expect.soft(page.locator("#select-game-0 img")).toBeInViewport({ ratio: .98 });
  await button("넘겨 보기").tap();
  await expect(library).toHaveAttribute("data-view", "shelf");
  await capture("02-shelf");
  await expect.soft(page.locator(".shelf-game[data-current]")).toHaveText("오목");
  await expect.soft(page.locator(".shelf-controls")).toBeInViewport({ ratio: .98 });
  await button("오목 살펴보기").tap();
  await expect(sheet.locator(".mode-choices button")).toHaveText(["AI 대전", "로컬 멀티", "온라인 방 만들기"]);
  await capture("03-modes");
  for (const choice of await sheet.locator(".mode-choices button").all())
    await expect.soft(choice).toBeInViewport({ ratio: .98 });
  await button("AI 대전").tap();
  await expect(detail).toHaveAttribute("data-play", "ai");
  await checkDetail("오목");
  await expect.soft(page.locator("#allow-33")).toBeInViewport({ ratio: .98 });
  await button("어려움").tap();
  await expect(page.locator("#ai-difficulty")).toHaveValue("hard");
  await capture("04-gomoku");

  await detail.locator("#setup-cancel").tap();
  await expect(sheet).toBeVisible();
  await settle();
  await button("닫기").tap();
  await expect(sheet).toHaveCount(0);
  await settle();
  await button("격자 보기").tap();
  await expect(library).toHaveAttribute("data-view", "grid");
  await settle();
  const tour = button("세계마블 살펴보기");
  await tour.evaluate(el => el.scrollIntoView({ block: "center", behavior: "smooth" }));
  await expect(tour).toBeInViewport({ ratio: .95 });
  await tour.tap();
  await expect(sheet).toBeVisible();
  await capture("05-marble-modes");
  await button("로컬 멀티").tap();
  await expect(detail).toHaveAttribute("data-play", "local");
  await settle();
  await detail.locator("#tour-human-field").getByRole("button", { name: "3명" }).tap();
  await detail.locator('#tour-opponents + .choice-group button[data-value="1"]').tap();
  await expect(detail.locator("#tour-humans")).toHaveValue("3");
  await expect(detail.locator("#tour-opponents")).toHaveValue("1");
  await checkDetail("세계마블");
  await capture("06-marble-local");
  await page.goBack();
  await expect(sheet).toBeVisible();
  await settle();
  await button("AI 대전").tap();
  await expect(detail).toHaveAttribute("data-play", "ai");
  await checkDetail("세계마블");
  await expect.soft(detail.locator("#tour-human-field")).toBeHidden();
  await expect.soft(detail.locator("#tour-difficulty-field")).toBeVisible();
  await capture("07-marble-ai");
  if (await page.evaluate(() => typeof document.startViewTransition === "function"))
    expect.soft(motion).toEqual(expect.arrayContaining(["menu-swap", "mode-up", "setup-in"]));

  await page.emulateMedia({ reducedMotion: "reduce" });
  const before = motion.length;
  await detail.locator("#setup-cancel").tap();
  await button("닫기").tap();
  await button("넘겨 보기").tap();
  await expect(library).toHaveAttribute("data-view", "shelf");
  await settle();
  expect(motion).toHaveLength(before);
  expect(errors).toEqual([]);
});
