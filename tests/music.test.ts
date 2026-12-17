import { afterEach, expect, it, vi } from "vitest";
import { attachLobbyMusic } from "../src/engine/music";

afterEach(() => vi.unstubAllGlobals());

it("keeps one track in the visible collection and never starts it at a table", () => {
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
  const sync = attachLobbyMusic(() => lobby);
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
