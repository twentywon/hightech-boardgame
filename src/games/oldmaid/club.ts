import * as T from "three";
import { Miniature, paint, seeded, type Owner } from "../../engine/miniatures";

/** A round table under the rafters of a mountain lodge at blue hour. */
export function lodge(scene: T.Scene, own: Owner) {
  const set = new Miniature(own),
    rng = seeded(134);
  const view = paint(own, 1536, 640, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1e2754");
    g.addColorStop(0.49, "#586ca2");
    g.addColorStop(0.72, "#f9b896");
    g.addColorStop(1, "#553b69");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let k = 0; k < 190; k++) {
      c.fillStyle = "#ffeccc";
      c.fillRect(rng() * w, rng() * h * 0.6, 2, 2);
    }
    c.fillStyle = "#fff1c6";
    c.beginPath();
    c.arc(1035, 265, 73, 0, 7);
    c.fill();
    for (let k = 0; k < 3; k++) {
      c.fillStyle = ["#52638a", "#354873", "#202945"][k];
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 30; x += 30) c.lineTo(x, 370 + 64 * k + 55 * Math.sin(0.012 * x + k * 3) - rng() * 45);
      c.lineTo(w, h);
      c.fill();
    }
    for (let i = 0; i < 63; i++) {
      const x = rng() * w,
        y = h - rng() * 125 - 80,
        s = 25 + rng() * 42;
      c.fillStyle = "#171e3b";
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.moveTo(x, y + j * 29);
        c.lineTo(x - s, y + j * 29 + 90);
        c.lineTo(x + s, y + j * 29 + 90);
        c.fill();
      }
    }
  });
  const wall = new T.Mesh(own(new T.PlaneGeometry(47, 19.6)), own(new T.MeshBasicMaterial({ map: view })));
  wall.position.set(0, 5, -18);
  scene.add(wall);
  // Close the sides of the room on panoramic displays.
  set.box("#492731", 0, -3.47, 0, 48, 0.22, 42);
  for (const s of [-1, 1]) {
    set.box("#6d3b39", s * 13.9, 6, 0, 0.32, 21, 36);
    for (let j = 0; j < 12; j++) {
      set.box("#4c2930", s * 13.64, 5, 1.5 * j - 14, 0.22, 18, 0.14);
      set.box("#9e6245", s * 13.49, 5, 1.5 * j - 14, 0.06, 18, 0.04);
    }
    for (const h of [1.8, 6.1, 9.6]) set.box("#dba265", s * 13.43, h, 0, 0.12, 0.14, 36);
    for (const z of [-8, -2, 4]) {
      set.box("#452430", s * 13.3, 4.15, z, 0.26, 2.57, 1.3, 0.09);
      set.box("#ffc46a", s * 13.11, 4.15, z, 0.16, 2.13, 0.97, 0.07, 0, true);
      for (const y of [3.42, 4.85]) set.box("#865039", s * 12.98, y, z, 0.12, 0.09, 1.1);
    }
  }
  for (let i = -12; i <= 12; i++) set.box(i % 2 ? "#704033" : "#783e36", i * 1.12, -3.32, 0, 1.09, 0.09, 38);
  for (let i = -3; i <= 3; i++) {
    set.box("#513041", i * 6.7, 4, -14, 0.47, 22, 0.75);
    set.box("#d78f61", i * 6.7, 4, -13.6, 0.08, 22, 0.06);
  }
  for (const y of [-0.3, 3, 9.4]) set.box("#502f3b", 0, y, -14, 48, 0.25, 0.61);
  set.box("#583442", 0, -0.5, -13.4, 47, 6.5, 1.25);
  for (let i = -23; i < 24; i++) set.box(i % 2 ? "#864844" : "#9d5140", i, -0.4, -12.65, 0.96, 6, 0.4);
  for (const x of [-7.8, 7.8]) {
    set.box("#392232", x, 4, -12.6, 3.2, 18, 1.1);
    for (const y of [1.8, 4, 6.2, 8.4]) {
      set.box("#b97448", x, y, -11.9, 3.35, 0.16, 1.35);
      for (let i = 0; i < 8; i++) {
        const height = 1 + rng() * 0.95;
        set.box(
          ["#ae4b48", "#497879", "#d6ad65", "#574059"][i % 4],
          x - 1.28 + i * 0.36,
          y + height / 2,
          -11.9,
          0.33,
          height,
          0.92,
        );
        set.box("#efc477", x - 1.28 + i * 0.36, y + 0.33, -11.43, 0.28, 0.065, 0.02);
      }
    }
  }
  for (let i = -12; i <= 12; i++) {
    const x = i * 1.28,
      y = 8.5 - 0.96 * Math.cos(x * 0.6);
    set.rod("#503346", [x, y, -10], [x + 1.28, 8.5 - 0.96 * Math.cos((x + 1.28) * 0.6), -10], 0.04);
    set.oval(i % 2 ? "#ffd580" : "#ff9170", x, y - 0.15, -10, 0.165, 0.23, 0.165, 0, true);
  }
  for (const x of [-4.5, 4.5]) {
    set.rod("#462433", [x, 12, -10], [x, 6.9, -10], 0.05);
    set.shape(new T.CylinderGeometry(0.31, 0.96, 0.72, 24), "#bb5739", x, 6.57, -10);
    set.oval("#ffd78e", x, 6.19, -10, 0.86, 0.24, 0.86, 0, true);
    set.ring("#ffb960", x, 6.23, -10, 0.95, 0.05, true, true);
  }
  set.shape(new T.CylinderGeometry(6.8, 6.98, 0.65, 80), "#7b3d29", 0, -0.36, 0);
  set.ring("#d58c51", 0, -0.12, 0, 6.52, 0.23, true);
  set.build(scene);
  const cloth = paint(own, 1024, 1024, (c, w, h) => {
    const g = c.createRadialGradient(512, 512, 0, 512, 512, 510);
    g.addColorStop(0, "#389887");
    g.addColorStop(0.72, "#16655f");
    g.addColorStop(1, "#0b3540");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      c.fillStyle = rng() < 0.5 ? "#d3f5a819" : "#021a3216";
      c.fillRect(rng() * w, rng() * h, 3, 1);
    }
    c.translate(512, 512);
    for (const r of [225, 230, 438, 476, 486]) {
      c.strokeStyle = "#e8b875";
      c.lineWidth = r === 476 ? 4 : 1.6;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 96; i++) {
      c.rotate(Math.PI / 48);
      c.fillStyle = "#e7b970";
      c.beginPath();
      c.moveTo(0, 444);
      c.lineTo(6, 457);
      c.lineTo(0, 469);
      c.lineTo(-6, 457);
      c.fill();
    }
  });
  const top = new T.Mesh(own(new T.CircleGeometry(6.45, 84)), own(new T.MeshLambertMaterial({ map: cloth })));
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  scene.add(top);
}

