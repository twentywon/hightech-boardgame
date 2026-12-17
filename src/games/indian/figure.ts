import { Miniature } from "../../engine/miniatures";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { block } from "../../engine/scene-utils";

/**
 * The clockwork player across the table, modelled in code: a turned torso and
 * head with a face, ball joints, tapered limbs and jointed hands. Its arms are
 * two bones each that follow a hand (`Arm.reach`).
 */
type Own = <R extends { dispose(): void }>(resource: R) => R;
const UP = new T.Vector3(0, 1, 0);
/** The two bones of an arm. */
export const UPPER = 1.45,
  FORE = 1.55;
/** A turned shape from a profile written bottom up, so that its faces look outward. */
const turned = (points: [number, number][], segments = 40, start = 0) =>
  new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(Math.max(0.001, r), y)),
    segments,
    start,
  );
/** A limb `length` long between two ball joints, wider at the top, with a little belly; its middle at the origin, along y. */
const limb = (length: number, top: number, bottom: number) =>
  turned(
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return [bottom + (top - bottom) * t + Math.sin(Math.PI * t) * 0.03, -length / 2 + length * t] as [number, number];
    }),
    24,
  );
/** A piece of a finger: a capsule laid from `a` to `b`. */
function bone(a: T.Vector3, b: T.Vector3, radius: number) {
  const g = new T.CapsuleGeometry(radius, Math.max(0.001, a.distanceTo(b)), 4, 10);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return g;
}
/**
 * A hand in one piece, the wrist at the origin, the fingers along +y and the palm facing +z; the thumb on the side
 * `side` of x. `curl` bends each finger joint toward the palm, `thumb` swings the thumb across it.
 */
