import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readBaked } from "../src/engine/baked-model";
import { LIMBS } from "../src/games/claw/sim";

/** Every file under a models folder, as the globs name them. */
const all = (dir: string) => readdirSync(dir).map((f) => join(dir, f));
const listed = (files: Record<string, string>) => Object.keys(files).map((p) => p.replace(/^(\.\.\/)+/, "src/"));
const model = (path: string) => readBaked(new Uint8Array(readFileSync(path)));

describe("the models Blender made for 고양이 가두기 and 인형뽑기 (tools/blender/trapcat, tools/blender/claw)", () => {
  it("every file beside the page is on the game's preload list", async () => {
    const { TRAP_CAT_FILES } = await import("../src/games/trapcat/config");
    const { CLAW_FILES } = await import("../src/games/claw/config");
    expect(listed(TRAP_CAT_FILES).sort()).toEqual(all("src/assets/models/trapcat").sort());
    expect(listed(CLAW_FILES).sort()).toEqual(all("src/assets/models/claw").sort());
    const { clawFiles } = await import("../src/games/claw/model");
    for (const rich of [false, true]) {
      const selected = new Set(clawFiles(rich));
      for (const [path, url] of Object.entries(CLAW_FILES)) {
        const file = path.split("/").pop()!;
        const needed = file.endsWith(".webp") ? rich || !file.includes("_n") : file.startsWith("toyl") === !rich;
        expect(selected.has(url), file).toBe(needed);
      }
    }
  }, 60_000);
  it("the cat has its parts and the joints its view moves, each vertex on two of them", () => {
    for (const name of ["cat.glb", "catl.glb"]) {
      const cat = model(`src/assets/models/trapcat/${name}`);
      expect(cat.parts.map((p) => p.name).sort()).toEqual(["eye", "tex:cat", "whisker"]);
      for (const bone of ["root", "torso", "chest", "head", "eyes", "ear0", "ear1", "leg0", "leg1", "leg2", "leg3", ...Array.from({ length: 7 }, (_, k) => `tail${k}`)]) {
        expect(cat.bones, bone).toContain(bone);
        if (bone !== "root" && bone !== "torso") expect(cat.joints[bone], bone).toHaveLength(3);
      }
      for (const part of cat.parts) {
        expect(Math.max(...part.joints)).toBeLessThan(cat.bones.length);
        expect(part.index.length % 3).toBe(0);
      }
    }
    // The lighter copy is lighter.
    const full = model("src/assets/models/trapcat/cat.glb"),
      light = model("src/assets/models/trapcat/catl.glb");
    expect(light.parts[0].index.length).toBeLessThan(full.parts[0].index.length / 2);
  });
  it("each toy has its body, its buttons and the limbs its physics swings, each hanging from its joint as long as the physics has it", () => {
    for (let kind = 0; kind < LIMBS.length; kind++)
      for (const name of [`toy${kind}.glb`, `toyl${kind}.glb`]) {
        const toy = model(`src/assets/models/claw/${name}`),
          names = toy.parts.map((p) => p.name);
        expect(toy.extras.kind).toBe(kind);
        expect(names).toContain("body");
        LIMBS[kind].forEach((spec, i) => {
          const limb = toy.parts.find((p) => p.name === `limb${i}`)!;
          expect(limb, `${name} limb${i}`).toBeTruthy();
          let low = Infinity,
            high = -Infinity;
          for (let v = 1; v < limb.position.length; v += 3) {
            low = Math.min(low, limb.position[v]);
            high = Math.max(high, limb.position[v]);
          }
          // From about its joint down to about its tip (a foot or a fluke may reach a little past it).
          expect(high, `${name} limb${i} top`).toBeLessThan(0.08);
          expect(low, `${name} limb${i} tip`).toBeLessThan(-spec.long * 0.85);
          expect(low, `${name} limb${i} tip`).toBeGreaterThan(-spec.long - 0.3);
        });
        // The body is about the unit ball the physics takes it for.
        const body = toy.parts.find((p) => p.name === "body")!;
        let far = 0;
        for (let v = 0; v < body.position.length; v += 3) far = Math.max(far, Math.hypot(body.position[v], body.position[v + 1], body.position[v + 2]));
        expect(far).toBeGreaterThan(0.9);
        expect(far).toBeLessThan(1.9);
      }
  });
});
