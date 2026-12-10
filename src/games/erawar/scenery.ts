import * as T from "three";
import type { Own } from "../goldraid/paint";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";
import { capable } from "../../engine/scene-utils";
import { readSculpted, type Sculpted, type SculptedPart } from "./sculpted";

/**
 * 시대 전쟁's woods and each era's distance as Blender made them (tools/blender/erawar/units/woods.py and scenery.py,
 * README.md there).
 *
 * The woods (`trees.glb`): eight trees, each its wood on a bark tile (`bark<k>`), its leaf cards on one rendered sheet
 * of leaves with its cut-out (`leaves`), and its crown as a solid for the processor's draw, their shade baked into
 * their vertices; laid as instanced meshes, a few draws in all. The distance (`d<era>.glb`): an era's far places, one
 * picture each (`scen<era>`: its colour with its shade, relief, roughness and metal, and what glows at dusk), with where
 * its smoke rises, its sails turn and its lights blink.
 */
const files = import.meta.glob<string>("../../assets/models/erawar/scenery/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/erawar/scenery/tex/*.webp", { query: "?separate", import: "default", eager: true });
/** The scenery's files, by source path, for the preload (`ERA_WAR_FILES` in config.ts). */
export const SCENERY_FILES: Record<string, string> = { ...files, ...pictures };

/** Whether Blender's woods and distance are drawn, both or each (a dev page turns them off to compare). */
export const SCENERY = { on: true, woods: true, far: true };

const cache = new Map<string, Sculpted | null>();
/** One of the scenery's GLBs by name (`trees`, `d<era>`), or null when it is not there (or the scenery is off). */
export function sceneryModel(name: string): Sculpted | null {
  if (!SCENERY.on) return null;
  if (!cache.has(name)) {
    const url = Object.entries(files).find(([path]) => path.endsWith(`/${name}.glb`))?.[1];
    cache.set(name, url ? readSculpted(unpack(url)) : null);
  }
  return cache.get(name)!;
}

/** Whether an era's far places are there to be made (without reading them). */
export function hasFarPlaces(era: number) {
  return SCENERY.on && SCENERY.far && Object.keys(files).some((path) => path.endsWith(`/d${era}.glb`));
}

const images = new Map<string, HTMLImageElement>();
/** One of the scenery's pictures (sRGB; with `data` raw numbers, a relief's), or null when there is none. */
export function sceneryPicture(own: Own, name: string, data = false, repeat = false): T.Texture | null {
  const url = Object.entries(pictures).find(([path]) => path.endsWith(`/${name}.webp`))?.[1];
  if (!url) return null;
  const map = own(new T.Texture());
  map.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = T.RepeatWrapping;
  if (typeof Image === "undefined") return map;
  let image = images.get(name);
  if (!image) {
    image = new Image();
    image.src = pictureUrl(url);
    images.set(name, image);
  }
  map.image = image;
  if (image.complete && image.naturalWidth) map.needsUpdate = true;
  else image.addEventListener("load", () => (map.needsUpdate = true), { once: true });
  return map;
}

/** A part's shape: positions, normals, uvs and its baked colour (the shade, times a tint) in its vertices. */
export function sceneryGeometry(own: Own, p: SculptedPart, at?: [number, number, number]) {
  const g = new T.BufferGeometry(),
    position = at ? p.position.map((v, i) => v + at[i % 3]) : p.position;
  g.setAttribute("position", new T.BufferAttribute(position, 3));
  g.setAttribute("normal", new T.BufferAttribute(p.normal, 3));
  g.setAttribute("uv", new T.BufferAttribute(p.uv, 2));
  const c = p.colors?.[0],
    n = p.position.length / 3,
    rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = c ? c[i * 4 + k] / 255 : 1;
  g.setAttribute("color", new T.BufferAttribute(rgb, 3));
  g.setIndex(new T.BufferAttribute(p.index, 1));
  g.computeBoundingSphere();
  return own(g);
}

/**
 * A tree's paint swaying in the wind (`wind` the time): the whole tree leaning to and fro more toward its top, each
 * tree in its own time, and with `flutter` its leaves stirring; with `both` lit the same from either face (a leaf card
 * seen from behind is not turned dark).
 */
