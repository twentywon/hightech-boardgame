// Run with Vite on :5173. Set STILL_DIR for a contact sheet before rendering.
import { shoot } from "./studio.mjs";

// A four on the die. The camera rises out of the red yard and follows
// the red pawn home on the final throw of a four-colour race.
await shoot("ludo", async () => {
  const T = await import("/@id/three");
  const { film, light, ramp, clamp } = await import("/scripts/openings/rig.mjs");
  const { LudoView, tokenAt } = await import("/src/games/ludo/view.ts");
  const { createGame, moves, play, HOME } = await import("/src/games/ludo/rules.ts");
  const view = new LudoView(document.querySelector("main"), "high");
  const state = createGame([0, 1, 2, 3]);
  state.tokens = [[HOME, HOME, 52, HOME], [54, 53, 2, 31], [55, 47, 10, -1], [53, 38, 27, 7]];
  const rolled = play(state, moves(state)[0], () => .6);
  const finished = play(rolled, moves(rolled)[0]);
  if (finished?.winner !== 0) throw Error("Expected the red pawn home");
  view.place(rolled);
  const pawn = view.tokens[2], die = view.die;
  // Make space on the small central triangle for the four bases.
  for (const k of [0,1,3]) {
    view.tokens[k].scale.setScalar(.62);
    view.tokens[k].position.y = .23*.62;
  }
  const start = die.position.clone(), rest = die.quaternion.clone();
  const axis = new T.Vector3(-.85,.36,.91).normalize();
  const path = Array.from({length:5}, (_, i) => {
    const p = tokenAt(0, 52 + i, 2);
    return new T.Vector3(p.x, .23, p.z);
  });
  const glow = light(view.scene, 0xffd177, 2.2);
  glow.position.set(.28, .92, .6);
  const sunlight = view.scene.children.find(o => o.isDirectionalLight);
  sunlight.position.set(-3.7,6,-4);
  sunlight.shadow.normalBias = .008;
  view.renderer.toneMapping = T.NeutralToneMapping;
  film(view, (t, aim) => {
    const flight = clamp(t/.65), bounce = clamp((t-.65)/.21);
    die.position.copy(start);
    die.position.x -= .29 * (1-flight);
    die.position.z += .36 * (1-flight);
    die.position.y += .67*4*flight*(1-flight) + .09*4*bounce*(1-bounce);
    die.quaternion.setFromAxisAngle(axis, -8.2*(1-flight)-.23*(1-bounce)).multiply(rest);
    const floor = new T.Vector3(0,1,0).applyQuaternion(die.quaternion.clone().invert());
    die.position.y += .31*(floor.manhattanLength()-1);
    const step = clamp((t-1.12)/1.30)*4, i = Math.min(3, Math.floor(step)), p = step-i;
    const height = 4*p*(1-p);
    pawn.position.lerpVectors(path[i], path[i+1], p);
    const scale = 1-.38*ramp(3.39,4,step);
    pawn.scale.setScalar(scale);
    pawn.position.y += .23*(scale-1) + height*(i===3 ? .64 : .37);
    pawn.rotation.x = -.16*Math.sin(2*Math.PI*p);
    glow.intensity = 1.2*Math.exp(-(((t-2.45)/.21)**2));
    const pan = ramp(.55,1.50,t), turn = ramp(.88,2.98,t), sweep = ramp(.1, 2.92, t);
    const target = start.clone().lerp(path[0], pan).lerp(path[4], ramp(1.1,2.49,t));
    target.y += .67*flight*(1-flight)*4 + .15*pan;
    const yaw = .8-.54*pan-1.5*turn;
    const distance = 2.62+.86*pan-1.2*turn;
    aim([target.x+distance*Math.sin(yaw), 1.99+.62*pan+1.24*Math.sin(Math.PI*sweep),
        target.z+distance*Math.cos(yaw)], target.toArray(), 34+7*pan-5*turn);
  });
  await new Promise(r => setTimeout(r, 550));
});

