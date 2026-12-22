import * as T from "three";
import { STICK, standOff } from "./props";

export const THROW_Z = 4.35;
const pi = Math.PI;
const lerp = T.MathUtils.lerp;

/** Height at contact, including the lower tip when the stick pitches end over end. */
function support(roll: number, pitch: number) {
  const c = Math.cos(pitch);
  return standOff(c < 0 ? roll + pi : roll) * Math.abs(c) + STICK.length / 2 * Math.abs(Math.sin(pitch)) + 0.002;
}

/**
 * A toss begins at the previous landing. The four sticks gather near the player,
 * fan out in flight, rebound on one tip and roll to their assigned faces.
 * The room has already decided the result. Randomness here only varies the flight.
 */
export function toss(stick: T.Object3D, index: number, end: T.Vector3, yaw: number, flat: boolean, random = Math.random) {
  const start = stick.position.clone(),
    rotation = new T.Euler().setFromQuaternion(stick.quaternion, "YZX"),
    lane = index - 1.5,
    handX = lane * 0.52,
    handZ = THROW_Z + 0.39,
    handYaw = pi / 2 + lane * 0.06,
    handY = 0.63,
    gather = 0.15,
    gravity = 73,
    // Different release angles and speeds separate the silhouettes at the apex.
    apex = 3.4 + ((index * 3 + 1) % 4) * 0.53 + random() * 0.28,
    turn = random() < 0.5 ? 1 : -1,
    roll = rotation.x + turn * (pi * 2 * (random() < 0.5 ? 1 : 2) + (flat === (Math.abs(rotation.x) > pi / 2) ? 0 : pi)),
    flip = index % 2 === 0 ? turn * 2 * pi : 0,
    tip = turn * (0.1 + random() * 0.15),
    spin = turn * (0.8 + random() * 0.65),
    twist = (random() - 0.5) * 0.4,
    rollAtHit = roll - spin,
    rollAtBounce = roll + spin * 0.23,
    firstY = support(rollAtHit, tip),
    secondY = support(rollAtBounce, -tip * 0.38),
    fall = (height: number) => Math.sqrt(2 * height / gravity),
    flight = fall(apex - handY) + fall(apex - firstY),
    bounce = fall(apex - firstY) * (0.5 + random() * 0.11),
    hop = bounce * 0.48,
    skid = flat ? 0.25 : 0.17,
    first = gather + flight,
    second = first + bounce,
    third = second + hop,
    duration = third + skid,
    // A little sideways slip in the direction the stick rolls. Lose most of it on the first bounce.
    slipX = turn * Math.sin(yaw) * 0.095 - end.x * 0.06,
    slipZ = 0.14 + turn * Math.cos(yaw) * 0.06;
  const pose = (x: number, y: number, z: number, r: number, angle: number, pitch: number) => {
    stick.rotation.set(r, angle, pitch, "YZX");
    stick.position.set(x, Math.max(y, support(r, pitch)), z);
  };
  function motion(ms: number) {
    const time = ms / 1000;
    if (time <= gather) {
      const q = time / gather, ease = q * q * (3 - 2 * q);
      pose(lerp(start.x, handX, ease), lerp(start.y, handY, q ** 4), lerp(start.z, handZ, ease),
        rotation.x, lerp(rotation.y, handYaw, ease), 0);
    } else if (time < first) {
      const t = time - gather, q = t / flight;
      // Free flight is ballistic at the centre of mass. Spin must not pump the whole stick up and down.
      pose(lerp(handX, end.x + slipX, q), lerp(handY, firstY, q) + gravity / 2 * t * (flight - t),
        lerp(handZ, end.z + slipZ, q), lerp(rotation.x, rollAtHit, q), lerp(handYaw, yaw + twist, q),
        q * (flip + tip) + (flip ? 0 : turn * 0.88 * Math.sin(pi * q)));
    } else if (time < third) {
      const initial = time < second, t = time - (initial ? first : second),
        span = initial ? bounce : hop, q = t / span,
        remaining = initial ? lerp(1, 0.35, q) : lerp(0.35, 0.08, q),
        y = initial ? lerp(firstY, secondY, q) : lerp(secondY, end.y, q);
      pose(end.x + slipX * remaining, y + gravity / 2 * t * (span - t), end.z + slipZ * remaining,
        initial ? lerp(rollAtHit, rollAtBounce, q) : lerp(rollAtBounce, roll, q),
        yaw + twist * remaining, initial ? lerp(tip, -tip * 0.38, q) : lerp(-tip * 0.38, 0, q));
    } else {
      // The rounded back rocks longer than the flat face. All offsets decay to zero, including yaw.
      const q = Math.min(1, (time - third) / skid), decay = (1 - q) ** 2,
        rock = -spin * (flat ? 0.31 : 0.095) * Math.sin(q * 3 * pi) * decay;
      pose(end.x + slipX * 0.08 * decay, end.y, end.z + slipZ * 0.08 * decay,
        roll + rock, yaw + twist * 0.08 * decay, 0);
    }
  }
  return {
    duration: duration * 1000, motion,
    strikes: [first, second, third].map((t, i) => ({ at: t * 1000, strength: [1, 0.51, 0.21][i] })),
  };
}
