import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { games } from "../src/core/catalog";
import { idOf } from "../src/net/route";
import { aiStats, dailyGame, equipBadge, medals, profileBadge, progress, recordFinish, recordPlay } from "../src/core/progress";
import { badgeIcon, finalScore, setEntryMode, trackEnd, trackLevel, trackSetup, trackStart } from "../src/ui/progress";

let saved: Map<string, string>;
beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key),
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it("starts one play per real table, including rematches, and only counts its first final outcome", () => {
  const main = {} as HTMLElement;
  vi.stubGlobal("document", { documentElement: { dataset: {} }, querySelector: () => main });
  setEntryMode("gomoku", "ai");
  trackStart(main, "gomoku");
  trackLevel("hard");
  trackEnd("win");
  trackEnd("lose");
  trackStart(main, "gomoku");
  trackLevel("hard");
  trackEnd("draw");
  setEntryMode("gomoku", "local");
  trackStart(main, "gomoku");
  trackEnd("win");
  setEntryMode("gomoku", "net");
  trackStart(main, "gomoku");
  trackEnd("lose");
  trackStart(main, "gomoku"); // Leaving the last play unfinished cannot change win rates.
  expect(progress().rows.gomoku).toMatchObject({ plays: 5, finished: 4 });
  const rows = Object.values(progress().rows);
  expect(aiStats(rows, "hard")).toEqual({ wins: 1, total: 2, percent: 50 });
  expect(aiStats(rows, "normal").total).toBe(0);
  expect(saved.has("wtg.online.results.v1")).toBe(false);
});

it("captures actual difficulty when starting, but drops it when a new game switches to local or online", () => {
  const main = {} as HTMLElement;
  const dataset: Record<string, string> = { game: "chess" };
  vi.stubGlobal("document", { documentElement: { dataset }, querySelector: () => main });
  let mode = "ai", level = "normal";
  const panel = Object.assign(new EventTarget(), {
    querySelector: (q: string) => ({ value: q.includes("mode-select") ? mode : level }),
  }) as unknown as HTMLElement;
  setEntryMode("chess", "ai", panel);
  level = "easy";
  panel.dispatchEvent(new Event("click"));
  trackStart(main, "chess");
  trackEnd("win");
  level = "hard";
  for (mode of ["local", "ai", "net"]) {
    trackSetup(panel);
    trackStart(main, "chess");
    trackEnd("draw");
  }
  dataset.capture = "1";
  trackStart(main, "chess");
  expect(progress().rows.chess.plays).toBe(4);
  expect(progress().rows.chess.ai).toEqual({ easy: { win: 1, draw: 0, lose: 0 }, hard: { win: 0, draw: 1, lose: 0 } });
});

it("keeps only the best finished score and does not store transient state", () => {
  for (const score of [0, 80, 32]) {
    recordPlay("2048");
    recordFinish("2048", "lose", undefined, score);
  }
  expect(progress().rows["2048"]).toEqual({ plays: 3, finished: 3, best: 80, ai: {} });
  expect(finalScore("2048", { score: 96 }, [], 0)).toBe(96);
  expect(finalScore("bowling", {}, ["154점", "176점"], "local")).toBe(176);
  expect(finalScore("bowling", {}, ["154점", "176점"], 0)).toBe(154);
  expect(finalScore("soccer", {}, ["청팀 2골", "홍팀 3골"], 1)).toBe(3);
  expect(finalScore("claw-machine", { prizes: [1, 2] }, [], 0)).toBe(2);
  expect(finalScore("darts", {}, ["남은 423점"], 0)).toBeUndefined();
  expect(finalScore("go", {}, ["33집", "39.5집"], 1)).toBe(39.5);
  expect(finalScore("mini-golf", {}, ["24타", "29타"], "local")).toBe(24);
  expect(finalScore("checkers", {}, ["남은 말 10개"], 0)).toBeUndefined();
});

it("uses the local calendar and stamps the challenge at most once per day", () => {
  const today = new Date(2026, 11, 21, 23, 59);
  expect(dailyGame(today)).toEqual({ day: "2026-12-21", id: "tic-tac-toe", solve: false });
  for (let i = 0; i < 18; i++) {
    const daily = dailyGame(new Date(2026, 11, 21 + i));
    expect(games.some(g => idOf(g.en) === daily.id && g.available)).toBe(true);
  }
  recordPlay("chess");
  recordFinish("chess", "win", "normal", undefined, today);
  expect(progress().days).toBe(0);
  for (let i = 0; i < 2; i++) {
    recordPlay("tic-tac-toe");
    recordFinish("tic-tac-toe", "lose", "easy", undefined, today);
  }
  expect(progress().days).toBe(1);
  const next = new Date(2026, 11, 23, 0, 1);
  const { id, solve } = dailyGame(next);
  expect(solve).toBe(true);
  recordPlay(id);
  recordFinish(id, "lose", undefined, undefined, next);
  expect(progress().days).toBe(1);
  recordPlay(id);
  recordFinish(id, "win", undefined, undefined, next);
  expect(progress().days).toBe(2);
});

it("unlocks medals from completed records, validates profile selection and rejects unknown badge markup", () => {
  recordPlay("chess");
  equipBadge("star");
  expect(profileBadge()).toBe("");
  recordFinish("chess", "win", "hard");
  equipBadge("star");
  expect(profileBadge()).toBe("star");
  equipBadge("crown");
  expect(profileBadge()).toBe("star");
  for (const m of medals(progress())) expect(badgeIcon(m.id)).toContain("<svg");
  for (const id of ["<x>", "__proto__", "constructor", "star' onclick"]) expect(badgeIcon(id)).toBe("");
  equipBadge("");
  expect(profileBadge()).toBe("");
  saved.set("wtg.progress.v1", JSON.stringify({ version: 1, rows: { bad: {}, chess: { plays: -1 } }, badge: "cup" }));
  expect(profileBadge()).toBe("");
  expect(Object.keys(progress().rows)).toEqual([]);
});

it("stores vibration separately from sound and supports disabled storage for this session", async () => {
  const prefs = await import("../src/core/personal");
  prefs.setVibration(false);
  prefs.setAudio("effects", false);
  vi.resetModules();
  const again = await import("../src/core/personal");
  expect(again.vibrationOn()).toBe(false);
  expect(again.audioOn("music")).toBe(true);
  const blocked = () => { throw new Error("no storage"); };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  const session = await import("../src/core/progress");
  session.recordPlay("2048");
  session.recordFinish("2048", "lose", undefined, 128);
  expect(session.progress().rows["2048"].best).toBe(128);
});
