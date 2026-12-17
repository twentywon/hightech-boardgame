import * as T from "three";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";
import { YELLOWTAIL, CARP, CATFISH, CRUCIAN, EEL, FLATFISH, GOLDEN, HORSE_MACKEREL, MACKEREL, MARLIN, PORGY, ROCKFISH, SHARK, TROUT, TUNA, WHALE } from "./sim";

/**
 * 낚시's catches as Blender made them (tools/blender/fishing, README.md there): every kind of fish its own shape and
 * fins, its pictures (colour with the fins' see-through in its alpha, relief, and AO, roughness and metal) baked at
 * 2048 px. One GLB per kind in the shared packed layout (tools/blender/erawar/units/machine.py's `write_glb`): a
 * primitive for the body (eyes and barbels with it) and one for the fins, each vertex carrying two of the eight
 * joints along the body that bend it, and the picture's colour; `<key>l.glb` is a lighter copy for where the
 * processor draws. They ship beside the page (`?separate`) and are fetched before the lake is laid (`FISHING_FILES`,
 * config.ts).
 */
const models = import.meta.glob<string>("../../assets/models/fishing/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/fishing/tex/*.webp", { query: "?separate", import: "default", eager: true });
/** Every file of the catches, by source path, for the preload. */
export const FISHING_FILES: Record<string, string> = { ...models, ...pictures };

/** Each kind's file, by its number in `KINDS` (sim.ts); kinds without one are built by the view's own code. */
export const CATCH_FILES: Record<number, string> = {
  [CRUCIAN]: "crucian",
  [CARP]: "carp",
  [TROUT]: "trout",
  [CATFISH]: "catfish",
  [GOLDEN]: "golden",
  [HORSE_MACKEREL]: "hmackerel",
  [MACKEREL]: "mackerel",
  [ROCKFISH]: "rockfish",
  [EEL]: "eel",
  [PORGY]: "porgy",
  [FLATFISH]: "flatfish",
  [YELLOWTAIL]: "yellowtail",
  [TUNA]: "tuna",
  [MARLIN]: "marlin",
  [SHARK]: "shark",
  [WHALE]: "whale",
};

interface Part {
  name: string;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  joints: Uint16Array;
  weights: Float32Array;
  color: Float32Array;
  index: Uint16Array | Uint32Array;
}
interface Doc {
  asset: { extras: { joints: [number, number, number][]; picture: string } };
  nodes: { name: string; mesh: number; extras: { lo: number[]; hi: number[] } }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ARRAYS: Record<number, typeof Int8Array | typeof Uint8Array | typeof Int16Array | typeof Uint16Array | typeof Uint32Array | typeof Float32Array> = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};

/** Reads one of the catches' GLBs (tools/blender/fishing/fishlib.py `write_glb`), synchronously. */
export function readCatch(data: Uint8Array): { parts: Part[]; joints: [number, number, number][]; picture: string } {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    jsonLength = view.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength))) as Doc,
    binAt = data.byteOffset + 20 + jsonLength + 8,
    buffer = data.buffer.slice(binAt, data.byteOffset + data.byteLength) as ArrayBuffer;
  /** An accessor's components, strided as its view says. */
  const read = (index: number) => {
    const a = doc.accessors[index],
      bv = doc.bufferViews[a.bufferView],
      width = WIDTH[a.type],
      Kind = ARRAYS[a.componentType],
      size = Kind.BYTES_PER_ELEMENT,
      stride = (bv.byteStride ?? width * size) / size,
      raw = new Kind(buffer, bv.byteOffset ?? 0, a.count * stride),
      out = new Float32Array(a.count * width);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < width; c++) out[i * width + c] = raw[i * stride + c];
    return { out, count: a.count };
  };
  const parts = doc.nodes.map((node): Part => {
    const p = doc.meshes[node.mesh].primitives[0],
      { lo, hi } = node.extras,
      q = read(p.attributes.POSITION),
      n = q.count,
      position = new Float32Array(n * 3),
      nq = read(p.attributes.NORMAL).out,
      normal = new Float32Array(n * 3),
      uv = read(p.attributes.TEXCOORD_0).out.map((v) => v / 4096),
      s = read(p.attributes._SKIN).out,
      c = read(p.attributes.COLOR_0).out,
      joints = new Uint16Array(n * 4),
      weights = new Float32Array(n * 4),
      color = new Float32Array(n * 3),
      lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (let i = 0; i < n * 3; i++) {
      const k = i % 3;
      position[i] = ((q.out[i] + 32768) / 65535) * (hi[k] - lo[k]) + lo[k];
    }
    for (let i = 0; i < n; i++) {
      const x = nq[i * 3],
        y = nq[i * 3 + 1],
        z = nq[i * 3 + 2],
        l = Math.hypot(x, y, z) || 1;
      normal.set([x / l, y / l, z / l], i * 3);
      joints[i * 4] = s[i * 4];
      joints[i * 4 + 1] = s[i * 4 + 1];
      weights[i * 4] = s[i * 4 + 2] / 255;
      weights[i * 4 + 1] = 1 - weights[i * 4];
      for (let k = 0; k < 3; k++) color[i * 3 + k] = lin(c[i * 4 + k] / 255);
    }
    const ix = read(p.indices).out,
      index = n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix);
    return { name: node.name, position, normal, uv, joints, weights, color, index };
  });
  return { parts, joints: doc.asset.extras.joints, picture: doc.asset.extras.picture };
}

