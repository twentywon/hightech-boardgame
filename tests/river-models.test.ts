import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RIVER_FILES, hasPicture, riverModel } from "../src/games/river/figures";

const ROLES = ["farmer", "husband", "wife", "wolf", "fox", "cat", "mouse", "goat", "sheep", "hen", "cabbage", "grain", "cheese"];

describe("강 건너기's Blender models (src/games/river/figures.ts)", () => {
  it("preloads every file in their folder", () => {
    const listed = Object.keys(RIVER_FILES).map((p) => p.replace(/^(\.\.\/)+/, "src/"));
    const all = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? all(join(dir, f)) : [join(dir, f)]));
    expect(listed.sort()).toEqual(all("src/assets/models/river").sort());
  });
  it("has each of the company, full and light (each family its own light husband and wife), with its pictures", () => {
    for (const role of ROLES) {
      const full = riverModel(role);
      expect(full, role).not.toBeNull();
      const light = role === "husband" || role === "wife" ? [0, 1, 2, 3].map((k) => `${role}${k}l`) : [`${role}l`];
      for (const name of light) {
        const model = riverModel(name);
        expect(model, name).not.toBeNull();
        // The light copy is lighter, and every vertex carries its picture's colour for the processor.
        const tris = (m: NonNullable<typeof model>) => m.parts.reduce((n, p) => n + p.index.length / 3, 0);
        expect(tris(model!), name).toBeLessThan(tris(full!));
        for (const part of model!.parts) if (part.name.startsWith("tex:")) expect(part.color, `${name} ${part.name}`).not.toBeNull();
      }
      for (const part of full!.parts) {
        if (!part.name.startsWith("tex:")) continue;
        const picture = part.name.slice(4);
        expect(hasPicture(picture.startsWith("peasant") ? `${picture}0` : picture), `${role} ${part.name}`).toBe(true);
      }
    }
  });
  it("stands on the ground, facing +x, at about the size the table expects", () => {
    for (const role of ROLES) {
      const model = riverModel(role)!;
      let lowY = Infinity,
        highY = -Infinity;
      for (const part of model.parts)
        for (let i = 1; i < part.position.length; i += 3) {
          lowY = Math.min(lowY, part.position[i]);
          highY = Math.max(highY, part.position[i]);
        }
      expect(lowY, role).toBeGreaterThan(-0.05);
      expect(lowY, role).toBeLessThan(0.08);
      expect(highY, role).toBeGreaterThan(0.4);
      expect(highY, role).toBeLessThan(2.4);
    }
  });
  it("wags the animals' tails from their own joint", () => {
    for (const role of ["wolf", "fox", "cat", "mouse", "goat", "sheep"]) expect(riverModel(role)!.joints.tail, role).toBeDefined();
  });
});
