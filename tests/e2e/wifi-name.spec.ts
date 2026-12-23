import { expect, test } from "@playwright/test";
import { server } from "./online-directory";
import { chooseSetup, selectGame } from "./library";

const games = [
  ["체커", "pg-level"], ["오목", "ai-difficulty"], ["리버시", "rv-difficulty"],
  ["장기", "jg-difficulty"], ["요트 다이스", "yd-difficulty"], ["윷놀이", "yut-difficulty"],
  ["세계마블", "tour-difficulty"], ["주사위 대륙 쟁탈전", "cq-difficulty"], ["평면축구", "so-difficulty"],
];

test("profile: three levels remain local and setup no longer edits names", async ({ page }, info) => {
  test.setTimeout(190000);
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto("/");
  await server.attach(page);
  const entry = page.locator("dialog.entry[open]");
  const capture = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
  for (const [game, id] of games) {
    await chooseSetup(page, game);
    await expect(entry).not.toContainText("설정을 고른 뒤 시작하세요");
    await expect(entry.locator("input[maxlength]")).toHaveCount(0);
    await expect(entry).toHaveAttribute("data-play", "ai");
    const choices = entry.locator(`#${id} + .choice-group`);
    await expect(choices).toBeVisible();
    const buttons = choices.locator("button");
    await expect(buttons).toHaveText(["쉬움", "보통", "어려움"]);
    await buttons.last().click();
    await expect(entry.locator(`#${id}`)).toHaveValue("hard");
    if (game === "체커" || game === "세계마블" || game === "윷놀이") {
      await choices.evaluate(el => el.closest(".setup-host")!.scrollTop = 0);
      for (const b of await buttons.all()) await expect(b).toBeInViewport({ ratio: 0.95 });
    }
    await capture(id);
    const hasSetup = await selectGame(page, game, "net");
    if (game === "평면축구") {
      await page.locator("#so-start").click();
      await expect(page.locator("dialog.net-lobby[open]")).toBeVisible();
      await expect(page.locator("dialog.net-lobby")).not.toContainText("AI 난이도");
      break;
    }
    await expect(choices).toBeHidden();
    await expect(entry.locator("label:visible").filter({ hasText: "AI 난이도" })).toHaveCount(0);
    if (game === "주사위 대륙 쟁탈전") {
      await expect(entry.locator(".step-picker")).toHaveAttribute("data-step", "cq-move");
      await expect(entry.getByRole("button", { name: /^(다음|시작)$/ })).toHaveCount(0);
    }
    await capture(id + "-online");
    if (!hasSetup) {
      const lobby = page.locator("dialog.net-lobby[open]");
      await expect(lobby).toBeVisible();
      await expect(lobby).not.toContainText("AI 난이도");
      await lobby.locator("#net-cancel").click();
    }
    await chooseSetup(page, game);
    await expect(choices).toBeVisible();
    await expect(entry.locator(`#${id}`)).toHaveValue("hard");
    await entry.locator("#setup-cancel").click();
  }
  expect(errors).toEqual([]);
});
