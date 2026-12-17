import * as T from "three";
import { Miniature, type Owner } from "../../engine/miniatures";
import type { Claw } from "./sim";

export function orbit(scene: T.Scene, hub: T.Group, own: Owner) {
  const m = new Miniature(own);
  const gold = "#ffdc76",
    pink = "#ff76bd",
    cyan = "#72f6ff",
    navy = "#2c225d";
  // Scalloped roof, illuminated uprights and a pair of sleeping ears.
  for (const s of [-1, 1]) {
    m.box(navy, s * 2.66, 1.05, 2.08, 0.31, 7.18, 0.26, 0.115);
    m.box(cyan, s * 2.66, 1.98, 2.22, 0.075, 4.18, 0.026, 0.012, 0, true);
    m.box(pink, s * 2.66, -1.68, 2.22, 0.075, 1.32, 0.026, 0.01, 0, true);
    for (let j = 0; j < 3; j++) m.box(gold, s * 2.66, -0.67 - j * 0.11, 2.22, 0.26, 0.052, 0.03, 0.01, 0, true);
    m.oval("#a98df1", s * 1.96, 4.62, 1.99, 0.42, 0.52, 0.32, -s * 0.3);
    m.oval("#ff9ce0", s * 1.96, 4.68, 2.22, 0.29, 0.34, 0.16, -s * 0.3);
    m.star(gold, s * 1.83, 4.44, 2.29, 0.223, -s * 0.15);
    m.star(cyan, s * 1.37, 4.33, 2.29, 0.11, s * 0.24);
    m.oval("#decaff", s * 2.51, 4.44, 2.16, 0.31, 0.31, 0.23);
    for (let j = 0; j < 6; j++) m.oval(j % 2 ? "#8ae5ff" : "#feabdc", s * (0.24 + j * 0.46), 4.02, 2.09, 0.32, 0.18, 0.115);
    m.box("#8757b8", s * 1.67, -1.59, 2.105, 1.49, 0.65, 0.08, 0.12);
    for (let j = 0; j < 3; j++) m.star(j === 1 ? cyan : gold, s * (1.22 + j * 0.45), -1.59, 2.16, j === 1 ? 0.2 : 0.13, j * 0.1);
  }
  m.box("#725ad9", 0, 4.69, 0.02, 5.3, 0.16, 4.2, 0.075);
  m.box(cyan, 0, 4.75, 2.19, 4.73, 0.06, 0.035, 0.014, 0, true);
  m.box(navy, 0, -2.41, 0, 5.45, 0.35, 4.37, 0.105);
  m.box(pink, 0, -2.29, 2.2, 5.11, 0.048, 0.04, 0, 0, true);
  m.box("#f793d2", 0, -1.57, 2.14, 1.61, 0.92, 0.15, 0.16);
  m.box(navy, 0, -1.57, 2.23, 1.43, 0.71, 0.08, 0.105);
  for (const s of [-1, 1]) {
    m.oval(cyan, s * 0.29, -1.51, 2.295, 0.059, 0.11, 0.04, 0, true);
    m.oval(pink, s * 0.44, -1.68, 2.29, 0.085, 0.036, 0.02, 0, true);
  }
  m.shape(new T.TorusGeometry(0.11, 0.023, 7, 18, Math.PI).rotateZ(Math.PI), gold, 0, -1.58, 2.29, true);
  m.build(scene);
  m.ring(cyan, 0, 0.012, 0, 0.183, 0.022, true, true);
  m.ring(pink, 0, -0.114, 0, 0.201, 0.025, true, true);
  m.oval(navy, 0, 0.127, 0, 0.15, 0.115, 0.15);
  for (const s of [-1, 1]) m.oval(gold, s * 0.061, 0.071, 0.165, 0.021, 0.033, 0.019, 0, true);
  m.build(hub);
  const planets = [-1, 1].map((s) => {
    m.oval(s > 0 ? "#ffb353" : "#57c9fa", 0, 0, 0, 0.74);
    m.ring(s > 0 ? "#ffdebd" : "#ffc4f4", 0, 0, 0, 1.1, 0.065, true, true);
    m.ring(s > 0 ? "#ff74bc" : "#65edff", 0, 0, 0, 1.29, 0.023, true, true);
    for (let i = 0; i < 5; i++)
      m.star(i % 2 ? gold : cyan, 1.61 * Math.cos(i * 1.33), 1.68 * Math.sin(i * 1.33), -0.3, 0.09 + 0.038 * i, i);
    const planet = m.build(scene);
    planet.rotation.z = s * 0.4;
    planet.position.set(s * 5.11, 3, -2.15);
    return planet;
  });
  const jewels = Array.from({ length: 9 }, (_, j) => {
    m.star(j % 2 ? gold : cyan, 0, 0, 0, 0.096, j);
    return m.build(scene);
  });
  return (t: number, c: Claw, motion: boolean) => {
    const sec = motion ? t / 1000 : 0;
    planets.forEach((p, i) => {
      p.position.y = 2.95 + 0.24 * Math.cos(sec * 0.89 + i * 2);
      p.rotation.x = 0.14 + 0.24 * Math.sin(sec * 0.68 + i);
    });
    jewels.forEach((spark, j) => {
      spark.visible = motion && c.holding !== null && (c.phase === "lift" || c.phase === "home");
      if (!spark.visible) return;
      const a = sec * 2.6 + j * 2.4;
      spark.position.set(
        hub.position.x + 0.61 * Math.cos(a),
        c.y - 0.36 + 0.49 * Math.sin(a * 1.4),
        hub.position.z + 0.63 * Math.sin(a),
      );
      spark.scale.setScalar(0.54 + 0.42 * Math.cos(sec * 7 + j));
      spark.rotation.z = a;
    });
  };
}
