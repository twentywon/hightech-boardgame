/**
 * Dev-only page (`npx vite`, then /tools/blender/claw/look.html): 인형뽑기's machine as the game builds it, to look at
 * the toys closely and to compare the sewn toys with the code's (`?old=1`).
 *
 * `?mode=game|pit|lineup|shelf` (the game's own view; the pit close up; the five kinds in a row in front of the
 * machine, `&kind=` one of them alone and close, `&turn=` turned about the upright; the prize case with a dozen won),
 * `?reflect=1` for the graphics card's look where the processor draws, `?fps=1` counts the frames drawn over 6 s into
 * the title. The title says "ready" once it has drawn.
 */
import * as T from "three";
import { ClawView, clawLook } from "../../../src/games/claw/view";
import { createGame } from "../../../src/games/claw/rules";
import { CLAW_FILES } from "../../../src/games/claw/config";
import { preload } from "../../../src/engine/assets";

const q = new URLSearchParams(location.search),
  mode = q.get("mode") ?? "game";
clawLook.sculpted = q.get("old") !== "1";

(async () => {
  await preload(Object.values(CLAW_FILES));
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0";
  document.body.append(host);
  const view = new ClawView(host, "high");
  const inner = view as unknown as {
    camera: T.PerspectiveCamera;
    dirty: boolean;
    toy(kind: number, r: number, live: boolean): { root: T.Group };
  };
  let state = createGame(1);
  if (mode === "shelf") state = { ...state, prizes: [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 2, 1] };
  view.sync(state, false);
  const cam = (eye: [number, number, number], at: [number, number, number], fov = 30) => {
    const c = inner.camera;
    c.position.set(...eye);
    c.fov = fov;
    c.updateProjectionMatrix();
    c.lookAt(new T.Vector3(...at));
    inner.dirty = true;
  };
  const kind = q.get("kind");
  const look = () => {
    if (mode === "pit") cam([0.3, 5.0, 6.2], [0, 0.5, 0], 30);
    else if (mode === "shelf") cam([-2.6, 1.6, 4.6], [-3.6, 1.3, 1.6], 30);
    else if (mode === "lineup") {
      if (kind !== null) cam([0, 1.0, 8.4], [0, 0.62, 6.1], 26);
      else cam([0, 2.0, 13.6], [0, 0.6, 6.1], 30);
    }
  };
  if (mode === "lineup") {
    const kinds = kind !== null ? [Number(kind)] : [0, 1, 2, 3, 4];
    kinds.forEach((k, i) => {
      const toy = inner.toy(k, 0.42, false);
      toy.root.position.set((i - (kinds.length - 1) / 2) * 1.0, 0.6, 6.1);
      toy.root.rotation.set(-0.15, Number(q.get("turn") ?? 0), 0);
    });
  }
  setTimeout(look, 50);
  setTimeout(async () => {
    look();
    if (q.get("fps") === "1") {
      const frames = await new Promise<number>((done) => {
        let n = 0;
        const t0 = performance.now();
        const tick = (now: number) => {
          n++;
          inner.dirty = true;
          if (now - t0 < 6000) requestAnimationFrame(tick);
          else done(n / ((now - t0) / 1000));
        };
        requestAnimationFrame(tick);
      });
      document.title = `fps ${frames.toFixed(2)}`;
      return;
    }
    requestAnimationFrame(() => requestAnimationFrame(() => (document.title = "ready")));
  }, 1500);
})();
