import * as T from "three";
import { Miniature, litWall, paint, type Owner } from "../../engine/miniatures";

export const TABLE = 2.3;

export function lounge(scene: T.Scene, own: Owner) {
  litWall(scene, own, 4.5, -11, 40, "#495277", "#151933");
  const set = new Miniature(own);
  set.box("#702d48", 0, 4.28, -5.6, 3.8, 4, 0.9, 0.4);
  set.box("#141830", 0, TABLE - 0.27, 5.22, 9.6, 0.52, 18, 0.18);
  for (const side of [-1, 1]) {
    set.box("#17172c", side * 4.79, TABLE - 0.18, 1.2, 0.44, 0.41, 10.3, 0.16);
    set.rod("#d6a064", [side * 4.48, TABLE + 0.01, -3.72], [side * 4.48, TABLE + 0.01, 6.3], 0.026);
  }
  set.build(scene);

  const felt = paint(own, 256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, 80, 6, w / 2, 104, 168);
    g.addColorStop(0, "#28587d");
    g.addColorStop(1, "#131c36");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
  const cloth = new T.Mesh(own(new T.PlaneGeometry(9.36, 17.88)), own(new T.MeshLambertMaterial({ map: felt })));
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.set(0, TABLE + 0.002, 5.18);
  cloth.receiveShadow = true;
  scene.add(cloth);
}
