// With the Vite dev server running, use node scripts/openings/chess.mjs.
// The move and the models come straight from the game. Only the shot is staged.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.route("**/chess-studio", route => route.fulfill({
    contentType: "text/html",
    body: '<!doctype html><body style="margin:0"><main style="height:100vh"></main>',
  }));
  await page.goto("http://127.0.0.1:5173/chess-studio");
  await page.evaluate(async () => {
    const T = await import("/@id/three");
    const { ChessView } = await import("/src/games/chess/view.ts");
    const { createGame, play, createEngine } = await import("/src/games/chess/rules.ts");
    const { toWorld } = await import("/src/games/chess/coordinates.ts");
    const view = new ChessView(document.querySelector("main"), "high");
    cancelAnimationFrame(view.raf);
    view.observer.disconnect();
    const { renderer, camera, scene } = view;

    // Sicilian defence, 1. e4 c5 2. Nf3.
    const state = play(play(createGame(), { from:"e2", to:"e4" }), { from:"c7", to:"c5" });
    view.render(createEngine(state));
    if (!play(state, { from:"g1", to:"f3" })) throw Error("Illegal knight move");
    const knight = view.tokens.get("g1").mesh;
    const a = toWorld("g1"), b = toWorld("f3");

    // Contact shadows under the felt bases fade as the piece lifts.
    const shade = document.createElement("canvas");
    shade.width = shade.height = 128;
    const ctx = shade.getContext("2d"), g = ctx.createRadialGradient(64,64,20,64,64,64);
    g.addColorStop(0, "#210a04b0");
    g.addColorStop(.45, "#210a0450");
    g.addColorStop(1, "#210a0400");
    ctx.fillStyle = g;
    ctx.fillRect(0,0,128,128);
    const map = new T.CanvasTexture(shade), plane = new T.PlaneGeometry(1.13,1.13);
    let moving;
    view.tokens.forEach(({ mesh }) => {
      const shadow = new T.Mesh(plane, new T.MeshBasicMaterial({ map, transparent:true, depthWrite:false }));
      shadow.rotation.x = -Math.PI/2;
      shadow.position.set(mesh.position.x, .215, mesh.position.z);
      scene.add(shadow);
      if (mesh === knight) moving = shadow;
    });

    // Keep the original wood and grain, but use sharper highlights for the close-up.
    renderer.shadowMap.type = T.BasicShadowMap;
    scene.fog.color.set("#332125");
    renderer.setClearColor("#332125");
    scene.fog.near = 5;
    scene.fog.far = 18;
    const remap = new Map();
    scene.traverse(obj => {
      const m = obj.material;
      if (!m?.isMeshStandardMaterial) return;
      if (!remap.has(m)) remap.set(m, new T.MeshPhongMaterial({
        map:m.map, color:m.color, vertexColors:m.vertexColors, transparent:m.transparent, opacity:m.opacity,
        side:m.vertexColors ? T.FrontSide : m.side, specular:m.vertexColors ? "#716c61" : "#2e2a25",
        shininess:m.vertexColors ? 48 : 22,
      }));
      obj.material = remap.get(m);
    });
    const side = new T.DirectionalLight("#fff1dc", 1.65);
    side.position.set(7,4,4);
    scene.add(side);
    const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
    sun.position.set(-5,6,-5);
    sun.intensity = 3.75;
    sun.color.set("#ffdec0");
    sun.shadow.normalBias = .022;
    const fill = scene.children.find(o => o.isHemisphereLight);
    fill.color.set("#dbe9ff");
    fill.intensity = 1.35;
    camera.fov = 33;
    camera.aspect = 16/9;
    camera.updateProjectionMatrix();
    await new Promise(resolve => setTimeout(resolve, 500));

    // The knight rises over the pawns, then settles while the lens pulls back.
    const sat = v => Math.max(0,Math.min(v,1));
    const ease = v => sat(v)**2 * (3-2*sat(v));
    window.frame = i => {
      const t = i/89, leap = sat((t-.145)/.585);
      const s = ease((leap-.08)/.81);
      const h = 1.58 * Math.sin(Math.PI*leap)**1.28;
      const tap = .042 * Math.sin(sat((t-.73)/.063)*Math.PI);
      const x = a.x+(b.x-a.x)*s, z = a.z+(b.z-a.z)*s;
      knight.position.set(x, .22+h+tap, z);
      knight.rotation.y = Math.PI-.22*Math.sin(Math.PI*leap);
      knight.rotation.x = -.105*Math.sin(2*Math.PI*leap);
      moving.position.set(x,.215,z);
      moving.material.opacity = Math.max(0,1-h*1.45);
      const k = ease(t), angle = .44-1.06*(.2*t+.8*k), elev = .285+.5*ease((t-.2)/.84);
      const focus = new T.Vector3(x+.02-.5*k, .96+.72*h-.27*k, z-.06-.66*k);
      camera.position.set(Math.sin(angle)*Math.cos(elev), Math.sin(elev), Math.cos(angle)*Math.cos(elev))
        .multiplyScalar(3.35+4.8*k).add(focus);
      camera.lookAt(focus);
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL("image/jpeg",.965).split(",")[1];
    };
  });

  // Feather the frame edges, following the knight as the full board comes into focus.
  const mask = "255*clip((pow((X/W-0.49-0.13*T/3)/0.212,2)+pow((Y/H-0.52)/0.45,2)-0.58)*1.12,0,1)*(1-0.76*clip(T/2.7,0,1))";
  const filter = [
    `nullsrc=s=160x90:r=30:d=3,format=gbrp,geq=r='${mask}':g='${mask}':b='${mask}',scale=1280:720[iris]`,
    "[0:v]format=gbrp,split=2[sharp][b]",
    "[b]gblur=sigma=5.6:steps=2[soft]",
    "[sharp][soft][iris]maskedmerge=planes=7,format=yuv444p,eq=contrast=1.04:brightness=0.005:saturation=1.07,vignette=PI/5,format=yuv420p",
  ].join(";");
  const preview = process.env.STILL_DIR;
  const output = preview ? null : spawn("ffmpeg", [
    "-loglevel","error","-y","-filter_complex_threads","2","-framerate","30","-f","image2pipe","-vcodec","mjpeg","-i","-",
    "-filter_complex",filter,"-frames:v","90","-c:v","libx264","-threads","2","-preset","medium","-crf","22","-maxrate","2250k","-bufsize","750k",
    "-movflags","+faststart","src/assets/openings/chess.mp4",
  ], { stdio: ["pipe","ignore","inherit"] });
  for (const frame of preview ? [0,34,51,84] : Array.from({length:90},(_,i)=>i)) {
    const bytes = Buffer.from(await page.evaluate(n => window.frame(n), frame), "base64");
    if (preview) writeFileSync(preview+"/chess"+frame+".jpg",bytes);
    else if (!output.stdin.write(bytes)) await once(output.stdin,"drain");
    if (preview || frame%15===0) console.log("chess",frame,new Date().toISOString());
  }
  if (output) {
    output.stdin.end();
    if ((await once(output,"exit"))[0]) throw Error("ffmpeg failed");
  }
} finally { await browser.close(); }
