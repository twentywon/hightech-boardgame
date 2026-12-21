import { describe, expect, test, vi } from "vitest";
import * as T from "three";
import { MOST_PIXELS, capped, zoomable } from "../src/engine/zoom";

/** A stand-in for a WebGL renderer, as three's own keeps its size and density (setPixelRatio sets the size again). */
function fake() {
  const r = {
    w: 0,
    h: 0,
    ratio: 1,
    allocations: [] as number[],
    domElement: { style: { width: "", height: "" } },
    setDrawingBufferSize(w: number, h: number, ratio: number) {
      r.ratio = ratio;
      r.w = w;
      r.h = h;
      r.allocations.push(w * h * ratio ** 2);
    },
    setSize(w: number, h: number, style = true) {
      r.setDrawingBufferSize(w, h, r.ratio);
      if (style) Object.assign(r.domElement.style, { width: w + "px", height: h + "px" });
    },
    setPixelRatio(value: number) {
      r.ratio = value;
      (r as unknown as T.WebGLRenderer).setSize(r.w, r.h, false);
    },
    getPixelRatio: () => r.ratio,
    getSize: (v: { x: number; y: number; set?: unknown }) => Object.assign(v, { x: r.w, y: r.h }),
  };
  return r;
}

describe("a table's drawing buffer", () => {
  test("a tablet's large screen at twice the density is drawn a little less dense, a phone's not at all", () => {
    const tablet = fake();
    capped(tablet as unknown as T.WebGLRenderer);
    tablet.setPixelRatio(2);
    tablet.setSize(1280, 800);
    expect(tablet.ratio).toBeLessThan(2);
    expect(tablet.w * tablet.h * tablet.ratio ** 2).toBeLessThanOrEqual(MOST_PIXELS + 1);
    const phone = fake();
    capped(phone as unknown as T.WebGLRenderer);
    phone.setPixelRatio(2);
    phone.setSize(915, 412);
    expect(phone.ratio).toBe(2);
    // Made smaller again, the tablet's canvas gets back the density it asked for; never below one.
    tablet.setSize(800, 500);
    expect(tablet.ratio).toBe(2);
    tablet.setSize(4000, 3000);
    expect(tablet.ratio).toBe(1);
  });

  test("resizing a high-density canvas never allocates the uncapped buffer first", () => {
    const renderer = fake();
    capped(renderer as unknown as T.WebGLRenderer);
    renderer.setPixelRatio(2);
    renderer.setSize(1800, 1200);
    expect(renderer.domElement.style).toEqual({ width: "1800px", height: "1200px" });
    renderer.setPixelRatio(3);
    renderer.setSize(900, 400, false);
    expect(renderer.domElement.style).toEqual({ width: "1800px", height: "1200px" });
    expect(renderer.ratio).toBe(3);
    expect(Math.max(...renderer.allocations)).toBeLessThanOrEqual(MOST_PIXELS + 1);
    // The old and new sizes each need one allocation, the unchanged effective density needs none.
    expect(renderer.allocations.filter(Boolean)).toHaveLength(2);
  });
});

test("pinch uses the first finger's current position and releases the table when disposed", () => {
  const handlers = new Map<string, (e: unknown) => void>();
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("window", { addEventListener: (name: string, cb: (e: unknown) => void) => handlers.set(name, cb) });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal("PointerEvent", class {});
  const table = () => {
    const canvas = {
      isConnected: true, dataset: {}, addEventListener: vi.fn(), removeEventListener: vi.fn(),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 300 }),
      hasPointerCapture: () => false, dispatchEvent: vi.fn(),
    };
    const renderer = zoomable({
      ...fake(), domElement: canvas, getRenderTarget: () => null, dispose: vi.fn(), render: vi.fn(),
    } as unknown as T.WebGLRenderer);
    const camera = new T.PerspectiveCamera(60, 4 / 3);
    renderer.render(new T.Scene(), camera);
    const touch = (type: string, id: number, x: number) => {
      const stop = vi.fn();
      handlers.get(type)!({ isTrusted: true, pointerType: "touch", target: canvas,
        pointerId: id, clientX: x, clientY: 150, stopImmediatePropagation: stop });
      return stop;
    };
    return { renderer, camera, touch };
  };
  try {
    const a = table();
    a.touch("pointerdown", 1, 50);
    expect(a.touch("pointermove", 1, 100)).not.toHaveBeenCalled();
    a.touch("pointerdown", 2, 200);
    a.touch("pointermove", 2, 300);
    frames.shift()!(0);
    expect(a.camera.view!.width / a.camera.view!.fullWidth).toBeCloseTo(0.5);
    a.renderer.dispose();
    const b = table();
    expect(b.touch("pointerdown", 1, 50)).not.toHaveBeenCalled();
    expect(b.touch("pointermove", 1, 60)).not.toHaveBeenCalled();
    b.renderer.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
