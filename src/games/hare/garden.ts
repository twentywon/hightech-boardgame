import * as T from "three";
import { block } from "../../engine/scene-utils";
import { grain, grainUV } from "../../engine/grain";
import { LINKS, PLACES } from "./rules";

type Own = <R extends { dispose(): void }>(resource: R) => R;
/** How far apart the points are, and the size of the field inside the frame. */
export const STEP = 2.1,
  FIELD_W = 11.9,
  FIELD_D = 7.5,
  /** The top of a stepping stone, where the animals stand. */
  STONE_TOP = 0.07,
  /** The lawn's colour, which the view clears to where the garden beyond the table is left out. */
  LAWN = "#426e52";
/** Where a point of the board lies on the table. */
export const placeAt = (i: number) => ({ x: (PLACES[i].col - 2) * STEP, z: (PLACES[i].row - 1) * STEP });
/** A paw print (four toes and a pad), white on clear, for the marks a move leaves. */
export function pawPrint() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(32, 40, 13, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [x, y] of [
    [16, 22],
    [26, 14],
    [38, 14],
    [48, 22],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, 5.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/** A short-pile green playing surface. The paths follow the game's real links. */
function meadow() {
  const c = document.createElement("canvas");
  c.width = 1536;
  c.height = Math.round(c.width * FIELD_D / FIELD_W);
  const ctx = c.getContext("2d")!;
  const wash = ctx.createRadialGradient(c.width/2,c.height/2,0,c.width/2,c.height/2,c.width*.64);
  wash.addColorStop(0, "#84ad64");
  wash.addColorStop(1, "#467e52");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, c.width, c.height);
  let seed = 487;
  const random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296);
  for (const tint of ["#fcffd223", "#133a211c"]) {
    ctx.fillStyle = tint;
    for (let i = 0; i < 49000; i++) ctx.fillRect(random()*c.width, random()*c.height, 1.5, 3);
  }
  ctx.translate(c.width/2,c.height/2);
  ctx.scale(c.width/FIELD_W, c.height/FIELD_D);
  ctx.strokeStyle = "#fff3b980";
  ctx.lineWidth = .024;
  ctx.beginPath();
  ctx.roundRect(-FIELD_W/2+.19, -FIELD_D/2+.19, FIELD_W-.38, FIELD_D-.38, .23);
  ctx.stroke();
  ctx.beginPath();
  for (const [i,j] of LINKS) {
    const a = placeAt(i), b = placeAt(j);
    ctx.moveTo(a.x,a.z);
    ctx.lineTo(b.x,b.z);
  }
  ctx.strokeStyle = "#336542";
  ctx.lineWidth = .174;
  ctx.stroke();
  ctx.strokeStyle = "#f4eac1";
  ctx.lineWidth = .091;
  ctx.stroke();
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function garden(scene: T.Scene, own: Own) {
  const oak = own(new T.MeshStandardMaterial({ ...grain(own, "#b6703a", { repeat:1.6 }), roughness:.48 }));
  const board = new T.Mesh(own(grainUV(block(FIELD_W+.48,.34,FIELD_D+.48,.14),7)),oak);
  board.position.y = -.18;
  board.receiveShadow = board.castShadow = true;
  const felt = new T.Mesh(own(new T.PlaneGeometry(FIELD_W, FIELD_D).rotateX(-Math.PI/2)),
    own(new T.MeshStandardMaterial({map:own(meadow()),roughness:.94})));
  felt.receiveShadow = true;
  const table = new T.Mesh(own(new T.PlaneGeometry(80,80).rotateX(-Math.PI/2)),
    own(new T.MeshStandardMaterial(grain(own,"#73503a",{repeat:9,contrast:1.15}))));
  table.position.y = -.36;
  table.receiveShadow = true;
  scene.add(table,board,felt);
  const seat = own(new T.CylinderGeometry(.504,.54,STONE_TOP,48));
  const top = own(new T.CylinderGeometry(.451,.459,.018,48));
  const cream = own(new T.MeshStandardMaterial({color:"#f3deae",roughness:.72}));
  const dark = own(new T.MeshStandardMaterial({color:"#614524",roughness:.68}));
  PLACES.forEach((_, i) => {
    const p = placeAt(i);
    const edge = new T.Mesh(seat,dark), dot = new T.Mesh(top,cream);
    edge.position.set(p.x,STONE_TOP/2-.01,p.z);
    dot.position.set(p.x,STONE_TOP-.009,p.z);
    edge.castShadow = edge.receiveShadow = dot.receiveShadow = true;
    scene.add(edge,dot);
  });
}
