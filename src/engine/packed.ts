import { inflateSync } from "three/examples/jsm/libs/fflate.module.js";
import { fileBytes } from "./assets";

/** The ending of a packed GLB shipped as a file of its own (scripts/separate-files.mjs). */
export const PACKED_FILE = ".pglb";

/**
 * The bytes of a model, synchronously: an inlined one (`import.meta.glob(..., { query: "?inline" })`, a data URL) or
 * one shipped beside the page (`?separate`: a data URL in dev and in the one-file export, otherwise a file's path that
 * `preload` in assets.ts must have fetched first). The build packs every GLB losslessly (scripts/pack-glb.mjs, applied
 * in vite.config.ts): its bytes in four lanes, each kept as its difference from the one before, deflated, behind the
 * original length. Unpacked here with three's own fflate; a plain data URL or file is read as it is.
 */
export function unpack(url: string): Uint8Array {
  if (!url.startsWith("data:")) {
    const data = fileBytes(url);
    if (!data) throw new Error(`${url} was not preloaded`);
    return url.endsWith(PACKED_FILE) ? unpackBytes(data) : data;
  }
  const comma = url.indexOf(","),
    text = atob(url.slice(comma + 1)),
    data = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
  if (!url.startsWith("data:application/x-glb-packed")) return data;
  return unpackBytes(data);
}

/** The original bytes of packed ones (scripts/pack-glb.mjs). */
export function unpackBytes(data: Uint8Array): Uint8Array {
  const n = data[0] | (data[1] << 8) | (data[2] << 16) | (data[3] << 24),
    lanes = inflateSync(data.subarray(4)),
    m = lanes.length >> 2,
    out = new Uint8Array(n);
  for (let i = 1; i < lanes.length; i++) lanes[i] = (lanes[i] + lanes[i - 1]) & 255;
  for (let k = 0; k < 4; k++) {
    const base = k * m;
    for (let i = k, j = base; i < n; i += 4, j++) out[i] = lanes[j];
  }
  return out;
}
