import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { packGlb, PACKED_MIME } from "./scripts/pack-glb.mjs";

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
  ],
  test: { include: ["tests/**/*.test.ts"] },
});
