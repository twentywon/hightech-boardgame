import * as T from "three";
import { afterGPUFrame, aim, wood, realism, planks, glossy, stuff, block, hop as arc, travel, draughtsman, fitCanvas } from "../../engine/scene-utils";
import { FOV, cameraDistance, type Subject } from "../../engine/camera";
import { hanokYard, speckled } from "../../engine/scenery";
import type { Effect } from "./types";
import { zoomable } from "../../engine/zoom";

type Paint = (
  ctx: CanvasRenderingContext2D,
  /** Board coordinates to canvas pixels. */
  px: (x: number, z: number) => [number, number],
  /** Canvas pixels per board unit. */
  unit: number,
) => void;
/** How a board looks. The view draws points; it knows no rules. */
export interface BoardSpec {
  points: { x: number; z: number }[];
  /** Half the side of the square the board is painted on. */
  half: number;
  /** Where the board's centre lies along z in the scene. */
  centreZ: number;
  paint: Paint;
  /** yard: scratched into the earth of a Korean yard; wood: a board on a table; lab: tiles on a dark bench. */
  theme: "yard" | "wood" | "lab";
  /** The lab's tiles hang in space, among stars, instead of lying on a bench. */
  space?: boolean;
  /** Radius of a piece. */
  radius: number;
  /** The pieces are glass marbles (whole spheres) instead of the theme's own. */
  marbles?: boolean;
  /** Paints the skin of the marbles, wrapped round each (the top edge of the picture is the top of the marble). */
  marblePaint?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  colors: [string, string];
  subject: Subject & { tilt: number };
}
export interface BoardModel {
  owners: (0 | 1 | null)[];
  /** Points whose piece stands taller. */
  crowned?: boolean[];
  /** Changes with every move; `effect` is what that move did. */
  moveId: number;
  effect: Effect | null;
}
export interface Marks {
  movable: number[];
  selected: number | null;
  targets: number[];
  removable: number[];
  cursor: number | null;
  /** A destination already chosen while a further choice is awaited. */
  pending?: number | null;
  /** A move a hint points out: from which point toward which. */
  hint?: { from: number; to: number } | null;
}
/** Strokes the straight lines of a board. */
export function strokeLines(
  ctx: CanvasRenderingContext2D,
  px: (x: number, z: number) => [number, number],
  points: { x: number; z: number }[],
  lines: [number, number][],
) {
  ctx.beginPath();
  for (const [a, b] of lines) {
    ctx.moveTo(...px(points[a].x, points[a].z));
    ctx.lineTo(...px(points[b].x, points[b].z));
  }
  ctx.stroke();
}
interface Tween {
  start: number;
  duration: number;
  update: (p: number) => void;
  done?: () => void;
}
/** The colour a board's lines are drawn in, by its setting (shared with the settings window's pictures). */
export const INK = { yard: "rgba(74, 50, 26, 0.85)", wood: "#2c2118", lab: "#8fd6c4" };

