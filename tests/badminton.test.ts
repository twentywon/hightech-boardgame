import { describe, expect, test } from "vitest";
import * as R from "../src/games/badminton/rules";
import * as S from "../src/games/badminton/sim";
import * as N from "../src/games/badminton/net";
import { eyeAt, lookToward, powerOf, yawOf } from "../src/games/badminton/layout";

/** Steps the world until `until` holds or `seconds` pass; the happenings on the way. */
function run(w: S.World, seconds: number, until: (w: S.World, h: S.Happening[]) => boolean = () => false, level: S.Level = "normal") {
  const all: S.Happening[] = [];
  for (let t = 0; t < seconds; t += S.DT) {
    const h = S.step(w, level);
    all.push(...h);
    if (until(w, h)) break;
  }
  return all;
}
/** The power that sends the shuttle `depth` past the net (for my player in these tests). */
const aimed = (_w: S.World, depth: number) => ((depth - 1.3) / (S.HALF_L - 1.1 - 1.3)) * S.DEEP;
const points = (h: S.Happening[]) => h.filter((e): e is Extract<S.Happening, { kind: "point" }> => e.kind === "point");

describe("badminton rules", () => {
  test("rally scoring: the winner of a point serves the next, from the right court when its score is even", () => {
    let s = R.createGame(1, 11);
    expect(R.serverOf(s)).toBe(0);
    expect(R.fromRight(s)).toBe(true);
    s = R.play(s, { from: -1, to: 1, extra: S.OUT })!;
    expect(R.serverOf(s)).toBe(1);
    expect(R.fromRight(s)).toBe(false);
    s = R.play(s, { from: -1, to: 1, extra: S.WON })!;
    expect(R.fromRight(s)).toBe(true);
  });
  test("a game is won by two, but no further than the cap (15 for 11, 30 for 21)", () => {
    let s = R.createGame(1, 11);
    for (let k = 0; k < 10; k++) s = R.play(R.play(s, { from: -1, to: 0, extra: 0 })!, { from: -1, to: 1, extra: 0 })!;
    expect(s.score).toEqual([10, 10]);
    s = R.play(s, { from: -1, to: 0, extra: 0 })!;
    expect(s.winner).toBeNull();
    for (let k = 0; k < 3; k++) s = R.play(R.play(s, { from: -1, to: 1, extra: 0 })!, { from: -1, to: 0, extra: 0 })!;
    expect(s.score).toEqual([14, 13]);
    s = R.play(s, { from: -1, to: 1, extra: 0 })!;
    expect(s.score).toEqual([14, 14]);
    s = R.play(s, { from: -1, to: 1, extra: 0 })!;
    expect(s.winner).toBe(1);
    expect(s.done[0]).toEqual([14, 15]);
    expect(R.capOf(21)).toBe(30);
  });
  test("best of three: games are kept and the match ends at two", () => {
    let s = R.createGame(3, 21);
    for (let g = 0; g < 2; g++) for (let k = 0; k < 21; k++) s = R.play(s, { from: -1, to: 0, extra: 0 })!;
    expect(s.games).toEqual([2, 0]);
    expect(s.winner).toBe(0);
    expect(R.badminton.reason(s)).toContain("이겼습니다");
    expect(R.badminton.create("21").points).toBe(21);
    expect(R.badminton.create("1").points).toBe(11);
  });
});

