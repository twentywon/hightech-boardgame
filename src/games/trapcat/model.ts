import * as T from "three";
import { unpack } from "../../engine/packed";
import { pictureUrl } from "../../engine/assets";
import { bakedPicture, readBaked, type BakedModel } from "../../engine/baked-model";

/**
 * The cat Blender sculpted (tools/blender/trapcat/cat.py, README.md there): `cat.glb` (the fur's shell wearing its
 * baked picture, the eyes, the whiskers; ~46k triangles) and its lighter copy `catl.glb` for where the processor
 * draws, the pictures `cat.webp` (the fur's colour and shade), `cat_n.webp` (its relief) and `cat_eye.webp` (the iris).
 * They ship beside the page and are fetched before the garden is laid (`TRAP_CAT_FILES`, config.ts `prepare`).
 */
const models = import.meta.glob<string>("../../assets/models/trapcat/*.glb", { query: "?separate", import: "default", eager: true }),
  pictures = import.meta.glob<string>("../../assets/models/trapcat/*.webp", { query: "?separate", import: "default", eager: true });
/** The cat's files by source path, for the preload. */
export const TRAP_CAT_FILES: Record<string, string> = { ...models, ...pictures };

const byName = (files: Record<string, string>, name: string) => Object.entries(files).find(([path]) => path.endsWith(`/${name}`))?.[1];
const read = new Map<string, BakedModel | null>();
/** The cat (`light`: the processor's copy), or null when there is none. */
export function catModel(light: boolean): BakedModel | null {
  const name = light ? "catl.glb" : "cat.glb";
  if (!read.has(name)) {
    const url = byName(models, name) ?? byName(models, "cat.glb");
    read.set(name, url ? readBaked(unpack(url)) : null);
  }
  return read.get(name)!;
}
/** One of the cat's pictures by name (`data` for its relief's raw numbers). */
export function catPicture(name: string, data = false): T.Texture {
  const url = byName(pictures, `${name}.webp`);
  return url ? bakedPicture(pictureUrl(url), data) : new T.Texture();
}
