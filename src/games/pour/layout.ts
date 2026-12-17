import type { Spot, TableSubject } from "../table/view";

export const LITRE = 0.3;
export const vesselXs = (count: number) => (count === 4 ? [-4.5, -1.5, 1.5, 4.5] : [-3.4, 0, 3.4]);

export function pourSubject(aspect: number, count: number): TableSubject {
  const wide = count === 4 ? 1.15 : 0;
  return { half: (aspect < 1 ? 5.2 : 6.4) + wide, halfZ: 1.2, height: 8.2, lookY: 3.6, tilt: 0.3 };
}

// Allow for the rear wall appearing smaller in perspective. Capacity is fixed throughout a pour.
export const shelfHeight = (capacity: number) => Math.max(3.72, capacity * LITRE * 1.3 + 0.22);

/** Cover the whole glass with overlapping targets, including the base of a tall beaker. */
export function vesselSpots(xs: number[], caps: number[]): Spot[] {
  const r = xs.length === 4 ? 1.4 : 1.5;
  return xs.flatMap((x, point) => {
    const height = caps[point] * LITRE + 0.25;
    const count = Math.ceil(height / r);
    return Array.from({ length: count }, (_, i) => ({ x, y: (i + 0.5) * height / count, z: 0, r, point }));
  });
}
