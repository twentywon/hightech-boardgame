import type * as T from "three";
import { HALF_L } from "./sim";

/** A raised racket view. Let the head move a little without carrying every footfall into the camera. */
export const BEHIND = 2.18, ABOVE = 2.57, ASIDE = -0.25, FOV = 58;
const LOOK = { y: 1.02, z: -HALF_L * .32 }, LOOK_FOLLOW = .27;
/** Which way the eye of the player on `side` looks along the court: side 0 (the near end) toward -z, side 1 toward +z. */
const along = (side: 0 | 1) => (side === 0 ? 1 : -1);
/** Where the eye stands for my player at `me` on `side` (over Wi-Fi a guest may play the far end), on a screen of `aspect`. */
export function eyeAt(me: { x: number; y: number; z: number }, aspect: number, side: 0 | 1 = 0) {
  const back = aspect < 1.45 ? (1.45 - aspect) * 1.6 : 0,
    t = along(side);
  return { x: me.x * .86 + ASIDE * t, y: ABOVE + me.y * .46 + back * .4, z: me.z + (BEHIND + back + Math.max(0, 3.5 - Math.abs(me.z))*.36) * t };
}
/** Where the eye looks between rallies: down the court, toward the far back line. */
export const restingLook = (me: { x: number }, side: 0 | 1 = 0) => ({ x: me.x * LOOK_FOLLOW, y: LOOK.y, z: LOOK.z * along(side) });
/** Follow the shuttle in angle, not distance. The normal service box is a quiet area.
 * Outside it, turn smoothly just enough to retain the shuttle and as much of the net as possible. */
export function lookToward(me: { x: number; y: number; z: number }, s: { x: number; y: number; z: number }, aspect: number, side: 0 | 1 = 0) {
  const rest = restingLook(me, side), eye = eyeAt(me, aspect, side), forward = along(side);
  const range = Math.max(1.05, (eye.z - s.z) * forward), depth = Math.abs(eye.z - rest.z);
  const aim = (offset: number, target: number, quiet: number) => {
    const base = Math.atan2(offset, depth);
    const delta = Math.atan2(target, range) - base;
    const correction = delta * (.21 + .73 * (1 - Math.exp(-((delta / quiet) ** 2))));
    return Math.tan(Math.max(-1.12, Math.min(1.12, base + correction))) * depth;
  };
  return {
    x: eye.x + aim(rest.x - eye.x, s.x - eye.x, .58 * Math.min(1.15, aspect / 1.45)),
    y: eye.y + aim(rest.y - eye.y, s.y - eye.y, .44),
    z: rest.z,
  };
}
export function courtCamera(camera: T.PerspectiveCamera, aspect: number, me: { x: number; y: number; z: number }, look = restingLook(me), shake = { x: 0, y: 0 }, side: 0 | 1 = 0) {
  camera.fov = FOV + Math.max(0, 1.45 - aspect) * 16;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const eye = eyeAt(me, aspect, side);
  camera.position.set(eye.x + shake.x, eye.y + shake.y, eye.z);
  camera.lookAt(look.x, look.y, look.z);
  camera.updateMatrixWorld();
}
/** How a swipe's speed (canvas heights a second) becomes the stroke's power (0.85: deep, near the back line). */
export const powerOf = (speed: number) => Math.max(0, (speed - 0.6) / 5);
/** A swipe's lean across: its angle from straight up the screen (radians, + to the right), held within a wide angle. */
export const yawOf = (dx: number, dy: number) => Math.max(-0.5, Math.min(0.5, Math.atan2(dx, Math.max(1, Math.abs(dy))) * 0.7));
