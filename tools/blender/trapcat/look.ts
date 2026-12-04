/**
 * Dev-only page (`npx vite`, then /tools/blender/trapcat/look.html): the garden of 고양이 가두기 as the game builds it,
 * to look at the cat closely and to compare the Blender cat with the code's (`?old=1`).
 *
 * `?pose=sit|trapped|hop|escape` (hop and escape play the move and hold it at `&at=` ms: by default the middle of the hop, or of the run out),
 * `?cam=game|close|face|side|back|top`, `?reflect=1` for the graphics card's look where the processor draws (as the
 * collection's pictures are taken), `?fps=1` counts the frames drawn over 6 s into the title. The title says "ready"
 * once it has drawn.
 */
import * as T from "three";
import { TrapCatView, trapCatLook } from "../../../src/games/trapcat/view";
import { NEIGHBOURS, createGame, play, type State } from "../../../src/games/trapcat/rules";
import { hexAt } from "../../../src/games/trapcat/layout";
import { preload } from "../../../src/engine/assets";
import { TRAP_CAT_FILES } from "../../../src/games/trapcat/config";

const q = new URLSearchParams(location.search),
  pose = q.get("pose") ?? "sit",
  cam = q.get("cam") ?? "game";
trapCatLook.sculpted = q.get("old") !== "1";
let seed = 7;
const hold = Number(q.get("at") ?? (pose === "escape" ? 700 : 420));
/**
 * Plays the move's tweens up to `hold` ms at once and drops them: where the processor draws, one frame can outlast the
 * whole move, so waiting for the moment would miss it.
 */
const freeze = (view: TrapCatView) => {
  const v = view as unknown as { tweens: { start: number; duration: number; update: (p: number) => void }[] },
    at = performance.now() + hold;
  for (const t of v.tweens) if (at >= t.start) t.update(Math.min(1, (at - t.start) / t.duration));
  v.tweens = [];
};
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

(async () => {
  await preload(Object.values(TRAP_CAT_FILES));
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;inset:0";
  document.body.append(host);
  const view = new TrapCatView(host, "high");
  // Its first fit to the page lays the state out again (which would put an escaped cat away before its run): wait for it.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const inner = view as unknown as { camera: T.PerspectiveCamera; dirty: boolean; scene: T.Scene };
  let state: State = createGame(1, random);
  view.sync(state, false);
  if (pose === "trapped") {
    // Every hex round the cat blocked: it crouches, trapped.
    const blocked = state.blocked.slice();
    for (const n of NEIGHBOURS[state.cat]) blocked[n] = 1;
    state = { ...state, blocked, winner: 0, last: { block: NEIGHBOURS[state.cat][0], from: state.cat, to: state.cat, trapped: true, escaped: false } };
    view.sync(state, false);
  } else if (pose === "hop" || pose === "escape") {
    if (pose === "escape") {
      // Walk it to the rim by blocking hexes far from it until it stands next to the edge.
      for (let k = 0; k < 40 && state.winner === null; k++) {
        const free = state.blocked.map((b, i) => (b || i === state.cat ? -1 : i)).filter((i) => i >= 0);
        const far = free.sort((a, b) => Math.hypot(hexAt(b).x - hexAt(state.cat).x, hexAt(b).z - hexAt(state.cat).z) - Math.hypot(hexAt(a).x - hexAt(state.cat).x, hexAt(a).z - hexAt(state.cat).z))[0];
        const next = play(state, { from: -1, to: far, extra: -1 });
        if (!next) break;
        if (next.last?.escaped) {
          view.sync(state, false);
          view.sync(next, true);
          freeze(view);
          state = next;
          break;
        }
        state = next;
      }
    } else {
      const free = state.blocked.findIndex((b, i) => !b && i !== state.cat && !NEIGHBOURS[state.cat].includes(i));
      const next = play(state, { from: -1, to: free, extra: -1 })!;
      view.sync(next, true);
      freeze(view);
      state = next;
    }
  }
  const at = hexAt(state.last?.to ?? state.cat);
  const look = () => {
    const c = inner.camera;
    const target = new T.Vector3(at.x, 0.45, at.z);
    if (cam === "close") c.position.set(at.x + 1.1, 1.05, at.z + 1.6);
    else if (cam === "face") {
      c.position.set(at.x + 0.25, 0.85, at.z + 1.25);
      target.set(at.x, 0.66, at.z + 0.3);
    } else if (cam === "side") c.position.set(at.x + 2.1, 0.7, at.z + 0.1);
    else if (cam === "back") c.position.set(at.x - 1.0, 1.1, at.z - 1.6);
    else if (cam === "top") c.position.set(at.x + 0.01, 2.8, at.z + 0.6);
    else return;
    c.fov = 30;
    c.updateProjectionMatrix();
    c.lookAt(target);
    inner.dirty = true;
  };
  setTimeout(look, 50);
  const settle = pose === "hop" || pose === "escape" ? hold : 800;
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
  }, settle);
})();
