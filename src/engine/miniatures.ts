import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { block } from "./scene-utils";

export type Owner = <R extends { dispose(): void }>(r: R) => R;
export function seeded(seed: number) {
  return () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
}

/** A rigid prop assembled in local coordinates. Bake its colours and transforms into
 * one lit mesh and one unlit mesh, keeping the moving pieces on their own pivots. */
export class Miniature {
  private parts: T.BufferGeometry[][] = [[], []];
  constructor(private own: Owner) {}
  shape(geometry: T.BufferGeometry, color: string, x: number, y: number, z: number, glow = false) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    g.deleteAttribute("uv");
    const tint = new T.Color(color),
      count = g.getAttribute("position").count;
    const values = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) tint.toArray(values, i * 3);
    g.setAttribute("color", new T.BufferAttribute(values, 3));
    g.translate(x, y, z);
    this.parts[glow ? 1 : 0].push(g);
  }
  oval(c: string, x: number, y: number, z: number, w: number, h = w, d = w, tilt = 0, glow = false) {
    this.shape(new T.SphereGeometry(1, 14, 10).scale(w, h, d).rotateZ(tilt), c, x, y, z, glow);
  }
  box(c: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, tilt = 0, glow = false) {
    this.shape((r ? block(w, h, d, r) : new T.BoxGeometry(w, h, d)).rotateZ(tilt), c, x, y, z, glow);
  }
  ring(c: string, x: number, y: number, z: number, r: number, wire: number, flat = false, glow = false) {
    this.shape(new T.TorusGeometry(r, wire, 6, 40).rotateX(flat ? -Math.PI / 2 : 0), c, x, y, z, glow);
  }
  rod(c: string, a: [number, number, number], b: [number, number, number], r: number, glow = false) {
    const center = new T.Vector3(...a).lerp(new T.Vector3(...b), 0.5),
      axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const g = new T.CylinderGeometry(r, r, axis.length(), 8);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
    this.shape(g, c, center.x, center.y, center.z, glow);
  }
  star(c: string, x: number, y: number, z: number, r: number, tilt = 0, glow = true) {
    const star = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5,
        d = r * (i % 2 ? 0.53 : 1);
      if (!i) star.moveTo(0, d);
      else star.lineTo(Math.sin(a) * d, Math.cos(a) * d);
    }
    star.closePath();
    this.shape(
      new T.ExtrudeGeometry(star, { depth: r * 0.22, bevelSize: r * 0.07, bevelThickness: r * 0.07, bevelSegments: 2 }).rotateZ(
        tilt,
      ),
      c,
      x,
      y,
      z,
      glow,
    );
  }
  build(parent: T.Object3D, shadow = false) {
    const group = new T.Group();
    for (const [i, parts] of this.parts.entries()) {
      if (!parts.length) continue;
      const g = this.own(mergeGeometries(parts));
      for (const part of parts) part.dispose();
      parts.length = 0;
      const mat = i ? new T.MeshBasicMaterial({ vertexColors: true }) : new T.MeshLambertMaterial({ vertexColors: true });
      const mesh = new T.Mesh(g, this.own(mat));
      mesh.castShadow = shadow && !i;
      mesh.receiveShadow = !i;
      group.add(mesh);
    }
    parent.add(group);
    return group;
  }
}
export function paint(own: Owner, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!, w, h);
  const map = own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Soft wall light behind a tabletop. The outer colour continues beyond the plane on wide screens. */
export function litWall(scene: T.Scene, own: Owner, y: number, z: number, width: number, light: string, edge: string) {
  const map = paint(own, 512, 256, (ctx, w, h) => {
    ctx.scale(2, 1);
    const glow = ctx.createRadialGradient(h / 2, h / 2, 0, h / 2, h / 2, h / 2);
    glow.addColorStop(0, light);
    glow.addColorStop(1, edge);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w / 2, h);
  });
  scene.background = new T.Color(edge);
  const wall = new T.Mesh(own(new T.PlaneGeometry(width, width / 2)), own(new T.MeshBasicMaterial({ map })));
  wall.position.set(0, y, z);
  scene.add(wall);
}
