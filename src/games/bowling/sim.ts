/**
 * Ten-pin bowling on one lane, as a small physics of its own, free of Three.js and the page: the rules run a throw
 * through it to learn which pins fell, and the view runs the very same steps to show it. Everything moves in fixed
 * slices (`DT`), so the same throw at the same pins always ends the same way.
 *
 * Distances are in metres along a lane of the real size, seen from above: `x` across it (to the bowler's right),
 * `d` down it from the foul line and `y` above the deck.
 *
 * - The ball is a sphere that skids through the oil of the front of the lane and hooks when it reaches the dry back
 *   end, as far as its spin lasts, then rolls on. Past the edge of the lane it drops into the gutter and touches
 *   nothing more.
 * - The pin has a round foot, belly, shoulder, neck and head. Contacts are tested at their actual heights so
 *   that a head can swing over the ball, or a flying pin clear one on its side. The shock changes the slide
 *   of its foot and its lean, according to the height of contact. A light graze just rocks it on its base.
 * - Past the tipping point gravity pulls the head down. On landing it bounces and slides, spinning about its
 *   middle with the twist from glancing blows. Its head can still sweep the feet from under a standing pin.
 * - Pins bounce off the kickbacks at the sides of the deck and drop into the pit behind it. A pin pushed off the
 *   deck into a gutter cannot stand there.
 */
export const LANE_HALF = 0.527,
  GUTTER = 0.235,
  /** The kickbacks: the walls at the sides of the pin deck. */
  KICK = LANE_HALF + GUTTER,
  /** From the foul line to the head pin, and from row to row and pin to pin of the rack. */
  HEAD = 18.288,
  ROW = 0.2639,
  SPACE = 0.3048,
  /** Where the pin deck ends and the pit begins, and the curtain at the back of the pit. */
  DECK_END = HEAD + 0.869,
  PIT_END = DECK_END + 0.95,
  /** The oil laid on the front of the lane: the ball skids there and hooks after it. */
  OIL = 12.2,
  BALL_R = 0.108,
  BALL_M = 6.8,
  PIN_R = 0.06,
  PIN_H = 0.381,
  /** Lighter than the rule book's pin (about 1.5 kg), so that the pins fly and scatter livelier. */
  PIN_M = 1.3,
  /** The ball lies here before it is thrown, just behind the foul line. */
  START_D = -0.3,
  DT = 1 / 360,
  /** A throw is run for at most this long. */
  MAX_TIME = 7.5;
/** How far a pin may lean and still come back upright. */
export const TIP = 0.18;
/** The leaning at which a falling pin is lying on the deck. */
const LIE = Math.PI / 2 + 0.12;
/** Centres and radii sampled along the same profile as the turned pin mesh in alley.ts. */
const PROFILE = [
  [0.03, 0.035], [0.071, 0.052], [0.114, PIN_R], [0.159, 0.055], [0.197, 0.038],
  [0.232, 0.024], [0.265, 0.023], [0.299, 0.029], [0.347, 0.032],
];
/** How fast gravity takes a leaning pin down (3g/2h for a rod pivoting on its foot). */
const FALL = (3 * 9.81) / (2 * PIN_H);
/** How much a pin leans for each metre a second it is pushed. */
const KNOCK = { ball: 1.28, pin: 2.6 };
/** A fallen pin's turning inertia about its middle, and a falling one's about its foot, over its mass. */
const LYING_I = (PIN_H * PIN_H) / 12,
  FOOT_I = (PIN_H * PIN_H) / 3;
const BALL_DRAG = { oil: 0.12, dry: 0.42 },
  PIN_DRAG = { up: 4.2, lying: 2.0, spin: 6.5 };
/**
 * How much of their speed toward each other things keep in a knock: the ball and a pin, two pins standing or
 * falling, a lying pin and anything; a pin and a kickback; a pin coming down on the deck.
 */
