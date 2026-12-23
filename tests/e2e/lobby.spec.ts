import { chooseStone } from "./table-start";
import { test, expect } from "@playwright/test";
import { leaveTable, selectGame } from "./library";

declare global {
  interface Window {
    lobbyTracks: Set<HTMLMediaElement>;
  }
}

test("the collection plays one jazz loop that pauses from game entry until return", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Watch actual decoded audio. Keep Chromium's play() implementation and autoplay rules.
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    const tracks = new Set<HTMLMediaElement>();
    window.lobbyTracks = tracks;
    HTMLMediaElement.prototype.play = function () {
      if (this.loop) tracks.add(this);
      return play.call(this);
    };
  });
  const music = () => page.evaluate(() => {
    const tracks = [...window.lobbyTracks];
    const track = tracks[0];
    return { count: tracks.length, playing: tracks.filter(t => !t.paused).length, time: track?.currentTime ?? 0, paused: track?.paused, duration: track?.duration };
  });

  await page.goto("/");
  await expect(page.locator(".grid-genres span")).toContainText("107");
  const ids = await page.locator(".game-entry").evaluateAll(entries => entries.map(e => e.getAttribute("data-game")));
  expect(ids).toHaveLength(107);
  for (const id of ["seotda", "seven-poker", "texas-holdem", "go-stop", "blackjack", "roulette", "slot-machine"]) {
    expect(ids).not.toContain(id);
  }
  expect(ids).toEqual(expect.arrayContaining(["russian-roulette", "indian-poker", "hula", "slot-car"]));
  // The page tries to play immediately. A browser may still require the first gesture.
  expect((await music()).count).toBe(1);
  await page.getByRole("button", { name: "카드게임", exact: true }).click();
  await expect(page.getByRole("button", { name: "훌라 살펴보기" })).toBeVisible();
  await expect.poll(async () => (await music()).time, { timeout: 15000 }).toBeGreaterThan(0.35);
  expect((await music()).duration).toBeGreaterThan(90);
  await page.screenshot({ path: info.outputPath("cards.png"), animations: "disabled" });
  await page.getByRole("button", { name: "전체", exact: true }).click();
  await page.screenshot({ path: info.outputPath("collection.png"), animations: "disabled" });

  await selectGame(page);
  // The mode sheet still belongs to the collection. Music changes when we actually enter.
  expect(await music()).toMatchObject({ count: 1, playing: 1, paused: false });
  await page.getByRole("button", { name: "시작" }).click();
  await chooseStone(page);
  await expect(page.locator("main.game-layout canvas")).toBeVisible({ timeout: 20000 });
  await expect.poll(music).toMatchObject({ count: 2, playing: 1, paused: true });
  const stopped = (await music()).time;
  await expect.poll(async () => (await music()).time).toBe(stopped);
  await leaveTable(page);
  await expect(page.locator("main.library")).toBeVisible();
  await expect.poll(async () => (await music()).time).toBeGreaterThan(stopped + 0.1);
  expect(await music()).toMatchObject({ count: 2, playing: 1, paused: false });
  expect(errors).toEqual([]);
});
