import { expect, it } from "vitest";
import { centreLevel, depthAtLip, pourAngle } from "../src/games/pour/level";

it("starts spilling at the rim and tips farther as water leaves", () => {
  for (const height of [1.7, 3.4, 5]) {
    const radius = 0.88;
    let previous = 0;
    for (const portion of [0.99, 0.7, 0.51, 0.26, 0.12, 0.02]) {
      const depth = height * portion,
        angle = pourAngle(height, radius, depth);
      expect(angle).toBeGreaterThan(previous);
      expect(depthAtLip(height, radius, angle)).toBeCloseTo(depth, 3);
      const rim = centreLevel(height, radius, depth, angle) + radius * Math.tan(angle);
      expect(rim).toBeCloseTo(height, 2);
      expect(centreLevel(height, radius, depth, 0)).toBe(depth);
      previous = angle;
    }
  }
});
