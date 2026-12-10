import * as T from "three";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";

/*
 * 러시안 룰렛's players as Blender made them (tools/blender/rroulette, README.md there): Quaternius' CC0 base characters
 * (two men and two women, their eyes, brows, hair and a beard; see public/models-license.txt), each in a suit made
 * from the body itself and a felt hat made there, sat on the game's chair. One GLB per seat (a finer one for the
 * graphics card, a lighter one for the processor): a primitive per picture (skin, eyes, brows, hair, beard, suit, the
 * mouth's inside, the hat), every vertex carrying up to four of eight joints and Cycles' baked shade, and morph
 * targets for the faces (blink, wide, browsUp, knit, press, smile, gasp) and the hands (fist0, fist1). The game skins
 * them on its own bones (the body, the head, each arm's shoulder, elbow and wrist), bends the arms to reach (`reachArm`)
 * and blends the faces (`feel`, `blink`, `gape`).
 */

type Own = <R extends { dispose(): void }>(resource: R) => R;

const models = import.meta.glob<string>("../../assets/models/rroulette/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/rroulette/tex/*.webp", { query: "?separate", import: "default", eager: true });
/** The players' files, by source path, for the preload (config.ts). */
export const RR_FILES: Record<string, string> = { ...models, ...pictures };
/** The files a look needs: its models (the fine ones, or the light ones where the processor draws) and every picture. */
export function rrFiles(rich: boolean): string[] {
  return Object.entries(RR_FILES)
    .filter(([path]) => !path.endsWith(".glb") || /\/p\dl\.glb$/.test(path) !== rich)
    .map(([, url]) => url);
}

// ── Reading a player's GLB (tools/blender/rroulette/people.py `write_glb`) ──────────────────────────────────────────

interface Part {
  name: string;
  picture: string | null;
  relief: string | null;
  tint: number[] | null;
  geometry: T.BufferGeometry;
  morphs: string[];
}
interface Model {
  parts: Part[];
  bones: string[];
  joints: Record<string, [number, number, number]>;
  arms: { forward: number[]; back: number[]; grip: number[] }[];
  temple: [number, number, number];
  hat: [number, number, number];
}
interface Doc {
  asset: { extras: Omit<Model, "parts"> };
  nodes: { name: string; mesh: number; extras: { lo: number[]; hi: number[]; picture: string | null; relief?: string; tint?: number[]; morphs: string[]; scales: number[] } }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number; targets?: Record<string, number>[] }[] }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string; normalized?: boolean }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number }[];
}
const WIDTH: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const SIZE: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };

