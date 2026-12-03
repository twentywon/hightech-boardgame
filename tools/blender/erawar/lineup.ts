/**
 * (`cam=arm` with `era`, `kind` and `only=1`: the near soldier's weapon close, framed round it; `&from=back` from its
 * other side. `?shots=1`: what flies, in a row: an arrow, a sling stone, a cannonball, a shell, a bomb.)
 * (`?turrets=1`: the four eras' turrets in a row; `&era=N&cam=near` one close; `&kick=0` held still.)
 *
 * Dev-only page: every unit of an era (or all eras) in a row, lit as in the game, walking in place, to compare the
 * code-made look (`?blender=0`) with the Blender-baked one (`?blender=1`, the default) and to count frames.
 * `?era=0..3` (all when absent), `?close=1` for a close look at the fighter, `?walk=0` to stand still, `?plain=1` for
 * the processor's look (the thinned people, their pictures' colours in the vertices), `?kind=0..2` with `close=1` for
 * a close look at that kind (2: the mount or the gun and its crew; `only=1` shows that kind alone, `cam=side` from the side as the game does, `cam=near` with kind 2 the rider close, `cam=head` its head, `cam=profile` its side, `cam=saddle` its back), `?blow=0..0.45` to hold the moment of a blow.
 */
import * as T from "three";
import * as models from "../../../src/games/erawar/models";
import { Kit, poseFigure } from "../../../src/games/erawar/models";
import { lifelike, place } from "../../../src/engine/lifelike";
import { buildField } from "../../../src/games/erawar/field";

const q = new URLSearchParams(location.search),
  blender = q.get("blender") !== "0",
  eraQ = q.get("era"),
  close = q.get("close") === "1",
  walk = q.get("walk") !== "0",
  kindQ = Number(q.get("kind") ?? 0),
  blow = q.get("blow") === null ? 9 : Number(q.get("blow"));
