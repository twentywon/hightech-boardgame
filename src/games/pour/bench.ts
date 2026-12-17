import * as T from "three";
import { Miniature, litWall, type Owner } from "../../engine/miniatures";

/** An uncluttered worktop. The fine brass rings mark the vessels' resting positions. */
export function bench(scene: T.Scene, own: Owner, xs: number[]) {
  litWall(scene, own, 3.2, -5.7, 34, "#356378", "#152840");
  const m = new Miniature(own);
  m.box("#24364e", 0, -0.36, 0, 36, 0.68, 9, 0.14);
  m.box("#142038", 0, -1.7, 0, 36, 2.4, 8.6);
  for (const x of xs) {
    m.shape(new T.CylinderGeometry(1.36, 1.4, 0.06, 56), "#142337", x, -0.03, 0);
    m.ring("#d09d56", x, 0.01, 0, 1.34, 0.025, true);
  }
  m.build(scene);
}