export const coats = ["#e9b974", "#da7840", "#936446", "#e5bca6"];
export const knits = ["#564164", "#39628b", "#ba4c53", "#26837e"];
/** A fox, a spectacled bear, and a rabbit, with independently posed heads. */
export function friend(body: T.Group, i: number, own: Owner) {
  const fur = coats[i],
    ink = "#241d2b",
    milk = "#ffe8c3",
    accent = knits[i];
  const m = new Miniature(own);
  m.oval(accent, 0, 1.62, 0, 1.73, 2.26, 1.28);
  m.oval("#f4c074", 0, 3.4, 0.1, 1.41, 0.44, 1.28);
  for (const side of [-1, 1]) m.oval(accent, side * 0.36, 3.16, 1.26, 0.45, 0.25, 0.19, 0.38 * side);
  m.oval("#ffc875", 0, 3.15, 1.48, 0.2);
  m.build(body, true);
  const head = new T.Group();
  head.position.set(0, 4.92, 0.2);
  body.add(head);
  for (const s of [-1, 1]) {
    if (i === 1) {
      for (const [z, c, r] of [
        [0.02, fur, 0.69],
        [0.27, "#793f39", 0.39],
      ] as const)
        m.shape(new T.ConeGeometry(r, 2, 10).rotateZ(-s * 0.36), c, s * 1.04, 1.06, z);
    } else {
      const rabbit = i === 3;
      m.oval(fur, s * 0.98, rabbit ? 1.55 : 1.07, 0, 0.58, rabbit ? 1.36 : 0.58, 0.4, -s * 0.26);
      m.oval("#e99888", s * 0.98, rabbit ? 1.55 : 1.07, 0.28, 0.34, rabbit ? 1.03 : 0.36, 0.18, -s * 0.26);
    }
  }
  m.oval(fur, 0, 0, 0, 1.65, 1.46, 1.37);
  for (const s of [-1, 1]) {
    m.oval(milk, s * 0.43, -0.5, 1.12, 0.73, 0.54, 0.42, 0.19 * s);
    m.oval("#f18d79", s * 1.01, -0.22, 1.03, 0.24, 0.128, 0.085);
    m.oval(ink, s * 0.634, 0.19, 1.27, 0.148, 0.204, 0.12);
    m.oval("#fffce9", s * 0.634 - 0.037, 0.25, 1.38, 0.045, 0.05, 0.034, 0, true);
    m.oval("#633e36", s * 0.67, 0.6, 1.09, 0.18, 0.045, 0.074, -0.12 * s);
    if (i === 2) m.ring("#3c2531", s * 0.635, 0.18, 1.42, 0.446, 0.042);
    if (i === 3)
      for (let j = 0; j < 3; j++) m.rod("#724739", [s * 0.65, -0.52 + 0.1 * j, 1.52], [s * 1.48, -0.67 + 0.18 * j, 1.31], 0.016);
    m.shape(new T.TorusGeometry(0.185, 0.028, 6, 15, Math.PI).rotateZ(Math.PI), ink, s * 0.18, -0.47, 1.58);
  }
  if (i === 2) m.rod(ink, [-0.2, 0.21, 1.43], [0.2, 0.21, 1.43], 0.04);
  m.oval(i === 3 ? "#c67165" : ink, 0, -0.34, 1.56, 0.235, 0.167, 0.135);
  m.build(head, true);
  return head;
}
