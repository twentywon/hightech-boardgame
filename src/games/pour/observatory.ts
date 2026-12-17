import * as T from "three";
import { Miniature, paint, seeded, type Owner } from "../../engine/miniatures";

export function observatory(scene: T.Scene, own: Owner, xs: number[]) {
  const m = new Miniature(own),
    rnd = seeded(48);
  const gold = "#d09d56",
    brass = "#976342",
    trim = "#ffce87",
    ink = "#142337";
  const dome = paint(own, 2048, 1024, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.55, h * 0.5, 0, w * 0.5, h * 0.6, w * 0.46);
    g.addColorStop(0, "#16596e");
    g.addColorStop(0.41, "#16365c");
    g.addColorStop(0.72, "#201f4a");
    g.addColorStop(1, "#080e26");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        r = rnd() ** 3 * 2 + 0.4;
      c.fillStyle = i % 4 ? "#e3f6ffac" : "#ffdaa9";
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
      if (i % 35 === 0) {
        c.fillRect(x - 6, y - 0.6, 12, 1.2);
        c.fillRect(x - 0.6, y - 8, 1.2, 16);
      }
    }
    c.translate(w * 0.5, h * 0.57);
    for (let j = 0; j < 4; j++) {
      c.strokeStyle = "#efbf7950";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 235 + 85 * j, 0, 7);
      c.stroke();
    }
    for (let j = 0; j < 120; j++) {
      c.rotate(Math.PI / 60);
      c.fillStyle = "#f3cb8899";
      c.fillRect(0, 416, 1.8, j % 5 ? 7 : 18);
    }
  });
  const sky = new T.Mesh(own(new T.PlaneGeometry(34, 17)), own(new T.MeshBasicMaterial({ map: dome })));
  sky.position.set(0, 4.5, -5.7);
  scene.add(sky);
  m.box("#212341", 0, -0.36, 0, 36, 0.68, 8, 0.14);
  m.box("#422947", 0, -1.7, 0, 36, 2.4, 7.6);
  for (const y of [-0.11, -0.52]) m.box(gold, 0, y, 4, 36, 0.05, 0.07);
  for (let i = -18; i <= 18; i++) m.rod(brass, [i * 1.1, -0.01, -3.6], [i * 1.1, -0.01, 3.6], 0.012);
  for (const x of xs) {
    m.shape(new T.CylinderGeometry(1.36, 1.44, 0.06, 56), ink, x, -0.03, 0);
    for (const r of [1.04, 1.34]) m.ring(gold, x, 0.01, 0, r, 0.03, true);
    m.ring("#64fded", x, 0.021, 0, 1.105, 0.018, true, true);
  }
  for (const s of [-1, 1]) {
    const x = s * (xs.at(-1)! + 2.6);
    m.box("#392744", x + s * 2.5, 4.7, -4.35, 5.05, 14, 0.9, 0.2);
    for (let i = 0; i < 3; i++) {
      m.box("#683f43", x + s * 2.25, 1.7 + i * 2.1, -3.95, 5, 0.35, 2, 0.09);
      m.box(gold, x + s * 2.25, 1.76 + i * 2.1, -2.91, 5, 0.035, 0.08);
      for (let j = 0; j < 4; j++) {
        const px = x + s * (0.4 + j * 1.1),
          y = 2.46 + i * 2.1;
        const col = ["#5891cb", "#d25d92", "#3da995", "#cb7851"][(j + i) % 4];
        m.oval(col, px, y, -3.35, 0.43, 0.56, 0.43);
        m.box(col, px, y + 0.57, -3.35, 0.34, 0.6, 0.34, 0.11);
        m.box(gold, px, y + 0.91, -3.35, 0.39, 0.2, 0.38, 0.04);
        m.oval("#fff4c7", px - 0.14, y + 0.18, -2.95, 0.07, 0.12, 0.04);
      }
    }
    m.box(brass, x, 4, -3.5, 0.2, 11, 0.29, 0.04);
    m.box(gold, x, 4, -3.31, 0.04, 11, 0.05);
    m.rod(gold, [s * 5.35, 10, -3], [s * 5.35, 7.02, -3], 0.028);
    m.ring(trim, s * 5.35, 6.64, -3, 0.45, 0.031);
    m.star("#ffe2a1", s * 5.35, 6.64, -3, 0.32, 0.18);
    for (let i = 0; i < 5; i++) {
      const px = x - s * 0.42 + s * 0.26 * i,
        h = 0.45 + rnd() * 0.9;
      m.shape(
        new T.OctahedronGeometry(0.39).scale(0.74, h * 1.45, 0.74).rotateZ((2 - i) * 0.19 * s),
        "#9187e1",
        px,
        0.45,
        -1.36 + 0.5 * rnd(),
      );
    }
  }
  m.build(scene);
}
