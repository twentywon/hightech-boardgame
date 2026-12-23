// Render real tabletop pieces with a fixed clock. Run with Vite on :5173.
import { shoot } from "./studio.mjs";

async function sceneFor(kind) {
  const T = await import("/@id/three");
  const [folder, className] = {
    "tic-tac-toe": ["tictactoe", "TicTacToeView"],
    dominoes: ["domino", "DominoView"],
    "tile-rummy": ["tilerummy", "TileRummyView"],
    "number-code": ["numbercode", "NumberCodeView"],
    "number-baseball": ["hitblow", "HitBlowView"],
    nim: ["nim", "NimView"],
    "russian-roulette": ["rroulette", "RRouletteView"],
  }[kind];
  const views = await import("/src/games/" + folder + "/view.ts");
  const rules = await import("/src/games/" + folder + "/rules.ts");
  const view = new views[className](document.querySelector("main"), "high");
  cancelAnimationFrame(view.raf);
  cancelAnimationFrame(view.ticking);
  view.observer.disconnect();
  const { scene, camera, renderer } = view;
  const clamp = (t) => Math.max(0, Math.min(1, t));
  const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
  const arc = (t) => 4 * clamp(t) * (1 - clamp(t));
  const v = (x, y, z) => new T.Vector3(x, y, z);
  const orbit = (where, angle, up, reach) => {
    camera.position.set(Math.sin(angle) * Math.cos(up), Math.sin(up), Math.cos(angle) * Math.cos(up));
    camera.position.multiplyScalar(reach).add(where);
    camera.lookAt(where);
  };
  const step = (s, to, from = -1, extra = -1) => {
    const next = rules.play(s, { from, to, extra });
    if (!next) throw Error("Invalid move in " + kind + ": " + [from, to, extra]);
    return next;
  };
  const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow);
  if (sun) {
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.009;
    sun.position.set(-5, 8, -4);
    sun.color.set("#fff1d7");
    sun.intensity = 2.92;
  }
  const fill = scene.children.find((o) => o.isHemisphereLight);
  if (fill) {
    fill.color.set("#e0eeff");
    fill.intensity = 1.45;
  }
  const rim = new T.DirectionalLight("#fff3ce", 1.04);
  rim.position.set(5, 3, 2);
  scene.add(rim);
  let animate;
  if (kind === "tic-tac-toe") {
    // O blocks the row too late. The last X drops into a diagonal fork.
    const state = [6, 0, 2, 5, 4].reduce((s, to) => step(s, to), rules.createGame());
    view.place(state);
    const ring = view.pieces.get(5),
      cross = view.pieces.get(4);
    const bar = view.extras.children.find((obj) => obj.material === view.kit.gold);
    const end = bar.position.clone();
    const tip = v(0, 1, 0)
      .applyQuaternion(bar.quaternion)
      .multiplyScalar(bar.geometry.parameters.height * 0.5);
    animate = (t) => {
      const drop = clamp((t - 0.08) / 0.53),
        bounce = arc((t - 0.61) / 0.18);
      ring.position.set(1.15 + 0.37 * (1 - drop), 1.05 * (1 - drop ** 2) + 0.09 * bounce, 0);
      ring.rotation.set(0.42 * (1 - drop), 0, -0.25 * (1 - drop) + 0.06 * bounce);
      const land = clamp((t - 0.56) / 1.02),
        settle = arc((t - 1.58) / 0.21);
      cross.visible = t > 0.56;
      cross.position.set(-0.42 * (1 - land), 2.36 * (1 - land ** 2) + 0.105 * settle, 0);
      cross.rotation.set(0.5 * (1 - land) - 0.05 * settle, -1.88 * (1 - ease(land)), 0.38 * (1 - land));
      const sweep = ease((t - 1.74) / 0.66);
      bar.visible = sweep > 0;
      bar.position.copy(end).addScaledVector(tip, sweep - 1);
      bar.scale.set(0.69 + 0.4 * arc(sweep), sweep, 0.69 + 0.4 * arc(sweep));
      const pan = ease((t + 0.18) / 3.45),
        pull = ease((t - 0.86) / 1.85);
      orbit(
        v(1.05 * (1 - ease((t - 0.25) / 1.01)), 0.25 + 0.42 * (1 - ease(t / 0.7)) + 0.63 * arc((t - 0.44) / 1.17) - 0.23 * pull, 0.03),
        -0.45 + 0.64 * pan,
        0.43 + 0.98 * pan,
        2.67 + 1.95 * ease(t / 1.5) + 2.34 * pull,
      );
    };
  }
  if (kind === "dominoes") {
    // The double six starts the chain. Show both arms growing, then a crosswise double.
    sun.position.set(-6, 7, 4);
    rim.position.set(5, 3, -2);
    const { LEFT, RIGHT, TILES } = rules;
    const id = (a, b) => TILES.findIndex(([lo, hi]) => a === lo && b === hi);
    const run = [
      [6, 6, RIGHT],
      [4, 6, RIGHT],
      [5, 6, LEFT],
      [4, 4, RIGHT],
      [3, 5, LEFT],
      [1, 4, RIGHT],
    ];
    const order = run.map(([a, b]) => id(a, b));
    const deck = TILES.map((_, i) => i).filter((i) => !order.includes(i));
    const game = rules.createGame(() => 0.5);
    game.hands = [0, 1].map((i) => order.filter((_, j) => j % 2 === i).concat(deck.splice(0, 4)));
    game.stock = deck;
    view.anchor = order[0];
    view.place(run.reduce((state, [a, b, side]) => step(state, side, id(a, b)), game));
    view.glow.visible = false;
    const landings = order.slice(1).map((tile, i) => {
      const piece = view.tiles[tile];
      const start = piece.quaternion
        .clone()
        .multiply(new T.Quaternion().setFromEuler(new T.Euler(i % 2 ? 0.44 : -0.34, i === 2 ? 1.65 : i % 2 ? 0.51 : -0.33, 0.16)));
      return { piece, end: piece.position.clone(), orient: piece.quaternion.clone(), start };
    });
    animate = (t) => {
      landings.forEach(({ piece, end, orient, start }, i) => {
        const elapsed = t - 0.45 * i;
        const f = clamp(elapsed / 0.56),
          b = arc((elapsed - 0.56) / 0.13),
          left = i % 2 === 1;
        piece.visible = elapsed > 0;
        piece.position.copy(end).addScaledVector(v(left ? -1.18 : 1.24, 0, left ? 1.6 : -1.6), 1 - ease(f));
        piece.position.y += 1.4 * (1 - f ** 2) + 0.052 * b;
        piece.quaternion.slerpQuaternions(start, orient, ease(f));
      });
      const pan = ease((t + 0.35) / 3.7),
        reveal = ease((t - 0.03) / 2.55);
      orbit(v(0.31 + 0.45 * pan, 0.11, -0.35), 0.4 - 0.59 * pan, 0.43 + 0.56 * pan, 2.05 + 3.75 * reveal);
    };
  }
  if (kind === "nim") {
    // Let the camera travel alongside the trio, then watch them fall and nest in the blue tray.
    const before = [1, 3].reduce((s, n) => step(s, n - 1), rules.createGame("nim", { rings: 20, most: 3 }));
    const after = step(before, 2);
    const train = [];
    view.tween = (delay, duration, fn) => train.push(fn);
    view.state = before;
    view.place(before);
    view.animate(before, after);
    if (train.length !== 1) throw Error("Expected one sweep");
    animate = (t) => {
      train[0](clamp((t - 0.15) / 2.26));
      const pan = ease((t + 0.23) / 3.22),
        open = ease((t - 1.55) / 1.6);
      const focus = view.rings[14].position.clone().lerp(v(-0.06, 0.47, 0.49), 0.15 + 0.85 * open);
      orbit(focus, -0.67 + 0.83 * pan, 0.14 + 0.6 * pan, 2.44 + 0.83 * pan + 3.08 * open);
    };
  }
  if (kind === "number-baseball") {
    // Follow a spinning pitch into the final line of the scoreboard, revealing 3S.
    const game = rules.createGame(3, () => 0.5);
    const { ENTER, code } = rules;
    game.secrets[1] = [7, 3, 9];
    const seq = [4, 2, 5, ENTER, 1, 2, 3, ENTER, code([1, 4, 8]), 3, 4, 7, ENTER, code([2, 8, 9]), 7, 3, 1, ENTER, code([2, 4, 5]), 7, 3, 9, ENTER];
    view.state = seq.reduce((s, to) => step(s, to), game);
    view.place();
    view.lightKeys();
    const ball = new T.Group();
    const leather = new T.MeshPhongMaterial({ color: "#fff6e2", shininess: 18, specular: "#443b24" });
    const thread = new T.MeshPhongMaterial({ color: "#c02619", shininess: 25, specular: "#67251c" });
    ball.add(new T.Mesh(new T.SphereGeometry(0.42, 56, 32), leather));
    const seam = (a) => v(0.7 * Math.cos(a) + 0.3 * Math.cos(3 * a), 0.7 * Math.sin(a) - 0.3 * Math.sin(3 * a), Math.sqrt(0.84) * Math.sin(2 * a));
    const path = new T.CatmullRomCurve3(
      Array.from({ length: 180 }, (_, i) => seam((i * Math.PI) / 90).multiplyScalar(0.419)),
      true,
    );
    ball.add(new T.Mesh(new T.TubeGeometry(path, 220, 0.004, 5, true), new T.MeshPhongMaterial({ color: "#805d4e" })));
    const stitch = new T.InstancedMesh(new T.CylinderGeometry(0.005, 0.005, 1, 6), thread, 216);
    const needle = new T.Object3D();
    for (let i = 0; i < 108; i++) {
      const u = i / 108;
      const center = path.getPointAt(u);
      const axis = path.getTangentAt(u),
        side = center.clone().cross(axis).normalize();
      for (let k = 0; k < 2; k++) {
        const tip = center
          .clone()
          .addScaledVector(axis, 0.018)
          .addScaledVector(side, k === 0 ? 0.031 : -0.031)
          .setLength(0.42);
        const dir = tip.clone().sub(center);
        needle.position.copy(center).lerp(tip, 0.5);
        needle.scale.y = dir.length();
        needle.quaternion.setFromUnitVectors(v(0, 1, 0), dir.normalize());
        needle.updateMatrix();
        stitch.setMatrixAt(2 * i + k, needle.matrix);
      }
    }
    ball.add(stitch);
    scene.add(ball);
    renderer.shadowMap.enabled = false;
    animate = (t) => {
      const pitch = clamp((t + 0.035) / 0.93),
        pan = ease((t + 0.18) / 1.12),
        out = ease((t - 1.91) / 1.28);
      const impact = v(-4.55, 5.8, 0.42);
      ball.position.lerpVectors(v(-5.6, 5.12, 4.6), impact, pitch);
      ball.position.y += 0.54 * arc(pitch);
      ball.rotation.set(0.42 + t * 8, 0.34 - t * 4, 0.7);
      ball.scale.setScalar(1 - ease((t - 0.85) / 0.19));
      ball.visible = t < 1.04;
      const point = impact.clone().lerp(v(-3.22, 6.26, 0), ease((t - 0.62) / 1.4));
      point.lerp(v(0, 4.82, 0), out);
      const aim = ball.position.clone().lerp(point, pan);
      orbit(aim, -0.35 + 0.49 * pan - 0.24 * out, -0.13 + 0.17 * pan, 2.12 + 3.1 * pan + 11.5 * out);
      const p = clamp((t - 0.86) / 1.55);
      if (view.reveal?.p !== p) {
        view.reveal = { side: 0, row: 3, p };
        view.draw();
      }
      view.homeRun = t > 1.84 ? 1.84 : -100;
      view.chase(t);
    };
  }
  if (kind === "tile-rummy") {
    // Four sevens leave the rack in colour order and land beside a blue run.
    const group = [6, 32, 58, 84],
      run = [35, 36, 37, 38];
    const rack = [2, 6, 11, 27, 32, 33, 56, 58, 63, 80, 84, 87, 90, 104];
    const shown = run.concat(rack);
    const rest = Array.from({ length: rules.TILE_COUNT }, (_, id) => id).filter((i) => !shown.includes(i));
    const game = rules.createGame(() => 0.5);
    game.racks = [rack, rest.splice(0, 14)];
    game.pool = rest;
    game.table = [run];
    game.opened = [true, true];
    game.before = { rack: rack.slice(), table: [run.slice()] };
    const played = [...group, rules.NEW_SET, rules.END].reduce((s, to) => step(s, to), game);
    view.place(game);
    const poses = played.table[1].map((id, i) => {
      const tile = view.tiles[id];
      const original = tile.position.clone();
      const angle = tile.rotation.x;
      const target = v((i - 1.5) * 0.85, 0.1, 0.82);
      const blue = view.tiles[run[i]];
      blue.position.set(target.x, 0.1, -0.79);
      return { tile, original, target, angle };
    });
    sun.position.set(-4, 9, 4);
    rim.position.set(3, 4, -4);
    animate = (t) => {
      poses.forEach(({ tile, original, target, angle }, i) => {
        const time = t - 0.09 - 0.31 * i,
          f = clamp(time / 1.21),
          b = arc((time - 1.21) / 0.18);
        tile.position.lerpVectors(original, target, ease(f));
        tile.position.y += 1.27 * arc(f) + 0.085 * b;
        tile.rotation.set(angle * (1 - ease(f)) + 0.24 * arc(f), (0.29 - 0.18 * i) * arc(f), 0.08 * arc(f) - 0.04 * b);
      });
      const slide = ease((t + 0.6) / 2.56),
        pivot = ease((t - 0.34) / 1.27),
        settle = ease((t - 1.52) / 1.69);
      const focus = poses[0].tile.position.clone().lerp(poses[3].tile.position, pivot * 0.72 + slide * 0.12);
      focus.lerp(v(0, 0.13, 0.05), settle);
      orbit(focus, -0.56 + 0.85 * slide - 0.41 * settle, 0.47 + 0.45 * slide + 0.36 * settle, 3.25 + 2.58 * slide + 0.47 * settle);
    };
  }
  if (kind === "number-code") {
    // A streak of correct guesses. Turn the numbered faces forward only as they leave the rack.
    const game = rules.createGame({ jokers: false }, () => 0.5);
    const code = [4, 11, 14, 19];
    game.rows = [[2, 7, 15, 20], code];
    game.pool = Array.from({ length: 24 }, (_, i) => i).filter((i) => !game.rows.flat().includes(i));
    const drawn = step(game, rules.DRAW_WHITE);
    const solved = code.reduce((s, id, i) => step(s, rules.tileCode(1, i), -1, rules.SAY + rules.numberOf(id)), drawn);
    view.state = drawn;
    view.place(drawn);
    const cards = code.map((id) => view.meshes[id]);
    const starts = cards.map((m) => m.position.clone());
    view.place(solved);
    const ends = cards.map((m) => m.position.clone());
    sun.position.set(-4, 8, 3);
    rim.position.set(5, 4, -6);
    animate = (t) => {
      cards.forEach((card, i) => {
        const progress = clamp((t - 0.12 - i * 0.46) / 0.98);
        const flip = ease((progress - 0.16) / 0.67),
          tip = ease((progress - 0.5) / 0.5);
        const bounce = arc((t - 1.1 - i * 0.46) / 0.15);
        card.position.lerpVectors(starts[i], ends[i], ease(progress));
        card.position.y += 0.67 * arc(progress) + 0.052 * bounce;
        card.rotation.set(-0.2 - (Math.PI / 2 - 0.2) * tip + 0.09 * bounce, Math.PI * (1 - flip), 0);
      });
      const pan = ease((t + 0.03) / 2.33),
        up = ease((t - 0.87) / 2.17),
        settle = ease((t - 1.99) / 1.1);
      const x = -1.02 + 1.76 * pan - 0.74 * settle;
      orbit(
        v(x, 0.68 + 0.16 * arc(t / 0.98) - 0.52 * settle, -3.09 + 0.87 * ease((t - 0.1) / 2.26)),
        -0.63 + 0.76 * pan - 0.18 * settle,
        0.18 + 1.28 * up,
        1.92 + 1.08 * up + 0.27 * settle + 1.31 * ease(t / 0.93) * (1 - settle),
      );
    };
  }
  if (kind === "russian-roulette") {
    // Keep the entire sequence on the table. Match a spinning drum to the game's six-dot odds card.
    clearInterval(view.blinker);
    view.guests.forEach((g) => {
      g.root.visible = false;
      g.tag.sprite.visible = false;
    });
    const { pivot, gun, drum, crane, round } = view.toy;
    const dial = scene.children.find((o) => Array.isArray(o.material) && o.material[1]?.map === view.card.texture);
    dial.position.set(0.76, 0.035, 0.19);
    dial.rotation.y = Math.PI / 2 - 0.08;
    const lamp = scene.children.find((o) => o.isSpotLight);
    lamp.shadow.mapSize.set(512, 512);
    lamp.shadow.normalBias = 0.004;
    lamp.shadow.focus = 0.46;
    lamp.intensity = 28;
    // The tabletop fills the frame. Skip distant scenery and the unused wall lights.
    scene.children.forEach((o) => {
      if (o.isLight) {
        if (o.isPointLight) o.visible = false;
        return;
      }
      if (o.isMesh || o.isGroup || o.isSprite) {
        if (Math.abs(o.position.y) > 0.9 || Math.hypot(o.position.x, o.position.z) > 2.7) o.visible = false;
      }
    });
    rim.position.set(3, 2, -3);
    rim.color.set("#7db9ff");
    rim.intensity = 1.88;
    fill.intensity = 0.51;
    const light = new T.DirectionalLight("#ffb787", 1.7);
    light.position.set(-1, 1, 2);
    scene.add(light);
    gun.rotation.z = 0.46;
    pivot.position.set(-0.68, 0.28, 0.05);
    pivot.rotation.x = -Math.PI / 2;
    round.visible = false;
    const states = [rules.create("", {}, () => 0)];
    for (let i = 0; i < 4; i++) states.push(rules.play(states[i], rules.pullMove, () => 0.95));
    animate = (t) => {
      const turn = clamp((t + 0.22) / 1.54),
        swing = ease((t - 0.83) / 0.44);
      const pan = ease((t + 0.17) / 2.06),
        wide = ease((t - 0.63) / 1.76);
      const ticks = Array.from({ length: 4 }, (_, i) => ease((t - 1.38 - i * 0.35) / 0.15)).reduce((a, b) => a + b, 0);
      crane.rotation.x = 1.53 * (1 - swing);
      drum.rotation.x = (1 - (1 - turn) ** 2) * 4 * Math.PI + (ticks * Math.PI) / 3;
      view.writeCard(states[Math.round(ticks)]);
      const origin = drum.getWorldPosition(v(0, 0, 0));
      const target = origin.clone().lerp(v(-0.14, 0.14, 0.03), wide);
      orbit(target, -1.17 + 1.31 * pan - 0.27 * wide, 0.62 + 0.76 * pan, 1.28 + 0.92 * pan + 1.85 * wide);
    };
  }
  // Preserve each game's printed surfaces. A broad specular highlight keeps
  // the close-ups legible when the camera sweeps across the polished table.
  if (kind !== "tic-tac-toe") {
    const materials = new Map();
    const polish = (m) => {
      if (!m?.isMeshStandardMaterial) return m;
      if (!materials.has(m))
        materials.set(
          m,
          new T.MeshPhongMaterial({
            map: m.map,
            color: m.color,
            vertexColors: m.vertexColors,
            side: m.side,
            alphaMap: m.alphaMap,
            transparent: m.transparent,
            opacity: m.opacity,
            depthWrite: m.depthWrite,
            emissive: m.emissive,
            emissiveIntensity: m.emissiveIntensity,
            specular: m.metalness > 0.4 ? "#e1ab5d" : m.roughness > 0.56 ? "#141312" : "#383936",
            shininess: m.metalness > 0.4 ? 35 : 51,
          }),
        );
      return materials.get(m);
    };
    scene.traverse((o) => {
      if (o.material) o.material = Array.isArray(o.material) ? o.material.map(polish) : polish(o.material);
    });
  }
  camera.fov = 36;
  camera.aspect = 16 / 9;
  camera.updateProjectionMatrix();
  renderer.shadowMap.type = T.BasicShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = kind === "tile-rummy" ? 0.81 : kind === "russian-roulette" ? 0.74 : 0.97;
  window.frame = (n) => {
    animate(n / 30);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg", 0.97).split(",")[1];
  };
}
for (const game of ["tic-tac-toe", "dominoes", "nim", "number-baseball", "tile-rummy", "number-code", "russian-roulette"])
  await shoot(game, sceneFor);
