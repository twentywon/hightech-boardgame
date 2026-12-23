import { shoot } from "./studio.mjs";

// Follow the silver laser across the home row, through three mirrors
// and into an exposed gold piece. Every bend comes from the actual trace.
await shoot("laser-chess", async () => {
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { LaserView } = await import("/src/games/laserchess/view.ts");
  const { createGame, play } = await import("/src/games/laserchess/rules.ts");
  const view = new LaserView(document.querySelector("main"), "high", "ai");
  const before = [[77,67],[6,16],[65,75],[7,18],[44,80],[16,15]];
  // Set up the final attack using the match's own move validation.
  const state = before.reduce((s,[from,to]) => play(s, {from,to,extra:-1}), createGame("attack"));
  const after = play(state, { from:79, to:80, extra:-1 });
  if (after.last.shot.end !== "take") throw Error("Lost the mirror combination");
  view.sync(state, false);
  const tick = timeline(view);
  view.animate(state, after);
  for (const mark of view.lastMarks) mark.visible = false;
  const glow = light(view.scene, 0x25aaff, 2.5);
  const flash = light(view.scene, 0xffbe70, 3.4);
  film(view, (t, aim) => {
    const fire = ramp(.38,.91,t), sweep = ramp(.21,1.76,t), hit = ramp(1.02,2.46,t);
    const clock = 475*t + 54*t*t;
    tick(clock);
    const track = view.flare.visible ? view.flare.position : view.flash.position;
    glow.position.copy(track).y += .28;
    glow.intensity = view.flare.visible ? 2.4 * fire : 0;
    flash.position.set(-.5,.63,-.5);
    flash.intensity = 5 * Math.exp(-(((clock-925)/145)**2));
    const x = 4.16 - 3.58*sweep - 1.05*hit;
    const z = 3.39 - 1.64*sweep - 2.26*hit;
    aim([x-1.32+1.8*sweep+.92*t, 1.95+4.4*sweep-3.97*hit, z+3.2+.36*t],
        [x,.3,z], 36+5*sweep-6*hit);
  });
});

// A tracking shot from one chart to the other, then a close pass over
// the stricken battleship. The game's trajectory, blast and damage marker
// are all driven by the same simulation clock.
await shoot("battleship", async () => {
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { SeaBattleView } = await import("/src/games/seabattle/view.ts");
  const { createBattle, play } = await import("/src/games/seabattle/rules.ts");
  let seed = 46;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const before = createBattle(rand);
  const after = play(before, { from:-1, to:144, extra:-1 });
  if (!after.last.hit) throw Error("Expected a direct hit");
  const view = new SeaBattleView(document.querySelector("main"), "high", [true,true]);
  view.scene.traverse(item => {
    if (item.isSpotLight) {
      item.shadow.mapSize.set(1024,1024);
      item.intensity = 3.6;
    }
  });
  view.sync(before, false);
  const tick = timeline(view);
  view.animate(before, after);
  const lamp = light(view.scene, 0xff8531, 3.1);
  const sea = light(view.scene, 0xa9dcff, 6);
  const { x, z } = view.at(144);
  sea.position.set(x-1.25,3,z+2);
  sea.intensity = 5;
  view.shell.scale.multiplyScalar(1.5);
  film(view, (t, aim) => {
    tick(355 * t);
    if (view.waves) view.waves.offset.set(t*.018,t*.032);
    const approach = ramp(.02,1.64,t), land = ramp(.67,2.23,t);
    const bob = Math.sin(14*t)*Math.exp(-(((t-1.72)/.16)**2));
    lamp.position.copy(view.shell.position).y += .29;
    lamp.intensity = .18 + 4.6*Math.exp(-(((t-1.8)/.18)**2)) + .6*ramp(1.58,2,t);
    const cx = x - 4.8*(1-approach);
    const cz = z + (1-approach)*.94;
    aim([cx-1.6+1.36*t, 2.35+2.67*approach-3.25*land+.052*bob, cz+3.45-1.63*land],
        [cx,.36+Math.sin(approach*Math.PI)*.57,cz], 40+4*approach-6*land);
  });
});

