import * as T from "three";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";

/**
 * 강 건너기's company as Blender made them (tools/blender/river, README.md there): the people from Quaternius' CC0 base
 * characters in his peasants' outfits (people.py), the animals sculpted from metaballs with a coat of strands baked
 * onto a shell (beasts.py), the farmer's loads modelled and baked (loads.py). One GLB per figure, each part a primitive
 * named after its picture ("tex:wolf") or a paint ("eye", "straw"), every vertex carrying the joints that move it and
 * Cycles' baked light, and its picture's colour for the processor's drawing; a lighter copy of each (`<name>l`, the
 * family's own for a husband or a wife) for where the processor draws.
 */
const models = import.meta.glob<string>("../../assets/models/river/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/river/tex/*.webp", { query: "?separate", import: "default", eager: true });
/** Every file of the company, by source path, for the preload (`prepare` in config.ts). */
export const RIVER_FILES: Record<string, string> = { ...models, ...pictures };

interface Part {
  name: string;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  joints: Uint16Array;
  weights: Float32Array;
  /** The baked light (0..1). */
  light: Float32Array;
  /** The picture's colour at each vertex (sRGB, RGBA bytes). */
  color: Uint8Array | null;
  index: Uint16Array | Uint32Array;
  tint?: number[];
}
export interface Model {
  bones: string[];
  joints: Record<string, [number, number, number]>;
  parts: Part[];
}
interface Doc {
  asset: { extras?: { bones?: string[]; joints?: Record<string, [number, number, number]> } };
  nodes: { name: string; mesh: number; extras: { lo: number[]; hi: number[]; tint?: number[] } }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ARRAY: Record<number, { BYTES_PER_ELEMENT: number; new (b: ArrayBuffer, o: number, n: number): ArrayLike<number> }> = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};

/** Reads one of the company's GLBs (quantised positions, normals and uvs, the joints and light in `_SKIN`). */
function read(bytes: Uint8Array): Model {
  const data = bytes.slice(),
    view = new DataView(data.buffer),
    jsonLength = view.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength))) as Doc,
    binStart = 20 + jsonLength + 8;
  const read = (index: number) => {
    const a = doc.accessors[index],
      bv = doc.bufferViews[a.bufferView],
      width = WIDTH[a.type],
      kind = ARRAY[a.componentType],
      stride = (bv.byteStride ?? width * kind.BYTES_PER_ELEMENT) / kind.BYTES_PER_ELEMENT,
      raw = new kind(data.buffer, binStart + (bv.byteOffset ?? 0), (a.count - 1) * stride + width),
      out = new Float64Array(a.count * width);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < width; c++) out[i * width + c] = raw[i * stride + c];
    return out;
  };
  const parts = doc.nodes.map((node): Part => {
    const p = doc.meshes[node.mesh].primitives[0],
      { lo, hi } = node.extras,
      q = read(p.attributes.POSITION),
      n = q.length / 3,
      position = new Float32Array(n * 3),
      normal = new Float32Array(n * 3),
      nq = read(p.attributes.NORMAL),
      uq = read(p.attributes.TEXCOORD_0),
      s = read(p.attributes._SKIN),
      joints = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4),
      light = new Float32Array(n);
    for (let i = 0; i < n * 3; i++) position[i] = ((q[i] + 32768) / 65535) * (hi[i % 3] - lo[i % 3]) + lo[i % 3];
    for (let i = 0; i < n; i++) {
      const x = nq[i * 3],
        y = nq[i * 3 + 1],
        z = nq[i * 3 + 2],
        l = Math.hypot(x, y, z) || 1;
      normal[i * 3] = x / l;
      normal[i * 3 + 1] = y / l;
      normal[i * 3 + 2] = z / l;
      joints[i * 4] = s[i * 4];
      joints[i * 4 + 1] = s[i * 4 + 1];
      weights[i * 4] = s[i * 4 + 2] / 255;
      weights[i * 4 + 1] = 1 - s[i * 4 + 2] / 255;
      light[i] = s[i * 4 + 3] / 255;
    }
    const uv = new Float32Array(uq.length);
    for (let i = 0; i < uq.length; i++) uv[i] = uq[i] / 4096;
    const ix = read(p.indices),
      index = n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix),
      color = p.attributes.COLOR_0 === undefined ? null : new Uint8Array(read(p.attributes.COLOR_0));
    return { name: node.name, position, normal, uv, joints, weights, light, color, index, tint: node.extras.tint };
  });
  return { bones: doc.asset.extras?.bones ?? [], joints: doc.asset.extras?.joints ?? {}, parts };
}

const cache = new Map<string, Model | null>();
/** One of the company's models by its file's name (`wolf`, `wolfl`, `husband2l`), or null when there is none. */
export function riverModel(name: string): Model | null {
  if (!cache.has(name)) {
    const url = Object.entries(models).find(([path]) => path.endsWith(`/${name}.glb`))?.[1];
    cache.set(name, url ? read(unpack(url)) : null);
  }
  return cache.get(name)!;
}
export const hasPicture = (name: string) => Object.keys(pictures).some((path) => path.endsWith(`/${name}.webp`));

type Own = <R extends { dispose(): void }>(resource: R) => R;
const images = new Map<string, HTMLImageElement>();
/** One of the pictures (sRGB; with `data`, a relief's raw numbers), its texture updated when the picture has come. */
export function riverPicture(own: Own, name: string, data = false): T.Texture {
  const url = Object.entries(pictures).find(([path]) => path.endsWith(`/${name}.webp`))?.[1],
    map = own(new T.Texture());
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  if (!url || typeof Image === "undefined") return map;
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

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/**
 * A part's shape: its uvs and joints, and for colour the baked light (`colours` false: its picture does the rest) or
 * its picture's colour times the light (where the processor draws; `paint` instead for a part with no picture).
 */
export function partGeometry(own: Own, p: Part, colours: boolean, paint?: T.Color) {
  const g = new T.BufferGeometry(),
    n = p.light.length,
    rgb = new Float32Array(n * 3);
  g.setAttribute("position", new T.BufferAttribute(p.position, 3));
  g.setAttribute("normal", new T.BufferAttribute(p.normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(p.uv, 2));
  g.setAttribute("skinIndex", new T.BufferAttribute(p.joints, 4));
  g.setAttribute("skinWeight", new T.BufferAttribute(p.weights, 4));
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++)
      rgb[i * 3 + k] = (colours ? (paint ? [paint.r, paint.g, paint.b][k] : p.color ? linear(p.color[i * 4 + k] / 255) * (p.tint?.[k] ?? 1) : 1) : 1) * p.light[i];
  g.setAttribute("color", new T.BufferAttribute(rgb, 3));
  g.setIndex(new T.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return own(g);
}
