import * as T from "three";
import type { Own } from "../goldraid/paint";
import { readSculpted, type Sculpted, type SculptedPart } from "./sculpted";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";

/**
 * 시대 전쟁's bases as Blender made them (tools/blender/erawar/units/fort.py, README.md there): one GLB per era with a
 * primitive per lot (`l<lot>`, and `l<lot>t` for what takes the side's colour) and one picture per base (its colour
 * with its shade, its relief, its roughness and metal), and where its fires, flags, scorch marks and lights go.
 *
 * Lots: 0 stands always, 2 falls when the base breaks, 3 when it is ablaze, 4 lies about once it is broken, 5 once it
 * is ablaze, 6 turns (a radar's dish, in its own frame about `dish`).
 */
const files = import.meta.glob<string>("../../assets/models/erawar/bases/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/erawar/bases/tex/*.webp", { query: "?separate", import: "default", eager: true });
/** The bases' files, by source path, for the preload (`ERA_WAR_FILES` in config.ts). */
export const FORT_FILES: Record<string, string> = { ...files, ...pictures };

export interface FortExtras {
  /** Where its fires burn, in the order they are lit (x, y, z). */
  fires: [number, number, number][];
  /** Its flags: the foot of the pole and the pole's height. */
  flags: [number, number, number, number][];
  /** Its scorch marks: the middle, width and height, and how the mark is turned about y. */
  scorches: [number, number, number, number, number, number][];
  /** A camp fire's place, lamps' faces (x, y, z, turned about y, tilted down), a radar's pivot, a beacon. */
  camp?: [number, number, number];
  lamps?: [number, number, number, number, number][];
  dish?: [number, number, number];
  beacon?: [number, number, number];
}
export interface Fort {
  model: Sculpted;
  extras: FortExtras;
  name: string;
}

const cache = new Map<number, Fort | null>();
/** The base Blender made for an era, or null. */
export function fortModel(era: number): Fort | null {
  if (!cache.has(era)) {
    const url = Object.entries(files).find(([path]) => path.endsWith(`/f${era}.glb`))?.[1];
    if (!url) cache.set(era, null);
    else {
      const model = readSculpted(unpack(url));
      cache.set(era, { model, extras: model.extras as unknown as FortExtras, name: `fort${era}` });
    }
  }
  return cache.get(era)!;
}

const images = new Map<string, HTMLImageElement>();
function picture(own: Own, name: string, data: boolean): T.Texture | null {
  const url = Object.entries(pictures).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
  if (!url) return null;
  const map = own(new T.Texture());
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  if (typeof Image === "undefined") return map;
  let image = images.get(name);
  if (!image) {
    image = new Image();
    image.src = pictureUrl(url);
    images.set(name, image);
  }
  map.image = image;
  if (image.complete && image.naturalWidth) map.needsUpdate = true;
  else image.addEventListener("load", () => (map.needsUpdate = true), { once: true });
  return map;
}

/** A base's paint where a graphics card draws: its picture, relief, roughness and metal (with a colour over it). */
export function fortPaint(own: Own, name: string, colour?: T.Color) {
  const map = picture(own, name, false),
    // (Both sides of its faces cast shadows: the faces turned away from the eye were left out.)
    paint = own(new T.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, color: colour ?? 0xffffff, shadowSide: T.DoubleSide }));
  const normal = picture(own, `${name}_n`, true);
  if (normal) {
    paint.normalMap = normal;
    // (Its y turned over: the pictures' rows run down the uvs, and three works the directions out from the uvs.)
    paint.normalScale = new T.Vector2(1, -1);
  }
  const rm = picture(own, `${name}_m`, true);
  if (rm) {
    paint.roughnessMap = paint.metalnessMap = rm;
    paint.roughness = paint.metalness = 1;
  }
  return paint;
}

/** A base's paint where the processor draws: its picture's colours in its vertices. */
export function fortPlainPaint(own: Own) {
  return own(new T.MeshLambertMaterial({ vertexColors: true, shadowSide: T.DoubleSide }));
}

/**
 * A lot's shape: with `colour` (where the processor draws) its picture's colour in its vertices (times that colour,
 * for the side's), else the shape alone (its picture does the rest).
 */
export function fortGeometry(own: Own, p: SculptedPart, plain: boolean, colour?: T.Color, at?: [number, number, number]) {
  const g = new T.BufferGeometry();
  const position = at ? p.position.map((v, i) => v + at[i % 3]) : p.position;
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(p.normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(p.uv, 2));
  if (plain) {
    const n = p.position.length / 3,
      rgb = new Float32Array(n * 3),
      c = p.colors?.[0],
      lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
      k = colour ? [colour.r, colour.g, colour.b] : [1, 1, 1];
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) rgb[i * 3 + j] = (c ? lin(c[i * 4 + j] / 255) : 0.6) * k[j];
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
  }
  g.setIndex(new T.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return own(g);
}
