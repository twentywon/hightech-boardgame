// Run with the Vite dev server on :5173. Use the same game states, models,
// materials and strokes as a match, advancing them by the frame number.
import { shoot } from "./studio.mjs";

await shoot("hexa-germ-war", async () => {
  const T = await import("/@id/three");
  const { HexaView } = await import("/src/games/hexa/view.ts");
  const { createGame, at, play } = await import("/src/games/hexa/rules.ts");
  const view = new HexaView(document.querySelector("main"), "high", "open");
  const { camera, scene, renderer } = view;
  cancelAnimationFrame(view.raf);
  cancelAnimationFrame(view.ticking);
  view.observer.disconnect();
  const land = (state, [a,b,c,d]) => play(state, { from: at(a,b), to: at(c,d), extra: -1 });
  const before = [
    [-4,4,-3,3],[0,4,0,2],[-3,3,-2,1],[0,2,0,1],[4,0,3,0],
    [0,1,1,0],[0,-4,0,-3],[1,0,1,-1],[4,0,3,1],[1,-1,0,-1],
  ].reduce(land, createGame("open"));
  const after = land(before, [-2,1,0,0]);
  if (after.effect.converted.length !== 4) throw Error("Expected four conversions");

  // Separate the animation from the browser clock. The same motion curves
  // drive the launch, droplets, ripples and individual colour fronts.
  const tracks = [];
  view.tween = (delay, duration, update) => tracks.push({ delay, duration, update });
  view.sync(before, false);
  view.animate(before, after);
  view.last.visible = false;
  const flash = new T.PointLight("#63beff", 0, 2.8);
  flash.position.set(0,.65,0);
  scene.add(flash);
  camera.fov = 34;
  camera.updateProjectionMatrix();
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = .93;
  const key = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  key.shadow.mapSize.set(1024,1024);
  key.shadow.radius = 3;
  key.position.set(-1,5,-4);
  key.intensity = 2.08;
  scene.environmentIntensity = .18;
  // Cool the light on the dish under the spotlit colonies.
  for (const mesh of scene.children) {
    if (mesh.renderOrder === -1 && mesh.material?.isMeshStandardMaterial) mesh.material.color.set("#657996");
    if (mesh.geometry?.type === "ShapeGeometry" && mesh.material?.map) mesh.material.color.set("#86b9c4");
  }
  const shade = document.createElement("canvas");
  shade.width = shade.height = 96;
  const ctx = shade.getContext("2d");
  const radial = ctx.createRadialGradient(48,48,7,48,48,48);
  radial.addColorStop(0, "#061226cf");
  radial.addColorStop(.56, "#06122684");
  radial.addColorStop(1, "#06122600");
  ctx.fillStyle = radial;
  ctx.fillRect(0,0,96,96);
  const surface = new T.CanvasTexture(shade);
  const shadows = view.germs.map(() => {
    const mesh = new T.Mesh(new T.PlaneGeometry(.96,.96),
      new T.MeshBasicMaterial({ map: surface, transparent:true, depthWrite:false }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  });
  const smooth = x => (x = Math.min(1,Math.max(0,x)), x*x*(3-2*x));

  window.frame = index => {
    const t = index / 30;
    const tick = (t - .19) * 742;
    const u = smooth((t + .17) / 3.34);
    const follow = smooth((t - .2) / 1.12);
    view.uniforms.value = t;
    view.germs.forEach(({ pulse, inner }, i) => {
      const v = Math.sin(3*t + i*1.37);
      pulse.scale.set(1 + .027*v, 1 - .024*v, 1 + .032*v);
      inner.rotation.y = t*.39 + i;
    });
    for (const {delay,duration,update} of tracks)
      if (tick >= delay) update(Math.min(1,(tick-delay)/duration));
    shadows.forEach((shade,i) => {
      const {group} = view.germs[i];
      shade.visible = group.visible;
      shade.position.copy(group.position).setY(.004);
      shade.material.opacity = 1 - smooth(group.position.y / 1.8);
      shade.scale.setScalar(group.scale.x + .15*group.position.y);
    });
    flash.intensity = 1.45 * smooth((tick-650)/140) * (1-smooth((tick-790)/535));
    camera.position.set(-1.96 + 3.2*u, 1.48 + 3.17*u, 3.5 - 1.05*u);
    camera.lookAt(-1.18 + 1.43*follow, .32 + 1.16*Math.sin(follow*Math.PI) - .21*u, 0);
    renderer.render(scene,camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
});

// Two games use the same spiral pad, but with different objectives. Stay
// close to the double capture; for Hex, track back to show the winning path.
async function notebook(kind) {
  const T = await import("/@id/three");
  const boxes = kind === "dots-and-boxes";
  const mod = await import(boxes ? "/src/games/dots/config.ts" : "/src/games/hex/config.ts");
  const config = boxes ? mod.dotsConfig : mod.hexConfig;
  const view = config.view(document.querySelector("main"), "high");
  cancelAnimationFrame(view.raf);
  view.observer.disconnect();
  const { scene, renderer, camera, page } = view;
  page.width = page.height = 1536;
  const unit = page.width / (2 * view.game.half);
  const marks = boxes
    ? [17,22,6,23,14,10,50,26,37,42,21,7,36,53,32,12,8,11,31,45,52,13,18,24,46,33,25,39,47,43,38,51,9,49,16,5,48,20,3,40,41,44]
    : [16,29,17,23,30,25,31,19,37,20,9,28,18,26,3,15,22,34,10,11,40,24];
  const game = marks.reduce((s,to) => config.game.play(s,{from:-1,to,extra:-1}),config.game.create(boxes ? "5" : "7"));
  if (boxes ? game.last.closed.length !== 2 : game.winner !== 1) throw Error("Invalid notebook move");
  view.sync(game,false);
  const smooth = x => (x = Math.min(1,Math.max(0,x)), x*x*(3-2*x));
  const key = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  key.position.set(-6,8,-3);
  key.intensity = 1.96;
  // A matte page holds the printed grid and pigment even at grazing angles.
  const sheet = scene.children.find(mesh => mesh.material?.map === view.texture);
  sheet.material = new T.MeshLambertMaterial({map:view.texture, color:"#eeeae2"});
  scene.environmentIntensity = .18;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.radius = 2.6;
  camera.fov = 34;
  camera.updateProjectionMatrix();
  const pencil = view.hand[boxes ? 0 : 1];
  pencil.scale.setScalar(1.32);

  // Follow the actual pencil artwork, lifting off the sheet between strokes.
  const strokes = boxes ? [
    [.20,.92,0,.48],
    [1.15,1.72,.48,.74],
    [1.86,2.43,.74,1],
  ] : [[.20,1.27,0,1]];
  const trace = u => {
    const tip = view.repaint(Math.min(.999999,u));
    return new T.Vector3((tip.x - page.width/2)/unit + view.pageX, .068, (tip.y - page.height/2)/unit);
  };
  const draw = t => {
    let tip;
    for (let i=0; i<strokes.length; i++) {
      const [start,end,from,to] = strokes[i];
      if (t < start) {
        const prev = strokes[i - 1];
        const k = smooth((t - (prev?.[1] ?? -.2))/(start - (prev?.[1] ?? -.2)));
        const a = prev ? trace(from - .00001) : trace(0).add(new T.Vector3(.42,.63,-.52));
        tip = a.lerp(trace(from),k);
        if (prev) tip.y += .21 * Math.sin(k*Math.PI);
      } else if (t < end) {
        const k = (t - start)/(end - start);
        tip = trace(from + (to - from)*(i===0 && boxes ? smooth(k) : k));
      }
      if (tip) break;
    }
    if (!tip) {
      const k = smooth((t-strokes.at(-1)[1])/.56);
      tip = trace(1).add(new T.Vector3((boxes ? 1.48 : 4.4)*k, (boxes ? 1.39 : 2.4)*k, -.48*k));
      view.repaint(1);
    }
    pencil.position.copy(tip);
    pencil.rotation.y = .22 + .09*Math.sin(t*6);
    pencil.visible = true;
  };
  const chain = boxes ? [] : [28,29,23,24,25,19,20].map(index => mod.hexLayout(game.size).points[index]);
  function connect(t) {
    const ctx = page.getContext("2d");
    // A continuous line starting at the blue left margin, crossing
    // the player's seven adjacent cells and ending on the right margin.
    const pos = smooth((t - 1.28)/1.16) * (chain.length - 1);
    ctx.save();
    ctx.translate(page.width/2,page.height/2);
    ctx.scale(unit,unit);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(chain[0].x,chain[0].z);
    for(let i=1;i<chain.length;i++) {
      const a = chain[i-1], b = chain[i], p = Math.min(1,pos - i + 1);
      if(p < 0) break;
      ctx.lineTo(a.x + p*(b.x-a.x),a.z + p*(b.z-a.z));
    }
    ctx.lineWidth = .181;
    ctx.strokeStyle = "#234599";
    ctx.stroke();
    ctx.lineWidth = .094;
    ctx.strokeStyle = "#75baed";
    ctx.stroke();
    for(let i=0;i<=pos;i++) {
      const {x,z} = chain[i];
      ctx.beginPath();
      ctx.arc(x,z,.096 + .055*Math.max(0,1-pos+i),0,2*Math.PI);
      ctx.fillStyle = "#fff8da";
      ctx.fill();
      ctx.lineWidth = .035;
      ctx.strokeStyle = "#234599";
      ctx.stroke();
    }
    ctx.restore();
  }

  window.frame = index => {
    const t = index/30;
    const u = smooth((t+.29)/3.62);
    draw(t);
    if (boxes) {
      camera.position.set(-2.98 + 3.03*u, 1.77 + 4.93*u, 3.57 - .62*u);
      camera.lookAt(-1.04 + .21*u,.15 + .18*(1-u),-.19 + .17*smooth(t/.93));
    } else {
      const pull = smooth((t-.42)/2.19);
      if (t > 1.28) connect(t);
      camera.position.set(1.2 - 1.5*u, 1.65 + 6.35*pull + 1.86*u, 3.18 + .42*u);
      camera.lookAt(0,.26*(1-pull),0);
    }
    renderer.render(scene,camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
}
for (const game of ["dots-and-boxes","hex"]) await shoot(game, notebook);
