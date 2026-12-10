// node shoot.cjs <port> <page> <query> <out.png> [w h] — a picture of a look page (tools/blender/<game>/look.html).
const { chromium } = require("playwright");
(async () => {
  const [port, page, query, out, w = "1280", h = "800"] = process.argv.slice(2);
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +(process.env.DPR || 2) });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${port}/tools/blender/${page}/look.html?${query}`);
  await p.waitForFunction(() => document.title === "ready" || document.title.startsWith("fps"), null, { timeout: 300000 });
  const title = await p.title();
  if (title.startsWith("fps")) console.log(query, title);
  else await p.screenshot({ path: out, timeout: 300000 });
  console.log(out, "errors", JSON.stringify(errors));
  await b.close();
})();
