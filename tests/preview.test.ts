import { expect, test } from "vitest";
import { games } from "../src/core/catalog";
import { playerCount } from "../src/ui/preview";
import { drawMove } from "../src/ui/preview-moves";

test("player indicators include solo, pass-and-play and larger rooms", () => {
  for (const game of games) {
    const label = playerCount(game.en.toLowerCase().replaceAll(" ", "-"), game.players);
    if (game.players === "1인용") expect(label).toBe("1인");
    else expect(label).toMatch(/^1~[246]인$/);
  }
  expect(playerCount("gomoku", "2인용")).toBe("1~2인");
  expect(playerCount("world-tour", "2인용")).toBe("1~4인");
  expect(playerCount("soccer", "2인용")).toBe("1~6인");
  expect(playerCount("gravity-soccer", "2인용")).toBe("1~4인");
  expect(playerCount("continent-conquest", "2인용")).toBe("1~6인");
});

test("every title draws distinct frames with balanced canvas state and finite coordinates", () => {
  for (const game of games) {
    const id = game.en.toLowerCase().replaceAll(" ", "-");
    let depth = 0;
    const frames = new Set<string>();
    const calls: string[] = [];
    const ctx = new Proxy({}, {
      get: (_, method: string) => (...args: unknown[]) => {
        if (method === "save") depth++;
        if (method === "restore") depth--;
        if (args.some(x => typeof x === "number" && !Number.isFinite(x))) throw Error(id + " invalid " + method);
        calls.push(method, args.join());
        if (method === "createRadialGradient") return { addColorStop() {} };
      },
    }) as CanvasRenderingContext2D;
    for (let i = 0; i <= 36; i++) {
      calls.length = 0;
      drawMove(id, ctx, {} as HTMLImageElement, i/36);
      expect(depth, id).toBe(0);
      if (calls.length) frames.add(calls.join());
    }
    expect(frames.size, id).toBeGreaterThan(6);
  }
});
