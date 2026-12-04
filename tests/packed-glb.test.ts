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
  it("every picture beside the page is shown through pictureUrl (the preloaded blob), every such file is preloaded", async () => {
    const separate = sources("src").filter((f) => readFileSync(f, "utf8").includes('query: "?separate"'));
    expect(separate.length).toBeGreaterThan(0);
    for (const f of separate) {
      const text = readFileSync(f, "utf8");
      if (/\.webp/.test(text)) expect(text, f).toMatch(/\bpictureUrl\(/);
      expect(text, f).not.toMatch(/\.src = (url|pic)\b/);
    }
    // 시대 전쟁 fetches all its files before its table is laid: every file under its folder is on the list.
    const { ERA_WAR_FILES } = await import("../src/games/erawar/config");
    const listed = Object.keys(ERA_WAR_FILES).map((p) => p.replace(/^(\.\.\/)+/, "src/"));
    const all = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? all(join(dir, f)) : [join(dir, f)]));
    expect(listed.sort()).toEqual(all("src/assets/models/erawar").sort());
  }, 60_000);
  it("the build inlines models packed", async () => {
    const mod = (await import("../src/assets/models/erawar/terrain.glb?inline")) as { default: string };
    expect(mod.default.startsWith(`data:${PACKED_MIME};base64,`)).toBe(true);
    expect(unpack(mod.default).length).toBe(readFileSync("src/assets/models/erawar/terrain.glb").length);
  });
  it("a model beside the page is a packed data URL in dev and tests (vite build makes it a file)", async () => {
    const mod = (await import("../src/assets/models/erawar/terrain.glb?separate")) as { default: string };
    expect(mod.default.startsWith(`data:${PACKED_MIME};base64,`)).toBe(true);
    expect(Buffer.from(unpack(mod.default)).equals(readFileSync("src/assets/models/erawar/terrain.glb"))).toBe(true);
  });
});
