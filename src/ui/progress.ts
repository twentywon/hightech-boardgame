import { playingLevel, type AILevel } from "../core/ai";
import { betterScore, recordPlay, recordFinish } from "../core/progress";
import type { Outcome } from "../core/personal";

type Mode = "ai" | "local" | "net";
interface Round { game: string; level?: AILevel; finished: boolean }
let entry: { game: string; mode?: Mode; level?: AILevel } | undefined;
const rounds = new WeakMap<Element, Round>();
function currentRound() {
  const main = document.querySelector("main.game-layout");
  return main ? rounds.get(main) : undefined;
}

const selectedLevel = (panel: HTMLElement) =>
  playingLevel(panel.querySelector<HTMLSelectElement>('select[id$="-difficulty"], select#pg-level')?.value);

/** Read the real select behind the mode buttons, before the form is removed. */
export function setEntryMode(game: string, mode?: Mode, panel?: HTMLElement) {
  entry = { game, mode };
  const source = entry;
  if (mode === "ai" && panel) {
    source.level = selectedLevel(panel);
    panel.addEventListener("click", () => { source.level = selectedLevel(panel); }, true);
  }
}

/** Pause → New game can change both settings. A cancelled edit never replaces the active choice. */
export function trackSetup(host: HTMLElement) {
  const mode = host.querySelector<HTMLInputElement>(".mode-select input:checked")?.value;
  if (mode === "ai" || mode === "local" || mode === "net") {
    entry = { game: document.documentElement.dataset.game ?? "", mode, level: selectedLevel(host) };
  }
}

export function trackStart(main: HTMLElement, game: string) {
  if (!game || document.documentElement.dataset.capture === "1") return;
  rounds.set(main, { game, level: entry?.game === game && entry.mode === "ai" ? entry.level ?? "normal" : undefined, finished: false });
  recordPlay(game);
}

/** A point game's mode can change with its variant. Prefer the active engine level to its form. */
export function trackLevel(level?: AILevel) {
  const round = currentRound();
  if (round) round.level = level;
}

export function trackEnd(outcome: Outcome, score?: number) {
  const round = currentRound();
  if (!round || round.finished) return;
  round.finished = true;
  recordFinish(round.game, outcome, round.level, score);
}

/** Only use actual scores. A board's remaining pieces, turns and timers are not points.
 * The local table shares one record. A network player owns their seat's score.
 */
export function finalScore(game: string, state: unknown, tally: readonly string[], seat: number | "local"): number | undefined {
  if (seat === "local") {
    const a = finalScore(game, state, tally, 0), b = finalScore(game, state, tally, 1);
    return a === undefined ? b : b === undefined ? a : betterScore(game, a, b);
  }
  if (!state || typeof state !== "object") return;
  if ("score" in state && typeof state.score === "number") return state.score;
  if (game === "claw-machine" && "prizes" in state && Array.isArray(state.prizes)) return state.prizes.length;
  if (game === "gold-raid" && "gold" in state && Array.isArray(state.gold)) return state.gold[seat];
  if (game === "valet-parking" && "money" in state && typeof state.money === "number") return state.money * 100;
  if (game === "hula" && "scores" in state && Array.isArray(state.scores)) return state.scores[seat];
  if (game === "indian-poker" && "chips" in state && Array.isArray(state.chips)) return state.chips[seat];
  // Use the engine's numeric totals for games that aggregate frames, ends or sets.
  const side = game === "soccer" || game === "gravity-soccer" ? seat % 2 : seat;
  const text = tally[side] ?? "";
  const match = /^(?:세트 |합계 )?(\d+)점/.exec(text)
    ?? /(?:^| )(\d+)골/.exec(text)
    ?? (game === "go" ? /^(\d+(?:\.5)?)집$/.exec(text) : null)
    ?? (game === "mini-golf" ? /^(\d+)타$/.exec(text) : null)
    ?? (game === "mancala" ? /^창고 (\d+)/.exec(text) : null)
    ?? (game === "dots-and-boxes" ? /^(\d+)$/.exec(text) : null);
  if (match) return Number(match[1]);
}

const icons = {
  star: ["#e89b2d", "#984618", "M20 7l3.6 8.1 8.9.9-6.7 6 2 8.7L20 26l-7.8 4.7 2-8.7-6.7-6 8.9-.9Z"],
  sun: ["#e06845", "#923720", "M20 6l3.1 5.7L29.9 10l-1.6 6.9L34 20l-5.7 3.1L30 30l-6.9-1.7L20 34l-3.1-5.7L10 30l1.7-6.9L6 20l5.7-3.1L10 10l6.9 1.7ZM20 14a6 6 0 1 0 .01 12A6 6 0 0 0 20 14"],
  knight: ["#3b9f8b", "#134c43", "M12 28q0-6 7-9l-2-2-6 4-2-4 6-7 1-3 5 3q9 1 7 18Zm-1 2h18v2H11ZM15 14a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0"],
  compass: ["#4b98bf", "#1d4962", "M30 10l-6 14-14 6 6-14Zm-10 7a3 3 0 1 0 .01 6A3 3 0 0 0 20 17M9 16l6-7-1 4ZM25 31l1-4 5-3Z"],
  crown: ["#9674bc", "#503373", "M8 13l7 5 5-10 5 10 7-5-3 13H11Zm3 15h18v3H11Z"],
  cup: ["#336d72", "#193d48", "M13 10h14v2h5q0 9-7 9-1 3-4 4v3h5v3H14v-3h5v-3q-3-1-4-4-7 0-7-9h5Zm0 4h-3q1 4 4 5ZM27 14l-1 5q3-1 4-5Z"],
};

export function badgeIcon(id: string) {
  if (!Object.hasOwn(icons, id)) return "";
  const [color, edge, path] = icons[id as keyof typeof icons];
  return `<svg class="player-medal" viewBox="0 0 40 42" width="26" height="27" aria-hidden="true">
    <circle cx="20" cy="22" r="19" fill="${edge}"/><circle cx="20" cy="20" r="18.3" fill="${color}" stroke="${edge}" stroke-width="1.4"/>
    <circle cx="20" cy="20" r="15.5" fill="none" stroke="#fff4c8" opacity=".65"/>
    <path d="${path}" fill-rule="evenodd" fill="#ffefb4" stroke="${edge}" stroke-width=".7" stroke-linejoin="round"/></svg>`;
}
