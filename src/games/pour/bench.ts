import * as T from "three";
import { Miniature, litWall, type Owner } from "../../engine/miniatures";

/** A tiled laboratory wall with a clear workspace between the two shelves. */
export function bench(scene: T.Scene, own: Owner, xs: number[]) {
  litWall(scene, own, 4.4, -5.7, 40, "#537d89", "#203e52");
  const m = new Miniature(own);
  const steel = "#7499a5", glass = "#a8c8ce", trim = "#476477";
  for (let i = -9; i <= 9; i++) m.box("#456779", i * 2.2, 5, -5.68, 0.018, 12, 0.012, 0, 0, true);
  for (let y = 0.75; y < 11; y += 1.55) m.box("#456779", 0, y, -5.66, 40, 0.018, 0.012, 0, 0, true);

  // A separate group lets the shelf height follow the puzzle's tallest vessel.
  const rack = new Miniature(own);
  const x = xs.length === 4 ? 7.43 : 6.58, z = -4.9;
  for (const side of [-x, x]) {
    rack.box(trim, side, -0.12, z, 2.94, 0.24, 1.26, 0.06);
    rack.box(steel, side, -0.05, z + 0.64, 2.88, 0.09, 0.04);
    for (const offset of [-1.08, 1.08]) rack.box(trim, side + offset, -0.38, z - 0.34, 0.13, 0.48, 0.45, 0.04);
  }

  // Three samples and a simple metal stand.
  rack.box(steel, -x, 0.08, z, 2.22, 0.16, 0.68, 0.05);
  for (const dx of [-1, 1]) rack.box(steel, -x + dx, 0.5, z, 0.11, 0.95, 0.46, 0.03);
  rack.box(steel, -x, 0.96, z + 0.25, 2.17, 0.15, 0.12, 0.04);
  const cylinder = (c: string, cx: number, bottom: number, h: number, r: number, top = r) =>
    rack.shape(new T.CylinderGeometry(top, r, h, 20), c, cx, bottom + h / 2, z);
  ["#b98387", "#62baad", "#9a90bb"].forEach((color, i) => {
    const cx = -x + (i - 1) * 0.6, level = [0.84, 1.24, 0.67][i];
    rack.oval(color, cx, 0.37, z, 0.195);
    cylinder(color, cx, 0.37, level - 0.37, 0.195);
    cylinder(glass, cx, level, 1.66 - level, 0.195);
    cylinder(trim, cx, 1.66, 0.14, 0.23);
    rack.box("#c8e1e3", cx - 0.08, 1.1, z + 0.18, 0.026, 0.87, 0.016);
  });

  // Erlenmeyer flasks. Keep the muted reagents distinct from the bright blue water.
  for (const [offset, scale, tint] of [[-0.61, 0.79, "#8e9bc4"], [0.56, 1, "#6aafa8"]] as const) {
    const cx = x + offset;
    cylinder(tint, cx, 0, 0.6 * scale, 0.62 * scale, 0.41 * scale);
    cylinder(glass, cx, 0.6 * scale, 0.62 * scale, 0.41 * scale, 0.19 * scale);
    cylinder(glass, cx, 1.22 * scale, 0.56 * scale, 0.19 * scale);
    cylinder("#cbe4e5", cx, 1.78 * scale, 0.09 * scale, 0.25 * scale);
  }

  m.box("#314e61", 0, 0.19, -4.45, 36, 0.42, 0.19, 0.06);
  m.box("#9cdbdc", 0, 0.39, -4.32, 36, 0.036, 0.03, 0, 0, true);
  m.box("#72909e", 0, -0.36, 0, 36, 0.68, 9, 0.14);
  m.box("#314c60", 0, -1.7, 0, 36, 2.4, 8.6);
  for (const cx of xs) {
    m.shape(new T.CylinderGeometry(1.32, 1.4, 0.08, 56), "#1d3545", cx, -0.04, 0);
    m.ring("#b8dbdc", cx, 0.01, 0, 1.31, 0.025, true);
  }
  m.build(scene);
  return rack.build(scene);
}