// The blue army advances through a second hex, then claims the red tile.
await shoot("hex-conquest", async () => {
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { HexConquestView } = await import("/src/games/hexconquest/view.ts");
  const { createGame, play } = await import("/src/games/hexconquest/rules.ts");
  const { chooseMove } = await import("/src/games/hexconquest/ai.ts");
  let seed = 1;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let before = createGame(3, rand);
  const next = s => play(s, chooseMove(s, "normal", rand), rand);
  for (let i=0; i<46; ++i) before = next(before);
  const after = next(before);
  const {from, to, via, won} = after.last;
  if (!won || via < 0) throw Error("Lost the two-hex advance");
  const view = new HexConquestView(document.querySelector("main"), "high");
  view.sync(before, false);
  const tick = timeline(view);
  view.animate(before, after);
  const goal = view.standAt(to), mid = view.standAt(via);
  const flash = light(view.scene, 0xffaa70, 2.5);
  flash.position.copy(goal).lerp(mid,.38).y += .45;
  film(view, (t, aim) => {
    tick(486*t);
    if (t*486 >= 1096.4) view.figures.get(to).group.visible = false;
    for (const f of view.figures.values()) f.plate.visible = false;
    const step = ramp(0,1.15,t), settle = ramp(1.37,2.93,t);
    const pos = view.figures.get(from).group.position.clone().lerp(goal, .19+.26*step);
    const { x,y,z } = pos;
    flash.intensity = 3*Math.exp(-(((t-1.05)/.13)**2));
    aim([x-1.8+1.18*t, y+2.35-1.3*step+.51*settle,z+2.24+.47*step-.66*settle],
        [x,y+.29,z], 37-5*step);
  });
});

// Five dice land in the tray; pan across the printed map in time to
// catch the three surviving troops crossing the sea.
await shoot("continent-conquest", async () => {
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { ConquestView } = await import("/src/games/conquest/view.ts");
  const { TRAY, toWorld } = await import("/src/games/conquest/layout.ts");
  const { createGame, play } = await import("/src/games/conquest/rules.ts");
  let seed = 1;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const start = createGame({players:4, world:true, size:"small", mode:"conquest", start:"random"}, rand);
  const before = play(start, {type:"place", territory:35, count:start.reserve}, rand);
  const after = play(before, {type:"attack", from:35, to:40, dice:3}, rand);
  if (!after.last.conquered) throw Error("Expected an amphibious landing");
  const view = new ConquestView(document.querySelector("main"), "high", start.map);
  view.sync(before, false);
  const tick = timeline(view);
  view.animate(before, after);
  const at = i => {
    const a = start.map.territories[i];
    return toWorld(start.map,a.x,a.y);
  };
  const from = at(35), to = at(40);
  const fill = light(view.scene, 0xffefdf, 4.5);
  fill.intensity = 1.8;
  film(view, (t, aim) => {
    tick(38+420*t-110*ramp(1.1,1.84,t));
    const turn = ramp(.13,1.5,t), pan = ramp(1.17,1.98,t), advance = ramp(1.66,2.89,t);
    const x = TRAY.x + (from.x-TRAY.x+(to.x-from.x)*advance)*pan;
    const z = TRAY.z + (from.z-TRAY.z+(to.z-from.z)*advance)*pan;
    fill.position.set(x-.62,2,z+.38);
    aim([x+2.8-3.35*turn+1.1*advance,3.18+1.5*turn-3.6*pan,z+.24+1.85*turn-.89*advance],
        [x,.7-.3*turn,z], 36+4*turn-6*advance);
  });
});

// Cross the dungeon with a fire spell, from the caster's hand to the
// five tiles ignited on impact. Light the miniatures as the orb passes.
await shoot("tactical-battle", async () => {
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { TacticsView } = await import("/src/games/tactics/view.ts");
  const { createGame, play } = await import("/src/games/tactics/rules.ts");
  const { chooseMove } = await import("/src/games/tactics/ai.ts");
  let seed = 1;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let before = createGame("dungeon");
  for (let i=0; i<42; ++i) before = play(before, chooseMove(before,"normal",rand));
  const after = play(before, {from:96,to:56,extra:2});
  if (after.last.job !== "fire" || !after.last.hits.length) throw Error("Lost the fire spell");
  const view = new TacticsView(document.querySelector("main"),"high","dungeon","ai");
  view.sync(before,false);
  view.root.rotation.y = 0;
  const tick = timeline(view);
  view.animate(before,after);
  const lamp = light(view.root,0xff7333,4.1);
  const fill = light(view.root,0x9bb9ff,7);
  fill.intensity = 6;
  const from = view.local(96), to = view.local(56);
  film(view, (t, aim) => {
    tick(408*t);
    view.dungeon.flicker(1000*t,false);
    const flight = ramp(.43,1.82,t), strike = ramp(1.4,2.53,t);
    const {x,y,z} = from.clone().lerp(to,flight);
    lamp.position.copy(view.orb.position).y += .21;
    lamp.intensity = 3+7*Math.exp(-(((t-1.92)/.34)**2))-2.9*strike;
    fill.position.set(x+1.23,2.3,z);
    aim([x+3.3+1.16*flight-1.53*strike,y+2.31+1.22*flight-.92*strike,z+2.46-1.19*t],
        [x,y+.56+.62*Math.sin(Math.PI*flight),z-.12+.43*strike],34+9*strike);
  });
});
