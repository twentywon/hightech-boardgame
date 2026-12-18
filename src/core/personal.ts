/** Device preferences. No identifiers, room numbers or move lists are stored in the results. */
export type AudioOption = "music" | "effects";
const audioKey = "wtg.audio.v1", scoreKey = "wtg.online.results.v1";

function read(key: string) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "{}");
    if (data?.version === 1) return data;
  } catch { /* Private browsing may disable storage. */ }
}
function save(key: string, value: object) {
  try { localStorage.setItem(key, JSON.stringify({ version: 1, ...value })); }
  catch { /* The in-memory settings still work. */ }
}

const saved = read(audioKey);
const audio = { music: saved?.music !== false, effects: saved?.effects !== false };
export const audioOn = (key: AudioOption) => audio[key];
export function setAudio(key: AudioOption, on: boolean) {
  audio[key] = on;
  save(audioKey, audio);
  if (typeof window !== "undefined") window.dispatchEvent(new Event("wtg-audio"));
}

export type Outcome = "win" | "draw" | "lose";
export type Score = Record<Outcome, number>;
type Scores = Record<string, Score>;
const count = (n: unknown): number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : 0;
function readScores(): Scores {
  const scores: Scores = Object.create(null);
  const rows = read(scoreKey)?.results;
  if (rows && typeof rows === "object") for (const [id, row] of Object.entries(rows)) {
    const r = row as Score;
    if (r && typeof r === "object") scores[id] = { win: count(r.win), draw: count(r.draw), lose: count(r.lose) };
  }
  return scores;
}
let results = readScores();
export function onlineScores(): Readonly<Scores> { return results; }

/** A resync can replace the match and replay its last move. A round is counted once per room. */
const counted = new WeakMap<object, number>();
export function recordOnline(room: {
  game: string;
  mySeat: number | null;
  seats: { kind: string }[];
  match: { start: { round: number } } | null;
}, outcome: Outcome) {
  const start = room.match?.start;
  if (!start || room.mySeat === null || room.seats.filter(s => s.kind === "person").length < 2) return;
  if ((counted.get(room) ?? -1) >= start.round) return;
  counted.set(room, start.round);
  // Another tab may have completed a game since this one opened.
  if (read(scoreKey)?.results) results = readScores();
  const row = results[room.game] ??= { win: 0, draw: 0, lose: 0 };
  row[outcome]++;
  save(scoreKey, { results });
}
