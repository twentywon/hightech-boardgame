import * as T from "three";
import { paint, seeded, type Owner } from "../../engine/miniatures";

/** Scenic flats are behind the operable cabinet. The floor sits on the same
 * datum as its feet, with a soft shadow even on devices without shadow maps. */
export function stage(scene: T.Scene, own: Owner, ground: number, kind: "grove" | "moon" | "court") {
  const random = seeded(347),
    forest = kind === "grove",
    gym = kind === "court";
  const color = forest ? "#123639" : gym ? "#080c23" : "#1b1448";
  scene.background = new T.Color(color);
  const floor = paint(own, 1536, 1536, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    if (forest) {
      const light = g.createRadialGradient(w / 2, h / 2, 54, w / 2, h / 2, 440);
      light.addColorStop(0, "#6a992f");
      light.addColorStop(0.6, "#267558");
      light.addColorStop(1, "#102e35");
      g.fillStyle = light;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 22000; i++) {
        g.fillStyle = ["#caff6133", "#00121935", "#36d48e26"][i % 3];
        g.beginPath();
        g.ellipse(random() * w, random() * h, 2 + random() * 12, 1.2 + random() * 3, random() * 6, 0, 6.29);
        g.fill();
      }
    } else {
      const grad = g.createRadialGradient(w / 2, h * 0.37, 10, w / 2, h * 0.37, w * 0.49);
      grad.addColorStop(0, gym ? "#2754a8" : "#a770e6");
      grad.addColorStop(0.6, gym ? "#132355" : "#543d98");
      grad.addColorStop(1, color);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = gym ? "#090d2390" : "#ddb8ff55";
      for (let i = 0; i < w; i += gym ? 20 : 64) {
        g.fillStyle = i % 40 ? "#ffffff06" : "#00012312";
        g.fillRect(0, i, w, gym ? 20 : 64);
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(w, i);
        g.stroke();
        for (let x = gym ? random() * 175 : 0; x < w; x += gym ? 175 : 64) {
          g.beginPath();
          g.moveTo(x, i);
          g.lineTo(x, i + (gym ? 20 : 64));
          g.stroke();
        }
      }
      g.lineWidth = 5;
      for (const r of gym ? [270, 285, 475] : [345, 365, 491, 506]) {
        g.strokeStyle = r % 2 ? (gym ? "#ff8132" : "#ef90ff") : "#77f0ff";
        g.beginPath();
        g.arc(w / 2, h / 2, r, 0, 6.29);
        g.stroke();
      }
    }
    const shade = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * (forest ? .14 : .25));
    shade.addColorStop(0.4, "#07041ea9");
    shade.addColorStop(1, "#020c1400");
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
  });
  const size = forest ? 58 : gym ? 18 : 23;
  const base = new T.Mesh(
    own(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2)),
    own(new T.MeshLambertMaterial({ map: floor })),
  );
  base.position.y = ground - 0.008;
  base.receiveShadow = true;
  scene.add(base);
  if (forest) return;
  const sky = paint(own, 2048, 1024, (g, w, h) => {
    const ramp = g.createLinearGradient(0, 0, 0, h);
    ramp.addColorStop(0, "#09082a");
    ramp.addColorStop(0.5, gym ? "#0a1736" : "#4d358c");
    ramp.addColorStop(1, gym ? "#203367" : "#ed87d1");
    g.fillStyle = ramp;
    g.fillRect(0, 0, w, h);
    if (gym) {
      // Raked tiers, spectator silhouettes, LED ribbons and truss lights.
      for (let tier = 0; tier < 3; tier++) {
        const y = 500 + tier * 171;
        g.fillStyle = "#121833";
        g.fillRect(0, y - 4, w, 172);
        for (let row = 0; row < 7; row++)
          for (let i = 0; i < 105; i++) {
            const x = 20 * i + random() * 6,
              v = y + row * 19 + random() * 10;
            if (i % 14 > 11) continue;
            g.fillStyle = ["#835346", "#b8805c", "#444268", "#c68d6e"][i % 4];
            g.beginPath();
            g.arc(x, v, 5, 0, 6.29);
            g.fill();
            g.fillStyle = ["#265dd3", "#1c2654", "#474d8c", "#c54b28", "#ece4bb", "#122349"][Math.floor(random() * 6)];
            g.beginPath();
            g.roundRect(x - 8, v + 5, 16, 21, 6);
            g.fill();
            if (random() < 0.064) {
              g.fillStyle = "#ffffff";
              g.fillRect(x + 4, v - 5, 4, 4);
            }
          }
        g.fillStyle = tier === 1 ? "#f15722" : "#1543ac";
        g.fillRect(0, y + 143, w, 28);
        g.fillStyle = "#dcfaff";
        g.fillRect(0, y + 143, w, 2);
        g.font = "italic 900 19px sans-serif";
        for (let i = 0; i < 11; i++) g.fillText("★  ALL STARS  »", i * 192, y + 165);
      }
      for (const y of [271, 419]) {
        g.fillStyle = "#3f5785";
        g.fillRect(0, y - 10, w, 8);
        g.fillRect(0, y + 49, w, 8);
        g.shadowBlur = 23;
        g.shadowColor = "#51baff";
        g.fillStyle = "#e8fdff";
        for (let i = 0; i < 80; i++) if (i % 10 < 7) for (let j = 0; j < 2; j++) g.fillRect(24 * i + 80, y + j * 24, 19, 17);
        g.shadowBlur = 0;
      }
    } else {
      for (let i = 0; i < 620; i++) {
        const x = random() * w,
          y = random() * h,
          r = 0.5 + random() ** 4 * 5;
        g.fillStyle = ["#fffed2", "#b3ecff", "#fbc4ff"][i % 3];
        g.fillRect(x - r, y - 0.22 * r, r * 2, r * 0.44);
        g.fillRect(x - 0.22 * r, y - r, r * 0.44, r * 2);
      }
      for (let j = 0; j < 2; j++)
        for (let x = 0; x < w; x += 67) {
          g.fillStyle = j ? "#613c97" : "#bc79cd";
          g.beginPath();
          g.arc(x, 945 + 90 * j, random() * 95 + 80, 0, 6.29);
          g.fill();
        }
    }
  });
  const width = gym ? 31 : 35,
    wall = new T.Mesh(own(new T.PlaneGeometry(width, width / 2)), own(new T.MeshBasicMaterial({ map: sky })));
  wall.position.set(0, ground + width / 4, -(gym ? 8 : 7));
  scene.add(wall);
}