function readModel(data: Uint8Array): Model {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength),
    jsonLength = view.getUint32(12, true),
    doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength))) as Doc,
    bin = new DataView(data.buffer, data.byteOffset + 20 + jsonLength + 8);
  /** An accessor's components as numbers, `width` of them per item (strided as its view says). */
  const read = (index: number) => {
    const a = doc.accessors[index],
      bv = doc.bufferViews[a.bufferView],
      width = WIDTH[a.type],
      size = SIZE[a.componentType],
      stride = bv.byteStride ?? width * size,
      base = bv.byteOffset ?? 0,
      out = new Float32Array(a.count * width),
      get =
        a.componentType === 5120
          ? (at: number) => bin.getInt8(at)
          : a.componentType === 5121
            ? (at: number) => bin.getUint8(at)
            : a.componentType === 5122
              ? (at: number) => bin.getInt16(at, true)
              : a.componentType === 5123
                ? (at: number) => bin.getUint16(at, true)
                : a.componentType === 5125
                  ? (at: number) => bin.getUint32(at, true)
                  : (at: number) => bin.getFloat32(at, true);
    for (let i = 0, k = 0; i < a.count; i++) for (let c = 0; c < width; c++) out[k++] = get(base + i * stride + c * size);
    return { out, count: a.count };
  };
  /** Normal-like bytes (×127) as unit vectors, three to a vertex. */
  const unit = (q: Float32Array, n: number, normalise: boolean) => {
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = q[i * 3] / 127,
        y = q[i * 3 + 1] / 127,
        z = q[i * 3 + 2] / 127,
        l = normalise ? Math.hypot(x, y, z) || 1 : 1;
      out[i * 3] = x / l;
      out[i * 3 + 1] = y / l;
      out[i * 3 + 2] = z / l;
    }
    return out;
  };
  const parts = doc.nodes.map((node): Part => {
    const p = doc.meshes[node.mesh].primitives[0],
      { lo, hi, scales } = node.extras,
      q = read(p.attributes.POSITION),
      n = q.count,
      g = new T.BufferGeometry(),
      position = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) {
      const c = i % 3;
      position[i] = ((q.out[i] + 32768) / 65535) * (hi[c] - lo[c]) + lo[c];
    }
    g.setAttribute("position", new T.BufferAttribute(position, 3));
    g.setAttribute("normal", new T.BufferAttribute(unit(read(p.attributes.NORMAL).out, n, true), 3));
    const uv = read(p.attributes.TEXCOORD_0).out;
    for (let i = 0; i < uv.length; i++) uv[i] /= 4096;
    g.setAttribute("uv", new T.BufferAttribute(uv, 2));
    // (The hat is rigid, on the head: no joints of its own.)
    if (node.name !== "hat") {
      g.setAttribute("skinIndex", new T.BufferAttribute(new Uint16Array(read(p.attributes.JOINTS_0).out), 4));
      const w = read(p.attributes.WEIGHTS_0).out;
      for (let i = 0; i < w.length; i++) w[i] /= 255;
      g.setAttribute("skinWeight", new T.BufferAttribute(w, 4));
    }
    // The baked shade (grey), as the vertices' colour.
    const shade = read(p.attributes.COLOR_0).out,
      colour = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) colour[i * 3] = colour[i * 3 + 1] = colour[i * 3 + 2] = shade[i * 4];
    g.setAttribute("color", new T.BufferAttribute(colour, 3, true));
    const ix = read(p.indices).out;
    g.setIndex(new T.BufferAttribute(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1));
    if (p.targets?.length) {
      const moved: T.BufferAttribute[] = [],
        turned: T.BufferAttribute[] = [];
      p.targets.forEach((t, k) => {
        const d = read(t.POSITION).out,
          s = scales[k] / 32767;
        for (let i = 0; i < d.length; i++) d[i] *= s;
        moved.push(new T.BufferAttribute(d, 3));
        turned.push(new T.BufferAttribute(unit(read(t.NORMAL).out, n, false), 3));
      });
      g.morphAttributes.position = moved;
      g.morphAttributes.normal = turned;
      g.morphTargetsRelative = true;
    }
    g.computeBoundingSphere();
    return { name: node.name, picture: node.extras.picture, relief: node.extras.relief ?? null, tint: node.extras.tint ?? null, geometry: g, morphs: node.extras.morphs };
  });
  return { parts, ...doc.asset.extras };
}

const read = new Map<string, Model>();
/** A seat's player (`light`: the processor's lighter one), read once. */
function model(seat: number, light: boolean): Model {
  const key = `p${seat}${light ? "l" : ""}`;
  let m = read.get(key);
  if (!m) {
    const url = Object.entries(models).find(([path]) => path.endsWith(`/${key}.glb`))?.[1];
    if (!url) throw new Error(`${key}.glb is missing`);
    m = readModel(unpack(url));
    read.set(key, m);
  }
  return m;
}

const images = new Map<string, HTMLImageElement>();
/** One of the players' pictures (sRGB; with `data`, a relief's raw numbers), its texture updated when it has come. */
function picture(own: Own, name: string, data = false): T.Texture {
  const url = Object.entries(pictures).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
  const map = own(new T.Texture());
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  // (The eyes' uvs run past 1: the pack lays the two eyes side by side over one picture.)
  map.wrapS = map.wrapT = T.RepeatWrapping;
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

// ── A player ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Arm {
  /** −1 the left arm, 1 the right. */
  side: number;
  shoulder: T.Bone;
  elbow: T.Bone;
  hand: T.Bone;
  /** The rest (as Blender sat the player), in the body's frame: the joints, the hand's forward and back, the fist's middle from the wrist. */
  rest: { shoulder: T.Vector3; elbow: T.Vector3; wrist: T.Vector3; forward: T.Vector3; back: T.Vector3; grip: T.Vector3 };
  /** Where the resting hand's palm lies on the table (the body's frame); `reachArm` puts the palm at its target. */
  palm: T.Vector3;
}
export interface Person {
  /** The head's bone: turned to nod or loll (it rests unturned). */
  head: T.Bone;
  /** The felt hat (on the head), and where it sits there. */
  hat: T.Group;
  hatRest: T.Vector3;
  /** The right temple, in the head's frame (where the toy's muzzle goes). */
  temple: T.Vector3;
  arms: Arm[];
  /** Every mesh with morph targets (the faces' and the hands'), and the face's last settings. */
  faces: T.Mesh[];
  lid: number;
  gaping: number;
}

