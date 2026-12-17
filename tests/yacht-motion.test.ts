import { FOV } from "../src/engine/camera";
import { block, aim } from "../src/engine/scene-utils";
import { frameTray, keptSpot } from "../src/games/yacht/layout";
import { Mesh, MeshBasicMaterial, PerspectiveCamera, Raycaster, Vector3, Quaternion } from "three";
import { expect, it } from "vitest";
import { SIZE, CUP } from "../src/games/yacht/dice";
import { END_MS, LOAD_MS, POUR_X, cupAt, reload, packed, sample, support, throwDice, upright, type Pose } from "../src/games/yacht/throw";
const y = new Vector3(0, 1, 0);
function gap(a: Pose, b: Pose) {
  const delta = a.at.clone().sub(b.at);
  const basis = (p: Pose) => [new Vector3(1, 0, 0), y.clone(), new Vector3(0, 0, 1)].map((n) => n.applyQuaternion(p.turn));
  const aa = basis(a),
    bb = basis(b);
  const axes = [...aa, ...bb, ...aa.flatMap((v) => bb.map((w) => v.clone().cross(w)))];
  return Math.max(
    ...axes
      .filter((n) => n.lengthSq() > 0.000001)
      .map((n) => {
        n.normalize();
        return Math.abs(n.dot(delta)) - support(a, n) - support(b, n);
      }),
  );
}
const all = [0, 1, 2, 3, 4];
it("separates the five dice at rest, through the shake and at the lip", () => {
  for (let t = 0; t <= 830; t += 7) {
    const dice = all.map((i) => packed(i, t));
    for (const [j, a] of dice.entries()) for (const b of dice.slice(j + 1)) expect(gap(a, b)).toBeGreaterThan(0);
  }
  expect(CUP.mouth).toBeGreaterThan(SIZE);
});
it("settles every subset on the felt with exactly its scored face and without stacking", () => {
  let seed = 89;
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const results = new Set<number>();
  for (let run = 1; run <= 90; run++) {
    const ids = run <= 31 ? all.filter((i) => run & (1 << i)) : all;
    const faces = all.map(() => Math.floor(rnd() * 6) + 1);
    const paths = throwDice(ids, faces, rnd);
    const end = ids.map((i) => sample(i, END_MS, paths.get(i)!));
    for (const [j, p] of end.entries()) {
      expect(p.at.y).toBeCloseTo(SIZE / 2, 3);
      expect(Math.abs(p.at.x) + support(p, new Vector3(1, 0, 0))).toBeLessThan(3.51);
      const up = y.clone().applyQuaternion(upright(faces[ids[j]]).invert()).applyQuaternion(p.turn);
      expect(up.y).toBeCloseTo(1, 5);
      for (const q of end.slice(j + 1)) expect(gap(p, q)).toBeGreaterThan(-0.002);
      results.add(Math.round(p.at.z * 10));
    }
  }
  expect(results.size).toBeGreaterThan(10);
});

