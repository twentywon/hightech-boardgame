import { vibrationOn } from "../core/personal";

type Strength = "light" | "medium" | "heavy";
declare global {
  interface Window {
    wtgHaptic?: { tap: (strength: Strength) => void };
  }
}

const ms = { light: 9, medium: 17, heavy: 28 };
let last = -Infinity;

/** One tactile impact per action, even if e.g. a pin strike makes ten contacts. */
export function impact(strength: Strength = "light") {
  if (typeof window === "undefined" || !vibrationOn() || document.hidden ||
      document.documentElement.dataset.capture === "1") return;
  const now = performance.now();
  if (now - last < 140) return;
  last = now;
  try {
    // Android's native response honours the OS setting and needs no vibration permission.
    if (window.wtgHaptic) window.wtgHaptic.tap(strength);
    else navigator.vibrate?.(ms[strength]);
  } catch { /* Devices may deny vibration, e.g. in embedded browsers. */ }
}
