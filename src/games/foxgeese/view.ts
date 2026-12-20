import { animalPiece } from "../table/animals";
import * as T from "three";
import { block, wood } from "../../engine/scene-utils";
import { ranch } from "../../engine/scenery";
import type { Marks } from "../points/view";
import { TableView, ringMesh, type Spot, type TableSubject } from "../table/view";
import { LINKS, POINTS, type State } from "./rules";

const STEP = 1.0;
export const GOOSE = "#f4f1e8",
  FOX = "#d2691e";
export const FOX_SUBJECT: TableSubject = { half: 4.0, halfZ: 4.0, height: 0.9, lookY: 0, tilt: 1.0 };
/** Where a point of the cross lies on the board. */
export const pointAt = (i: number) => ({ x: (POINTS[i].col - 3) * STEP, z: (POINTS[i].row - 3) * STEP });
/** What is burnt into the board's top, on a clear ground laid over the wood: the cross a shade darker, its lines and points. */
function boardTexture() {
  const size = 1024,
    c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!,
    u = size / 7.6,
    px = (i: number) => {
      const p = pointAt(i);
      return [size / 2 + (p.x / STEP) * u, size / 2 + (p.z / STEP) * u] as [number, number];
    };
  ctx.fillStyle = "rgba(90, 52, 22, 0.18)";
  ctx.fillRect(size / 2 - 1.5 * u - u * 0.4, size / 2 - 3 * u - u * 0.4, 3 * u + u * 0.8, 6 * u + u * 0.8);
  ctx.fillRect(size / 2 - 3 * u - u * 0.4, size / 2 - 1.5 * u - u * 0.4, 6 * u + u * 0.8, 3 * u + u * 0.8);
  ctx.strokeStyle = "#3a2414";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (const [a, b] of LINKS) {
    ctx.beginPath();
    ctx.moveTo(...px(a));
    ctx.lineTo(...px(b));
    ctx.stroke();
  }
  ctx.fillStyle = "#3a2414";
  POINTS.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(...px(i), 13, 0, Math.PI * 2);
    ctx.fill();
  });
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** A cross of 33 points cut into a board on a ranch's picnic table, with thirteen modelled geese and a fox. */
export class FoxGeeseView extends TableView<State> {
  private geese: T.Group[] = [];
  private fox: T.Group;
  private rings: T.Mesh[] = [];
  private cursor: T.Mesh;
  private chosen: T.Mesh;
  constructor(host: HTMLElement, quality: "high" | "low") {
    super(host, quality, "#8a6a48");
    // A warm Texas afternoon, the sun reaching the yard round the table.
    this.daylight("#fff4dc", "#8a5a3a", "#ffe6b8", 13, 2.3);
    // The board lies on a picnic table on a ranch (the user asked for a place like a Texas farm).
    ranch(this.scene, (r) => this.own(r), 5.0, 4.4);
    const edge = this.standard({ color: "#6a4a2c", roughness: 0.6 });
    // A board of real wood grain (the plain painted top looked as if its surface had come off), with the cross burnt in over it.
    const grain = this.own(wood(false));
    grain.repeat.set(1.4, 1.4);
    this.add(block(7.6 * STEP, 0.2, 7.6 * STEP, 0.08), [edge, edge, this.standard({ map: grain, roughness: 0.55 }), edge, edge, edge], 0, -0.1, 0);
    const burnt = this.add(new T.PlaneGeometry(7.6 * STEP, 7.6 * STEP), this.own(new T.MeshStandardMaterial({ map: this.own(boardTexture()), transparent: true, roughness: 0.7, depthWrite: false })), 0, 0.002, 0);
    burnt.rotation.x = -Math.PI / 2;
    burnt.castShadow = false;
    const own = <R extends { dispose(): void }>(r: R) => this.own(r);
    const goose = animalPiece(own, "goose");
    goose.scale.setScalar(.69);
    goose.rotation.y = -.16;
    this.geese = Array.from({length:13}, () => goose.clone());
    this.fox = animalPiece(own, "fox");
    this.fox.scale.setScalar(.79);
    this.fox.rotation.y = .16;
    this.scene.add(...this.geese, this.fox);
    POINTS.forEach(() => {
      const ring = ringMesh(own, 0.32, 0.4, "#ffd24a");
      this.rings.push(ring);
      this.scene.add(ring);
    });
    this.cursor = ringMesh(own, 0.42, 0.48, "#ffffff");
    this.chosen = ringMesh(own, 0.32, 0.42, "#ff8a3c");
    this.scene.add(this.cursor, this.chosen);
    this.begin();
  }
  protected subject() {
    return FOX_SUBJECT;
  }
  protected spots(): Spot[] {
    return POINTS.map((_, i) => ({ ...pointAt(i), y: 0.3, r: 0.45, point: i }));
  }
  private stand(piece: T.Object3D, point: number) {
    const p = pointAt(point);
    piece.position.set(p.x, 0, p.z);
    if (piece !== this.fox) piece.scale.setScalar(.69);
    piece.visible = true;
  }
  protected place(state: State) {
    this.geese.forEach((goose, k) => {
      if (k < state.geese.length) this.stand(goose, state.geese[k]);
      else goose.visible = false;
    });
    this.stand(this.fox, state.fox);
  }
  protected animate(before: State, state: State) {
    const last = state.last;
    if (!last || state.ply !== before.ply + 1) return false;
    const { from, to, taken } = last,
      piece = before.fox === from ? this.fox : this.geese[before.geese.indexOf(from)],
      a = pointAt(from),
      b = pointAt(to);
    if (!piece) return false;
    const high = taken !== null ? .97 : .26;
    this.tween(0, taken !== null ? 510 : 330, (p) => {
      const u = p * p * (3 - 2*p);
      piece.position.set(a.x + (b.x - a.x) * u, Math.sin(p * Math.PI) * high, a.z + (b.z - a.z) * u);
      if (p === 1) this.onContact();
    });
    // The goose jumped over is carried off the board.
    if (taken !== null) {
      const goose = this.geese[before.geese.indexOf(taken)],
        c = pointAt(taken);
      if (goose)
        this.tween(260, 520, (p) => {
          goose.position.set(c.x + p * 5.5 * Math.sign(c.x || 1), Math.sin(p * Math.PI) * 1.2, c.z);
          goose.scale.setScalar(.69 * (1 - p * 0.6));
          if (p === 1) {
            goose.visible = false;
            goose.scale.setScalar(.69);
          }
        });
    }
    return true;
  }
  protected mark(marks: Marks) {
    this.rings.forEach((ring, i) => {
      const p = pointAt(i);
      ring.position.set(p.x, 0.012, p.z);
      ring.visible = marks.targets.includes(i) || marks.movable.includes(i);
    });
    for (const [ring, point] of [
      [this.cursor, marks.cursor],
      [this.chosen, marks.selected],
    ] as [T.Mesh, number | null][]) {
      ring.visible = point !== null && point >= 0 && point < POINTS.length;
      if (ring.visible) ring.position.set(pointAt(point!).x, 0.02, pointAt(point!).z);
    }
  }
}
