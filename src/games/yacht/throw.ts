import { Quaternion, Vector3 } from "three";
import { CUP, SIZE } from "./dice";
import { FAR, TOP } from "./cabin";

const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (n: number) => {
  const p = clamp(n);
  return p * p * (3 - 2 * p);
};
const half = SIZE / 2;
export const PACKED = 0.71;
export const REST = new Vector3(FAR.cupX, TOP, FAR.z);
// Tip the cup over the right rail so the throw travels through the centre of the felt.
export const POUR_X = 3.68;
const up = new Vector3(POUR_X, 2.29, 0.84);
const tip = new Quaternion().setFromAxisAngle(Z, Math.PI / 2);
const lift = 260,
  shake = 530,
  pour = 735,
  clear = 975,
  back = 1430;
export const HIT_MS = 1030;
export const END_MS = 1935;
export const LOAD_MS = 560;

export function upright(face: number) {
  const q = new Quaternion();
  if (face === 6) q.setFromAxisAngle(X, Math.PI);
  else if (face === 2) q.setFromAxisAngle(X, -Math.PI / 2);
  else if (face === 5) q.setFromAxisAngle(X, Math.PI / 2);
  else if (face === 3) q.setFromAxisAngle(Z, Math.PI / 2);
  else if (face === 4) q.setFromAxisAngle(Z, -Math.PI / 2);
  return q;
}

// Four aligned cubes side by side, the fifth on top. The farthest corner is
// 0.89 from the axis, leaving room for the entire pack to rattle together.
export function slot(i: number) {
  const y = CUP.floor + half * PACKED + 0.013;
  return i === 4 ? new Vector3(0, y + 0.697, 0) : new Vector3(i % 2 ? 0.33 : -0.33, y, i < 2 ? -0.33 : 0.33);
}
export function cupAt(ms: number, at: Vector3, turn: Quaternion) {
  turn.identity();
  if (ms <= lift) {
    at.lerpVectors(REST, up, smooth((ms - 56) / (lift - 56)));
    at.y = REST.y + (up.y - REST.y) * smooth(ms / 161);
  } else if (ms < shake) {
    const t = (ms - lift) / (shake - lift),
      a = Math.sin(t * Math.PI * 5) * Math.sin(Math.PI * t);
    at.copy(up).add(new Vector3(a * 0.23, 0.14 * Math.sin(t * Math.PI * 6), -0.09 * a));
    turn.setFromAxisAngle(Z, -0.19 * a);
  } else if (ms < clear) {
    at.copy(up);
    turn.slerp(tip, smooth((ms - shake) / (pour - shake)));
  } else {
    const t = clamp((ms - clear) / (back - clear));
    at.lerpVectors(up, REST, smooth(t / 0.84));
    at.y = up.y + 0.38 * Math.sin(Math.PI * t) - (up.y - REST.y) * smooth((t - 0.6) / 0.4);
    turn.slerp(tip, 1 - smooth(t / 0.53));
  }
}

export interface Pose {
  at: Vector3;
  turn: Quaternion;
  scale: number;
}
export function packed(i: number, ms: number): Pose {
  const turn = new Quaternion(),
    centre = new Vector3();
  cupAt(ms, centre, turn);
  const at = slot(i);
  if (ms > lift && ms < shake) {
    const t = (ms - lift) / (shake - lift);
    at.x += 0.041 * Math.sin(6 * Math.PI * t);
    at.y += 0.106 * Math.sin(3 * Math.PI * t) ** 2;
    at.z += 0.019 * Math.sin(4 * Math.PI * t);
  }
  // Travel along the cylinder's axis, still square to the lip. No lateral
  // velocity or free spin until the trailing corner clears the mouth.
  const t = clamp((ms - pour) / (release(i) - pour));
  at.y += (mouth - at.y) * t ** 1.4;
  return { at: at.applyQuaternion(turn).add(centre), turn, scale: PACKED };
}