const BOUNCE = { ball: 0.6, pins: 0.66, lying: 0.5, wall: 0.5, deck: 0.38 };
/** A knock harder than `from` (metres a second) throws a pin up, at `lift` of the knock's speed and at most `most`. */
const FLY = { from: 1.5, lift: 0.26, most: 2.4 };
/** Sideways pull of the hook in the dry back end (m/s²), for each spin: none, to the left, to the right. */
export const HOOK = [0, -1.15, 1.15];
/** How much sideways speed a spin can give before the ball has rolled out and goes straight on. */
const SPIN_BUDGET = 0.62;
/** The ten spots of the rack, pin 1 first: 1 at the front, 2 and 3 behind it, then 4–6 and 7–10, left to right. */
export const SPOTS: { x: number; d: number }[] = [
  [0, 0],
  [-0.5, 1],
  [0.5, 1],
  [-1, 2],
  [0, 2],
  [1, 2],
  [-1.5, 3],
  [-0.5, 3],
  [0.5, 3],
  [1.5, 3],
].map(([across, row]) => ({ x: across * SPACE, d: HEAD + row * ROW }));
/** A pin standing for the next ball: its number (1–10), where it stands and its weight. */
export interface Spot {
  id: number;
  x: number;
  d: number;
  m: number;
}
export interface Throw {
  /** Where the ball is set on the approach, across the lane. */
  x: number;
  /** Its direction from straight down the lane, in radians, positive to the right. */
  angle: number;
  /** Its speed at release, metres a second. */
  speed: number;
  /** 0 straight, 1 hooking to the left, 2 to the right. */
  spin: number;
}
export interface Ball {
  x: number;
  d: number;
  vx: number;
  vd: number;
  /** The sideways pull of its hook, and how much of its spin is left to give. */
  hook: number;
  budget: number;
  gutter: boolean;
  /** Dropped into the pit. */
  gone: boolean;
  /** How far it has rolled, for its turning. */
  rolled: number;
}
/** What a pin is doing: standing (perhaps rocking), falling, lying, or gone into the pit. */
export const UP = 0,
  FALLING = 1,
  LYING = 2,
  OUT = 3;
