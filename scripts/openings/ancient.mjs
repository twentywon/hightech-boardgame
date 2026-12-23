// At the open café case the throw sets up a hit and a trip to the bar.
import { shoot } from "./studio.mjs";

await shoot("backgammon", async () => {
  const T = await import("/@id/three");
  const { film, light, ramp, timeline } = await import("/scripts/openings/rig.mjs");
  const { WALL, THICK } = await import("/src/games/backgammon/case.ts");
  const { BackgammonView } = await import("/src/games/backgammon/view.ts");
  const { createGame, play, ROLL } = await import("/src/games/backgammon/rules.ts");
  // Reproduce the same spin axes and the same grain on the café table.
  let seed = 407;
  Math.random = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
  const view = new BackgammonView(document.querySelector("main"), "high");
  const move = (s, from, to, random) => {
    const after = play(s, { from, to, extra:-1 }, random);
    if (!after) throw Error("Invalid backgammon move " + from + " → " + to);
    return after;
  };
  const roll = (s, a, b) => {
    const faces = [a,b];
    return move(s, -1, ROLL, () => (faces.shift() - .5) / 6);
  };
  let state = roll(createGame(), 3, 2);
  state = roll(move(move(state, 12, 9), 12, 10), 4, 3);
  state = move(move(state, 0, 4), 11, 14);
  const rolled = roll(state, 3, 1);
  const hit = move(rolled, 7, 4);
  if (!hit.last.hit) throw Error("Expected an exposed checker");

  view.sync(state, false);
  const sun = view.scene.children.find(o => o.isDirectionalLight && o.castShadow);
  sun.position.set(-5,8,-3);
  sun.shadow.normalBias = .006;
  sun.intensity = 3;
  view.scene.children.find(o => o.isHemisphereLight).intensity = 1.3;
  view.renderer.toneMapping = T.NeutralToneMapping;
  view.renderer.toneMappingExposure = .93;
  const pour = timeline(view);
  view.animate(state, rolled);
  const advance = timeline(view);
  view.animate(rolled, hit);
  const red = view.meshAt(1, view.topOf(rolled,1,4));
  const blot = red.position.clone();
  const bar = new T.Vector3(0, WALL + THICK/2, -.62);
  const edge = light(view.scene, 0xffdf9f, 6.8);
  edge.position.set(.5,3.8,-2.2);
  edge.intensity = 5;
  film(view, (t, aim) => {
    pour(568 + 725*t);
    advance(Math.max(0, (t-1.34)*720));
    // At impact tilt the blot clear of the felt, then spin it past the
    // doubling cube onto the bar. It has no space to slide at the case edge.
    const hitAt = 1.684;
    if (t >= hitAt) {
      const push = Math.min(1, (t-hitAt)/.134);
      const q = ramp(hitAt+.07,2.57,t);
      const tumble = Math.sin(Math.PI*q);
      red.position.lerpVectors(blot,bar,q);
      red.position.y += 1.25*tumble + .067*Math.sin(push*Math.PI);
      red.position.x += .76*push*(2-push)*(1-q) + .4*tumble;
      red.rotation.set(0, 2*Math.PI*q, -.7*tumble);
    }
    // Arc round the mouth of the cup and down over the two rolling dice,
    // then pull up over the white checker's jump across the centre bar.
    const spill = ramp(.02,.83,t);
    const roll = ramp(.52,1.59,t);
    const landing = ramp(1.26,2.07,t);
    const lift = ramp(1.78,2.98,t);
    const drift = ramp(-.24,3.25,t);
    const x = .9 + 1.31*spill - 2.81*roll + 2.23*landing - 1.73*lift;
    const y = 1.68 - 1.26*spill + .2*roll + .07*lift;
    const dash = ramp(1.05,1.6,t) - ramp(1.86,2.36,t);
    const z = 1.36 - 1.21*spill + 1.51*roll + .88*landing - 2.52*lift + .78*dash;
    const follow = ramp(1.84,2.14,t) - ramp(2.14,2.75,t);
    aim([x+2.52-3.43*drift, 3.75-1.51*spill+1.41*roll+5.26*lift-.68*dash, z+1.57+1.73*roll+1.25*lift-.65*dash],
        [x,y+.56*follow,z-.75*follow], 36+9*roll-2*lift-7*dash);
  });
});