// Rise in place, cross on separate levels and descend directly into the cup.
// Keep the original attitude while shrinking, so two touching dice cannot
// turn into each other. The top die follows the four below it.
export function reload(i: number, ms: number, from: Pose): Pose {
  const t = clamp(ms / LOAD_MS),
    travel = smooth((t - 0.27) / 0.43);
  const target = slot(i).add(REST),
    at = from.at.clone().lerp(target, travel);
  const high = REST.y + CUP.height + 0.4 + i * (SIZE * PACKED + 0.038);
  const drop = smooth((t - 0.7) / 0.3);
  at.y = from.at.y + (high - from.at.y) * smooth(t / 0.27) + (target.y - high) * drop;
  return {
    at,
    turn: from.turn.clone().slerp(new Quaternion(), smooth((t - 0.215) / 0.12)),
    scale: from.scale + (PACKED - from.scale) * smooth(t / 0.21),
  };
}

const mouth = CUP.height + half * PACKED + 0.09;
const release = (i: number) => pour + (i === 4 ? 96 : i % 2 ? 236 : 196);
const step = 1 / 240;
const samples = Math.round((END_MS - pour) / (1000 * step));

// Rigid cube support distance, including tilt. Used for walls and for
// pair separation, so edges do not sink below the felt on a tumble.
export function support(pose: Pose, normal: Vector3) {
  const v = normal.clone().applyQuaternion(pose.turn.clone().invert());
  return half * pose.scale * (Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z));
}
type Body = Pose & {
  index: number;
  v: Vector3;
  w: Vector3;
  target: Quaternion;
  landed: boolean;
  path: Pose[];
  free: boolean;
};
function wall(b: Body, k: "x" | "y" | "z", lo: number, hi: number, normal: Vector3, dt: number) {
  const r = support(b, normal);
  const side = b.at[k] < lo + r ? 1 : b.at[k] > hi - r ? -1 : 0;
  if (!side) return;
  b.at[k] = side > 0 ? lo + r : hi - r;
  const speed = -side * b.v[k];
  if (speed <= 0) return;
  if (k === "y") {
    b.landed = true;
    b.v.y = speed > 1.55 ? speed * 0.36 : 0;
    const drag = Math.exp(-0.098 * speed - 3.6 * dt);
    b.v.x *= drag;
    b.v.z *= drag;
    b.w.lerp(new Vector3(b.v.z / half, b.w.y * 0.73, -b.v.x / half), 0.44);
  } else {
    b.v[k] *= -0.57;
    b.w.y += side * speed * 0.5;
  }
}
function collide(a: Body, b: Body, spread: number) {
  const n = b.at.clone().sub(a.at);
  const dy = n.y;
  n.y *= 1 - spread;
  const d = n.length();
  if (d > 1.47 || d < 0.00001 || (!a.free && !b.free)) return;
  n.divideScalar(d);
  // Distance along the chosen normal uses the true height of both centres.
  // Taper only the vertical response as the dice settle on the same plane.
  const distance = d + n.y * dy * spread;
  const overlap = support(a, n) + support(b, n) + 0.036 - distance;
  if (overlap <= 0) return;
  const share = a.free && b.free ? 0.5 : 1;
  if (a.free) a.at.addScaledVector(n, -share * overlap);
  if (b.free) b.at.addScaledVector(n, share * overlap);
  const speed = a.v.clone().sub(b.v).dot(n);
  if (speed <= 0) return;
  const impulse = 1.43 * speed * share;
  if (a.free) a.v.addScaledVector(n, -impulse);
  if (b.free) b.v.addScaledVector(n, impulse);
  const torque = new Vector3().crossVectors(n, Y).multiplyScalar(impulse * 0.75);
  if (a.free) a.w.add(torque);
  if (b.free) b.w.sub(torque);
}
function confine(b: Body, dt: number, right: number) {
  wall(b, "x", -3.47, right, X, dt);
  wall(b, "z", -0.78, 2.73, Z, dt);
  wall(b, "y", 0, Infinity, Y, dt);
}
export function throwDice(indices: number[], faces: number[], rnd = Math.random) {
  if (!indices.length) return new Map<number, Pose[]>();
  // A full cup imparts extra momentum as dice push past each other at the mouth.
  const launch = 1.29 + (5 - indices.length) * 0.27;
  const bodies: Body[] = indices.map((i) => {
    const sign = i < 2 ? -1 : 1;
    return {
      ...packed(i, pour),
      index: i,
      v: new Vector3(-launch - rnd() * 4.6 - (i === 4 ? 0.35 : 0), 0.15 + rnd() * 2.35, sign * (1.1 + rnd() * 3.7)),
      w: new Vector3(sign * (4 + rnd() * 10), 12 * rnd() - 6, 14 + rnd() * 12),
      target: new Quaternion().setFromAxisAngle(Y, ((rnd() - 0.5) * Math.PI) / 2).multiply(upright(faces[i])),
      landed: false,
      free: false,
      path: [],
    };
  });
  // Precompute at a fixed rate. The rule engine alone selects the values.
  // Frame drops and the number of visible dice never change a roll.
  for (let frame = 0; frame <= samples; frame++) {
    const ms = pour + 1000 * step * frame;
    // A slow die may turn a corner back into the lip until the cup lifts clear.
    const lip = POUR_X - CUP.height - 0.018;
    const right = lip + (3.47 - lip) * smooth((ms - clear) / 200);
    for (const b of bodies) {
      const age = ms - release(b.index);
      if (age <= 0) {
        Object.assign(b, packed(b.index, ms));
        continue;
      }
      const dt = b.free ? step : age / 1000;
      if (!b.free) Object.assign(b, packed(b.index, release(b.index)));
      b.free = true;
      b.scale = PACKED + (1 - PACKED) * smooth(age / 130);
      b.v.y -= 46 * dt;
      b.at.addScaledVector(b.v, dt);
      if (b.landed) {
        b.v.x *= Math.exp(-3.4 * dt);
        b.v.z *= Math.exp(-3.4 * dt);
        b.w.multiplyScalar(Math.exp(-5.7 * dt));
      }
      const theta = b.w.length() * dt;
      b.turn.premultiply(new Quaternion().setFromAxisAngle(b.w.clone().normalize(), theta));
      // Damped final rocking to the assigned face as the cube runs out of momentum.
      if (age > 462) b.turn.slerp(b.target, Math.max(smooth((ms - END_MS + 230) / 150), (age - 462) / 6000 + dt * 0.7));

      confine(b, dt, right);
    }
    // In the last fifth of a second let an edge-balanced die slide off
    // its neighbour, so that the final readout never hides another die.
    const spread = smooth((ms - END_MS + 510) / 300),
      settle = spread === 1;
    // Start a small lateral slip before two nearly stacked cubes can
    // balance on top of one another. This avoids a late sideways snap.
    if (ms > 1230 && ms < END_MS - 210) {
      for (let j = 0; j < bodies.length; j++)
        for (let k = 0; k < j; k++) {
          const a = bodies[k],
            b = bodies[j];
          const side = b.at.clone().sub(a.at).setY(0),
            d = side.length();
          if (d >= 1.14 || !d) continue;
          const shift = Math.min(0.013, (1.14 - d) * 0.5);
          a.at.addScaledVector(side, -shift / d);
          b.at.addScaledVector(side, shift / d);
        }
    }
    for (let pass = 0; pass < (settle ? 12 : 8); pass++) {
      for (let j = 0; j < bodies.length; j++) {
        for (let k = 0; k < j; k++) collide(bodies[k], bodies[j], spread);
      }
      for (const b of bodies) if (b.free) confine(b, 0, right);
    }
    for (const b of bodies) {
      if (settle) b.at.y += (support(b, Y) - b.at.y) * smooth((ms - END_MS + 210) / 210);
      b.path.push({ at: b.at.clone(), turn: b.turn.clone(), scale: b.scale });
    }
  }
  return new Map(bodies.map((b) => [b.index, b.path]));
}
export function sample(i: number, ms: number, path: Pose[]) {
  if (ms < pour) return packed(i, ms);
  const tick = clamp((ms - pour) / (END_MS - pour)) * samples;
  const a = path[Math.floor(tick)],
    b = path[Math.ceil(tick)],
    t = tick % 1;
  return { at: a.at.clone().lerp(b.at, t), turn: a.turn.clone().slerp(b.turn, t), scale: a.scale + (b.scale - a.scale) * t };
}
