import { describe, expect, test, vi } from "vitest";
import { newPin, PinAttempts } from "../src/net/pin";

describe("four digit invitations", () => {
  test("all four positions count, including zeroes, and the rate limit expires", () => {
    const random = vi.spyOn(crypto, "getRandomValues").mockImplementationOnce((array) => {
      (array as Uint16Array)[0] = 7;
      return array;
    });
    try {
      expect(newPin()).toBe("0007");
    } finally {
      random.mockRestore();
    }
    const tries = new PinAttempts();
    vi.useFakeTimers();
    try {
      for (let i = 0; i < 5; ++i) tries.fail("A");
      expect(tries.blocked("A")).toBe(true);
      expect(tries.blocked("B")).toBe(false);
      vi.advanceTimersByTime(30001);
      expect(tries.blocked("A")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
