import { test, expect } from "@playwright/test";
import { tableAction, selectGame } from "./library";
import { chooseStone } from "./table-start";

test("the browser's back button pauses and resumes before an explicit exit", async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  for (const name of ["오목", "체커"]) {
    await selectGame(page, name);
    await page.locator(".game-stage button.primary").click();
    if (name === "오목") await chooseStone(page);
    await expect(page.locator("canvas")).toBeVisible();
    await page.goBack();
    await expect(page.locator("dialog.pause-menu")).toBeVisible();
    await page.goBack();
    await expect(page.locator("dialog.pause-menu")).toHaveCount(0);
    await expect(page.locator("canvas")).toBeVisible();
    await page.goBack();
    await page.locator("dialog.pause-menu #back").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("main.library")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
  }
  // A window over the table is closed first.
  await selectGame(page, "오목");
  await page.locator(".game-stage button.primary").click();
  await chooseStone(page);
  await tableAction(page, "rules");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("canvas")).toBeVisible();
  // Leaving by the table's own button uses the entry up: the next back does not bring the table again.
  await tableAction(page, "back");
  await expect(page.locator("main.library")).toBeVisible();
  await selectGame(page, "리버시");
  await page.locator(".game-stage button.primary").click();
  await expect(page.locator("canvas")).toBeVisible();
  await page.goBack();
  await page.locator("dialog.pause-menu #back").click();
  await expect(page.locator("main.library")).toBeVisible();
  expect(errors).toEqual([]);
});
