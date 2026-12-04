/**
 * Dev-only page: the fishing game's view with a catch held where the game shows it, to compare the looks and count
 * frames (`shoot.cjs` takes its picture). The world is held still (paused), the catch posed as the game poses it.
 *
 * - `?mode=land&kind=K` (default): the catch lifted out and held up before the angler, as in the game
 *   (`&t=` the moment of the landing, 1.3 by default; `&size=` its size in cm, its kind's middle by default).
 * - `?mode=fight&kind=K`: hooked and thrashing at the surface near the pier (`&far=` metres out, 3 by default;
 *   `&surge=1` running).
 * - `?mode=lineup&sea=0|1`: every kind of that water in rows, held still, seen side on.
 * - `&cam=close`: the eye brought close to the catch (`&near=` its distance); `&sea=1` at sea; `&reflect=1` the
 *   look drawn as where a graphics card draws (else this machine's processor draws its own); `&fps=1` counts frames
 *   for fifteen seconds (after six to settle) into the title (`fps:N`).
 */
import "../../../src/style.css";
import * as T from "three";
import { FishingView } from "../../../src/games/fishing/view";
import { fishingConfig } from "../../../src/games/fishing/config";
import { createGame } from "../../../src/games/fishing/rules";
import { KINDS, caughtIn, pointsOf } from "../../../src/games/fishing/sim";

const q = new URLSearchParams(location.search),
  mode = q.get("mode") ?? "land",
  sea = q.get("sea") === "1",
  kind = Number(q.get("kind") ?? (sea ? 16 : 1)),
  k = KINDS[kind],
  size = Number(q.get("size") ?? Math.round((k.min + k.max) / 2)),
  cam = q.get("cam") ?? "game";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
(async () => {
  await fishingConfig.prepare?.(() => {});
  const host = document.getElementById("host")!,
    view = new FishingView(host, "high") as Any;
  const state = { ...createGame(sea) };
  view.sync(state, false);
  view.setPaused(true);
  // (`&at=` holds the moment still: every frame is posed at that many milliseconds, for pictures to compare.)
  const at = q.get("at");
  if (at !== null) {
    const advance = view.advance.bind(view);
    view.advance = () => advance(Number(at));
  }
  // (The view lays out its camera at its first resize: the eye is moved after it.)
  await new Promise((r) => setTimeout(r, 400));
  const w = view.world,
    fish = { kind, size, points: pointsOf(kind, size) };
  if (mode === "land") {
    w.phase = "land";
    w.landed = fish;
    w.t = Number(q.get("t") ?? 1.3);
  } else if (mode === "fight") {
    w.phase = "fight";
    w.fish = fish;
    w.float = { x: 0.6, z: -Number(q.get("far") ?? 3) };
    w.tension = 0.4;
    if (q.get("surge") === "1") w.surge = { t: 0.5, length: 1.2, power: 0.9, way: 0.3 };
  } else if (mode === "lineup") {
    // Every kind of that water, in rows of four, held up side on (mouth to the right), each as long as its kind's
    // middle size would be drawn (the giants smaller).
    view.poseCatch = () => {};
    const kinds = KINDS.map((_, i) => i).filter((i) => caughtIn(i, sea)),
      models = kinds.map((i) => view.catchModel(i) as T.Object3D),
      camera = view.camera as T.PerspectiveCamera;
    view.rock = () => {};
    // Only the catches: the rod, the float, the line and the words over the water are put away.
    (document.querySelector(".fish-hud") as HTMLElement).style.display = "none";
    const lay = () => {
      for (const thing of [view.rod, view.float, view.line]) thing.visible = false;
      camera.updateMatrixWorld();
      models.forEach((m, n) => {
        const i = kinds[n],
          col = n % 4,
          row = Math.floor(n / 4);
        m.visible = true;
        m.scale.setScalar(KINDS[i].junk ? 0.6 : 0.85);
        m.position.copy(camera.localToWorld(new T.Vector3(-2.1 + col * 1.4 + 0.42, 1.6 - row * 0.8 + (KINDS[i].junk ? 0.15 : 0), -5.6)));
        m.quaternion.copy(camera.quaternion);
      });
      requestAnimationFrame(lay);
    };
    lay();
  }
  if (cam === "close" && mode !== "lineup") {
    const camera = view.camera as T.PerspectiveCamera,
      near = Number(q.get("near") ?? 1.6);
    view.resize = () => {};
    view.rock = () => {};
    const target = mode === "land" ? new T.Vector3(0.22, 2.0, 0.45) : new T.Vector3(w.float.x, 0, w.float.z);
    camera.position.copy(target).add(new T.Vector3(0.35, 0.25, near));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }
  // (The count starts once the pictures are in, after a settling wait, and runs fifteen seconds.)
  let frames = 0,
    start = 0;
  const count = () => {
    frames++;
    if (performance.now() - start < 15000) requestAnimationFrame(count);
    else document.title = `fps:${((frames * 1000) / (performance.now() - start)).toFixed(2)}`;
  };
  setTimeout(
    () => {
      start = performance.now();
      if (q.get("fps") === "1") requestAnimationFrame(count);
      else document.title = "ready";
    },
    q.get("fps") === "1" ? 6000 : 1500,
  );
})();
