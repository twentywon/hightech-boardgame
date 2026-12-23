import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { games } from "../src/core/catalog.ts";
import { originalOpenings } from "./openings/collection.mjs";

// GitHub's upload API rejects the full offline HTML. Put pictures, models, music and films in static module
// imports so that it is all present before the collection opens, including on first play.
const html = await readFile("dist/world-table-games.html", "utf8");
const folder = "dist/world-table-games-pages";
const limit = 19_000_000;
const tag = '<script type="module">';
const start = html.indexOf(tag) + tag.length;
const end = html.indexOf("</script>", start);
if (!html.includes(tag) || end < start || html.includes("__wtgArt")) throw new Error("Unexpected HTML entry");
const source = html.slice(start, end);
const packs = [];
// Keep movies separate so that adding a film doesn't invalidate cached models and music.
// Identify the original videos by their contents, independent of Vite's
// variable names and import order. Keep their pack intact on an upgrade.
const assetsRoot = new URL("../src/assets/", import.meta.url);
const originals = ["opening.mp4", ...Array.from(originalOpenings, key => `openings/${key}.mp4`)];
// Adding the twelve card and dice films should not make existing players
// fetch the 25 board films again. The older Yacht film stays with the originals.
const deck = games.filter(g => (g.category === "카드게임" || g.category === "주사위게임") && g.en !== "YACHT DICE")
  .map(g => `openings/${g.en.toLowerCase().replaceAll(" ", "-")}.mp4`);
const filmGroups = new Map();
for (const [group, files] of [["originals", originals], ["deck", deck]]) {
  for (const file of files) {
    const data = await readFile(new URL(file, assetsRoot), "base64");
    filmGroups.set("data:video/mp4;base64," + data, group);
  }
}
const active = new Map();
// Vite emits variable initializers and object properties with complete ASCII data URLs. Keep their original quotes.
const code = source.replace(/[=:](["'`])(data:(?:image\/webp|video\/mp4|audio\/mpeg|application\/x-glb-packed);base64,[\w+/]+=*)\1/g,
  (match, _quote, url) => {
    const group = url.startsWith("data:video/") ? filmGroups.get(url) ?? "films" : "art";
    let pack = active.get(group);
    if (!pack || pack.size + match.length > limit) {
      pack = { index: packs.push([]) - 1, size: 32 };
      active.set(group, pack);
    }
    pack.size += match.length;
    const i = packs[pack.index].push(match.slice(1)) - 1;
    return `${match[0]}__wtgArt${pack.index}[${i}]`;
  },
);
const restored = code.replace(/__wtgArt(\d+)\[(\d+)\]/g, (_, n, i) => packs[n][i]);
if (restored !== source) throw new Error("Artwork packing changed the game code");
const files = packs.map((urls, i) => {
  const text = `export default [${urls.join(",")}];\n`;
  const hash = createHash("sha256").update(text).digest("hex").slice(0, 16);
  const name = `art-${hash}.js`;
  return { name, text, statement: `import __wtgArt${i} from "./${name}";\n` };
});
// Only the HTTPS export installs a service worker. Keep the APK and file:// version self-contained.
const head = `<!-- WTG-PWA -->
    <link rel="manifest" href="./manifest.webmanifest">
    <link rel="apple-touch-icon" sizes="180x180" href="./apple-touch-icon.png">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-title" content="World Table Games">
    <meta name="wtg-build" content="${createHash("sha256").update(html).digest("hex").slice(0, 8)}">
    <!-- /WTG-PWA -->`;
const header = html.slice(0, start);
if (!header.includes("</head>")) throw new Error("Missing HTML head");
const page = header.replace("</head>", head + "</head>") + files.map(f => f.statement).join("") + code + html.slice(end);
const outputs = [{ name: "index.html", text: page }];
const resource = name => readFile(new URL("./pwa/" + name, import.meta.url));
for (const name of ["manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"]) {
  outputs.push({ name, text: await resource(name) });
}
outputs.push(...files);
// Bind each worker to one exact release, even during a partially propagated Pages deployment.
const integrity = Object.fromEntries(outputs.map(({ name, text }) =>
  [name, "sha256-" + createHash("sha256").update(text).digest("base64")]));
const worker = await resource("sw.js");
const assets = JSON.stringify(integrity);
const release = createHash("sha256").update(assets).update(worker).digest("hex").slice(0, 16);
outputs.push({ name: "sw.js", text: `const release = "${release}", assets = ${assets};\n${worker}` });
// Keep the recovery link independent of an older installed worker's cached routes.
outputs.push({ name: "update.html", text: await resource("update.html") });
for (const { name, text } of outputs) {
  if (Buffer.byteLength(text) > limit) throw new Error(`${name} exceeds the Pages upload budget`);
}
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const { name, text } of outputs) {
  await writeFile(join(folder, name), text);
  console.log(`${name}: ${Buffer.byteLength(text)} bytes`);
}