export interface Pin {
  id: number;
  m: number;
  mode: number;
  /** The foot of a standing or falling pin; the middle of a lying one. */
  x: number;
  d: number;
  vx: number;
  vd: number;
  /** Standing or falling: the lean as a vector (its length the angle, its direction the way it leans). Lying: the way from foot to head. */
  tx: number;
  td: number;
  /** Standing or falling: how fast the lean changes, as a vector. Lying: `wx` is how fast it turns about the upright. */
  wx: number;
  wd: number;
  /** Height off the deck, and its speed up: a pin struck hard flies a little. */
  y: number;
  vy: number;
  /** It has been touched by something. */
  hit: boolean;
  /** A leaning pin can rest only if something supports it this step. */
  held?: boolean;
  /** At the lip of the pit, keep the last orientation and time for the flight beyond it. */
  exit?: { at: number; lying: boolean };
}
export interface World {
  ball: Ball;
  pins: Pin[];
  time: number;
  steps: number;
  /** Knocks heard so far (strikes harder than a tap), the hardest since it was last read, and when the ball first met a pin. */
  knocks: number;
  force: number;
  struck: number;
  /** When the ball dropped into the gutter, or -1. */
  guttered: number;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** A full rack: the ten pins on their spots, each a little off it and a little heavier or lighter as `random` says. */
export function rack(random?: () => number): Spot[] {
  const r = random ?? (() => 0.5);
  return SPOTS.map((spot, k) => ({
    id: k + 1,
    x: spot.x + (r() - 0.5) * 0.008,
    d: spot.d + (r() - 0.5) * 0.008,
    m: PIN_M * (1 + (r() - 0.5) * 0.06),
  }));
}
export function createWorld(standing: Spot[], t: Throw): World {
  const speed = clamp(t.speed, 0.5, 14);
  return {
    ball: {
      x: t.x,
      d: START_D,
      vx: Math.sin(t.angle) * speed,
      vd: Math.cos(t.angle) * speed,
      hook: HOOK[t.spin] ?? 0,
      budget: t.spin ? SPIN_BUDGET : 0,
      gutter: false,
      gone: false,
      rolled: 0,
    },
    pins: standing.map((s) => ({ id: s.id, m: s.m, mode: UP, x: s.x, d: s.d, vx: 0, vd: 0, tx: 0, td: 0, wx: 0, wd: 0, y: 0, vy: 0, hit: false })),
    time: 0,
    steps: 0,
    knocks: 0,
    force: 0,
    struck: -1,
    guttered: -1,
  };
}
/** The ball's way for one slice: skid, hook in the dry, the gutter, the pit. */
function moveBall(b: Ball, world: World) {
  if (b.gone) return;
  if (b.gutter) {
    // In the gutter it runs on to the pit, drawn to the middle of the channel.
    const middle = Math.sign(b.x) * (LANE_HALF + GUTTER / 2);
    b.vx = (middle - b.x) * 6;
    b.vd = Math.max(1, b.vd - 0.2 * DT);
  } else {
    const speed = Math.hypot(b.vx, b.vd),
      dry = clamp((b.d - (OIL - 1.2)) / 2.6, 0, 1);
    if (speed > 0.05) {
      let norm = speed;
      if (b.hook && b.budget > 0 && dry > 0) {
        // Sideways to the way it goes (to the right of it for a positive hook).
        const pull = b.hook * dry * DT,
          across = (pull * b.vd) / speed,
          along = (-pull * b.vx) / speed;
        b.vx += across;
        b.vd += along;
        b.budget -= Math.abs(pull);
        // The turn keeps the speed: what the pull added along the way is taken off again.
        const now = Math.hypot(b.vx, b.vd);
        b.vx *= speed / now;
        b.vd *= speed / now;
        norm = Math.hypot(b.vx, b.vd);
      }
      const slowed = Math.max(0, speed - (BALL_DRAG.oil + (BALL_DRAG.dry - BALL_DRAG.oil) * dry) * DT);
      const k = slowed / norm;
      b.vx *= k;
      b.vd *= k;
    } else b.vx = b.vd = 0;
  }
  b.x += b.vx * DT;
  b.d += b.vd * DT;
  b.rolled += Math.hypot(b.vx, b.vd) * DT;
  if (!b.gutter && Math.abs(b.x) > LANE_HALF) {
    b.gutter = true;
    world.guttered = world.time;
  }
  // Past the deck it drops into the pit and is gone a little after.
  if (b.d > DECK_END + 0.6) b.gone = true;
}
const tilt = (p: Pin) => Math.hypot(p.tx, p.td);
/** Elevation of the foot while rolling from its rim onto the pin's belly, then the crown. */
function support(theta: number) {
  const c = Math.cos(theta);
  return Math.max(0.026 * Math.sin(theta), PIN_R - 0.114 * c, 0.032 - 0.347 * c);
}
/** The pin's lean, gravity and the deck for one slice. */
function movePin(p: Pin, time: number) {
  p.held = false;
  if (p.mode === OUT) return;
  if (p.mode === UP) {
    const theta = tilt(p);
    if (theta > TIP) {
      p.mode = FALLING;
    } else {
      // Rocking on the edge of its foot: drawn back upright, losing a little each time.
      if (theta > 1e-6) {
        const back = FALL * Math.sin(TIP - theta) * 0.35 * DT;
        p.wx -= (back * p.tx) / theta;
        p.wd -= (back * p.td) / theta;
      }
      const keep = 1 - 5 * DT;
      p.wx *= keep;
      p.wd *= keep;
      p.tx += p.wx * DT;
      p.td += p.wd * DT;
      if (Math.hypot(p.tx, p.td) < 0.004 && Math.hypot(p.wx, p.wd) < 0.08) p.tx = p.td = p.wx = p.wd = 0;
    }
  }
  if (p.mode === FALLING) {
    let theta = tilt(p);
    const ux = p.tx / theta,
      ud = p.td / theta;
    let omega = p.wx * ux + p.wd * ud;
    omega = Math.min(30, omega + FALL * Math.sin(theta - TIP) * DT);
    theta += omega * DT;
    if (theta < TIP * 0.6 && omega < 0) {
      // Knocked back the other way: it rights itself.
      p.mode = UP;
      theta = Math.max(0, theta);
    }
    if (theta >= LIE) {
      // Shift the pivot from the foot to the middle without moving the pin.
      p.mode = LYING;
      p.x += ux * PIN_H * 0.5 * Math.sin(LIE);
      p.d += ud * PIN_H * 0.5 * Math.sin(LIE);
      p.tx = ux;
      p.td = ud;
      p.wx = 0;
      p.wd = 0;
      if (p.y <= 0) p.vy = Math.min(0.9, omega * 0.05);
    } else {
      p.tx = ux * theta;
      p.td = ud * theta;
      p.wx = ux * omega;
      p.wd = ud * omega;
    }
  }
  // The deck holds it back unless it is in the air.
  if (p.y <= 0) {
    const speed = Math.hypot(p.vx, p.vd);
    if (speed > 0) {
      const k = Math.max(0, speed - (p.mode === LYING ? PIN_DRAG.lying : PIN_DRAG.up) * DT) / speed;
      p.vx *= k;
      p.vd *= k;
    }
    if (p.mode === LYING) p.wx = Math.sign(p.wx) * Math.max(0, Math.abs(p.wx) - PIN_DRAG.spin * DT);
  }
  if (p.mode === LYING && p.wx) {
    const a = p.wx * DT,
      c = Math.cos(a),
      s = Math.sin(a),
      tx = p.tx * c - p.td * s,
      td = p.tx * s + p.td * c;
    p.tx = tx;
    p.td = td;
  }
  p.x += p.vx * DT;
  p.d += p.vd * DT;
  if (p.y > 0 || p.vy > 0) {
    p.vy -= 9.81 * DT;
    p.y += p.vy * DT;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = p.vy < -0.4 ? -p.vy * BOUNCE.deck : 0;
    }
  }
  // Pushed off the deck into a gutter, a pin cannot stand: it falls outward.
  if (p.mode === UP && Math.abs(p.x) > LANE_HALF) {
    const out = Math.sign(p.x);
    p.mode = FALLING;
    p.tx = out * (TIP + 0.01);
    p.td = 0;
    p.wx = out * 3;
    p.wd = 0;
  }
  if (p.d > DECK_END + 0.03) {
    p.exit = { at: time + DT, lying: p.mode === LYING };
    p.mode = OUT;
  }
}
/** Foot and axis shared by the contact solver and the rendered pin. */
export function pinPose(p: Pin) {
  const down = p.mode === LYING || p.exit?.lying,
    lean = down ? LIE : tilt(p),
    ux = down ? p.tx : lean ? p.tx / lean : 0,
    ud = down ? p.td : lean ? p.td / lean : 1,
    offset = down ? PIN_H * 0.5 * Math.sin(lean) : 0;
  return { id: p.id, mode: p.mode, x: p.x - ux * offset, d: p.d - ud * offset, y: p.y + support(lean), ux, ud, lean };
}
/** Each body is a union of round lobes. A short horizontal bounding box rejects distant pairs. */
interface Lobe {
  x: number;
  d: number;
  y: number;
  r: number;
}
interface Body {
  ball?: Ball;
  pin?: Pin;
  lobes: Lobe[];
  left: number;
  right: number;
  near: number;
  far: number;
}
// Allocate the contact shapes once per throw, outside the serializable world.
// The solver updates the same lobes as pins move at 360 Hz.
const contactBuffers = new WeakMap<World, { ball: Body; pins: Body[]; active: Body[] }>();
function shape(radii: number[]): Body {
  const lobes = radii.map((r) => ({ x: 0, d: 0, y: 0, r }));
  return { lobes, left: 0, right: 0, near: 0, far: 0 };
}
const pinRadii = PROFILE.map(([, r]) => r);
function ballBody(body: Body, ball: Ball) {
  const { x, d } = ball;
  body.ball = ball;
  body.lobes[0].x = x;
  body.lobes[0].d = d;
  body.lobes[0].y = BALL_R;
  body.left = x - BALL_R;
  body.right = x + BALL_R;
  body.near = d - BALL_R;
  body.far = d + BALL_R;
}
function pinBody(body: Body, p: Pin) {
  const pose = pinPose(p),
    sin = Math.sin(pose.lean),
    dx = pose.ux * sin,
    dd = pose.ud * sin,
    dy = Math.cos(pose.lean);
  body.pin = p;
  body.left = body.near = Infinity;
  body.right = body.far = -Infinity;
  for (let i = 0; i < PROFILE.length; i++) {
    const h = PROFILE[i][0],
      l = body.lobes[i];
    l.x = pose.x + h * dx;
    l.d = pose.d + h * dd;
    l.y = pose.y + h * dy;
    body.left = Math.min(body.left, l.x - l.r);
    body.right = Math.max(body.right, l.x + l.r);
    body.near = Math.min(body.near, l.d - l.r);
    body.far = Math.max(body.far, l.d + l.r);
  }
}
function move(body: Body, dx: number, dd: number) {
  const target = body.ball ?? body.pin!;
  target.x += dx;
  target.d += dd;
  for (const l of body.lobes) {
    l.x += dx;
    l.d += dd;
  }
  body.left += dx;
  body.right += dx;
  body.near += dd;
  body.far += dd;
}
/** Resolve the deepest overlap only, so one blow to a pin never counts as a blow to every lobe. */
function contact(a: Body, b: Body) {
  if (a.left >= b.right || b.left >= a.right || a.far <= b.near || b.far <= a.near) return;
  let overlap = 0,
    first: Lobe | undefined,
    second: Lobe | undefined;
  for (const l of a.lobes) {
    for (const r of b.lobes) {
      const reach = l.r + r.r,
        y = l.y - r.y,
        x = l.x - r.x,
        d = l.d - r.d,
        dist2 = x * x + d * d + y * y;
      if (dist2 >= (reach - overlap) ** 2) continue;
      overlap = reach - Math.sqrt(dist2);
      first = l;
      second = r;
    }
  }
  if (first && second) return { first, second, overlap };
}
/** A falling pin pivots at its foot. A horizontal pin spins about its middle. */
function lever(p: Pin, l: Lobe, nx: number, nd: number) {
  if (p.mode === LYING) return (l.x - p.x) * nd - (l.d - p.d) * nx;
  const theta = tilt(p);
  return ((l.y - p.y - support(theta)) * (nx * p.tx + nd * p.td)) / theta;
}
function normal(body: Body, l: Lobe, nx: number, nd: number) {
  const v = body.ball ?? body.pin!,
    speed = v.vx * nx + v.vd * nd;
  if (!body.pin) return { speed, give: 1 / BALL_M, torque: 0 };
  const p = body.pin;
  if (p.mode === UP) return { speed, give: 1 / p.m, torque: 0 };
  const arm = lever(p, l, nx, nd),
    inertia = p.mode === LYING ? LYING_I : FOOT_I,
    omega = p.mode === LYING ? p.wx : (p.wx * p.tx + p.wd * p.td) / tilt(p);
  return { speed: speed + arm * omega, give: (1 + arm * arm / inertia) / p.m, torque: arm / inertia };
}
function push(body: Body, l: Lobe, nx: number, nd: number, impulse: number, torque: number, world: World, ball = false) {
  if (body.ball) {
    body.ball.vx += (nx * impulse) / BALL_M;
    body.ball.vd += (nd * impulse) / BALL_M;
    return;
  }
  const p = body.pin!,
    dv = impulse / p.m;
  p.hit = true;
  p.vx += nx * dv;
  p.vd += nd * dv;
  if (p.mode === UP) {
    // A heavy ball drives the pin across the deck. A pin clipping it higher up tips it more.
    const turn = dv * (ball ? KNOCK.ball : KNOCK.pin) * clamp((l.y - p.y) / 0.114, 0.5, 2);
    p.wx += nx * turn;
    p.wd += nd * turn;
  } else if (p.mode === FALLING) {
    const turn = (torque * dv) / tilt(p);
    p.wx += p.tx * turn;
    p.wd += p.td * turn;
  } else p.wx = clamp(p.wx + torque * dv, -40, 40);
  const strength = Math.abs(dv);
  if (strength > FLY.from && p.y <= 0) p.vy = Math.max(p.vy, Math.min(FLY.most, strength * FLY.lift));
  if (strength > 0.6) world.knocks++;
  world.force = Math.max(world.force, strength);
}
/** Vertical contacts are special: separating crossing shafts in the horizontal plane makes
 * a falling pin pass through one on its side. Let the upper pin tip back or bounce off. */
