/**
 * Dev-only page: one era's base on the field as the game shows it, to compare the code-made bases with Blender's and
 * to count frames. `?era=0..3`, `?side=0|1`, `?hurt=0..1` (its wear: 0 whole, 0.5 scorched, 0.7 broken, 0.9 ablaze),
 * `?cam=game|near|side|high` (the game's eye, close in front, from its flank, from above), `?plain=1` the processor's
 * look, `?both=1` both sides' bases at once (`fps` in the title after a few seconds when `?fps=1`).
 */
import * as T from "three";
import { Kit } from "../../../src/games/erawar/models";
import { buildField } from "../../../src/games/erawar/field";
import { BASE_X } from "../../../src/games/erawar/sim";
import { lifelike, place } from "../../../src/engine/lifelike";

const q = new URLSearchParams(location.search),
  era = Number(q.get("era") ?? 1),
  side = Number(q.get("side") ?? 0),
  hurt = Number(q.get("hurt") ?? 0),
  cam = q.get("cam") ?? "near";
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
document.body.append(renderer.domElement);
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 300);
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
const shown = q.get("both") === "1" ? [0, 1] : [side];
for (const s of shown) {
  const b = field.base(s, era);
  b.group.visible = true;
  b.wear(hurt);
}
const bx = side ? BASE_X : -BASE_X,
  dir = side ? -1 : 1;
if (cam === "game") {
  camera.position.set(bx + dir * 4.5, 4.2, 15);
  camera.lookAt(bx + dir * 4.5, 1.8, 0);
} else if (cam === "side") {
  camera.position.set(bx + dir * 8.5, 3.2, 3.2);
  camera.lookAt(bx + dir * 0.2, 2.0, 0);
} else if (cam === "high") {
  camera.position.set(bx + dir * 6, 9, 9);
  camera.lookAt(bx, 1.5, 0);
} else if (cam === "wide") {
  camera.position.set(0, 7, 34);
  camera.lookAt(0, 2, 0);
} else {
  camera.position.set(bx + dir * 2.2, 3.4, 13.5);
  camera.lookAt(bx + dir * 0.3, 2.4, 0);
}
sun.target.position.set(bx, 0, 0);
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
  if (!start && now > 2500) {
    start = now;
    frames = 0;
  }
  if (q.get("fps") === "1" && start && now - start > 8000) {
    document.title = `fps ${((frames * 1000) / (now - start)).toFixed(2)}`;
    return;
  }
  if (frames === 3 && q.get("fps") !== "1") document.title = "ready";
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
