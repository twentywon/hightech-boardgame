// npm run build:pages && CHROMIUM_PATH=/usr/bin/chromium node scripts/test-webapp.mjs
// Serve the actual Pages export under its public subpath, never the Vite development server.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { appendFile, copyFile, mkdir, mkdtempDisposable, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { chromium, devices, expect } from "@playwright/test";
import { games } from "../src/core/catalog.ts";

const folder = "dist/world-table-games-pages";
const files = await readdir(folder);
assert(files.includes("sw.js"), "Run npm run build:pages before testing the web app");
const path = "/share/full/";
let indexFolder = folder, workerFolder = folder;
const types = { ".html": "text/html", ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".png": "image/png" };
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, "http://127.0.0.1");
  const file = pathname.slice(path.length) || "index.html";
  if (!pathname.startsWith(path) || !files.includes(file) || !types[extname(file)]) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader("Content-Type", types[extname(file)]);
  const root = file === "sw.js" ? workerFolder : file === "index.html" ? indexFolder : folder;
  createReadStream(join(root, file)).on("error", () => response.destroy()).pipe(response);
});

async function openUpdate(page) {
  await page.locator("#personal").click({ timeout: 20000 });
  await page.locator("#web-app").click();
  await expect(page.locator("#web-update")).toHaveText("업데이트 확인");
}

async function play2048(page) {
  await page.getByRole("button", { name: "2048 살펴보기", exact: true }).click();
  await page.getByRole("button", { name: "시작", exact: true }).click();
  const canvas = page.locator("#board canvas").first();
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  await canvas.focus();
  for (const key of ["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp"]) {
    await page.keyboard.press(key);
    await expect(page.locator("#board")).toHaveAttribute("data-animating", "false", { timeout: 15000 });
    if (await page.locator("#move-count").textContent() !== "0수") break;
  }
  await expect(page.locator("#move-count")).not.toHaveText("0수");
}

async function check(context, base) {
  const errors = [];
  context.on("weberror", error => errors.push(error.error().message));
  const first = await context.newPage();
  let loads = 0;
  first.on("load", () => loads++);
  await first.goto(base);
  await expect(first.locator(".game-entry")).toHaveCount(games.length);
  await first.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
  const browser = await context.newCDPSession(first);
  const app = await browser.send("Page.getAppManifest");
  assert.deepEqual(app.errors, []);
  const { installabilityErrors } = await browser.send("Page.getInstallabilityErrors");
  // Playwright runs these checks in temporary profiles.
  assert.deepEqual(installabilityErrors.filter(error => error.errorId !== "in-incognito"), []);
  await browser.detach();
  const manifestURL = app.url;
  const manifest = JSON.parse(app.data);
  const { scope, sizes, cached } = await first.evaluate(async ({ manifestURL, manifest }) => {
    const { scope } = await navigator.serviceWorker.ready;
    const sizes = await Promise.all(manifest.icons.map(async icon => {
      const image = new Image();
      image.src = new URL(icon.src, manifestURL);
      await image.decode();
      return image.naturalWidth + "x" + image.naturalHeight;
    }));
    const cached = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) cached.push(request.url);
    }
    return { scope, sizes, cached };
  }, { manifestURL, manifest });
  assert.equal(scope, base);
  assert.equal(manifest.name, "World Table Games");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.orientation, "landscape");
  for (const key of ["id", "scope", "start_url"]) assert.equal(new URL(manifest[key], manifestURL).href, base);
  for (const size of ["192x192", "512x512"]) {
    assert(manifest.icons.some((icon, i) => sizes[i] === size && icon.sizes === size));
  }
  const art = files.filter(file => file.startsWith("art-"));
  for (const file of ["index.html", ...art, "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"]) {
    assert(cached.includes(base + file), "Missing offline resource " + file);
  }
  assert(!cached.includes(base + "update.json"));
  assert(!cached.includes(base + "update.html"));
  await openUpdate(first);
  await expect(first.locator("#offline-status")).toHaveText("오프라인 실행 준비 완료");
  await expect(first.locator("#web-install:visible, #web-install-tip:visible")).toHaveCount(1);
  await first.locator("#web-update").click();
  await expect(first.locator("#update-status")).toHaveText("최신 버전입니다.", { timeout: 20000 });
  assert.equal(loads, 1, "First installation must not trigger a reload");
  if (process.env.SHOT_DIR) {
    const name = first.viewportSize().width > 1000 ? "pc" : "mobile";
    await first.screenshot({ path: join(process.env.SHOT_DIR, name + "-install.png"), animations: "disabled" });
  }
  // An earlier worker intercepts the home page even when it has a new query
  // string. The separate update path must be network reachable and return home.
  const recovery = await context.newPage();
  const response = await recovery.goto(base + "update.html");
  assert(response.ok() && !response.fromServiceWorker());
  await recovery.waitForURL(base);
  await expect(recovery.locator(".game-entry")).toHaveCount(games.length);
  await expect(recovery.locator('meta[name="wtg-build"]')).toHaveAttribute("content", /^[a-f0-9]{8}$/);
  await recovery.close();
  await first.close();

  // A fresh tab needs the entire application, including every art chunk, with no network.
  await context.setOffline(true);
  const page = await context.newPage();
  const offline = new Set();
  page.on("response", response => {
    if (response.ok() && response.fromServiceWorker()) offline.add(response.url());
  });
  await page.goto(new URL(manifest.start_url, manifestURL).href);
  await expect(page.locator(".game-entry")).toHaveCount(games.length);
  for (const file of ["", ...art]) assert(offline.has(base + file), "Worker did not serve " + file);
  await play2048(page);
  assert.deepEqual(errors, []);
}

