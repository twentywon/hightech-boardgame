import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve, dirname, join, relative, sep } from "node:path";
import { dataUrl, mimeOf } from "./separate-files.mjs";

// Export the pinned Vite build as an offline page, including its AI Workers. Two ways:
// - split (the default): `<name>/index.html` with the code, styles and Workers inside, and beside it `<name>/assets/`
//   with the files the build keeps apart (models and pictures, `?separate`: see scripts/separate-files.mjs),
//   so that no file comes near GitHub's 100 MB. The Android app (build-apk.sh) packages this folder.
// - EXPORT_ONE_FILE=1: a single `<name>.html`, those files put back in as data URLs, to hand over as one file.
// scripts/export-pages.mjs takes that single file and splits out startup modules for GitHub Pages.
// Refuse unknown loader formats rather than silently shipping broken Worker URLs.
// `EXPORT_DIR` and `EXPORT_NAME` override the input directory and output filename.
const root = resolve(process.env.EXPORT_DIR || "dist");
const name = process.env.EXPORT_NAME || "world-table-games.html";
const oneFile = !!process.env.EXPORT_ONE_FILE && process.env.EXPORT_ONE_FILE !== "0";
let html = await readFile(resolve(root, "index.html"), "utf8");
const script =
  /[ \t]*<script type="module" crossorigin src="\.\/([^\"]+)"><\/script>/;
const entry = html.match(script);
if (!entry) throw new Error("Expected one local Vite module entry");
let code = await readFile(resolve(root, entry[1]), "utf8");
const loader =
  /new URL\(new URL\(`(worker-[^`]+\.js)`,import\.meta\.url\)\.href,``\+import\.meta\.url\)/g;
const workers = new Map();
for (const match of code.matchAll(loader)) {
  if (!workers.has(match[1]))
    workers.set(match[1], {
      variable: `__WTG_INLINE_WORKER_${workers.size}__`,
      code: await readFile(resolve(root, dirname(entry[1]), match[1]), "utf8"),
    });
}
if (!workers.size) throw new Error("No recognized AI Worker loaders found");
code = code.replace(loader, (_, name) => workers.get(name).variable);
// A page opened from disk (file://) has an opaque origin, where browsers refuse
// to load a module Worker from a blob URL. The bundled Workers are
// self-contained, so start them as classic Workers, which do load there.
for (const [name, worker] of workers)
  if (/(^|[;}\n])\s*(import|export)[\s{*"'`(]|import\.meta/.test(worker.code))
    throw new Error(`Worker ${name} still uses module syntax`);
const moduleWorker =
  /new Worker\((__WTG_INLINE_WORKER_\d+__),\{type:[`'"]module[`'"]\}\)/g;
const started = code.match(moduleWorker)?.length ?? 0;
code = code.replace(moduleWorker, "new Worker($1)");
if (!started || /__WTG_INLINE_WORKER_\d+__,\{/.test(code))
  throw new Error("Unrecognized Worker constructor options");
// The separate files are named in the code by their path relative to the page (`"assets/..."`, never through
// import.meta.url, which would point at the script and not at the page once the script is inlined).
if (code.includes("import.meta.url"))
  throw new Error("Unresolved module-relative resources");
const cssTag = /<link rel="stylesheet" crossorigin href="\.\/([^\"]+)">/g;
const styles = [...html.matchAll(cssTag)].map((match) => match[1]);
// Every other file of the build's `assets/` must be one the code names as a separate file, and each one it names must be there.
async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }))
    out.push(...(e.isDirectory() ? await files(join(dir, e.name)) : [join(dir, e.name)]));
  return out;
}
const known = new Set([entry[1], ...styles, ...[...workers.keys()].map((w) => join(dirname(entry[1]), w))].map((p) => p.split("/").join(sep)));
const separate = (await files(resolve(root, "assets")))
  .map((f) => relative(root, f))
  .filter((f) => !known.has(f))
  .map((f) => f.split(sep).join("/"));
const assetReference = /(["'`])(assets\/[^"'`\\\s]+)\1/g;
const named = new Set([...code.matchAll(assetReference)].map((m) => m[2]));
for (const f of separate) if (!named.has(f)) throw new Error(`Build file ${f} is not one the code asks for`);
for (const f of named) if (!separate.includes(f)) throw new Error(`The code asks for ${f}, which the build does not have`);
if (oneFile) {
  // Replace references in a single pass. Each embedded model can add megabytes to the page.
  const urls = new Map();
  for (const f of separate) urls.set(f, JSON.stringify(dataUrl(mimeOf(f), await readFile(resolve(root, f)))));
  code = code.replace(assetReference, (_, quote, file) => urls.get(file));
}
const prefix = [...workers.values()]
  .map(
    (w) =>
      `const ${w.variable}=URL.createObjectURL(new Blob([${JSON.stringify(w.code)}],{type:'text/javascript'}));`,
  )
  .join("\n");
// Once parsed, the module does not need another DOM text node containing all its artwork.
const releaseSource = 'document.querySelector("#rotate-notice + script[type=module]:not([src])")?.remove();';
const inline = `<script type="module">${releaseSource}\n${(prefix + "\n" + code).replace(/<\/script/gi, "<\\/script")}</script>`;
// Keep the large embedded module after the first paintable content. A browser can
// render the lightweight title while reading the art, including from the compressed APK.
html = html.replace(script, "");
for (const match of html.matchAll(cssTag)) {
  const css = await readFile(resolve(root, match[1]), "utf8");
  html = html.replace(match[0], () => `<style>${css}</style>`);
}
// Third-party notices travel with the page: chess.js, the card images and the rest, and the world map's data.
const notice = (
  await Promise.all(
    ["chess-license.txt", "cards-license.txt", "sound-license.txt", "emoji-license.txt", "textures-license.txt", "map-license.txt", "models-license.txt"].map((name) =>
      readFile(resolve(root, name), "utf8"),
    ),
  )
).join("\n\n");
if (!html.includes("</body>")) throw new Error("Expected a closing body in the exported page");
html = html.replace("</body>", () => `${inline}\n<!-- ${notice.replaceAll("--", "—")} -->\n</body>`);
if (oneFile) {
  const target = resolve(root, name);
  await writeFile(target, html);
  console.log(`Single HTML: ${target} (${Buffer.byteLength(html)} bytes, ${workers.size} embedded AI Workers, ${separate.length} files inlined)`);
} else {
  // The folder is made afresh, so that no file of an earlier export is left in it.
  const folder = resolve(root, name.replace(/\.html$/, ""));
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, "index.html"), html);
  let bytes = 0;
  for (const f of separate) {
    await mkdir(dirname(join(folder, f)), { recursive: true });
    await cp(resolve(root, f), join(folder, f));
    bytes += (await readFile(resolve(root, f))).length;
  }
  console.log(
    `Page: ${join(folder, "index.html")} (${Buffer.byteLength(html)} bytes, ${workers.size} embedded AI Workers) and ${separate.length} files in ${join(folder, "assets")} (${bytes} bytes): copy the whole folder`,
  );
}
