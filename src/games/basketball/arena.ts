import * as T from "three";
import { Miniature, type Owner } from "../../engine/miniatures";
import { BOARD, HOOP, LANE, READY, floorAt, type World } from "./sim";

/** Sample the actual flight, including ricochets, on the same clock as the
 * physics. A short tapered strip per airborne ball fades towards its tail. */
function trail(scene: T.Scene, own: Owner) {
  const count = 16,
    points = Array.from({ length: count }, () => new T.Vector3());
  const g = own(new T.BufferGeometry()),
    a = new T.Float32BufferAttribute(new Float32Array(count * 6), 3);
  const indices: number[] = [];
  for (let i = 2; i < count * 2; i++) indices.push(i - 2, i - 1, i);
  g.setAttribute("position", a);
  g.setIndex(indices);
  const mat = own(
    new T.MeshBasicMaterial({
      color: "#ffb746",
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    }),
  );
  const mesh = new T.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  return { points, mesh, a, used: 0 };
}

export function arena(scene: T.Scene, hoop: T.Group, own: Owner, balls: number) {
  const m = new Miniature(own),
    blue = "#64edff",
    amber = "#ff7835",
    rail = "#111833";
  const { half, back, roof } = LANE,
    lip = floorAt(READY.z);
  for (const s of [-1, 1]) {
    const x = s * (half + 0.068);
    for (const z of [back, 0.55]) {
      m.box(rail, x, 2.39, z, 0.123, 4.27, 0.13, 0.028);
      m.box(blue, x, 2.39, z + 0.073, 0.034, 4.19, 0.023, 0, 0, true);
      for (let j = 0; j < 3; j++) m.box(amber, x, 3.77 + 0.123 * j, z + 0.079, 0.147, 0.065, 0.025, 0, 0, true);
    }
    for (const y of [roof, 1.17]) m.box(y === roof ? blue : amber, x, y, -2.35, 0.064, 0.054, 5.81, 0, 0, true);
    m.box(amber, x, lip + 0.357, 1.02, 0.098, 0.04, 0.9, 0, 0, true);
    for (let k = 0; k < 4; k++) {
      m.box(blue, s * (1.16 - k * 0.172), lip + 0.11, 1.708, 0.051, 0.141, 0.015, 0, -s * 0.5, true);
    }
    // Floor-level advertising boards and banks of floodlights on the wings.
    const u = 4.34 * s;
    m.box(rail, u, 0.02, -5.98, 5.45, 1.54, 0.22, 0.08);
    for (const y of [-0.52, 0.64]) m.box(blue, u, y, -5.85, 5.4, 0.044, 0.024, 0, 0, true);
    for (let j = 0; j < 22; j++) {
      m.box(j % 4 < 2 ? blue : amber, u + (j - 11) * 0.224, 0.063, -5.84, 0.104, 0.75, 0.03, 0, -s * 0.37, true);
    }
    for (const y of [4.96, 5.52]) {
      m.box(rail, u, y, -5.77, 4.14, 0.47, 0.32, 0.08);
      for (let i = 0; i < 16; i++) m.box("#c5f3ff", u + (i - 7.5) * 0.244, y, -5.59, 0.19, 0.3, 0.042, 0.02, 0, true);
    }
  }
  m.box(blue, 0, roof, 0.63, 2.72, 0.043, 0.045, 0, 0, true);
  m.box("#ffbd49", 0, lip - 0.161, 1.474, 2.79, 0.046, 0.037, 0, 0, true);
  m.build(scene);
  const edge = own(new T.MeshBasicMaterial({ color: blue }));
  for (const s of [-1, 1]) {
    const strip = new T.Mesh(own(new T.BoxGeometry(BOARD.half * 2 + 0.06, 0.032, 0.021)), edge);
    strip.position.set(0, s === 1 ? BOARD.top + 0.035 : BOARD.bottom - 0.035, BOARD.z + 0.009);
    hoop.add(strip);
    const tube = new T.Mesh(own(new T.BoxGeometry(0.032, BOARD.top - BOARD.bottom + 0.098, 0.021)), edge);
    tube.position.set(s * (BOARD.half + 0.03), (BOARD.top + BOARD.bottom) * 0.5, BOARD.z + 0.009);
    hoop.add(tube);
    m.star(amber, s * 0.773, 3.48, BOARD.z + 0.024, 0.096, 0);
    for (let j = 0; j < 3; j++)
      m.box(blue, s * (0.56 + j * 0.114), 2.732, BOARD.z + 0.023, 0.063, 0.17, 0.021, 0, -s * 0.38, true);
  }
  m.build(hoop);
  const pulses = [blue, amber].map((color) => {
    const ring = new T.Mesh(
      own(new T.TorusGeometry(HOOP.r, 0.015, 7, 48).rotateX(Math.PI / 2)),
      own(new T.MeshBasicMaterial({ color, transparent: true, depthWrite: false })),
    );
    ring.visible = false;
    scene.add(ring);
    return ring;
  });
  const paths = Array.from({ length: balls }, () => trail(scene, own));
  let last = -1;
  return {
    sample(world: World) {
      if (world.time - last < 0.01 && world.time >= last) return;
      last = world.time;
      world.balls.forEach((b, k) => {
        const t = paths[k];
        if (b.phase !== "flight" || b.judged) {
          t.used = 0;
          return;
        }
        t.used = Math.min(t.used + 1, t.points.length);
        for (let i = t.used - 1; i > 0; i--) t.points[i].copy(t.points[i - 1]);
        t.points[0].set(b.x, b.y, b.z);
      });
    },
    pose(world: World, fire: boolean, motion: boolean) {
      const age = world.time - world.swish;
      edge.color.set(age < 0.43 && motion ? "#ffeb65" : fire ? amber : blue);
      pulses.forEach((ring, i) => {
        const p = (age - 0.09 * i) / 0.5;
        ring.visible = motion && p >= 0 && p < 1;
        if (!ring.visible) return;
        ring.position.set(world.hoopX, HOOP.y - 0.4 * p, HOOP.z);
        ring.scale.setScalar(1 + p * 1.96);
        ring.material.opacity = (1 - p) * 0.94;
      });
      paths.forEach((t, k) => {
        if (world.balls[k].phase !== "flight") t.used = 0;
        t.mesh.visible = motion && t.used > 1;
        if (!t.mesh.visible) return;
        t.mesh.material.color.set(fire ? "#ff6b21" : "#ffba56");
        for (let j = 0; j < t.points.length; j++) {
          const p = t.points[Math.min(j, t.used - 1)],
            r = (fire ? 0.115 : 0.065) * (1 - j / (t.points.length - 1));
          t.a.setXYZ(2 * j, p.x - r, p.y, p.z);
          t.a.setXYZ(2 * j + 1, p.x + r, p.y, p.z);
        }
        t.a.needsUpdate = true;
      });
    },
  };
}
