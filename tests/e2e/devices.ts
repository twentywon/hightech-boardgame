import { test, type Browser, type BrowserContext, type TestInfo } from "@playwright/test";

/** Each player needs a separate profile. The worker reuses its browser across
 * tests, so release every device even when a test fails during room setup. */
export function deviceContexts() {
  const open = new Set<BrowserContext>();
  test.afterEach(async () => {
    await Promise.all([...open].map(context => context.close()));
  });
  return async (browser: Browser, info: TestInfo) => {
    const { baseURL, viewport, deviceScaleFactor, isMobile, hasTouch, userAgent } = info.project.use;
    const context = await browser.newContext({ baseURL, viewport, deviceScaleFactor, isMobile, hasTouch, userAgent });
    open.add(context);
    context.once("close", () => open.delete(context));
    return context;
  };
}
