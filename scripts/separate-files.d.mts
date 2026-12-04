export const PACKED_EXT: string;
export function mimeOf(name: string): string;
export function dataUrl(mime: string, bytes: Uint8Array): string;
export function separateFile(file: string, raw: Uint8Array, srcRoot: string): { fileName: string; source: Buffer; mime: string };