describe("badminton court", () => {
  test("a quicker swipe sends the shuttle harder and further; it never goes out, long or wide", () => {
    expect(powerOf(0.5)).toBe(0);
    expect(powerOf(4)).toBeLessThan(powerOf(7));
    // Struck from anywhere on my half, at any height: the same swipe lands at the same depth, deeper the quicker.
    const stroke = (p: number, yaw: number, from: { x: number; y: number; z: number }) => {
      const w = S.createWorld(1);
      S.serve(w, 1, true);
      Object.assign(w, { phase: "flying", hitter: 1, served: false });
      w.players[0] = { ...w.players[0], x: from.x, z: from.z + 0.2 };
      w.shuttle = { x: from.x, y: from.y, z: from.z, vx: 0, vy: -1, vz: 0 };
      S.swing(w, 0, p, yaw);
      S.step(w, "normal");
      expect(w.hitter).toBe(0);
      return { end: S.landing(w.shuttle), speed: Math.hypot(w.shuttle.vx, w.shuttle.vy, w.shuttle.vz) };
    };
    for (const from of [{ x: 0, y: 2, z: 3.7 }, { x: -2, y: 0.6, z: 1.5 }, { x: 2.2, y: 2.4, z: 6.2 }]) {
      let last = 0,
        lastSpeed = 0;
      for (const p of [0, 0.3, 0.6, 0.85, 1.1, 1.3, 1.55]) {
        const { end, speed } = stroke(p, 0, from);
        expect(end.net).toBe(false);
        expect(end.z).toBeLessThan(last);
        expect(end.z).toBeGreaterThanOrEqual(-S.HALF_L);
        expect(Math.abs(end.x)).toBeLessThanOrEqual(S.HALF_W);
        expect(speed).toBeGreaterThan(lastSpeed);
        last = end.z;
        lastSpeed = speed;
      }
      // No swipe, however hard, sends it long over the back line.
      expect(stroke(1.5, 0, from).end.z).toBeGreaterThanOrEqual(-S.HALF_L);
      expect(stroke(S.MOST, 0, from).end.z).toBeGreaterThanOrEqual(-S.HALF_L);
      expect(stroke(5, 0, from).end.z).toBeGreaterThanOrEqual(-S.HALF_L);
      // A lean sends it that way; the most lean goes to just inside the side line, never out (the user asked).
      expect(Math.abs(stroke(0.7, 0.3, from).end.x)).toBeLessThan(S.HALF_W);
      expect(stroke(0.7, 0.3, from).end.x).toBeGreaterThan(0.5);
      expect(Math.abs(stroke(0.7, -0.5, from).end.x)).toBeLessThanOrEqual(S.HALF_W - S.IN_SIDE + 0.1);
      expect(Math.abs(stroke(0.7, -0.5, from).end.x)).toBeGreaterThan(S.HALF_W - S.IN_SIDE - 0.3);
    }
    expect(S.depthOf(0)).toBeGreaterThan(1);
    expect(yawOf(40, -200)).toBeGreaterThan(0);
    expect(yawOf(-40, -200)).toBeLessThan(0);
  });
  test("my serve: a gentle swipe drops short into the diagonal service court and wins the point if left", () => {
    const w = S.createWorld(5);
    S.serve(w, 0, true);
    expect(w.players[0].x).toBeGreaterThan(0);
    expect(w.players[1].x).toBeLessThan(0);
    expect(S.swing(w, 0, 0.25, 0)).toBe(true);
    expect(w.phase).toBe("flying");
    expect(w.served).toBe(true);
    // The computer is told to leave it, to see where it lands.
    w.plan = { from: 0, leave: true, smash: false };
    const end = S.landing(w.shuttle);
    expect(end.net).toBe(false);
    expect(S.goodServe(w, end.x, end.z)).toBe(true);
    const got = points(run(w, 6, (_, h) => h.some((e) => e.kind === "point")));
    expect(got[0].to).toBe(0);
  });
  test("a serve into the wrong court is a fault", () => {
    const w = S.createWorld(5);
    S.serve(w, 0, true);
    expect(S.goodServe(w, -1, -4)).toBe(true);
    expect(S.goodServe(w, 1, -4)).toBe(false);
    expect(S.goodServe(w, -1, -1.5)).toBe(false);
  });
  test("a smash is played only from a jump: the jump button, then the swipe in the air", () => {
    const w = S.createWorld(9);
    S.serve(w, 1, true);
    // A high shuttle coming down over my player.
    w.phase = "flying";
    w.hitter = 1;
    w.served = false;
    w.players[0].x = 0;
    w.players[0].z = 3;
    w.plan = null;
    w.shuttle = { x: 0.1, y: 6.5, z: 3.05, vx: 0, vy: -1, vz: 0 };
    expect(S.airborne(w, 0)).toBe(false);
    // The jump button says when: not yet while the shuttle is far above, then a jump begun now meets it.
    expect(S.jumpNow(w)).toBe(false);
    run(w, 3, (w) => S.jumpNow(w));
    expect(S.jumpNow(w)).toBe(true);
    expect(S.jump(w, 0)).toBe(true);
    expect(S.airborne(w, 0)).toBe(true);
    // In the air, the swing is a smash.
    run(w, 0.1);
    S.swing(w, 0, 0.8, 0);
    expect(w.players[0].swing?.smash).toBe(true);
    const h = run(w, 1.2, (w) => w.hitter === 0);
    const hit = h.find((e) => e.kind === "hit");
    expect(hit && hit.kind === "hit" && hit.smash).toBe(true);
    // Fast and steeply down over the net.
    expect(w.shuttle.vy).toBeLessThan(0);
    expect(Math.hypot(w.shuttle.vx, w.shuttle.vy, w.shuttle.vz)).toBeGreaterThan(30);
    const end = S.landing(w.shuttle);
    expect(end.net).toBe(false);
    expect(end.z).toBeLessThan(0);
    // On the floor, the same swing is no smash.
    const v = S.createWorld(9);
    S.serve(v, 1, true);
    Object.assign(v, { phase: "flying", hitter: 1, served: false });
    S.swing(v, 0, 0.8, 0);
    expect(v.players[0].swing?.smash).toBe(false);
  });
  test("a shuttle into the net is the striker's point lost; one left to fall out is the striker's too", () => {
    const w = S.createWorld(3);
    S.serve(w, 1, true);
    Object.assign(w, { phase: "flying", hitter: 0, served: false, plan: { from: 0, leave: true, smash: false } });
    w.shuttle = { x: 0, y: 1, z: 2, vx: 0, vy: 0, vz: -10 };
    const net = points(run(w, 4, (_, h) => h.some((e) => e.kind === "point")));
    expect(net[0]).toEqual({ kind: "point", to: 1, why: S.NET });
    const v = S.createWorld(3);
    S.serve(v, 1, true);
    Object.assign(v, { phase: "flying", hitter: 0, served: false, plan: { from: 0, leave: true, smash: false } });
    v.shuttle = { x: 0, y: 2, z: 3.5, vx: 0, vy: 40, vz: -60 };
    const out = points(run(v, 6, (_, h) => h.some((e) => e.kind === "point")));
    expect(out[0]).toEqual({ kind: "point", to: 1, why: S.OUT });
  });
  test("the computer returns the shuttle, and a seeded rally plays the same each time", () => {
    const play = () => {
      const w = S.createWorld(42),
        log: string[] = [];
      S.serve(w, 1, true);
      for (let t = 0; t < 20 && log.length < 12; t += S.DT) {
        // My player swings whenever the shuttle comes into reach (a medium swipe).
        if (w.phase === "flying" && w.hitter === 1 && !w.players[0].swing && S.inReach(w, 0)) S.swing(w, 0, aimed(w, 4.5), 0);
        for (const e of S.step(w, "normal")) if (e.kind === "hit" || e.kind === "point") log.push(`${e.kind}:${"side" in e ? e.side : e.to}`);
        if (w.phase === "dead") break;
      }
      return log;
    };
    const a = play();
    expect(a.filter((e) => e === "hit:1").length).toBeGreaterThan(1);
    expect(a.filter((e) => e === "hit:0").length).toBeGreaterThan(0);
    expect(play()).toEqual(a);
  });
  test("my player runs to the shuttle by itself and the computer lets a shuttle go that is clearly out", () => {
    const w = S.createWorld(7);
    S.serve(w, 1, true);
    Object.assign(w, { phase: "flying", hitter: 1, served: false });
    w.shuttle = { x: -1.5, y: 2.2, z: -2, vx: -1.5, vy: 6, vz: 11 };
    const before = { ...w.players[0] };
    run(w, 0.6);
    expect(Math.hypot(w.players[0].x - before.x, w.players[0].z - before.z)).toBeGreaterThan(0.5);
    const v = S.createWorld(7);
    S.serve(v, 0, true);
    Object.assign(v, { phase: "flying", hitter: 0, served: false, plan: null });
    v.shuttle = { x: 0, y: 2, z: 3, vx: 0, vy: 30, vz: -55 };
    // My shot goes long: the computer does not touch it, and the point is its own.
    const h = run(v, 6, (_, h) => h.some((e) => e.kind === "point"), "hard");
    expect(h.some((e) => e.kind === "hit")).toBe(false);
    expect(points(h)[0]).toEqual({ kind: "point", to: 1, why: S.OUT });
  });
  test("no shuttle goes out: every stroke, smash and serve, mine or the computer's, comes down in", () => {
    /** Where the shuttle comes down once nobody plays it any more (both sides people who do not swing), or null. */
    const landed = (w: S.World) => {
      w.people = [true, true];
      const h = run(w, 8, (_, h) => h.some((e) => e.kind === "land"));
      const land = h.find((e) => e.kind === "land") as { in: boolean } | undefined;
      return { land, net: h.some((e) => e.kind === "net"), point: points(h)[0] };
    };
    let checked = 0;
    // My strokes: every power and lean, struck low, high and from a jump (a smash), from the middle and the sides.
    for (const power of [0, 0.4, 0.85, 1.2, 1.7, 3])
      for (const yaw of [-0.6, -0.5, -0.3, 0, 0.3, 0.5, 0.6])
        for (const [x, height, jump] of [[0, 0.8, false], [-2.2, 1.6, false], [2.2, 2.4, false], [0.5, 2.9, true], [-1.8, 3.1, true]] as const) {
          const w = S.createWorld(3);
          Object.assign(w, { phase: "flying", hitter: 1 });
          Object.assign(w.players[0], { x, z: 4, y: jump ? 0.4 : 0, vy: 0 });
          w.shuttle = { x, y: height, z: 3.9, vx: 0, vy: -0.5, vz: 0.5 };
          S.swing(w, 0, power, yaw);
          run(w, 0.3, (w) => w.hitter === 0);
          if (w.hitter !== 0) continue;
          const end = landed(w);
          if (end.net) continue;
          expect(end.land?.in, `${power} ${yaw} ${x} ${height} ${jump}`).toBe(true);
          checked++;
        }
    expect(checked).toBeGreaterThan(150);
    // My serves, from both courts, whatever the swipe: into the right service court.
    for (const even of [true, false])
      for (const power of [0, 0.5, 1, 1.7, 3])
        for (const yaw of [-0.6, -0.3, 0, 0.3, 0.6]) {
          const w = S.createWorld(4);
          S.serve(w, 0, even);
          S.swing(w, 0, power, yaw);
          const end = landed(w);
          if (end.net) continue;
          expect(end.point?.why, `serve ${even} ${power} ${yaw}`).toBe(S.WON);
        }
    // The computer's strokes and serves, at every level, over many seeds.
    for (const level of ["easy", "normal", "hard"] as const)
      for (let seed = 1; seed <= 40; seed++) {
        const w = S.createWorld(seed);
        S.serve(w, 1, seed % 2 === 0);
        run(w, 4, (w) => w.phase === "flying", level);
        const serve = landed(w);
        if (!serve.net) expect(serve.point?.why, `${level} serve ${seed}`).toBe(S.WON);
        const v = S.createWorld(seed);
        Object.assign(v, { phase: "flying", hitter: 0, served: false });
        v.people = [true, false];
        v.shuttle = { x: (seed % 5) - 2, y: 2.2, z: -2, vx: 0, vy: 3, vz: -4 };
        run(v, 3, (w) => w.hitter === 1, level);
        if (v.hitter !== 1) continue;
        const end = landed(v);
        if (!end.net) expect(end.land?.in, `${level} stroke ${seed}`).toBe(true);
      }
  });
  test("a shuttle sent high goes up and comes down quicker than a low one, to the same place", () => {
    /** My stroke of `power` at a shuttle at `height`: how high it goes, how long it flies (s), and where it lands. */
    const stroke = (power: number, height: number) => {
      const w = S.createWorld(1);
      Object.assign(w, { phase: "flying", hitter: 1 });
      w.shuttle = { x: 0, y: height, z: 3, vx: 0, vy: -1, vz: 0 };
      Object.assign(w.players[0], { x: 0, z: 3.2 });
      S.swing(w, 0, power, 0);
      for (let k = 0; k < 20 && w.hitter !== 0; k++) S.step(w, "normal");
      expect(w.hitter).toBe(0);
      const top = S.topOf(w.shuttle),
        end = S.landing(w.shuttle),
        slow = S.landing({ ...w.shuttle, pace: S.PACE });
      return { top, time: end.t / w.shuttle.pace!, slowTime: slow.t / S.PACE, end, slow, pace: w.shuttle.pace! };
    };
    // A drive met high stays low and keeps its pace.
    const flat = stroke(0.5, 2.2);
    expect(flat.top).toBeLessThan(S.LOW_TOP);
    expect(flat.pace).toBeCloseTo(S.PACE, 9);
    // A deep lift from low goes up over 6 m: it flies half as fast again, a third less time, landing where it did.
    const lift = stroke(1.2, 0.6);
    expect(lift.top).toBeGreaterThan(S.HIGH_TOP);
    expect(lift.pace).toBeCloseTo(S.HIGH_PACE, 9);
    expect(lift.time).toBeLessThan(lift.slowTime * 0.7);
    expect(lift.time).toBeLessThan(3.3);
    // Still aimed by the swipe alone: it comes down as deep as `depthOf` says, as the slow one did.
    expect(lift.end.z).toBeCloseTo(-S.depthOf(1.2), 1);
    expect(Math.abs(lift.end.x)).toBeLessThan(0.05);
    // Between, the higher, the quicker.
    expect(S.paceOf(4)).toBeGreaterThan(S.paceOf(3.5));
    expect(S.paceOf(4)).toBeLessThan(S.HIGH_PACE);
  });
});