/** Sets a morph target on every mesh of a player that has it. */
function morph(p: Person, name: string, value: number) {
  for (const m of p.faces) {
    const i = m.morphTargetDictionary?.[name];
    if (i !== undefined) m.morphTargetInfluences![i] = value;
  }
}

/**
 * One seat's player, sat in `body` (the guest's group: its middle at the seat, facing −z): skinned meshes on its own
 * bones, painted with its pictures (`rich`: finer, physically lit; otherwise the lighter model in plain light).
 */
export function buildPerson(body: T.Group, seat: number, hatColour: string, own: Own, rich: boolean): Person {
  const m = model(seat, !rich),
    j = m.joints,
    v = (a: number[]) => new T.Vector3(a[0], a[1], a[2]);
  // The bones: the body at the seat's middle, the head at the neck, each arm's chain.
  const bones = m.bones.map((name) => {
    const b = new T.Bone();
    b.name = name;
    return b;
  });
  const bone = (name: string) => bones[m.bones.indexOf(name)],
    hang = (child: string, parent: string) => {
      bone(parent).add(bone(child));
      bone(child).position.copy(v(j[child])).sub(v(j[parent]));
    };
  body.add(bone("body"));
  bone("body").position.copy(v(j.body));
  hang("head", "body");
  for (const i of [0, 1]) {
    hang(`arm${i}`, "body");
    hang(`elbow${i}`, `arm${i}`);
    hang(`hand${i}`, `elbow${i}`);
  }
  body.updateWorldMatrix(true, true);
  const skeleton = new T.Skeleton(bones);
  // The paints: each picture with its relief, lit by the baked shade in the vertices.
  const paints = new Map<string, T.Material>();
  const paintOf = (part: Part) => {
    const key = `${part.picture}:${part.tint?.join(",") ?? ""}`;
    let paint = paints.get(key);
    if (paint) return paint;
    const tint = part.tint ? new T.Color(part.tint[0], part.tint[1], part.tint[2]) : new T.Color(part.name === "hat" ? hatColour : "#ffffff"),
      map = part.picture ? picture(own, part.picture) : null;
    if (!part.picture) paint = new T.MeshStandardMaterial({ color: "#3a1714", roughness: 0.7, vertexColors: true });
    else if (!rich) paint = new T.MeshLambertMaterial({ map, color: tint, vertexColors: true, side: part.name === "hat" ? T.DoubleSide : T.FrontSide });
    else {
      const relief = part.relief ? { normalMap: picture(own, part.relief, true), normalScale: new T.Vector2(1, -1) } : {};
      paint =
        part.name === "skin"
          ? // Skin: a little sheen at its edges and a warm glow under it (as light under skin).
            new T.MeshPhysicalMaterial({ map, color: tint, roughness: 0.55, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new T.Color("#ff9d86"), vertexColors: true, ...relief })
          : part.name === "suit" || part.name === "hat"
            ? // Wool and felt: their sheen.
              new T.MeshPhysicalMaterial({ map, color: tint, roughness: part.name === "hat" ? 0.9 : 0.82, sheen: part.name === "hat" ? 0.7 : 0.45, sheenRoughness: 0.6, sheenColor: tint.clone().lerp(new T.Color("#ffffff"), 0.45), vertexColors: true, side: part.name === "hat" ? T.DoubleSide : T.FrontSide, ...relief })
            : new T.MeshStandardMaterial({ map, color: tint, roughness: part.name === "eyes" ? 0.15 : part.name === "hair" || part.name === "brows" || part.name === "beard" ? 0.55 : 0.6, vertexColors: true, ...relief });
    }
    paints.set(key, own(paint));
    return paint;
  };
  const faces: T.Mesh[] = [];
  // The hat: rigid on the head, its own place there.
  const hat = new T.Group(),
    hatRest = v(m.hat);
  hat.position.copy(hatRest);
  bone("head").add(hat);
  for (const part of m.parts) {
    let mesh: T.Mesh;
    if (part.name === "hat") {
      mesh = new T.Mesh(own(part.geometry), paintOf(part));
      hat.add(mesh);
    } else {
      // (The shapes are read once and shared by every table laid since: a table's end frees them on the graphics
      // card only, and the next one sends them again.)
      const s = new T.SkinnedMesh(own(part.geometry), paintOf(part));
      body.add(s);
      s.updateWorldMatrix(false, false);
      s.bind(skeleton, s.matrixWorld);
      // (Its bounds move with the bones: flung across the room, it must still be drawn.)
      s.frustumCulled = false;
      mesh = s;
    }
    mesh.castShadow = rich || part.name === "suit" || part.name === "hat";
    mesh.receiveShadow = true;
    if (part.morphs.length) faces.push(mesh);
  }
  const arms = [0, 1].map((i): Arm => {
    const a = m.arms[i],
      rest = { shoulder: v(j[`arm${i}`]), elbow: v(j[`elbow${i}`]), wrist: v(j[`hand${i}`]), forward: v(a.forward).normalize(), back: v(a.back).normalize(), grip: v(a.grip) };
    // (On the cloth a little further in than Blender laid it, where the whole hand lies flat on the table.)
    const palm = rest.wrist.clone().add(rest.grip).add(new T.Vector3(0, 0, -0.15));
    palm.y = 0.06;
    return { side: i ? 1 : -1, shoulder: bone(`arm${i}`), elbow: bone(`elbow${i}`), hand: bone(`hand${i}`), rest, palm };
  });
  const person: Person = { head: bone("head"), hat, hatRest, temple: v(m.temple).sub(v(j.head)), arms, faces, lid: 0, gaping: 0 };
  feel(person, {});
  return person;
}

