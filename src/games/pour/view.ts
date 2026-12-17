import { Miniature } from "../../engine/miniatures";
import { centreLevel, pourAngle } from "./level";
import { observatory } from "./observatory";
import * as T from "three";
import type { Marks } from "../points/view";
import { TableView, ringMesh, type Spot, type TableSubject } from "../table/view";
import { goalText, holding, vesselsOf, type State } from "./rules";

export const POUR_COLORS: [string, string] = ["#2f8fd0", "#b9b3a4"];
/** Where the beakers stand (three, or four on the harder stages), how wide they are, and how tall a litre makes them. */
export const vesselXs = (count: number) => (count === 4 ? [-4.5, -1.5, 1.5, 4.5] : [-3.4, 0, 3.4]);
const RADIUS = 0.95,
  INNER = RADIUS * 0.93,
  LITRE = 0.3,
  FLOOR = 0.07;
/** How a beaker is held: where its foot is, how far it is tipped toward its spout, and how far it is turned round. */
interface Pose {
  x: number;
  y: number;
  tilt: number;
  turn: number;
}
/**
 * A laboratory bench: three plain beakers without marks, the liquid in them,
 * a card before each with what it holds, and a board with the goal. A pour is
 * shown as it is made: the beaker is lifted, turned so that its spout faces
 * the other, tipped until the liquid reaches the lip, and set back. The
 * liquid stays level however the beaker is held: it is the beaker's inside,
 * cut off by a level plane, with its surface laid on that plane.
 */
