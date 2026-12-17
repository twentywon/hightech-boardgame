import { expect, test } from "vitest";
import { PerspectiveCamera, Ray, Vector3 } from "three";
import { cameraDistance, FOV } from "../src/engine/camera";
import { LITRE, pourSubject, shelfHeight, vesselSpots, vesselXs } from "../src/games/pour/layout";
import { createGame } from "../src/games/pour/rules";

const layouts = [
  { stage: 1, draws: [0.987, 0.73, 0.63, 0.46], caps: [16, 12, 8] },
  { stage: 4, draws: [0.987, 0.61, 0.86, 0.3, 0.16], caps: [18, 12, 10, 4] },
];

for (const { stage, draws, caps } of layouts) {
  test(`stage ${stage} browser fixture uses the largest beaker`, () => {
    let i = 0;
    const sample = () => Math.floor(draws[i++] * 4294967296) / 4294967296;
    expect(createGame(stage, sample).caps).toEqual(caps);
  });

  test(`stage ${stage} leaves the tallest rim below the shelves and accepts taps across each glass`, () => {
    const xs = vesselXs(caps.length);
    const spots = vesselSpots(xs, caps);
    for (const aspect of [0.85, 1, 1.1, 1.42, 1.77, 2.1]) {
      const subject = pourSubject(aspect, caps.length);
      const camera = new PerspectiveCamera(FOV, aspect, 0.1, 120);
      const distance = cameraDistance(aspect, false, subject);
      camera.position.set(0, Math.sin(subject.tilt) * distance, Math.cos(subject.tilt) * distance);
      camera.lookAt(0, subject.lookY, 0);
      camera.updateMatrixWorld();
      const bottom = new Vector3(0, shelfHeight(caps[0]) - 0.62, -5.24).project(camera).y;
      for (const z of [-1, 0, 1]) {
        const rim = new Vector3(xs[0], caps[0] * LITRE + 0.45, z).project(camera).y;
        expect(bottom).toBeGreaterThan(rim);
      }
      for (const [i, x] of xs.entries()) {
        for (const y of [0.1, caps[i] * LITRE / 2, caps[i] * LITRE + 0.25]) {
          for (const dx of [-0.8, 0, 0.8]) {
            const ray = new Ray(camera.position, new Vector3(x + dx, y, 0).sub(camera.position).normalize());
            const targets = spots.filter((s) => ray.distanceToPoint(new Vector3(s.x, s.y, s.z)) <= s.r);
            expect([...new Set(targets.map((s) => s.point))]).toEqual([i]);
          }
        }
      }
    }
  });
}
