import { expect, type Locator, type Page } from "@playwright/test";

/** In both the collection and the in-game picker, a stage stays selected until Start. */
export async function startStage(card: Locator) {
  await card.click();
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await card.page().locator("dialog.setup-dialog[open] button.primary").click();
}

/** Offline Gomoku asks on the table, after its opening has finished. */
export async function chooseStone(page: Page, color: "black" | "white" = "black") {
  await page.locator(`dialog.stone-picker[open] [data-stone="${color}"]`).click({ timeout: 45000 });
}
