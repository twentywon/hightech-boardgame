// Run an opening script while Vite is on :5173. Pass game keys as arguments
// to render a subset, or set STILL_DIR to check the composition first.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { originalOpenings } from "./collection.mjs";

export async function shoot(kind, setup) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(kind)) return;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    // Offscreen readback of large canvases can block on software GPUs.
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-compositing", "--disable-accelerated-2d-canvas", "--disable-gpu-watchdog"],
  });
  let output;
  try {
    const page = await browser.newPage({ viewport: { width: 1120, height: 630 } });
    page.on("pageerror", error => console.error(kind, error));
    page.on("console", msg => { if (msg.type() === "error") console.error(kind, msg.text()); });
    await page.route("**/opening-studio", route => route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><body style="margin:0"><main style="width:100vw;height:100vh"></main>',
    }));
    await page.goto("http://127.0.0.1:5173/opening-studio");
    await page.evaluate(() => document.documentElement.dataset.capture = "1");
    await page.evaluate(setup, kind);
    const preview = process.env.STILL_DIR;
    const file = join("src/assets/openings", `.wtg-${kind}-${process.pid}.mp4.part`);
    if (preview) mkdirSync(preview, { recursive: true });
    // Limit the new collection's footprint in the offline and installable editions.
    const compact = !originalOpenings.has(kind);
    if (!preview) output = spawn("ffmpeg", [
      "-loglevel", "error", "-y", "-threads", "1", "-framerate", "30", "-f", "image2pipe", "-vcodec", "mjpeg", "-i", "-",
      "-an", "-vcodec", "libx264", "-threads", "1", "-preset", "medium", "-crf", "21", "-maxrate", compact ? "1350k" : "2000k",
      "-bufsize", compact ? "560k" : "850k", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-f", "mp4", file,
    ], { stdio: ["pipe", "ignore", "inherit"] });
    for (const frame of preview ? [0, 32, 54, 81] : Array.from({ length: 90 }, (_, i) => i)) {
      const bytes = Buffer.from(await page.evaluate(n => window.frame(n), frame), "base64");
      if (preview) writeFileSync(join(preview, kind + frame + ".jpg"), bytes);
      else if (!output.stdin.write(bytes)) await once(output.stdin, "drain");
      if (preview || frame % 15 === 0) console.log(kind, frame, new Date().toISOString());
    }
    if (output) {
      output.stdin.end();
      if ((await once(output, "exit"))[0]) throw Error("Encoding failed");
      renameSync(file, "src/assets/openings/" + kind + ".mp4");
    }
  } finally {
    if (output && output.exitCode === null) output.kill();
    await browser.close();
  }
}
