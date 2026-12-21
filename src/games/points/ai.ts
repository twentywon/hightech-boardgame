import type { Move, PointGame } from "./types";

const WIN = 1e6;
export type Level = "easy" | "normal" | "hard";
/** How long and how deep each level looks, and how often it plays a random move. */
export const LEVELS: Record<Level, { label: string; budget: number; depth: number; slip: number }> = {
  easy: { label: "쉬움", budget: 120, depth: 1, slip: 0.3 },
  normal: { label: "보통", budget: 300, depth: 3, slip: 0 },
  hard: { label: "어려움", budget: 900, depth: 8, slip: 0 },
};
/**
 * The move a computer plays: an alpha-beta search that deepens until `budget`
 * milliseconds have passed or `maxDepth` is reached. `now` is injected so
 * tests can search to a fixed depth.
 */
export function choose<S>(
  game: PointGame<S>,
  state: S,
  budget = 350,
  maxDepth = 6,
  now: () => number = () => performance.now(),
  /** Chance of playing any legal move instead of the best one, and its source of chance. */
  slip = 0,
  random: () => number = Math.random,
): Move | null {
  const deadline = now() + budget;
  const legal = game.moves(state);
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  if (slip > 0 && random() < slip) return legal[Math.floor(random() * legal.length)];
  const me = game.turn(state);
  const candidates = (s: S, available?: Move[]) => {
    const shortlist = game.candidates?.(s);
    return shortlist?.length ? shortlist : available ?? game.moves(s);
  };
  let out = false;
  const search = (s: S, depth: number, alpha: number, beta: number): number => {
    const winner = game.winner(s),
      side = game.turn(s);
    if (winner !== null) return winner === "draw" ? 0 : (winner === side ? WIN : -WIN) + (winner === side ? depth : -depth);
    if (depth === 0) return game.evaluate(s, side);
    let best = -Infinity;
    for (const m of candidates(s)) {
      if (now() > deadline) {
        out = true;
        return 0;
      }
      const next = game.play(s, m)!,
        // The same side may move again in games where a turn can be kept.
        value = game.turn(next) === side ? search(next, depth - 1, alpha, beta) : -search(next, depth - 1, -beta, -alpha);
      if (out) return 0;
      if (value > best) best = value;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  };
  let choice = legal[0],
    order = candidates(state, legal);
  for (let depth = 1; depth <= maxDepth; depth++) {
    let best = -Infinity,
      pick = order[0];
    const scored: [Move, number][] = [];
    for (const m of order) {
      // Depth-one searches may spend their entire budget on leaf evaluations.
      if (now() > deadline) return depth === 1 && scored.length ? pick : choice;
      const next = game.play(state, m)!,
        value = game.turn(next) === me ? search(next, depth - 1, -Infinity, Infinity) : -search(next, depth - 1, -Infinity, -best);
      if (out) break;
      scored.push([m, value]);
      if (value > best) {
        best = value;
        pick = m;
      }
    }
    if (out) break;
    choice = pick;
    // Search the most promising moves first on the next, deeper pass.
    order = scored.sort((a, b) => b[1] - a[1]).map(([m]) => m);
    if (best >= WIN) break;
  }
  return choice;
}