async function checkUpgrade(context, base) {
  // Produce a second real release. Neither the browser's integrity checks nor the
  // generated worker are modified, even when simulating a partial deployment.
  const temp = await mkdtempDisposable(join(tmpdir(), "wtg-release-"));
  try {
    await mkdir(join(temp.path, "dist"));
    const previous = join(temp.path, "dist/world-table-games.html");
    await copyFile("dist/world-table-games.html", previous);
    await appendFile(previous, '\n<meta name="previous-webapp">');
    execFileSync(process.execPath, [join(import.meta.dirname, "export-pages.mjs")], { cwd: temp.path });
    indexFolder = workerFolder = join(temp.path, folder);
    const page = await context.newPage();
    await page.goto(base);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");
    const previousPage = 'meta[name="previous-webapp"]';
    await expect(page.locator(previousPage)).toHaveCount(1);
    await play2048(page);
    const moves = await page.locator("#move-count").textContent();
    const settings = await context.newPage();
    await settings.goto(base);
    await openUpdate(settings);
    await expect(settings.locator(previousPage)).toHaveCount(1);
    // The worker has arrived but the CDN still serves the previous HTML.
    workerFolder = folder;
    const incomplete = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      const result = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("No service worker update")), 30000);
        registration.addEventListener("updatefound", () => {
          const worker = registration.installing;
          worker.addEventListener("statechange", () => {
            if (["installed", "redundant", "activated"].includes(worker.state)) {
              clearTimeout(timer);
              resolve(worker.state);
            }
          });
        }, { once: true });
      });
      await registration.update();
      return result;
    });
    assert.equal(incomplete, "redundant");
    assert(await page.evaluate(async () => (await (await fetch("index.html")).text()).includes("previous-webapp")));
    indexFolder = folder;
    // Two live tabs must not prevent activation. The open dialog and the
    // current game both keep their old document until the player is ready.
    await settings.locator("#web-update").click();
    await expect(settings.locator("#update-status")).toContainText("업데이트 준비 완료", { timeout: 30000 });
    await expect(settings.locator("#web-update")).toHaveText("새 버전으로 열기");
    await expect(settings.locator(previousPage)).toHaveCount(1);
    await Promise.all([settings.waitForEvent("load", { timeout: 30000 }), settings.locator("#web-update").click()]);
    await expect(settings.locator(previousPage)).toHaveCount(0);
    await expect(settings.locator(".game-entry")).toHaveCount(games.length);
    await page.bringToFront();
    await expect(page.locator(previousPage)).toHaveCount(1);
    await expect(page.locator("#move-count")).toHaveText(moves);
    await page.locator("#pg-pause").click();
    await Promise.all([page.waitForEvent("load", { timeout: 30000 }), page.locator("dialog.pause-menu #back").click()]);
    await expect(page.locator(previousPage)).toHaveCount(0);
    await expect(page.locator(".game-entry")).toHaveCount(games.length);
    await context.setOffline(true);
    const offline = await context.newPage();
    const launch = await offline.goto(base);
    assert(launch.fromServiceWorker());
    await expect(offline.locator(".game-entry")).toHaveCount(games.length);
    await expect(offline.locator(previousPage)).toHaveCount(0);
  } finally {
    indexFolder = workerFolder = folder;
    await temp.remove();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + path;
  for (const device of ["Desktop Chrome", "Pixel 7 landscape"]) {
    const context = await browser.newContext(devices[device]);
    try {
      await check(context, base);
      console.log(device, "manifest, icons, offline cache, relaunch and 2048 move passed");
    } finally {
      await context.close();
    }
    const upgrade = await browser.newContext(devices[device]);
    try {
      await checkUpgrade(upgrade, base);
      console.log(device, "partial update rejected, manual update, safe game exit and offline relaunch passed");
    } finally {
      await upgrade.close();
    }
  }
} finally {
  server.close();
  await browser.close();
}
