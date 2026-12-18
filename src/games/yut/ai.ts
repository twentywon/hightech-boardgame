import type { AILevel } from "../../core/ai";
import { cryptoRandom, type Random } from "../../core/random";
import { FINISHED, WAITING, move, moves, remaining, route, type Move, type Result, type State } from "./rules";

/** Chance of each throw with evenly weighted sticks. */
const CHANCE: [Result, number][] = [
  [-1, 1 / 16],
  [1, 3 / 16],
  [2, 6 / 16],
  [3, 4 / 16],
  [4, 1 / 16],
  [5, 1 / 16],
];
const START = remaining(WAITING);
/** Chance that one of `rivals` lands on `station` with its next throw. */
function threat(rivals: number[], station: number) {
  if (station === FINISHED || station === WAITING) return 0;
  let safe = 1;
  for (const [result, chance] of CHANCE)
    if (rivals.some((pos) => route(pos, result).at(-1) === station)) safe -= chance;
  return 1 - safe;
}
/** How good `m` looks one move deep: progress, captures, stacking and exposure. */
export function value(state: State, m: Move): number {
  const mine = state.pieces[state.turn],
    theirs = state.pieces.flatMap((list, player) => (player === state.turn ? [] : list)),
    count = m.from === WAITING ? 1 : mine.filter((p) => p === m.from).length,
    joined = m.to === FINISHED ? 0 : mine.filter((p) => p === m.to).length,
    worth = (pos: number, n: number) => n * (START - remaining(pos)) + (n - 1) * 3;
  let score = (remaining(m.from) - remaining(m.to)) * count;
  if (m.to === FINISHED) return score + 4 * count;
  const captured = theirs.filter((p) => p === m.to);
  // A capture undoes their progress and earns another throw.
  if (captured.length) score += worth(m.to, captured.length) + 7;
  if (joined) score += 2;
  const rivals = theirs.filter((p) => p !== FINISHED && p !== m.to);
  score -= threat(rivals, m.to) * worth(m.to, count + joined) * 0.9;
  if (m.from !== WAITING) score += threat(rivals, m.from) * worth(m.from, count) * 0.9;
  return score;
}
/** Look one move further when another throw result is already known. */
function continuation(state: State, m: Move) {
  const next = move(state, m.piece, m.result);
  if (!next || next.turn !== state.turn) return 0;
  if (next.winner === state.turn) return 1000;
  const choices = moves(next);
  return choices.length ? Math.max(...choices.map(choice => value(next, choice))) * 0.8 : 0;
}
export function choose(state: State, level: AILevel = "normal", random: Random = cryptoRandom): Move | null {
  let best: Move | null = null,
    top = -Infinity;
  const choices = moves(state);
  if (level === "easy" && choices.length > 1 && random() < 0.5)
    return choices[Math.floor(random() * choices.length)];
  for (const m of choices) {
    const v = value(state, m) + (level === "hard" ? continuation(state, m) : 0);
    if (v > top) {
      top = v;
      best = m;
    }
  }
  return best;
}