function swaying(m: T.Material, key: string, wind: { value: number }, flutter: boolean, both: boolean) {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 root = vec3(0.0);
      #endif
      float up = max(position.y, 0.0) / 6.0, bend = up * up;
      float phase = uWind * 1.1 + root.x * 0.37 + root.z * 0.23;
      transformed.x += (sin(phase) + 0.4 * sin(phase * 2.3)) * 0.12 * bend;
      transformed.z += cos(phase * 0.8) * 0.06 * bend;
      ${flutter ? "transformed += normal * sin(uWind * 3.1 + position.x * 5.0 + position.z * 4.0 + position.y * 3.0) * 0.025 * up;" : ""}`,
    );
    if (both) shader.fragmentShader = shader.fragmentShader.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;");
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export interface WoodSpot {
  x: number;
  z: number;
  /** Its height (m). */
  tall: number;
  /** Its kind: 0 spruce, 1 fir, 2 pine, 3, 4 oaks, 5 beech, 6 birch, 7 hazel. */
  kind: number;
  turn: number;
  /** Its leaves' tint (1 1 1 as the sheet painted them). */
  tint: T.Color;
}
/**
 * The woods: every tree at its spot, as instanced meshes (a kind's wood, its leaves). Without the lifelike look, its
 * crown solid instead of its cards. Null when Blender's trees are not there, and with the lifelike look where the
 * processor draws (no graphics card): cut-out cards over one another cost it dearest (even every fourth card over the
 * solid crown failed the phone's Wi-Fi test that passes without them), so there the field keeps its own woods.
 */
export function woods(own: Own, rich: boolean, spots: WoodSpot[]): { group: T.Group; wind: { value: number } } | null {
  const model = SCENERY.woods && !(rich && !capable()) ? sceneryModel("trees") : null;
  if (!model) return null;
  const extras = model.extras as { trees: string[]; tall: number[]; barks: string[]; barkOf: number[] },
    parts = new Map(model.parts.map((p) => [p.paint, p])),
    group = new T.Group(),
    wind = { value: 0 };
  const leaves = rich
    ? own(
        new T.MeshStandardMaterial({
          map: sceneryPicture(own, "leaves"),
          normalMap: sceneryPicture(own, "leaves_n", true),
          normalScale: new T.Vector2(0.55, -0.55),
          alphaTest: 0.45,
          side: T.DoubleSide,
          vertexColors: true,
          roughness: 0.9,
          shadowSide: T.DoubleSide,
        }),
      )
    : null;
  if (leaves) swaying(leaves, "erawar-leaves", wind, true, true);
  const crowns = own(new T.MeshLambertMaterial({ vertexColors: true })),
    barks = extras.barks.map((_, k) => {
      const map = sceneryPicture(own, `bark${k}`, false, true),
        relief = rich ? sceneryPicture(own, `bark${k}_n`, true, true) : null;
      return rich
        ? swaying(own(new T.MeshStandardMaterial({ map, normalMap: relief, normalScale: new T.Vector2(1, -1), vertexColors: true, roughness: 0.92 })), `erawar-bark${k}`, wind, false, false)
        : own(new T.MeshLambertMaterial({ map, vertexColors: true }));
    });
  const m4 = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  extras.trees.forEach((_, k) => {
    const mine = spots.filter((s) => s.kind === k);
    if (!mine.length) return;
    // Its wood, and its leaf cards (or, without the lifelike look, its crown as a solid): the leaves take its tint.
    const layers: [SculptedPart, T.Material, boolean][] = [
      [parts.get(`t${k}b`)!, barks[extras.barkOf[k]], false],
      leaves ? [parts.get(`t${k}l`)!, leaves, true] : [parts.get(`t${k}h`)!, crowns, true],
    ];
    for (const [p, material, tinted] of layers) {
      const mesh = new T.InstancedMesh(sceneryGeometry(own, p), material, mine.length);
      mine.forEach((s, i) => {
        const k2 = s.tall / extras.tall[k];
        mesh.setMatrixAt(i, m4.compose(new T.Vector3(s.x, 0, s.z), q.setFromAxisAngle(up, s.turn), new T.Vector3(k2, k2, k2)));
        mesh.setColorAt(i, tinted ? s.tint : WHITE);
      });
      mesh.castShadow = rich;
      mesh.receiveShadow = rich;
      mesh.computeBoundingSphere();
      group.add(own(mesh));
    }
  });
  return { group, wind };
}
const WHITE = new T.Color(1, 1, 1);

/** A tuft of grass as Blender drew it (three cards crossed, 1 m wide and tall), and its paint. Null when not there. */
export function grassTuft(own: Own): { geometry: T.BufferGeometry; material: T.Material } | null {
  const model = sceneryModel("trees"),
    p = model?.parts.find((q) => q.paint === "grass");
  if (!p) return null;
  const material = own(
    new T.MeshStandardMaterial({ color: new T.Color(0.78, 1, 0.6), map: sceneryPicture(own, "leaves"), alphaTest: 0.4, side: T.DoubleSide, vertexColors: true, roughness: 0.95 }),
  );
  // (Lit as the ground under it is, from straight up: a blade is not dark for facing away from the sun.)
  const geometry = sceneryGeometry(own, p),
    normal = geometry.getAttribute("normal") as T.BufferAttribute;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);
  return { geometry, material };
}

export interface FarPlaces {
  /** The era's far places, to be added to its distance. */
  group: T.Group;
  /** What turns about its own z (a windmill's sails). */
  turning: T.Object3D[];
  /** What blinks (a mast's red lights). */
  blinking: T.Object3D[];
  /** Where smoke rises: x, y, z, its size and colour. */
  smoke: [number, number, number, number, string][];
}
/** How bright what glows is, by era: the volcano's lava and the camp's embers, none, none, the city's lit windows. */
const GLOWS = [1.8, 0, 0, 1.1];
/**
 * An era's far places as Blender made them (scenery.py), with their picture (and, with a graphics card, its relief,
 * roughness and metal; with the lifelike look where the processor draws, the picture alone in a cheap paint; without
 * it, the colours in the vertices), what glows lit. Null when not there.
 */
export function farPlaces(own: Own, rich: boolean, era: number, smokeMap: T.Texture): FarPlaces | null {
  const model = SCENERY.far ? sceneryModel(`d${era}`) : null;
  if (!model) return null;
  const extras = model.extras as { smoke?: FarPlaces["smoke"]; beacons?: [number, number, number][]; sails?: [number, number, number]; glow?: boolean },
    name = `scen${era}`,
    glow = extras.glow ? sceneryPicture(own, `${name}_e`) : null,
    lit = { emissive: new T.Color(glow ? 0xffffff : 0x000000), emissiveMap: glow, emissiveIntensity: GLOWS[era] };
  let paint: T.Material;
  if (rich && !capable()) paint = own(new T.MeshLambertMaterial({ map: sceneryPicture(own, name), ...lit }));
  else if (rich) {
    const p = own(new T.MeshStandardMaterial({ map: sceneryPicture(own, name), roughness: 1, metalness: 1, ...lit })),
      relief = sceneryPicture(own, `${name}_n`, true),
      rm = sceneryPicture(own, `${name}_m`, true);
    if (relief) {
      p.normalMap = relief;
      p.normalScale = new T.Vector2(1, -1);
    }
    if (rm) p.roughnessMap = p.metalnessMap = rm;
    else p.metalness = 0;
    paint = p;
  } else paint = own(new T.MeshLambertMaterial({ vertexColors: true, ...lit }));
  const group = new T.Group(),
    turning: T.Object3D[] = [],
    blinking: T.Object3D[] = [];
  for (const p of model.parts) {
    const mesh = new T.Mesh(sceneryGeometry(own, p), paint);
    if (p.paint === "l6" && extras.sails) {
      const hub = new T.Group();
      hub.position.set(...extras.sails);
      hub.add(mesh);
      group.add(hub);
      turning.push(hub);
    } else group.add(mesh);
  }
  // The mast's lights: a red lamp with a glow round it, blinking.
  const lamp = own(new T.MeshBasicMaterial({ color: "#ff3a2a" })),
    halo = own(new T.SpriteMaterial({ map: smokeMap, color: "#ff4a30", blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })),
    ball = own(new T.SphereGeometry(0.22, 10, 8));
  for (const [x, y, z] of extras.beacons ?? []) {
    const b = new T.Group();
    b.position.set(x, y, z);
    b.add(new T.Mesh(ball, lamp));
    const s = new T.Sprite(halo);
    s.scale.setScalar(2.2);
    b.add(s);
    group.add(b);
    blinking.push(b);
  }
  return { group, turning, blinking, smoke: extras.smoke ?? [] };
}