// Three marked tips send a white piece around the last corner of the Ur
// board. Landing on the inlaid rosette gives White another throw.
await shoot("royal-game-of-ur", async () => {
  const { film, light, ramp, clamp, timeline } = await import("/scripts/openings/rig.mjs");
  const T = await import("/@id/three");
  const { UrView, pieceAt } = await import("/src/games/ur/view.ts");
  const { createGame, play, THROW, DEST_BASE, PIECES } = await import("/src/games/ur/rules.ts");
  const view = new UrView(document.querySelector("main"), "high");
  const roll = (s, n) => {
    let count = 0;
    return play(s, {from:-1, to:THROW, extra:-1}, () => [1,3,4,2][count++] <= n ? .2 : .8);
  };
  const step = (s, k, position) => {
    const after = play(s, {from:s.turn*PIECES+k, to:DEST_BASE+position, extra:-1});
    if (!after) throw Error("Invalid move on the Ur board");
    return after;
  };
  let state = createGame();
  for (const [k, n] of [[0,3],[0,2],[1,4],[1,4],[1,3],[1,4],[1,4],[1,2]]) {
    state = step(roll(state,n), k, state.pieces[state.turn][k]+n);
  }
  const rolled = roll(state,3);
  const end = step(rolled,1,14);
  const sunlight = view.scene.children.find(o => o.isDirectionalLight && o.castShadow);
  sunlight.position.set(-6,7,2);
  sunlight.shadow.normalBias = .006;
  sunlight.intensity = 3.45;
  view.scene.children.find(o => o.isHemisphereLight).intensity = 1.23;
  view.renderer.toneMapping = T.NeutralToneMapping;
  view.renderer.toneMappingExposure = .92;
  view.sync(rolled,false);
  const hop = timeline(view);
  view.animate(rolled,end);

  // Support the tumbling tetrahedra on their actual lowest vertices. Each
  // loses most of its height in the first bounce on the woven mat.
  const tosses = view.dice.map((die, i) => {
    const body = die.children[0];
    const corners = Array.from({length:body.geometry.attributes.position.count}, (_, k) =>
      new T.Vector3().fromBufferAttribute(body.geometry.attributes.position,k).applyQuaternion(body.quaternion));
    const finish = die.position.clone(), rest = die.quaternion.clone();
    const axis = new T.Vector3(.51-i*.43,.36-i*.21,1).normalize();
    const v = new T.Vector3();
    return t => {
      const q = clamp((t+.11-i*.043)/.52);
      const b = clamp((t-.41-i*.043)/.24);
      const c = clamp((t-.65-i*.043)/.12);
      const travel = 1 - .68*q - .24*b - .08*c;
      die.quaternion.setFromAxisAngle(axis, -travel*(6.6 + .69*i)).multiply(rest);
      let y = 0;
      for (const vertex of corners) y = Math.max(y, -v.copy(vertex).applyQuaternion(die.quaternion).y);
      if (view.tips[i].visible) y = Math.max(y, .07-v.copy(view.tips[i].position).applyQuaternion(die.quaternion).y);
      die.position.set(finish.x+.7*travel, y+.94*(1-q*q)+.69*b*(1-b)+.13*c*(1-c),
        finish.z+travel*(.48+.09*i));
    };
  });
  const target = pieceAt(0,14,1);
  const glow = light(view.scene,0xffca56,1.6);
  glow.position.set(target.x,.83,target.z);
  const petals = Array.from({length:8}, (_, i) => {
    const petal = new T.Mesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial({color:i%2 ? 0xffd15a : 0xfff0ae}));
    view.scene.add(petal);
    return petal;
  });
  film(view, (t, aim) => {
    for (const toss of tosses) toss(t);
    hop(Math.max(0, (t-1.28)*470));
    const bloom = ramp(2.27,2.91,t);
    const shine = Math.sin(bloom*Math.PI);
    glow.intensity = .64 * shine;
    petals.forEach((petal,i) => {
      const angle = i*Math.PI/4 + bloom*.34;
      const r = .31 + .45*bloom;
      petal.visible = shine > 0;
      petal.position.set(target.x+r*Math.cos(angle),.48+.26*shine,target.z+r*Math.sin(angle));
      petal.rotation.y = -angle;
      petal.scale.set(.17*shine,.041*shine,.064*shine);
    });
    const pan = ramp(.5,1.64,t), turn = ramp(1.37,2.51,t);
    const rise = ramp(-.14,2.7,t), pull = ramp(2.18,3.15,t);
    const x = 6.05-.8*ramp(-.1,.76,t)-2.46*pan-.37*turn-.16*pull;
    const z = .56-.55*ramp(0,.8,t)+.77*turn-.36*pull;
    aim([x-1.25+2.3*rise, 2.71+1.69*rise+1.86*pull, z+2.89+.6*rise],
        [x,.54+.37*(1-ramp(0,.74,t))-.2*pull,z], 34+4*pan);
  });
});