describe("badminton over Wi-Fi", () => {
  test("the computer can stand in on either side, and a person can play the far side", () => {
    // The computer on the near side against a person on the far side who swings whenever it can.
    const w = S.createWorld(11);
    w.people = [false, true];
    S.serve(w, 0, true);
    const by = [0, 0];
    for (let t = 0; t < 30 && by[0] + by[1] < 8; t += S.DT) {
      if (w.phase === "flying" && w.hitter === 0 && !w.players[1].swing && S.inReach(w, 1)) S.swing(w, 1, 0.6, 0);
      for (const e of S.step(w, "normal")) if (e.kind === "hit") by[e.side]++;
      if (w.phase === "dead" && w.dead > 1) S.serve(w, w.server, true);
    }
    expect(by[0]).toBeGreaterThan(1);
    expect(by[1]).toBeGreaterThan(1);
    // The far side's strokes land in the near half.
    const v = S.createWorld(4);
    v.people = [true, true];
    S.serve(v, 1, true);
    expect(S.swing(v, 1, 0.3, 0)).toBe(true);
    expect(v.served).toBe(true);
    const end = S.landing(v.shuttle);
    expect(end.z).toBeGreaterThan(0);
    expect(S.goodServe(v, end.x, end.z)).toBe(true);
  });
  test("the court's state and a guest's controls travel as numbers, and a guest's swipes and jumps are taken once", () => {
    const w = S.createWorld(8);
    S.serve(w, 1, false);
    const counts = { ...N.noCounts(), hits: 4, smashes: [1, 2] as [number, number], lands: 3 },
      snap = N.readSnap(N.snapOf(w, counts))!;
    expect(snap.phase).toBe("ready");
    expect(snap.server).toBe(1);
    expect(snap.even).toBe(false);
    expect(snap.players[1].x).toBeCloseTo(w.players[1].x, 3);
    expect(snap.shuttle.z).toBeCloseTo(w.shuttle.z, 3);
    expect(snap.counts).toEqual(counts);
    expect(N.readSnap(N.snapOf(w, counts).slice(1))).toBeNull();
    expect(N.readInput(N.inputOf(2, 0.7, -0.2, 1))).toEqual({ swings: 2, power: 0.7, yaw: -0.2, jumps: 1 });
    expect(N.readInput([1, 2])).toBeNull();
    // The guest's first swipe serves its side's serve; the same count again does nothing.
    w.people = [true, true];
    let taken = N.takeInput(w, 1, N.readInput(N.inputOf(1, 0.3, 0, 0)), { swings: 0, jumps: 0 });
    expect(w.phase).toBe("flying");
    expect(w.hitter).toBe(1);
    taken = N.takeInput(w, 1, N.readInput(N.inputOf(1, 0.3, 0, 0)), taken);
    expect(taken).toEqual({ swings: 1, jumps: 0 });
    // A guest whose court was built again counts from nothing: the tally starts again, and its next swipe counts.
    const again = S.createWorld(8);
    S.serve(again, 1, false);
    again.people = [true, true];
    expect(N.takeInput(again, 1, N.readInput(N.inputOf(0, 0, 0, 0)), { swings: 6, jumps: 2 })).toEqual({ swings: 0, jumps: 0 });
    expect(again.phase).toBe("ready");
    N.takeInput(again, 1, N.readInput(N.inputOf(1, 0.3, 0, 0)), { swings: 0, jumps: 0 });
    expect(again.phase).toBe("flying");
  });
});

