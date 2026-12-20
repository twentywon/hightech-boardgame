import { ONLINE_AI, playingLevel, difficultyLabels, type Difficulty } from "../../core/ai";
import type { Effect, GameOptions, Move, PointGame, Winner } from "../points/types";
import { MODE_NAMES, TEAM_NAMES, homeTeam, modeOf, readRoster, rosterProblem, seatLabel, slotOfSeat, teamOfSeat, type Mode, type Team, type Who } from "./roster";

/**
 * Both pitches play to a target score with an unlimited clock.
 *
 * Side 0 of the screen is the home team: the one 나 plays in (red when nobody at the screen plays), so that 승리 and
 * 패배 are told for the person at the screen; over Wi-Fi every device keeps red as side 0 and each seat hears its own
 * team's result (`config.ts`, `outcome`).
 */
export const GOAL = 0,
  TIME = 10;
export const GOAL_CHOICES = [3, 5, 7];
export const DEFAULT_GOALS = 3;
export const targetGoals = (value: unknown) => GOAL_CHOICES.includes(Number(value)) ? Number(value) : DEFAULT_GOALS;
export interface Player {
  team: Team;
  /** Who plays it at one screen (나, 2P, the computer); over Wi-Fi "seat": the room's `seat` says. */
  who: Who | "seat";
  seat: number;
}
export interface State {
  mode: Mode;
  players: Player[];
  score: [number, number];
  /** The score limit (0: none) and the clock's (minutes; 0: none). */
  goals: number;
  minutes: number;
  /** How the computer plays (the shared three levels). */
  level: Difficulty;
  overtime: boolean;
  /** The team side 0 stands for. */
  home: Team;
  /** The team that won, once it is over. */
  champion: Team | null;
  /** The team that scored last. */
  last: Team | null;
  /** Over Wi-Fi: the players are the room's seats. */
  net?: boolean;
  ply: number;
}
export const NET_LEVEL = ONLINE_AI;
export const levelOf = playingLevel;
const base = (mode: Mode, players: Player[], options: GameOptions, home: Team): State => ({
  mode,
  players,
  score: [0, 0],
  goals: targetGoals(options.goals),
  minutes: 0,
  level: levelOf(options.level),
  overtime: false,
  home,
  champion: null,
  last: null,
  ply: 0,
});
/** A match at one screen: the waiting room's teams (`options.roster`), its limits and the computer's level. */
export function createGame(variant: string, options: GameOptions = {}): State {
  const mode = modeOf(variant),
    roster = readRoster(options.roster, mode);
  // A team left empty (an old or broken setting) gets a computer, so that a match can always be played.
  if (rosterProblem(roster, mode)) roster.teams.forEach((t) => t.length || t.push("cpu"));
  const players: Player[] = [];
  roster.teams.forEach((t, team) => t.forEach((who) => players.push({ team: team as Team, who, seat: -1 })));
  return base(mode, players, options, homeTeam(roster));
}
/** Over Wi-Fi: a player for every seat a person or the computer took (red 1, blue 1, red 2, …), on its seat's team. */
export function createNet(variant: string, options: GameOptions, seated: boolean[]): State {
  const mode = modeOf(variant),
    players: Player[] = [];
  seated.forEach((on, seat) => {
    if (on) players.push({ team: teamOfSeat(seat), who: "seat", seat });
  });
  // Red first, then blue, each in its seats' order.
  players.sort((a, b) => a.team - b.team || a.seat - b.seat);
  return { ...base(mode, players, options, 0), level: NET_LEVEL, net: true };
}
/** Who stands for a player, in a word: 나, 2P, 컴퓨터, or over Wi-Fi its seat (레드 1). */
export function playerName(state: State, k: number) {
  const p = state.players[k];
  if (!p) return "";
  if (p.who === "seat") return seatLabel(p.seat);
  return p.who === "me" ? "나" : p.who === "p2" ? "2P" : "컴퓨터";
}
/** A player's number on its shirt: its place in its team. */
export function shirtOf(state: State, k: number) {
  const p = state.players[k];
  if (p.who === "seat") return slotOfSeat(p.seat) + 1;
  return state.players.slice(0, k).filter((q) => q.team === p.team).length + 1;
}
/** The team a side of the screen stands for. */
export const teamOfSide = (state: State, side: number): Team => (side === 0 ? state.home : ((1 - state.home) as Team));
const tool = (to: number): Move => ({ from: -1, to, extra: -1 });
export function moves(state: State): Move[] {
  if (state.champion !== null) return [];
  return [tool(GOAL), tool(GOAL + 1)];
}
export function play(state: State, move: Move): State | null {
  if (state.champion !== null || move.from !== -1 || move.extra !== -1) return null;
  if (move.to !== GOAL && move.to !== GOAL + 1) return null;
  const team = (move.to - GOAL) as Team,
    score: [number, number] = [state.score[0], state.score[1]];
  score[team]++;
  const over = score[team] >= state.goals;
  return { ...state, score, last: team, champion: over ? team : null, ply: state.ply + 1 };
}
export const limitText = (state: Pick<State, "goals">) => `${state.goals}골 먼저`;
/** How many play on each team: 3 대 2. */
export const lineup = (state: State) => `${state.players.filter((p) => p.team === 0).length} 대 ${state.players.filter((p) => p.team === 1).length}`;
const effect = (): Effect | null => null;
export const soccer: PointGame<State> = {
  create: (variant, options) => createGame(variant, options),
  moves,
  play,
  // Nobody takes turns: everyone plays at once (the computer's players are run by the view's pitch).
  turn: () => 0,
  winner: (s): Winner => (s.champion === null ? null : s.champion === s.home ? 0 : 1),
  owners: () => [],
  effect,
  ply: (s) => s.ply,
  evaluate: (s, player) => {
    const team = teamOfSide(s, player);
    return s.score[team] - s.score[1 - team];
  },
  hint: (s) => `레드 ${s.score[0]} 대 ${s.score[1]} 블루. 공에 다가가 차기를 눌러 상대 골문에 넣으세요.`,
  tally: (s) => [0, 1].map((side) => {
    const team = teamOfSide(s, side);
    return `${TEAM_NAMES[team]} ${s.score[team]}골`;
  }) as [string, string],
  // The result first (the screen puts who won before it), then how it was played.
  reason: (s) => {
    const c = s.champion ?? 0,
      won = s.score[c],
      lost = s.score[1 - c];
    return `${TEAM_NAMES[c]} 팀이 ${won} 대 ${lost}${/[036]$/.test(String(lost)) ? "으로" : "로"} 이겼습니다. ${MODE_NAMES[s.mode]} ${lineup(s)} · ${limitText(s)} · 컴퓨터 ${difficultyLabels[s.level]}.`;
  },
};
