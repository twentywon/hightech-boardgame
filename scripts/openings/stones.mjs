// With npm run dev on localhost:5173, run node scripts/openings/stones.mjs.
// Render the actual table at fixed time steps. No extra WebGL context at play time.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  for (const game of ["gomoku", "reversi"]) {
    const page = await browser.newPage({viewport:{width:1280,height:720}});
    await page.route("**/opening.html", route => route.fulfill({ contentType:"text/html", body:'<!doctype html><body style="margin:0"><main style="width:100vw;height:100vh"></main></body>' }));
    await page.goto("http://127.0.0.1:5173/opening.html");
    await page.evaluate(async game => {
      document.documentElement.dataset.capture = "1";
      const { NeutralToneMapping } = await import("/@id/three");
      const { BoardView } = await import("/src/engine/board-view.ts");
      const isGo = game === "gomoku";
      const rules = await import("/src/games/" + game + "/rules.ts");
      const view = new BoardView(document.querySelector("main"), "high", game);
      const { camera, renderer, scene } = view;
      renderer.toneMapping = NeutralToneMapping;
      renderer.toneMappingExposure = .9;
      // Bring out the rim of a lifted piece and keep the board legible at grazing angles.
      scene.children.find(o => o.isDirectionalLight && o.castShadow).position.set(-4,7,2);
      const moves = isGo ? [
        [7,7],[6,7],[7,6],[7,4],[7,8],[7,10],[8,7],[8,6],[6,8],[6,6],
        [9,7],[10,7],[8,9],[6,9],[7,5],[5,5],[7,9]
      ].map(([row,col]) => ({row,col})) : [19,34,42,18,26,50,37,29,21,30,49,38,51,10,39,13,33].map(rules.point);
      const flat = ({row,col}) => row * rules.SIZE + col;
      const last = moves.pop();
      const before = moves.reduce((s,p) => rules.play(s,p), rules.createGame());
      const after = rules.play(before,last);
      if (!after || (isGo ? after.line.length : after.flipped.length) !== 5) throw Error("Invalid opening");
      const grid = isGo ? Array(225).fill(0) : before.board;
      if (isGo) for (const m of before.moves) grid[flat(m)] = m.player;
      grid[flat(last)] = before.turn;
      const pieces = new Map();
      const spacing = isGo ? 0.42 : 0.72, y = isGo ? 0.24 : 0.2325;
      grid.forEach((player,i) => {
        if (!player) return;
        const piece = view.makeStone(player, i), mid = (rules.SIZE-1)/2;
        piece.position.set((i%rules.SIZE-mid)*spacing, y, (Math.floor(i/rules.SIZE)-mid)*spacing);
        scene.add(piece);
        pieces.set(i,piece);
      });
      const stone = pieces.get(flat(last));
      const beam = isGo && view.beam(after.line[0], after.line.at(-1));
      if (beam) scene.add(beam);
      const smooth = n => { n=Math.max(0,Math.min(1,n)); return n*n*(3-2*n); };
      const settled = isGo ? 1.34 : 0.85;
      camera.fov = 33;
      camera.updateProjectionMatrix();
      await new Promise(resolve => setTimeout(resolve, 500));
      cancelAnimationFrame(view.raf);
      // Boom up from the level of the pieces, following the move through contact.
      window.frame = index => {
        const t = index/30, u = smooth((t+0.28)/3.5);
        const falling = Math.min(1, Math.max(0, 1+(t-settled)/0.67));
        const bounce = Math.max(0,1-(t-settled)/0.22);
        stone.position.y = y + (t < settled ? (isGo ? 1.45 : 1.8)*(1-falling*falling) : .046*Math.abs(Math.sin(bounce*6.283))*bounce);
        stone.rotation.z = (1-falling)*0.42;
        if (isGo) {
          beam.material.opacity = smooth((t-settled)/0.29)*(0.94-0.6*smooth(t-settled-0.3));
          beam.scale.x = 2.4*smooth((t-settled)/0.38);
          camera.position.set(2.25-2.68*u, 1.77+2.3*u, 2.8-0.9*u);
          camera.lookAt(0.55-0.55*u,0.39-0.2*u,0);
        } else {
          after.flipped.forEach((p,i) => {
            const disc = pieces.get(flat(p));
            const f = smooth((t-settled-.13-i*.205)/.62);
            disc.rotation.z = Math.PI*f;
            disc.position.y = y + .48*Math.sin(f*Math.PI);
          });
          camera.position.set(-3.15+4.32*u, 2.22+3.35*u, 3.5+0.7*u);
          camera.lookAt(-1.1+1.38*u,0.37-0.18*u,0.33);
        }
        renderer.render(scene,camera);
        return renderer.domElement.toDataURL("image/jpeg",0.98).split(",")[1];
      };
    }, game);
    const preview = process.env.STILL_DIR;
    const output = preview ? null : spawn("ffmpeg", ["-loglevel","error","-y","-framerate","30","-f","image2pipe","-vcodec","mjpeg","-i","-","-an","-vcodec","libx264","-threads","2","-preset","medium","-crf","22","-maxrate","2300k","-bufsize","950k","-pix_fmt","yuv420p","-movflags","+faststart","src/assets/openings/"+game+".mp4"],{stdio:["pipe","ignore","inherit"]});
    for (const frame of preview ? [0,34,51,84] : Array.from({length:90},(_,i)=>i)) {
      const bytes = Buffer.from(await page.evaluate(n => window.frame(n), frame), "base64");
      if (preview) writeFileSync(preview+"/"+game+frame+".jpg",bytes);
      else if (!output.stdin.write(bytes)) await once(output.stdin,"drain");
      if (preview || frame%15===0) console.log(game,frame,new Date().toISOString());
    }
    if (output) {
      output.stdin.end();
      if ((await once(output,"exit"))[0]) throw Error("ffmpeg failed");
    }
    await page.close();
  }
} finally { await browser.close(); }
