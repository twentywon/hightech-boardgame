import { expect, it } from "vitest";
import { Object3D, Vector3 } from "three";
import { seededRandom } from "../src/core/ai";
import { STICK, standOff } from "../src/games/yut/props";
import { THROW_Z, toss } from "../src/games/yut/toss";
import { resultOf } from "../src/games/yut/rules";

it("each toss picks up the previous pose, contacts the mat and settles on the prescribed faces", () => {
  const random = seededRandom(113), rest = STICK.height / 2 + 0.002;
  const sticks = Array.from({ length: 4 }, (_, i) => {
    const stick = new Object3D();
    stick.position.set((i - 1.5) * 0.42, rest, THROW_Z);
    stick.rotation.y = Math.PI / 2;
    return stick;
  });
  for (let mask = 0; mask < 16; mask++) {
    const faces = sticks.map((_, i) => !!((mask ^ (mask >> 1)) & (1 << i)));
    const actual = sticks.map((stick, i) => {
      const start = stick.position.clone(), rotation = stick.quaternion.clone();
      const target = new Vector3((i - 1.5) * 0.6, rest, THROW_Z + random() * 0.2);
      const yaw = Math.PI * random();
      const { motion, duration, strikes } = toss(stick, i, target, yaw, faces[i], random);
      motion(0);
      expect(stick.position.distanceTo(start)).toBeLessThan(1e-6);
      expect(stick.quaternion.angleTo(rotation)).toBeLessThan(1e-6);
      expect(duration).toBeLessThan(1500);
      for (const { at } of strikes) {
        motion(at);
        const { x, z } = stick.rotation;
        const contact = standOff(x) * Math.cos(z) + STICK.length / 2 * Math.abs(Math.sin(z));
        expect(stick.position.y - contact).toBeCloseTo(0.002, 5);
      }
      motion(duration);
      expect(stick.position.distanceTo(target)).toBeLessThan(1e-6);
      expect(stick.rotation.y).toBeCloseTo(yaw);
      const up = new Vector3(0, -1, 0).applyQuaternion(stick.quaternion).y;
      expect(up).toBeCloseTo(faces[i] ? 1 : -1);
      return up > 0;
    });
    expect(resultOf(actual)).toBe(resultOf(faces));
  }
});
