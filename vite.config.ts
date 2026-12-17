import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import { packGlb, PACKED_MIME } from "./scripts/pack-glb.mjs";
import { dataUrl, separateFile } from "./scripts/separate-files.mjs";

/** Whether this is `vite build` (files are emitted) rather than dev or tests (data URLs), and the build's base. */
let building = false,
  base = "./";

export default defineConfig({
  base: process.env.BASE_PATH || "./",
  // The light of real places (HDRI, Radiance .hdr), inlined like the pictures (`src/engine/lifelike.ts`).
  assetsInclude: ["**/*.hdr", "**/*.glb"],
  plugins: [
    {
      // Every model inlined as `*.glb?inline` is packed losslessly (scripts/pack-glb.mjs) and read back with
      // `unpack` (src/engine/packed.ts): about 57% smaller, with nothing to do by hand for a new model.
      name: "packed-glb",
      enforce: "pre",
      load(id) {
        const [file, query] = id.split("?");
        if (!file.endsWith(".glb") || !query?.split("&").includes("inline")) return null;
        this.addWatchFile(file);
        return `export default "data:${PACKED_MIME};base64,${packGlb(readFileSync(file)).toString("base64")}";`;
      },
    },
    {
      // `?separate` (the games' models and pictures): in a build a file of its own under `assets/` (a GLB packed as
      // above, a picture as it is: the same bytes), imported as its path relative to the page; in dev and tests a
      // data URL. A game fetches them before its table is laid (`preload`, src/engine/assets.ts); see
      // scripts/separate-files.mjs, and scripts/export-html.mjs for where they land.
      name: "separate-files",
      enforce: "pre",
      configResolved(config) {
        building = config.command === "build";
        base = config.base;
      },
      load(id) {
        const [file, query] = id.split("?");
        if (!query?.split("&").includes("separate")) return null;
        this.addWatchFile(file);
        const out = separateFile(file, readFileSync(file), resolve("src/assets"));
        if (!building) return `export default ${JSON.stringify(dataUrl(out.mime, out.source))};`;
        this.emitFile({ type: "asset", fileName: out.fileName, source: out.source });
        // Relative to the page (not to the script, which the export inlines into the page), unless the base is absolute.
        const prefix = base.startsWith("/") || /^[a-z]+:/i.test(base) ? base : "";
        return `export default ${JSON.stringify(prefix + out.fileName)};`;
      },
    },
  ],
  test: { include: ["tests/**/*.test.ts"] },
});
