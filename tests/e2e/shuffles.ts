import { type Page } from "@playwright/test";

/**
 * Fixes the shuffles from outside the game: the page's own
 * `crypto.getRandomValues` replays `values`,
 * then leaves the remaining cards in place. The games ship no card controls.
 */
export async function loadShuffles(page: Page, values: number[]) {
  await page.addInitScript((queue) => {
    let i = 0;
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (<A extends ArrayBufferView | null>(array: A): A => {
      const words = array as unknown;
      if (!(words instanceof Uint32Array)) return real(array as never) as A;
      for (let k = 0; k < words.length; k++)
        words[k] = i < queue.length ? Math.floor(queue[i++] * 4294967296) : 4294967295;
      return array;
    }) as typeof crypto.getRandomValues;
  }, values);
}
