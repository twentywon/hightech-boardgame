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
  const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? sources(p) : p.endsWith(".ts") ? [p] : [];
    });
  it("every file that brings in a GLB (inlined or beside the page) reads it with unpack, never by hand", () => {
    // A plain atob would get the packed bytes; a fetch or an XMLHttpRequest of its own would miss the preloaded
    // files (src/engine/assets.ts), and fetch does not read the app's file:// page at all.
    const readers = sources("src").filter((f) => /\.glb[}"'?]/.test(readFileSync(f, "utf8")));
    expect(readers.length).toBeGreaterThan(0);
    for (const f of readers) {
      const text = readFileSync(f, "utf8");
      expect(text, f).toMatch(/\bunpack\(/);
      expect(text, f).not.toMatch(/\batob\(|\bfetch\(|XMLHttpRequest/);
    }
  });
  it("embeds the model and image bytes of all five 3D games without launch-time requests", async () => {
    const groups = [
      (await import("../src/games/claw/model")).CLAW_FILES,
      (await import("../src/games/trapcat/model")).TRAP_CAT_FILES,
      (await import("../src/games/river/figures")).RIVER_FILES,
      (await import("../src/games/fishing/catches")).FISHING_FILES,
      (await import("../src/games/rroulette/figure")).RR_FILES,
    ];
    for (const files of groups) {
      expect(Object.keys(files).length).toBeGreaterThan(0);
      for (const [name, url] of Object.entries(files))
        expect(url.startsWith(name.endsWith(".glb") ? `data:${PACKED_MIME};base64,` : "data:image/"), name).toBe(true);
    }
    const all = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? all(join(dir, f)) : [join(dir, f)]));
    // 러시안 룰렛 (its players): every file under its folder is on its list, and each look's preload takes its
    // own models (fine or light) and every picture.
    const { RUSSIAN_ROULETTE_FILES } = await import("../src/games/rroulette/config");
    const { rrFiles } = await import("../src/games/rroulette/figure");
    const rr = Object.keys(RUSSIAN_ROULETTE_FILES).map((p) => p.replace(/^(\.\.\/)+/, "src/"));
    expect(rr.sort()).toEqual(all("src/assets/models/rroulette").sort());
    const models = (rich: boolean) => rrFiles(rich).filter((u) => Object.entries(RUSSIAN_ROULETTE_FILES).some(([p, v]) => v === u && p.endsWith(".glb"))).length;
    expect(models(true)).toBe(4);
    expect(models(false)).toBe(4);
    expect(rrFiles(true).length).toBe(rr.length - 4);
  }, 60_000);
  it("the build inlines models packed", async () => {
    const mod = (await import("../src/assets/models/claw/toy0.glb?inline")) as { default: string };
    expect(mod.default.startsWith(`data:${PACKED_MIME};base64,`)).toBe(true);
    expect(unpack(mod.default).length).toBe(readFileSync("src/assets/models/claw/toy0.glb").length);
  });
  it("a model beside the page is a packed data URL in dev and tests (vite build makes it a file)", async () => {
    const mod = (await import("../src/assets/models/claw/toy0.glb?separate")) as { default: string };
    expect(mod.default.startsWith(`data:${PACKED_MIME};base64,`)).toBe(true);
    expect(Buffer.from(unpack(mod.default)).equals(readFileSync("src/assets/models/claw/toy0.glb"))).toBe(true);
  });
});