describe("shuttle flight and racket view", () => {
  test("hard shots converge to the same landing when the time step is halved", () => {
    for (const speed of [13, 26, 48]) {
      const shot = { x: .25, y: 2.7, z: 3.5, vx: 1.6, vy: 3.8, vz: -speed };
      const coarse = S.landing(shot), fine = S.landing(shot, S.DT / 2);
      expect(Math.abs(coarse.z-fine.z)).toBeLessThan(.002);
      expect(coarse.net).toBe(fine.net);
    }
  });
  test("net height and camera orientation mirror on the two sides", () => {
    expect(S.netHeight(0)).toBeCloseTo(1.53);
    expect(S.netHeight(S.POST)).toBeCloseTo(1.55);
    for (const y of [.2, 2, 5, 7.7]) {
      const a = lookToward({x:.8,y:0,z:3}, {x:-.7,y,z:2.7}, 2);
      const b = lookToward({x:-.8,y:0,z:-3}, {x:.7,y,z:-2.7}, 2, 1);
      expect(a.x).toBeCloseTo(-b.x);
      expect(a.y).toBeCloseTo(b.y);
      expect(a.z).toBeLessThan(0);
      expect(b.z).toBeGreaterThan(0);
    }
    const jump = eyeAt({ x:0, y:.55, z:4 }, 2).y-eyeAt({x:0,y:0,z:4}, 2).y;
    expect(jump).toBeGreaterThan(0);
    expect(jump).toBeLessThan(.3);
  });
});

