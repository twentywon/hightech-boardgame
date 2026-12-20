import * as T from "three";
import { grain, grainUV } from "../../engine/grain";
import animals from "./animals.json" with { type: "json" };

type Own = <R extends { dispose(): void }>(resource: R) => R;

// The icon renderer uses the same rounded cutting patterns and ink stencils.
function profile(points: number[][]) {
  const shape = new T.Shape();
  points.forEach(([x, y], i) => {
    const next = points[(i + 1) % points.length];
    const mid = [(x + next[0]) / 200, (y + next[1]) / 200];
    if (!i) shape.moveTo(mid[0], mid[1]);
    else shape.quadraticCurveTo(x / 100, y / 100, mid[0], mid[1]);
  });
  const [x, y] = points[0];
  shape.quadraticCurveTo(x / 100, y / 100, (x + points[1][0]) / 200, (y + points[1][1]) / 200);
  return shape;
}

/** A lacquered wooden cutout on a turned base. Copies share their meshes and materials. */
export function animalPiece(own: Own, kind: keyof typeof animals) {
  const data = animals[kind];
  const token = new T.Group(), figure = new T.Group();
  const wood = (tone: string) => own(new T.MeshStandardMaterial({
    ...grain(own, "#" + tone, { contrast: 1.55, rich: false }), roughness: .42,
  }));
  const body = wood(data.wood), rim = wood(data.rim);
  function layer(geometry: T.BufferGeometry, material: T.Material, y: number) {
    const mesh = new T.Mesh(own(grainUV(geometry, 1.2)), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.y = y;
    token.add(mesh);
  }
  layer(new T.LatheGeometry([[0,0],[.346,0],[.392,.032],[.395,.085],[.365,.12],[0,.12]]
    .map(([x,y]) => new T.Vector2(x,y)), 40), rim, 0);
  layer(new T.CylinderGeometry(.332,.354,.043,40), body, .136);
  const cut = new T.ExtrudeGeometry(profile(data.shape), {
    depth:.26, bevelSegments:3, bevelThickness:.034, bevelSize:.022, curveSegments:5,
  }).translate(0,0,-.13);
  const piece = new T.Mesh(own(grainUV(cut, 1.35, 1)), body);
  piece.castShadow = piece.receiveShadow = true;
  figure.add(piece);
  const markings = new T.Group();
  for (const [i, layer] of data.print.entries()) {
    const [color, points] = layer as [string, number[][]];
    const paint = own(new T.MeshStandardMaterial({ color: "#" + color, roughness:.5 }));
    const patch = new T.Mesh(own(new T.ShapeGeometry(profile(points), 5)), paint);
    patch.position.z = .165 + i * .001;
    markings.add(patch);
  }
  const [x, y] = data.eye;
  const eye = new T.Mesh(own(new T.SphereGeometry(.041, 16, 10)), own(new T.MeshStandardMaterial({ color:0x1f1511, roughness:.25 })));
  eye.scale.z = .46;
  eye.position.set(x / 100, y / 100, .174);
  markings.add(eye);
  const reverse = markings.clone();
  reverse.scale.z = -1;
  figure.add(markings, reverse);
  figure.rotation.x = -.32;
  figure.position.set(0,.144,.085);
  token.add(figure);
  return token;
}
