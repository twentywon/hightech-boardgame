// Integrate vertical columns across a circular section. A clipped cylinder
// loses volume at the foot when tilted, so a centre-height approximation spills early.
const strips = Array.from({ length: 40 }, (_, i) => {
  const x = (i + 0.5) / 20 - 1;
  return { x, w: Math.sqrt(1 - x * x) };
});
const area = strips.reduce((total, s) => total + s.w, 0);

export function depthAtLip(height: number, radius: number, tilt: number) {
  const slope = radius * Math.tan(tilt);
  let total = 0;
  for (const { x, w } of strips) total += w * Math.max(0, height - (1 - x) * slope);
  return total / area;
}
export function pourAngle(height: number, radius: number, depth: number) {
  let lo = 0,
    hi = Math.PI / 2 - 0.001;
  for (let i = 0; i < 15; i++) {
    const mid = (lo + hi) / 2;
    if (depthAtLip(height, radius, mid) > depth) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export function centreLevel(height: number, radius: number, depth: number, tilt: number) {
  if (!tilt) return depth;
  const slope = radius * Math.tan(tilt);
  let lo = -slope,
    hi = height + slope;
  for (let i = 0; i < 17; i++) {
    const mid = (lo + hi) / 2;
    let total = 0;
    for (const { x, w } of strips) total += w * Math.min(height, Math.max(0, mid + x * slope));
    if (total / area < depth) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
