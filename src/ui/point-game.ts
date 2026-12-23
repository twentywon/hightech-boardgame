import { finalScore, trackEnd, trackLevel, trackStart } from "./progress";
import { escapeHtml } from "./text";
import { ONLINE_AI } from "../core/ai";
import { recordOnline } from "../core/personal";
import { autoQuality } from "../engine/quality";
import { dress, interlude, type SetResult } from "./chrome";
import { bankrupt, capturing, cheer, mirrorStatus } from "./banner";
import { guideDialog, setupDialog } from "./dialog";
import { LEVELS, choose, type Level } from "../games/points/ai";
import type { GameOptions, Move, PointGame } from "../games/points/types";
import { INK, PointBoardView, type BoardSpec, type Marks } from "../games/points/view";
import { cryptoRandom } from "../core/random";
import { Sound } from "../engine/sound";
import { HOST_ONLY, type NetRules } from "../net/match";
import { pointRules, type NetSpec } from "../net/points";
import { digest } from "../net/settled";
import type { SeatInfo, SeatKind } from "../net/protocol";
import type { GuestRoom, HostRoom } from "../net/room";
import { LiveGuest, LiveHost, pauseForMenu, type LiveSession } from "../net/live";
import type { OnlineJoin } from "../net/online";
import { openLobby, roomGone, type AnyRoom, type Lobby, type TableController } from "./net-lobby";

export interface PointOptions {
  /** "net": several devices on one Wi-Fi (온라인 멀티), for a game with `net`; the game itself is then played as "local". */
  mode: "local" | "ai" | "net";
  variant: string;
  level: Level;
  /** What was set for a game's own `settings`, by id (kept for this page only, like the rest). */
  settings?: GameOptions;
}
/**
 * Something a game lets the player set before it starts, beyond its variant (the user asked for a game whose numbers
 * can be chosen): a number is offered as − value + (the value may be typed too), a rule only on or off as a
 * checkbox, a list as buttons. It is not offered for the variants in `fixed`, nor out of play against the computer
 * when it is `ai`; `value` is then what `create` receives. One that is `local` is offered only to people at one
 * screen, and out of that `create` receives nothing for it at all (so that it tells the two modes apart).
 */
export type PointSetting = {
  id: string;
  label: string;
  note?: string;
  ai?: boolean;
  local?: boolean;
  /** False: not offered online, and `create` receives nothing for it there (the room's seats say it: hex conquest's 사람 수, a `local` one; 다빈치 코드's 상대). */
  net?: boolean;
  fixed?: string[];
} & (
  | { kind: "number"; value: number; min: number; max: number }
  | { kind: "flag"; value: boolean }
  | { kind: "choice"; value: string; options: { value: string; label: string }[] }
);
/** What the screen needs from a board, whichever way it is drawn. */
export interface PointView<S> {
  readonly renderer: { domElement: HTMLCanvasElement };
  readonly animating: boolean;
  onContact: () => void;
  /** A shot striking a disc, a cushion or a pocket, for a table that tells them apart (pocket ball). */
  onKnock?: ((kind: "disc" | "cushion" | "pocket", strength: number) => void) | null;
  /** Dice thrown on the table: `land` is how many seconds from now they come down. */
  onRoll?: (count: number, land: number) => void;
  onSettled: () => void;
  onPick: (point: number) => void;
  /** A whole move made by a gesture of the view's own (a flick), instead of by picking points. */
  onMove?: (move: Move) => void;
  /** Stops and starts the clock of a table that runs in real time. */
  setPaused?: (paused: boolean) => void;
  /** A move of mine the screen refused (at once, or when its turn in a `queueMoves` queue came), for a view that shows it (a shake). */
  refused?: (move: Move) => void;
  sync(state: S, animate?: boolean): void;
  /** Reveal a private board only once the next player takes the device. */
  revealTurn?(side: number): void;
  /**
   * Online (shot games): a shot of mine as it is being made, before it is a move (a curling stone on its way,
   * swept so far), for the room to show the others (`live`); and another device's shot so told, shown as it goes.
   * The move it ends in comes through `sync` as any other.
   */
  onLiveShot?: ((move: Move) => void) | null;
  liveShot?(move: Move): void;
  /** Online: the side this device plays (null: it watches) and the sides' names as the room has them (나 for mine). */
  netSeat?(side: number | null, names: [string, string]): void;
  setMarks(marks: Marks): void;
  setQuality(quality: "high" | "low"): void;
  dispose(): void;
}
/** Everything that differs between two games played on the points of a board. */
export interface PointConfig<S> {
  game: PointGame<S>;
  /** Shared-device games in which a player must not see the other player's board. */
  privateTurns?: { create: () => S; prompt: (state: S) => string };
  /** The board as pieces on points; games with a `view` of their own leave it out. */
  board?: (variant: string) => BoardSpec;
  /** Colours of the two sides and the points the keyboard walks, for a game with its own `view`. */
  colors?: [string, string];
  keyPoints?: (state: S) => { x: number; z: number }[];
  /**
   * A board drawn its own way instead of as pieces on points. `net`: online (a view with hidden things draws its
   * side 0 open and speaks of 상대 rather than 컴퓨터; `mode` is then "ai"); `live`: a real-time table online is
   * given its room's session (`src/net/live.ts`).
   */
  view?: (host: HTMLElement, quality: "high" | "low", variant: string, mode: "local" | "ai", level: Level, net: boolean, live?: LiveSession | null) => PointView<S>;
  /** What the further choice of a move is, when it is not a piece to take off. */
  extraHint?: string;
  /** What the status line says while the computer thinks, for a game where several computer sides take turns (which of them moves); the default names the computer. */
  thinkingText?: (state: S) => string;
  /** What the status line says while the table is still moving (a ball rolling, an arrow in flight); the default speaks of pieces. */
  movingText?: string;
  /** A table that needs more height on a narrow screen: an upright rack, or two boards one above the other. */
  shape?: "tall" | "taller";
  /** Buttons that play the move to a point which is not on the board (turn the ship, lay the fleet at random). */
  /** `show` keeps a tool in place (greyed) while its move is not legal; `text` rewrites its label for the state. */
  /** `keep` holds a tool's place, unseen, while its move is not legal, so that the buttons beside it do not shift. */
  /** On a live table a tool with `release` is held: its move is made when it is pressed and `release` when it is let go. */
  tools?: { label: string; point: number; release?: number; assist?: boolean; onBoard?: boolean; show?: (state: S) => boolean; keep?: (state: S) => boolean; text?: (state: S) => string; area?: string; name?: string }[];
  /** Extra time, in milliseconds, the computer takes over the move it is about to make. */
  ponder?: (state: S) => number;
  /** No panel beside the table: the table takes the whole width (the panel stays in the page, unseen, for readers). */
  noPanel?: boolean;
  /** How the panel shows the two tallies: "big" writes them large at the right of each side; "scoreboard" sets the two sides against each other like a stadium board. */
  panel?: "big" | "scoreboard";
  /** The two tallies as markup, for a game that draws them; it must tell no more than `tally` does. `mode` names the sides; `seat` is this device's online (null watching, left out elsewhere). */
  tallyHtml?: (state: S, mode: "local" | "ai", seat?: number | null) => [string, string];
  /** True when the game has ended with side 0 out of money: the 파산 stamp is shown. */
  bankrupt?: (state: S) => boolean;
  /** A line to flash over the table for what a move has just done (a piece taken), or null. */
  cheer?: (before: S, state: S, mode: "local" | "ai") => string | null;
  /** The cheer waits until the table has come to rest (curling's score is called only once the stones have stopped). */
  cheerOnRest?: boolean;
  /**
   * A set (a game, an end) of a match has just ended with the match going on: its word for the person at the screen
   * (`n세트 승리`, or the side that took it when two play at one screen) and its scores, shown over the table by
   * `interlude`; null otherwise. It is not asked for when the move ends the match (`finale` tells that alone), and
   * it waits for the table to rest like the cheer when `cheerOnRest` is set.
   */
  /** Online `seat` is this device's (null watching), so that the set is told as its win or loss; left out elsewhere. */
  setResult?: (before: S, state: S, mode: "local" | "ai", seat?: number | null) => SetResult | null;
  /** No table for two: one side's pieces are hidden from the other. Such a game may still have `net` (each person has a device). */
  computerOnly?: boolean;
  /** A game for one: no other side, no computer, no level. `winner` 0 is a game won and 1 a game lost; the result is told by `reason` alone. */
  solo?: boolean;
  /** A variant played alone in a game that is otherwise for two (bowling by oneself): one player is named, and the result is told by `reason` alone. */
  soloOf?: (variant: string) => boolean;
  /** The table runs in real time: what it reports is never refused for being busy, and nothing is kept for undo. */
  live?: boolean;
  /** A table that runs in real time and can be stopped: a 일시정지 button stands with the tools (and the P key does the same). */
  pausable?: boolean;
  /**
   * Starting positions chosen from pictures: after sitting down, and from 새 게임, a window shows a card for
   * each (`art` is markup, a small picture) instead of a list in the setup panel. `value` is the variant.
   */
  stages?: { value: string; name: string; note: string; art: string }[];
  /**
   * A puzzle laid afresh each time: the panel carries its controls (the stages as buttons, 힌트, 무르기,
   * 처음부터, 다른 퍼즐) instead of the table's corner; no result window comes up, and a solved puzzle
   * offers 다음 스테이지. `hint` is the next move of a way to solve the state, or null when there is none.
   */
  /** `hintText` may depend on the move hinted at, for a puzzle whose hints point at different kinds of things. */
  puzzle?: { hint: (state: S) => Move | null; hintText?: string | ((state: S, move: Move) => string) };
  /**
   * A move given while the table still moves is kept and played the moment it rests, and no pause follows a move.
   * `true` keeps one, the latest (glide cube: the user asked to give pushes ahead); `"all"` keeps every one, played in
   * the order given, one each time the table rests (bulb link: quick taps in a row); a kept move found illegal when
   * its turn comes is refused (with `refusal`'s words) and the rest are dropped. Undo, a restart or the end drops them.
   */
  queueMoves?: boolean | "all";
  /** A puzzle that begins again by itself, a moment after the failure has been seen, when this says the state is one (the user asked for it in glide cube and the laser puzzle). */
  restartOnFail?: (state: S) => boolean;
  /** Why a move of mine is refused, said in the status line until the next move (a piece that may not stand there). */
  refusal?: (state: S, move: Move) => string | null;
  /** The stage window comes up as soon as one sits down, not only from 새 게임. */
  stagesFirst?: boolean;
  /** The tools stand at the lower left as the arrow keys of a keyboard do; each names its place with `area` (up, left, down, right, or drop beside them). */
  /**
   * "arrows": the held tools as arrow keys at the lower left with the rest beside them. "stick": the held tools whose
   * `area` is up, down, left or right become one lever at the lower left (pushed that way, each is held; diagonals hold
   * two), and the other tools stand at the lower right (the user asked for the claw machine).
   */
  toolsLayout?: "arrows" | "stick";
  /** What the button over the table that starts anew is called, and the heading of its window, when it is not 새 게임. */
  newGameLabel?: string;
  /** A key that is a whole move (an arrow that slides the tiles), or null for the usual walk over the points. */
  /** `repeat` is true for the copies a key held down sends. */
  /** `held` says whether Shift is down and where the keyboard's cursor stands (a key that lays a rail from there). */
  keyMove?: (key: string, state: S, repeat?: boolean, held?: { shift: boolean; cursor: number | null }) => Move | null;
  /** A key let go that is a move of its own (an arrow that was held to move something along), on a live table. */
  keyUp?: (key: string, state: S) => Move | null;
  /** The names and colours of the two sides, when they depend on the variant (or on the state shown: the empire chosen). */
  sidesOf?: (variant: string, state?: S) => [string, string];
  colorsOf?: (variant: string) => [string, string];
  /**
   * Names a side for the state shown, where the side alone cannot (several people taking turns as side 0: the nation
   * to move); null keeps the usual name, and "" leaves the status line to the hint alone.
   */
  whoOf?: (state: S, player: number, mode: "local" | "ai") => string | null;
  /** The words of the mode for people at one screen, when it is not 로컬 2인 (more than two may sit down). */
  localLabel?: string;
  /** Who moves first against the computer, when it is not simply side 0. */
  firstNote?: string;
  /** Play online (온라인 멀티): offered as a third mode for a game that sets it. */
  net?: NetSpec<S>;
  /**
   * A setup of the game's own instead of the usual form (축구's two-camp waiting room, the user asked): it is drawn
   * into `host` from the preferences, keeps them through `remember` as they change and sits down through `start` (with
   * the mode "net", the room's window opens). `create` receives the preferences' settings as they are (it checks them).
   */
  ownSetup?: (host: HTMLElement, preferences: PointOptions, remember: (preferences: PointOptions) => void, start: () => void) => void;
  /** What a piece coming to rest sounds like, instead of a tap. */
  contact?: (sound: Sound, state: S) => void;
  /** How the strikes of a shot sound, where a disc, a cushion and a pocket each have their own. */
  knock?: (sound: Sound, kind: "disc" | "cushion" | "pocket", strength: number) => void;
  /** A piece with a single legal move makes it as soon as it is picked. */
  autoSingle?: boolean;
  /** No taking back: something hidden would be learnt from it. */
  noUndo?: boolean;
  /** Where the keyboard starts on the board. */
  keyStart?: (state: S) => number;
  /** True when a move has changed where the keyboard belongs (a new phase): it goes back to `keyStart`. */
  rehome?: (before: S, next: S) => boolean;
  /** A button that plays the only legal move, such as a roll of the die. */
  action?: string;
  /** How the game is operated, when it is not by picking a piece and a destination. */
  help?: string;
  name: string;
  english: string;
  number: string;
  meta: string;
  art: string;
  artClass: string;
  artLabel: string;
  tableLabel: string;
  /** What the game was set up as, in words; `options` are those its `create` received. */
  tableNote: (variant: string, options: GameOptions) => string;
  rulesTitle: string;
  rules: string;
  /** Names of the two sides; side 0 moves first. */
  sides: [string, string];
  variants?: { value: string; label: string }[];
  /** What the variants are called in the setup panel. */
  variantLabel?: string;
  /** Numbers and rules set before the game, passed to `create` as its `options` (none for most games). */
  settings?: PointSetting[];
  /** The variants lay different boards: each choice in the settings window shows its board, pieces set out. */
  variantArt?: boolean;
  /** False to mark only the piece that was picked up, not every piece that can move. */
  showMovable?: boolean;
  startWord: string;
}
interface Navigation {
  header: () => string;
  bindHeader: () => void;
  back: () => void;
  setupHost: HTMLElement;
  preferences: PointOptions;
  remember: (options: PointOptions) => void;
}

