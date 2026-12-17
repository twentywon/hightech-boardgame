import * as T from "three";
import { Miniature, litWall, paint, type Owner } from "../../engine/miniatures";

// Leave space beside each game's cabinet and keep the neighbouring screens below its marquee.
const rooms = {
  whack: { side: 7.1, back: 3.8, scale: 1.33 },
  claw: { side: 5.72, back: 3.4, scale: 1.14 },
  basketball: { side: 4.2, back: 4.65, scale: 0.95 },
};

/** A dim arcade with two upright machines, a low wall light and a check carpet. */
export function stage(scene: T.Scene, own: Owner, ground: number, kind: keyof typeof rooms) {
  const { side, back, scale } = rooms[kind];
  const depth = back + 2.6 * scale;
  litWall(scene, own, ground + 3 * scale, -depth, 40 * scale, "#394c70", "#10182e");
  const floor = paint(own, 768, 768, (g, w, h) => {
    const tile = w / 28;
    for (let i = 0; i < 28; i++) {
      for (let j = 0; j < 28; j++) {
        g.fillStyle = (i + j) % 2 ? "#28344e" : "#243049";
        g.fillRect(i * tile, j * tile, tile + 1, tile + 1);
      }
    }
    // Contact shadows remain visible on devices without shadow maps.
    const shadow = (x: number, z: number, radius: number) => {
      const cx = w / 2 + x * tile, cy = h / 2 + z * tile;
      const shade = g.createRadialGradient(cx, cy, 0, cx, cy, radius * tile);
      shade.addColorStop(0.45, "#070c21bb");
      shade.addColorStop(1, "#070c2100");
      g.fillStyle = shade;
      g.fillRect(0, 0, w, h);
    };
    shadow(0, 0, kind === "whack" ? 5.7 : 4.1);
    for (const s of [-1, 1]) shadow(s * side / scale, -back / scale, 2);
  });
  const size = 28 * scale;
  const base = new T.Mesh(own(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2)), own(new T.MeshLambertMaterial({ map: floor })));
  base.position.y = ground - 0.008;
  base.receiveShadow = true;
  scene.add(base);

  const m = new Miniature(own);
  m.box("#18233f", 0, ground + scale, -depth + 0.04, 40 * scale, scale * 2, 0.08);
  m.box("#578aa7", 0, ground + 2 * scale, -depth + 0.1, 40 * scale, 0.055, 0.05, 0, 0, true);
  m.build(scene);
  for (const s of [-1, 1]) {
    const body = "#18203a", trim = s < 0 ? "#477a93" : "#806394";
    m.box(body, 0, 1.05, 0, 2, 2.1, 1.52, 0.1);
    m.box("#263051", 0, 3, -0.19, 2, 2.05, 1.18, 0.1);
    m.box(body, 0, 3.97, 0, 2.12, 0.54, 1.6, 0.09);
    m.box(trim, 0, 3.97, 0.8, 1.86, 0.28, 0.025, 0.012, 0, true);
    m.box("#0d152c", 0, 2.97, 0.41, 1.73, 1.38, 0.19, 0.085);
    m.box("#263e5b", 0, 2.97, 0.5, 1.46, 1.13, 0.065, 0.03, 0, true);
    m.star(trim, 0, 2.97, 0.54, 0.28);
    m.box(trim, 0, 2, 0.47, 2.04, 0.18, 1.06, 0.05);
    m.rod(body, [-0.55, 2, 0.71], [-0.55, 2.36, 0.71], 0.04);
    m.oval("#b26068", -0.55, 2.38, 0.71, 0.105);
    for (const x of [0.25, 0.55]) m.oval("#e0aa73", x, 2.1, 0.71, 0.11, 0.055, 0.11);
    m.box("#0e1329", 0, 1.18, 0.78, 0.53, 0.63, 0.09, 0.025);
    m.box(trim, 0, 1.27, 0.84, 0.21, 0.06, 0.03);
    const neighbour = m.build(scene);
    neighbour.position.set(s * side, ground, -back);
    neighbour.rotation.y = -s * 0.25;
    neighbour.scale.setScalar(scale);
  }
}
