import { expect, test, vi } from "vitest";
import * as T from "three";
import { realism } from "../src/engine/scene-utils";
import { place } from "../src/engine/lifelike";

test("the table frees the reflection targets, including cached lighting, on close", () => {
  const renderer = { dispose: vi.fn(), shadowMap: {} } as unknown as T.WebGLRenderer;
  const scene = new T.Scene();
  const room = new T.WebGLCubeRenderTarget(16), sky = new T.WebGLCubeRenderTarget(16);
  const roomClosed = vi.spyOn(room, "dispose"), skyClosed = vi.spyOn(sky, "dispose");
  vi.stubGlobal("document", { documentElement: { dataset: { capture: "1" } } });
  vi.spyOn(T.PMREMGenerator.prototype, "fromScene").mockReturnValue(room);
  const hdr = vi.spyOn(T.PMREMGenerator.prototype, "fromEquirectangular").mockReturnValue(sky);
  try {
    realism(renderer, scene);
    expect(scene.environment).toBe(room.texture);
    expect(place(renderer, scene, "sky", 1, { background: true })).toBe(sky.texture);
    place(renderer, scene, "sky", 0.5);
    expect(scene.environment).toBe(sky.texture);
    expect(scene.background).toBe(sky.texture);
    expect(hdr).toHaveBeenCalledTimes(1);
    renderer.dispose();
    expect(roomClosed).toHaveBeenCalledTimes(1);
    expect(skyClosed).toHaveBeenCalledTimes(1);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
