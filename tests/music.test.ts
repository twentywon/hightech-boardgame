import { afterEach, expect, it, vi } from "vitest";
import { games } from "../src/core/catalog";
import { attachMusic, musicFor } from "../src/engine/music";

afterEach(() => vi.unstubAllGlobals());

it("starts once per gesture, pauses between screens and resumes the active track", () => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const win = new EventTarget();
  const audio = {
    loop: false, paused: true,
    play: vi.fn(async () => { audio.paused = false; }),
    pause: () => { audio.paused = true; },
  };
  const create = vi.fn(function () { return audio; });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("Audio", create);
  let lobby = false;
  const listener = vi.spyOn(doc, "addEventListener");
  const sync = attachMusic(() => lobby ? "lounge" : null);
  const click = listener.mock.calls.find(([name]) => name === "click")![1] as EventListener;
  sync();
  click({ isTrusted: true } as Event);
  expect(create).not.toHaveBeenCalled();
  lobby = true;
  sync();
  sync();
  expect(audio.loop).toBe(true);
  expect(audio.play).toHaveBeenCalledTimes(1);
  doc.hidden = true;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(audio.paused).toBe(true);
  lobby = false;
  doc.hidden = false;
  doc.dispatchEvent(new Event("visibilitychange"));
  expect(audio.paused).toBe(true);
  lobby = true;
  sync();
  expect(audio.paused).toBe(false);
  win.dispatchEvent(new Event("pagehide"));
  expect(audio.paused).toBe(true);
  win.dispatchEvent(new Event("pageshow"));
  expect(audio.paused).toBe(false);
  expect(create).toHaveBeenCalledTimes(1);
});

it("chooses scores across the catalogue with priority for traditional games", () => {
  const styles = games.map(g => musicFor(g.en.toLowerCase().replaceAll(" ", "-")));
  expect(new Set(styles)).toEqual(new Set(["east", "board", "cards", "dice", "puzzle", "arcade", "sports"]));
  for (const [name, style] of Object.entries({
    오목: "east", 윷놀이: "east", 투호: "east", "마작 솔리테어": "east", 체스: "board", "인디언 포커": "cards",
    "요트 다이스": "dice", 구슬치기: "puzzle", "고기 굽기": "arcade", 배드민턴: "sports",
    에어하키: "sports", 농구: "sports", 평면축구: "sports", 중력축구: "sports", 낚시: "sports",
  })) expect(styles[games.findIndex(g => g.name === name)]).toBe(style);
});

it("tries to play lobby music on launch and follows the saved toggle", async () => {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const audio = { loop: false, paused: true, play: vi.fn(async () => { audio.paused = false; }),
    pause: () => { audio.paused = true; } };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("Audio", function () { return audio; });
  const { setAudio } = await import("../src/core/personal");
  attachMusic(() => "lounge");
  expect(audio.play).toHaveBeenCalledTimes(1);
  setAudio("music", false);
  expect(audio.paused).toBe(true);
  setAudio("music", true);
  expect(audio.play).toHaveBeenCalledTimes(2);
});
