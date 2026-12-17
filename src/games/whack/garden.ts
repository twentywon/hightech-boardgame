import * as T from "three";
import { Miniature, seeded, type Owner } from "../../engine/miniatures";
import { HOLES } from "./sim";

export function garden(scene: T.Scene, own: Owner) {
  const m = new Miniature(own),
    rand = seeded(53);
  function mushroom(x: number, y: number, z: number, r: number, c: string) {
    m.shape(new T.CylinderGeometry(0.3 * r, 0.48 * r, 1.36 * r, 12), "#ffe6b9", x, y + 0.66 * r, z);
    m.oval("#ffe2bb", x, y + 1.33 * r, z, 0.98 * r, 0.21 * r, 0.98 * r);
    m.shape(new T.SphereGeometry(r, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1), c, x, y + 1.36 * r, z);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      m.oval("#ffffd7", x + 0.74 * r * Math.cos(a), y + 1.93 * r, z + 0.74 * r * Math.sin(a), 0.14 * r, 0.11 * r, 0.14 * r);
    }
    m.oval("#fffbea", x, y + 2.2 * r, z, 0.19 * r, 0.057 * r, 0.19 * r);
  }
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 33; i++) {
      const x = sign * (5.35 + rand() * 5),
        z = rand() * 15 - 8,
        r = 0.4 + rand() * 1.15;
      m.shape(
        new T.IcosahedronGeometry(r, 1).scale(1, 0.94, 1.1),
        ["#246149", "#437b34", "#4eaa55", "#17625a"][i % 4],
        x,
        -2.83 + rand(),
        z,
      );
    }
    for (const [x, z, r] of [
      [6.95, -3.88, 1.42],
      [5.87, -2.89, 0.72],
      [6.21, 1.36, 0.98],
      [7.91, 2.2, 0.68],
      [5.46, 4.03, 0.49],
      [4.91, -6.21, 1.75],
    ]) {
      mushroom(x * sign, -1.95, z, r, r > 1 ? "#de4238" : "#f68a2c");
    }
    for (let i = 0; i < 8; i++) {
      const x = sign * (6 + rand() * 3.4),
        z = rand() * 12 - 7;
      for (let j = 0; j < 6; j++) {
        const t = (j * Math.PI) / 3;
        m.oval("#fff8b9", x + 0.22 * Math.cos(t), -0.62, z + 0.22 * Math.sin(t), 0.17, 0.09, 0.17);
      }
      m.oval("#ffae22", x, -0.54, z, 0.17);
    }
    for (let i = 0; i < 5; i++) {
      const x = sign * (4.36 - i * 0.42);
      m.oval(i % 2 ? "#63ad49" : "#3a8638", x, 3.91 - 0.17 * Math.sin(i * 0.9), -4.04, 0.38, 0.22, 0.28, i * 0.85);
    }
    mushroom(sign * 4.25, 3.88, -4.2, 0.38, "#ed4d2b");
    for (let j = 0; j < 7; j++) m.box("#b87437", sign * 4.39, 0.071, j - 3, 0.23, 0.21, 0.95, 0.05);
    m.box("#ba7432", 0, 0.035, sign * 3.53, 8.95, 0.19, 0.23, 0.08);
    for (let k = 0; k < 4; k++) {
      const z = sign > 0 ? 2.42 : -2.48;
      m.oval(k % 2 ? "#3f871e" : "#82c538", sign * (3.5 + 0.18 * k), 0.08, z + Math.sin(k) * 0.32, 0.22, 0.14, 0.31, k);
    }
    mushroom(sign * 3.87, 0.01, 2.93, 0.29, "#f44727");
    mushroom(sign * 3.39, 0.01, -2.68, 0.32, "#fe8c2e");
  }
  for (const [x, z] of HOLES)
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      m.oval(j % 2 ? "#ad5a2b" : "#ba703b", x + 0.82 * Math.sin(a), 0.035, z + 0.82 * Math.cos(a), 0.245, 0.123, 0.245);
    }
  m.build(scene, true);
  const bugs = own(
    new T.InstancedMesh(own(new T.IcosahedronGeometry(1)), own(new T.MeshBasicMaterial({ color: "#feff93" })), 48),
  );
  const o = new T.Object3D();
  bugs.frustumCulled = false;
  scene.add(bugs);
  return (ms: number) => {
    for (let i = 0; i < bugs.count; i++) {
      const p = ms / 850 + i;
      o.position.set(
        (i % 2 ? 1 : -1) * (5.87 + Math.sin(i * 6.9) * 0.84 + 0.44 * Math.cos(p)),
        Math.sin(i * 4.54) + 1 + 0.6 * Math.cos(p),
        Math.sin(i * 73) * 4.5 + 0.52 * Math.sin(p),
      );
      o.scale.setScalar(0.047 * (1 + Math.sin(p * 1.7)));
      o.updateMatrix();
      bugs.setMatrixAt(i, o.matrix);
    }
    bugs.instanceMatrix.needsUpdate = true;
  };
}
