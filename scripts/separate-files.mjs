// Files shipped beside the page instead of inside it: 시대 전쟁's models and pictures (`?separate` imports, the
// `separate-files` plugin in vite.config.ts). In a build each becomes `assets/<its path under src/assets>-<hash><ext>`
// with the same bytes (a GLB packed losslessly by pack-glb.mjs, ending `.pglb`; a picture as it is), and the import is
// that relative path; in dev and tests it is a data URL. `src/engine/assets.ts` fetches them before a game is laid;
// scripts/export-html.mjs copies them next to the html, or (EXPORT_ONE_FILE=1) puts them back in as data URLs.
import { createHash } from "node:crypto";
import { extname, relative, sep } from "node:path";
import { packGlb, PACKED_MIME } from "./pack-glb.mjs";

/** The ending of a packed GLB as a file of its own (src/engine/packed.ts reads it back). */
export const PACKED_EXT = ".pglb";
const MIME = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", [PACKED_EXT]: PACKED_MIME };

/** The media type for a separate file's name. */
export function mimeOf(name) {
  const dot = name.lastIndexOf(".");
  return (dot >= 0 && MIME[name.slice(dot).toLowerCase()]) || "application/octet-stream";
}

/** A file's bytes as a data URL. */
export function dataUrl(mime, bytes) {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

/**
 * What a source file ships as: its name in the build (`assets/...`, hashed so that a new version is never read from
 * an old cache), its bytes and their media type. `srcRoot` is the folder its path is kept from (src/assets).
 */
export function separateFile(file, raw, srcRoot) {
  const glb = file.toLowerCase().endsWith(".glb"),
    source = glb ? packGlb(raw) : Buffer.from(raw),
    ext = glb ? PACKED_EXT : extname(file).toLowerCase();
  let path = relative(srcRoot, file).split(sep).join("/");
  if (path.startsWith("../") || path.startsWith("/")) path = path.split("/").pop();
  const stem = path.slice(0, path.length - extname(path).length),
    hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
  return { fileName: `assets/${stem}-${hash}${ext}`, source, mime: mimeOf(ext) };
}
