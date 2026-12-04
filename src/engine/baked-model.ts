import * as T from "three";

/**
 * A model Blender made for a game (tools/blender/<game>/, written by tools/blender/erawar/units/mammoth.py's
 * `write_glb`): one primitive per part, named for the paint the game gives it (`tex:<picture>` for one that wears a
 * baked picture), each vertex with quantised position and normal, uvs, the two joints that move it and the first
 * one's weight, and the picture's colour (for where the processor draws without the picture). `asset.extras` holds
 * the joints' names (`bones`), their places (`joints`) and whatever else the script wrote down. Read synchronously
 * from a file `preload` fetched (src/engine/assets.ts): the game hands `readBaked` what `unpack` (packed.ts) gives it.
 */
export interface BakedPart {
  name: string;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  joints: Uint16Array;
  weights: Float32Array;
  /** The picture's colour at each vertex (sRGB, 0..255, RGBA). */
  color: Uint8Array;
  index: Uint16Array | Uint32Array;
}
export interface BakedModel {
  bones: string[];
  joints: Record<string, [number, number, number]>;
  parts: BakedPart[];
  extras: Record<string, unknown>;
}

interface Doc {
  asset: { extras?: Record<string, unknown> };
  nodes: { name: string; mesh: number; extras: { lo: number[]; hi: number[] } }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

/** Reads one such GLB's bytes. */
export function readBaked(data: Uint8Array): BakedModel {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    jsonLength = view.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength))) as Doc,
    bin = new DataView(data.buffer, data.byteOffset + 20 + jsonLength + 8);
  const read = (index: number) => {
    const a = doc.accessors[index],
      bv = doc.bufferViews[a.bufferView],
      width = WIDTH[a.type],
      size = SIZE[a.componentType],
      stride = bv.byteStride ?? width * size,
      base = bv.byteOffset ?? 0,
      out = new Float64Array(a.count * width);
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < width; c++) {
        const at = base + i * stride + c * size;
        out[i * width + c] =
          a.componentType === 5120
            ? bin.getInt8(at)
            : a.componentType === 5121
              ? bin.getUint8(at)
              : a.componentType === 5122
                ? bin.getInt16(at, true)
                : a.componentType === 5123
                  ? bin.getUint16(at, true)
                  : a.componentType === 5125
                    ? bin.getUint32(at, true)
                    : bin.getFloat32(at, true);
      }
    return { out, count: a.count };
  };
  const parts = doc.nodes.map((node): BakedPart => {
    const p = doc.meshes[node.mesh].primitives[0],
      { lo, hi } = node.extras,
      q = read(p.attributes.POSITION),
      n = q.count,
      position = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) {
      const c = i % 3;
      position[i] = ((q.out[i] + 32768) / 65535) * (hi[c] - lo[c]) + lo[c];
    }
    const nq = read(p.attributes.NORMAL).out,
      normal = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = nq[i * 3] / 127,
        y = nq[i * 3 + 1] / 127,
        z = nq[i * 3 + 2] / 127,
        l = Math.hypot(x, y, z) || 1;
      normal[i * 3] = x / l;
      normal[i * 3 + 1] = y / l;
      normal[i * 3 + 2] = z / l;
    }
    const uq = read(p.attributes.TEXCOORD_0).out,
      uv = new Float32Array(n * 2);
    for (let i = 0; i < n * 2; i++) uv[i] = uq[i] / 4096;
    const s = read(p.attributes._SKIN).out,
      joints = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      joints[i * 4] = s[i * 4];
      joints[i * 4 + 1] = s[i * 4 + 1];
      const w = s[i * 4 + 2] / 255;
      weights[i * 4] = w;
      weights[i * 4 + 1] = 1 - w;
    }
    const ix = read(p.indices),
      index = n > 65535 ? new Uint32Array(ix.out) : new Uint16Array(ix.out),
      color = new Uint8Array(read(p.attributes.COLOR_0).out);
    return { name: node.name, position, normal, uv, joints, weights, color, index };
  });
  const extras = doc.asset.extras ?? {};
  return { bones: (extras.bones as string[]) ?? [], joints: (extras.joints as BakedModel["joints"]) ?? {}, parts, extras };
}

/**
 * A part's shape for three: positions, normals, uvs, and with `skinned` the joints and weights; with `colored` the
 * picture's colour in the vertices (linear), for a paint that draws without the picture.
 */
export function bakedGeometry(part: BakedPart, { skinned = true, colored = false, from }: { skinned?: boolean; colored?: boolean; from?: readonly number[] } = {}) {
  const g = new T.BufferGeometry();
  let position = part.position;
  if (from) {
    position = position.slice();
    for (let i = 0; i < position.length; i++) position[i] -= from[i % 3];
  }
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(part.normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(part.uv, 2));
  if (skinned) {
    g.setAttribute("skinIndex", new T.BufferAttribute(part.joints, 4));
    g.setAttribute("skinWeight", new T.BufferAttribute(part.weights, 4));
  }
  if (colored) {
    const n = part.position.length / 3,
      rgb = new Float32Array(n * 3),
      lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = lin(part.color[i * 4 + k] / 255);
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
  }
  g.setIndex(new T.BufferAttribute(part.index, 1));
  g.computeBoundingSphere();
  return g;
}

const images = new Map<string, HTMLImageElement>();
/**
 * A baked picture (sRGB; with `data`, a normal map's raw numbers) from the address `pictureUrl` (assets.ts) gives the
 * game for it, its image loaded once. Its rows run down the uvs as Blender wrote them, so it is not turned over.
 */
export function bakedPicture(src: string, data = false): T.Texture {
  const map = new T.Texture();
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  if (typeof Image === "undefined") return map;
  let image = images.get(src);
  if (!image) {
    image = new Image();
    image.src = src;
    images.set(src, image);
  }
  map.image = image;
  if (image.complete && image.naturalWidth) map.needsUpdate = true;
  else image.addEventListener("load", () => (map.needsUpdate = true), { once: true });
  return map;
}
