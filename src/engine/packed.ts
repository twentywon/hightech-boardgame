import { inflateSync } from "three/examples/jsm/libs/fflate.module.js";

/**
 * The bytes of an inlined model (`import.meta.glob(..., { query: "?inline" })`), synchronously. The build packs every
 * GLB losslessly (scripts/pack-glb.mjs, applied in vite.config.ts): its bytes in four lanes, each kept as its
 * difference from the one before, deflated, behind the original length. Unpacked here with three's own fflate; a plain
 * data URL is read as it is.
 */
export function unpack(url: string): Uint8Array {
  const comma = url.indexOf(","),
    text = atob(url.slice(comma + 1)),
    data = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) data[i] = text.charCodeAt(i);
  if (!url.startsWith("data:application/x-glb-packed")) return data;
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
