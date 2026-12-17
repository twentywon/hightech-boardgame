import * as T from "three";
import { afterGPUFrame, aim, capable, realism, weave, wood, fitCanvas } from "../../engine/scene-utils";
import { GAP, KEEP_Z, frameTray, keptSpot } from "./layout";
import { FOV } from "../../engine/camera";
import type { Card } from "./rules";
import { SIZE, diceCup, diceKit } from "./dice";
import { cupAt, END_MS, LOAD_MS, PACKED, REST, reload, sample, slot, smooth, throwDice, upright, type Pose } from "./throw";
import { FAR, TOP, suite } from "./cabin";
import { ScorePad } from "./pad";
import { zoomable } from "../../engine/zoom";

/** What the tray shows. Faces are 1–6, or 0 for dice waiting to be rolled. */
export interface TrayModel {
  dice: number[];
  held: boolean[];
  holdOrder: number[];
  /** Dice thrown by the latest roll. */
  rolled: boolean[];
  /** Changes with every roll, so a redraw is not mistaken for one. */
  rollId: number;
  /** The players' sheets, written on the pad when given. */
  cards?: readonly Card[];
}

/** The felt strip where dice set aside lie: a burgundy band with a stitched edge and 보관 worked in thread. */
function keepStrip(own: <R extends { dispose(): void }>(r: R) => R) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 200;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#5e1f27";
  ctx.fillRect(0, 0, 1024, 200);
  let seed = 3;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.07)";
    ctx.fillRect(rnd() * 1024, rnd() * 200, 1.5, 1.5);
  }
  ctx.strokeStyle = "rgba(226,190,112,0.85)";
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(14, 14, 996, 172);
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(232,200,128,0.9)";
  ctx.font = '700 30px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif';
  ctx.textBaseline = "middle";
  // Keep the label in the narrow margin beside the first occupied slot.
  ctx.textAlign = "center";
  ctx.fillText("보", 44, 78);
  ctx.fillText("관", 44, 122);
  const t = own(new T.CanvasTexture(c));
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function feltTexture(own: <R extends { dispose(): void }>(r: R) => R) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#1f5a49";
  ctx.fillRect(0, 0, 256, 256);
  let seed = 11;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5000; i++) {
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  const t = own(new T.CanvasTexture(c));
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(5, 4);
  return t;
}
interface Tween {
  die: number;
  start: number;
  duration: number;
  from: Pose;
  to: Pose;
  path?: Pose[];
  load: boolean;
}

