import "./yut.css";
import { escapeHtml as escape } from "./text";
import { ONLINE_AI, playingLevel, type AILevel } from "../core/ai";
import { levelField } from "./ai-level";
import { getPlayerName } from "../core/storage";
import { autoQuality } from "../engine/quality";
import { dress } from "./chrome";
import { part, steps, notes, table } from "./guide";
import { capturing, cheer, mirrorStatus } from "./banner";
import {
  FINISHED,
  MAX_PLAYERS,
  PIECES,
  RESULT_NAMES,
  WAITING,
  createGame,
  move,
  moves,
  throwSticks,
  type Move,
  type State,
} from "../games/yut/rules";
import { choose } from "../games/yut/ai";
import { YutView, type YardModel } from "../games/yut/view";
import { cryptoRandom, type Random } from "../core/random";
import { Sound } from "../engine/sound";
import { guideDialog, setupDialog } from "./dialog";
import { NetTable } from "./net-table";
import type { TableController } from "./net-lobby";
import { yutMove, yutNet, yutThrow, type Seated } from "../net/screens";
import type { Move as NetMove } from "../games/points/types";

/** "net": several devices on one Wi-Fi (온라인 멀티), two to four, each throwing for its own colour. */
export type YutMode = "local" | "ai" | "net";
export interface YutOptions {
  mode: YutMode;
  level?: AILevel;
  /** People at a shared table (two to four) on one screen. Against the computer it is one against one. */
  players?: number;
}
interface Navigation {
  header: () => string;
  bindHeader: () => void;
  back: () => void;
  setupHost: HTMLElement;
  preferences: YutOptions;
  remember: (options: YutOptions) => void;
}
const SIDES = ["청", "홍", "녹", "황"];
/** A station in words, for the buttons and the status line. */
function place(station: number) {
  if (station === WAITING) return "대기";
  if (station === FINISHED) return "나기";
  if (station === 0) return "출발점";
  if (station === 22) return "중앙";
  if (station <= 19) return station % 5 === 0 ? `모서리 ${station / 5}` : `바깥 ${station}`;
  return station <= 24 ? `첫 지름길 ${station - (station > 22 ? 18 : 19)}` : `둘째 지름길 ${station - (station > 26 ? 22 : 24)}`;
}

/**
 * Mounts yut nori. `random` throws the sticks; the collection passes the
 * default, so the interface has no way to set a throw.
 */
