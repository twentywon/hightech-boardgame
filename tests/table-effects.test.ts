import { afterEach, describe, expect, test, vi } from "vitest";
import { vibrationOn, setVibration } from "../src/core/personal";
import { impact } from "../src/engine/haptics";
import { openingFor } from "../src/ui/menu-motion";

test("game opening motifs are tied to their catalogue genre with table-specific exceptions", () => {
  expect(openingFor("gomoku")).toBe("gomoku");
  expect(openingFor("battleship")).toBe("battleship");
  expect(openingFor("bowling")).toBe("bowling");
  expect(openingFor("chess")).toBe("stones");
  expect(openingFor("yut-nori")).toBe("sticks");
  expect(openingFor("one-card")).toBe("cards");
  expect(openingFor("yacht-dice")).toBe("yacht");
  expect(openingFor("continent-conquest")).toBe("dice");
  expect(openingFor("soccer")).toBe("sprint");
  expect(openingFor("whack-a-mole")).toBe("coins");
  expect(openingFor("2048")).toBe("tiles");
});

describe("table haptics", () => {
  let clock = 0;
  function device() {
    clock += 1000;
    const tap = vi.fn(), vibrate = vi.fn(), dataset = { capture: "" };
    vi.stubGlobal("window", { wtgHaptic: { tap } });
    vi.stubGlobal("document", { hidden: false, documentElement: { dataset } });
    vi.stubGlobal("navigator", { vibrate });
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    return { tap, vibrate, dataset };
  }
  afterEach(() => {
    setVibration(true);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  test("a burst of impacts gives one native tap and respects the player switch", () => {
    const { tap, vibrate } = device();
    impact("heavy");
    clock += 30;
    impact("light");
    expect(tap).toHaveBeenCalledExactlyOnceWith("heavy");
    expect(vibrate).not.toHaveBeenCalled();
    setVibration(false);
    expect(vibrationOn()).toBe(false);
    clock += 600;
    impact();
    expect(tap).toHaveBeenCalledTimes(1);
    setVibration(true);
    impact();
    expect(tap).toHaveBeenLastCalledWith("light");
  });
  test("browser fallback tolerates unavailable APIs and skips background frames and captures", () => {
    const { vibrate, dataset } = device();
    vi.stubGlobal("window", {});
    dataset.capture = "1";
    impact();
    dataset.capture = "";
    vi.stubGlobal("document", { hidden: true });
    impact();
    expect(vibrate).not.toHaveBeenCalled();
    vi.stubGlobal("document", { hidden: false, documentElement: { dataset } });
    vibrate.mockImplementation(() => { throw new Error("Unavailable"); });
    expect(() => impact("medium")).not.toThrow();
    expect(vibrate).toHaveBeenCalledExactlyOnceWith(17);
    clock += 600;
    vi.stubGlobal("navigator", {});
    expect(() => impact()).not.toThrow();
  });
});