describe("computer defence at the body", () => {
  function drive(receiver: 0 | 1, seed: number, fast: boolean) {
    const w = S.createWorld(seed);
    const direction = receiver === 1 ? -1 : 1;
    w.people = [receiver === 1, receiver === 0];
    w.phase = "flying";
    w.hitter = receiver === 1 ? 0 : 1;
    w.smash = fast;
    const z = (fast ? 1.35 : S.BASE) * direction;
    Object.assign(w.players[receiver], {z, goal:{x:0,z}});
    w.shuttle = fast
      ? { x:.2, y:2.3, z:-direction*.6, vx:0, vy:-6.5, vz:direction*29 }
      : { x:0, y:1.9, z:-direction*.8, vx:0, vy:2, vz:direction*14 };
    return w;
  }
  for (const level of ["easy","normal","hard"] as const) {
    test(`${level} protects both sides without a random miss or a premature cross-net hit`, () => {
      for (const cpu of [0,1] as const) for (const fast of [true,false]) for (const seed of [1,4000,125567,938772]) {
        const w = drive(cpu, seed, fast);
        expect(Math.abs(S.landing(w.shuttle).z)).toBeLessThan(S.HALF_L);
        const events = run(w,2, state => state.hitter === cpu, level);
        expect(events.some(e=>e.kind==="whiff")).toBe(false);
        expect(events.filter(e=>e.kind==="hit")).toHaveLength(1);
        expect(S.sideOf(w.shuttle.z)).toBe(cpu);
        expect(Math.hypot(w.shuttle.x-w.players[cpu].x,w.shuttle.z-w.players[cpu].z)).toBeLessThanOrEqual(S.REACH);
        if (fast) {
          expect(w.time).toBeLessThan(S.LEVELS[level].react);
          expect(S.landing(w.shuttle).net).toBe(false);
        }
      }
    });
  }
  test("central returns clear the tape and stay in court, including for a substitute on the near side", () => {
    for (const cpu of [0,1] as const) for (const level of ["easy","normal","hard"] as const) {
      for (const [velocity, vy, x, depth] of [[14,-2,.34,3.6],[19,-5.7,-.5,3.6],[23,-4,0,4.4],[23,-4,-.27,4.4]]) {
        const w = drive(cpu, 1, false);
        const dir = cpu === 1 ? -1 : 1;
        const z = dir * depth;
        Object.assign(w.players[cpu], {z, goal:{x:0,z}});
        w.shuttle = {x, y:2.55, z:-dir*.85, vx:0, vy, vz:dir*velocity};
        run(w,2,state => state.hitter===cpu,level);
        expect(w.hitter).toBe(cpu);
        const reply = S.landing(w.shuttle);
        expect(reply.net).toBe(false);
        expect(S.sideOf(reply.z)).not.toBe(cpu);
        expect(Math.abs(reply.z)).toBeLessThan(S.HALF_L);
        expect(Math.abs(reply.x)).toBeLessThan(S.HALF_W);
      }
    }
  });
  test("a wide shot, a net fault and a human receiver get no automatic block", () => {
    for (const mode of ["wide","net","human"]) {
      const w = drive(1,1,true);
      if (mode==="wide") w.shuttle.x=2.25;
      if (mode==="net") w.shuttle.y=1.2;
      if (mode==="human") w.people=[true,true];
      const events = run(w,2,state => state.phase==="dead","easy");
      expect(events.some(e=>e.kind==="hit")).toBe(false);
      expect(points(events)[0]?.to).toBe(mode==="net" ? 1 : 0);
    }
  });
});
