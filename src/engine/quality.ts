/** Limit high-DPI rendering on devices with little memory or few CPU cores. */
export function autoQuality(): "high" | "low" {
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  return (deviceMemory ?? 8) <= 4 || (hardwareConcurrency || 8) <= 4 ? "low" : "high";
}

/** Watch the browser's next repaint after a draw, not the interval between
 * moves. Sparse board redraws, a single slow decode or a background tab
 * shouldn't lower the resolution. Each table starts from its own budget. */
export class FrameBudget {
  private frames = 0;
  private slow = 0;
  private steps = 0;
  private pending = false;

  sample(ms: number) {
    if (this.steps >= 2) return;
    if (ms <= 0 || ms > 250) {
      this.slow = this.frames = 0;
      return;
    }
    if (ms > 38) this.slow++;
    if (++this.frames < 36) return;
    this.pending = this.slow >= 24;
    this.slow = this.frames = 0;
  }

  /** Change only before the next real frame, never clear a static board. */
  nextRatio(current: number) {
    if (!this.pending || current <= 1) return current;
    this.steps++;
    this.pending = false;
    return Math.max(1, current * .73);
  }
}