export function mountYut(
  root: HTMLElement,
  nav: Navigation,
  random: Random = cryptoRandom,
): TableController {
  const sound = new Sound();
  let preferences = { ...nav.preferences },
    mode: YutMode = preferences.mode,
    state = createGame(),
    // What the panel describes: the last state whose pieces have come to rest.
    shown = state,
    view: YutView | null = null,
    disposed = false,
    generation = 0,
    lockedUntil = 0,
    announced = false,
    // Station whose pieces the person picked up on the board.
    selected: number | null = null,
    thinking = false,
    // Online: the room's game as this table shows it (`state` is its yard).
    played: Seated<State> | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const $ = <E extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as E;
  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!disposed) fn();
    }, ms);
    timers.add(timer);
  };
  const clearThrow = () => $("yut-cast")?.remove();
  const wifi = () => mode === "net" && !!played;
  /** Online: whether this device throws now (its seat's turn, nothing on the way). */
  const mineNow = () => !!played && net.mine(played);
  const computerTurn = (s: State = state) => (wifi() ? s.winner === null && !mineNow() : mode === "ai" && s.turn === 1 && s.winner === null);
  /** The player this device throws for online, or -1. */
  /** A player's colour (0 청 … 3 황): online its room seat's, so a closed seat does not shift the later ones' colours. */
  const sideOf = (player: number) => (mode === "net" && played ? (played.seats[player] ?? player) : player);
  const myPlayer = () => (played && net.seat !== null ? played.seats.indexOf(net.seat) : -1);
  const net: NetTable<Seated<State>> = new NetTable<Seated<State>>({
    net: yutNet,
    title: "윷놀이",
    options: () => ({}),
    begin(next, fresh) {
      mode = "net";
      played = next;
      state = shown = next.game;
      selected = null;
      lockedUntil = 0;
      if (fresh) {
        announced = false;
        sound.unlock();
        screen();
        return;
      }
      // Rebuilt from the room's list (a return): laid at once.
      clearThrow();
      generation++;
      thinking = false;
      timers.forEach(clearTimeout);
      timers.clear();
      view?.dress(state.pieces.map((_, p) => sideOf(p)));
      if (view) view.sync(model(state), false);
      present();
    },
    show: (next) => {
      played = next;
      apply(next.game);
    },
    resting: () => !view?.animating && state === shown,
    table: () => !!document.getElementById("yut-throw"),
    update: () => update(),
    resume: () => computer(),
    back: () => nav.back(),
  });
  /** How many sit at a shared table, by the form. */
  const seats = () => Math.max(2, Math.min(MAX_PLAYERS, preferences.players ?? 2));
  let names: string[] = [];
  const who = (player: number) =>
    wifi()
      ? `${net.room?.nameOf(played!.seats[player]) || "빈자리"} (${SIDES[sideOf(player)]})`
      : mode === "local" ? (names[player] ? `${names[player]} (${SIDES[player]})` : `${SIDES[player]} (플레이어 ${player + 1})`) : player === 0 ? "나 (청)" : "컴퓨터 (홍)";
  function stop() {
    generation++;
    thinking = false;
    timers.forEach(clearTimeout);
    timers.clear();
    view?.dispose();
    view = null;
  }
  function setup(host = nav.setupHost) {
    // Online the 새 게임 window asks the room instead.
    if (wifi() && net.playing && host !== nav.setupHost) return net.newGame(host);
    if (host === nav.setupHost) stop();
    setupForm(host);
  }
  function setupForm(host: HTMLElement) {
    host.innerHTML = `<section class="featured"><div class="feature-copy"><span class="game-number">NO. 09 — FOUR STICKS</span><h2>윷놀이 <span>Yut Nori</span></h2><div class="game-meta">2–4인 · 말 4개 · 윷가락 4개</div><div class="mode-select"><label><input type="radio" name="yut-mode" value="ai"> AI 대전</label><label><input type="radio" name="yut-mode" value="local"> 로컬 멀티</label><label><input type="radio" name="yut-mode" value="net"> 온라인 방 만들기</label></div><div class="ai-options" id="yut-ai">${levelField("yut-difficulty", preferences.level)}</div><small id="yut-options" class="session-note" hidden>AI 대전에서는 내가 청으로 먼저 던집니다.</small><small id="yut-net" class="session-note" hidden>기기 2–4대가 한 마당에서 각자 자기 말을 둡니다. 자리와 이름은 방에서 정합니다.</small><div id="yut-people" hidden><div class="ai-options"><label>인원<select id="yut-players">${[2, 3, 4].map((n) => `<option value="${n}" ${seats() === n ? "selected" : ""}>${n}명</option>`).join("")}</select></label></div></div><button id="yut-start" class="primary">마당에 앉기 <span>↗</span></button></div><div class="feature-art yut-art" role="img" aria-label="윷놀이 마당 미리보기"><div class="yut-mini">${[0, 1, 2, 3].map((i) => `<i class="yut-mini-stick s${i}"></i>`).join("")}</div><span>FOUR STICKS, ONE YARD</span></div></section>`;
    const radios = document.querySelectorAll<HTMLInputElement>("input[name=yut-mode]");
    const level = $<HTMLSelectElement>("yut-difficulty");
    const remember = () => {
      preferences = {
        mode: [...radios].find((r) => r.checked)!.value as YutMode,
        level: playingLevel(level.value),
        players: Number($<HTMLSelectElement>("yut-players").value),
      };
      $("yut-ai").hidden = preferences.mode !== "ai";
      $("yut-people").hidden = preferences.mode !== "local";
      $("yut-net").hidden = preferences.mode !== "net";
      nav.remember({ ...preferences });
    };
    $("yut-players").onchange = remember;
    level.onchange = remember;
    radios.forEach((r) => {
      r.checked = r.value === preferences.mode;
      r.onchange = remember;
    });
    $("yut-ai").hidden = preferences.mode !== "ai";
    $("yut-people").hidden = preferences.mode !== "local";
    $("yut-net").hidden = preferences.mode !== "net";
    $("yut-start").onclick = start;
  }
  function start() {
    // Online the room's window comes first; the game begins when the host starts it.
    if (preferences.mode === "net") return net.open();
    net.leave();
    played = null;
    mode = preferences.mode;
    const count = mode === "local" ? seats() : 2;
    names = [getPlayerName()];
    state = shown = createGame(count);
    announced = false;
    selected = null;
    lockedUntil = 0;
    sound.unlock();
    screen();
  }
  const model = (s: State): YardModel => ({
    pieces: s.pieces,
    sticks: s.sticks,
    throwId: s.throwId,
    moveId: s.moveId,
    walk: s.last && { player: s.last.player, from: s.last.move.from, path: s.last.move.path },
  });
  function screen() {
    stop();
    const side = (p: number) =>
      `<li id="yut-side-${p}"><i class="yut-dot p${sideOf(p)}"></i><b>${escape(who(p))}</b><span id="yut-count-${p}"></span></li>`;
    root.innerHTML =
      nav.header() +
      `<main class="game-layout yacht-game yut-game"><div class="game-top"><div><button class="text-button" id="back">← 컬렉션</button><h1>윷놀이 <small>YUT NORI</small></h1></div><div class="game-actions"><button id="rules">게임 방법</button><button id="restart">새 게임</button></div></div><div class="table-layout"><section class="board-area"><div class="board-label"><span>THE YARD</span><span>말 4개 · 윷가락 4개</span></div><div id="board"></div><span id="yut-pending" class="sr-text" aria-label="쓸 수 있는 윷패"></span><div class="board-bottom"><span>✦ WORLD TABLE GAMES</span><span id="move-count">0수</span></div></section><aside class="game-sidebar yd-sidebar yut-sidebar"><div id="turn" role="status" aria-live="polite"></div><ul class="yut-sides">${state.pieces.map((_, p) => side(p)).join("")}</ul><div class="yd-controls"><button id="yut-throw" class="primary sr-only">윷 던지기</button><div id="yut-moves" class="yut-moves tap-only" role="group" aria-label="옮길 수 있는 말"></div><p id="yut-note" class="input-help"></p></div><div id="yut-result" class="yd-result" hidden><p id="yut-final"></p><button id="yut-again" class="primary">다시 플레이</button></div></aside></div></main>`;
    nav.bindHeader();
    $("back").onclick = nav.back;
    $("rules").onclick = yutGuide;
    const activeSettings = preferences;
    dress(setup, () => { preferences = activeSettings; start(); }, ["#yut-moves"]);
    if (wifi()) net.dress();
    $("yut-throw").onclick = () => act((s) => throwSticks(s, random), yutThrow());
    $("yut-again").onclick = () => setupDialog(setup);
    $("yut-moves").onclick = (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-piece]");
      if (button) play(Number(button.dataset.piece), Number(button.dataset.result));
    };
    try {
      view = new YutView($("board"), autoQuality());
      // A stick knocks on the mat each time it lands or bounces; a piece set down is soft.
      view.onContact = (stick, strength = 1) => (stick ? sound.stick(0.12 + 0.24 * strength) : sound.soft());
      view.onSettled = present;
      view.onPick = pick;
      view.onThrow = () => act((s) => throwSticks(s, random), yutThrow());
      view.dress(state.pieces.map((_, p) => sideOf(p)));
      view.sync(model(state), false);
    } catch {
      view?.dispose();
      view = null;
      $("board").innerHTML =
        '<div class="webgl-error"><h2>3D 화면을 시작할 수 없습니다</h2><p>WebGL을 지원하는 브라우저에서 하드웨어 가속을 확인해 주세요. 오른쪽 버튼으로는 계속 플레이할 수 있습니다.</p></div>';
    }
    present();
  }
  const busy = () =>
    !!view?.animating ||
    state !== shown ||
    performance.now() < lockedUntil ||
    !!document.querySelector("dialog[open]");
  function apply(next: State) {
    clearThrow();
    if (next.throwId !== state.throwId) sound.sticks();
    // A piece sent home is worth a cheer; online 잡혔다! where it was one of mine.
    const me = myPlayer(),
      lost = wifi() && me >= 0 && next.last?.player !== me && state.pieces[me].some((p, i) => p !== WAITING && p !== FINISHED && next.pieces[me][i] === WAITING);
    if (next.last && next.last !== state.last && next.last.captured)
      cheer((mode === "ai" && next.last.player === 1) || lost ? "잡혔다!" : "잡았다!");
    state = next;
    selected = null;
    if (view) view.sync(model(state));
    else present();
    update();
  }
  /**
   * A throw or a move. Input stays locked until the sticks and pieces have
   * come to rest, so a double click cannot throw or move twice.
   */
  function act(change: (s: State) => State | null, sent: NetMove) {
    if (wifi()) {
      // Online the move goes to the room; the table shows it when the room tells it back.
      if (busy()) return;
      if (!mineNow()) return net.warn(played!);
      sound.unlock();
      net.commit(sent);
      return update();
    }
    if (busy() || computerTurn()) return;
    const next = change(state);
    if (!next) return;
    sound.unlock();
    lockedUntil = performance.now() + 220;
    later(update, 240);
    apply(next);
  }
  const play = (piece: number, result: number) => act((s) => move(s, piece, result as Move["result"]), yutMove(piece, result as Move["result"]));
  /** The moves that begin at `station`; several results may finish, the smallest is offered. */
  function from(station: number) {
    const seen = new Map<number, Move>();
    for (const m of moves(state))
      if (m.from === station) {
        const known = seen.get(m.to);
        if (!known || Math.abs(m.result) < Math.abs(known.result)) seen.set(m.to, m);
      }
    return [...seen.values()];
  }
  /** A tap in the yard: pick up pieces first, then tap where they should go. */
  function pick(station: number) {
    if (wifi() && !busy() && state.winner === null && !mineNow()) return net.warn(played!);
    if (busy() || computerTurn() || state.winner !== null) return;
    clearThrow();
    if (selected !== null) {
      const chosen = from(selected).find((m) => m.to === station);
      if (chosen) {
        play(chosen.piece, chosen.result);
        return;
      }
    }
    selected = from(station).length && station !== selected ? station : null;
    update();
  }
  /** Whether the computer plays the player to move: this screen's, or online the host's for a seat. */
  const computerToMove = () => (wifi() ? net.computer(played!) : computerTurn());
  /** The computer plays one visible step at a time. */
  function computer() {
    if (thinking || !computerToMove()) return;
    thinking = true;
    const current = generation;
    later(() => {
      thinking = false;
      if (current !== generation || !computerToMove()) return;
      if (busy()) {
        computer();
        return;
      }
      const chosen = state.throwsLeft > 0 ? null : (choose(state, wifi() ? ONLINE_AI : preferences.level, random) ?? moves(state)[0]);
      if (wifi()) {
        // The host's computer moves for its seat through the room.
        net.commit(chosen ? yutMove(chosen.piece, chosen.result) : yutThrow(), yutNet.toMove(played!));
        return;
      }
      const next = chosen ? move(state, chosen.piece, chosen.result) : throwSticks(state, random);
      if (next) apply(next);
      computer();
    }, 620);
  }
  // A throw is announced exactly once when its last stick settles, even if
  // a 빽도 has already passed the turn. Restoring a room never replays it.
  function showThrow() {
    if (!state.thrown || state.throwId === shown.throwId || document.hidden || capturing()) return;
    const badge = document.createElement("output");
    badge.id = "yut-cast";
    badge.textContent = RESULT_NAMES[state.thrown];
    if (state.thrown >= 4) badge.dataset.bonus = "";
    if (state.thrown === -1) badge.dataset.back = "";
    $("board").parentElement!.append(badge);
    later(() => badge.remove(), 1200);
  }
  /** Everything has come to rest: describe the current state. */
  function present() {
    if (disposed) return;
    const focused = document.activeElement as HTMLElement | null,
      hadFocus = !!focused && !!focused.closest?.(".yut-sidebar");
    showThrow();
    shown = state;
    update();
    if (state.winner !== null && !announced) {
      announced = true;
      if ((mode === "ai" && state.winner === 1) || (wifi() && net.outcome(played!) === "lose")) sound.lose();
      else sound.win();
    }
    if (hadFocus && focused && (focused.offsetParent === null || (focused as HTMLButtonElement).disabled || !focused.isConnected))
      (state.winner !== null
        ? $("yut-again")
        : state.throwsLeft > 0
          ? $("yut-throw")
          : $("yut-moves").querySelector<HTMLElement>("button")
      )?.focus({ preventScroll: true });
    computer();
  }
  function update() {
    if (disposed || !document.getElementById("yut-throw")) return;
    const s = shown,
      waiting = busy(),
      bot = computerTurn(s),
      over = s.winner !== null,
      legal = over || bot ? [] : moves(s),
      name = who(s.turn);
    $("board").dataset.animating = String(!!view?.animating || state !== shown);
    $("board").dataset.turn = String(s.turn);
    $("move-count").textContent = `${s.moveId}수`;
    const turn = $("turn");
    turn.dataset.player = String(s.turn);
    const others = wifi() && !over && state === shown && !mineNow() ? (net.line(played!) ?? `${name} 차례…`) : null,
      gaveUp = s.forfeited.length ? `${s.forfeited.map((r) => RESULT_NAMES[r]).join("·")}는 쓸 말이 없어 넘어갑니다. ` : "";
    mirrorStatus(state !== shown ? "motion" : !over && !bot && s.throwsLeft === 0 ? "prompt" : !wifi() && !over && bot ? "thinking" : undefined);
    turn.textContent = over
      ? "판이 끝났습니다."
      : state !== shown
        ? "윷과 말이 움직이는 중…"
        : others !== null
          ? `${gaveUp}${others}`
          : s.forfeited.length
          ? `${s.forfeited.map((r) => RESULT_NAMES[r]).join("·")}는 쓸 말이 없어 넘어갑니다. ${name} 차례 — 윷가락을 눌러 던지세요.`
          : bot
            ? `${name}가 ${s.throwsLeft > 0 ? "윷을 던지는 중" : "말을 고르는 중"}…`
            : s.throwsLeft > 0
              ? `${name} 차례 — ${s.pending.length ? "윷가락을 눌러 한 번 더 던지세요." : s.last?.captured && s.last.player === s.turn ? "말을 잡았습니다. 윷가락을 눌러 한 번 더 던지세요." : "윷가락을 눌러 던지세요."}`
              : `${name} 차례 — 옮길 말을 고르세요.`;
    s.pieces.forEach((stations, p) => {
      const count = (station: number) => stations.filter((x) => x === station).length;
      // The four pieces drawn: waiting ones hollow, those on the board filled, those home ticked. The words stay for readers.
      const waitingCount = count(WAITING),
        home = count(FINISHED),
        text = `대기 ${waitingCount} · 말판 ${PIECES - waitingCount - home} · 난 말 ${home}`,
        key = `${waitingCount}:${home}`;
      if ($(`yut-count-${p}`).dataset.key !== key) {
        $(`yut-count-${p}`).dataset.key = key;
        $(`yut-count-${p}`).innerHTML = `<span class="sr-text">${text}</span><span class="yut-pips p${p}" aria-hidden="true">${Array.from({ length: PIECES }, (_, i) => `<i class="${i < home ? "home" : i < PIECES - waitingCount ? "out" : "waiting"}"></i>`).join("")}</span>`;
      }
      $(`yut-side-${p}`).classList.toggle("active", !over && s.turn === p);
    });
    const throwButton = $<HTMLButtonElement>("yut-throw");
    throwButton.disabled = waiting || bot || over || s.throwsLeft === 0;
    throwButton.textContent = s.pending.length && s.throwsLeft > 0 ? "한 번 더 던지기" : "윷 던지기";
    // Keep all unspent results accessible without a second result panel in the HUD.
    $("yut-pending").textContent = s.pending.map(r => RESULT_NAMES[r]).join(" · ");
    const stack = (m: Move) =>
      m.from === WAITING ? "새 말" : `${place(m.from)}의 말${s.pieces[s.turn].filter((x) => x === m.from).length > 1 ? `(${s.pieces[s.turn].filter((x) => x === m.from).length}개)` : ""}`;
    const effect = (m: Move) =>
      m.to === FINISHED
        ? "나기"
        : s.pieces.some((pieces, player) => player !== s.turn && pieces.includes(m.to))
          ? `${place(m.to)} · 잡기`
          : s.pieces[s.turn].includes(m.to)
            ? `${place(m.to)} · 업기`
            : place(m.to);
    const list = legal
      .map(
        (m) =>
          `<button data-piece="${m.piece}" data-result="${m.result}" data-from="${m.from}" data-to="${m.to}" class="${m.from === selected ? "chosen" : ""}" ${waiting ? "disabled" : ""}><b>${RESULT_NAMES[m.result]}</b> ${stack(m)} → ${effect(m)}</button>`,
      )
      .join("");
    // Rewritten only when it changes, so focus and a click in progress survive.
    if ($("yut-moves").dataset.key !== list) {
      $("yut-moves").dataset.key = list;
      $("yut-moves").innerHTML = list;
    }
    $("yut-note").textContent =
      over || bot || waiting || !legal.length
        ? ""
        : selected === null
          ? "마당에서 말을 누른 뒤 빨간 고리를 누르세요."
          : "빨간 고리가 갈 수 있는 자리입니다.";
    view?.setMarks(
      capturing() ? { turn: s.turn, movable: [], selected: null, targets: [] } : {
      turn: s.turn,
      canThrow: !waiting && !bot && !over && s.throwsLeft > 0,
      movable: waiting ? [] : [...new Set(legal.map((m) => m.from))],
      selected: waiting ? null : selected,
      targets: waiting || selected === null ? [] : from(selected).map((m) => m.to),
    },
    );

    $("yut-result").dataset.outcome = wifi() ? net.outcome(played!) : mode === "ai" && s.winner === 1 ? "lose" : "win";
    $("yut-result").hidden = !over;
    if (over)
      $("yut-final").textContent = wifi()
        ? s.winner === myPlayer()
          ? "이겼습니다! 말 네 개를 모두 냈습니다."
          : `${who(s.winner!)} 승리! 말 네 개를 먼저 모두 냈습니다.`
        : mode === "ai" ? (s.winner === 0 ? "말 네 개를 모두 냈습니다. 이겼습니다!" : "컴퓨터가 먼저 말을 모두 냈습니다.") : `${who(s.winner!)} 승리!`;
  }
  const hide = (e: PageTransitionEvent) => {
    clearThrow();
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
  // Every rule step is complete when it is taken; a restored page resumes
  // from the state it holds, and the computer picks its turn back up.
  const show = (e: PageTransitionEvent) => {
    if (e.persisted && document.getElementById("yut-throw")) {
      lockedUntil = 0;
      view?.dress(state.pieces.map((_, p) => sideOf(p)));
      if (view) view.sync(model(state), false);
      present();
    }
  };
  const dialogClosed = () => later(update, 0);
  document.addEventListener("close", dialogClosed, true);
  document.addEventListener("cancel", dialogClosed, true);
  document.addEventListener("click", dialogClosed, true);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  setup();
  return {
    /** The game's own 게임 방법, also offered by the window it is entered through. */
    rules: yutGuide,
    join: (plan) => net.open(plan),
    dispose() {
      disposed = true;
      net.dispose();
      stop();
      sound.dispose();
      document.removeEventListener("close", dialogClosed, true);
      document.removeEventListener("cancel", dialogClosed, true);
      document.removeEventListener("click", dialogClosed, true);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    },
  };
}

