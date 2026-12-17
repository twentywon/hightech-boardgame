/** Limit high-DPI rendering on devices with little memory or few CPU cores. */
export function autoQuality(): "high" | "low" {
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return (deviceMemory ?? 8) <= 4 || (hardwareConcurrency || 8) <= 4 ? "low" : "high";
}
