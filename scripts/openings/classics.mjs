// Run node scripts/openings/classics.mjs with Vite listening on :5173.
// Each sequence is a legal move on the actual game's table. The camera, speed
// and lighting are staged for the short film and never run during a game.
import { shoot } from "./studio.mjs";

async function sceneFor(kind) {
  const T = await import("/@id/three");
  const checkers = kind === "checkers", car = kind === "gonu";
  const folder = checkers ? "checkers" : car ? "gonu" : "morris";
  const views = await import("/src/games/" + folder + "/view.ts");
  const rules = await import("/src/games/" + folder + "/rules.ts");
  const View = views.CheckersView || views.GonuView || views.MorrisView;
  const view = new View(document.querySelector("main"), "high", "car");
  cancelAnimationFrame(view.raf);
  cancelAnimationFrame(view.ticking);
  view.observer.disconnect();

  const { camera, renderer, scene } = view;
  const sat = v => Math.max(0, Math.min(1, v));
  const ease = v => sat(v)**2 * (3 - 2*sat(v));
  const arc = v => 4 * sat(v) * (1 - sat(v));
  const v3 = (x, y, z) => new T.Vector3(x, y, z);
  const moves = checkers ? [
    [46,39], [21,30], [39,21], [12,30], [44,37], [30,44],
    [53,35], [3,12], [40,33], [17,26], [35,17], [17,3],
  ] : car ? [[15,11], [2,6], [11,7], [6,10], [13,10]]
    : [20,8,22,12,18,3,11,16].map(to => [-1,to]).concat([[-1,21,12]]);
  const apply = (state, [from, to, extra = -1]) => {
    const next = rules.play(state, { from, to, extra });
    if (!next) throw Error("Illegal move " + from + " to " + to);
    return next;
  };
  const last = moves.pop();
  const before = moves.reduce(apply, car ? rules.createGame("car") : rules.createGame());
  const after = apply(before, last);
  view.place(before);
  const { from, to, removed } = after.effect;
  const mover = from < 0 ? view.spawn(to, before.turn, false) : view.men.get(from);
  const victim = view.men.get(removed[0]);
  const start = from < 0 ? view.source(before, before.turn) : view.at(from);
  const end = view.at(to), hit = view.at(removed[0]);
  const off = view.away(before, 1 - before.turn, 0);
  const orbit = (center, yaw, pitch, distance) => {
    camera.position.set(Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), Math.cos(yaw)*Math.cos(pitch));
    camera.position.multiplyScalar(distance).add(center);
    camera.lookAt(center);
  };
  let animate;
  if (checkers) {
    // Jump the last white man, then show the double disc and gilt crown.
    if (!after.kings[to]) throw Error("Expected a promotion");
    const king = view.man(before.turn, true, 0);
    const [, disc, crown] = king.children;
    king.position.copy(end);
    scene.add(king);
    king.children[0].visible = false;
    animate = t => {
      const leap = sat((t-.31)/.98), rise = arc(leap), landing = arc((t-1.29)/.13);
      mover.position.lerpVectors(start, end, ease(leap));
      mover.position.y = .87*rise + .036*landing;
      mover.rotation.z = .25 * Math.sin(2*Math.PI*leap);
      mover.rotation.y = 1.1 + 2.7*leap;
      const exit = sat((t-1.09)/1.09);
      victim.position.lerpVectors(hit, off, exit);
      victim.position.y += 1.54*arc(exit);
      victim.rotation.set(Math.PI*2*exit, 1.5+exit*9, 0);
      const drop = sat((t-1.34)/.49);
      disc.position.y = .16 + 2.6 * (1-drop*drop) + .051*arc((t-1.83)/.16);
      disc.rotation.y = 2.4*drop;
      disc.visible = drop>0;
      const finish = sat((t-1.77)/.56);
      crown.visible = finish>0;
      crown.position.y = .308 + .12*arc(finish);
      crown.scale.setScalar(.001 + ease(finish) + .2*arc(finish));
      crown.rotation.y = 1.7*(1-finish);
      const k = ease((t+.1)/3.2);
      const center = v3(-1.95,.24,-1.52).lerp(end, ease((t-.16)/1.74));
      center.y = .22 + .43*rise + .08*arc(drop);
      orbit(center, -1.56-1.37*k, .39+.39*Math.sin(Math.PI*k)+.07*k, 2.28+2.34*arc(k)-.52*k);
    };
  } else if (car) {
    // The loop in the lower left of the carved stone connects 13 and 8.
    // Travel at the same speed on the curved and straight parts of the track.
    for (const rock of view.men.values()) rock.position.y = -.015;
    const road = view.road(after.effect, before);
    const path = new T.CatmullRomCurve3(road);
    const distance = path.getLength();
    if (distance < 9 || distance > 11) throw Error("Unexpected car route");
    animate = t => {
      const run = sat((t-.17)/2.18), progress = run*(.86+.14*run);
      mover.position.copy(path.getPointAt(progress));
      mover.position.y = -.015+.022*arc(run);
      mover.rotation.y = -.9+progress*5.5;
      // The second pebble leaves just as the two rims touch.
      const contact = sat((t-2.20)/.63);
      victim.position.lerpVectors(hit, off, contact);
      victim.position.y += 1.18*arc(contact);
      victim.rotation.set(0, 1.5+contact*7, -Math.PI*2*contact);
      const enter = ease((t+.10)/1.0), exit = ease((t-1.38)/1.59);
      const focus = start.clone().lerp(v3(-2.36,.16,2.71),enter).lerp(v3(0,.12,.76),exit);
      focus.lerp(mover.position, .20*(1-exit));
      focus.y = .13;
      const pan = ease((t+.35)/3.5);
      orbit(focus, .49-.89*pan, .31+.79*enter+.21*exit, 3.24+4.07*enter+7.12*exit);
    };
  } else {
    // Drop an ebony man to complete the central mill. The actual table's
    // illuminated inlay appears under it as the captured piece leaves.
    const line = rules.MILLS.find(m => m.includes(to) && m.every(p=>after.board[p]===before.turn));
    if (!line || removed.length !== 1) throw Error("Expected a mill");
    view.showBeams([line], 0);
    animate = t => {
      const fly = sat((t-.18)/1.18), land = arc((t-1.36)/.14);
      mover.position.lerpVectors(start, end, ease(fly));
      mover.position.y += 1.12*arc(fly)+.052*land;
      mover.rotation.set(.14*arc(fly), 1.6*fly, -.22*Math.sin(Math.PI*2*fly));
      const shine = ease((t-1.36)/.23)*(1-.42*ease((t-1.84)/.85));
      view.beamMaterial.opacity = shine;
      view.glowMaterial.opacity = .87*shine;
      const leave = sat((t-1.83)/.92);
      victim.position.lerpVectors(hit, off, ease(leave));
      victim.position.y += 1.02*arc(leave);
      victim.rotation.set(-.21*arc(leave), .45-3.3*leave, 0);
      const pan = ease((t+.1)/3.18), pull = ease((t-1.43)/1.63);
      const center = mover.position.clone().lerp(end,.11+.89*fly).lerp(v3(.2,.14,.18),pull);
      center.y = .10 + .89*arc(fly) - .29*(1-ease(t/.73));
      orbit(center, .84-.96*pan, .32+.19*pan+.71*pull, 2.48+2.5*ease(t/1.36)+8.51*pull);
      view.idle(t);
    };
  }

  // The camera gets close enough to see the grooves on the edge of the pieces.
  // Keep the game's drawn textures and bring out their contours with a broad rim light.
  camera.fov = 36;
  camera.aspect = 16/9;
  camera.updateProjectionMatrix();
  renderer.shadowMap.type = T.BasicShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = .94;
  const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  sun.color.set(car ? "#fff1d7" : checkers ? "#ffe4c7" : "#ffdbab");
  sun.position.set(-4,8,checkers ? 6 : -6);
  sun.intensity = 3.18;
  sun.shadow.normalBias = .012;
  const fill = scene.children.find(o => o.isHemisphereLight);
  fill.color.set("#dcf0ff");
  fill.intensity = 1.41;
  const rim = new T.DirectionalLight("#fff4dc", 1.06);
  rim.position.set(4,3,checkers ? -4 : 3);
  scene.add(rim);
  const materials = new Map();
  scene.traverse(obj => {
    const m = obj.material;
    if (!m?.isMeshStandardMaterial) return;
    if (!materials.has(m)) materials.set(m, new T.MeshPhongMaterial({
      map:m.map, color:m.color, vertexColors:m.vertexColors, side:m.side,
      transparent:m.transparent, opacity:m.transmission ? .33 : m.opacity, depthWrite:m.depthWrite,
      emissive:m.emissive, emissiveIntensity:m.emissiveIntensity,
      specular:m===view.gold ? "#ffdc81" : m.roughness>.6 ? "#161718" : car ? "#524f49" : m===view.materials[0] ? "#574a38" : "#514b43",
      shininess:m===view.gold ? 35 : 56,
    }));
    obj.material = materials.get(m);
  });

  // Soft, progressively smaller contact shadows when a man is lifted.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const brush = shade.getContext("2d");
  const pen = brush.createRadialGradient(64,64,0,64,64,64);
  pen.addColorStop(0,"#1e1108e8");
  pen.addColorStop(.44,"#2219128a");
  pen.addColorStop(.66,"#21191235");
  pen.addColorStop(1,"#21191000");
  brush.fillStyle = pen;
  brush.fillRect(0,0,128,128);
  const disc = new T.PlaneGeometry(4*view.spec.radius,4*view.spec.radius).rotateX(-Math.PI/2);
  const tex = new T.CanvasTexture(shade);
  const shadows = [...view.men.values()].map(man => {
    const shadow = new T.Mesh(disc,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    scene.add(shadow);
    return () => {
      shadow.position.copy(man.position);
      shadow.renderOrder = 1;
      shadow.position.y = .009;
      shadow.visible = man.position.y >= -.04 && man.position.y < .64;
      shadow.material.opacity = 1 - sat(man.position.y*1.65);
    };
  });
  await new Promise(r => setTimeout(r,650));
  const canvas = document.createElement("canvas");
  canvas.width = 1120;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  const vignette = ctx.createRadialGradient(560,315,158,560,315,706);
  vignette.addColorStop(0,"#1b0d0000");
  vignette.addColorStop(.57,"#1b0d0012");
  vignette.addColorStop(1,"#1b0d0063");
  const soft = document.createElement("canvas");
  soft.width = 560;
  soft.height = 315;
  const blur = soft.getContext("2d");
  const aperture = blur.createRadialGradient(280,159,85,280,159,290);
  aperture.addColorStop(0,"#0000");
  aperture.addColorStop(.35,"#0004");
  aperture.addColorStop(1,"#000f");
  window.frame = i => {
    animate(i/30);
    for (const update of shadows) update();
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,0,0,canvas.width,canvas.height);
    // An open lens for the initial macro shot, stopping down as the table is revealed.
    blur.clearRect(0,0,560,315);
    blur.filter = "blur(2.8px)";
    blur.drawImage(canvas,0,0,560,315);
    blur.filter = "none";
    blur.globalCompositeOperation = "destination-in";
    blur.fillStyle = aperture;
    blur.fillRect(0,0,560,315);
    blur.globalCompositeOperation = "source-over";
    ctx.globalAlpha = checkers ? 1 - .54*arc(i/89) : 1-.85*ease(i/65);
    ctx.drawImage(soft,0,0,canvas.width,canvas.height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = vignette;
    ctx.fillRect(0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.97).split(",")[1];
  };
}
for (const kind of ["checkers","gonu","nine-men's-morris"]) await shoot(kind, sceneFor);