/** Whether a setting is offered for a variant and a mode (`settings` of a `PointConfig`). */
/** How many moves a `queueMoves: "all"` screen keeps at most while the table moves. */
const QUEUE_LIMIT = 24;
/** How long a failure stands on the table before a `restartOnFail` puzzle begins again. */
const RESTART_AFTER = 1600;
const offered = (setting: PointSetting, variant: string, mode: PointOptions["mode"]) =>
  !setting.fixed?.includes(variant) && (!setting.ai || mode === "ai") && !(mode === "net" && setting.net === false) && (!setting.local || mode === "local" || mode === "net");
/** A setting's value as it may be used: a whole number within its bounds, a rule on or off, one of its choices; else its own. */
function settled(setting: PointSetting, value: unknown): number | boolean | string {
  if (setting.kind === "number") {
    const n = Math.round(Number(value));
    return Number.isFinite(n) && value !== "" && value !== null ? Math.min(setting.max, Math.max(setting.min, n)) : setting.value;
  }
  if (setting.kind === "flag") return typeof value === "boolean" ? value : setting.value;
  return setting.options.some((o) => o.value === value) ? (value as string) : setting.value;
}
/** What `create` receives: each setting as chosen where it is offered, else at its own value. */
function optionsOf(settings: PointSetting[] | undefined, preferences: PointOptions, mode: PointOptions["mode"]): GameOptions {
  const out: GameOptions = {};
  for (const setting of settings ?? [])
    if ((!setting.local && !(mode === "net" && setting.net === false)) || offered(setting, preferences.variant, mode)) out[setting.id] = offered(setting, preferences.variant, mode) ? settled(setting, preferences.settings?.[setting.id]) : setting.value;
  return out;
}
/** The setup's field for a setting: − value + for a number, a checkbox for a rule, a list (turned into buttons) for a choice. */
function settingField(setting: PointSetting, value: number | boolean | string) {
  const id = `pg-set-${setting.id}`;
  if (setting.kind === "number")
    return `<div class="pg-number" data-setting="${setting.id}"><label for="${id}">${setting.label}</label><div class="stepper"><button type="button" class="step" data-step="-1" aria-label="${setting.label} 줄이기">−</button><input type="number" id="${id}" min="${setting.min}" max="${setting.max}" step="1" value="${value}" inputmode="numeric"><button type="button" class="step" data-step="1" aria-label="${setting.label} 늘리기">+</button></div><small>${setting.note ?? `${setting.min}~${setting.max}`}</small></div>`;
  if (setting.kind === "flag")
    return `<label class="rule-option" data-setting="${setting.id}"><input type="checkbox" id="${id}" ${value ? "checked" : ""}> ${setting.label}${setting.note ? `<small>${setting.note}</small>` : ""}</label>`;
  return `<label data-setting="${setting.id}">${setting.label}<select id="${id}">${setting.options.map((o) => `<option value="${o.value}" ${o.value === value ? "selected" : ""}>${o.label}</option>`).join("")}</select></label>`;
}
/** Mounts a point-board game: its setup panel in the collection, then its table. */
export function mountPointGame<S>(root: HTMLElement, nav: Navigation, config: PointConfig<S>): TableController {
  // The game the screen plays: online a game with hidden things may play its views with words of its own (`HiddenView.game`).
  let game = config.game;
  const sound = new Sound();
  let preferences = { ...nav.preferences },
    // The game is played as for people at one screen online as well; `net` tells the room apart.
    mode: "local" | "ai" = preferences.mode === "ai" ? "ai" : "local",
    variant = preferences.variant,
    level = preferences.level,
    // The numbers and rules the game now on the table was set up with (none for most games).
    options = config.ownSetup ? { ...(preferences.settings ?? {}) } : optionsOf(config.settings, preferences, config.solo || config.computerOnly ? "ai" : mode),
    state = game.create(variant, options),
    // What the panel describes: the last state whose pieces have come to rest.
    shown = state,
    past: S[] = [],
    spec: BoardSpec | null = config.board?.(variant) ?? null,
    view: PointView<S> | null = null,
    disposed = false,
    generation = 0,
    lockedUntil = 0,
    /** Moves given ahead (`queueMoves`: one with `true`, any number with "all"), played once the table rests. */
    queued: Move[] = [],
    announced = false,
    thinking = false,
    paused = false,
    // A puzzle: the move a hint points at, a line for the panel, and which puzzle of the stage this is.
    hinted: Move | null = null,
    notice = "",
    // Why a move of mine was refused (a game with `refusal`), told while the state it was refused in stands.
    warned: { state: S; text: string } | null = null,
    stageNo = 1,
    // The points chosen so far toward a move, and the keyboard's place on the board.
    chosen: { from?: number; to?: number } = {},
    cursor: number | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // A game online: its room (null at one screen or against the computer), the room's window while it is open,
  // the states the room has told and the table has still to show (each in turn, once the table rests), a move of
  // mine sent to the host and not yet answered, and why the host is gone.
  let net: { room: AnyRoom<S> } | null = null,
    // A real-time table's stream online (`live.ts`), one a game of the room; null otherwise.
    live: LiveSession | null = null,
    lobby: Lobby | null = null,
    inbox: S[] = [],
    sending = false,
    lost = "";
  const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!disposed) fn();
    }, ms);
    timers.add(timer);
  };
  const over = (s: S = state) => game.winner(s) !== null;
  const solo = !!config.solo,
    alone = solo || !!config.computerOnly,
    // 온라인 멀티 is offered to a game that has it, a game against the computer only included (each person has a device).
    wifi = !!config.net && !solo;
  const privateTurns = () => !net && mode === "local" ? config.privateTurns : undefined;
  let handingOver = false;
  const computerTurn = (s: S = state) => (net ? netComputer(s) : mode === "ai" && !solo && game.turn(s) === 1 && !over(s));
  const sides = () => config.sidesOf?.(variant, shown) ?? config.sides;
  /** Played alone: the game is for one, or this variant of it is. */
  const lone = () => solo || !!config.soloOf?.(variant);
  const who = (player: number) => {
    const name = (net ? netWho(player) : null) ?? config.whoOf?.(shown, player, mode);
    if (name != null) return name;
    if (lone()) return "나";
    const side = sides()[player];
    if (mode === "local") return `${side} (플레이어 ${player + 1})`;
    const role = player === 0 ? "나" : "컴퓨터";
    const levelText = player === 0 ? "" : ` · ${LEVELS[level].label}`;
    return role + levelText + (side && side !== role ? ` (${side})` : "");
  };
  function stop() {
    generation++;
    thinking = false;
    timers.forEach(clearTimeout);
    timers.clear();
    view?.dispose();
    view = null;
  }
  function setup(host = nav.setupHost) {
    if (host === nav.setupHost) stop();
    else if (config.stages) return stagePicker(host);
    else if (net) return netNewGame(host);
    if (config.ownSetup)
      return config.ownSetup(
        host,
        { ...preferences },
        (chosen) => {
          preferences = { ...chosen };
          nav.remember({ ...preferences });
        },
        () => start(),
      );
    host.innerHTML = `<section class="featured"><div class="feature-copy"><span class="game-number">${config.number}</span><h2>${config.name} <span>${config.english}</span></h2><div class="game-meta">${config.meta}</div><div class="mode-select" ${alone && !wifi ? "hidden" : ""}><label><input type="radio" name="pg-mode" value="ai"> AI 대전</label>${alone ? "" : `<label title="${config.localLabel ?? "한 기기에서 함께 플레이"}"><input type="radio" name="pg-mode" value="local"> 로컬 멀티</label>`}${config.net ? `<label><input type="radio" name="pg-mode" value="net"> 온라인 방 만들기</label>` : ""}</div><div class="ai-options">${config.variants ? `<label>${config.variantLabel ?? "종류"}<select id="pg-variant">${config.variants.map((v) => `<option value="${v.value}" ${preferences.variant === v.value ? "selected" : ""}>${v.label}</option>`).join("")}</select></label>` : ""}${(config.settings ?? []).map((s) => settingField(s, settled(s, preferences.settings?.[s.id]))).join("")}<label id="pg-level-field">AI 난이도<select id="pg-level">${(Object.keys(LEVELS) as Level[]).map((l) => `<option value="${l}" ${preferences.level === l ? "selected" : ""}>${LEVELS[l].label}</option>`).join("")}</select></label></div><small id="pg-options" class="session-note" hidden>${config.firstNote ?? `AI 대전에서는 내가 ${config.sides[0]}으로 먼저 둡니다.`}</small><button id="pg-start" class="primary">${config.startWord} <span>↗</span></button></div><div class="feature-art ${config.artClass}" role="img" aria-label="${config.artLabel}">${config.art}</div></section>`;
    const radios = document.querySelectorAll<HTMLInputElement>("input[name=pg-mode]");
    /** The game's own settings as the form has them, each shown only where it is offered. */
    const readSettings = () => {
      if (!config.settings) return preferences.settings;
      const out: GameOptions = { ...preferences.settings };
      for (const setting of config.settings) {
        const field = host.querySelector<HTMLElement>(`[data-setting="${setting.id}"]`),
          input = host.querySelector<HTMLInputElement & HTMLSelectElement>(`#pg-set-${setting.id}`);
        if (!field || !input) continue;
        const value = settled(setting, setting.kind === "flag" ? input.checked : input.value);
        // A number half typed (nothing, or "1" on the way to "12") keeps what was set before it.
        if (setting.kind !== "number" || (input.value !== "" && Number(input.value) >= setting.min && Number(input.value) <= setting.max)) out[setting.id] = value;
        if (setting.kind === "number") {
          const now = settled(setting, out[setting.id]) as number;
          field.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = now <= setting.min;
          field.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = now >= setting.max;
        }
        const checked = [...radios].find((r) => r.checked)?.value as PointOptions["mode"] | undefined;
        field.hidden = !offered(setting, document.getElementById("pg-variant") ? $<HTMLSelectElement>("pg-variant").value : preferences.variant, (alone && checked !== "net") || checked === "ai" ? "ai" : checked === "net" ? "net" : "local");
      }
      return out;
    };
    const remember = () => {
      preferences = {
        mode: [...radios].find((r) => r.checked)!.value as PointOptions["mode"],
        variant: document.getElementById("pg-variant") ? $<HTMLSelectElement>("pg-variant").value : preferences.variant,
        level: $<HTMLSelectElement>("pg-level").value as Level,
        ...(config.settings ? { settings: readSettings() } : preferences.settings ? { settings: preferences.settings } : {}),
      };
      $("pg-options").hidden = solo || preferences.mode !== "ai";
      // Online the host's computer may take a seat: its strength is chosen here too.
      $("pg-level-field").hidden = solo || preferences.mode !== "ai";
      nav.remember({ ...preferences });
    };
    if (alone && !(wifi && preferences.mode === "net")) preferences = { ...preferences, mode: "ai" };
    radios.forEach((r) => {
      r.checked = r.value === preferences.mode;
      r.onchange = remember;
    });
    if (document.getElementById("pg-variant")) {
      const variant = $("pg-variant");
      variant.onchange = remember;
      // Even if the remembered variant hides its extra settings, another may reveal them.
      variant.toggleAttribute("data-dependent-variant", !!config.settings?.some(setting => setting.fixed?.length));
    }
    // Each board a variant lays is shown on its choice (the settings window's buttons take `data-icon`).
    if (config.variantArt)
      for (const option of host.querySelectorAll<HTMLOptionElement>("#pg-variant option")) {
        const art = boardPicture(option.value);
        if (art) option.dataset.icon = art;
      }
    $("pg-level").onchange = remember;
    $("pg-options").hidden = solo || preferences.mode !== "ai";
    $("pg-level-field").hidden = solo || preferences.mode !== "ai";
    // A game's own numbers: − and + step within bounds, a typed number counts once it is whole and in bounds (and is
    // brought within them when the field is left); rules and choices are remembered as they change.
    for (const setting of config.settings ?? []) {
      const input = host.querySelector<HTMLInputElement & HTMLSelectElement>(`#pg-set-${setting.id}`);
      if (!input) continue;
      if (setting.kind === "number") {
        host.querySelectorAll<HTMLButtonElement>(`[data-setting="${setting.id}"] button.step`).forEach(
          (button) =>
            (button.onclick = () => {
              const now = settled(setting, preferences.settings?.[setting.id] ?? setting.value) as number;
              input.value = String(settled(setting, now + Number(button.dataset.step)));
              remember();
            }),
        );
        input.oninput = remember;
        input.onchange = () => {
          input.value = String(settled(setting, input.value === "" ? (preferences.settings?.[setting.id] ?? setting.value) : input.value));
          remember();
        };
      } else input.onchange = remember;
    }
    if (config.settings) preferences = { ...preferences, settings: readSettings() };
    // A game with stages offers its cards here too, so the window a game is entered through chooses the stage as
    // well; the start keeps the one laid. A game that has nothing else to set (`stagesFirst`: the puzzles for one)
    // is entered through its stage window itself (the user asked to have the two windows made one): the cards as
    // that window shows them, and the start where its 계속하기 stood.
    const merged = !!config.stages && !!config.stagesFirst;
    $("pg-start").onclick = () => {
      stageNo = 1;
      start(merged ? false : undefined);
    };
    if (config.stages) {
      $("pg-start").insertAdjacentHTML("beforebegin", stageCards());
      bindStages(host);
    }
    if (merged) {
      host.querySelector(".featured")?.classList.add("stage-entry");
      $("pg-start").dataset.entryAction = "";
    }
  }
  /**
   * A small picture of the board a variant lays, drawn by the board's own `paint` on its own ground, with the pieces
   * where they start: the settings window shows it on the variant's button (the user asked to see the maps).
   */
  function boardPicture(value: string) {
    const spec = config.board?.(value),
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d");
    if (!spec || !ctx) return null;
    const size = 144,
      unit = size / (spec.half * 2),
      px = (x: number, z: number): [number, number] => [size / 2 + x * unit, size / 2 + z * unit];
    canvas.width = canvas.height = size;
    ctx.fillStyle = spec.theme === "yard" ? "#d2b282" : spec.theme === "wood" ? "#c99a66" : "#18263a";
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, size * 0.12);
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = spec.theme === "yard" ? "#4a321a" : INK[spec.theme];
    ctx.lineWidth = unit * (spec.theme === "yard" ? 0.16 : 0.06);
    ctx.lineCap = ctx.lineJoin = "round";
    spec.paint(ctx, px, unit);
    const owners = game.owners(game.create(value)),
      colors = spec.colors ?? config.colorsOf?.(value) ?? config.colors ?? ["#16181a", "#efe7d6"];
    spec.points.forEach((p, i) => {
      const owner = owners[i];
      if (owner !== 0 && owner !== 1) return;
      ctx.beginPath();
      ctx.arc(...px(p.x, p.z), Math.max(spec.radius * unit, 4), 0, Math.PI * 2);
      ctx.fillStyle = colors[owner];
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.stroke();
    });
    return `<img class="board-map" src="${canvas.toDataURL("image/png")}" alt="">`;
  }
  /** Selecting a stage previews the choice. Only Start commits a new game. */
  function stagePicker(host: HTMLElement) {
    const dialog = host.closest("dialog");
    if (dialog) {
      dialog.querySelector("h2")!.textContent = config.newGameLabel ?? "스테이지 선택";
      dialog.querySelector(".setup-note")!.textContent = "하고 싶은 배치를 고르세요.";
    }
    host.innerHTML = stageCards(preferences.variant) + '<button class="primary">새 게임 시작</button>';
    bindStages(host);
    host.querySelector<HTMLButtonElement>("button.primary")!.onclick = () => {
      stageNo = 1;
      start(false);
    };
  }
  function stageCards(current?: string) {
    return `<div class="stage-grid">${config.stages!.map(stage => {
      const selected = stage.value === current;
      return `<button type="button" class="stage-card${selected ? " current" : ""}" aria-pressed="${selected}" data-stage="${stage.value}"><span class="stage-art" aria-hidden="true">${stage.art}</span><b>${stage.name}</b><small>${stage.note}</small></button>`;
    }).join("")}</div>`;
  }
  function bindStages(host: HTMLElement) {
    const cards = host.querySelectorAll<HTMLButtonElement>(".stage-card");
    cards.forEach(card => {
      card.onclick = () => {
        for (const item of cards) {
          item.classList.toggle("current", card === item);
          item.setAttribute("aria-pressed", String(card === item));
        }
      };
    });
    // The entry footer may move the start button out of the form. Keep the
    // original handler and read the selection before that handler starts play.
    const startButton = host.querySelector<HTMLButtonElement>("button.primary")!;
    startButton.addEventListener("click", () => {
      const variant = host.querySelector<HTMLElement>(".stage-card.current")?.dataset.stage;
      if (variant) {
        preferences = { ...preferences, variant };
        nav.remember({ ...preferences });
      }
    }, true);
  }
  function start(pick = !!config.stages && !!config.stagesFirst) {
    // Online the room's window comes first; the game begins when the host starts it.
    if (wifi && preferences.mode === "net") return openRoom();
    leaveRoom();
    game = config.game;
    mode = alone || preferences.mode === "ai" ? "ai" : "local";
    variant = preferences.variant;
    level = preferences.level;
    options = config.ownSetup ? { ...(preferences.settings ?? {}) } : optionsOf(config.settings, preferences, mode);
    state = shown = privateTurns()?.create() ?? game.create(variant, options);
    spec = config.board?.(variant) ?? null;
    past = [];
    chosen = {};
    cursor = null;
    hinted = null;
    notice = "";
    announced = false;
    lockedUntil = 0;
    queued = [];
    sound.unlock();
    screen();
    // A game with stages asks which, in a window over the table it has just laid.
    if (pick === true) setupDialog(setup);
  }
  const model = (s: S) => ({ owners: game.owners(s), crowned: game.crowned?.(s), moveId: game.ply(s), effect: game.effect(s) });
  function screen() {
    stop();
    handingOver = false;
    paused = false;
    const side = (p: number) =>
      `<li id="pg-side-${p}"${solo && p ? " hidden" : ""}><i class="yut-dot" style="background:${(spec?.colors ?? config.colorsOf?.(variant) ?? config.colors ?? ["#16181a", "#b9b3a4"])[p]}"></i><b>${escapeHtml(who(p))}</b><span id="pg-count-${p}"></span></li>`;
    root.innerHTML =
      nav.header() +
      `<main class="game-layout yacht-game point-game${config.shape ? ` board-${config.shape}` : ""}${config.noPanel ? " no-panel" : ""}${solo ? " solo" : ""}${config.toolsLayout ? ` tools-${config.toolsLayout}` : ""}${config.panel ? ` panel-${config.panel}` : ""}"><div class="game-top"><div><button class="text-button" id="back">← 컬렉션</button><h1>${config.name} <small>${config.english.toUpperCase()}</small></h1></div><div class="game-actions"><button id="rules">게임 방법</button><button id="restart">새 게임</button></div></div><div class="table-layout"><section class="board-area"><div class="board-label"><span>${config.tableLabel}</span><span>${config.tableNote(variant, options)}</span></div><div id="board"></div><div class="pg-tools">${(config.tools ?? []).map((tool, i) => `<button id="pg-tool-${i}" class="pg-tool${tool.assist ? " pg-assist" : ""}${tool.onBoard ? " sr-only" : ""}"${tool.area ? ` style="grid-area:${tool.area}"` : ""}${tool.name ? ` aria-label="${tool.name}"` : ""} hidden>${tool.label}</button>`).join("")}</div><div class="board-bottom"><span>✦ WORLD TABLE GAMES</span><span id="move-count">0수</span></div></section><aside class="game-sidebar yd-sidebar pg-sidebar"><div id="turn" role="status" aria-live="polite"></div><ul class="yut-sides">${side(0)}${side(1)}</ul>${config.puzzle ? `<div class="puzzle-panel"><p class="puzzle-stage" id="pz-stage"></p><div class="puzzle-levels" role="group" aria-label="난이도">${(config.stages ?? []).map((stage) => `<button class="puzzle-level" data-stage="${stage.value}" aria-pressed="${stage.value === variant}"><b>${stage.name}</b><small>${stage.note}</small></button>`).join("")}</div><div class="puzzle-actions"><button id="pz-hint">힌트</button><button id="pg-undo">무르기</button><button id="pz-restart">처음부터</button><button id="pz-new">다른 퍼즐</button></div><button id="pz-next" class="primary" hidden>다음 스테이지 →</button></div>` : ""}<div class="yd-controls">${config.action ? `<button id="pg-action" class="primary">${config.action}</button>` : ""}${config.puzzle ? "" : `<button id="pg-undo" ${config.action || config.noUndo ? "hidden" : ""}>무르기</button>`}<p id="pg-note" class="input-help"></p><p class="input-help">${config.help ?? "마우스·터치: 말을 누른 뒤 갈 곳을 누릅니다<br>키보드: 판을 선택하고 방향키·Enter, Escape로 취소"}</p></div><div id="pg-result" class="yd-result" hidden><p id="pg-final"></p><button id="pg-again" class="primary">다시 플레이</button></div></aside></div></main>`;
    nav.bindHeader();
    if (net) dressNet();
    $("back").onclick = nav.back;
    $("rules").onclick = () => guideDialog(config.rulesTitle, config.rules);
    // The puzzle level picker stays in the panel. Shared actions move to the bottom toolbar.
    let resumeLive: (() => void) | undefined;
    const activeSettings = preferences;
    const replay = () => {
      preferences = activeSettings;
      if (config.puzzle && past.length) {
        restartPuzzle();
      } else {
        if (!config.puzzle) stageNo = 1;
        start(false);
      }
    };
    dress(setup, replay, config.puzzle ? [] : ["#pg-action", "#pg-undo"], (on, help) => {
      if (config.pausable && live && !over()) {
        if (on) resumeLive = pauseForMenu(live, help);
        else {
          resumeLive?.();
          resumeLive = undefined;
        }
      } else if (config.pausable && on !== paused) togglePause();
      if (!on) update();
    });
    trackLevel(!net && mode === "ai" && !lone() ? level : undefined);
    if (config.puzzle) {
      document.querySelectorAll<HTMLButtonElement>(".puzzle-level").forEach(
        (button) =>
          (button.onclick = () => {
            preferences = { ...preferences, variant: button.dataset.stage! };
            nav.remember({ ...preferences });
            stageNo = 1;
            start(false);
          }),
      );
      $("pz-hint").onclick = () => {
        if (busy() || over()) return;
        hinted = config.puzzle!.hint(state);
        chosen = {};
        notice = hinted ? "" : "여기서는 풀 수 없습니다. 무르기로 되돌려 보세요.";
        update();
      };
      $("pz-restart").onclick = () => {
        if (busy() || !past.length) return;
        restartPuzzle();
      };
      $("pz-new").onclick = () => start(false);
      $("pz-next").onclick = () => {
        stageNo++;
        start(false);
      };
    }
    $("pg-again").onclick = () => setupDialog(setup);
    $("pg-undo").onclick = undo;
    if (config.action) $("pg-action").onclick = () => pick(game.moves(state)[0]?.to ?? -1);
    // On a table that runs by itself a button is a move at once, whatever else is going on.
    (config.tools ?? []).forEach((tool, i) => {
      const button = $(`pg-tool-${i}`),
        made = (to: number) => commit({ from: -1, to, extra: -1 });
      if (!(config.live && tool.release !== undefined)) {
        button.onclick = () => (config.live ? made(tool.point) : pick(tool.point));
        return;
      }
      // Held: pressed it pushes, let go it stops; a click from the keyboard is a short push.
      const release = tool.release;
      let held = false;
      const up = () => {
        if (!held) return;
        held = false;
        made(release);
      };
      button.onpointerdown = (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        held = true;
        made(tool.point);
      };
      button.onpointerup = button.onpointercancel = button.onlostpointercapture = up;
      button.oncontextmenu = (e) => e.preventDefault();
      button.onclick = (e) => {
        if (e.detail !== 0) return;
        made(tool.point);
        later(() => made(release), 300);
      };
    });
    if (config.toolsLayout === "stick") lever();
    lay();
  }
  /** The table itself: the game's view (or the board of points) laid in `#board` and shown the state. */
  function lay() {
    try {
      if (config.view) view = config.view($("board"), autoQuality(), variant, mode, level, !!net, live);
      else {
        const board = new PointBoardView($("board"), autoQuality(), spec!);
        view = {
          renderer: board.renderer,
          get animating() {
            return board.animating;
          },
          set onContact(fn: () => void) {
            board.onContact = fn;
          },
          set onSettled(fn: () => void) {
            board.onSettled = fn;
          },
          set onPick(fn: (point: number) => void) {
            board.onPick = fn;
          },
          sync: (s, animate) => board.sync(model(s), animate),
          setMarks: (marks) => board.setMarks(marks),
          setQuality: (quality) => board.setQuality(quality),
          dispose: () => board.dispose(),
        } as PointView<S>;
      }
      view.onContact = () => (config.contact ? config.contact(sound, state) : sound.tap());
      view.onRoll = (count, land) => sound.dice(count, land);
      if (config.knock) view.onKnock = (kind, strength) => config.knock!(sound, kind, strength);
      view.onSettled = present;
      view.onPick = pick;
      view.onMove = (move) => commit(move);
      if (net) {
        view.onLiveShot = (move) => {
          if (net && netMine()) net.room.preview(move);
        };
        seatView();
      }
      const canvas = view.renderer.domElement;
      canvas.tabIndex = 0;
      canvas.setAttribute("aria-label", `${config.name} 판`);
      canvas.addEventListener("keydown", key);
      canvas.addEventListener("keyup", keyUp);
      if (paused) view.setPaused?.(true);
      view.sync(state, false);
      // Keys that are moves must work from the start, without a first click on the table.
      if (config.keyMove || config.live || config.pausable) canvas.focus({ preventScroll: true });
    } catch {
      view?.dispose();
      view = null;
      $("board").innerHTML =
        '<div class="webgl-error"><h2>3D 화면을 시작할 수 없습니다</h2><p>WebGL을 지원하는 브라우저에서 하드웨어 가속을 확인해 주세요.</p></div>';
    }
    present();
  }
  /** A cheer held until the table rests (`cheerOnRest`). */
  let waitingCheer: string | null = null;
  /** A set's result held the same way. */
  let waitingSet: SetResult | null = null;
  const busy = () =>
    handingOver ||
    !!view?.animating ||
    state !== shown ||
    thinking ||
    performance.now() < lockedUntil ||
    !!document.querySelector("dialog[open]");
  function apply(next: S) {
    hinted = null;
    notice = "";
    warned = null;
    const shout = config.cheer?.(state, next, mode);
    if (shout && config.cheerOnRest && view) waitingCheer = shout;
    else if (shout) cheer(shout);
    const set = game.winner(next) === null ? config.setResult?.(state, next, mode, net ? net.room.mySeat : undefined) : null;
    if (set && config.cheerOnRest && view) waitingSet = set;
    else if (set) interlude(set.outcome, set.word, set.detail);
    if (cursor !== null && config.rehome?.(state, next)) cursor = config.keyStart?.(next) ?? cursor;
    state = next;
    chosen = {};
    if (view) view.sync(state);
    else present();
    update();
  }
  /** The legal moves that agree with the points chosen so far. */
  const open = (all: readonly Move[]) =>
    all.filter(
      (m) => (chosen.from === undefined || m.from === chosen.from) && (chosen.to === undefined || m.to === chosen.to),
    );
  /** What the next tap chooses: a piece, a destination, or a piece to take. */
  function stage(all: readonly Move[]): { field: "from" | "to" | "extra"; points: number[] } {
    const moves = open(all),
      distinct = (values: number[]) => [...new Set(values)];
    if (chosen.from === undefined && moves.some((m) => m.from >= 0))
      return { field: "from", points: distinct(moves.map((m) => m.from)) };
    if (chosen.to === undefined) return { field: "to", points: distinct(moves.map((m) => m.to)) };
    return { field: "extra", points: distinct(moves.map((m) => m.extra)) };
  }
  /** A tap on a point (or -1): the choice it completes is played at once. */
  function pick(point: number) {
    if (busy() || computerTurn() || over()) return;
    if (net && !netMine()) return netWarn();
    hinted = null;
    // A move that needs no piece (a tool, a draw) is played from wherever the choice stands.
    const all = game.moves(state);
    const { field, points } = stage(all);
    const direct = all.filter((m) => m.from === -1 && m.to === point && m.extra === -1);
    if (direct.length === 1 && field === "from") return commit(direct[0]);
    if (!points.includes(point)) {
      // Another of my pieces changes the choice; anything else clears it.
      const first = all.some((m) => m.from === point);
      chosen = first && point !== chosen.from ? { from: point } : {};
      update();
      return;
    }
    if (field === "from") chosen = { from: point };
    else if (field === "to") chosen = { ...chosen, to: point };
    const moves = open(all),
      move: Move | undefined =
        field === "extra"
          ? moves.find((m) => m.extra === point)
          : (field === "to" || (field === "from" && config.autoSingle)) && moves.length === 1
            ? moves[0]
            : undefined;
    if (!move) {
      update();
      return;
    }
    commit(move);
  }
  /** Plays a move of mine. */
  /** Stops the table's clock, or lets it run again. */
  /** The "stick" layout's lever: the held tools of the four ways, pressed and let go as the knob is pushed and comes back. */
  function lever() {
    const ways = (config.tools ?? []).map((tool, i) => ({ tool, i })).filter(({ tool }) => tool.release !== undefined && ["up", "down", "left", "right"].includes(tool.area ?? ""));
    if (!ways.length) return;
    const area = document.querySelector<HTMLElement>("main.game-layout .board-area")!,
      stick = document.createElement("div");
    stick.className = "pg-stick";
    stick.setAttribute("aria-hidden", "true");
    stick.innerHTML = `<i class="pg-knob"></i>`;
    area.append(stick);
    const knob = stick.querySelector<HTMLElement>(".pg-knob")!,
      held = new Set<string>(),
      made = (to: number) => commit({ from: -1, to, extra: -1 });
    let pointer: number | null = null;
    const hold = (want: Set<string>) => {
      for (const { tool } of ways) {
        const way = tool.area!;
        if (want.has(way) && !held.has(way)) {
          held.add(way);
          made(tool.point);
        } else if (!want.has(way) && held.has(way)) {
          held.delete(way);
          made(tool.release!);
        }
      }
    };
    const move = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return;
      const box = stick.getBoundingClientRect(),
        r = box.width / 2,
        dx = (e.clientX - box.left - r) / (r * 0.7),
        dy = (e.clientY - box.top - r) / (r * 0.7),
        len = Math.hypot(dx, dy),
        k = len > 1 ? 1 / len : 1,
        x = dx * k,
        y = -dy * k,
        want = new Set<string>();
      if (len >= 0.3) {
        if (x > 0.38) want.add("right");
        if (x < -0.38) want.add("left");
        if (y > 0.38) want.add("up");
        if (y < -0.38) want.add("down");
      }
      knob.style.translate = `${x * r * 0.55}px ${-y * r * 0.55}px`;
      stick.classList.toggle("on", want.size > 0);
      hold(want);
    };
    const end = (e: PointerEvent) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      knob.style.translate = "";
      stick.classList.remove("on");
      hold(new Set());
    };
    stick.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      pointer = e.pointerId;
      try {
        stick.setPointerCapture(e.pointerId);
      } catch {
        // Gone already.
      }
      move(e);
    });
    stick.addEventListener("pointermove", move);
    stick.addEventListener("pointerup", end);
    stick.addEventListener("pointercancel", end);
    stick.addEventListener("lostpointercapture", end);
    stick.addEventListener("contextmenu", (e) => e.preventDefault());
    // The arrows the lever stands for stay for the keyboard and for readers, out of sight.
    for (const { i } of ways) $(`pg-tool-${i}`).classList.add("pg-way");
  }
  function togglePause() {
    if (!config.pausable || over()) return;
    // Online a pause is the room's: anyone seated pauses (or lets run) the table for everyone.
    if (live) {
      if (live.seat !== null) live.pause(!paused);
      return;
    }
    paused = !paused;
    view?.setPaused?.(paused);
    update();
    // The keys go on being heard by the table.
    if (!paused) view?.renderer.domElement.focus({ preventScroll: true });
  }
  /** Plays a move of mine; false when it was refused (or could not be played now). `ahead` is a move kept in the queue whose turn has come. */
  function commit(move: Move, ahead = false): boolean {
    if (net) return netCommit(move);
    if (config.queueMoves && !paused && !over() && ((busy() && state !== shown) || (!ahead && config.queueMoves === "all" && queued.length))) {
      // Still moving: kept and played the moment the table rests (after those given before it, with "all").
      if (config.queueMoves === "all") {
        if (queued.length < QUEUE_LIMIT) queued.push(move);
      } else queued = [move];
      return true;
    }
    if (paused || (!config.live && busy()) || computerTurn() || over()) return false;
    const next = game.play(state, move, cryptoRandom);
    if (!next) {
      // A game that says why a move is refused has it said in the status line.
      const text = config.refusal?.(state, move);
      if (text) {
        warned = { state, text };
        hinted = null;
        update();
      }
      view?.refused?.(move);
      return false;
    }
    sound.unlock();
    if (config.live) {
      apply(next);
      return true;
    }
    // In a game without undo, a choice that is not yet a move (a bet being set, a ball put down by hand) is followed by no pause.
    // Where undo exists everything is kept for it, moves that leave the count alone included (ships being laid).
    if (!config.noUndo || game.ply(next) !== game.ply(state)) {
      past.push(state);
      if (!config.queueMoves) {
        lockedUntil = performance.now() + 200;
        later(update, 220);
      }
    }
    apply(next);
    return true;
  }
  /** Arrow keys walk the points of the board; Enter taps the one under the cursor. */
  function key(e: KeyboardEvent) {
    if (config.pausable && (e.key === "p" || e.key === "P" || e.key === "ㅔ")) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) {
        if (capturing() || (live && paused)) togglePause();
        else $("pg-pause").click();
      }
      return;
    }
    const direct = config.keyMove?.(e.key, state, e.repeat, { shift: e.shiftKey, cursor });
    if (direct) {
      e.preventDefault();
      e.stopPropagation();
      commit(direct);
      return;
    }
    const steps: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (e.key === "Escape") {
      chosen = {};
      update();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (cursor !== null) pick(cursor);
    } else if (steps[e.key]) {
      e.preventDefault();
      const points = spec?.points ?? config.keyPoints?.(state) ?? [];
      if (!points.length) return;
      // A game may give a point no place (NaN) where the keyboard may not stand (a mahjong tile not free): a cursor
      // left on one (by an undo) starts again from `keyStart`. Other games' points are all placed.
      if (cursor !== null && !Number.isFinite(points[cursor]?.x)) cursor = null;
      const start = config.keyStart?.(state) ?? 0,
        here = points[cursor ?? start],
        [dx, dz] = steps[e.key];
      let best = cursor ?? start,
        cost = Infinity;
      if (cursor !== null)
        points.forEach((p, i) => {
          const along = (p.x - here.x) * dx + (p.z - here.z) * dz,
            across = Math.abs((p.x - here.x) * dz) + Math.abs((p.z - here.z) * dx);
          // The nearest point lying mostly in that direction.
          if (along > 0.05 && across <= along * 1.6 && along + across * 2 < cost) {
            cost = along + across * 2;
            best = i;
          }
        });
      cursor = best;
      update();
    }
  }
  /** A key let go: a move only on a table that asks for it (an arrow held to steer). */
  function keyUp(e: KeyboardEvent) {
    const made = config.keyUp?.(e.key, state);
    if (!made) return;
    e.preventDefault();
    e.stopPropagation();
    commit(made);
  }
  function undo() {
    if (net) return netUndo();
    queued = [];
    if (busy() || !past.length) return;
    // Against the computer, go back to my own last turn.
    let back = past.pop()!;
    while (mode === "ai" && game.turn(back) !== 0 && past.length) back = past.pop()!;
    generation++;
    state = shown = back;
    chosen = {};
    hinted = null;
    notice = "";
    announced = false;
    if (view) view.sync(state, false);
    else present();
  }
  function computer() {
    if (thinking || !computerTurn() || state !== shown) return;
    thinking = true;
    const current = generation;
    update();
    later(function think() {
      // A local computer waits while the pause menu or a follow-up dialog is open.
      if (!net && current === generation && (paused || document.querySelector("dialog[open]"))) return later(think, 125);
      // Online with hidden things the computer plays its seat from that seat's own view.
      if (net && hidden) return netHiddenComputer(current);
      const move =
          current === generation && computerTurn()
            ? game.choose
              ? game.choose(state, level, cryptoRandom)
              : choose(game, state, LEVELS[level].budget, LEVELS[level].depth, undefined, LEVELS[level].slip)
            : null,
        next = move && game.play(state, move, cryptoRandom);
      thinking = false;
      if (current !== generation || !next) {
        update();
        return;
      }
      // Online the host's computer moves through the room, which tells every device (this one included).
      if (net) {
        if ((net.room as HostRoom<S>).play(move!, netComputerSeat(state) ?? netRules().toMove(state))) update();
        return;
      }
      past.push(state);
      apply(next);
    }, 450 + (config.ponder?.(state) ?? 0));
  }
  /** Back to the puzzle as it was laid (처음부터, or by itself after a failure where `restartOnFail` says so). */
  function restartPuzzle(manual = true) {
    if (manual) trackStart($("board").closest<HTMLElement>("main.game-layout")!, document.documentElement.dataset.game ?? "");
    queued = [];
    generation++;
    state = shown = past[0];
    past = [];
    chosen = {};
    hinted = null;
    notice = "";
    announced = false;
    if (view) view.sync(state, false);
    else present();
  }
  function handOver(prompt: string) {
    // The view has already hidden the fleet. Block input and erase all undo history from the other seat.
    past = [];
    queued = [];
    cursor = null;
    handingOver = true;
    const main = root.querySelector<HTMLElement>(".game-layout")!,
      table = main.querySelector<HTMLElement>(".table-layout")!,
      cover = document.createElement("section"),
      side = game.turn(state);
    table.inert = true;
    cover.className = "turn-cover";
    cover.setAttribute("aria-labelledby", "turn-recipient");
    cover.innerHTML = `<span>기기를 넘겨주세요</span><h2 id="turn-recipient"></h2><p></p><button type="button">내 해도 보기</button>`;
    cover.querySelector("h2")!.textContent = `플레이어 ${side + 1} · ${config.sides[side]}`;
    cover.querySelector("p")!.textContent = prompt;
    const ready = cover.querySelector("button")!;
    main.append(cover);
    ready.focus({ preventScroll: true });
    ready.onkeydown = (e) => { if (e.repeat) e.preventDefault(); };
    ready.onclick = () => {
      if (!handingOver || !cover.isConnected || disposed) return;
      view?.revealTurn?.(side);
      table.inert = false;
      handingOver = false;
      cover.remove();
      view?.renderer.domElement.focus({ preventScroll: true });
      update();
    };
  }
  /** Everything has come to rest: describe the current state. */
  function present() {
    if (disposed) return;
    const privacy = privateTurns();
    if (privacy && !over() && game.turn(shown) !== game.turn(state)) handOver(privacy.prompt(state));
    shown = state;
    if (waitingCheer) {
      cheer(waitingCheer);
      waitingCheer = null;
    }
    if (waitingSet) {
      // Only while the set it tells of still stands (not taken back, the match not over or begun again).
      if (game.winner(state) === null && game.ply(state) > 0) interlude(waitingSet.outcome, waitingSet.word, waitingSet.detail);
      waitingSet = null;
    }
    update();
    // Online a move the room told while the table was moving is shown now.
    if (drain()) return;
    if (queued.length) {
      // The next move given ahead; with "all", a refused one drops those after it, and none is played after the end.
      const move = queued.shift()!;
      if (over() || busy() || !commit(move, true)) queued = [];
    }
    if (config.puzzle && config.restartOnFail?.(state) && past.length) {
      const failed = state;
      setTimeout(() => {
        // Only if nothing has happened since (no undo, no new puzzle, no window over the table).
        if (disposed || state !== failed || busy() || document.querySelector("dialog[open]")) return;
        restartPuzzle(false);
        notice = "실패해서 처음부터 다시 시작했습니다.";
        update();
      }, RESTART_AFTER);
    }
    if (over() && !announced) {
      announced = true;
      if (config.bankrupt?.(state)) bankrupt(undefined, () => sound.thud());
      else if ((mode === "ai" && !net && game.winner(state) === 1) || (net && netOutcome(state) === "lose")) sound.lose();
      else sound.win();
    }
    computer();
  }
  function update() {
    if (disposed || !document.getElementById("pg-undo")) return;
    const s = shown,
      waiting = busy(),
      bot = computerTurn(s),
      done = over(s),
      turn = game.turn(s),
      // Online nothing is offered on another seat's turn.
      playable = !done && !bot && !waiting && (!net || netMine(s)),
      // Only reuse moves within this refresh. A simulation can mutate a state between frames.
      legalMoves = playable || config.tools?.length ? game.moves(s) : [],
      next = playable ? stage(legalMoves) : null;
    $("board").dataset.animating = String(!!view?.animating || state !== shown || thinking);
    $("board").dataset.turn = String(turn);
    // A shot game online: a digest of the state shown, the same on every device that shows the same (as data-dice).
    if (net && rules?.settled) $("board").dataset.state = digest(s);
    $("move-count").textContent = `${game.ply(s)}수`;
    $("turn").dataset.player = String(turn);
    $("board").dataset.paused = String(paused && !done);
    $("turn").textContent = paused && !done
      ? "일시정지 · 왼쪽 위 메뉴에서 계속할 수 있습니다."
      : config.puzzle
      ? done
        ? game.winner(s) === 0
          ? `${game.reason(s)} '다음 스테이지'를 누르세요.`
          : `${game.reason(s)} 무르기나 처음부터를 눌러 다시 해 보세요.`
        : hinted
          ? typeof config.puzzle.hintText === "function"
            ? config.puzzle.hintText(s, hinted)
            : (config.puzzle.hintText ?? "힌트 — 금색 고리의 구슬을 화살표 쪽으로 치세요.")
          : warned && warned.state === s
            ? warned.text
            : game.hint(s)
      : solo
      ? done
        ? "게임이 끝났습니다."
        : game.hint(s)
      : done
      ? "대국이 끝났습니다."
      : net && netLine(s)
      ? netLine(s)!
      : state !== shown
        ? (config.movingText ?? "말이 움직이는 중…")
        : bot
          ? (config.thinkingText?.(s) ?? `${who(net ? turn : 1)}가 생각하는 중…`)
          : next?.field === "extra"
            ? `${who(turn)} 차례 — ${config.extraHint ?? "떼어낼 상대 말을 고르세요."}`
            : next?.field === "to" && chosen.from !== undefined
              ? `${who(turn)} 차례 — 갈 곳을 고르세요.`
              : warned && warned.state === s
                ? `${who(turn) ? `${who(turn)} 차례 — ` : ""}${warned.text}`
                : `${who(turn) ? `${who(turn)} 차례 — ` : ""}${game.hint(s)}`;
    // A moving piece is visible already. Explicit hints and forced choices stay until the next action.
    const cue = paused || done ? undefined
      : config.puzzle && hinted ? "prompt"
      : warned?.state === s ? "warning"
      : !solo && state !== shown ? "motion"
      : next?.field === "extra" ? "prompt"
      : !net && bot && !config.thinkingText ? "thinking" : undefined;
    mirrorStatus(cue);
    const tally = game.tally(s);
    // Keep illustrated tallies (a fleet, a sports clock) separate from plain score columns.
    const drawn = config.tallyHtml?.(s, mode, net ? net.room.mySeat : undefined);
    const numeric = config.panel === "big" || (!drawn && tally.every(text => /^\d+(점|개|장)?$/.test(text)));
    $("pg-side-0").parentElement!.classList.toggle("numeric-tally", !solo && numeric);
    for (const p of [0, 1]) {
      if (drawn) $(`pg-count-${p}`).innerHTML = drawn[p];
      else $(`pg-count-${p}`).textContent = tally[p];
      $(`pg-side-${p}`).classList.toggle("active", !done && turn === p);
    }
    $<HTMLButtonElement>("pg-undo").disabled = waiting || (net ? !netCanUndo() : !past.length);
    if (config.action) $<HTMLButtonElement>("pg-action").disabled = waiting || bot || done;
    // A tool is offered only while the move it stands for is legal.
    (config.tools ?? []).forEach((tool, i) => {
      const button = $<HTMLButtonElement>(`pg-tool-${i}`);
      const legal = legalMoves.some((m) => m.to === tool.point);
      const kept = !done && !legal && !!tool.keep?.(s);
      button.hidden = done || !(tool.show ? tool.show(s) : legal || kept);
      button.style.visibility = kept ? "hidden" : "";
      button.disabled = waiting || bot || !legal || (!!net && !netMine(s));
      if (tool.text) button.textContent = tool.text(s);
    });
    $("pg-note").textContent = notice;
    if (config.puzzle) {
      const stage = config.stages?.find((x) => x.value === variant);
      $("pz-stage").textContent = `${stage ? `${stage.name} · ` : ""}스테이지 ${stageNo}`;
      $("pz-next").hidden = game.winner(s) !== 0;
      $<HTMLButtonElement>("pz-hint").disabled = waiting || done;
      $<HTMLButtonElement>("pz-restart").disabled = waiting || !past.length;
    }
    // A hint shows the marble to shoot and the one to strike, until something else is chosen.
    const shown0 = hinted && chosen.from === undefined && !done ? hinted : null;
    const marks: Marks = {
      movable:
        next?.field === "from" && config.showMovable !== false
          ? next.points
          : chosen.from !== undefined && next
            ? [chosen.from]
            : [],
      selected: shown0 ? shown0.from : (chosen.from ?? null),
      targets: shown0 ? [] : next?.field === "to" ? next.points : [],
      removable: next?.field === "extra" ? next.points : [],
      cursor: view && document.activeElement === view.renderer.domElement ? cursor : null,
      pending: next?.field === "extra" ? (chosen.to ?? null) : null,
      hint: shown0 ? { from: shown0.from, to: shown0.to } : null,
    };
    view?.setMarks(capturing() ? { movable: [], selected: null, targets: [], removable: [], cursor: null } : marks);

    // Whether the person at the screen won, lost or drew: two at one screen always have a winner to cheer.
    const outcome = net ? netOutcome(s) : game.winner(s) === "draw" ? "draw" : mode === "ai" && game.winner(s) === 1 ? "lose" : "win";
    $("pg-result").dataset.outcome = outcome;
    // Preserve the puzzle's stage picker and skip transient failures that auto-retry.
    const finished = done && !(config.puzzle && config.restartOnFail?.(s));
    if (config.puzzle) $("pg-result").toggleAttribute("data-finished", finished);
    else $("pg-result").hidden = !done;
    if (done) {
      if (net) recordOnline(net.room, outcome);
      const seat = net ? net.room.mySeat : mode === "local" ? "local" : 0;
      if (finished && seat !== null) {
        const player = net && hidden ? 0 : seat; // Private hands rotate so the player at this device is shown first.
        trackEnd(outcome, finalScore(document.documentElement.dataset.game ?? "", s, tally, player));
      }
      const winner = game.winner(s);
      $("pg-final").textContent = lone()
        ? game.reason(s)
        : winner === "draw"
          ? `비겼습니다. ${game.reason(s)}`
          : net
            ? `${netOutcome(s) === "win" ? "이겼습니다!" : netWinner(s) ? `${netWinner(s)} 승리!` : "졌습니다."} ${config.net!.reason?.(s) ?? game.reason(s)}`
            : `${mode === "ai" ? (winner === 0 ? "이겼습니다!" : "컴퓨터가 이겼습니다.") : `${who(winner as number)} 승리!`} ${game.reason(s)}`;
    }
  }
  // ─────────────── Online (온라인 멀티) ───────────────
  /** The game as a room plays it: laid from the room's start and seed, the seat to move, what a room refuses. */
  const rules: NetRules<S> | null = config.net ? pointRules(config.game, config.net) : null;
  const netRules = () => rules!;
  // ── Hidden information online (`src/net/hidden.ts`): the screen shows its seat's view of the room's state. ──
  const hidden = config.net?.hidden ?? null;
  /** The room's state each view on this screen was made from. */
  const truths = new WeakMap<object, S>();
  /** The seat this device sees the game from: its own, or the first for someone only watching. */
  const netViewer = () => net?.room.mySeat ?? 0;
  /** What this device shows of a state of the room: its seat's view (the state itself where nothing is hidden). */
  function seen(real: S): S {
    if (!hidden || !net) return real;
    const view = hidden.view(real, netViewer());
    truths.set(view as object, real);
    return view;
  }
  /** The room's state a view shown was made from. */
  const truth = (s: S): S => (hidden ? (truths.get(s as object) ?? s) : s);
  /** The room's seat a side of the view shown stands for (side 0 is this device's). */
  function netSideSeat(s: S, side: number): number {
    const me = netViewer(),
      seats = net?.room.seats ?? [];
    if (hidden?.seatOf) return hidden.seatOf(truth(s), side, me);
    return side === 0 ? me : Math.max(0, seats.findIndex((seat, i) => i !== me && seat.kind !== "closed"));
  }
  /** A seat as the status line names it: who sits there, and the seat. */
  function netSeatName(seat: number) {
    const room = net!.room;
    return `${room.nameOf(seat) || "빈자리"} (${room.seats[seat]?.label ?? ""})`;
  }
  /** The host's computer plays a seat from that seat's own view, and its move goes through the room in the room's terms. */
  function netHiddenComputer(current: number) {
    thinking = false;
    const real = truth(state),
      seat = net && current === generation ? netComputerSeat(state) : null;
    if (seat === null || !net || !hidden) return update();
    const view = hidden.view(real, seat),
      move = game.choose ? game.choose(view, level, cryptoRandom) : choose(game, view, LEVELS[level].budget, LEVELS[level].depth, undefined, LEVELS[level].slip);
    if (!move || (net.room as HostRoom<S>).play(hidden.move(move, seat, real), seat)) update();
  }
  /** The seats a new room offers: the game's own, or its two sides (either may be the host's computer). */
  function netSeats(v: string): SeatInfo[] {
    const colors = config.board?.(v)?.colors ?? config.colorsOf?.(v) ?? config.colors ?? ["#16181a", "#efe7d6"],
      names = config.sidesOf?.(v) ?? config.sides,
      list = config.net!.seats?.(v) ?? [0, 1].map((p) => ({ label: names[p], color: colors[p], kinds: ["computer"] as SeatKind[] }));
    return list.map((seat) => ({ ...seat, kind: "open" as SeatKind, person: null }));
  }
  /** Tells the view which side this device plays and who sits where (a view that names the sides or faces one). */
  function seatView() {
    const room = net?.room;
    if (!room || !view?.netSeat) return;
    view.netSeat(room.mySeat, [0, 1].map((p) => room.nameOf(config.net!.seatOf?.(shown, p) ?? p) || "빈자리") as [string, string]);
  }
  /** The room's window: the lobby before a game, the room as it stands during one. */
  function openRoom(join?: OnlineJoin) {
    if (lobby || !rules) return;
    const v = config.net!.variant?.(preferences.variant) ?? preferences.variant;
    lobby = openLobby({
      join,
      game: document.documentElement.dataset.game ?? config.english,
      title: config.name,
      variant: v,
      options: config.ownSetup ? { ...preferences.settings, level: ONLINE_AI } : optionsOf(config.settings, preferences, "net"),
      seats: netSeats(v),
      camps: config.net!.camps,
      least: config.net!.least ?? 2,
      rules,
      room: net?.room,
      opened: listen,
      cancelled: () => {
        lobby = null;
        // Closed before a game began: the room goes, and without a table behind it is back to the collection.
        leaveRoom();
        if (!document.getElementById("pg-undo")) nav.back();
        else update();
      },
    });
    lobby.dialog.addEventListener("close", () => {
      lobby = null;
      later(update, 0);
    });
  }
  /** The screen follows its room from now on. */
  function listen(room: AnyRoom<S>) {
    net = { room };
    lost = "";
    const table = () => !!document.getElementById("pg-undo") && net?.room === room;
    room.events = {
      changed: () => {
        lobby?.refresh();
        if (table()) {
          seatView();
          update();
          // Someone dropped on their own turn (aiming a shot): the host's computer takes the seat at once.
          if (room.host && !busy()) computer();
        }
      },
      started: () => {
        lobby?.close();
        lobby = null;
        seatNet();
      },
      moved: (next, move) => {
        // Where seats move at once, a move of another seat may come before my own comes back.
        if (!config.net?.movers || move.seat === room.mySeat) sending = false;
        inbox.push(seen(next));
        if (table()) drain();
      },
      synced: resyncNet,
      // Another device's shot on its way: shown as it goes, while this table shows the state it is made from.
      previewed: (move) => {
        if (table() && !inbox.length && state === shown) view?.liveShot?.(move);
      },
      asked: () => renderAsk(),
      settled: () => {
        renderAsk();
        if (table()) update();
      },
      notice: (text) => netNotice(text),
      refused: (text) => {
        sending = false;
        netNotice(text);
      },
      lost: (reason) => {
        const guest = room as GuestRoom<S>;
        if (!room.match || guest.hostLeft || guest.kicked) {
          leaveRoom();
          return roomGone(!!room.match, nav.back, guest.kicked);
        }
        lost = reason;
        sending = false;
        lobby?.refresh();
        renderAsk();
        if (table()) update();
      },
    };
  }
  /** Leaves the room (if any): the others are told. */
  function leaveRoom() {
    lobby?.close();
    lobby = null;
    closeLive();
    if (!net) return;
    net.room.events = {};
    net.room.leave();
    net = null;
    inbox = [];
    sending = false;
    lost = "";
  }
  /** A game of the room begins (or begins anew, or is joined): the table is laid from the room's match. */
  function seatNet() {
    const match = net?.room.match;
    if (!match || disposed) return;
    // A game with hidden things is shown as against the computer, from this device's seat.
    mode = hidden ? "ai" : "local";
    game = hidden?.game ?? config.game;
    variant = match.start.variant;
    options = match.start.options;
    level = ONLINE_AI;
    state = shown = seen(match.state);
    spec = config.board?.(variant) ?? null;
    past = [];
    inbox = [];
    sending = false;
    chosen = {};
    cursor = null;
    hinted = null;
    notice = "";
    warned = null;
    announced = false;
    lockedUntil = 0;
    queued = [];
    sound.unlock();
    openLive();
    screen();
  }
  /**
   * A real-time table's stream for the game the room has begun (`live.ts`): the host runs the one table and tells it,
   * a guest draws it and sends its hand; a pause is everyone's. The view is handed it when the table is laid.
   */
  function openLive() {
    closeLive();
    const room = net?.room,
      match = room?.match;
    if (!config.live || !room || !match) return;
    const session = room.host ? new LiveHost(room as HostRoom<S>, match.start.round) : new LiveGuest(room as GuestRoom<S>, match.start.round);
    session.onpause = (on) => {
      if (live !== session || paused === on) return;
      paused = on;
      view?.setPaused?.(on);
      if (document.getElementById("pg-undo")) update();
      if (!on) document.querySelector<HTMLDialogElement>("dialog.pause-menu")?.close();
      if (!on) view?.renderer.domElement.focus({ preventScroll: true });
    };
    live = session;
  }
  function closeLive() {
    live?.close();
    live = null;
  }
  /** The room rebuilt its match from a move list (an undo, a reconnection): the table shows it at once. */
  function resyncNet() {
    const match = net?.room.match;
    if (!match || disposed || !document.getElementById("pg-undo")) return;
    generation++;
    thinking = false;
    inbox = [];
    sending = false;
    state = shown = seen(match.state);
    past = [];
    chosen = {};
    hinted = null;
    warned = null;
    announced = false;
    if (view) view.sync(state, false);
    else present();
  }
  /** Shows the next state the room told, once the table rests; true when one was shown. */
  function drain(): boolean {
    if (!net || !inbox.length || disposed || view?.animating || state !== shown || !document.getElementById("pg-undo")) return false;
    const next = inbox.shift()!;
    past.push(state);
    apply(next);
    return true;
  }
  /** Whether this device may move now (its seat's turn, or the host's alone). */
  function netMine(s: S = shown) {
    if (!net) return true;
    const room = net.room,
      to = netRules().toMove(truth(s));
    if (sending || (!room.host && !(room as GuestRoom<S>).online) || inbox.length) return false;
    return to === HOST_ONLY ? room.host : room.mySeat !== null && netMovers(s).includes(room.mySeat);
  }
  /** The seats that may move in a state shown: the one to move, or several choosing at once (`NetRules.movers`). */
  function netMovers(s: S): number[] {
    const real = truth(s),
      to = netRules().toMove(real);
    return to < 0 ? [] : (netRules().movers?.(real) ?? [to]);
  }
  /** The seat the host's computer is to move for: a computer's, or one whose device dropped where it may stand in. */
  function netComputerSeat(s: S): number | null {
    const room = net!.room;
    if (!room.host || over(s)) return null;
    return netMovers(s).find((seat) => seat !== room.mySeat && (room.seats[seat]?.kind === "computer" || (room.away(seat) && config.net!.standIn !== false))) ?? null;
  }
  /** The host's computer plays the seat to move: a computer's seat, or one whose device dropped where it may stand in. */
  function netComputer(s: S) {
    return netComputerSeat(s) !== null;
  }
  /** A side as the status line names it online: who sits there, and the side. */
  function netWho(player: number): string | null {
    if (hidden) return netSeatName(netSideSeat(shown, player));
    const room = net!.room,
      // A real-time table's sides are named by their seats (each device sees the table from its own side, so 왼쪽 and 오른쪽 would differ).
      label = config.live ? (room.seats[player]?.label ?? sides()[player]) : (config.whoOf?.(shown, player, "local") ?? sides()[player]);
    if (label === "") return "";
    const seat = config.net!.seatOf?.(shown, player) ?? player;
    return seat < 0 ? label : `${room.nameOf(seat) || "빈자리"} (${label})`;
  }
  /** The seat that won (null for a draw or no end yet). */
  function winnerSeatOf(view: S): number | null {
    const s = truth(view),
      winner = config.game.winner(s);
    if (winner === null || winner === "draw") return null;
    return config.net!.winnerSeat ? config.net!.winnerSeat(s) : winner;
  }
  function netOutcome(s: S): "win" | "lose" | "draw" {
    // A game no one seat wins (old maid) tells each seat how it ended.
    if (config.net!.outcome && net!.room.mySeat !== null && config.game.winner(truth(s)) !== null) return config.net!.outcome(truth(s), net!.room.mySeat);
    const seat = winnerSeatOf(s),
      mine = net!.room.mySeat;
    if (seat === null || mine === null) return "draw";
    return seat === mine ? "win" : "lose";
  }
  function netWinner(s: S) {
    const seat = winnerSeatOf(s),
      room = net!.room;
    return seat === null ? "" : `${room.nameOf(seat) || "빈자리"} (${room.seats[seat]?.label ?? ""})`;
  }
  /** The status line online while this device does not move (null: the usual words). */
  function netLine(s: S): string | null {
    const room = net!.room;
    if (!room.host && !(room as GuestRoom<S>).online) return `${lost || "방장과 연결되어 있지 않습니다."} 방 버튼으로 다시 참가할 수 있습니다.`;
    if (room.pending) {
      const kind = room.pending.kind === "undo" ? "무르기" : "새 게임";
      if (room.mustAnswer) return `${kind} 요청 — 수락이나 거절을 누르세요.`;
      if (room.pending.from === room.me) return `${kind === "무르기" ? "무르기를" : "새 게임을"} 요청했습니다. 대답을 기다리는 중…`;
    }
    if (sending) return "보내는 중…";
    // A real-time table has no turns: the status line says how the match stands, for my seat.
    if (config.live) return config.net!.hint?.(s, room.mySeat) ?? game.hint(s);
    const to = netRules().toMove(truth(s));
    if (to === HOST_ONLY) return room.host ? null : "방장이 지도를 보고 시작합니다. 기다려 주세요.";
    if (to < 0 || netMine(s) || (room.host && netComputer(s))) return null;
    if (warned && warned.state === s) return warned.text;
    if (room.away(to)) return `${room.person(room.seats[to].person)?.name ?? ""} 님의 연결이 끊겼습니다. 다시 들어오기를 기다립니다.`;
    if (hidden) return hidden.waiting?.(truth(s), netViewer()) ?? `${netSeatName(to)} 차례입니다.`;
    return `${who(game.turn(s))} 차례입니다.`;
  }
  /** A line of the room's (someone came or went, a request declined) said in the status line until the next move. */
  function netNotice(text: string) {
    warned = { state: shown, text };
    if (document.getElementById("pg-undo")) update();
  }
  /** A tap while this device may not move: the status line says why. */
  function netWarn() {
    const room = net!.room,
      to = netRules().toMove(truth(shown));
    netNotice(
      !room.host && !(room as GuestRoom<S>).online
        ? "방장과 연결되어 있지 않습니다."
        : sending
          ? "보내는 중입니다."
          : room.mySeat === null && to !== HOST_ONLY
            ? "구경하는 중입니다."
            : to === HOST_ONLY
              ? "방장이 고르는 차례입니다."
              : "상대 차례입니다.",
    );
  }
  /** A move of mine online: the host plays it through the room, a guest sends it (shown when the host relays it). */
  function netCommit(move: Move): boolean {
    // A real-time table reports what happened (a goal) whatever else is going on, as at one screen.
    if (paused || (!config.live && busy()) || over()) return false;
    if (!netMine()) {
      netWarn();
      return false;
    }
    // A move this device keeps to itself (cards picked up) changes its view alone, and nothing is sent.
    const kept = hidden?.local?.(state, move);
    if (kept) {
      truths.set(kept as object, truth(state));
      sound.unlock();
      apply(kept);
      return true;
    }
    const room = net!.room,
      // A move made on this seat's view goes to the room in the room's terms.
      sent = hidden ? hidden.move(move, netViewer(), truth(state), state) : move,
      text = room.host ? (room as HostRoom<S>).play(sent, room.mySeat ?? HOST_ONLY) : (room as GuestRoom<S>).play(sent);
    if (text) {
      warned = { state, text: (text === "둘 수 없는 수입니다." && config.refusal?.(state, move)) || text };
      hinted = null;
      view?.refused?.(move);
      update();
      return false;
    }
    sound.unlock();
    if (!room.host) {
      sending = true;
      chosen = {};
      update();
    }
    return true;
  }
  /** Undo online is a request the others accept. */
  function netUndo() {
    if (busy()) return;
    const text = net!.room.request("undo");
    if (text) warned = { state: shown, text };
    update();
  }
  function netCanUndo() {
    const room = net!.room,
      seat = room.mySeat;
    return !config.noUndo && seat !== null && !!room.match && room.match.undoFor(seat) !== null && !room.pending && (room.host || (room as GuestRoom<S>).online);
  }
  /** 새 게임 online: a request to begin again with the same seats, or leaving the room. */
  function netNewGame(host: HTMLElement) {
    const dialog = host.closest("dialog");
    host.innerHTML = `<div class="net-new"><p>다른 사람이 모두 수락하면 같은 자리로 새 게임을 시작합니다.</p><button id="net-new" class="primary">새 게임 요청</button><button id="net-leave" class="net-leave">방에서 나가기</button></div>`;
    const ask = host.querySelector<HTMLButtonElement>("#net-new")!;
    ask.onclick = () => {
      const text = net?.room.request("new");
      if (text) warned = { state: shown, text };
      update();
    };
    host.querySelector<HTMLButtonElement>("#net-leave")!.onclick = () => {
      dialog?.close();
      dialog?.remove();
      document.getElementById("back")?.click();
    };
    // The window names its start 새 게임 시작 once it is filled; here the start is a request.
    queueMicrotask(() => {
      ask.textContent = "새 게임 요청";
      const note = dialog?.querySelector(".setup-note");
      if (note) note.textContent = "온라인으로 함께 플레이 중입니다. 새 게임은 모두가 수락해야 시작합니다.";
    });
  }
  /** The table's own controls online: the room's button over the table, and the place where a request is answered. */
  function dressNet() {
    const button = document.createElement("button");
    button.id = "net-room";
    button.textContent = "방";
    button.onclick = () => openRoom();
    root.querySelector(".game-actions")?.insertBefore(button, root.querySelector("#restart"));
    const ask = document.createElement("div");
    ask.id = "net-ask";
    ask.className = "net-ask";
    ask.hidden = true;
    root.querySelector(".board-area")?.append(ask);
    renderAsk();
  }
  /** A request this device must answer, over the table with 수락 and 거절. */
  function renderAsk() {
    const box = document.getElementById("net-ask");
    if (!box || !net) return;
    const room = net.room,
      ask = room.pending;
    if (!ask || !room.mustAnswer) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    const line = document.createElement("p"),
      yes = document.createElement("button"),
      no = document.createElement("button");
    line.textContent = `${room.person(ask.from)?.name ?? ""} 님이 ${ask.kind === "undo" ? "무르기를" : "새 게임을"} 요청했습니다.`;
    yes.className = "net-yes primary";
    yes.textContent = "수락";
    no.className = "net-no";
    no.textContent = "거절";
    const answer = (agree: boolean) => {
      room.answer(ask.id, agree);
      box.hidden = true;
      box.replaceChildren();
      update();
    };
    yes.onclick = () => answer(true);
    no.onclick = () => answer(false);
    box.replaceChildren(line, yes, no);
    box.hidden = false;
  }
  const hide = (e: PageTransitionEvent) => {
    generation++;
    thinking = false;
    timers.forEach(clearTimeout);
    timers.clear();
    if (!e.persisted) {
      view?.dispose();
      view = null;
      sound.dispose();
    }
  };
  const show = (e: PageTransitionEvent) => {
    if (e.persisted && document.getElementById("pg-undo")) {
      lockedUntil = 0;
      if (view) view.sync(state, false);
      present();
    }
  };
  const dialogClosed = () => later(update, 0);
  /** Keys that are moves are taken from the page as well, when nothing else has the focus. */
  const pageKey = (e: KeyboardEvent) => {
    if ((config.keyMove || config.pausable) && (e.target === document.body || e.target === document.documentElement) && document.getElementById("pg-undo") && !document.querySelector("dialog[open]")) key(e);
  };
  document.addEventListener("keydown", pageKey);
  const pageKeyUp = (e: KeyboardEvent) => {
    if (config.keyUp && (e.target === document.body || e.target === document.documentElement) && document.getElementById("pg-undo")) keyUp(e);
  };
  document.addEventListener("keyup", pageKeyUp);
  document.addEventListener("close", dialogClosed, true);
  document.addEventListener("cancel", dialogClosed, true);
  document.addEventListener("click", dialogClosed, true);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  setup();
  return {
    join: openRoom,
    /** The game's own 게임 방법, also offered by the window it is entered through. */
    rules: () => guideDialog(config.rulesTitle, config.rules),
    dispose() {
      disposed = true;
      leaveRoom();
      stop();
      sound.dispose();
      document.removeEventListener("keydown", pageKey);
      document.removeEventListener("keyup", pageKeyUp);
      document.removeEventListener("close", dialogClosed, true);
      document.removeEventListener("cancel", dialogClosed, true);
      document.removeEventListener("click", dialogClosed, true);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    },
  };
}
