import { expect, test } from "@playwright/test";

test("a silent preview loops without opening the board, and honours reduced motion", async ({ page }, info) => {
  test.setTimeout(120_000);
  const start = new Date("2026-01-01T00:00:00Z");
  await page.clock.install({ time:start });
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const open = (game: string) => page.getByRole("button", {name:game+" 살펴보기", exact:true}).click();
  const sheet = page.locator("dialog.play-sheet[open]");
  const badge = sheet.locator(".preview-players");
  const canvas = sheet.locator("canvas.preview-motion");
  await open("요트 다이스");
  await expect(badge).toHaveText("1~2인");
  await expect(canvas).toHaveAttribute("aria-hidden", "true");
  await sheet.locator("img.mode-preview").evaluate(img => (img as HTMLImageElement).decode());
  await page.clock.pauseAt(new Date(+start + 120_000));
  const frames: number[] = [];
  // Fast-forward fires one RAF at the target time regardless of renderer speed.
  // Sample the actual pixels so changing only the overlay opacity cannot pass.
  // Warm up readback before comparing frames. Chrome can switch from GPU to CPU on the third read.
  for (let i=0; i<29; i++) {
    await page.clock.fastForward(200);
    frames.push(await canvas.evaluate(node => {
      const c = node as HTMLCanvasElement;
      const pixels = c.getContext("2d")!.getImageData(0,0,c.width,c.height).data;
      let hash = 0;
      for (let i=0; i<pixels.length; i+=37) hash = Math.imul(hash,31) + pixels[i] | 0;
      return hash;
    }));
  }
  expect(new Set(frames).size).toBeGreaterThan(8);
  expect(frames.slice(26)).toEqual(frames.slice(4,7)); // 4.4 s, then the very same moves.
  await page.clock.resume();
  await expect(page.locator("main.game-layout, canvas:not(.preview-motion)")).toHaveCount(0);
  await expect(sheet.locator("img.mode-preview")).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(await sheet.locator("img.mode-preview").boundingBox());
  await page.screenshot({path:info.outputPath("preview-throw.png")});
  await sheet.locator(".mode-close").click();
  await expect(page.locator(".preview-motion")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open("세계마블");
  await expect(badge).toHaveText("1~4인");
  await expect(canvas).toHaveCount(0);
  await expect(sheet.locator("img.mode-preview")).toBeVisible();
  expect(errors).toEqual([]);
});
