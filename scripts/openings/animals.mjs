// Render with the local Vite server running. All positions come from the
// games' rule modules, and all pieces and boards from their live views.
import { shoot } from "./studio.mjs";

async function sceneFor(kind) {
  const T = await import("/@id/three");
  const [folder, type, variant] = {
    "hare-and-hounds": ["hare", "HareView"],
    "fox-and-geese": ["foxgeese", "FoxGeeseView"],
    mancala: ["mancala", "MancalaView"],
    hnefatafl: ["tafl", "PointBoardView"],
    "game-of-the-amazons": ["amazons", "AmazonsView", "8"],
    "wall-race": ["wallrace", "WallRaceView"],
  }[kind];
  const rules = await import("/src/games/" + folder + "/rules.ts");
  const views = await import("/src/games/" + (folder === "tafl" ? "points" : folder) + "/view.ts");
  const board = kind === "hnefatafl" ? (await import("/src/games/tafl/board.ts")).taflBoard("defenders") : variant;
  const view = new views[type](document.querySelector("main"), "high", board);
  cancelAnimationFrame(view.raf);
  cancelAnimationFrame(view.ticking);
  view.observer?.disconnect();

  const { camera, renderer, scene } = view;
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const sat = p => Math.max(0,Math.min(1,p));
  const ease = p => sat(p)**2 * (3-2*sat(p));
  const arc = p => 4*sat(p)*(1-sat(p));
  const orbit = (target, yaw, pitch, distance) => {
    camera.position.set(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch))
      .multiplyScalar(distance).add(target);
    camera.lookAt(target);
  };
  const advance = (s, [from, to, extra = -1]) => {
    const next = rules.play(s,{from,to,extra});
    if (!next) throw Error("Illegal move " + [from,to,extra]);
    return next;
  };
  const hop = (piece, a, b, p, height, bank) => {
    piece.position.lerpVectors(a, b, ease(p));
    piece.position.y += height * arc(p) + .034 * arc((p-1)*7);
    piece.rotation.z = bank * Math.sin(2*Math.PI*sat(p));
  };
  let animate;
  if (kind === "hare-and-hounds") {
    // The hound steps forward, just as the hare escapes via its old square.
    const opening = [[0,2],[10,7],[2,5],[7,10],[5,8],[10,7],[1,4]];
    const before = opening.reduce(advance, rules.createGame());
    const finish = [[7,5],[3,6],[5,3]].reduce(advance, before);
    if (finish.winner !== 1) throw Error("Expected a hare escape");
    view.place(before);
    const at = index => {
      const {x,z} = views.placeAt(index);
      return v(x,view.hare.position.y,z);
    };
    const [start,center,corner,edge] = [7,5,3,6].map(at);
    const dog = view.hounds[before.hounds.indexOf(3)];
    delete document.documentElement.dataset.capture;
    view.drawPrints(finish);
    view.printPaint.color.set("#fdf2d5");
    view.printPaint.opacity = .9;
    animate = t => {
      const a = (t-.18)/.75, b = (t-.88)/.68, c = (t-1.57)/.93;
      if (t<1.45) hop(view.hare,start,center,a,.79,.14);
      else hop(view.hare,center,corner,c,1.22,.18);
      hop(dog,corner,edge,b,.57,-.13);
      view.prints.count = Math.round(4*ease((c-.2)/.56));
      const k = ease((t+.27)/3.56);
      orbit(v(1.31-2.99*k,.84+.39*arc(a)+.50*arc(c),-.45+1.2*k+1.19*ease(c)),
        .66-1.45*ease((t+.28)/1.78)+.53*ease(c),.43+.24*arc(k)-.12*k,6.05+2.05*arc(k)-1.38*k);
    };
  }
  if (kind === "fox-and-geese") {
    // A double jump out of the centre and along the left arm of the cross.
    const before = [[20,13],[9,10],[22,16]].reduce(advance, rules.createGame());
    const second = advance(before,[10,22]);
    const end = advance(second,[22,20]);
    if (!second.chain || end.geese.length !== 11) throw Error("Expected two geese");
    view.place(before);
    const at = index => {
      const {x,z} = views.pointAt(index);
      return v(x,0,z);
    };
    const [a,b,c] = [before,second,end].map(s => at(s.fox));
    const fly = (state, p, direction) => {
      const id = state.last.taken;
      const piece = view.geese[before.geese.indexOf(id)];
      const q = sat(p);
      piece.position.copy(at(id)).add(v(direction*3.8*q, 1.7*arc(q), -3.5*q));
      piece.rotation.set(.43*arc(q), q*3.8, -direction*.65*arc(q));
      piece.visible = q<1;
    };
    animate = t => {
      const p = (t-.22)/1.04, q = (t-1.46)/1.0;
      if (t<1.41) hop(view.fox,a,b,p,1.32,.15);
      else hop(view.fox,b,c,q,1.14,.21);
      fly(second,(p-.62)/1.22,1);
      fly(end,(q-.6)/1.03,-1);
      const k = ease((t+.21)/3.42);
      const aim = a.clone().lerp(b,ease((t+.08)/1.61)).lerp(c,ease((t-1.3)/1.41));
      aim.y = .54 + .78*arc(p)+.64*arc(q);
      aim.x += .34*k;
      orbit(aim,.15-.44*arc(k)+.45*k,.59+.21*arc(k)-.24*k,3.8+1.6*arc(k)-1.12*k);
    };
  }
  if (kind === "wall-race") {
    // The blue player drops the slat into the groove just as red reaches the crossing.
    const { H_BASE:H, V_BASE:V } = rules;
    const moves = [V+21, V+26, H+45, H+41, 67,13,58,22,49,31,40,H+27];
    const block = moves.reduce((s,to) => advance(s,[-1,to]),rules.createGame());
    const reply = advance(block,[-1,41]);
    view.place(block);
    const wall = view.walls.get(block.last), pawn = view.pawns[0];
    const src = view.stores[1][block.left[1]].position.clone(), dest = wall.position.clone();
    const start = pawn.position.clone(), end = views.pointAt(reply.last);
    animate = t => {
      const p = (t-.12)/1.32, q = (t-1.68)/.68;
      wall.position.lerpVectors(src,dest,ease(p/.86));
      wall.position.y += 1.8 * arc(p) + .075*arc((p-1)*6);
      wall.rotation.set(.26*arc(p),.47*Math.sin(2*Math.PI*sat(p/.87)),.16*arc(p));
      hop(pawn,start,v(end.x,start.y,end.z),q,.62,-.21);
      const k = ease((t+.35)/3.6);
      const aim = wall.position.clone().lerp(v(0,.43,-.52), .24+.76*ease((p-.39)/.67));
      aim.x += .52*ease(q);
      aim.y += .17*arc(q);
      orbit(aim,-.38-1.64*k,.5+.37*k+.16*arc(p),4.17+2.49*arc(k)+.39*k);
    };
  }
  if (kind === "hnefatafl") {
    // The king rounds the line of raiders. A black pursuer arrives one move too late.
    const chase = [[33,36],[48,45],[36,14],[49,48],[14,25],[38,27],[25,24],[60,38],[24,23]];
    const before = chase.reduce(advance,rules.createGame());
    const finish = [[38,33],[23,34],[33,0]].reduce(advance,before);
    if (finish.winner !== 0) throw Error("Expected an escape to the corner");
    view.rebuild(rules.tafl.owners(before),rules.tafl.crowned(before));
    const king = view.meshes.get(38), raider = view.meshes.get(23);
    const [start,edge,escape] = [38,33,0].map(n => view.at(n,king.position.y));
    const [a,b] = [23,34].map(n => view.at(n));
    animate = t => {
      const p = (t-.24)/.93, q = (t-1.22)/.48, r = (t-1.74)/.76;
      if (t<1.55) hop(king,start,edge,p,.072,.048);
      else hop(king,edge,escape,r,.12,.067);
      hop(raider,a,b,q,.21,-.18);
      const k = ease((t+.32)/3.54);
      const aim = start.clone().lerp(edge,ease((t-.02)/1.29)).lerp(escape,ease((t-1.53)/1.12));
      aim.y += .08;
      aim.x += .31 * arc(k);
      orbit(aim,-1.07-1.69*k,.29+.58*arc(k)+.08*k,1.68+2.35*arc(k)-.34*k);
    };
  }
  if (kind === "game-of-the-amazons") {
    // Retiming the live shot lets the camera follow the shaft into the burnt square.
    const before = rules.createGame(8), after = advance(before,[40,26,30]);
    const keys = [];
    view.tween = (delay,duration,apply) => keys.push({delay,duration,apply});
    view.animate(before,after);
    const queen = view.amazons.children.find(g => g.userData.square === after.last.from);
    const {x,z} = view.at(after.last.arrow);
    const {delay, duration} = keys[3];
    animate = t => {
      const ms = (t-.18)*(delay+duration)/2.21;
      for (const key of keys) {
        if (ms < key.delay || key.done) continue;
        const q = sat((ms-key.delay)/key.duration);
        key.apply(q);
        key.done = q===1;
      }
      const k = ease((t+.25)/3.48), p = (ms-delay)/duration;
      const aim = queen.position.clone().add(v(.09+.22*ease((t-.76)/.71),.57,0));
      aim.lerp(v(x,.27,z),ease((p+.18)/1.36));
      aim.y += .56*arc(p);
      orbit(aim,.58-1.06*arc(k)+.14*k,.44-.21*k+.26*arc(p),2.81-.4*k+.76*arc(p)-.93*ease(p));
    };
  }
  if (kind === "mancala") {
    // Four glass beads leave a pit in a cascade. The fourth earns another turn.
    const before = [2,0,9,11,1,7,0,10].reduce((s,to) => advance(s,[-1,to]),rules.createGame());
    const after = advance(before,[-1,2]);
    view.sync(before,false);
    const {pit,path} = after.sown;
    // Pick up the outer beads first and fan the trajectories to keep them apart.
    const lift = [1,3,2,0], curve = [.11,-.33,.27,-.24];
    const stones = path.map((to,i) => {
      const id = view.contents[pit][lift[i]];
      return { id, to, start:view.at[id].clone(), end:view.spot(to,before.board[to]), spin:view.lean[id] };
    });
    animate = t => {
      let dirty = false;
      stones.forEach(({id,to,start,end,spin},i) => {
        const u = (t-.19-.113*i)/(.69+.38*i);
        const p = sat(u);
        const bead = view.at[id].lerpVectors(start,end,.56*p+.44*ease(p));
        bead.y += (1.02+.17*i)*arc(p) + .13*arc((u-1)*8) + .03*arc((u-1.125)*16);
        bead.z += curve[i]*arc(p);
        view.lean[id] = spin + p*(4+i);
        if (p>0 && view.shown[pit]===stones.length-i) {
          view.shown[pit]--;
          dirty = true;
        }
        if (p===1 && !view.fresh.has(to)) {
          view.shown[to]++;
          view.fresh.add(to);
          dirty = true;
        }
      });
      if (dirty) view.paintCounts();
      view.place();
      const k = ease((t+.22)/3.41), q = sat((t-.27)/2.17);
      const aim = v(-.65+5.07*(.41*ease(q)+.59*q),.42+.57*arc(q),1-.69*ease((t-1.52)/1.06));
      orbit(aim,-.46+1.07*k,1.06-.47*arc(k)+.05*k,3.24+2.09*arc(k)+1.04*k);
    };
  }
  if (!animate) throw Error("Unknown opening " + kind);
  renderer.shadowMap.type = T.BasicShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias = .009;
  sun.color.set("#ffe6c4");
  sun.intensity = 3.05;
  sun.position.set(-5,8,3);
  const sky = scene.children.find(o => o.isHemisphereLight);
  sky.color.set("#dceeff");
  sky.intensity = 1.46;
  const rim = new T.DirectionalLight("#fff2d3",1.25);
  rim.position.set(4,4,-5);
  scene.add(rim);
  // Draw near geometry first so the software renderer can skip obscured scenery.
  renderer.setOpaqueSort((a,b) => a.renderOrder-b.renderOrder || a.z-b.z);
  const paints = new Map();
  scene.traverse(mesh => {
    const m = mesh.material;
    if (!m?.isMeshStandardMaterial || (m.isMeshPhysicalMaterial && m.clearcoat>.35)) return;
    if (!paints.has(m)) paints.set(m, new T.MeshPhongMaterial({
      color:m.color, map:m.map, emissive:m.emissive, emissiveIntensity:m.emissiveIntensity,
      alphaTest:m.alphaTest, transparent:m.transparent, opacity:m.opacity, side:m.side,
      depthWrite:m.depthWrite, vertexColors:m.vertexColors, shininess:58,
      specular:m.roughness>.58 ? "#191919" : "#554537",
    }));
    mesh.material = paints.get(m);
  });
  camera.fov = 34;
  camera.updateProjectionMatrix();
  window.frame = i => {
    animate(i/30);
    renderer.render(scene,camera);
    return renderer.domElement.toDataURL("image/jpeg",.967).split(",")[1];
  };
}

for (const kind of ["hare-and-hounds","fox-and-geese","wall-race","game-of-the-amazons","mancala","hnefatafl"])
  await shoot(kind, sceneFor);
