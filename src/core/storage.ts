import {
  difficulties,
  normalizeAI,
  type AIOptions,
  type Difficulty,
} from "./ai";
export type Mode = "local" | "ai";
/** One device profile. Keep the same name key when updating an older installation. */
const NAME_KEY = "wtg.name.v1";
let sessionName = "", nameUnsaved = false;
export function getPlayerName(): string {
  // Reads may still work when writes fail (for example, a full storage quota).
  if (!nameUnsaved) {
    try {
      sessionName = [...(localStorage.getItem(NAME_KEY) ?? "").trim()].slice(0, 12).join("");
    } catch { /* Use the last known name. */ }
  }
  return sessionName;
}
export function setPlayerName(name: string) {
  sessionName = [...name.trim()].slice(0, 12).join("");
  try {
    localStorage.setItem(NAME_KEY, sessionName);
    nameUnsaved = false;
  } catch {
    nameUnsaved = true;
  }
}
export function getAIOptions(key = "wtg.ai.v1"): AIOptions {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    return normalizeAI(data?.version === 1 ? data : null);
  } catch {
    return normalizeAI(null);
  }
}
export function setAIOptions(options: AIOptions, key = "wtg.ai.v1"): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ version: 1, ...normalizeAI(options) }),
    );
  } catch {
    /* Keep session playable when storage is unavailable. */
  }
}

export interface Record {
  win: number;
  loss: number;
  draw: number;
}
export type Stats = { [D in Difficulty]: Record };
const tally = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : 0;
// Only keep the increments that failed to save. Another tab may have updated the stored totals.
const pendingStats = new Map<string, Partial<Stats>>();
/** Results against the computer per difficulty. Unreadable data starts over. */
export function getStats(key = "wtg.gomoku.stats.v1"): Stats {
  let raw: unknown = null;
  try {
    const data = JSON.parse(localStorage.getItem(key) || "null");
    if (data?.version === 1) raw = data;
  } catch {
    /* Storage may be disabled or corrupted. */
  }
  const stats = {} as Stats;
  for (const d of difficulties) {
    const r = (raw as { [k: string]: Partial<Record> } | null)?.[d];
    const extra = pendingStats.get(key)?.[d];
    stats[d] = {
      win: tally(r?.win) + (extra?.win ?? 0),
      loss: tally(r?.loss) + (extra?.loss ?? 0),
      draw: tally(r?.draw) + (extra?.draw ?? 0),
    };
  }
  return stats;
}
export function addResult(
  difficulty: Difficulty,
  result: keyof Record,
  key = "wtg.gomoku.stats.v1",
): Stats {
  const stats = getStats(key);
  stats[difficulty][result]++;
  try {
    localStorage.setItem(key, JSON.stringify({ version: 1, ...stats }));
    pendingStats.delete(key);
  } catch {
    const pending = pendingStats.get(key) ?? {};
    const row = pending[difficulty] ??= { win: 0, loss: 0, draw: 0 };
    row[result]++;
    pendingStats.set(key, pending);
  }
  return stats;
}