export class YachtView {
  readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(FOV, 1, 0.1, 80);
  private observer: ResizeObserver;
  private raf = 0;
  private dirty = true;
  private disposed = false;
  private readyFlag = false;
  private cancelReady: (() => void) | null = null;
  private owned: { dispose(): void }[] = [];
  private dice: T.Mesh[] = [];
  private tweens: Tween[] = [];
  private cup: T.Group;
  /** When the cup's throw began (0 while it rests). */
  private cupAt = 0;
  private pad: ScorePad;
  private model: TrayModel | null = null;
  private resting = new Map<number, Pose>();
  private ray = new T.Raycaster();
  private reducedMotion =
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Every die has come to rest. */
  onSettled: () => void = () => {};
  /** A die was clicked or tapped. */
  onPick: (index: number) => void = () => {};
  /** The cup was clicked or tapped. */
  onCup: () => void = () => {};
  /** A score has begun to be written on the pad. */
  set onWrite(write: () => void) {
    this.pad.onWrite = write;
  }
  get animating() {
    return this.tweens.length > 0;
  }
  get ready() {
    return this.readyFlag;
  }
  private own<R extends { dispose(): void }>(resource: R) {
    this.owned.push(resource);
    return resource;
  }
  constructor(
    readonly host: HTMLElement,
    quality: "high" | "low",
  ) {
    const own = <R extends { dispose(): void }>(r: R) => this.own(r),
      rich = capable();
    this.renderer = zoomable(new T.WebGLRenderer({ antialias: true, alpha: false }));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === "high" ? 2 : 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setClearColor("#3c4654");
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    host.append(this.renderer.domElement);
    // The dice are also plain buttons beside the tray; the canvas is a shortcut.
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    // The cabin's soft light and the reading lamp above the seat, a little to the left.
    this.scene.add(new T.HemisphereLight("#fff4e2", "#2f2a26", 2.3));
    const light = new T.DirectionalLight("#fff3dc", 2.8);
    light.position.set(-3, 9, 5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = -7;
    light.shadow.camera.right = 7;
    light.shadow.camera.top = 7;
    light.shadow.camera.bottom = -7;
    light.shadow.normalBias = 0.02;
    this.own(light.shadow);
    this.scene.add(light);
    // Half sizes of the felt inside the tray's rim (fixed here; the camera's subject is wider, for the cabin).
    const half = 3.5,
      depth = 2.75;
    suite(this.scene, own, rich);
    const felt = new T.Mesh(
      own(new T.PlaneGeometry(half * 2, depth * 2)),
      own(new T.MeshStandardMaterial({ map: feltTexture(own), roughness: 0.95, ...weave(half * 1.5, depth * 1.5, own) })),
    );
    felt.rotation.x = -Math.PI / 2;
    felt.receiveShadow = true;
    // The felt first: the tray's floor and the table under it are then not shaded for nothing.
    felt.renderOrder = -2;
    this.scene.add(felt);
    const rim = own(new T.MeshStandardMaterial({ map: own(wood()), roughness: 0.5 }));
    for (const [w, d, x, z] of [
      [half * 2 + 0.5, 0.25, 0, -depth - 0.125],
      [half * 2 + 0.5, 0.25, 0, depth + 0.125],
      [0.25, depth * 2, -half - 0.125, 0],
      [0.25, depth * 2, half + 0.125, 0],
    ]) {
      const side = new T.Mesh(own(new T.BoxGeometry(w, 0.5, d)), rim);
      side.position.set(x, 0.13, z);
      side.castShadow = side.receiveShadow = true;
      this.scene.add(side);
    }
    const keep = new T.Mesh(
      own(new T.PlaneGeometry(GAP * 5 + 0.5, 1.22)),
      own(new T.MeshStandardMaterial({ map: keepStrip(own), roughness: 1, ...weave(5, 1, own, 0.6) })),
    );
    keep.rotation.x = -Math.PI / 2;
    keep.position.set(-0.12, 0.004, KEEP_Z);
    keep.receiveShadow = true;
    this.scene.add(keep);
    this.cup = diceCup(own);
    this.cup.position.copy(REST);
    this.scene.add(this.cup);
    this.pad = new ScorePad(own);
    this.pad.group.position.set(FAR.padX, TOP, FAR.z);
    this.pad.group.rotation.y = 0.035;
    this.scene.add(this.pad.group);
    realism(this.renderer, this.scene);
    const kit = diceKit(own);
    const shade = document.createElement("canvas");
    shade.width = shade.height = 96;
    const pen = shade.getContext("2d")!, fade = pen.createRadialGradient(48, 48, 10, 48, 48, 48);
    fade.addColorStop(0, "#130d16");
    fade.addColorStop(1, "rgba(19,13,22,0)");
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 96, 96);
    const map = own(new T.CanvasTexture(shade)), footprint = own(new T.PlaneGeometry(1.45, 1.45));
    const shadows: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>[] = [];
    for (let i = 0; i < 5; i++) {
      const die = new T.Mesh(kit.geometry, kit.materials);
      die.castShadow = true;
      const shadow = new T.Mesh(footprint, own(new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })));
      shadow.rotation.x = -Math.PI / 2;
      shadows.push(shadow);
      this.scene.add(shadow);
      this.dice.push(die);
      this.scene.add(die);
      die.position.copy(slot(i)).add(REST);
      die.scale.setScalar(PACKED);
    }
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerup", (e) => {
      if (this.disposed || this.animating || (e.pointerType === "mouse" && e.button !== 0)) return;
      aim(this.ray, e, canvas, this.camera);
      const hit = this.ray.intersectObjects([...this.dice, this.cup], true)[0];
      if (!hit) return;
      const die = this.dice.indexOf(hit.object as T.Mesh);
      if (die >= 0) this.onPick(die);
      else this.onCup();
    });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now(),
        moved = this.step(now),
        wrote = this.pad.step(now);
      if (!this.dirty && !moved && !wrote) return;
      this.dirty = false;
      shadows.forEach((shadow, i) => {
        const { x, y, z } = this.dice[i].position, height = Math.max(0, y - SIZE / 2);
        shadow.visible = height < 1.6 && Math.abs(z) < 2.1;
        shadow.position.set(x + height * 0.14, 0.017, z + height * 0.07);
        shadow.scale.setScalar(1 + height * 0.35);
        shadow.material.opacity = 0.57 / (1 + 4 * height);
      });
      this.renderer.render(this.scene, this.camera);
      if (!this.readyFlag && !this.cancelReady)
        this.cancelReady = afterGPUFrame(this.renderer, () => {
          this.readyFlag = true;
          this.renderer.domElement.dataset.ready = "true";
        });
    };
    this.raf = requestAnimationFrame(loop);
  }
  private resize() {
    if (this.disposed) return;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    fitCanvas(this.renderer, w, h);
    this.camera.aspect = w / h;
    frameTray(this.camera);
    this.dirty = true;
  }
  setQuality(quality: "high" | "low") {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === "high" ? 2 : 1));
    this.resize();
  }
  /** Names the pad's rows (one a player) and starts a clean sheet. */
  setNames(names: string[]) {
    this.pad.setNames(names);
    this.dirty = true;
  }
  private applyPose(i: number, pose: Pose) {
    const die = this.dice[i];
    die.position.copy(pose.at);
    die.quaternion.copy(pose.turn);
    die.scale.setScalar(pose.scale);
  }
  /** Return an unheld die to a free patch, even after its former spot has been occupied by a reroll. */
  private openSpot(i: number, model: TrayModel) {
    const others = [...this.resting.entries()].filter(([id]) => id !== i && !model.held[id]);
    const free = (at: T.Vector3) => others.every(([, p]) => at.distanceTo(p.at) > 1.19);
    const prev = this.resting.get(i);
    if (prev && free(prev.at)) return prev;
    const at = new T.Vector3((i - 2) * GAP, SIZE / 2, .85);
    if (!free(at)) {
      const grid = Array.from({ length: 10 }, (_, n) => new T.Vector3((n % 5 - 2) * 1.43, SIZE / 2, n < 5 ? .04 : 2.07));
      const space = grid.find(free);
      if (space) at.copy(space);
    }
    const pose = { at, turn: upright(model.dice[i]), scale: 1 };
    this.resting.set(i, pose);
    return pose;
  }
  sync(model: TrayModel, animate = true) {
    if (this.disposed) return;
    this.finish();
    const prev = this.model, quick = !animate || this.reducedMotion;
    this.model = model;
    this.dirty = true;
    if (model.cards) this.pad.show(model.cards, !quick);
    const rolling = model.rolled.flatMap((thrown, i) => thrown && model.dice[i] && prev && prev.rollId !== model.rollId ? [i] : []);
    const paths = throwDice(rolling, model.dice);
    const now = performance.now(), load = !!prev?.dice.some(Boolean);
    if (rolling.length && !quick) this.cupAt = now + (load ? LOAD_MS : 0);
    if (!model.dice.some(Boolean) || !prev) this.resting.clear();
    this.dice.forEach((die, i) => {
      const path = paths.get(i), waiting = model.dice[i] === 0;
      const from = { at: die.position.clone(), turn: die.quaternion.clone(), scale: die.scale.x };
      let to: Pose;
      if (waiting) to = { at: slot(i).add(REST), turn: new T.Quaternion(), scale: PACKED };
      else if (model.held[i]) to = { at: keptSpot(model.holdOrder.indexOf(i)), turn: upright(model.dice[i]), scale: 1 };
      else if (path) {
        to = path[path.length - 1];
        this.resting.set(i, to);
      } else if (prev && !prev.held[i] && prev.dice[i] === model.dice[i] && this.resting.has(i)) to = this.resting.get(i)!;
      else to = this.openSpot(i, model);
      if (quick) return this.applyPose(i, to);
      if (!path && from.at.distanceToSquared(to.at) < 1e-6 && from.turn.angleTo(to.turn) < .001) return;
      const duration = path ? END_MS + (load ? LOAD_MS : 0) : waiting ? LOAD_MS : 330;
      this.tweens.push({ die: i, start: now, duration, from, to, path, load: waiting || (!!path && load) });
    });
    if (!this.tweens.length) this.onSettled();
  }
  private step(now: number) {
    if (!this.tweens.length) return false;
    if (this.cupAt) cupAt(now - this.cupAt, this.cup.position, this.cup.quaternion);
    this.tweens = this.tweens.filter(({ die: i, start, duration, from, to, path, load }) => {
      const die = this.dice[i], ms = now - start;
      if (ms >= duration) {
        this.applyPose(i, to);
        return false;
      }
      if (load && ms < LOAD_MS) {
        this.applyPose(i,reload(i,ms,from));
      } else if (path) this.applyPose(i, sample(i, ms - (load ? LOAD_MS : 0), path));
      else {
        // Give a released die time to lift clear before closing the gap along the rail.
        const sliding = from.at.z === KEEP_Z && to.at.z === KEEP_Z;
        const t = ms / duration, p = smooth(sliding ? Math.max(0, (t - .3) / .7) : t);
        die.position.lerpVectors(from.at, to.at, p);
        if (!sliding) die.position.y += Math.sin(Math.PI * t) * 1.12;
        die.quaternion.slerpQuaternions(from.turn, to.turn, p);
      }
      return true;
    });
    if (!this.tweens.length) {
      this.cupAt = 0;
      this.dirty = true;
      this.onSettled();
    }
    return true;
  }
  private finish() {
    for (const t of this.tweens) this.applyPose(t.die, t.to);
    this.tweens = [];
    this.cupAt = 0;
    this.cup.position.copy(REST);
    this.cup.quaternion.identity();
    this.pad.finish();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelReady?.();
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.tweens = [];
    for (const resource of this.owned) resource.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
