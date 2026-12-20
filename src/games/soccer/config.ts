import { HOST_ONLY } from "../../net/match";
import type { PointConfig } from "../../ui/point-game";
import { soccerSetup } from "../../ui/soccer-room";
import { CAP, MODE_NAMES, TEAM_COLORS, TEAM_NAMES, modeOf, seatCount, seatLabel, teamOfSeat } from "./roster";
import { targetGoals, createNet, limitText, soccer, teamOfSide, type State } from "./rules";
import { SOCCER_COLORS, SoccerView } from "./view";

const teamName = (team: 0 | 1) => `${TEAM_NAMES[team]} 팀`;
export const soccerConfig: PointConfig<State> = {
  game: soccer,
  live: true,
  pausable: true,
  noUndo: true,
  // The scoreboard and the clock stand over the pitch (the view's own); the panel stays in the page for readers.
  noPanel: true,
  ownSetup: soccerSetup,
  view: (host, quality, variant, _mode, _level, _net, live) => new SoccerView(host, quality, variant, live),
  // Online (온라인 멀티) one device a person, up to six (평면) or four (중력): the seats are red 1, blue 1, red 2,
  // …, so that people coming in fill the teams in turn, shown in the room's window as two camps. A seat nobody takes
  // may be the host's computer's; the rest are left out. The match is run by the host's view (`src/net/live.ts`,
  // `net.ts`): each guest sends its hand, the host tells the pitch; goals and the clock's end are the host's moves.
  net: {
    seats: (variant) => Array.from({ length: seatCount(modeOf(variant)) }, (_, seat) => ({ label: seatLabel(seat), color: TEAM_COLORS[teamOfSeat(seat)], kinds: ["computer", "closed"] })),
    create: (variant, options, seated) => createNet(variant, options, seated),
    toMove: () => HOST_ONLY,
    winnerSeat: () => null,
    outcome: (s, seat) => (s.champion === null ? "draw" : teamOfSeat(seat) === s.champion ? "win" : "lose"),
    reason: (s) => soccer.reason(s),
    hint: (s, seat) =>
      `레드 ${s.score[0]} 대 ${s.score[1]} 블루. ${seat === null || !s.players.some((p) => p.seat === seat) ? "구경하는 중입니다." : `나는 ${teamName(teamOfSeat(seat))}입니다.`}`,
    camps: {
      names: ["레드", "블루"],
      colors: TEAM_COLORS,
      teamOf: teamOfSeat,
      label: (seats) => {
        const per = seats.length / 2;
        return `${per >= CAP.flat ? MODE_NAMES.flat : MODE_NAMES.gravity} · 한 팀 최대 ${per}명`;
      },
      problem: (seats) => {
        for (const team of [0, 1] as const)
          if (!seats.some((s, i) => teamOfSeat(i) === team && (s.kind === "person" || s.kind === "computer"))) return `${TEAM_NAMES[team]} 팀에 한 명 이상 있어야 합니다.`;
        return null;
      },
    },
  },
  colors: SOCCER_COLORS,
  colorsOf: () => SOCCER_COLORS,
  sides: ["레드", "블루"],
  sidesOf: (_variant, state) => (state ? [TEAM_NAMES[teamOfSide(state, 0)], TEAM_NAMES[teamOfSide(state, 1)]] : ["레드", "블루"]),
  // At one screen with people on both teams (or none), the result names the team that won.
  whoOf: (s, player, mode) => (mode === "local" ? teamName(teamOfSide(s, player)) : null),
  localLabel: "한 화면",
  cheer: (before, state) => (state.score[0] + state.score[1] > before.score[0] + before.score[1] && state.champion === null ? `${TEAM_NAMES[state.last ?? 0]} 골!` : null),
  // A kick, the ball off a board or a post, a goal's roar, the whistle, the crowd's murmur.
  knock: (sound, kind: string, strength) => {
    if (kind === "kick") sound.kickBall(strength);
    else if (kind === "bump") sound.boardKnock(strength);
    else if (kind === "post") sound.postRing(strength);
    else if (kind === "goal") sound.goalRoar();
    else if (kind === "whistle") sound.whistle(strength >= 1);
    else if (kind === "crowd") sound.crowd(strength);
  },
  movingText: "경기 중…",
  name: MODE_NAMES.flat,
  english: "Soccer",
  number: "NO. 104 — FLAT SOCCER",
  meta: "AI 대전 · 한 화면 2인 · 온라인 멀티 · 최대 3 대 3 · 실시간",
  art: `<div class="pg-mini"><i></i><i></i><i></i></div><span>FLAT SOCCER</span>`,
  artClass: "foosball-art",
  artLabel: "축구 경기장 미리보기",
  tableLabel: "WORLD TABLE CUP",
  tableNote: (variant, options) => `${MODE_NAMES[modeOf(variant)]} · ${limitText({ goals: targetGoals(options.goals) })}`,
  rulesTitle: "평면축구",
  rules: "상대 골문에 먼저 목표 골 수를 넣으세요.",
  help: "방향키 또는 W A S D로 이동 · 스페이스로 차기",
  startWord: "시작",
};

export const gravitySoccerConfig: PointConfig<State> = {
  ...soccerConfig,
  name: MODE_NAMES.gravity,
  english: "Gravity Soccer",
  number: "NO. 105 — GRAVITY SOCCER",
  meta: "AI 대전 · 한 화면 2인 · 온라인 멀티 · 최대 2 대 2 · 실시간",
  artLabel: "중력축구 경기장 미리보기",
  rulesTitle: "중력축구",
  help: "← → 또는 A D로 달리기 · ↑ 또는 W로 점프 · 스페이스로 차기",
};
