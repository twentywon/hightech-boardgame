// Three different solitaire moves. Sample the exact card positions and room
// lighting used during play and fly the camera along the path of each move.
import { shoot } from "./studio.mjs";

async function solitaire(kind) {
  const { film, ramp, light, prepareDeck } = await import("/scripts/openings/rig.mjs");
  const T = await import("/@id/three");
  await prepareDeck();
  const host = document.querySelector("main");
  const v = (x,y,z) => new T.Vector3(x,y,z);
  const mix = (a,b,t) => a.map((p,i) => p+(b[i]-p)*t);
  const arc = t => Math.sin(t*Math.PI);
  const position = ({x,y,z}) => v(x,y,z);
  let seed = 8142;
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223) >>> 0)/4294967296;

  if (kind === "spider") {
    const { SpiderView } = await import("/src/games/spider/view.ts");
    const { createGame, move } = await import("/src/games/spider/rules.ts");
    const { columnSpots, homeSpot } = await import("/src/games/spider/layout.ts");
    const view = new SpiderView(host,"high");
    // One last ace completes a suit. A wave travels back up the column,
    // scooping the spades onto the gold spiderweb, king on top.
    const state = createGame("2",random);
    const pack = [...state.columns.flat(), ...state.stock];
    const run = pack.filter(c=>c.id<13).sort((a,b)=>b.rank-a.rank);
    const rest = pack.filter(c=>c.id>=13);
    state.columns = state.columns.map((_,i) => {
      if (i===4) return run.slice(0,-1);
      const pile = rest.splice(0,i===5 ? 4 : 5);
      if (i===5) pile.push(run[12]);
      pile.forEach((card,k)=>{ card.up = k>=pile.length-1; });
      return pile;
    });
    state.stock = rest;
    run.forEach(c=>{ c.up=true; });
    const after = move(state,5,state.columns[5].length-1,4);
    if (after?.done[0] !== 0) throw Error("Expected a completed run of spades");
    view.sync(state,false);
    const end = homeSpot(0), poses = columnSpots(run,4).map(position);
    const ace = view.cards.get(0).mesh.position.clone();
    const glow = light(view.scene,0xfcd468,3);
    film(view, (t,aim) => {
      const slide = ramp(.04,.78,t), sweep = ramp(.37,2.95,t);
      run.forEach(({id},i)=>{
        const card = view.cards.get(id).mesh;
        const u = ramp(.89 + id*.083,1.73+id*.083,t);
        card.position.copy(poses[i]);
        if (id===0) {
          card.position.lerpVectors(ace,poses[i],slide);
          card.position.y += .64*arc(slide);
        }
        card.position.lerp(v(end.x,.03+id*.008,end.z),u);
        card.position.x += .42*arc(u);
        card.position.y += (1.02+.055*id)*arc(u);
        card.rotation.set(-.34*arc(u),-.56*arc(u)+.24*(id===0?arc(slide):0),.24*arc(u));
      });
      glow.position.set(end.x+.45,1.2,end.z-.38);
      glow.intensity = 1.7*arc(ramp(1.9,2.97,t));
      aim(mix([1.64,5.7,4.79],[-2.36,4.33,5.13],sweep),
        mix([-.08,.05,-.15],[-1.29,.08,3.0],sweep),50-16*sweep);
    });
    return;
  }

  const { PatienceView } = await import("/src/games/patience/view.ts");
  if (kind === "freecell") {
    const { freecellLayout: layout } = await import("/src/games/freecell/layout.ts");
    const { desk } = await import("/src/games/freecell/desk.ts");
    const { createGame,play } = await import("/src/games/freecell/rules.ts");
    const view = new PatienceView(host,"high",layout,desk());
    // This real deal has all four kings exposed at the bottom of the columns.
    const state = createGame(7661);
    view.sync(state,false);
    const paths = [];
    [10,14,15,12].reduce((s,from,to)=>{
      const index = s.piles[from].length-1, king = s.piles[from][index];
      const next = play(s,{from,index,to});
      if (!next || king.rank!==13) throw Error("Expected four exposed kings");
      const card = view.cards.get(king.id).mesh;
      paths.push({card,from:card.position.clone(),to:position(layout.spots(next)[to][0])});
      return next;
    },state);
    film(view, (t,aim) => {
      const travel = ramp(.04,2.93,t);
      paths.forEach(({card,from,to},i)=>{
        const u = ramp(.09+i*.43,1.13+i*.43,t);
        card.position.lerpVectors(from,to,u);
        card.position.y += (1.1+.16*i)*arc(u);
        card.position.z += .62*arc(u);
        card.rotation.set(.26*arc(u),-.42*arc(u),-.31*arc(u));
      });
      aim(mix([.1,5.84,5.88],[-5.9,6.3,.84],travel),
        mix([.14,.08,-.77],[-5.52,.03,-1.70],travel),48-4*travel);
    });
    return;
  }

  const { klondikeLayout: layout } = await import("/src/games/klondike/layout.ts");
  const { study } = await import("/src/games/klondike/study.ts");
  const { createGame,play } = await import("/src/games/klondike/rules.ts");
  const view = new PatienceView(host,"high",layout,study());
  // A three-card draw uncovers the red queen. Move it and the exposed
  // black jack in succession onto the king at the left of the tableau.
  const state = createGame("3",random,false);
  const set = (target,id) => {
    const source = state.piles.flat().find(c=>c.id===id);
    const swap = { ...target };
    Object.assign(target,source,{up:swap.up});
    Object.assign(source,swap,{up:source.up});
  };
  set(state.piles[6][0],12);
  set(state.piles[0].at(-3),24);
  set(state.piles[0].at(-2),36);
  set(state.piles[0].at(-1),16);
  const draw = play(state,{turn:true});
  const queen = play(draw,{from:1,index:2,to:6});
  const jack = play(queen,{from:1,index:1,to:6});
  if (!jack) throw Error("Expected a king, queen and jack in alternating colours");
  view.sync(state,false);
  const waste = layout.spots(draw)[1], column = layout.spots(jack)[6];
  const fan = draw.piles[1].map(({id},i) => {
    const card = view.cards.get(id).mesh;
    return {card, from:card.position.clone(), via:position(waste[i])};
  });
  film(view,(t,aim) => {
    const travel = ramp(.18,2.9,t);
    fan.forEach(({card,from,via},i)=>{
      const u = ramp(.05+i*.205,.77+i*.205,t), offset = (2-i)*.53;
      const shift = i===0 ? 0 : ramp(1.21+offset,1.94+offset,t);
      card.position.lerpVectors(from,via,u);
      if (i) card.position.lerp(position(column[3-i]),shift);
      card.position.y += .94*arc(u)+.72*arc(shift);
      card.rotation.set(.14*arc(shift),-.15*arc(u)+.29*arc(shift),Math.PI*u);
    });
    aim(mix([-6.56,5.12,1.66],[-3.6,5.12,.6],travel),
      mix([-5.03,.16,-1.26],[-3.36,.05,-1.82],travel),45-7*travel);
  });
}
for (const game of ["freecell","klondike","spider"]) await shoot(game,solitaire);
