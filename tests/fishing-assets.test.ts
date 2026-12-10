import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { unpack } from "../src/engine/packed";
import { CATCH_FILES, FISHING_FILES, readCatch } from "../src/games/fishing/catches";
import { KINDS } from "../src/games/fishing/sim";

const all = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? all(join(dir, f)) : [join(dir, f)]));

describe("낚시's catches made in Blender (tools/blender/fishing)", () => {
  it("every file under the catches' folder is on the preload list, and only those", () => {
    const listed = Object.keys(FISHING_FILES).map((p) => p.replace(/^(\.\.\/)+/, "src/"));
    expect(listed.sort()).toEqual(all("src/assets/models/fishing").sort());
  });
  it("every fish has its shape, a light copy and its three pictures; junk and the small creatures keep their own", () => {
    const files = all("src/assets/models/fishing").map((f) => f.split("/").pop());
    for (const [kind, key] of Object.entries(CATCH_FILES)) {
      expect(KINDS[Number(kind)].junk, key).toBeFalsy();
      for (const f of [`${key}.glb`, `${key}l.glb`, `${key}.webp`, `${key}_n.webp`, `${key}_m.webp`]) expect(files, f).toContain(f);
    }
    expect(Object.keys(CATCH_FILES).length).toBe(16);
  });
  it("each shape reads back: a body and its fins, bent by eight joints along it, its picture its own", () => {
    for (const key of Object.values(CATCH_FILES))
      for (const light of [false, true]) {
        const data = new Uint8Array(readFileSync(`src/assets/models/fishing/${key}${light ? "l" : ""}.glb`)),
          { parts, joints, picture } = readCatch(unpack(`data:model/gltf-binary;base64,${Buffer.from(data).toString("base64")}`));
        expect(picture).toBe(key);
        expect(parts.map((p) => p.name)).toEqual(["body", "fin"]);
        expect(joints.length).toBe(8);
        for (const p of parts) {
          const n = p.position.length / 3;
          expect(p.uv.length).toBe(n * 2);
          expect(Math.max(...p.joints)).toBeLessThan(8);
          expect(Math.max(...p.index)).toBeLessThan(n);
          // The mouth at the origin, the body behind it along -x, about as long as the old fish were.
          let lo = Infinity;
          for (let i = 0; i < n; i++) lo = Math.min(lo, p.position[i * 3]);
          expect(lo).toBeLessThan(-0.5);
          expect(lo).toBeGreaterThan(-1.6);
        }
        const tris = parts.reduce((a, p) => a + p.index.length / 3, 0);
        if (light) expect(tris).toBeLessThan(8000);
        else expect(tris).toBeGreaterThan(20000);
      }
  });
});