function landOn(top: Body, lower: Body, at: Lobe, overlap: number, nx: number, nd: number, vn: number) {
  const p = top.pin;
  if (!p) return false;
  if (p.mode === FALLING && lower.pin?.mode === LYING) {
    const theta = tilt(p),
      ux = p.tx / theta,
      ud = p.td / theta,
      arm = (at.x - p.x) * ux + (at.d - p.d) * ud,
      omega = ux * p.wx + ud * p.wd;
    if (arm > 0.08 && omega > 0) {
      const lift = Math.min(theta - TIP * 0.5, overlap / arm);
      p.tx -= ux * lift;
      p.td -= ud * lift;
      p.wx *= -BOUNCE.deck;
      p.wd *= -BOUNCE.deck;
      pinBody(top, p);
      return true;
    }
  }
  // An airborne pin rebounds and slips off. Close to the deck, let friction bring it to rest.
  if (p.y <= 0.006) return false;
  if (p.vy < 0) {
    p.vy = p.vy < -0.45 ? -p.vy * BOUNCE.deck : 0;
    const slip = clamp(0.35 - vn, 0, 1.5);
    p.vx += nx * slip;
    p.vd += nd * slip;
  }
  p.y += overlap;
  for (const l of top.lobes) l.y += overlap;
  return true;
}
function collide(a: Body, b: Body, world: World) {
  const hit = contact(a, b);
  if (!hit) return;
  if (a.pin) a.pin.held = true;
  if (b.pin) b.pin.held = true;
  const { first, second, overlap } = hit,
    dx = first.x - second.x,
    dd = first.d - second.d,
    dist = Math.hypot(dx, dd),
    nx = dist > 1e-9 ? dx / dist : 1,
    nd = dist > 1e-9 ? dd / dist : 0,
    va = normal(a, first, nx, nd),
    vb = normal(b, second, nx, nd),
    vn = va.speed - vb.speed,
    give = va.give + vb.give;
  if (Math.abs(first.y - second.y) > dist) {
    const landed = first.y > second.y
      ? landOn(a, b, first, overlap, nx, nd, vn)
      : landOn(b, a, second, overlap, -nx, -nd, vn);
    if (landed) return;
  }
  if (vn < 0) {
    const lying = a.pin?.mode === LYING || b.pin?.mode === LYING,
      bounce = a.ball || b.ball ? BOUNCE.ball : lying ? BOUNCE.lying : BOUNCE.pins,
      j = (-(1 + bounce) * vn) / give;
    push(a, first, nx, nd, j, va.torque, world, !!b.ball);
    push(b, second, nx, nd, -j, vb.torque, world, !!a.ball);
    if ((a.ball || b.ball) && world.struck < 0) world.struck = world.time;
  }
  const share = va.give / give;
  move(a, nx * overlap * share, nd * overlap * share);
  move(b, -nx * overlap * (1 - share), -nd * overlap * (1 - share));
}
/** Off-centre kickback contact applies the same twist as striking another pin. */
function wall(body: Body, world: World) {
  const p = body.pin!;
  if (p.d < HEAD - 0.7) return;
  const side = body.left < -KICK ? -1 : body.right > KICK ? 1 : 0;
  if (!side) return;
  p.held = true;
  const edge = side === 1 ? body.right : -body.left;
  const l = body.lobes.reduce((a, b) => (side * a.x + a.r >= side * b.x + b.r ? a : b));
  const { speed, give, torque } = normal(body, l, side, 0);
  if (speed > 0) push(body, l, side, 0, (-(1 + BOUNCE.wall) * speed) / give, torque, world);
  move(body, side * (KICK - edge), 0);
}
function bodiesOf(world: World) {
  let cache = contactBuffers.get(world);
  if (!cache) {
    cache = { ball: shape([BALL_R]), pins: world.pins.map(() => shape(pinRadii)), active: [] };
    contactBuffers.set(world, cache);
  }
  const { active } = cache,
    b = world.ball;
  active.length = 0;
  if (!b.gone && !b.gutter && b.d < DECK_END) {
    ballBody(cache.ball, b);
    active.push(cache.ball);
  }
  for (let i = 0; i < world.pins.length; i++) {
    const p = world.pins[i];
    if (p.mode === OUT) continue;
    const body = cache.pins[i];
    // An untouched pin has not moved since its shape was first built.
    if (p.hit || body.pin !== p) pinBody(body, p);
    active.push(body);
  }
  return active;
}
/**
 * Whether anything on the deck may still strike something. A pin caught leaning on another or on a kickback (a
 * leaner: falling, but held up and no longer moving) is at rest; it is not standing, so it counts as down.
 */
