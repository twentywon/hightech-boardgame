import * as T from "three";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";
import { bakedPicture, readBaked, type BakedModel } from "../../engine/baked-model";

/**
 * The soft toys Blender sewed (tools/blender/claw/toys.py, README.md there): for each kind `toy<k>.glb` (its body, its
 * limbs each in its own frame hanging from its joint, its buttons) and the lighter copy `toyl<k>.glb` for where the
 * processor draws, and the pictures `toy<k>.webp` (the fabric's colour and shade, its felt and embroidery) and
 * `toy<k>_n.webp` (the pile's relief). They ship beside the page and are fetched before the machine is built
 * (`CLAW_FILES`, config.ts `prepare`).
 */
const models = import.meta.glob<string>("../../assets/models/claw/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/claw/*.webp", { query: "?separate", import: "default", eager: true });
/** The toys' files by source path, for the preload. */
export const CLAW_FILES: Record<string, string> = { ...models, ...pictures };

/** Only fetch the mesh and textures used to render each toy. */
export function clawFiles(rich: boolean) {
  const files = Object.entries(CLAW_FILES).filter(([path]) =>
    path.endsWith(".glb") ? /\/toyl\d+\.glb$/.test(path) !== rich : rich || !path.endsWith("_n.webp"),
  );
  return files.map(([, url]) => url);
}

const byName = (files: Record<string, string>, name: string) => Object.entries(files).find(([path]) => path.endsWith(`/${name}`))?.[1];
const read = new Map<string, BakedModel | null>();
/** A kind of toy (`light`: the processor's copy), or null when there is none. */
export function toyModel(kind: number, light: boolean): BakedModel | null {
  const name = light ? `toyl${kind}.glb` : `toy${kind}.glb`;
  if (!read.has(name)) {
    const url = byName(models, name) ?? byName(models, `toy${kind}.glb`);
    read.set(name, url ? readBaked(unpack(url)) : null);
  }
  return read.get(name)!;
}
/** A kind's picture (`relief`: its normal map, raw numbers). */
export function toyPicture(kind: number, relief = false): T.Texture {
  const url = byName(pictures, relief ? `toy${kind}_n.webp` : `toy${kind}.webp`);
  return url ? bakedPicture(pictureUrl(url), relief) : new T.Texture();
}
