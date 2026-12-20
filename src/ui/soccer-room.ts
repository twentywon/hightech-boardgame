import { modeIcon } from "./choice-icons";
import { aiLevels, difficultyLabels, type Difficulty } from "../core/ai";
import { GOAL_CHOICES, levelOf, targetGoals } from "../games/soccer/rules";
import {
  CAP,
  MODE_NAMES,
  TEAM_NAMES,
  addComputer,
  modeOf,
  moveRow,
  playMode,
  readRoster,
  rosterProblem,
  writeRoster,
  type Mode,
  type Place,
  type Roster,
  type Team,
  type Who,
} from "../games/soccer/roster";
import type { PointOptions } from "./point-game";

/** Each player belongs to a team. Empty slots accept an AI player. */
const WORD: Record<Who, string> = { me: "나", p2: "2P", cpu: "컴퓨터" };
/** Whether this device is held in the hand (a touch screen alone): one person a device then. */
export const handheld = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches;
const option = (value: string | number, label: string, chosen: string | number) => `<option value="${value}" ${String(value) === String(chosen) ? "selected" : ""}>${label}</option>`;
export function soccerSetup(host: HTMLElement, preferences: PointOptions, remember: (p: PointOptions) => void, start: () => void) {
  const play = host.dataset.play;
  const people: Who[] = handheld() || play === "ai" || play === "net" ? ["me"] : ["me", "p2"];
  const mode: Mode = modeOf(preferences.variant);
  let roster: Roster = readRoster(preferences.settings?.roster, mode),
    level: Difficulty = levelOf(preferences.settings?.level),
    goals = targetGoals(preferences.settings?.goals),
    picked: Place | null = null;
  if (play === "local") roster = readRoster("M|P", mode);
  else if (play === "net" || (!host.closest("dialog") && playMode(roster) !== "ai")) roster = readRoster(undefined, mode);
  if (play === "net") level = "normal";
  // 2P has no place on a phone.
  if (people.length === 1) roster = { teams: [roster.teams[0].filter((w) => w !== "p2"), roster.teams[1].filter((w) => w !== "p2")] };
  host.innerHTML = `<section class="so-entry featured"><div class="feature-copy"><div class="so-room"><div class="so-room-top"><div class="so-room-title"><b>팀 편성</b><small id="so-room-sub"></small></div><div class="so-room-tools"><button type="button" id="so-wifi" class="so-tool">${modeIcon("net")}온라인 방 만들기</button></div></div><div class="so-camps" id="so-camps"></div><p class="so-room-note" id="so-room-note" role="status"></p></div><div class="ai-options so-settings"><label>점수 제한<select id="so-goals">${GOAL_CHOICES.map((n) => option(n, `${n}골`, goals)).join("")}</select></label><label id="so-level-field">AI 난이도<select id="so-difficulty">${aiLevels.map((d) => option(d, difficultyLabels[d], level)).join("")}</select></label></div><p class="session-note so-keys" id="so-keys"></p><button id="so-start" class="primary">킥오프 <span>↗</span></button></div></section>`;
  const $ = <E extends HTMLElement>(id: string) => host.querySelector<E>(`#${id}`)!;
  if (play) $("so-wifi").hidden = true;
  if (play === "net") host.querySelector<HTMLElement>(".so-room")!.hidden = true;
  const keep = () => {
    preferences = {
      ...preferences,
      variant: mode,
      settings: { roster: writeRoster(roster), goals: String(goals), level },
    };
    remember({ ...preferences });
  };
  /** Where 나 stands now (picked when nothing else is). */
  const placeOf = (who: Who): Place => {
    for (const t of [0, 1] as Team[]) {
      const i = roster.teams[t].indexOf(who);
      if (i >= 0) return { team: t, index: i, who };
    }
    return { team: null, index: 0, who };
  };
  const same = (a: Place | null, b: Place) => !!a && a.team === b.team && a.index === b.index && a.who === b.who;
  function draw() {
    if (!picked || (picked.team !== null && roster.teams[picked.team][picked.index] !== picked.who)) picked = placeOf("me");
    const row = (place: Place) =>
      `<li><button type="button" class="so-row ${place.who}${same(picked, place) ? " picked" : ""}" data-team="${place.team}" data-index="${place.index}" data-who="${place.who}" aria-pressed="${same(picked, place)}"><i class="so-mark" aria-hidden="true"></i><span>${WORD[place.who]}</span></button>${place.who === "cpu" ? `<button type="button" class="so-x" data-team="${place.team}" data-index="${place.index}" aria-label="${TEAM_NAMES[place.team as Team]} 컴퓨터 빼기">×</button>` : ""}</li>`;
    const camp = (team: Team) => {
      const rows = roster.teams[team].map((who, index) => row({ team, index, who }));
      for (let k = rows.length; k < CAP[mode]; k++)
        rows.push(`<li class="so-empty"><button type="button" class="so-add" data-team="${team}" aria-label="빈자리에 컴퓨터 넣기">+ 컴퓨터</button></li>`);
      const name = TEAM_NAMES[team];
      return `<section class="so-camp t${team}"><button type="button" class="so-camp-head" data-camp="${team}">${name} <small>${roster.teams[team].length}/${CAP[mode]}</small></button><ul class="so-list" aria-label="${name}">${rows.join("")}</ul></section>`;
    };
    $("so-camps").innerHTML = camp(0) + camp(1);
    $("so-room-sub").textContent = `${MODE_NAMES[mode]} · 한 팀 최대 ${CAP[mode]}명`;
    const problem = rosterProblem(roster, mode),
      cpu = play !== "net" && roster.teams.some((t) => t.includes("cpu"));
    $("so-room-note").textContent = problem ?? "선수를 누른 뒤 옮길 팀 이름을 누르세요.";
    $("so-room-note").classList.toggle("problem", !!problem);
    $<HTMLButtonElement>("so-start").disabled = !!problem;
    if ($("so-level-field").hidden !== !cpu) $("so-level-field").hidden = !cpu;
    const two = roster.teams.some((t) => t.includes("me")) && roster.teams.some((t) => t.includes("p2"));
    $("so-keys").innerHTML = mode === "flat"
      ? two
        ? "나: W A S D 이동 · 스페이스 차기 / 2P: 방향키 이동 · Enter(또는 /) 차기"
        : "방향키 또는 W A S D로 움직이고, 스페이스(또는 X)로 찹니다. 휴대폰은 조이스틱과 차기 버튼."
      : two
        ? "나: A D 이동 · W 점프 · 스페이스 차기 / 2P: ← → 이동 · ↑ 점프 · Enter(또는 /) 차기"
        : "← → (또는 A D)로 달리고 ↑(또는 W)로 점프, 스페이스(또는 X)로 찹니다. 휴대폰은 레버(좌우로 달리기, 위로 올리면 점프)와 차기 버튼.";
    keep();
  }
  host.addEventListener("click", (e) => {
    const target = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!target || !host.contains(target)) return;
    const team = (v: string | undefined): Team | null => (v === "0" ? 0 : v === "1" ? 1 : null);
    if (target.classList.contains("so-row")) {
      picked = { team: team(target.dataset.team), index: Number(target.dataset.index), who: target.dataset.who as Who };
      return draw();
    }
    if (target.classList.contains("so-camp-head")) {
      const to = team(target.dataset.camp),
        from = picked ?? placeOf("me"),
        next = moveRow(roster, from, to, mode);
      if (to === null) return;
      if (!next) {
        $("so-room-note").textContent = `${TEAM_NAMES[to]} 팀은 ${CAP[mode]}명까지입니다.`;
        return;
      }
      roster = next;
      picked = { team: to, index: to === from.team ? from.index : roster.teams[to].length - 1, who: from.who };
      return draw();
    }
    if (target.classList.contains("so-add")) {
      const t = team(target.dataset.team);
      if (t === null) return;
      roster = addComputer(roster, t, mode) ?? roster;
      return draw();
    }
    if (target.classList.contains("so-x")) {
      const t = team(target.dataset.team);
      if (t === null) return;
      roster = moveRow(roster, { team: t, index: Number(target.dataset.index), who: "cpu" }, null, mode) ?? roster;
      return draw();
    }
  });
  $<HTMLSelectElement>("so-goals").onchange = () => {
    goals = Number($<HTMLSelectElement>("so-goals").value);
    draw();
  };
  $<HTMLSelectElement>("so-difficulty").onchange = () => {
    level = levelOf($<HTMLSelectElement>("so-difficulty").value);
    keep();
  };
  const hostRoom = () => {
    // Online the room's window comes in place of this one; the mode and limits chosen here are the room's.
    preferences = { ...preferences, mode: "net" };
    keep();
    const dialog = host.closest("dialog");
    dialog?.close();
    dialog?.remove();
    start();
  };
  $("so-wifi").onclick = hostRoom;
  $<HTMLButtonElement>("so-start").onclick = () => {
    if (play === "net") return hostRoom();
    if (rosterProblem(roster, mode)) return;
    preferences = { ...preferences, mode: playMode(roster) };
    keep();
    start();
  };
  draw();
}
