import { expect, type Locator, type Page } from "@playwright/test";

/** Only replacing a game in progress still needs confirmation. */
export async function startStage(card: Locator) {
  const immediate = await card.evaluate(el => !!el.closest("dialog.table-options"));
  await card.click();
  if (immediate) {
    await expect(card.page().locator("dialog.table-options[open]")).toHaveCount(0);
    return;
  }
  await expect(card).toHaveAttribute("aria-pressed", "true");
  await card.page().locator("dialog.setup-dialog[open] button.primary").click();
}

/** Offline Gomoku asks on the table, after its opening has finished. */
export async function chooseStone(page: Page, color: "black" | "white" = "black") {
  await page.locator(`dialog.stone-picker[open] [data-stone="${color}"]`).click({ timeout: 45000 });
}