const stirring = (p: Pin) =>
  Math.hypot(p.vx, p.vd) > 0.02 ||
  p.vy > 0 ||
  p.y > 0 ||
  (p.mode === FALLING && (!p.held || Math.hypot(p.wx, p.wd) > 0.3)) ||
  (p.mode === UP && Math.hypot(p.wx, p.wd) > 0.02) ||
  (p.mode === LYING && Math.abs(p.wx) > 0.2);
/** Advances the world by one slice. */
export function step(world: World) {
  const { ball, pins } = world;
  moveBall(ball, world);
  // Skip contact work while the ball is still approaching an untouched rack.
  let active = !ball.gone && !ball.gutter && ball.d > HEAD - 0.5;
  for (const p of pins) {
    if (!p.hit || p.mode === OUT) continue;
    movePin(p, world.time);
    active ||= p.mode !== OUT && stirring(p);
  }
  if (active) {
    const bodies = bodiesOf(world);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a.pin) wall(a, world);
        for (let j = i + 1; j < bodies.length; j++) collide(a, bodies[j], world);
      }
    }
  }
  world.time += DT;
  world.steps++;
}
/** Whether the throw is over: the ball gone and every pin at rest. */
export function settled(world: World) {
  if (world.time >= MAX_TIME) return true;
  const b = world.ball;
  if (!b.gone && (b.vd > 0.05 || Math.hypot(b.vx, b.vd) > 0.05)) return false;
  return !world.pins.some((p) => p.mode !== OUT && (stirring(p) || (p.mode === UP && tilt(p) > 0.004)));
}
/**
 * How far any two things on the lane have sunk into each other, as a share of their thickness together: what a
 * test reads to be sure that nothing passes through anything.
 */