export function yutGuide() {
  guideDialog(
    "말 네 개를 먼저 내면 이깁니다",
    part("기본 규칙", steps("각자 말 네 개를 가집니다. 차례가 오면 윷가락 네 개를 던집니다.", "나온 패만큼 말 하나를 출발점에서 <b>반시계 방향</b>으로 옮깁니다.", "<b>윷</b>이나 <b>모</b>가 나오면 한 번 더 던집니다. 던지기를 모두 마친 뒤 나온 패를 원하는 순서로, 원하는 말에 나누어 씁니다.", "말 네 개를 먼저 모두 내면 이깁니다.")) +
      part("패", table(["도", "평평한 면 하나. 1칸"], ["개", "평평한 면 둘. 2칸"], ["걸", "평평한 면 셋. 3칸"], ["윷", "평평한 면 넷. 4칸, 한 번 더 던집니다."], ["모", "모두 엎어짐. 5칸, 한 번 더 던집니다."], ["빽도", "붉은 점이 있는 윷가락 하나만 평평한 면. 말판 위의 말 하나를 <b>한 칸 뒤로</b> 옮깁니다. 말판에 말이 없으면 쓰지 못하고 차례가 넘어갑니다."])) +
      part("말 움직이기", table(["지름길", "<b>모서리나 중앙에 멈춘 말</b>은 다음에 지름길로 갑니다. 지나가기만 하면 가던 길로 계속 갑니다."], ["업기", "내 말이 있는 자리에 가면 업어서 함께 움직입니다."], ["잡기", "상대 말이 있는 자리에 가면 그 말을 대기로 돌려보내고 <b>한 번 더</b> 던집니다."], ["나기", "한 바퀴를 돌아 출발점을 <b>지나가면</b> 말이 납니다. 출발점에 딱 멈춘 말은 다음 패로 납니다."])) +
      part("처음이라면", notes("업은 말은 빨리 가지만 잡히면 함께 돌아갑니다.", "상대 말 바로 앞(1–3칸)에 서면 잡히기 쉽습니다.", "모서리에 멈추면 지름길을 탈 수 있습니다.")) +
      part("조작", table(["던지기", "마당의 윷가락을 누르거나 <b>윷 던지기</b> 버튼을 누릅니다."], ["말 옮기기", "마당에서 말을 누르면 갈 수 있는 자리에 빨간 고리가 뜹니다. 고리를 누르면 옮깁니다."], ["새 게임", "설정 창이 뜹니다. 로컬 2인과 AI 대전을 고릅니다."])) +
      part("그 밖에", notes("윷가락은 네 개 모두 반반의 확률로 뒤집힙니다.", "무르기와 저장은 없습니다. 새로고침하면 처음으로 돌아갑니다.")),
    "yut-nori",
  );
}