const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);
const scene = new T.Scene();
scene.background = new T.Color("#a9cdea");
const camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200);
const rich = q.get("plain") === "1" ? false : lifelike();
const kit = new Kit(((r: unknown) => r) as never, rich, blender);
scene.add(new T.HemisphereLight("#dcecff", "#5a6a3a", 1.7));
const sun = new T.DirectionalLight("#fff1d6", 2.6);
sun.position.set(6, 14, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 8, bottom: -4, near: 1, far: 50 });
scene.add(sun);
const ground = new T.Mesh(new T.PlaneGeometry(80, 40), new T.MeshLambertMaterial({ color: "#6d8f45" }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const eras = q.get("turrets") === "1" ? [] : eraQ === null ? [0, 1, 2, 3] : [Number(eraQ)];
// `?turrets=1`: the four eras' turrets in a row (the field's own builder; `blender=0` the code's), firing now and then;
// with `era=N&cam=near`, that one close.
const turrets: T.Group[] = [];
if (q.get("turrets") === "1") {
  const field = buildField(new T.Scene(), ((r: unknown) => r) as never, kit, rich);
  for (let era = 0; era < 4; era++) {
    const t = field.turret(era);
    t.position.set((era - 1.5) * 1.6, 0, 0);
    t.rotation.y = -0.45;
    t.scale.setScalar(1.6);
    scene.add(t);
    turrets.push(t);
  }
  const near = eraQ !== null && q.get("cam") === "near",
    cx = near ? (Number(eraQ) - 1.5) * 1.6 : 0;
  camera.position.set(cx + (near ? 1.4 : 0.6), near ? 1.6 : 2.6, near ? 2.6 : 6.2);
  camera.lookAt(cx, near ? 0.6 : 0.55, 0);
}
// `?shots=1`: what flies (the view's shots: the Blender ones where models.ts has them, else the code's as view.ts makes them).
const shots: T.Object3D[] = [];
if (q.get("shots") === "1") {
  eras.length = 0;
  const made = (models as unknown as { sculptedShot?: (k: Kit, key: string) => T.Object3D | null }).sculptedShot,
    old = (key: string) => {
      const g = new T.Group();
      if (key === "rock") kit.mesh("ballLo", "stone", 0, 0, 0, 0.07, 0.06, 0.07, g);
      else if (key === "arrow") {
        kit.mesh("cyl", "wood", 0, 0, 0, 0.012, 0.6, 0.012, g).rotation.z = Math.PI / 2;
        kit.mesh("cone4", "iron", 0.32, 0, 0, 0.025, 0.08, 0.025, g).rotation.z = -Math.PI / 2;
        for (const r of [0, Math.PI / 2]) kit.mesh("box", "feather", -0.26, 0, 0, 0.1, 0.05, 0.008, g).rotation.x = r;
      } else if (key === "ball") kit.mesh("ball", "black", 0, 0, 0, 0.1, 0.1, 0.1, g);
      else if (key === "shell") kit.mesh("cyl", "dark", 0, 0, 0, 0.05, 0.22, 0.05, g).rotation.z = Math.PI / 2;
      else {
        kit.mesh("ball", "oliveDark", 0, 0, 0, 0.32, 0.13, 0.13, g);
        kit.mesh("box", "dark", -0.3, 0, 0, 0.12, 0.2, 0.02, g);
        kit.mesh("box", "dark", -0.3, 0, 0, 0.12, 0.02, 0.2, g);
      }
      return g;
    };
  ["arrow", "rock", "ball", "shell", "bomb"].forEach((key, i) => {
    const s = (made && blender ? made(kit, key) : null) ?? old(key);
    s.position.set((i - 2) * 0.55, 0.5, 0);
    s.rotation.y = -0.5;
    s.scale.setScalar(i === 4 ? 0.7 : i === 0 ? 0.9 : 1.8);
    scene.add(s);
    shots.push(s);
  });
  camera.position.set(0.15, 0.95, 2.0);
  camera.lookAt(0, 0.5, 0);
}
const figures: { f: ReturnType<Kit["figure"]>; phase: number }[] = [];
eras.forEach((era, row) => {
  for (let kind = 0 as 0 | 1 | 2; kind < 3; kind = (kind + 1) as 0 | 1 | 2)
    for (const side of [0, 1]) {
      if (q.get("only") === "1" && kind !== kindQ) continue;
      if (q.get("cam") === "arm" && side) continue;
      const f = kit.figure(era, kind, side);
      f.root.position.set((kind - 1) * 3.0 + (side ? 0.7 : -0.7) - 0.4 + (kind === 2 ? 0.5 : 0), 0, -row * 3.2 - (kind === 2 ? (side ? 1.6 : 0) : 0));
      f.root.rotation.y = side ? 0.5 : -0.5;
      scene.add(f.root);
      figures.push({ f, phase: Math.random() * 3 });
    }
});
if (close) {
  // The fighters of the first row, close.
  const cx = (kindQ - 1) * 3.0 - 0.4 + (kindQ === 2 ? 0.5 : 0);
  if (kindQ === 2 && q.get("cam") === "head") {
    // (The near mount's head, close: its eyes, tusks and trunk.)
    camera.position.set(cx + 2.6, 1.7, 1.6);
    camera.lookAt(cx + 0.4, 1.2, -0.3);
  } else if (kindQ === 2 && q.get("cam") === "saddle") {
    // (The near mount's back and its rider's seat, close.)
    camera.position.set(cx - 0.6, 1.9, 2.2);
    camera.lookAt(cx - 0.7, 1.3, 0);
  } else if (kindQ === 2 && q.get("cam") === "profile") {
    // (The near mount from its side, level, as the lane shows it.)
    camera.position.set(cx - 0.2, 1.3, 6.0);
    camera.lookAt(cx - 0.2, 1.1, -0.4);
  } else if (kindQ === 2 && q.get("cam") === "near") {
    // (The near mount's rider, close.)
    camera.position.set(cx + 0.6, 1.9, 2.0);
    camera.lookAt(cx - 0.7, 1.35, 0);
  } else if (kindQ === 2 && q.get("cam") === "lance") {
    // (The knight's lance high up, its pennant.)
    camera.position.set(cx + 1.6, 2.9, 2.4);
    camera.lookAt(cx + 0.2, 2.45, -0.2);
  } else if (kindQ === 2) {
    camera.position.set(cx + 2.2, 2.0, 4.6);
    camera.lookAt(cx, 1.0, -0.8);
  } else if (q.get("cam") === "far") {
    // (From the far side, close: what hangs on the far hip.)
    camera.position.set(cx - 0.6, 0.85, -1.7);
    camera.lookAt(cx - 0.4, 0.75, 0);
  } else if (q.get("cam") === "side") {
    // (As the game sees them: from the near side, level.)
    camera.position.set(cx, 0.9, 3.2);
    camera.lookAt(cx, 0.7, 0);
  } else {
    camera.position.set(cx + 1.2, 1.1, 2.4);
    camera.lookAt(cx, 0.62, 0);
  }
} else if (!turrets.length && !shots.length) {
  const rows = eras.length;
  camera.position.set(0, 2.2 + rows * 1.6, 8.5 + rows * 3.4);
  camera.lookAt(0, 0.6, -(rows - 1) * 1.6);
}
if (rich) place(renderer, scene, "sky", 0.55, { exposure: 0.95 });
let frames = 0;
const start = performance.now();
(window as unknown as { fps: () => number }).fps = () => (frames * 1000) / (performance.now() - start);
// What one frame costs: draws, triangles, and the vertices of every unit's meshes.
(window as unknown as { stats: () => object }).stats = () => {
  let vertices = 0;
  for (const { f } of figures)
    f.root.traverse((o) => {
      if (o instanceof T.Mesh) vertices += o.geometry.getAttribute("position").count;
    });
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, vertices, units: figures.length };
};
const loop = (t: number) => {
  requestAnimationFrame(loop);
  for (const { f, phase } of figures) poseFigure(f, walk ? t / 1000 + phase : phase, walk, blow, 1, t / 1000 + phase);
  // (A turret's kick when it fires, as the game gives it: its barrel back along x, then home.)
  for (const tur of turrets) {
    const b = tur.userData.barrel as T.Group,
      fired = ((t / 1000) % 3) / 1,
      kick = q.get("kick") === "0" ? 0 : fired < 0.25 ? 1 - fired / 0.25 : 0;
    b.position.x = (b.userData.x ?? (b.userData.x = b.position.x)) - kick * 0.12;
  }
  for (const s of shots) s.rotation.x = t / 3000;
  // (`cam=arm`: once posed, the camera framed round the near soldier's weapon: what its hands and shield arm hold.)
  if (frames === 1 && q.get("cam") === "arm" && figures.length) {
    const box = new T.Box3(),
      f = figures[0].f;
    f.root.updateMatrixWorld(true);
    f.root.traverse((o) => {
      if (!/^(hand|shield|weapon)#/.test(o.name)) return;
      o.traverse((m) => {
        if (m instanceof T.Mesh && !(m instanceof T.SkinnedMesh) && m.visible) box.expandByObject(m);
      });
    });
    const c = box.getCenter(new T.Vector3()),
      r = box.getSize(new T.Vector3()).length() / 2,
      back = q.get("from") === "back" ? -1 : 1,
      dir = new T.Vector3(0.35 * back, 0.3, back).normalize();
    camera.position.copy(c).addScaledVector(dir, (r / Math.tan((camera.fov * Math.PI) / 360)) * 0.9);
    camera.lookAt(c);
    (window as unknown as { armBox: object }).armBox = { min: box.min.toArray(), max: box.max.toArray() };
  }
  renderer.render(scene, camera);
  frames++;
  if (frames === 3) document.title = "ready";
};
requestAnimationFrame(loop);
