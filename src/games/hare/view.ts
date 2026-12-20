import * as T from "three";
import { animalPiece } from "../table/animals";
import type { Marks } from "../points/view";
import { TableView, ringMesh, type Spot, type TableSubject } from "../table/view";
import { PLACES, type State } from "./rules";
import { LAWN, STONE_TOP, garden, pawPrint, placeAt } from "./garden";

export { placeAt };
const SUBJECT: TableSubject = { half: 5.6, halfZ: 3.6, height: 1.4, lookY: 0, tilt: 0.95 };
export const HARE_COLORS: [string, string] = ["#7a4a2b", "#f1ece0"];
const capturing = () => document.documentElement.dataset.capture === "1";
type Own = <R extends { dispose(): void }>(resource: R) => R;
/** Four rigid pieces with a shared wood finish and a short lift between spaces. */
export class HareView extends TableView<State> {
  private hounds: T.Group[];
  private hare: T.Group;
  private rings: T.Mesh[] = [];
  private pools: T.Mesh[] = [];
  private cursor: T.Mesh;
  private chosen: T.Mesh;
  /** Paw prints from the last move, until the next. */
  private prints: T.InstancedMesh;
  private printPaint: T.MeshBasicMaterial;
  constructor(host: HTMLElement, quality: "high" | "low") {
    super(host, quality, LAWN);
    const sun = this.daylight("#fff9e8", "#9a7658", "#ffeccf", 8.5);
    sun.position.set(-5, 11, 4);
    if (quality === "low") sun.shadow.mapSize.set(1024, 1024);
    const own: Own = (resource) => this.own(resource);
    garden(this.scene, own);
    const dog = animalPiece(own, "hound");
    dog.scale.setScalar(1.36);
    dog.rotation.y = -.16;
    this.hounds = [dog, dog.clone(), dog.clone()];
    this.hare = animalPiece(own, "hare");
    this.hare.scale.setScalar(1.37);
    this.hare.rotation.y = .16;
    this.scene.add(...this.hounds, this.hare);
    PLACES.forEach(() => {
      const pool = new T.Mesh(this.own(new T.CircleGeometry(0.62, 32).rotateX(-Math.PI / 2)), this.own(new T.MeshBasicMaterial({ color: "#ffd24a", transparent: true, opacity: 0.28, depthWrite: false })));
      pool.visible = false;
      pool.renderOrder = 4;
      this.pools.push(pool);
      const ring = ringMesh(own, 0.62, 0.72, "#ffd24a");
      this.rings.push(ring);
      this.scene.add(pool, ring);
    });
    this.cursor = ringMesh(own, 0.76, 0.84, "#ffffff");
    this.chosen = ringMesh(own, 0.62, 0.74, "#ff8a3c");
    this.scene.add(this.cursor, this.chosen);
    const paw = this.own(pawPrint());
    this.printPaint = this.own(new T.MeshBasicMaterial({ map: paw, transparent: true, opacity: 0.6, depthWrite: false }));
    this.prints = new T.InstancedMesh(this.own(new T.PlaneGeometry(0.4, 0.4).rotateX(-Math.PI / 2)), this.printPaint, 4);
    this.prints.count = 0;
    this.prints.renderOrder = 3;
    this.prints.frustumCulled = false;
    this.scene.add(this.prints);
    this.begin();
  }
  protected subject() {
    return SUBJECT;
  }
  protected spots(): Spot[] {
    return PLACES.map((_, i) => ({ ...placeAt(i), y: 0.3, r: 0.9, point: i }));
  }
  protected place(state: State) {
    [...state.hounds,state.hare].forEach((point, i) => {
      const p = placeAt(point), piece = this.hounds[i] ?? this.hare;
      piece.position.set(p.x, STONE_TOP, p.z);
      piece.rotation.z = 0;
    });
    this.drawPrints(state);
  }
  /** Paw prints along the way the last animal went, white for the hare and dark for a hound. */
  private drawPrints(state: State) {
    this.prints.count = 0;
    const last = state.last;
    if (!last || capturing() || this.animating) return;
    const a = placeAt(last.from),
      b = placeAt(last.to),
      length = Math.hypot(b.x - a.x, b.z - a.z),
      yaw = Math.atan2(a.z - b.z, b.x - a.x) - Math.PI / 2,
      m = new T.Matrix4(),
      q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw),
      side = new T.Vector3(-(b.z - a.z) / length, 0, (b.x - a.x) / length);
    [0.3, 0.45, 0.6, 0.75].forEach((t, k) => {
      const s = (k % 2 ? 1 : -1) * 0.16;
      m.compose(new T.Vector3(a.x + (b.x - a.x) * t + side.x * s, 0.012, a.z + (b.z - a.z) * t + side.z * s), q, new T.Vector3(1, 1, 1));
      this.prints.setMatrixAt(k, m);
    });
    this.prints.count = 4;
    this.prints.instanceMatrix.needsUpdate = true;
    this.printPaint.color.set(state.hare === last.to ? "#5c4a38" : "#3a2414");
  }
  protected animate(before: State, state: State) {
    if (!state.last || state.ply !== before.ply + 1) return false;
    const { from, to } = state.last,
      piece = before.hare === from ? this.hare : this.hounds[before.hounds.indexOf(from)],
      a = placeAt(from), b = placeAt(to);
    if (!piece) return false;
    this.prints.count = 0;
    this.onContact();
    this.tween(0, 365, (p) => {
      const u = p * p * (3 - 2*p), lift = Math.sin(p * Math.PI);
      piece.position.set(a.x+(b.x-a.x)*u, STONE_TOP+lift*.56, a.z+(b.z-a.z)*u);
      piece.rotation.z = -.085 * Math.sign(b.x-a.x) * Math.sin(p * Math.PI * 2);
    });
    return true;
  }
  protected mark(marks: Marks) {
    this.rings.forEach((ring, i) => {
      const p = placeAt(i),
        shown = marks.targets.includes(i) || marks.movable.includes(i);
      ring.position.set(p.x, STONE_TOP + 0.012, p.z);
      ring.visible = shown;
      this.pools[i].position.set(p.x, STONE_TOP + 0.008, p.z);
      // A place to go is filled softly; a piece to pick up is only ringed.
      this.pools[i].visible = marks.targets.includes(i);
    });
    for (const [ring, point] of [
      [this.cursor, marks.cursor],
      [this.chosen, marks.selected],
    ] as [T.Mesh, number | null][]) {
      ring.visible = point !== null;
      if (point !== null) ring.position.set(placeAt(point).x, STONE_TOP + 0.02, placeAt(point).z);
    }
  }
}