// ── The arms ────────────────────────────────────────────────────────────────────────────────────────────────────

const _basis = new T.Matrix4(),
  _q = new T.Quaternion(),
  _a = new T.Vector3(),
  _b = new T.Vector3();
/** The turn that takes the frame (d0 along, n0 across) to (d1, n1). */
function frameTurn(d0: T.Vector3, n0: T.Vector3, d1: T.Vector3, n1: T.Vector3, out: T.Quaternion) {
  const from = new T.Quaternion().setFromRotationMatrix(_basis.makeBasis(d0, _a.copy(n0).addScaledVector(d0, -n0.dot(d0)).normalize(), _b.crossVectors(d0, _a)));
  const to = new T.Quaternion().setFromRotationMatrix(_basis.makeBasis(d1, _a.copy(n1).addScaledVector(d1, -n1.dot(d1)).normalize(), _b.crossVectors(d1, _a)));
  return out.copy(to).multiply(from.invert());
}
const UP = new T.Vector3(0, 1, 0),
  BACK = new T.Vector3(0, 0, 1);

/**
 * Puts an arm's palm at `to` (in the body's frame): the elbow bends out and down to reach it (the shoulder comes
 * forward a little if it is far), the hand along the forearm with its back up; `grip` closes the hand.
 */
export function reachArm(arm: Arm, to: T.Vector3, grip: boolean, p?: Person) {
  const r = arm.rest,
    upper = r.elbow.distanceTo(r.shoulder),
    lower = r.wrist.distanceTo(r.elbow),
    restU = r.elbow.clone().sub(r.shoulder).normalize(),
    restL = r.wrist.clone().sub(r.elbow).normalize(),
    restN = new T.Vector3().crossVectors(restU, restL).normalize(),
    // (Where the elbow points at rest, away from the shoulder-to-wrist line: it keeps pointing that way.)
    restLine = r.wrist.clone().sub(r.shoulder).normalize(),
    pole = r.elbow.clone().sub(r.shoulder).addScaledVector(restLine, -r.elbow.clone().sub(r.shoulder).dot(restLine)).normalize();
  // The hand's turn: its rest bend against the forearm kept, rolled so that its back is up (or back, raised high).
  let qU = new T.Quaternion(),
    qL = new T.Quaternion(),
    qH = new T.Quaternion(),
    shoulder = r.shoulder.clone(),
    wrist = to.clone().sub(r.grip);
  for (let pass = 0; pass < 2; pass++) {
    const d = wrist.clone().sub(shoulder),
      reach = upper + lower;
    // (Too far: the shoulder comes along, up to a hand's width; then the arm straight.)
    const over = d.length() - reach * 0.995;
    shoulder = r.shoulder.clone();
    if (over > 0) shoulder.addScaledVector(d.clone().normalize(), Math.min(over, 0.3));
    const dd = wrist.clone().sub(shoulder),
      dist = Math.min(Math.max(dd.length(), Math.abs(upper - lower) + 0.01), reach * 0.995),
      dir = dd.normalize(),
      along = (upper * upper - lower * lower + dist * dist) / (2 * dist),
      h = Math.sqrt(Math.max(0, upper * upper - along * along));
    const bend = pole.clone().addScaledVector(dir, -pole.dot(dir));
    if (bend.lengthSq() < 1e-4) bend.set(arm.side, -1, 0.5).addScaledVector(dir, -dir.dot(_a.set(arm.side, -1, 0.5)));
    bend.normalize();
    const elbow = shoulder.clone().addScaledVector(dir, along).addScaledVector(bend, h),
      end = shoulder.clone().addScaledVector(dir, dist),
      u = elbow.clone().sub(shoulder).normalize(),
      l = end.clone().sub(elbow).normalize(),
      n = new T.Vector3().crossVectors(u, l);
    if (n.lengthSq() < 1e-6) n.crossVectors(u, bend);
    n.normalize();
    frameTurn(restU, restN, u, n, qU);
    frameTurn(restL, restN, l, n, qL);
    // The hand: forward as at rest against the forearm, its back turned up.
    const fwd = r.forward.clone().applyQuaternion(qL),
      wantBack = Math.abs(fwd.y) > 0.8 ? BACK : UP;
    frameTurn(r.forward, r.back, fwd, wantBack, qH);
    wrist = to.clone().sub(r.grip.clone().applyQuaternion(qH));
  }
  arm.shoulder.position.copy(shoulder);
  arm.shoulder.quaternion.copy(qU);
  arm.elbow.quaternion.copy(qU.clone().invert().multiply(qL));
  arm.hand.quaternion.copy(qL.clone().invert().multiply(qH));
  if (p) morph(p, `fist${arm.side > 0 ? 1 : 0}`, grip ? 1 : 0);
}

// ── The face ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A face: `tension` (the trigger coming back: brows drawn up in the middle, eyes narrowed, lips pressed), `shock` (a
 * 탕: eyes wide, brows high) and `smile` (relief).
 */
export function feel(p: Person, f: { tension?: number; shock?: number; smile?: number }) {
  const t = f.tension ?? 0,
    k = f.shock ?? 0,
    sm = f.smile ?? 0;
  p.lid = 0.3 * t * (1 - k);
  morph(p, "blink", p.lid);
  morph(p, "wide", k);
  morph(p, "browsUp", Math.min(1, 0.35 * t + k));
  morph(p, "knit", t * (1 - 0.5 * k));
  morph(p, "press", t * (1 - sm) * (1 - k));
  morph(p, "smile", sm);
}
/** Shuts or opens a player's eyes (a blink), back to how `feel` last set them. */
export function blink(p: Person, shut: boolean) {
  morph(p, "blink", shut ? 1 : p.lid);
}
/** The jaw dropped, the mouth open round (a gasp), 0 to 1. */
export function gape(p: Person, amount: number) {
  p.gaping = amount;
  morph(p, "gasp", amount);
}
