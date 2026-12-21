import * as T from "three";
import { glossy } from "../../engine/scene-utils";
import { PUSH_COLORS } from "./art";
import { seeded } from "./board";

type Own = <R extends { dispose(): void }>(resource: R) => R;

/** Faint veins give a rolling marble a visible rotation even on a screen without reflections. */
function stone(side: 0 | 1, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size * 2;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!,
    rand = seeded(side ? 5077 : 311);
  ctx.fillStyle = PUSH_COLORS[side];
  ctx.fillRect(0, 0, canvas.width, size);
  ctx.strokeStyle = side ? "#96999e" : "#85888d";
  for (let k = 0; k < 6; k++) {
    const phase = rand() * Math.PI * 2,
      level = size * (0.25 + rand() * 0.5),
      wave = size * (0.05 + rand() * 0.11);
    ctx.beginPath();
    for (let x = -4; x <= canvas.width + 4; x += 4) {
      const a = (x / canvas.width) * Math.PI * 2;
      ctx.lineTo(x, level + (Math.sin(a + phase) + 0.25 * Math.sin(3 * a + phase)) * wave);
    }
    ctx.globalAlpha = 0.07;
    ctx.lineWidth = size * 0.05;
    ctx.stroke();
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = size * 0.012;
    ctx.stroke();
  }
  return canvas;
}

export function marbleKit(own: Own, rich: boolean, radius: number) {
  const paint = (side: 0 | 1) => {
    const map = own(new T.CanvasTexture(stone(side, rich ? 256 : 128)));
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping;
    map.anisotropy = rich ? 4 : 1;
    return own(glossy({ map, roughness: side ? 0.28 : 0.22 }, 0.8));
  };
  const paints: [T.Material, T.Material] = [paint(0), paint(1)];
  const ball = own(new T.SphereGeometry(radius, rich ? 32 : 20, rich ? 22 : 14));
  return { ball, paints };
}