export class PourView extends TableView<State> {
  private beakers: T.Group[] = [];
  /** The parts of a beaker that are as tall as it is, and those that sit at its top. */
  private walls: T.Object3D[][] = [];
  private tops: T.Object3D[] = [];
  private bubbles: T.Mesh[][] = [];
  private liquids: T.Mesh[] = [];
  private surfaces: T.Group[] = [];
  /** For each beaker: the level its liquid is cut at, and its floor and its top, which bound the surface. */
  private cuts: { level: T.Plane; floor: T.Plane; top: T.Plane }[] = [];
  /** The stream that falls from the spout in a curve, its paint, and what it makes where it lands: a ring spreading on the water and drops thrown up. */
  private stream: T.Mesh;
  private ripples: T.Mesh[] = [];
  private drops: T.Mesh[] = [];
  private cards: { canvas: HTMLCanvasElement; texture: T.CanvasTexture; said: string }[] = [];
  private slate: { canvas: HTMLCanvasElement; texture: T.CanvasTexture; said: string };
  private chosen: T.Mesh;
  private aims: T.Mesh[] = [];
  private cursor: T.Mesh;
  private arrow = new T.Group();
  /** The liquids' paint, which glows a moment when the goal is met. */
  private waters: T.MeshPhysicalMaterial[] = [];
  private xs: number[];
  onKnock: ((kind: "disc" | "cushion" | "pocket", strength: number) => void) | null = null;
  constructor(host: HTMLElement, quality: "high" | "low", variant = "1") {
    super(host, quality, "#12142f");
    const XS = (this.xs = vesselXs(vesselsOf(Number(variant) || 1)));
    // The liquid is cut level by a plane of its own in each beaker.
    this.renderer.localClippingEnabled = true;
    this.scene.add(new T.HemisphereLight("#dbeaff", "#8e89bd", 1.32));
    const sun = new T.DirectionalLight("#fff3d8", 2.1);
    sun.position.set(-5, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -10;
    sun.shadow.camera.right = sun.shadow.camera.top = 10;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 6;
    this.own(sun.shadow);
    this.scene.add(sun);
    const flat = (mesh: T.Mesh) => {
        mesh.castShadow = false;
        return mesh;
      },
      steel = this.standard({ color: "#e6a457", roughness: .32, metalness: .33 });
    observatory(this.scene, r=>this.own(r), XS);
    const sign = (w: number, h: number, px: number, py: number) => {
      const canvas = document.createElement("canvas");
      canvas.width = px;
      canvas.height = py;
      const texture = this.own(new T.CanvasTexture(canvas));
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = 4;
      const mesh = new T.Mesh(this.own(new T.PlaneGeometry(w, h)), this.own(new T.MeshBasicMaterial({ map: texture })));
      this.scene.add(mesh);
      return { canvas, texture, said: "", mesh };
    };
    // A beaker: a straight wall of glass with a gleam down it, a thick rolled lip with one spout (to its right), a flat bottom.
    const wall = this.own(new T.CylinderGeometry(RADIUS, RADIUS, 1, 48, 1, true)),
      inside = this.own(new T.CylinderGeometry(INNER, INNER, 1, 48)),
      lip = this.own(new T.TorusGeometry(RADIUS * 1.03, 0.07, 10, 48)),
      spout = this.own(new T.ConeGeometry(0.21, 0.36, 14)),
      bottom = this.own(new T.CylinderGeometry(RADIUS, RADIUS, FLOOR, 48)),
      disc = this.own(new T.CircleGeometry(INNER, 48)),
      gleam = this.own(new T.PlaneGeometry(0.16, 1)),
      glass = this.own(new T.MeshPhysicalMaterial({ color: "#87beed", transparent: true, opacity: 0.13, roughness: 0.03, side: T.DoubleSide, depthWrite: false })),
      thick = this.own(new T.MeshPhysicalMaterial({ color: "#f1b960", metalness:.31, clearcoat:.85, roughness:.19 })),
      shine = this.own(new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42, depthWrite: false })),
      own = <X extends { dispose(): void }>(r: X) => this.own(r);
    XS.forEach((x) => {
      const cut = { level: new T.Plane(new T.Vector3(0, -1, 0), 0), floor: new T.Plane(new T.Vector3(0, 1, 0), 0), top: new T.Plane(new T.Vector3(0, -1, 0), 0) },
        beaker = new T.Group(),
        vessel = new T.Mesh(wall, glass),
        water = this.own(new T.MeshPhysicalMaterial({ color: "#06b8cf", emissive:"#025882", clearcoat: 0.78, transparent: true, opacity: 0.83, roughness: 0.07, clippingPlanes: [cut.level] })),
        fill = new T.Mesh(inside, water),
        streak = new T.Mesh(gleam, shine),
        streak2 = new T.Mesh(gleam, shine),
        rim = new T.Group(),
        ring = new T.Mesh(lip, thick),
        beak = new T.Mesh(spout, thick),
        base = new T.Mesh(bottom, thick),
        surface = new T.Group(),
        skin = new T.Mesh(disc, this.own(new T.MeshPhysicalMaterial({ color: "#74ffe6", emissive:"#20898c", transparent: true, opacity: 0.92, roughness: 0.05, side: T.DoubleSide, clippingPlanes: [cut.floor, cut.top] })));
      ring.rotation.x = Math.PI / 2;
      beak.rotation.z = -1.9;
      beak.position.x = RADIUS + 0.13;
      rim.add(ring, beak);
      base.position.y = FLOOR / 2;
      streak.position.set(-RADIUS * 0.5, 0, RADIUS * 0.87);
      streak2.position.set(RADIUS * 0.62, 0, RADIUS * 0.79);
      streak2.scale.x = 0.45;
      vessel.renderOrder = 3;
      streak.renderOrder = streak2.renderOrder = 4;
      fill.renderOrder = 1;
      skin.renderOrder = 2;
      skin.rotation.x = -Math.PI / 2;
      // A bright meniscus and a second fine line at the inside of the glass.
      const lipLight = this.own(new T.MeshBasicMaterial({
        color: "#d3ffff", transparent: true, opacity: 0.83, depthWrite: false,
        side: T.DoubleSide, clippingPlanes: [cut.floor, cut.top],
      }));
      const edge = new T.Mesh(this.own(new T.RingGeometry(INNER - 0.039, INNER, 64)), lipLight);
      edge.rotation.x = -Math.PI / 2;
      edge.position.y = 0.006;
      edge.renderOrder = 3;
      surface.add(skin, edge);
      fill.castShadow = true;
      beaker.add(fill, base, vessel, streak, streak2, rim);
      const brace = new Miniature(own);
      brace.ring("#c79354",0,.1,0,RADIUS,.066,true);
      brace.ring("#ffdf8e",0,.2,0,RADIUS,.019,true);
      brace.build(beaker);
      brace.ring("#e9b866",0,-.143,0,RADIUS,.023,true);
      for(let n=0;n<12;n++) {
        const a=n*Math.PI/6;
        brace.shape(new T.OctahedronGeometry(.059),"#72faed", Math.cos(a)*.956,-.135,Math.sin(a)*.956,true);
      }
      brace.build(rim);
      const bubble = own(new T.SphereGeometry(1,8,6));
      const foam = own(new T.MeshBasicMaterial({color:"#caffff",transparent:true,opacity:.67,depthWrite:false}));
      this.bubbles.push(Array.from({length:17},()=>{
        const dot = new T.Mesh(bubble,foam);
        dot.renderOrder=2;
        beaker.add(dot);
        return dot;
      }));
      this.beakers.push(beaker);
      this.walls.push([vessel, fill, streak, streak2]);
      this.tops.push(rim);
      this.liquids.push(fill);
      this.waters.push(water);
      this.surfaces.push(surface);
      this.cuts.push(cut);
      this.scene.add(beaker, surface);
      // The card stands in a little holder before the beaker.
      const card = sign(1.9, 1.0, 304, 160);
      card.mesh.position.set(x, 0.56, 1.95);
      card.mesh.rotation.x = -0.35;
      this.add(new T.BoxGeometry(2.0, 0.13, 0.39), steel, x, 0.05, 2.02);
      this.cards.push(card);
    });
    // What runs from one beaker into the other while it is poured: a stream bent by its fall (laid anew each frame),
    // a ring that spreads where it strikes the water, and drops thrown up there.
    const streamPaint = this.own(new T.MeshPhysicalMaterial({ color: "#24e8ff", emissive: "#007eae", clearcoat: 0.75, transparent: true, opacity: 0.82, roughness: 0.08 }));
    this.stream = new T.Mesh(new T.BufferGeometry(), streamPaint);
    this.stream.visible = false;
    this.stream.renderOrder = 4;
    this.scene.add(this.stream);
    const ringShape = this.own(new T.RingGeometry(0.7, 1, 32).rotateX(-Math.PI / 2)),
      drop = this.own(new T.SphereGeometry(0.045, 8, 6));
    for (let i = 0; i < 3; i++) {
      const ripple = new T.Mesh(ringShape, this.own(new T.MeshBasicMaterial({ color: "#d8f0ff", transparent: true, opacity: 0, depthWrite: false })));
      ripple.visible = false;
      ripple.renderOrder = 5;
      this.ripples.push(ripple);
      this.scene.add(ripple);
    }
    for (let i = 0; i < 14; i++) {
      const bead = new T.Mesh(drop, streamPaint);
      bead.visible = false;
      this.drops.push(bead);
      this.scene.add(bead);
    }
    const slate = sign(9, 1.1, 1152, 140);
    slate.mesh.position.set(0, 8.0, -3.2);
    flat(this.add(new T.BoxGeometry(9.3, 1.4, 0.08), steel, 0, 8.0, -3.3));
    this.slate = slate;
    this.chosen = ringMesh(own, RADIUS * 1.12, RADIUS * 1.32, "#f0a020");
    this.cursor = ringMesh(own, RADIUS * 1.12, RADIUS * 1.32, "#3f8cff");
    for (let i = 1; i < XS.length; i++) this.aims.push(ringMesh(own, RADIUS * 1.12, RADIUS * 1.32, "#3fa66b"));
    // The arrow of a hint: it stands over the beaker that is to be poured into, pointing down into it.
    const gold = this.own(new T.MeshBasicMaterial({ color: "#f0a020", depthTest: false, transparent: true, opacity: 0.96, side: T.DoubleSide })),
      tip = new T.Mesh(this.own(new T.ShapeGeometry(new T.Shape([new T.Vector2(0, 0), new T.Vector2(-0.5, 0.66), new T.Vector2(0.5, 0.66)]))), gold),
      shaft = new T.Mesh(this.own(new T.PlaneGeometry(0.32, 1.0)), gold);
    shaft.position.y = 1.14;
    shaft.renderOrder = tip.renderOrder = 9;
    this.arrow.add(shaft, tip);
    this.arrow.visible = false;
    this.scene.add(this.chosen, this.cursor, ...this.aims, this.arrow);
    this.begin();
  }
  protected subject(aspect: number): TableSubject {
    const wide = this.xs.length === 4 ? 1.15 : 0;
    return { half: (aspect < 1 ? 5.2 : 6.4) + wide, halfZ: 1.2, height: 8.2, lookY: 3.6, tilt: 0.3 };
  }
  protected spots(): Spot[] {
    const state = this.state;
    return state ? this.xs.map((x, i) => ({ x, y: (state.caps[i] * LITRE) / 2, z: 0, r: this.xs.length === 4 ? 1.4 : 1.5, point: i })) : [];
  }
  dispose() {
    this.stream.geometry.dispose();
    super.dispose();
  }
  private write(sign: { canvas: HTMLCanvasElement; texture: T.CanvasTexture; said: string }, text: string, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    if (sign.said === text) return;
    sign.said = text;
    paint(sign.canvas.getContext("2d")!, sign.canvas.width, sign.canvas.height);
    sign.texture.needsUpdate = true;
  }
  /** Lays the beakers out with so much in each (fractions while a pour is shown); a beaker stands in its place unless `held` says otherwise. */
  private fill(state: State, amounts: number[], held?: { beaker: number; pose: Pose }) {
    // Once solved, the cards of the vessels that hold the goal turn green and the board is ticked.
    const won = state.winner === 0 && amounts === state.amounts ? (holding(state.amounts, state.goal) ?? []) : [];
    this.xs.forEach((x, i) => {
      const tall = state.caps[i] * LITRE + 0.25,
        deep = amounts[i] * LITRE,
        pose = held?.beaker === i ? held.pose : { x, y: 0, tilt: 0, turn: 0 },
        beaker = this.beakers[i];
      beaker.position.set(pose.x, pose.y, 0);
      beaker.rotation.set(0, pose.turn, -pose.tilt);
      for (const part of this.walls[i]) {
        part.scale.y = tall;
        part.position.y = tall / 2;
      }
      this.liquids[i].scale.y = tall - FLOOR;
      this.liquids[i].position.y = FLOOR + (tall - FLOOR) / 2;
      this.tops[i].position.y = tall;
      // Which way the beaker's own "up" points now, and the point on its axis that the liquid's surface passes through.
      const up = new T.Vector3(Math.sin(pose.tilt) * Math.cos(pose.turn), Math.cos(pose.tilt), -Math.sin(pose.tilt) * Math.sin(pose.turn)),
        height = centreLevel(tall-FLOOR,INNER,deep,pose.tilt),
        foot = new T.Vector3(pose.x, pose.y, 0),
        middle = foot.clone().addScaledVector(up, FLOOR + height),
        wet = amounts[i] > 0.001,
        { level, floor, top } = this.cuts[i];
      this.liquids[i].visible = this.surfaces[i].visible = wet;
      // The liquid is the inside of the beaker below a level plane; its surface lies on that plane, as wide as the tipped beaker cuts it.
      level.constant = middle.y;
      this.bubbles[i].forEach((dot,k) => {
        const phase = (k*.618+Math.max(0,deep)*.19+pose.tilt*.33)%1;
        const a = k*2.41, r = .32+(k%4)*.135;
        const dx=r*Math.sin(a), col=Math.min(tall-FLOOR,height+dx*Math.tan(pose.tilt));
        dot.visible=wet && col>.16;
        dot.position.set(dx,FLOOR+.04+phase*(col-.08),Math.cos(a)*r);
        dot.scale.setScalar((.018+.014*(k%3))*Math.sin(phase*Math.PI));
      });
      floor.normal.copy(up);
      floor.constant = -up.dot(foot) - FLOOR;
      top.normal.copy(up).negate();
      top.constant = up.dot(foot) + tall - 0.02;
      this.surfaces[i].position.copy(middle);
      this.surfaces[i].rotation.set(0, pose.turn, 0);
      this.surfaces[i].scale.x = 1 / Math.max(.0001, Math.cos(pose.tilt));
      const now = Math.round(amounts[i]);
      const good = won.includes(i);
      this.write(this.cards[i], `${now}/${state.caps[i]}${good ? "!" : ""}`, (ctx, w, h) => {
        ctx.fillStyle = good ? "#15584d" : "#11233d";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = good ? "#88fad2" : "#d29d57";
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        // The amount large, the size of the vessel small beside it; both are made to fit the card whatever the numbers.
        const big = String(now),
          small = `/ ${state.caps[i]}리터`,
          room = w - 36;
        let size = 104;
        const widths = () => {
          ctx.font = `800 ${size}px "Helvetica Neue", Arial, sans-serif`;
          const a = ctx.measureText(big).width;
          ctx.font = `700 ${Math.round(size * 0.42)}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
          return [a, ctx.measureText(small).width];
        };
        let [a, b] = widths();
        while (a + 12 + b > room && size > 40) {
          size -= 4;
          [a, b] = widths();
        }
        const left = (w - (a + 12 + b)) / 2;
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = good ? "#adffcf" : "#79fff1";
        ctx.font = `800 ${size}px "Helvetica Neue", Arial, sans-serif`;
        ctx.fillText(big, left, h * 0.54);
        ctx.fillStyle = "#fff3d8";
        ctx.font = `700 ${Math.round(size * 0.42)}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
        ctx.fillText(small, left + a + 12, h * 0.6);
      });
    });
    const ticked = won.length > 0;
    this.write(this.slate, `${goalText(state)}${ticked ? "!" : ""}`, (ctx, w, h) => {
      // The goal hangs over the observatory bench.
      ctx.fillStyle = "#162540";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#facd89";
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.fillStyle = "#fff5d5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      // The longest goal must fit the slate as well as the shortest (with room for the tick once it is met).
      const room = w - 60 - (ticked ? 150 : 0);
      let size = 64;
      do ctx.font = `700 ${size}px "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif`;
      while (ctx.measureText(`목표: ${goalText(state)}`).width > room && (size -= 3) > 30);
      ctx.fillText(`목표: ${goalText(state)}`, w / 2 - (ticked ? 60 : 0), h / 2 + 4);
      if (ticked) {
        // Met: a tick in red marker at the end of the line, as a teacher would mark it.
        const end = w / 2 - 60 + ctx.measureText(`목표: ${goalText(state)}`).width / 2 + 40;
        ctx.strokeStyle = "#66ffe4";
        ctx.lineWidth = 12;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(end, h * 0.5);
        ctx.lineTo(end + 26, h * 0.78);
        ctx.lineTo(end + 80, h * 0.16);
        ctx.stroke();
      }
    });
  }
  protected place(state: State) {
    this.stream.visible = false;
    for (const ripple of this.ripples) ripple.visible = false;
    for (const bead of this.drops) bead.visible = false;
    for (const water of this.waters) water.emissive.set("#025882");
    this.fill(state, state.amounts);
  }
  /** Lays the stream from the spout to where it strikes: it leaves the lip level and bends down as it falls, `thick` its width. */
  private bend(from: T.Vector3, to: T.Vector3, thick: number, wobble: number) {
    const points: T.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const s = k / 10;
      points.push(new T.Vector3(from.x + (to.x - from.x) * s + Math.sin(s * 9 + wobble) * 0.012 * s, from.y - (from.y - to.y) * s * s, Math.cos(s * 7 + wobble) * 0.01 * s));
    }
    this.stream.geometry.dispose();
    // The jet narrows as it accelerates. Keep its centre on the ballistic curve.
    const curve = new T.CatmullRomCurve3(points), tube = new T.TubeGeometry(curve, 22, 1, 8);
    const vertices = tube.attributes.position, v = new T.Vector3();
    for (let i = 0; i <= 22; i++) {
      const f = i / 22, at = curve.getPointAt(f),
        radius = Math.max(0.012, thick * (1.32 - 0.54 * f + 0.055 * Math.cos(23 * f - wobble)));
      for (let j = i * 9; j < i * 9 + 9; j++) {
        v.fromBufferAttribute(vertices, j).sub(at).multiplyScalar(radius).add(at);
        vertices.setXYZ(j, v.x, v.y, v.z);
      }
    }
    this.stream.geometry = tube;
  }
  protected animate(before: State, state: State) {
    const last = state.last;
    if (!last || state.ply !== before.ply + 1) return false;
    const XS = this.xs,
      { from, to } = last,
      way = Math.sign(XS[to] - XS[from]),
      tall = state.caps[from] * LITRE + 0.25,
      over = state.caps[to] * LITRE + 0.25,
      // A beaker carried past others is lifted clear of the tallest between.
      between = XS.flatMap((_, k) => ((k - from) * (k - to) < 0 ? [state.caps[k] * LITRE + 0.25] : [])),
      clearance = between.length ? Math.max(...between) + 0.2 : 0,
      smooth = (p: number) => p * p * (3 - 2 * p),
      span = (p: number, a: number, b: number) => smooth(Math.max(0, Math.min(1, (p - a) / (b - a)))),
      ms = 1450 + Math.min(650, Math.abs(state.amounts[to] - before.amounts[to]) * 110),
      landing = new T.Vector3(),
      spout = new T.Vector3();
    let heard = false;
    // Lifted, carried over (turned round when the other stands to its left, so that the spout leads), tipped until
    // the liquid reaches the lip, held there while it runs in a curve into the other, then carried back and set down.
    this.tween(0, ms, (p) => {
      const up = span(p, 0, 0.12) * (1 - span(p, 0.9, 1)),
        across = span(p, 0.06, 0.3) * (1 - span(p, 0.78, 0.94)),
        pouring = Math.max(0, Math.min(1, (p - 0.3) / 0.48)),
        amounts = before.amounts.map((v, i) => v + (state.amounts[i] - v) * smooth(pouring)),
        // Just far enough for the level liquid to reach the lip: more as the beaker empties.
        need = pourAngle(tall-FLOOR, INNER, amounts[from]*LITRE),
        tilt = across * need,
        turn = way < 0 ? Math.PI * across : 0,
        // Where the tipped beaker carries its spout, from its foot.
        reach = Math.cos(turn) * (RADIUS * Math.cos(tilt) + tall * Math.sin(tilt)),
        rise = tall * Math.cos(tilt) - RADIUS * Math.sin(tilt),
        x = XS[from] + (XS[to] - way * RADIUS * 0.4 - reach - XS[from]) * across,
        y = Math.max(over + 0.5 - rise, clearance + RADIUS * Math.sin(tilt), 0.6) * up;
      this.fill(state, amounts, { beaker: from, pose: { x, y, tilt, turn } });
      const running = pouring > .006 && pouring < .995,
        flow = Math.sqrt(Math.sin(Math.PI * pouring)),
        now = p * ms,
        level = FLOOR + amounts[to] * LITRE;
      this.stream.visible = running;
      spout.set(x + reach + way * 0.08, y + rise, 0);
      landing.set(XS[to] - way * 0.22, level, 0);
      if (running) {
        // The front of the jet falls first. The trailing end detaches from the lip as the jug returns.
        const head = span(pouring,0,.125), tail = span(pouring,.865,1);
        const point = (u:number) => new T.Vector3(T.MathUtils.lerp(spout.x,landing.x,u),T.MathUtils.lerp(spout.y,landing.y,u*u),0);
        this.bend(point(tail), point(head), .136*flow, now/68);
        if (!heard) {
          heard = true;
          this.onContact();
        }
      }
      // The last ripples travel on after the stream breaks.
      const energy = span(p, 0.3, 0.4) * (1 - span(p, 0.72, 0.98));
      this.surfaces[to].rotation.z = 0.092 * energy * Math.sin(now / 54);
      // Air drawn in by the stream rises through the receiving vessel.
      this.bubbles[to].forEach((dot,k)=>{
        const t=(now/790+k*.57)%1;
        dot.position.y=FLOOR+.04+t*Math.max(0,level-FLOOR-.08);
        dot.position.x+=.08*Math.sin(k+now/43);
        dot.scale.multiplyScalar(1+.52*energy);
      });
      // Rings spread on the water where it strikes, and drops leap up and fall back.
      this.ripples.forEach((ripple, k) => {
        const phase = (now / 460 + k / this.ripples.length) % 1;
        ripple.visible = energy > 0;
        ripple.position.set(landing.x + way * 0.18 * phase, level + 0.024, 0);
        ripple.scale.setScalar(0.12 + phase * 0.62);
        (ripple.material as T.MeshBasicMaterial).opacity = 0.86 * (1 - phase) * energy;
      });
      this.drops.forEach((bead, k) => {
        const phase = (now / 380 + k / this.drops.length) % 1,
          a = (k / this.drops.length) * Math.PI * 2 + 0.6,
          far = (.16 + (k % 4) * .11) * phase;
        bead.scale.set(0.84, 1.05 + Math.abs(phase - 0.5) * 1.6, 0.84);
        bead.visible = running && flow > 0.35 && amounts[to] > 0.2;
        bead.position.set(landing.x + Math.cos(a) * far, level + 4 * phase * (1 - phase) * (.18 + (k % 4) * .088), Math.sin(a) * far);
      });
    });
    if (state.winner === 0 && before.winner === null) {
      // Solved: the water that meets the goal glows a moment and a chime rings.
      const glowing = (holding(state.amounts, state.goal) ?? []).map((i) => this.waters[i]);
      let rang = false;
      this.tween(ms, 900, (p) => {
        if (!rang) {
          rang = true;
          this.onKnock?.("pocket", 1);
        }
        for (const water of glowing) water.emissive.setRGB(0.12, 0.32, 0.5).multiplyScalar(Math.sin(Math.PI * p));
      });
    }
    return true;
  }
  protected mark(marks: Marks) {
    const XS = this.xs,
      put = (ring: T.Mesh, point: number | null | undefined) => {
        ring.visible = point !== null && point !== undefined && point >= 0 && point < XS.length;
        if (ring.visible) ring.position.set(XS[point!], 0.012, 0);
      };
    put(this.chosen, marks.selected);
    put(this.cursor, marks.cursor);
    this.aims.forEach((ring, i) => put(ring, marks.targets[i]));
    const hint = marks.hint,
      state = this.state;
    this.arrow.visible = !!hint && !!state;
    if (hint && state) this.arrow.position.set(XS[hint.to], state.caps[hint.to] * LITRE + 0.7, 0.4);
  }
}