/** A board of points with two sides' pieces, in one of three settings. */
export class PointBoardView {
  readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(FOV, 1, 0.1, 90);
  private observer: ResizeObserver;
  private raf = 0;
  private dirty = true;
  private disposed = false;
  private opening = false;
  private readyFlag = false;
  private cancelReady: (() => void) | null = null;
  private owned: { dispose(): void }[] = [];
  private pieces = new T.Group();
  private meshes = new Map<number, T.Mesh>();
  private geometry: T.BufferGeometry;
  private materials: T.MeshStandardMaterial[];
  private height: number;
  /** The gold crown set on a crowned piece (checkers): shared shapes, made on first use. */
  private crownParts: { band: T.BufferGeometry; point: T.BufferGeometry; ball: T.BufferGeometry; gold: T.Material } | null = null;
  private pieceRadius = 0.3;
  private rings = new T.Group();
  private ringGeometry: T.RingGeometry;
  private ringMaterials: T.MeshBasicMaterial[];
  private tweens: Tween[] = [];
  private model: BoardModel | null = null;
  private marks: Marks = { movable: [], selected: null, targets: [], removable: [], cursor: null };
  private ray = new T.Raycaster();
  private ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private reducedMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** A piece touched the board. */
  onContact: () => void = () => {};
  /** Every animation has finished. */
  onSettled: () => void = () => {};
  /** A point was tapped, or -1 for a tap on nothing. */
  onPick: (point: number) => void = () => {};
  get animating() {
    return this.tweens.length > 0;
  }
  private own<R extends { dispose(): void }>(resource: R) {
    this.owned.push(resource);
    return resource;
  }
  private at(point: number, y = this.height / 2) {
    const p = this.spec.points[point];
    return new T.Vector3(p.x, y, p.z + this.spec.centreZ);
  }
  constructor(
    readonly host: HTMLElement,
    quality: "high" | "low",
    private spec: BoardSpec,
  ) {
    const { theme, radius, half, centreZ } = spec;
    this.renderer = zoomable(new T.WebGLRenderer({ antialias: true, alpha: false }));
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === "high" ? 2 : 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setClearColor(theme === "yard" ? "#b89a6c" : theme === "wood" ? "#543a28" : "#1c2227");
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    host.append(this.renderer.domElement);
    this.scene.add(new T.HemisphereLight("#fff3da", theme === "lab" ? "#20303a" : "#6b5335", theme === "lab" ? 2.0 : 1.7));
    const light = new T.DirectionalLight("#ffe9c4", theme === "yard" ? 2.1 : 2.6);
    light.position.set(-5, 10, theme === "yard" ? -3 : 4);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.camera.left = -9;
    light.shadow.camera.right = 9;
    light.shadow.camera.top = 9;
    light.shadow.camera.bottom = -9;
    light.shadow.normalBias = 0.02;
    this.own(light.shadow);
    this.scene.add(light);
    realism(this.renderer, this.scene);
    const own = <R extends { dispose(): void }>(resource: R) => this.own(resource),
      standard = (options: T.MeshStandardMaterialParameters) =>
        this.own(new T.MeshStandardMaterial({ roughness: 0.8, ...options }));
    // The setting, and what the board is painted on.
    const side = half * 2,
      flat = (width: number, depth: number, material: T.Material, y: number) => {
        const mesh = new T.Mesh(this.own(new T.PlaneGeometry(width, depth)), material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(0, y, centreZ);
        mesh.receiveShadow = true;
        this.scene.add(mesh);
      };
    if (theme === "yard") hanokYard(this.scene, own);
    else if (theme === "wood") {
      flat(90, 90, standard(planks(11, (r) => this.own(r))), -0.3);
      const slab = new T.Mesh(this.own(block(side, 0.3, side)), standard({ map: this.own(wood()), roughness: 0.55 }));
      slab.position.set(0, -0.152, centreZ);
      slab.castShadow = slab.receiveShadow = true;
      this.scene.add(slab);
    } else if (spec.space) {
      // Deep space: a painted sky behind everything, and two worlds far off.
      const sky = document.createElement("canvas");
      sky.width = 2048;
      sky.height = 1024;
      const c = sky.getContext("2d")!,
        glow = (x: number, y: number, r: number, color: string) => {
          const g = c.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, color);
          g.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = g;
          c.fillRect(x - r, y - r, r * 2, r * 2);
        };
      c.fillStyle = "#04060f";
      c.fillRect(0, 0, 2048, 1024);
      glow(500, 300, 520, "rgba(70,40,140,0.5)");
      glow(1500, 700, 600, "rgba(20,90,140,0.42)");
      glow(1100, 200, 380, "rgba(150,50,110,0.3)");
      // Stars from a fixed sequence, so that the sky is the same every time.
      let seed = 7;
      const next = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      for (let i = 0; i < 1500; i++) {
        const x = next() * 2048,
          y = next() * 1024,
          r = next() < 0.04 ? 2.2 : next() * 1.2 + 0.3;
        c.fillStyle = `rgba(${220 + Math.floor(next() * 35)},${220 + Math.floor(next() * 35)},255,${0.45 + next() * 0.55})`;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
      const stars = this.own(new T.CanvasTexture(sky));
      stars.colorSpace = T.SRGBColorSpace;
      this.scene.background = stars;
      for (const [x, y, z, r, color, emissive] of [[-11, -9, -9, 5, "#3b6fb5", "#0d1f3a"], [12, -12, 2, 3.2, "#b56a3b", "#2a1408"]] as [number, number, number, number, string, string][]) {
        const world = new T.Mesh(this.own(new T.SphereGeometry(r, 40, 28)), standard({ color, emissive, emissiveIntensity: 0.6, roughness: 0.9 }));
        world.position.set(x, y, z + centreZ);
        this.scene.add(world);
      }
    } else {
      flat(90, 90, standard({ ...stuff("stone", "#262d33", 10, (r) => this.own(r)), roughness: 0.6 }), -0.02);
    }
    const size = 1024,
      canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!,
      unit = size / side;
    ctx.strokeStyle = ctx.fillStyle = INK[theme];
    ctx.lineWidth = unit * (theme === "yard" ? 0.09 : 0.05);
    ctx.lineCap = ctx.lineJoin = "round";
    spec.paint(ctx, (x, z) => [size / 2 + x * unit, size / 2 + z * unit], unit);
    const drawing = new T.CanvasTexture(canvas);
    drawing.colorSpace = T.SRGBColorSpace;
    drawing.anisotropy = 4;
    flat(side, side, this.own(new T.MeshBasicMaterial({ map: this.own(drawing), transparent: true, depthWrite: false })), 0.004);
    // Pieces: pebbles in the yard, discs on wood, glossy germs on the bench.
    this.pieceRadius = radius;
    this.height = spec.marbles ? radius * 2 : theme === "wood" ? 0.16 : radius * (theme === "lab" ? 1.1 : 0.8);
    this.geometry = this.own(
      spec.marbles
        ? new T.SphereGeometry(radius, 28, 20)
        : theme === "wood"
        ? draughtsman(radius * 1.02, this.height)
        : new T.SphereGeometry(radius, 28, 16).scale(1, this.height / (radius * 2), 1),
    );
    let skin: T.CanvasTexture | null = null;
    if (spec.marbles && spec.marblePaint) {
      const picture = document.createElement("canvas");
      picture.width = 1024;
      picture.height = 512;
      spec.marblePaint(picture.getContext("2d")!, picture.width, picture.height);
      skin = this.own(new T.CanvasTexture(picture));
      skin.colorSpace = T.SRGBColorSpace;
      skin.wrapS = T.RepeatWrapping;
      skin.anisotropy = 4;
    }
    // Stones of the yard are plain pebbles; everything else is glazed, lacquered or glass.
    this.materials = spec.colors.map((color) => {
      const paint: T.MeshStandardMaterialParameters = {
        color: skin ? "#ffffff" : color,
        map: skin,
        roughness: spec.marbles ? 0.2 : theme === "lab" ? 0.25 : theme === "yard" ? 0.75 : 0.4,
        emissive: theme === "lab" ? color : "#000000",
        emissiveIntensity: theme === "lab" ? 0.22 : 0,
      };
      return theme === "yard" ? standard(paint) : this.own(glossy(paint, spec.marbles ? 1 : 0.6));
    });
    this.ringGeometry = this.own(new T.RingGeometry(radius * 1.12, radius * 1.42, 40));
    this.ringMaterials = ["#f4d06a", "#ffffff", "#7fe0a2", "#f0604a", "#9fc6ff"].map((color) =>
      this.own(new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false })),
    );
    this.scene.add(this.pieces, this.rings);
    const el = this.renderer.domElement;
    let down: { pointer: number; x: number; y: number } | null = null;
    el.addEventListener("pointerdown", (e) => {
      // The first touch may finish the opening, never a move already in play.
      if (this.opening) {
        this.step(Infinity);
        this.dirty = true;
      }
      down = e.pointerType === "mouse" && e.button !== 0 ? null : { pointer: e.pointerId, x: e.clientX, y: e.clientY };
    });
    el.addEventListener("pointerup", (e) => {
      const tap = down;
      down = null;
      if (this.disposed || this.animating || tap?.pointer !== e.pointerId) return;
      if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) return;
      this.onPick(this.pointUnder(e));
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || this.animating) return;
      const p = this.pointUnder(e),
        m = this.marks;
      el.style.cursor = m.movable.includes(p) || m.targets.includes(p) || m.removable.includes(p) ? "pointer" : "";
    });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const moved = this.step(performance.now());
      if (!this.dirty && !moved) return;
      this.dirty = false;
      this.renderer.render(this.scene, this.camera);
      if (!this.readyFlag && !this.cancelReady)
        this.cancelReady = afterGPUFrame(this.renderer, () => {
          this.readyFlag = true;
          this.renderer.domElement.dataset.ready = "true";
        });
    };
    this.raf = requestAnimationFrame(loop);
  }
  private pointUnder(e: PointerEvent) {
    aim(this.ray, e, this.renderer.domElement, this.camera);
    const hit = new T.Vector3();
    if (!this.ray.ray.intersectPlane(this.ground, hit)) return -1;
    let best = -1,
      nearest = Math.max(this.spec.radius * 1.5, 0.42);
    this.spec.points.forEach((p, i) => {
      const d = Math.hypot(p.x - hit.x, p.z + this.spec.centreZ - hit.z);
      if (d < nearest) {
        nearest = d;
        best = i;
      }
    });
    return best;
  }
  private resize() {
    if (this.disposed) return;
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h) return;
    fitCanvas(this.renderer, w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const subject = this.spec.subject,
      distance = cameraDistance(this.camera.aspect, false, subject);
    this.camera.position.set(0, Math.sin(subject.tilt) * distance, Math.cos(subject.tilt) * distance);
    this.camera.lookAt(0, 0, 0);
    this.dirty = true;
  }
  setQuality(quality: "high" | "low") {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === "high" ? 2 : 1));
    this.resize();
  }
  private spawn(point: number, owner: 0 | 1) {
    const mesh = new T.Mesh(this.geometry, this.materials[owner]);
    mesh.castShadow = true;
    mesh.position.copy(this.at(point));
    this.pieces.add(mesh);
    return mesh;
  }
  /** A small gold crown: a band with five points, each tipped with a ball. It sits on a piece scaled twice as high. */
  private crown() {
    const r = this.pieceRadius;
    this.crownParts ??= {
      band: this.own(new T.CylinderGeometry(r * 0.52, r * 0.56, r * 0.22, 28, 1, true)),
      point: this.own(new T.ConeGeometry(r * 0.13, r * 0.3, 10)),
      ball: this.own(new T.SphereGeometry(r * 0.065, 10, 8)),
      gold: this.own(new T.MeshStandardMaterial({ color: "#f0c02a", metalness: 0.75, roughness: 0.28, emissive: "#3a2600", side: T.DoubleSide })),
    };
    const { band, point, ball, gold } = this.crownParts,
      group = new T.Group(),
      ring = new T.Mesh(band, gold);
    ring.position.y = r * 0.11;
    group.add(ring);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2,
        spike = new T.Mesh(point, gold),
        tip = new T.Mesh(ball, gold);
      spike.position.set(Math.cos(a) * r * 0.5, r * 0.36, Math.sin(a) * r * 0.5);
      tip.position.set(Math.cos(a) * r * 0.5, r * 0.53, Math.sin(a) * r * 0.5);
      group.add(spike, tip);
    }
    group.traverse((o) => (o.castShadow = true));
    // The piece is stretched to twice its height: the crown is not, and stands on its top.
    group.scale.y = 0.5;
    group.position.y = this.height / 2;
    return group;
  }
  /** Puts every piece exactly where `owners` says, without animation. */
  private rebuild(owners: (0 | 1 | null)[], crowned?: boolean[]) {
    this.pieces.clear();
    this.meshes.clear();
    owners.forEach((owner, point) => {
      if (owner === null) return;
      const mesh = this.spawn(point, owner);
      // A crowned piece is two pieces high and wears a gold crown on top (the user asked for a king's mark).
      if (crowned?.[point]) {
        mesh.scale.y = 2;
        mesh.position.y = this.height;
        mesh.add(this.crown());
      }
      this.meshes.set(point, mesh);
    });
  }
  /**
   * Shows `model`. A new move is acted out: a piece steps, jumps in a high
   * arc or splits off a copy; pieces it turned flip over and pieces it took
   * shrink away.
   */
  sync(model: BoardModel, animate = true) {
    if (this.disposed) return;
    const before = this.model,
      effect = model.effect;
    this.model = model;
    this.dirty = true;
    this.tweens = [];
    this.opening = !before && !this.reducedMotion && model.moveId === 0 &&
      document.documentElement.dataset.capture !== "1" && model.owners.some(owner => owner !== null);
    if (this.opening) {
      // The actual pieces settle across the grid in a wave. No ghost moves or rule changes.
      this.host.dataset.opening = "pieces";
      this.rebuild(model.owners, model.crowned);
      const now = performance.now();
      for (const mesh of this.meshes.values()) {
        const {x, y, z} = mesh.position;
        const rank = Math.min(1, Math.max(0, .5 + (x + z - this.spec.centreZ) / (4 * this.spec.half)));
        mesh.visible = false;
        this.tweens.push({
          start: now + 80 + 220 * rank,
          duration: 280,
          update: (p) => {
            mesh.visible = true;
            const fall = Math.min(1, p / .75);
            mesh.position.y = y + this.pieceRadius * (2.2 * (1 - fall * fall) +
              .22 * Math.sin(Math.PI * Math.max(0, 4 * p - 3)));
          },
        });
      }
      return;
    }
    if (!animate || this.reducedMotion || !before || !effect || model.moveId === before.moveId) {
      this.rebuild(model.owners, model.crowned);
      this.drawMarks();
      this.onSettled();
      return;
    }
    this.rebuild(before.owners, before.crowned);
    this.rings.clear();
    const now = performance.now(),
      side = model.owners[effect.to] ?? 0,
      to = this.at(effect.to),
      hop = (mesh: T.Mesh, from: T.Vector3, height: number, grow: boolean) => (p: number) => {
        const e = travel(p);
        mesh.position.lerpVectors(from, to, e);
        mesh.position.y += arc(p) * height;
        if (grow) mesh.scale.setScalar(0.2 + 0.8 * e);
      };
    let arrive = 320;
    if (effect.kind === "place") {
      const mesh = this.spawn(effect.to, side),
        from = to.clone().setY(to.y + 2.4);
      this.tweens.push({ start: now, duration: arrive, update: (p) => mesh.position.lerpVectors(from, to, p * p) });
    } else if (effect.kind === "clone") {
      arrive = 520;
      const source = this.meshes.get(effect.from),
        copy = this.spawn(effect.from, side);
      copy.scale.setScalar(0.2);
      this.tweens.push({ start: now, duration: arrive, update: hop(copy, this.at(effect.from), 0.55, true) });
      // The germ swells as it divides, then settles.
      if (source)
        this.tweens.push({
          start: now,
          duration: arrive,
          update: (p) => source.scale.set(1 + Math.sin(Math.PI * p) * 0.28, 1 - Math.sin(Math.PI * p) * 0.2, 1 + Math.sin(Math.PI * p) * 0.28),
        });
    } else {
      const mesh = this.meshes.get(effect.from) ?? this.spawn(effect.from, side),
        jump = effect.kind === "jump";
      arrive = jump ? 620 : 300;
      this.tweens.push({
        start: now,
        duration: arrive,
        update: (p) => {
          hop(mesh, this.at(effect.from), jump ? 1.5 : 0.25, false)(p);
          // A jump is wound up with a squat and stretches in the air.
          if (jump) mesh.scale.set(1 - Math.sin(Math.PI * p) * 0.12, 1 + Math.sin(Math.PI * p) * 0.35, 1 - Math.sin(Math.PI * p) * 0.12);
        },
      });
    }
    this.tweens[0].done = () => this.onContact();
    for (const point of effect.converted) {
      const mesh = this.meshes.get(point);
      if (!mesh) continue;
      let swapped = false;
      this.tweens.push({
        start: now + arrive + 40,
        duration: 340,
        update: (p) => {
          mesh.rotation.x = Math.PI * p;
          mesh.position.y = this.height / 2 + Math.sin(Math.PI * p) * 0.35;
          if (p >= 0.5 && !swapped) {
            swapped = true;
            mesh.material = this.materials[side];
          }
        },
      });
    }
    for (const point of effect.removed) {
      const mesh = this.meshes.get(point);
      if (mesh)
        this.tweens.push({
          start: now + arrive + 40,
          duration: 300,
          update: (p) => {
            mesh.scale.setScalar(1 - p);
            mesh.position.y = this.height / 2 + p * 0.5;
          },
        });
    }
  }
  setMarks(marks: Marks) {
    this.marks = marks;
    this.drawMarks();
  }
  private drawMarks() {
    if (this.disposed) return;
    this.dirty = true;
    this.rings.clear();
    if (!this.model || this.animating) return;
    const ring = (point: number, kind: number, scale = 1, y = 0.012) => {
      const mesh = new T.Mesh(this.ringGeometry, this.ringMaterials[kind]);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.copy(this.at(point, y));
      mesh.scale.setScalar(scale);
      mesh.renderOrder = 2;
      this.rings.add(mesh);
    };
    const m = this.marks;
    for (const p of m.movable) ring(p, p === m.selected ? 1 : 2);
    for (const p of m.targets) ring(p, 0, 0.8, 0.014);
    for (const p of m.removable) ring(p, 3, 1.05, 0.016);
    if (m.cursor !== null) ring(m.cursor, 4, 1.3, 0.018);
  }
  private step(now: number) {
    if (!this.tweens.length) return false;
    this.tweens = this.tweens.filter((t) => {
      const p = Math.min(1, (now - t.start) / t.duration);
      if (p < 0) return true;
      t.update(p);
      if (p < 1) return true;
      t.done?.();
      return false;
    });
    if (!this.tweens.length && this.model) {
      this.opening = false;
      // Whatever was acted out, the board now shows the model itself.
      this.rebuild(this.model.owners, this.model.crowned);
      this.drawMarks();
      this.onSettled();
    }
    return true;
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