it("keeps the dice separate inside the cup, in flight, and on the way back", () => {
  const turn = new Quaternion(),
    centre = new Vector3();
  for (let ms = 0; ms <= 735; ms += 5) {
    cupAt(ms, centre, turn);
    for (const i of all) {
      const b = packed(i, ms);
      const p = b.at.sub(centre).applyQuaternion(turn.clone().invert());
      const r = (b.scale * SIZE) / 2;
      expect(p.y - r).toBeGreaterThanOrEqual(CUP.floor);
      expect(p.y + r).toBeLessThan(CUP.height);
      expect(Math.hypot(Math.abs(p.x) + r, Math.abs(p.z) + r)).toBeLessThan(0.96);
    }
  }
  let seed = 103;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let jump = 0,
    worst = 1,
    load = 1,
    lip = 1;
  for (let test = 0; test < 100; test++) {
    const paths = throwDice(
      all,
      all.map(() => Math.floor(rnd() * 6) + 1),
      rnd,
    );
    for (const path of paths.values())
      for (let k = 1; k < path.length; k++) {
        jump = Math.max(jump, path[k].at.distanceTo(path[k - 1].at));
      }
    for (let ms = 824; ms < END_MS; ms += 4) {
      const dice = all.map((i) => sample(i, ms, paths.get(i)!));
      for (const [j, a] of dice.entries()) {
        if (ms < 975 && a.scale > 0.71) lip = Math.min(lip, POUR_X - CUP.height - a.at.x - support(a, new Vector3(1, 0, 0)));
        for (const b of dice.slice(j + 1)) {
          if (a.at.distanceTo(b.at) > 1.5) continue;
          worst = Math.min(worst, gap(a, b));
        }
      }
    }
    const end = all.map((i) => sample(i, END_MS, paths.get(i)!));
    for (let ms = 0; ms < LOAD_MS; ms += 4) {
      const dice = all.map((i) => reload(i, ms, end[i]));
      for (const [j, a] of dice.entries()) for (const b of dice.slice(j + 1)) load = Math.min(load, gap(a, b));
    }
  }
  expect(jump).toBeLessThan(SIZE * 0.3);
  expect(load).toBeGreaterThan(-0.001);
  expect(lip).toBeGreaterThan(0);
  expect(worst).toBeGreaterThan(0);
});

it("resolves a tap on the actual die after rolling, keeping and rolling again", () => {
  const ray = new Raycaster();
  const shape = block(SIZE, SIZE, SIZE, 0.105, 4);
  const face = new MeshBasicMaterial();
  const dice = all.map(() => new Mesh(shape, face));
  let seed = 102;
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (const [width, height] of [
    [1110, 1000],
    [630, 360],
    [535, 320],
  ]) {
    const canvas = { getBoundingClientRect: () => ({ width, height, left: 0, top: 0 }) } as HTMLCanvasElement;
    const camera = new PerspectiveCamera(FOV, width / height, 0.1, 80);
    frameTray(camera);
    for (const keep of [-1, ...all]) {
      const paths = throwDice(
        all.filter((i) => i !== keep),
        [1, 2, 3, 4, 5],
        rnd,
      );
      for (const i of all) {
        const mesh = dice[i];
        if (i === keep) {
          mesh.position.copy(keptSpot(0));
          mesh.quaternion.copy(upright(i + 1));
        } else {
          const end = sample(i, END_MS, paths.get(i)!);
          mesh.position.copy(end.at);
          mesh.quaternion.copy(end.turn);
        }
        mesh.updateMatrixWorld();
      }
      for (const die of dice) {
        const p = die.position.clone().project(camera);
        const clientX = Math.round(((p.x + 1) * width) / 2),
          clientY = Math.round(((1 - p.y) * height) / 2);
        expect(Math.abs(p.x)).toBeLessThan(1);
        expect(Math.abs(p.y)).toBeLessThan(1);
        aim(ray, { clientX, clientY } as PointerEvent, canvas, camera);
        expect(ray.intersectObjects(dice)[0]?.object === die).toBe(true);
      }
    }
  }
  shape.dispose();
  face.dispose();
});

it("spreads full and partial rolls on both sides of the centre", () => {
  for (const count of [1, 3, 5]) {
    let seed = 77, left = 0, totalX = 0, span = 0;
    const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const trials = 60;
    for (let n = 0; n < trials; n++) {
      const ids = Array.from({ length: count }, (_, i) => (n + i) % 5);
      const faces = all.map(() => Math.floor(random() * 6) + 1);
      const paths = throwDice(ids, faces, random);
      const xs = ids.map((i) => paths.get(i)!.at(-1)!.at.x);
      left += xs.filter((x) => x < 0).length;
      totalX += xs.reduce((a, b) => a + b, 0);
      span += Math.max(...xs) - Math.min(...xs);
    }
    expect(Math.abs(totalX / (count * trials))).toBeLessThan(0.28);
    expect(Math.abs(left / (count * trials) - 0.5)).toBeLessThan(0.15);
    if (count === 5) expect(span / trials).toBeGreaterThan(2.65);
  }
});
