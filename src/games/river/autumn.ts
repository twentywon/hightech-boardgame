import * as T from "three";
import { Miniature, seeded, type Owner } from "../../engine/miniatures";

export function ferry(scene: T.Scene, boat: T.Group, own: Owner) {
  const m = new Miniature(own),
    rand = seeded(831),
    wood = "#673931",
    bronze = "#c68a43";
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = side * 3.1,
        z = end * 1.12;
      m.box(wood, x, 0.29, z, 0.18, 0.66, 0.18);
      m.box(bronze, x, 0.54, z, 0.36, 0.07, 0.36);
      m.box("#ffdf80", x, 0.76, z, 0.3, 0.38, 0.3, 0, 0, true);
      for (const i of [-1, 1]) for (const j of [-1, 1]) m.box(wood, x + 0.147 * i, 0.76, z + 0.147 * j, 0.035, 0.4, 0.035);
      m.box("#aa4328", x, 0.99, z, 0.52, 0.07, 0.52);
      m.shape(new T.ConeGeometry(0.36, 0.22, 4).rotateY(Math.PI / 4), "#453541", x, 1.13, z);
      m.oval(bronze, x, 1.28, z, 0.07);
      // Driftwood fences along the edge of the orchard, clear of the boarding points.
      for (let i = 0; i < 7; i++) {
        const u = side * (3.7 + i * 0.86),
          v = end * (4.45 + 0.26 * Math.sin(i * 0.86));
        m.box(wood, u, 0.32, v, 0.17, 0.77, 0.17);
        m.box(bronze, u, 0.69, v, 0.2, 0.07, 0.2);
        if (i)
          for (const h of [0.2, 0.49])
            m.rod("#965137", [u, h, v], [u - side * 0.86, h, end * (4.45 + 0.26 * Math.sin((i - 1) * 0.86))], 0.055);
        for (let j = 0; j < 4; j++) {
          const r = 0.26 + rand() * 0.35;
          m.shape(
            new T.IcosahedronGeometry(r).scale(1, 0.82, 0.9),
            ["#d05325", "#f89c22", "#ae2824", "#8a722e"][j],
            u + rand() - 0.5,
            r * 0.43,
            v + end * (0.31 + rand() * 0.45),
          );
        }
      }
    }
    for (let i = 0; i < 64; i++) {
      const z = (i % 2 ? 1 : -1) * (1.36 + rand() * 6.5),
        x = side * (2.74 + rand() * 0.46),
        r = 0.09 + rand() * 0.27;
      m.shape(
        new T.DodecahedronGeometry(r).scale(1, 0.67, 1.2).rotateY(rand() * 6),
        ["#74625b", "#a2715d", "#bd9c7b", "#645157"][i % 4],
        x,
        -0.06,
        z,
      );
    }
    // Maples arch out from the corners.
    for (const [x, z, h] of [
      [4.9, -5.65, 1.2],
      [7.85, -4.98, 1.48],
      [6.6, 5.83, 1.27],
      [9, 2.7, 1.37],
    ]) {
      m.rod(wood, [side * x, 0, z], [side * (x - 0.21), h, z], 0.18);
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4,
          r = 0.7 + rand() * 0.48,
          u = side * (x - 0.25 + Math.cos(a) * r),
          v = z + Math.sin(a) * 0.86;
        m.rod(wood, [side * (x - 0.2), h * 0.61, z], [u, h * 1.4, v], 0.084);
        for (let k = 0; k < 3; k++)
          m.shape(
            new T.IcosahedronGeometry(0.97 - k * 0.11, 1).scale(1, 0.7, 1).rotateY(a),
            (j % 2 ? ["#a63123", "#eb5720", "#ff9523"] : ["#a22328", "#cc3524", "#ee5422"])[k],
            u + rand() * 0.28,
            h * 1.35 + k * 0.28,
            v,
          );
      }
    }
  }
  m.build(scene, true);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 20; i++) {
      const point = (j: number): [number, number, number] => {
        const a = (j * Math.PI) / 20;
        return [s * Math.sin(a) * (1 - 0.45 * Math.cos(a) ** 2) * 1.1, 0.043, Math.cos(a) * 2.3];
      };
      m.rod(i % 5 === 0 ? bronze : "#912616", point(i), point(i + 1), 0.045);
    }
    m.box("#de6736", 0, 0.012, s * 1.5, 1.31, 0.053, 0.26);
    for (const d of [-1, 1]) m.box(bronze, d * 0.44, 0.049, s * 1.5, 0.073, 0.023, 0.26);
    for (let i = 0; i < 3; i++) m.ring("#f3c57e", 0, 0.03 + 0.052 * i, s * 1.92, 0.18, 0.031, true);
  }
  m.build(boat, true);

  const leaf = new T.Shape();
  leaf.moveTo(0, 0.93);
  for (const [x, y] of [
    [0.17, 0.44],
    [0.56, 0.59],
    [0.4, 0.12],
    [0.87, 0.27],
    [0.71, 0.02],
    [0.94, -0.12],
    [0.29, -0.42],
    [0.39, -0.61],
    [0, -0.54],
    [-0.39, -0.61],
    [-0.29, -0.42],
    [-0.94, -0.12],
    [-0.71, 0.02],
    [-0.87, 0.27],
    [-0.4, 0.12],
    [-0.56, 0.59],
    [-0.17, 0.44],
  ])
    leaf.lineTo(x, y);
  leaf.closePath();
  const drift = own(
    new T.InstancedMesh(own(new T.ShapeGeometry(leaf)), own(new T.MeshLambertMaterial({ side: T.DoubleSide })), 56),
  );
  const drops = own(
    new T.InstancedMesh(own(new T.IcosahedronGeometry(1)), own(new T.MeshBasicMaterial({ color: "#cbffff" })), 32),
  );
  const pivot = new T.Object3D();
  for (let i = 0; i < drift.count; i++) drift.setColorAt(i, new T.Color(["#ffb526", "#ce3e19", "#f88312", "#ec3225"][i % 4]));
  drift.frustumCulled = drops.frustumCulled = false;
  drops.visible = false;
  scene.add(drift, drops);
  function wind(t: number) {
    for (let i = 0; i < drift.count; i++) {
      const afloat = i < 22,
        phase = i * 5.53 + t * 0.9;
      const x = afloat
        ? Math.sin(i * 3.92) * 2.02 + 0.13 * Math.sin(phase)
        : (i % 2 ? 1 : -1) * (3.85 + Math.sin(i * i) * 2.7 + 0.6 * Math.sin(phase));
      const y = afloat ? -0.146 : 4.6 - ((i * 2.7 + t * 0.62) % 4.6);
      const z = afloat ? (((13 * i) / 22 + t * 0.49) % 13) - 6.5 : 5.8 * Math.cos(i * 32) + Math.sin(phase) * 0.6;
      pivot.position.set(x, y, z);
      pivot.rotation.set(-Math.PI / 2 + (afloat ? 0.1 : 0.84) * Math.sin(phase), 0, phase);
      pivot.scale.setScalar((0.11 + (i % 4) * 0.018) * (afloat ? 1 : Math.min(1, y * 4, (4.6 - y) * 3)));
      pivot.updateMatrix();
      drift.setMatrixAt(i, pivot.matrix);
    }
    drift.instanceMatrix.needsUpdate = true;
  }
  wind(0);
  return {
    wind,
    splash(p: number, dir: number) {
      drops.visible = p > 0 && p < 1;
      if (!drops.visible) return;
      for (let i = 0; i < drops.count; i++) {
        const u = (p * 3 + i * 0.096) % 1,
          a = i * 10.51,
          r = Math.sin(Math.PI * u);
        pivot.position.set(
          boat.position.x + dir * (0.57 + u * 0.63) + 0.2 * Math.sin(a),
          -0.18 + r * (0.23 + 0.18 * Math.cos(a)),
          boat.position.z + (i % 2 ? 1 : -1) * (1.4 + u * 0.53),
        );
        pivot.scale.setScalar(0.055 * r * Math.min(1, p * 6, (1 - p) * 6));
        pivot.scale.y *= 1.7;
        pivot.updateMatrix();
        drops.setMatrixAt(i, pivot.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
