import * as T from "three";
import { Miniature, paint, seeded, type Owner } from "../../engine/miniatures";

export const TABLE = 2.3;

/** The city seen from a high observation lounge. The windows are behind
 * the brass ribs, so their mullions stay clear of the card across the table. */
export function lounge(scene: T.Scene, own: Owner) {
  const rnd = seeded(41),
    set = new Miniature(own);
  const skyline = paint(own, 2048, 1024, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#050c25");
    sky.addColorStop(0.37, "#293169");
    sky.addColorStop(0.6, "#cd6082");
    sky.addColorStop(0.9, "#f4a960");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 560; j++) {
      c.fillStyle = "#e7ddff";
      c.fillRect(w * rnd(), rnd() * h * 0.52, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    c.fillStyle = "#ffddb3";
    c.beginPath();
    c.arc(1340, 417, 71, 0, Math.PI * 2);
    c.fill();
    for (let k = 0; k < 3; k++) {
      for (let x = 0; x < w; ) {
        const wide = 24 + rnd() * 78,
          y = 460 + k * 150 + rnd() * 199;
        c.fillStyle = ["#6c4771", "#352751", "#141b3a"][k];
        c.fillRect(x, y, wide, h - y);
        c.fillRect(x + 7, y - 11, wide - 14, 12);
        if (rnd() < 0.3) c.fillRect(x + wide * 0.45, y - 65, 3, 66);
        for (let a = x + 6; a < x + wide - 4; a += 11)
          for (let b = y + 9; b < h; b += 16)
            if (rnd() < 0.45) {
              c.fillStyle = ["#ffc37e", "#ffd9bc", "#c4aeef", "#6acaed"][Math.floor(rnd() * 4)];
              c.fillRect(a, b, 5, 7);
            }
        x += wide + 1;
      }
    }
  });
  const window = new T.Mesh(own(new T.PlaneGeometry(45, 26)), own(new T.MeshBasicMaterial({ map: skyline })));
  window.position.set(0, 5, -14);
  scene.add(window);
  const gold = "#d6a064",
    dark = "#141830";
  set.box(dark, 0, 1, -10, 38, 4, 0.6);
  for (const y of [2.8, 3.24, 10.8, 11.2]) set.box(gold, 0, y, -9.5, 38, 0.076, 0.08);
  for (const s of [-1, 1]) {
    for (const x of [2.8, 8.3, 14]) {
      set.box(dark, s * x, 6, -10, 0.52, 16, 0.72);
      for (const o of [-0.21, 0.21]) set.box(gold, s * x + o, 6, -9.6, 0.045, 16, 0.05);
      for (const o of [-1, 1]) set.rod(gold, [s * x, 6, -9.62], [s * x + o * 2.4, 10.9, -9.62], 0.038);
    }
    for (let j = 0; j < 3; j++) {
      const x = s * (4.18 + 0.58 * j),
        y = 6.68 + (j === 1 ? 0.75 : 0);
      set.rod(gold, [x, 12, -8], [x, y, -8], 0.03);
      set.oval("#ffdc91", x, y, -8, 0.19, 0.76, 0.19, 0, true);
      for (const z of [-1, 1]) set.ring(gold, x, y + z * 0.51, -8, 0.16, 0.047, true);
    }
    set.box("#743251", s * 10, 6, -7.7, 4.5, 15, 1);
    for (let i = 0; i < 9; i++) set.oval(i % 2 ? "#482341" : "#8e3356", s * (7.7 + i * 0.52), 6, -7.3, 0.43, 8, 0.58);
    set.box("#17172c", s * 4.79, TABLE - 0.18, 1.2, 0.44, 0.41, 10.3, 0.16);
    for (const x of [4.39, 4.49, 4.6]) set.rod(gold, [s * x, TABLE + 0.01, -3.72], [s * x, TABLE + 0.01, 6.3], 0.019);
    for (let i = 0; i < 20; i++) set.box(gold, s * 4.27, TABLE + 0.01, -3.5 + i * 0.5, 0.072, 0.018, 0.072, 0, 0, true);
  }
  set.box("#632c43", 0, 4.28, -5.6, 3.8, 4, 0.9, 0.4);
  for (let i = -3; i <= 3; i++) set.box("#8a3754", i * 0.49, 4.24, -5.21, 0.48, 3.66, 0.39, 0.19);
  set.box(dark, 0, TABLE - 0.27, 5.22, 9.6, 0.52, 18, 0.18);
  set.box("#291728", 0, -0.2, 1, 35, 1, 34);
  set.build(scene);
  const felt = paint(own, 1024, 1024, (c, w, h) => {
    const g = c.createRadialGradient(512, 320, 24, 512, 408, 667);
    g.addColorStop(0, "#28587d");
    g.addColorStop(0.68, "#183758");
    g.addColorStop(1, "#131c36");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let j = 0; j < 43500; j++) {
      c.fillStyle = rnd() > 0.5 ? "#93d7ee13" : "#02041e22";
      c.fillRect(rnd() * w, rnd() * h, 1.6, 1);
    }
    c.translate(491, 278);
    c.strokeStyle = "#dab37793";
    c.lineWidth = 1.6;
    for (let k = 0; k < 48; k++) {
      c.rotate(Math.PI / 24);
      c.beginPath();
      c.moveTo(0, 148);
      c.lineTo(0, k % 4 ? 158 : 196);
      c.stroke();
    }
  });
  const cloth = new T.Mesh(own(new T.PlaneGeometry(9.36, 17.88)), own(new T.MeshLambertMaterial({ map: felt })));
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, TABLE + 0.002, 5.18);
  cloth.receiveShadow = true;
  scene.add(cloth);
}
