// Staged with each table's own geometry and rules. Pass one or more game keys
// after the script name to reshoot just those openings with the Vite server up.
import { shoot } from "./studio.mjs";

async function marbles(kind) {
  const T = await import("/@id/three");
  const config = {
    "four-in-a-row": ["fourrow", "FourRowView"],
    "twist-five": ["twist", "TwistView"],
    "chinese-checkers": ["starhop", "StarHopView"],
    "go": ["go", "GoView", 13],
    "marble-push": ["push", "PushView", "ai"],
    "alkkagi": ["alkkagi", "AlkkagiView", "go"],
    "carrom": ["carrom", "CarromView"],
  };
  const [folder, name, variant] = config[kind];
  const library = await import("/src/games/" + folder + "/view.ts");
  const rules = await import("/src/games/" + folder + "/rules.ts");
  // The vertical four-in-a-row rack exposes the room through every hole.
  const fullRoom = kind === "four-in-a-row";
  class StudioView extends library[name] {
    photographic() { return fullRoom; }
  }
  const view = new StudioView(document.querySelector("main"), "high", variant);
  for (const token of [view.raf, view.ticking]) cancelAnimationFrame(token);
  view.observer.disconnect();
  const { scene, renderer, camera } = view;
  camera.fov = 36;
  camera.aspect = 16/9;
  camera.updateProjectionMatrix();
  const key = scene.children.find(c => c.castShadow && c.isDirectionalLight);
  if (key) {
    key.shadow.mapSize.setScalar(fullRoom ? 1024 : 768);
    key.shadow.normalBias = .009;
    key.shadow.radius = 2;
  }
  if (!fullRoom) {
    // Render the pieces ahead of the felt, board and table to reduce overdraw.
    renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
    renderer.shadowMap.type = T.BasicShadowMap;
  }
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  const sat = t => Math.max(0, Math.min(1, t));
  const ease = t => sat(t)**2 * (3 - 2*sat(t));
  const arc = t => 4*sat(t) * (1 - sat(t));
  const v = (...xyz) => new T.Vector3(...xyz);
  function orbit(focus, yaw, pitch, distance) {
    camera.position.set(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch));
    camera.position.multiplyScalar(distance).add(focus);
    camera.lookAt(focus);
  }
  const play = (state, to, from = -1, extra = -1) => {
    const next = rules.play(state, { from, to, extra });
    if (!next) throw Error("Illegal move in "+kind+" "+[from, to, extra]);
    return next;
  };
  // Step through the real move on the capture timeline. Complete a tween
  // only once so it cannot rewind a piece when a subsequent leg starts.
  function replay(before, after) {
    const tracks = [];
    view.tween = (delay, duration, run) => tracks.push({ delay, duration, run });
    view.once = view.onContact = () => {};
    if (!view.animate(before, after) || !tracks.length) throw Error("Missing animation for "+kind);
    const span = Math.max(...tracks.map(m => m.delay+m.duration));
    return p => {
      for (const m of tracks) if (!m.done && p*span >= m.delay) {
        const phase = sat((p*span-m.delay)/m.duration);
        m.run(phase);
        m.done = phase === 1;
      }
    };
  }
  let animate;

  if (kind === "four-in-a-row") {
    // Travel down beside the red disc, then sweep back along its winning diagonal.
    const before = [6,3,6,4,4,0,5,5,0,5,2,3,2,4,0,1,3,0,0,6,4,5,4,1]
      .reduce((s, to) => play(s, to), rules.createGame());
    const after = play(before, 5);
    if (after.line.length !== 4) throw Error("Expected a diagonal");
    view.place(before);
    for (const arrow of view.arrows) arrow.visible = false;
    const coin = view.discAt(after.last,0), rest = coin.position.y;
    for (const i of after.line) view.discs[i].material = view.paints[0].clone();
    const beam = view.beam;
    beam.visible = true;
    beam.rotation.z = Math.PI/4;
    animate = t => {
      const drop = sat((t-.38)/.79), enter = ease((t+.16)/1.39), pull = ease((t-.68)/2.15);
      coin.position.y = rest+(7.28-rest)*(1-drop*drop)+.15*arc((t-1.17)/.24)+.049*arc((t-1.41)/.15);
      coin.rotation.y = -.6*(1-ease(t/.49))+.06*arc((t-1.17)/.19);
      coin.rotation.z = 1.4*drop;
      const line = ease((t-1.34)/1.07);
      after.line.forEach((i, k) => {
        const token = view.discs[i];
        const flash = ease((t-1.18-(3-k)*.24)/.4);
        token.material.emissive.set("#f92806");
        token.material.emissiveIntensity = .27*flash+.54*arc(flash);
        token.scale.setScalar(1+.026*flash+.045*arc(flash));
      });
      beam.position.set(2-1.5*line, rest-1.5*line,.25);
      beam.scale.set(.6+4.3*line,.25,1);
      beam.material.opacity = ease((t-1.28)/.28)*(.83-.34*ease((t-2.36)/.57));
      const focus = v(2, coin.position.y-.20,0).lerp(v(.31,3.55,0), pull);
      orbit(focus,.58-.69*enter-.12*pull,.28-.18*enter+.17*pull,2.56+1.8*enter+5.47*pull);
    };
  }

  if (kind === "twist-five") {
    // The fifth marble starts one row below the line. The lifted walnut panel
    // carries it to the winning spot when it turns clockwise.
    const before = [24,10,25,17,26,35,28,20,15,12,31,9,4,23].reduce(
      (s, to, i) => play(s, to, -1,36+i%2), rules.createGame());
    const after = play(before,34, -1,42);
    if (after.winner !== 0 || after.line.length !== 5) throw Error("Expected five black marbles");
    view.place(before);
    view.cursor.visible = false;
    const ball = view.marble(after.last.cell, 0);
    const panel = view.quarters[3], rest = ball.position.clone();
    const riders = rules.quarterCells(3).map(i => view.marbles[i]).filter(Boolean);
    for (const piece of riders) panel.attach(piece);
    const row = [24,25,26,34,28].map(i => view.marbles[i]);
    for (const piece of row) piece.material = piece.material.clone();
    const beam = view.beams[0];
    beam.visible = true;
    animate = t => {
      const descend = sat(t/.54), swivel = ease((t-1.02)/.84), knock = arc((t-2.16)/.15);
      const lift = .82*(ease((t-.72)/.34)-ease((t-1.86)/.30))+.032*knock;
      panel.position.y = lift;
      panel.rotation.y = -Math.PI/2 * (swivel+.016*arc((t-1.84)/.21));
      ball.position.y = rest.y + 1.48*(1-descend**2)+.12*arc((t-.54)/.16);
      ball.rotation.z = descend*2.4;
      const line = ease((t-2.13)/.53);
      beam.position.set(1.64-2.14*line,.79,1.64);
      beam.scale.set(.65+4.28*line,1,.20);
      beam.material.opacity = ease((t-2.16)/.21)*(.92-.5*line);
      row.forEach((piece, k) => {
        const pulse = arc((t-2.12-(4-k)*.095)/.37);
        piece.material.emissive.set("#e68c2e");
        piece.material.emissiveIntensity = .3*pulse+.09*line;
        piece.scale.setScalar(1+.12*pulse);
      });
      const move = ease((t+.08)/3.22), pan = ease((t-.58)/1.89);
      const focus = rest.clone().lerp(v(1.42,.5,1.46), ease((t-.06)/1.04));
      focus.y += 1.11*(1-descend**2)+.51*lift;
      focus.lerp(v(-.22,.28,.58), pan);
      orbit(focus,.82-.92*move,.47+.80*move,2.59+6.91*ease((t+.03)/2.78));
    };
  }

  if (kind === "chinese-checkers") {
    // A single legal four-hop route through the six-pointed star.
    const before = [[111,103], [9,17], [113,91], [7,16], [112,104], [6,15], [119,112], [2,27],
      [114,105], [1,28], [118,113], [3,7], [105,92], [0,1], [104,79], [28,39], [116,105], [27,50],
      [91,68], [7,27], [115,81], [8,28], [105,59], [1,8], [59,38], [4,7], [79,58], [15,57], [112,90], [27,48]]
      .reduce((s, [from, to]) => play(s, to, from), rules.createGame());
    const { from, path } = play(before,15,103).last;
    if (path.length !== 4) throw Error("Expected a chain of four hops");
    view.place(before);
    for (const m of [...view.rings, view.cursor, view.chosen]) m.visible = false;
    view.route.count = 0;
    const ball = view.marbles[from];
    const rolls = [ball.quaternion.clone()];
    const route = [from,...path].map(index => {
      const { x, z } = library.holeAt(index);
      return v(x,.20, z);
    });
    const glide = new T.CatmullRomCurve3(route);
    const axes = route.slice(1).map((b, k) => {
      const edge = b.clone().sub(route[k]);
      const axis = v(edge.z,0, -edge.x).normalize();
      rolls.push(new T.Quaternion().setFromAxisAngle(axis, edge.length()/.24).multiply(rolls[k]));
      return axis;
    });
    animate = t => {
      const step = Math.max(0,(t-.15)/.56), k = Math.min(3, Math.floor(step));
      const p = sat((step-k)*1.12), a = route[k], b = route[k+1];
      ball.position.lerpVectors(a, b, p);
      ball.position.y += .73*arc(p);
      ball.quaternion.setFromAxisAngle(axes[k], a.distanceTo(b)*p/.24).multiply(rolls[k]);
      const pan = ease((t+.1)/3.13), lift = ease((t-.93)/2.01), reveal = ease((t-1.92)/1.18);
      const focus = glide.getPoint(sat((t-.07)/2.34));
      focus.y += .19+.14*arc(p);
      focus.lerp(v(0,.1,0), .3*pan+.7*reveal);
      orbit(focus,1.17-1.49*pan,.34+.20*pan+.54*lift,2.36+3.59*pan+10.06*reveal);
    };
  }

  if (kind === "go") {
    // Black seals the group's final liberty. Follow the four stones across the
    // grain into the upturned lid, using the board's own capture trajectories.
    const before = [[3,9], [9,3], [3,3], [9,9], [2,7], [10,6], [4,4], [10,5], [3,5], [4,6],
      [5,7], [5,6], [7,4], [7,5], [8,4], [8,5], [6,5], [7,6], [6,6], [8,6], [9,5], [6,4],
      [9,6], [9,7], [8,7], [8,8]].reduce((s, [x, y]) => play(s,13*y+x), rules.createGame(13));
    const after = play(before,13*7+7);
    if (after.last.removed.length !== 4) throw Error("Expected four captured stones");
    const track = replay(before, after);
    view.cursor.visible = false;
    const [black,...prisoners] = view.flying.children;
    const start = black.position.clone();
    animate = t => {
      track(sat((t-.08)/2.64));
      const sweep = ease((t+.3)/3.62), rise = ease((t-.07)/1.42), follow = ease((t-.59)/.79);
      const focus = start.clone();
      focus.y = black.position.y-.12*(1-rise);
      const center = prisoners.reduce((sum, m) => sum.add(m.position), v()).multiplyScalar(.25);
      focus.lerp(center, follow);
      focus.lerp(v(3.15,.15, -1.26), .36*ease((t-2.15)/.85));
      orbit(focus, -.85+1.07*sweep,.44+.57*rise-.25*ease((t-1.32)/.8)+.18*ease((t-2.06)/.98),
        1.97+2.15*rise+1.37*arc((t-.91)/1.91));
    };
  }

  if (kind === "marble-push") {
    // Three against two on the east edge. Ride with the last marble as it
    // tumbles into the channel and drains into the scoring bowl.
    const before = [[44,45,1], [48,48,1], [37,38,0], [12,12,5], [52,52,2],
      [7,20,5], [45,51,2], [55,55,1], [37,39,0], [49,49,1]].reduce(
      (s, [from, to, dir]) => play(s, to, from, dir), rules.createGame("daisy"));
    const after = play(before,40,38,0);
    view.state = before;
    view.place(before);
    const target = view.marbles[after.last.off];
    const track = replay(before, after);
    const row = target.position.clone();
    row.x -= 1.01;
    animate = t => {
      const advance = sat((t-.46)/2.28), enter = ease((t+.25)/1.71);
      track(advance);
      const follow = ease((t-.38)/1.11), swing = ease((t-.31)/2.78);
      const focus = row.clone().lerp(target.position, follow);
      focus.y += .03;
      orbit(focus,.81-.94*swing,.25+.56*enter+.26*swing,
        3.35-.97*enter+1.14*ease((t-1.82)/1.27));
    };
  }

  if (kind === "alkkagi") {
    // Half speed, level with the strike. The loose white stone tips past
    // the board edge, tumbles down its side and skids across the floor.
    const { shotCode, DT } = await import("/src/games/flick/physics.ts");
    const { stepStones } = await import("/src/games/alkkagi/physics.ts");
    const before = [[9,14], [6,13], [11,12], [14,11], [3,15], [9,6], [6,7], [12,5], [3,5], [16,4]]
      .reduce((s, [x, y]) => play(s,19*y+x), rules.createGame("go-5"));
    const after = play(before, shotCode(270,16),0);
    if (after.lost.length !== 1 || after.lost[0] !== 5) throw Error("Expected one white stone overboard");
    view.place(before);
    for (const m of [...view.rings, view.cursor]) m.visible = false;
    const live = view.struck(before, after), arena = rules.arenaOf(before.mode);
    const black = view.mesh(0), white = view.mesh(5);
    const heard = {hits:0, discs:0, walls:0, force:0, at:[]};
    let n = 0, track, exit;
    animate = t => {
      const due = Math.round(Math.max(0, t-.2)*.5/DT);
      while (n < due) {
        n++;
        if (!track && stepStones(live, arena, heard).includes(5)) {
          track = view.trackOf(live[5].fell);
          exit = n;
        }
        for (const hit of heard.at.splice(0)) view.bump(hit, before.mode, n);
        if (track) {
          const pose = track[Math.min(track.length-1, n-exit)];
          if (pose.thud > 6) view.dust.burst(pose.x, pose.y-.1, pose.z,9,1.4,.7,.11, n);
          view.poseFallen(live[5], pose, live[5].fell);
        }
        view.sparks.advance(DT);
        view.dust.advance(DT);
      }
      for (const d of live) if (d.on) view.poseOnBoard(d);
      const slide = ease((t-.35)/.74), pan = ease((t+.2)/3.32), descend = ease((t-1.28)/1.08);
      const focus = black.position.clone().lerp(white.position, slide);
      focus.z -= .35*(1-slide);
      focus.y -= .14*arc((t-1.46)/.69);
      orbit(focus,1.1+.99*pan,.37+.24*arc(t/2.87)-.06*descend,
        2.03+1.18*arc((t-.13)/1.47)+1.82*arc((t-1.26)/1.45)+.55*descend);
    };
  }

  if (kind === "carrom") {
    // A legal opening break through the rack. Cut alongside the white man
    // that runs directly into the top left pocket and settles in the mesh.
    const { shotCode, step, DT } = await import("/src/games/flick/physics.ts");
    const before = rules.createGame();
    const after = play(before, shotCode(256,20), rules.STRIKER,15);
    if (after.sunk.length !== 1 || after.sunk[0] !== 6 || after.foul) throw Error("Expected white in pocket");
    const live = view.struck(before, after), striker = view.mesh(rules.STRIKER), man = view.mesh(6);
    view.state = after;
    view.ring.visible = false;
    let n = 0, sunk;
    animate = t => {
      const due = Math.round(Math.max(0, t-.17)*.25/DT);
      while (n < due) {
        n++;
        if (n === 1) view.dust.burst(rules.slotX(15),.03, rules.BASE,12,.82,.67,.06, n);
        view.beforeStep(live, n);
        if (step(live, rules.ARENA).includes(6)) sunk = n;
        if (sunk && n-sunk < view.sinkFrames) view.sink(6, man, n-sunk);
      }
      for (const d of live) if (d.on) view.put(d);
      const breaking = ease((t-.23)/.73), swing = ease((t+.08)/3.17), drop = ease((t-1.37)/1.44);
      const focus = striker.position.clone().lerp(man.position, breaking);
      focus.y = .05;
      focus.z -= .31*(1-breaking);
      orbit(focus, -.75+.92*swing,.42+.33*ease((t-.09)/.99)+.55*drop,
        2.71+2.68*arc((t+.06)/2.85)-.37*drop);
    };
  }
  if (!fullRoom) {
    // The studio has two narrow softboxes and overhead fill. Reflect them
    // only in the lacquer, keeping broad matte surfaces on a diffuse pass.
    const windows = new T.CubeTexture(Array.from({length:6},(_, face) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#121217";
      ctx.fillRect(0,0,128,128);
      ctx.fillStyle = "#fffbee";
      ctx.filter = "blur(4px)";
      if (face === 2) ctx.fillRect(51,52,45,31);
      if (face === 1 || face === 4) {
        ctx.fillRect(28,23,12,47);
        ctx.fillRect(44,23,12,47);
      }
      return canvas;
    }));
    windows.colorSpace = T.SRGBColorSpace;
    windows.needsUpdate = true;
    const finishes = new Map();
    scene.traverse(object => {
      const m = object.material;
      if (!m?.isMeshStandardMaterial || m.transparent) return;
      if (!finishes.has(m)) {
        const { color, map, side, vertexColors, emissive } = m;
        if (map) map.anisotropy = 1;
        const matte = { color, map, side, vertexColors, emissive };
        finishes.set(m, m.clearcoat || m.metalness || m.roughness < .44
          ? new T.MeshPhongMaterial({...matte, envMap: windows, combine: T.AddOperation,
            reflectivity: m.clearcoat ? .22 : .06, shininess: 90, specular: 0x4a4a4a})
          : new T.MeshLambertMaterial(matte));
      }
      object.material = finishes.get(m);
    });
  }
  window.frame = frame => {
    animate(frame/30);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
}

for (const kind of ["four-in-a-row", "twist-five", "chinese-checkers", "go", "marble-push", "alkkagi", "carrom"]) await shoot(kind, marbles);