export function handGeometry(side: 1 | -1, curl: number, thumb: number) {
  const parts: T.BufferGeometry[] = [],
    palm = block(0.29, 0.3, 0.12, 0.05);
  palm.translate(0, 0.19, 0);
  parts.push(palm);
  // The fleshy root of the thumb.
  const pad = new T.SphereGeometry(0.075, 12, 8);
  pad.scale(1, 1.4, 0.8);
  pad.translate(side * 0.085, 0.12, 0.035);
  parts.push(pad);
  const lengths = [0.25, 0.29, 0.27, 0.2];
  lengths.forEach((length, i) => {
    const x = side * (0.105 - i * 0.07),
      radius = i === 3 ? 0.029 : 0.033;
    let at = new T.Vector3(x, 0.34, 0),
      angle = 0;
    // Two joints, each bent by the curl (the outer one a little more).
    for (const [share, bend] of [
      [0.55, curl * 0.9],
      [0.45, curl * 1.15],
    ]) {
      angle += bend;
      const next = at.clone().add(new T.Vector3(0, Math.cos(angle), Math.sin(angle)).multiplyScalar(length * share));
      parts.push(bone(at, next, radius));
      at = next;
    }
  });
  // The thumb: out from the palm's side, then across it.
  const base = new T.Vector3(side * 0.13, 0.1, 0.03),
    mid = base.clone().add(new T.Vector3(side * 0.07, 0.09, 0.05 + thumb * 0.03)),
    tip = mid.clone().add(new T.Vector3(side * (0.03 - thumb * 0.09), 0.08, 0.04 + thumb * 0.06));
  parts.push(bone(base, mid, 0.038), bone(mid, tip, 0.034));
  const wrist = new T.SphereGeometry(0.11, 14, 10);
  parts.push(wrist);
  const hand = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return hand;
}
/** An arm of two bones that follows its hand, with the elbow turned toward `pole`. */
export class Arm {
  private upper: T.Mesh;
  private fore: T.Mesh;
  private elbow: T.Mesh;
  readonly hand: T.Mesh;
  readonly wrist = new T.Vector3();
  constructor(
    parent: T.Object3D,
    readonly shoulder: T.Vector3,
    private pole: T.Vector3,
    hand: T.BufferGeometry,
    own: Own,
    white: T.Material,
    joint: T.Material,
  ) {
    const mesh = (g: T.BufferGeometry, m: T.Material) => {
      const it = new T.Mesh(own(g), m);
      parent.add(it);
      return it;
    };
    mesh(new T.SphereGeometry(0.25, 18, 12), joint).position.copy(shoulder);
    this.upper = mesh(limb(UPPER, 0.21, 0.165), white);
    this.elbow = mesh(new T.SphereGeometry(0.17, 16, 10), joint);
    this.fore = mesh(limb(FORE, 0.155, 0.11), white);
    this.hand = mesh(hand, white);
  }
  /**
   * Puts the wrist at `target` (or as near as the arm reaches), the hand pointing along `point` (null: on along the
   * forearm; `follow` mixes the two) with its palm toward `palm`.
   */
  reach(target: T.Vector3, palm: T.Vector3, point: T.Vector3 | null = null, follow = 0) {
    const s = this.shoulder,
      reach = target.clone().sub(s),
      d = Math.min(Math.max(reach.length(), 0.2), UPPER + FORE - 0.02),
      along = reach.normalize(),
      a = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d),
      out = this.pole.clone().addScaledVector(along, -this.pole.dot(along)).normalize(),
      elbow = s
        .clone()
        .addScaledVector(along, a)
        .addScaledVector(out, Math.sqrt(Math.max(0, UPPER * UPPER - a * a)));
    this.wrist.copy(s).addScaledVector(along, d);
    const lay = (mesh: T.Mesh, from: T.Vector3, to: T.Vector3) => {
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(UP, from.clone().sub(to).normalize());
    };
    // The limbs are wider at the top (+y): they are laid from the far joint toward the near one.
    lay(this.upper, s, elbow);
    lay(this.fore, elbow, this.wrist);
    this.elbow.position.copy(elbow);
    const forearm = this.wrist.clone().sub(elbow).normalize(),
      y = point ? point.clone().normalize().lerp(forearm, follow).normalize() : forearm,
      z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize(),
      x = new T.Vector3().crossVectors(y, z);
    this.hand.position.copy(this.wrist);
    this.hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  }
}
/** The figure: its body, its head with a face, and two arms. Its origin is on the floor under its middle. */
export class Figure {
  readonly group = new T.Group();
  readonly cardArm: Arm;
  readonly freeArm: Arm;
  readonly head = new T.Group();
  private eyes: T.Group;
  private chest: T.Mesh;
  constructor(own: Own, standard: (o: T.MeshStandardMaterialParameters) => T.MeshStandardMaterial) {
    const white = standard({ color: "#263252", roughness: 0.42 }),
      joint = standard({ color: "#f9b65b", roughness: 0.5 }),
      g = this.group,
      add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, parent: T.Object3D = g) => {
        const mesh = new T.Mesh(own(geometry), material);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
    // The hips, below the table's edge, a ball for the waist, and the chest: broad at the shoulders, narrow at the waist.
    add(
      turned([
        [0, 1.8],
        [0.55, 1.86],
        [0.66, 2.15],
        [0.62, 2.42],
        [0.42, 2.6],
        [0, 2.64],
      ]),
      white,
      0,
      0,
      0,
    ).scale.set(1, 1, 0.66);
    add(new T.SphereGeometry(0.5, 24, 16), joint, 0, 2.78, 0).scale.set(1.08, 0.72, 0.66);
    this.chest = add(
      turned(
        [
          [0, 2.86],
          [0.5, 2.88],
          [0.56, 3.1],
          [0.62, 3.45],
          [0.78, 3.85],
          [0.9, 4.2],
          [0.93, 4.42],
          [0.86, 4.6],
          [0.6, 4.74],
          [0.3, 4.84],
          [0, 4.86],
        ],
        48,
      ),
      white,
      0,
      0,
      0,
    );
    this.chest.scale.set(1, 1, 0.6);
    add(new T.CylinderGeometry(0.19, 0.24, 0.5, 18), white, 0, 5.0, 0.01);
    add(new T.SphereGeometry(0.16, 14, 10), joint, 0, 5.22, 0.02);
    this.head.position.set(0, 5.62, 0.04);
    g.add(this.head);
    const m = new Miniature(own);
    const gold = "#efb350",
      shell = "#ffd48c",
      red = "#c23650";
    m.box(shell, 0, 0, 0, 1.42, 1.08, 0.93, 0.29);
    m.box("#090f23", 0, -0.02, 0.32, 1.28, 0.84, 0.44, 0.2);
    m.rod("#76fdf9", [-0.13, -0.22, 0.545], [0.13, -0.22, 0.545], 0.022, true);
    for (const side of [-1, 1]) {
      m.oval(gold, side * 0.7, 0, -0.03, 0.16, 0.32, 0.28);
      m.oval(red, side * 0.82, 0, -0.03, 0.09, 0.17, 0.17);
      m.rod("#ff8779", [side * 0.37, -0.14, 0.549], [side * 0.49, -0.14, 0.549], 0.022, true);
    }
    m.build(this.head);
    for (const side of [-1, 1]) m.oval("#83ffff", side * 0.248, 0.061, 0.547, 0.061, 0.132, 0.03, 0, true);
    this.eyes = m.build(this.head);
    m.box("#fff1d4", 0, 4.2, 0.48, 0.56, 1.12, 0.123, 0.06);
    for (const side of [-1, 1]) {
      m.box("#374a6f", side * 0.4, 4.17, 0.45, 0.29, 1.21, 0.2, 0.055, -side * 0.47);
      m.oval(red, side * 0.19, 4.69, 0.61, 0.22, 0.157, 0.088, side * 0.27);
      m.oval(gold, side * 0.89, 4.57, 0.03, 0.36, 0.15, 0.36);
      m.rod(gold, [side * 0.15, 3.72, 0.563], [side * 0.62, 4.58, 0.563], 0.02);
    }
    m.oval("#ffd98c", 0, 4.69, 0.66, 0.1);
    for (const y of [3.85, 4.11, 4.37]) m.oval(gold, 0, y, 0.57, 0.042);
    m.build(g);
    // Its right arm (on my left) takes the card; its left rests on the table and handles the coins.
    this.cardArm = new Arm(
      g,
      new T.Vector3(-1.15, 4.55, 0),
      new T.Vector3(-0.8, -0.55, -0.25),
      own(handGeometry(1, 0.42, 0.8)),
      own,
      white,
      joint,
    );
    this.freeArm = new Arm(
      g,
      new T.Vector3(1.15, 4.55, 0),
      new T.Vector3(0.75, -0.3, -0.45),
      own(handGeometry(-1, 0.3, 0.2)),
      own,
      white,
      joint,
    );
    // Neither the figure nor its card casts a shadow (the user asked).
    g.traverse((o) => (o.castShadow = false));
  }
  react(p: number, outcome: number) {
    const t = Math.sin(Math.PI * p);
    this.head.rotation.z = t * outcome * 0.24;
    this.head.rotation.x = Math.sin(2 * Math.PI * p) * 0.13;
    this.eyes.scale.y = 1 - 0.9 * Math.sin(Math.PI * Math.min(1, p * 3)) ** 8;
  }
  /** Breathing and a slow turn of the head, for a figure that is alive (`t` in seconds). */
  idle(t: number) {
    this.eyes.scale.y = 1 - 0.94 * Math.max(0, Math.sin(t * 1.74)) ** 140;
    this.chest.scale.y = 1 + Math.sin(t * 1.6) * 0.003;
    this.head.rotation.set(Math.sin(t * 0.37) * 0.035, Math.sin(t * 0.23) * 0.07, Math.sin(t * 0.29 + 1) * 0.03);
  }
}