// Two consecutive ones. As the red pawn crests the long ladder, the blue
// pawn beside it steps onto the tiger-striped snake and slides back down.
await shoot("snakes-and-ladders", async () => {
  const T = await import("/@id/three");
  const { film, ramp, clamp } = await import("/scripts/openings/rig.mjs");
  const { SnakesView } = await import("/src/games/snakes/view.ts");
  const { createGame, play, moves } = await import("/src/games/snakes/rules.ts");
  const { SNAKE_LINES } = await import("/src/games/snakes/layout.ts");
  const view = new SnakesView(document.querySelector("main"), "high");
  const start = { ...createGame(), positions:[27,86] };
  const high = play(start, moves(start)[0], () => .04);
  const low = play(high, moves(high)[0], () => .04);
  if (high.positions[0] !== 84 || low.positions[1] !== 54) throw Error("Changed snake or ladder");
  view.place(start);
  const [red,blue] = view.tokens;
  const foot = view.stand(0,28), top = view.stand(0,84);
  const step = view.stand(1,86), head = view.stand(1,87), tail = view.stand(1,54);
  const serpent = view.snakes[SNAKE_LINES.findIndex(s => s.head === 87)];
  view.life = true;
  view.renderer.toneMapping = T.NeutralToneMapping;
  view.renderer.toneMappingExposure = .91;
  const sun = view.scene.children.find(o => o.isDirectionalLight);
  sun.position.set(-5,7,-3);
  sun.shadow.normalBias = .008;
  film(view, (t, aim) => {
    const arc = f => 4*f*(1-f);
    const up = clamp(t/1.28), mount = clamp((t-1.24)/.36), slide = ramp(1.71,2.66,t);
    const arrive = clamp((t-2.66)/.24);
    red.position.lerpVectors(foot,top,up);
    red.position.y += .105*arc(up*8%1) + .29*arc(clamp((t-1.28)/.32));
    red.rotation.z = -.09*Math.sin(16*Math.PI*up);
    serpent.open = ramp(1.31,1.67,t)*(1-ramp(1.72,1.99,t));
    serpent.flick = Math.sin(Math.PI*clamp((t-1.27)/.5));
    view.pose(t*1000);
    const {point, way} = serpent.back(.045+.955*slide);
    blue.position.lerpVectors(step, head, mount).lerp(point, ramp(1.58,1.79,t)).lerp(tail,arrive);
    blue.position.y += .44*arc(mount) + .15*serpent.open + .19*arc(arrive);
    // The ladder to 67 spans the serpent. Lift the pawn over its rails.
    blue.position.y += .32*ramp(.23,.47,slide)*(1-ramp(.68,.96,slide));
    blue.quaternion.setFromAxisAngle(new T.Vector3(way.z,0,-way.x), -.36*arc(slide));
    const pan = ramp(.91,1.64,t), highAngle = ramp(.56,1.57,t), pull = ramp(1.96,3.04,t);
    const focus = foot.clone().lerp(top, up).lerp(head,pan).lerp(tail,slide*.81);
    focus.y = .56-.21*highAngle;
    focus.z -= .93*pull;
    const azimuth = -.70+.8*highAngle+.055*pull;
    aim([focus.x+3*Math.sin(azimuth), 2.3+.55*highAngle+2.62*pull,focus.z+3*Math.cos(azimuth)],
        focus.toArray(),41-9*pan+15*pull);
  });
  await new Promise(r => setTimeout(r, 650));
});

// From the rocket corner, fly the red aeroplane over the map to Dubai.
// Finish on the gold dome as the player buys the city's last upgrade.
await shoot("world-tour", async () => {
  const T = await import("/@id/three");
  const { film, light, ramp, clamp } = await import("/scripts/openings/rig.mjs");
  const { TourView } = await import("/src/games/tour/view.ts");
  const { createGame, travel, decide, SPACES } = await import("/src/games/tour/rules.ts");
  const view = new TourView(document.querySelector("main"), "high", 4);
  const state = createGame(4);
  state.phase = "travel";
  state.players.forEach((p, i) => p.at = [30,14,34,21][i]);
  state.dice = [6,3];
  for (const [index,owner,level] of [[1,1,2],[8,0,2],[9,3,1],[12,2,3],[17,1,2],[19,0,1],[22,3,2],
    [24,1,1],[28,2,2],[35,0,0],[37,1,3],[39,0,2]]) {
    state.owners[index] = owner;
    state.levels[index] = level;
  }
  const destination = SPACES.findIndex(city => city.name === "두바이");
  const complete = decide(travel(state,destination),true);
  if (complete?.levels[destination] !== 3) throw Error("Expected a landmark in Dubai");
  view.place(state);
  view.dress(complete,false,0);
  for (const ring of view.rings) ring.visible = false;
  const city = view.buildings.children.find(group => group.userData.index === destination);
  const dome = city.children[2];
  const plane = view.tokens[0];
  const depart = plane.position.clone(), land = view.stand(0, destination);
  const route = new T.CubicBezierCurve3(depart, new T.Vector3(7.25,0,-4.1), new T.Vector3(-1.4,0,7.3),land);
  const sparkle = light(view.scene, 0xffc645, 3);
  sparkle.position.copy(city.position).add(new T.Vector3(.72,1.26,.56));
  const sun = view.scene.children.find(o => o.isDirectionalLight);
  sun.shadow.normalBias = .01;
  view.renderer.toneMapping = T.NeutralToneMapping;
  view.renderer.toneMappingExposure = .99;
  film(view, (t, aim) => {
    const progress = ramp(.11,2.14,t), sky = 4*progress*(1-progress);
    plane.position.copy(route.getPoint(progress));
    plane.position.y = depart.y+2.75*sky;
    const dir = route.getTangent(progress);
    const yaw = Math.atan2(dir.x,dir.z)*(1-ramp(.72,1,progress)) - Math.PI*.5*ramp(.72,1,progress);
    plane.rotation.set(-.28*Math.sin(progress*2*Math.PI), yaw*ramp(0,.22,t), .35*sky, "YXZ");
    view.idle(t*1000);
    const drop = clamp((t-2.10)/.43), bounce = clamp((t-2.53)/.19);
    dome.visible = drop>0;
    dome.position.y = 2.4*(1-drop**2) + .075*4*bounce*(1-bounce);
    dome.rotation.y = (1-drop)*2;
    sparkle.intensity = 2.7*Math.exp(-(((t-2.55)/.19)**2));
    const look = ramp(1.64,2.9,t), pan = ramp(.13,2.86,t);
    const target = plane.position.clone().add(new T.Vector3(-.28,.54,0));
    target.lerp(city.position.clone().add(new T.Vector3(.24,.77,.4)),look);
    const azimuth = .17+.34*pan;
    const radius = 2.62+.44*sky+1.06*look;
    aim([target.x+radius*Math.sin(azimuth),target.y+1.44+4.95*sky+.48*look,target.z+radius*Math.cos(azimuth)],
        target.toArray(), 32+17*sky+5*look);
  });
  await new Promise(r => setTimeout(r, 650));
});
