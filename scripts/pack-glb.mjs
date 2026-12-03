// Packs a GLB for inlining, losslessly: the bytes are split into four lanes (every fourth byte together, so the
// floats' exponents and the indices' high bytes line up), each byte is kept as its difference from the one before,
// and the whole is deflated. `src/engine/packed.ts` (`unpack`) undoes it at load. vite.config.ts applies it to every
// `*.glb?inline` import, so a new model is packed with no further step.
import { deflateRawSync } from "node:zlib";

export const PACKED_MIME = "application/x-glb-packed";

/** The packed bytes: the original length (4 bytes, little-endian), then the deflated lanes. */
export function packGlb(raw) {
  const n = raw.length,
    m = Math.ceil(n / 4),
    lanes = new Uint8Array(m * 4);
  for (let i = 0; i < n; i++) lanes[(i & 3) * m + (i >> 2)] = raw[i];
  for (let i = lanes.length - 1; i > 0; i--) lanes[i] = (lanes[i] - lanes[i - 1]) & 255;
  const body = deflateRawSync(lanes, { level: 9 }),
    out = Buffer.alloc(4 + body.length);
  out.writeUInt32LE(n, 0);
  body.copy(out, 4);
  return out;
}
