import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { packGlb, PACKED_MIME } from "../scripts/pack-glb.mjs";
import { unpack } from "../src/engine/packed";

function glbs(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? glbs(p) : p.endsWith(".glb") ? [p] : [];
  });
}
const url = (raw: Uint8Array) => `data:${PACKED_MIME};base64,${packGlb(raw).toString("base64")}`;

describe("packed models (scripts/pack-glb.mjs, src/engine/packed.ts)", () => {
  it("gives back every GLB byte for byte, and is smaller", () => {
    const files = glbs("src/assets/models");
    expect(files.length).toBeGreaterThan(0);
    let raw = 0,
      packed = 0;
    for (const f of files) {
      const b = new Uint8Array(readFileSync(f));
      raw += b.length;
      packed += packGlb(b).length;
      expect(Buffer.from(unpack(url(b))).equals(Buffer.from(b)), f).toBe(true);
    }
    expect(packed).toBeLessThan(raw * 0.6);
  }, 60_000); // packs every model at the best level: seconds alone, longer beside a busy suite
  it("keeps odd lengths and reads plain data URLs as they are", () => {
    for (const n of [0, 1, 2, 3, 5, 7, 1001]) {
      const b = new Uint8Array(n).map((_, i) => (i * 37) & 255);
      expect(Array.from(unpack(url(b)))).toEqual(Array.from(b));
    }
    expect(Array.from(unpack("data:model/gltf-binary;base64,AQID"))).toEqual([1, 2, 3]);
  });
  it("every file that inlines a GLB reads it with unpack (a plain atob would get the packed bytes)", () => {
    const sources = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        return statSync(p).isDirectory() ? sources(p) : p.endsWith(".ts") ? [p] : [];
      });
    const readers = sources("src").filter((f) => /\.glb[}"'?]/.test(readFileSync(f, "utf8")));
    expect(readers.length).toBeGreaterThan(0);
    for (const f of readers) expect(readFileSync(f, "utf8"), f).toMatch(/\bunpack\(/);
  });
  it("the build inlines models packed", async () => {
    const mod = (await import("../src/assets/models/erawar/terrain.glb?inline")) as { default: string };
    expect(mod.default.startsWith(`data:${PACKED_MIME};base64,`)).toBe(true);
    expect(unpack(mod.default).length).toBe(readFileSync("src/assets/models/erawar/terrain.glb").length);
  });
});
