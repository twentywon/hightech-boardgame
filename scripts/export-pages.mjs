import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

// GitHub's upload API rejects the full offline HTML. Put pictures, models and music in static module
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
let size = limit;
// Vite emits variable initializers and object properties with complete ASCII data URLs. Keep their original quotes.
const code = source.replace(/[=:](["'`])(data:(?:image\/webp|audio\/mpeg|application\/x-glb-packed);base64,[\w+/]+=*)\1/g,
  (match) => {
    if (size + match.length > limit) {
      packs.push([]);
      size = 32;
    }
    size += match.length;
    const i = packs.at(-1).push(match.slice(1)) - 1;
    return `${match[0]}__wtgArt${packs.length - 1}[${i}]`;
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
const page = html.slice(0, start) + files.map(f => f.statement).join("") + code + html.slice(end);
const outputs = [...files, { name: "index.html", text: page }];
for (const { name, text } of outputs) {
  if (Buffer.byteLength(text) > limit) throw new Error(`${name} exceeds the Pages upload budget`);
}
await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const { name, text } of outputs) {
  await writeFile(join(folder, name), text);
  console.log(`${name}: ${Buffer.byteLength(text)} bytes`);
}
