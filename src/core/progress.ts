import { aiLevels, type AILevel } from "./ai";
import { games } from "./catalog";
import type { Outcome, Score } from "./personal";
import { idOf } from "../net/route";

export interface GameRecord {
  plays: number;
  finished: number;
  best?: number;
  ai: Partial<Record<AILevel, Score>>;
}
interface Progress {
  version: 1;
  rows: Record<string, GameRecord>;
  days: number;
  lastDay: string;
  badge: string;
}

const key = "wtg.progress.v1";
const ids = new Set(games.map(g => idOf(g.en)));
const count = (n: number) => Number.isSafeInteger(n) && n > 0 ? n : 0;
// A go score may include half a point for compensation.
const validScore = (score: unknown): score is number => typeof score === "number" && Number.isSafeInteger(score * 2);
export const betterScore = (game: string, a: number, b: number) => game === "mini-golf" ? Math.min(a, b) : Math.max(a, b);
const empty = (): Progress => ({ version: 1, rows: Object.create(null), days: 0, lastDay: "", badge: "" });
const emptyRecord = (): GameRecord => ({ plays: 0, finished: 0, ai: {} });
let pending: Progress | undefined;

/** Only aggregate totals and the last stamp are kept. No boards, moves or room data. */
export function progress(): Progress {
  if (pending) return pending;
  const next = empty();
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null") as Progress | null;
    if (!data || data.version !== 1) return next;
    next.days = count(data.days);
    if (typeof data.lastDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data.lastDay)) next.lastDay = data.lastDay;
    for (const [id, raw] of Object.entries(data.rows || {})) {
      if (!ids.has(id) || !count(raw?.plays)) continue;
      const row = emptyRecord();
      row.plays = raw.plays;
      row.finished = Math.min(row.plays, count(raw.finished));
      if (validScore(raw.best)) row.best = raw.best;
      for (const level of aiLevels) {
        const r = raw.ai?.[level];
        if (r) row.ai[level] = { win: count(r.win), lose: count(r.lose), draw: count(r.draw) };
      }
      next.rows[id] = row;
    }
    if (medals(next).some(m => m.id === data.badge && m.earned)) next.badge = data.badge;
  } catch { /* The current session also works in browsers with storage disabled. */ }
  return next;
}
function save(data: Progress) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    pending = undefined;
  } catch { pending = data; }
}

export function recordPlay(id: string) {
  if (!ids.has(id)) return;
  const data = progress();
  (data.rows[id] ??= emptyRecord()).plays++;
  save(data);
}

/** A finished local match counts on the device, never as an individual's AI win. */
export function recordFinish(id: string, outcome: Outcome, ai?: AILevel, score?: number, now = new Date()) {
  const data = progress();
  const row = data.rows[id];
  if (!row || row.finished >= row.plays) return;
  row.finished++;
  if (ai) (row.ai[ai] ??= { win: 0, draw: 0, lose: 0 })[outcome]++;
  if (validScore(score)) row.best = row.best === undefined ? score : betterScore(id, row.best, score);
  const today = dailyGame(now);
  if (id === today.id && today.day > data.lastDay && (!today.solve || outcome === "win")) {
    data.days++;
    data.lastDay = today.day;
  }
  save(data);
}

export function aiStats(rows: GameRecord[], level: AILevel) {
  let wins = 0, total = 0;
  for (const row of rows) {
    const r = row.ai[level];
    if (!r) continue;
    wins += r.win;
    total += r.win + r.draw + r.lose;
  }
  return { wins, total, percent: total ? Math.round(wins / total * 100) : undefined };
}

// Short rounds available offline. A puzzle needs a solution, a match needs a final result.
const challenges = [
  "tic-tac-toe", "whack-a-mole", "water-pouring", "four-in-a-row", "fishing", "tower-of-hanoi",
  "hex", "meat-grill", "river-crossing", "nim", "claw-machine", "queens-on-the-board",
  "dots-and-boxes", "snake", "knight-tour", "mancala", "brick-breaker", "lights-on",
];
const puzzleGoals = new Set(["water-pouring", "tower-of-hanoi", "river-crossing", "queens-on-the-board", "knight-tour", "lights-on"]);
export function dailyGame(date = new Date()) {
  const stamp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const index = ((stamp.getTime() / 86400000) % challenges.length + challenges.length) % challenges.length;
  return {
    id: challenges[index],
    solve: puzzleGoals.has(challenges[index]),
    day: stamp.toISOString().slice(0, 10),
  };
}

export function medals(data: Progress) {
  const rows = Object.values(data.rows);
  const finished = rows.reduce((sum, r) => sum + r.finished, 0);
  const variety = rows.filter(r => r.finished).length;
  const aiWins = aiLevels.reduce((sum, level) => sum + aiStats(rows, level).wins, 0);
  const medal = (id: string, name: string, goal: string, value: number, target: number) =>
    ({ id, name, goal, value: Math.min(value, target), target, earned: value >= target });
  return [
    medal("star", "첫걸음", "한 판 끝내기", finished, 1),
    medal("sun", "오늘의 주인공", "오늘의 도전 완료", data.days, 1),
    medal("knight", "승부사", "AI 대전에서 첫 승", aiWins, 1),
    medal("compass", "탐험가", "게임 5종 끝내기", variety, 5),
    medal("crown", "전략가", "어려움 AI에 3승", aiStats(rows, "hard").wins, 3),
    medal("cup", "단골 선수", "30판 끝내기", finished, 30),
  ];
}

export const profileBadge = () => progress().badge;
export function equipBadge(id: string) {
  const data = progress();
  if (id && !medals(data).some(m => m.id === id && m.earned)) return;
  data.badge = id;
  save(data);
}