export function deepest(world: World) {
  const bodies = bodiesOf(world);
  let worst = 0;
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const hit = contact(bodies[i], bodies[j]);
      if (hit) worst = Math.max(worst, hit.overlap / (hit.first.r + hit.second.r));
    }
  return worst;
}
/** Runs a throw to its end. */
export function run(world: World) {
  while (!settled(world)) step(world);
  return world;
}
/** Whether a pin is still standing on the deck. */
export const standing = (p: Pin) => p.mode === UP && tilt(p) <= TIP && Math.abs(p.x) <= LANE_HALF && p.d < DECK_END && p.d > HEAD - 0.9;
/** The pins left standing when the throw is over, where they stand now: the pinsetter sets them down there again. */
export function left(world: World): Spot[] {
  return world.pins.filter(standing).map((p) => ({ id: p.id, x: p.x, d: p.d, m: p.m }));
}
/** The throw's outcome: the pins knocked down (by number) and those left standing. */
export function bowl(pins: Spot[], t: Throw) {
  const world = run(createWorld(pins, t)),
    after = left(world),
    still = new Set(after.map((p) => p.id));
  return { knocked: pins.filter((p) => !still.has(p.id)).map((p) => p.id), left: after, world };
}
/** Where the ball would cross `atD` down the lane (or null if it found the gutter first), with no pins in the way. */
export function crossing(t: Throw, atD: number) {
  const world = createWorld([], t);
  while (world.ball.d < atD && !world.ball.gutter && world.time < MAX_TIME) {
    moveBall(world.ball, world);
    world.time += DT;
  }
  return world.ball.gutter ? null : { x: world.ball.x, time: world.time };
}
/** The ball's way down the lane, point by point every `every` metres, up to `upTo`: what the aiming dots show. */
export function path(t: Throw, upTo: number, every: number) {
  const world = createWorld([], t),
    points: { x: number; d: number }[] = [];
  let next = 0;
  while (world.ball.d < upTo && !world.ball.gutter && world.time < MAX_TIME) {
    moveBall(world.ball, world);
    world.time += DT;
    if (world.ball.d >= next) {
      points.push({ x: world.ball.x, d: world.ball.d });
      next += every;
    }
  }
  return points;
}