type Own = <R extends { dispose(): void }>(resource: R) => R;
const images = new Map<string, HTMLImageElement>();
/** One of the catches' pictures, loaded once (the texture updates itself when its picture has come); null when there is none. */
function picture(own: Own, name: string, data = false): T.Texture | null {
  const url = Object.entries(pictures).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
  if (!url || typeof Image === "undefined") return null;
  const map = own(new T.Texture());
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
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

/** A catch Blender made: its group (mouth at the origin, body along -x), and the joints that bend it. */
export interface Catch {
  group: T.Group;
  bones: T.Bone[];
}

/**
 * The kind's catch, or null when Blender made none for it. `rich` (a graphics card draws): the full shape with its
 * relief, roughness and metal; else the light copy with its colour alone.
 */
export function sculptedCatch(kind: number, rich: boolean, own: Own): Catch | null {
  const key = CATCH_FILES[kind];
  if (!key) return null;
  const url = Object.entries(models).find(([path]) => path.endsWith(`/${key}${rich ? "" : "l"}.glb`))?.[1];
  if (!url) return null;
  const { parts, joints, picture: name } = readCatch(unpack(url)),
    map = picture(own, name);
  if (!map) return null;
  const group = new T.Group(),
    bones = joints.map(() => new T.Bone());
  bones.forEach((bone, k) => {
    const [x, y, z] = joints[k],
      [px, py, pz] = k ? joints[k - 1] : [0, 0, 0];
    bone.position.set(x - px, y - py, z - pz);
    if (k) bones[k - 1].add(bone);
  });
  const relief = rich ? picture(own, `${name}_n`, true) : null,
    sheen = rich ? picture(own, `${name}_m`, true) : null;
  let first: T.SkinnedMesh | null = null;
  for (const p of parts) {
    const g = own(new T.BufferGeometry());
    g.setAttribute("position", new T.BufferAttribute(p.position, 3));
    g.setAttribute("normal", new T.BufferAttribute(p.normal, 3));
    g.setAttribute("uv", new T.BufferAttribute(p.uv, 2));
    g.setAttribute("skinIndex", new T.BufferAttribute(p.joints, 4));
    g.setAttribute("skinWeight", new T.BufferAttribute(p.weights, 4));
    g.setIndex(new T.BufferAttribute(p.index, 1));
    g.computeBoundingSphere();
    const fin = p.name === "fin",
      material = own(
        new T.MeshStandardMaterial({
          map,
          normalMap: relief,
          roughnessMap: sheen,
          metalnessMap: sheen,
          roughness: sheen ? 1 : fin ? 0.45 : 0.38,
          metalness: sheen ? 1 : 0,
          side: fin ? T.DoubleSide : T.FrontSide,
          transparent: fin,
          depthWrite: !fin,
          alphaTest: fin ? 0.04 : 0,
        }),
      );
    const mesh = new T.SkinnedMesh(g, material);
    mesh.name = p.name;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    if (fin) mesh.renderOrder = 1;
    if (!first) {
      first = mesh;
      mesh.add(bones[0]);
    }
    group.add(mesh);
  }
  // The joints' places as they stand, unbent, are the shape's own (the skeleton reads them as it is made).
  group.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  for (const mesh of group.children as T.SkinnedMesh[]) mesh.bind(skeleton, new T.Matrix4());
  return { group, bones };
}

/**
 * Bends a catch along its body (the joints turned about the up axis, a wave running from the head to the tail):
 * `amount` how far (radians a joint at the tail; 0 straight), `phase` where the wave is.
 */
export function bendCatch(c: Catch, phase: number, amount: number) {
  const n = c.bones.length;
  for (let k = 1; k < n; k++) {
    const share = k / (n - 1);
    c.bones[k].rotation.y = amount * (0.25 + 0.75 * share) * Math.sin(phase - share * 2.4);
  }
}
