// npm run dev on port 5173, then node scripts/openings/throw.mjs [janggi | yacht | yut-nori].
import { shoot } from "./studio.mjs";

await shoot("janggi", async () => {
  const { RADIUS, THICK } = await import("/src/games/janggi/pieces.ts");
  const T = await import("/@id/three");
  const { JanggiView } = await import("/src/games/janggi/view.ts");
  const { createGame, play, at } = await import("/src/games/janggi/rules.ts");
  const view = new JanggiView(document.querySelector("main"), "high", "cho");
  cancelAnimationFrame(view.raf);
  view.observer.disconnect();
  const { renderer, camera, scene } = view;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 0.92;
  camera.fov = 33;
  camera.updateProjectionMatrix();
  // Develop the horse as a screen to move the cannon to the centre file.
  // It can now leap the Cho soldier to capture the Han soldier.
  const opening = [[1,9,2,7],[0,3,0,4],[1,7,4,7],[8,3,8,4],[4,7,4,3]];
  let state = createGame();
  for (const [x,y,a,b] of opening) {
    if (a === 4 && b === 3) view.render(state.board);
    state = play(state, { from:at(x,y), to:at(a,b) });
    if (!state) throw Error("Illegal cannon sequence");
  }
  const cannon = view.meshes[at(4,7)], soldier = view.meshes[at(4,3)];
  const start = cannon.position.clone(), target = soldier.position.clone();
  const yaw = cannon.quaternion.clone();
  const up = new T.Vector3(0,1,0), axis = new T.Vector3(0,0,-1);
  const lamp = scene.children.find(o=>o.isDirectionalLight && o.castShadow);
  lamp.position.set(-5.5,8,-1.5);
  lamp.shadow.mapSize.set(1536,1536);
  lamp.shadow.normalBias = .012;
  // Tight occlusion around the octagonal bases fades on lifting.
  const shade = document.createElement("canvas");
  shade.width = shade.height = 128;
  const pen = shade.getContext("2d"), fade = pen.createRadialGradient(64,64,34,64,64,64);
  fade.addColorStop(0,"#200d03");
  fade.addColorStop(.45,"#200d0360");
  fade.addColorStop(1,"#200d0300");
  pen.fillStyle = fade;
  pen.fillRect(0,0,128,128);
  const map = new T.CanvasTexture(shade), plane = new T.PlaneGeometry(1,1);
  const contacts = view.meshes.filter(Boolean).map(piece => {
    const shadow = new T.Mesh(plane,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
    shadow.scale.setScalar(RADIUS[piece.userData.piece.toUpperCase()]*3.1);
    shadow.rotation.x = -Math.PI/2;
    scene.add(shadow);
    return {piece,shadow};
  });
  const smooth = n => { n = Math.max(0,Math.min(1,n)); return n*n*(3-2*n); };
  await new Promise(resolve => setTimeout(resolve, 500));
  window.frame = index => {
    const t = index/30, sweep = smooth((t+.38)/3.6);
    const p = Math.max(0,Math.min(1,(t-.44)/1.22));
    const arc = 4*p*(1-p), bounce = Math.max(0,1-(t-1.66)/.23);
    cannon.position.lerpVectors(start, target, smooth(p));
    cannon.position.y += .77*arc + (t >= 1.66 ? .042*Math.abs(Math.sin(bounce*Math.PI*2))*bounce : 0);
    cannon.quaternion.copy(yaw);
    cannon.rotateX(-.25*arc);
    cannon.rotateY(.15*Math.sin(Math.PI*2*p));
    // The captured piece tumbles clear of the file just before the landing.
    const q = Math.min(1,Math.max(0,(t-1.46)/.84));
    soldier.position.copy(target);
    soldier.position.x += 4.35*q;
    soldier.position.y += 4*q*(1-q)*1.04;
    soldier.position.z += .65*q;
    soldier.quaternion.setFromAxisAngle(axis, 6.28*q)
      .multiply(new T.Quaternion().setFromAxisAngle(up, q*1.3)).multiply(yaw);
    const follow = smooth((t-.16)/2.23);
    camera.position.set(1.85-2.27*sweep,1.90+1.19*sweep, 3.5-2.99*follow+.35*sweep);
    camera.lookAt(0, .33 + .28*arc, 1.27-2.75*follow);
    for (const {piece,shadow} of contacts) {
      shadow.position.copy(piece.position);
      shadow.position.y = target.y - THICK/2 + .003;
      shadow.material.opacity = .58*Math.exp(-10*(piece.position.y-target.y));
    }
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
});

await shoot("yacht", async () => {
  const T = await import("/@id/three");
  const { YachtView } = await import("/src/games/yacht/view.ts");
  const { throwDice, sample, cupAt, smooth } = await import("/src/games/yacht/throw.ts");
  const { SIZE } = await import("/src/games/yacht/dice.ts");
  const view = new YachtView(document.querySelector("main"), "high");
  cancelAnimationFrame(view.raf);
  view.observer.disconnect();
  const { scene, camera, renderer, cup, dice } = view;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = .94;
  scene.children.find(o=>o.isDirectionalLight && o.castShadow).shadow.mapSize.set(1536,1536);
  // No second transmission render for the glass on the side console.
  scene.traverse(obj => {
    if (obj.material?.transmission) {
      obj.material.transmission = 0;
      obj.material.opacity = .16;
    }
  });
  const shadows = dice.map(die=>scene.children[scene.children.indexOf(die)-1]);
  // Seed only this film. The game's own rigid-body sequence produces five fives.
  let seed = 137;
  const paths = throwDice([0,1,2,3,4], [5,5,5,5,5], () => ((seed = (1664525*seed + 1013904223) >>> 0) / 4294967296));
  await new Promise(resolve => setTimeout(resolve, 500));
  window.frame = index => {
    const t = index/30, ms = 260+t*682;
    const pan = smooth((t-.15)/1.6), zoom = smooth((t-.38)/1.22), overhead = smooth((t-.94)/1.97);
    cupAt(ms,cup.position,cup.quaternion);
    dice.forEach((die,i) => {
      view.applyPose(i, sample(i, ms, paths.get(i)));
      const {x,y,z} = die.position;
      const height = Math.max(0, y - SIZE/2), shadow = shadows[i];
      shadow.visible = height < 1.6 && Math.abs(z) < 2.1;
      shadow.position.set(x + height*.14, .017, z + height*.07);
      shadow.scale.setScalar(1 + height*.35);
      shadow.material.opacity = .57/(1+4*height);
    });
    // Look into the cup, then arc down to follow the pour and the first impact.
    const peek = 1-smooth((t-.06)/.97);
    camera.position.set(-1.96+2.84*overhead+1.06*peek, 6.1-2.85*pan+2.85*overhead+1.67*peek, 4.35+1.44*pan-2.80*overhead);
    camera.lookAt(3.53-3.52*pan, 3.08-2.58*smooth((t-.4)/1.14)+.20*Math.exp(-((t-1.21)**2)/.048), .84-.09*pan+.29*smooth((t-1.1)/.91)+.28*overhead);
    camera.fov = 26+23*zoom-11*overhead;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
});

await shoot("yut-nori", async () => {
  const T = await import("/@id/three");
  const { YutView } = await import("/src/games/yut/view.ts");
  const { toss, THROW_Z } = await import("/src/games/yut/toss.ts");
  const { STICK } = await import("/src/games/yut/props.ts");
  const view = new YutView(document.querySelector("main"), "high");
  cancelAnimationFrame(view.raf);
  view.observer.disconnect();
  const { scene, camera, renderer } = view;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  const sun = scene.children.find(o=>o.isDirectionalLight && o.castShadow);
  sun.shadow.mapSize.set(1536,1536);
  sun.shadow.normalBias = .009;
  sun.position.set(-5,7,-3);
  view.sync({
    pieces:[[2,15,17,-1],[0,7,14,22]],
    sticks:[false,false,false,false], throwId:0, moveId:0, walk:null,
  }, false);
  // Give each stick a clear landing lane. Four rounded backs up make 모.
  let seed = 249;
  const casts = view.sticks.map((stick,i) => {
    const spot = new T.Vector3((i-1.5)*.93, STICK.height/2+.002, THROW_Z+[.13,-.14,.18,-.04][i]);
    return toss(stick,i,spot,[1.94,1.6,1.46,1.28][i],false,
      () => ((seed = (1664525*seed + 1013904223) >>> 0) / 4294967296));
  });
  const smooth = n => { n = Math.max(0,Math.min(1,n)); return n*n*(3-2*n); };
  await new Promise(resolve => setTimeout(resolve, 500));
  window.frame = index => {
    const t = index/30, ms = t*504;
    const pan = smooth((t+.35)/3.45), spread = smooth((t-.03)/.98), land = smooth((t-1.39)/1.38);
    casts.forEach((cast,i)=>cast.motion(Math.min(cast.duration, Math.max(0, ms-i*14))));
    const rise = smooth((ms-80)/370) * (1-smooth((ms-530)/420));
    const follow = 4.22*rise;
    camera.position.set(1.66-2.89*pan,2.50+follow+1.70*land,7.40+1.40*rise-.52*land);
    camera.lookAt(0,.08+follow+.55*Math.exp(-((t-1.48)**2)/.051),4.59-.34*land);
    camera.fov = 39+6*spread-7*land+16*Math.exp(-((t-1.44)**2)/.074);
    camera.updateProjectionMatrix();
    renderer.render(scene,camera);
    return renderer.domElement.toDataURL("image/jpeg",.97).split(",")[1];
  };
});
