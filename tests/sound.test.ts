import { afterEach, expect, it, vi } from "vitest";
import { setAudio } from "../src/core/personal";
import { Sound } from "../src/engine/sound";

afterEach(() => {
  vi.unstubAllGlobals();
  setAudio("effects", true);
});

it("plays a short menu cue only on enabled selections, reusing the audio context", () => {
  const start = vi.fn(), stop = vi.fn();
  const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  const create = vi.fn(function () {
    return {
      currentTime: 0,
      resume: async () => {},
      createOscillator: () => ({ frequency: param, connect: vi.fn(), start, stop }),
      createGain: () => ({ gain: param, connect: vi.fn() }),
    };
  });
  vi.stubGlobal("AudioContext", create);
  const sound = new Sound();
  const unlock = vi.spyOn(sound, "unlock");
  setAudio("effects", false);
  sound.menuOpen();
  setAudio("effects", true);
  expect(create).not.toHaveBeenCalled();
  sound.menuOpen();
  expect(unlock).toHaveBeenCalledWith(false);
  expect(start).toHaveBeenCalledWith(0);
  const notes = start.mock.calls.length;
  expect(stop).toHaveBeenCalledTimes(notes);
  expect(Math.max(...stop.mock.calls.map(([time]) => time))).toBeLessThan(0.25);
  setAudio("effects", false);
  sound.menuOpen();
  setAudio("effects", true);
  expect(start).toHaveBeenCalledTimes(notes);
  sound.menuOpen();
  expect(start).toHaveBeenCalledTimes(2 * notes);
  expect(create).toHaveBeenCalledTimes(1);
});
