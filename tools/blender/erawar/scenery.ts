/**
 * Dev-only page: the field of 시대 전쟁 with an era's distance and the woods, to compare the code-made scenery with
 * Blender's and to count frames. `?era=0..3`, `?cam=game|woods|tree|far` (the game's eye at `?x=`, the woods close in,
 * one tree near, the distance through a long lens at `?x=`), `?old=1` the code-made scenery (`?woods=0`, `?far=0`
 * one part of it), `?plain=1` the processor's look, `?fps=1` (frames a second in the title, past the first frames).
 */
import * as T from "three";
import { Kit } from "../../../src/games/erawar/models";
import { buildField } from "../../../src/games/erawar/field";
import { BASE_X } from "../../../src/games/erawar/sim";
import { eraFrame } from "../../../src/games/erawar/layout";
import { FOV } from "../../../src/engine/camera";
import { SCENERY } from "../../../src/games/erawar/scenery";
import { lifelike, place } from "../../../src/engine/lifelike";

const q = new URLSearchParams(location.search),
  era = Number(q.get("era") ?? 1),
  cam = q.get("cam") ?? "game",
  x = Number(q.get("x") ?? -(BASE_X - 6));
if (q.get("old") === "1") SCENERY.on = false;
if (q.get("woods") === "0") SCENERY.woods = false;
if (q.get("far") === "0") SCENERY.far = false;
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 300);
const rich = q.get("plain") === "1" ? false : lifelike();
const own = ((r: unknown) => r) as never;
const kit = new Kit(own, rich, true);
const field = buildField(scene, own, kit, rich);
const atm = field.age(era);
scene.background = atm.sky;
(scene.fog as T.Fog).color.copy(atm.fog);
const hemi = new T.HemisphereLight(atm.hemiSky, atm.hemiGround, atm.hemi * (rich ? 0.6 : 1));
scene.add(hemi);
const sun = new T.DirectionalLight(atm.sun, atm.sunPower);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 14, bottom: -8, near: 1, far: 120 });
scene.add(sun, sun.target);
for (const s of [0, 1]) {
  const b = field.base(s, era);
  b.group.visible = true;
  b.wear(0);
}
if (cam === "game") {
  const f = eraFrame(innerWidth / innerHeight, false),
    d = f.span / (2 * Math.tan((FOV * Math.PI) / 360));
  camera.position.set(x, f.lookY + Math.sin(f.tilt) * d, Math.cos(f.tilt) * d);
  camera.lookAt(x, f.lookY, 0);
} else if (cam === "woods") {
  camera.position.set(x, 2.6, 4);
  camera.lookAt(x, 2.2, -10);
} else if (cam === "tree") {
  camera.position.set(x, 2.4, -1);
  camera.lookAt(x, 2.2, -8);
} else {
  // (From high over the woods, the distance close.)
  camera.fov = 24;
  camera.updateProjectionMatrix();
  camera.position.set(x, 8, 6);
  camera.lookAt(x, 4, -32);
}
sun.target.position.set(camera.position.x, 0, 0);
sun.position.copy(atm.sunAt).add(sun.target.position);
sun.shadow.normalBias = 0.03;
if (rich) place(renderer, scene, "sky", 0.55, { exposure: 0.95 });
let frames = 0,
  start = 0,
  last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  field.tick(now / 1000, dt);
  renderer.render(scene, camera);
  frames++;
  // (Counted from the fifth frame, past compiling the paints and sending the pictures; at least 20 frames and 8 s.)
  if (!start && frames === 5) {
    start = now;
    frames = 0;
  }
  if (q.get("fps") === "1" && start && now - start > 8000 && frames >= 20) {
    document.title = `fps ${((frames * 1000) / (now - start)).toFixed(2)}`;
    return;
  }
  // (For a picture: still once its pictures have come, so that taking it does not wait on further frames.)
  if (frames >= 6 && now > 5000 && q.get("fps") !== "1") {
    document.title = "ready";
    return;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
