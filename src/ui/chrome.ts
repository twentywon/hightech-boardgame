import { revealTable } from "./menu-motion";
import { capturing, mirrorStatus } from "./banner";
import { modal, setupDialog } from "./dialog";
import winArt from "../assets/result/win.svg?raw";
import loseArt from "../assets/result/lose.svg?raw";
import drawArt from "../assets/result/draw.svg?raw";
const pauseIcons: Record<string, string> = {
  resume: '<path d="M7 4.8 Q7 3 8.7 4L20 11 Q21.5 12 20 13L8.7 20 Q7 21 7 19.2Z" fill="currentColor" stroke="none"/>',
  restart: '<path d="M3 5v6h6M3.4 10A9 9 0 1 1 5 18"/>',
  rules: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  back: '<path d="M10 4H5q-2 0-2 2v12q0 2 2 2h5m-1-8h12m-5-5 5 5-5 5"/>',
  "net-room": '<circle cx="9" cy="7" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 4a3.5 3.5 0 0 1 0 7m2 3q4 1 4 6"/>',
};

/** Reuse each table's controls, including room and game-specific actions. */
function pauseMenu(main: HTMLElement, board: HTMLElement, onPause?: (on: boolean, help?: boolean) => void) {
  const top = main.querySelector<HTMLElement>(".game-top")!,
    back = top.querySelector<HTMLButtonElement>("#back")!,
    nav = document.createElement("div");
  back.textContent = "나가기";
  back.classList.remove("text-button");
  back.removeAttribute("aria-label");
  top.querySelector("h1")?.classList.add("sr-only");
  nav.className = "board-nav board-pause";
  nav.innerHTML = `<button id="pg-pause" class="board-icon pause-icon" aria-haspopup="dialog" aria-label="일시정지"><i aria-hidden="true"></i></button>
    <button id="pg-help" class="board-icon" aria-haspopup="dialog" aria-label="게임 방법" title="게임 방법">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.1" stroke-linecap="round">
        <path d="M7.1 7.6C7.6 2 17 2 17 7.5c0 4.1-5 3.9-5 7"/>
        <circle cx="12" cy="19.8" r="1.8" fill="currentColor" stroke="none"/>
      </svg>
    </button>`;
  board.append(nav);
  const pause = nav.querySelector<HTMLButtonElement>("#pg-pause")!,
    help = nav.querySelector<HTMLButtonElement>("#pg-help")!;
  function hold(helpOnly = false) {
    if (main.hasAttribute("data-menu-paused")) return;
    main.toggleAttribute("data-menu-paused", true);
    onPause?.(true, helpOnly);
    // Remain paused through rules, room and setup dialogs.
    let check = 0;
    const resume = () => {
      if (main.isConnected && document.querySelector("dialog[open]")) return;
      clearTimeout(check);
      observe.disconnect();
      main.removeAttribute("data-menu-paused");
      if (main.isConnected) onPause?.(false);
    };
    const observe = new MutationObserver(() => {
      // A menu action can open another dialog after the capture phase.
      clearTimeout(check);
      check = window.setTimeout(resume, 0);
    });
    for (const root of [document.body, main.parentElement!, main]) observe.observe(root, { childList: true });
    return resume;
  }
  help.onclick = () => {
    if (document.querySelector("dialog[open]")) return;
    hold(true);
    top.querySelector<HTMLButtonElement>("#rules")!.click();
  };
  pause.onclick = () => {
    if (document.querySelector("dialog[open]")) return;
    const d = document.createElement("dialog");
    d.className = "pause-menu";
    d.setAttribute("aria-labelledby", "pause-title");
    d.innerHTML = `<h2 id="pause-title" tabindex="-1" autofocus>일시정지</h2><button class="primary" id="resume">계속하기</button>`;
    const resume = hold();
    d.append(top);
    for (const button of d.querySelectorAll("button")) {
      const icon = pauseIcons[button.id];
      if (icon && !button.querySelector("svg")) button.insertAdjacentHTML("afterbegin",
        `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`);
    }
    main.append(d);
    const close = (continueGame = false) => {
      if (!d.isConnected) return;
      if (d.open) d.close();
      if (top.parentNode === d) main.prepend(top);
      d.remove();
      // Restore game keyboard input before the next Space can activate Pause again.
      if (continueGame) resume?.();
    };
    d.addEventListener("close", () => close(true), { once: true });
    d.addEventListener("click", (e) => {
      const button = e.target instanceof Element && e.target.closest("button");
      if (e.target === d || button) close(!button || button.id === "resume");
    }, true);
    d.onkeydown = (e) => {
      if (!e.repeat && ["p", "P", "ㅔ"].includes(e.key)) {
        e.preventDefault();
        close(true);
      }
    };
    d.showModal();
  };
}

export function dress(setup: (host: HTMLElement) => void, controls: string[] = [], onPause?: (on: boolean, help?: boolean) => void) {
  const main = document.querySelector<HTMLElement>("main.game-layout"),
    board = main?.querySelector<HTMLElement>(".board-area"),
    side = main?.querySelector<HTMLElement>("aside.game-sidebar");
  if (!main || !board || !side) return;
  // For these games the panel beside the table is gone: what it says is written over the table itself.
  const game = document.documentElement.dataset.game ?? "";
  revealTable(main, game);
  if (HUD.has(game)) {
    main.classList.add("hud");
    if (INK.has(game)) main.classList.add("hud-ink");
  }
  // What the player presses to play goes onto the table, in the order given.
  const box = document.createElement("div");
  box.className = "board-controls";
  for (const selector of controls) side.querySelectorAll<HTMLElement>(selector).forEach((el) => box.append(el));
  // Keep primary game actions separate from the shared undo and hint controls.
  board.querySelectorAll<HTMLElement>(":scope > .pg-tools, :scope > .tour-end").forEach((el) => box.append(el));
  board.append(box);
  const assists = document.createElement("div");
  assists.className = "board-assists";
  assists.setAttribute("role", "group");
  assists.setAttribute("aria-label", "보조 조작");
  const puzzle = !!side.querySelector(".puzzle-panel");
  // Keep a stable order even if the game's buttons came from different parts of the panel.
  if (puzzle) box.querySelectorAll(".pg-tool:not(.sr-only)").forEach(button => assists.append(button));
  for (const selector of [
    "#undo, #pg-undo, #pc-undo, #sp-undo, .pg-assist",
    "#hint, #pc-hint, #sp-hint, #pz-hint",
    ".assist button, #chess-claim, #pz-restart, #pz-new",
  ]) {
    main.querySelectorAll<HTMLButtonElement>(selector).forEach(button => assists.append(button));
  }
  // A separate sidebar ends at the screen edge. Anchor the row to the whole table in that case.
  if (assists.childElementCount) {
    const host = main.matches(".hud, .no-panel") ? board : main.querySelector(".table-layout");
    (host ?? board).append(assists);
  }
  pauseMenu(main, board, onPause);
  // No English title and no small print over the table: what the game was set up as is told in the panel.
  const label = board.querySelector(".board-label"),
    mode = label?.querySelector("span:last-child")?.textContent?.trim();
  label?.remove();
  if (mode) {
    const line = document.createElement("p");
    line.className = "side-mode";
    // Not shown: the user asked for the panel to open with what is going on, not with a line about the rules.
    line.hidden = true;
    line.textContent = mode;
    side.prepend(line);
  }
  // When the game is over its result comes up in a window, with a way to another game. The panel's own
  // result block (shown at that moment) is what is read.
  // Puzzles offer the next stage in their own panel.
  const result = side.querySelector<HTMLElement>(".yd-result");
  if (result && !puzzle)
    new MutationObserver(() => {
      if (result.hidden) {
        delete result.dataset.told;
        board.querySelector(".board-finale")?.remove();
      }
      else if (!result.dataset.told) {
        result.dataset.told = "1";
        announce(
          () => (result.isConnected && !result.hidden ? (result.querySelector("p")?.textContent ?? "") : ""),
          setup,
          () => (result.dataset.outcome as Outcome | undefined) ?? "win",
        );
      }
    }).observe(result, { attributes: true, attributeFilter: ["hidden"] });
  // With no window at the end, the result is told where the turn was: the status line takes the result block's sentence
  // (and keeps it, whatever the screen writes there afterwards) for as long as the block is shown.
  const turn = side.querySelector<HTMLElement>("#turn");
  if (result && turn && !RESULT_WINDOWS) {
    const tell = () => {
      const line = result.hidden ? "" : (result.querySelector("p")?.textContent ?? "");
      if (line && turn.textContent !== line) {
        turn.textContent = line;
        mirrorStatus();
      }
    };
    new MutationObserver(tell).observe(result, { attributes: true, attributeFilter: ["hidden"], childList: true, subtree: true, characterData: true });
    new MutationObserver(tell).observe(turn, { childList: true, characterData: true, subtree: true });
  }
  const restart = main.querySelector<HTMLButtonElement>("#restart");
  if (restart) restart.onclick = () => setupDialog(setup);
}

/**
 * Games whose panel is not shown beside the table: its words (players, scores, chips, counts) stand over the
 * table's lower left as plain lettering, as in chess and janggi (the user asked). `INK` games have a light
 * table and take dark letters.
 */
const HUD = new Set(["gomoku", "reversi", "chess", "janggi", "yut-nori", "hexa-germ-war", "dots-and-boxes", "mancala", "spider", "klondike", "freecell", "world-tour", "battleship", "indian-poker", "table-soccer", "air-hockey", "table-tennis", "badminton", "falling-blocks", "brick-breaker", "minesweeper", "fruit-merge", "meat-grill", "go", "darts", "nim", "tactical-battle", "carom-billiards", "laser-chess", "continent-conquest", "hex-conquest", "hula"]),
  INK = new Set(["minesweeper", "fruit-merge", "falling-blocks", "mancala"]);

/**
 * The end of a game, told in the middle of the table (the user asked): 승리, 패배 or 무승부 in large letters, and
 * after a moment 다시 하기 (the game's own new-game window) and 다른 게임 (back to the collection) under it.
 * It stays until one is pressed or the game is begun again; the table itself can still be looked at round it.
 */
/** Games that end when their clock runs out: their end says so instead of a win or a loss. Basketball's run is
 *  lost when a stage's clock runs out first and won when every stage is made. */
const TIMED: Record<string, Partial<Record<Outcome, string>>> = {
  "meat-grill": { win: "시간 종료", lose: "시간 종료", draw: "시간 종료" },
  "whack-a-mole": { win: "시간 종료", lose: "시간 종료", draw: "시간 종료" },
  fishing: { win: "시간 종료", lose: "시간 종료", draw: "시간 종료" },
  basketball: { win: "성공", lose: "시간 종료" },
  // 사격 is a score: its end is the end of the round (pellets, clays, or the hunt's clock or cartridges).
  shooting: { win: "사격 종료", lose: "사격 종료", draw: "사격 종료" },
  // 슬롯 카: first home is 우승; any other place against the computer is the race's end, not a defeat.
  "slot-car": { win: "우승", lose: "레이스 종료" },
  // 주차 요원 is a shift: its end is the clock running out.
  "valet-parking": { win: "근무 종료", lose: "근무 종료", draw: "근무 종료" },
};
export function finale(outcome: Outcome, setup?: (host: HTMLElement) => void) {
  const board = document.querySelector<HTMLElement>(".board-area");
  if (!board || capturing()) return;
  board.querySelector(".board-finale")?.remove();
  // The match's own end is told alone: a set's word still standing goes.
  board.querySelectorAll(".board-interlude").forEach((el) => el.remove());
  const box = document.createElement("div"),
    word = document.createElement("b"),
    ways = document.createElement("div"),
    again = document.createElement("button"),
    other = document.createElement("button");
  box.className = `board-finale ${outcome}`;
  word.className = "finale-word";
  word.setAttribute("aria-hidden", "true");
  // A game whose clock simply runs out is neither won nor lost.
  word.textContent = TIMED[document.documentElement.dataset.game ?? ""]?.[outcome] ?? ART[outcome].word;
  ways.className = "finale-ways";
  ways.hidden = true;
  again.id = "finale-again";
  again.className = "primary";
  again.textContent = "다시 하기";
  other.id = "finale-other";
  other.textContent = "다른 게임";
  again.onclick = () => {
    box.remove();
    if (setup) setupDialog(setup);
    else document.querySelector<HTMLButtonElement>("#restart")?.click();
  };
  other.onclick = () => {
    box.remove();
    document.querySelector<HTMLButtonElement>("#back")?.click();
  };
  ways.append(again, other);
  box.append(word, ways);
  board.append(box);
  setTimeout(() => {
    if (box.isConnected) ways.hidden = false;
  }, 1300);
  // A new game begun on the same table (or a move taken back) changes the count: the finale goes. Only a real change
  // does: the screen writes the same count again on every redraw (a tap anywhere after the end), and the user found
  // the final word went with any tap.
  const count = document.querySelector("#move-count");
  if (count) {
    const was = count.textContent;
    const watch = new MutationObserver(() => {
      if (!box.isConnected) return watch.disconnect();
      if (count.textContent === was) return;
      watch.disconnect();
      box.remove();
    });
    watch.observe(count, { childList: true, characterData: true, subtree: true });
  }
}

/**
 * How a set (a game, an end) of a match ended, for the person at the screen: `word` large (`2세트 승리`), coloured as
 * the finale colours `outcome`, and `detail` small under it (`28 : 27 · 세트점 4 : 0`).
 */
export interface SetResult {
  outcome: Outcome;
  word: string;
  detail?: string;
}
/** How long a set's word stands, fade included (ms). */
export const INTERLUDE_MS = 2400;
/**
 * A set of a match is over (the user asked): its word stands in the middle of the table for about two seconds and
 * fades, with no buttons and taking no input. It is decoration (aria-hidden: the panel says the same in words), off
 * while `capturing()`, and never stands over the match's own `finale`. A word called out a moment before (an arrow's
 * value) is let finish first; one called out while it stands takes its place.
 */
export function interlude(outcome: Outcome, word: string, detail = "") {
  const at = () => {
    const board = document.querySelector<HTMLElement>(".board-area");
    return board?.isConnected && !capturing() && !board.querySelector(".board-finale") ? board : null;
  };
  const show = () => {
    const board = at();
    if (!board) return;
    // The word before it is fading by now.
    board.querySelectorAll(".board-interlude, .board-shout").forEach((el) => el.remove());
    const box = document.createElement("div"),
      big = document.createElement("b"),
      small = document.createElement("span");
    box.className = `board-interlude ${outcome}`;
    box.dataset.outcome = outcome;
    box.setAttribute("aria-hidden", "true");
    big.className = "interlude-word";
    big.textContent = word;
    small.className = "interlude-detail";
    small.textContent = detail;
    small.hidden = !detail;
    box.append(big, small);
    board.append(box);
    const watch = new MutationObserver((records) => {
      if (records.some((r) => [...r.addedNodes].some((n) => n instanceof HTMLElement && n.classList.contains("board-shout")))) box.remove();
    });
    watch.observe(board, { childList: true });
    setTimeout(() => {
      watch.disconnect();
      box.remove();
    }, INTERLUDE_MS);
  };
  if (!at()) return;
  if (at()!.querySelector(".board-shout")) setTimeout(show, 1150);
  else show();
}

export type Outcome = "win" | "lose" | "draw";
const ART: Record<Outcome, { picture: string; word: string }> = {
  win: { picture: winArt, word: "승리" },
  lose: { picture: loseArt, word: "패배" },
  draw: { picture: drawArt, word: "무승부" },
};
/**
 * The picture that heads a result window: a trophy in a burst of light and
 * confetti for a win, a crying face under falling rain for a loss, a
 * handshake for a draw. The pictures are Twemoji (CC BY 4.0, see
 * `public/emoji-license.txt`), inlined.
 */
export function resultArt(outcome: Outcome) {
  const { picture, word } = ART[outcome],
    bits = Array.from({ length: outcome === "draw" ? 0 : 18 }, (_, i) => `<i style="--i:${i};--x:${(i * 37) % 100}"></i>`).join("");
  return `<div class="result-art ${outcome}" aria-hidden="true"><span class="result-glow"></span>${bits}<span class="result-picture">${picture}</span><b class="result-word">${word}</b></div>`;
}
/**
 * Says how a game ended in a window, once the table has come to rest and no
 * other window is open. `text` is asked for at that moment and may answer
 * with nothing when the result no longer stands (a move taken back);
 * `outcome` says, for the person at the screen, whether to cheer or to mourn.
 */
/** False while the user wants no window at the end of a game: the result stays in the status line and the panel. */
export const RESULT_WINDOWS = false;
export function announce(text: () => string, setup?: (host: HTMLElement) => void, outcome: () => Outcome = () => "win") {
  if (!RESULT_WINDOWS) {
    // No window: the result's word comes up in the middle of the table, and then the ways on under it.
    const wait = () => {
      const board = document.querySelector<HTMLElement>(".board-area");
      if (!board?.isConnected) return;
      if (document.querySelector("dialog[open]") || document.querySelector("#board[data-animating='true']")) {
        setTimeout(wait, 300);
        return;
      }
      if (text()) finale(outcome(), setup);
    };
    setTimeout(wait, 700);
    return;
  }
  const show = () => {
    if (document.querySelector("dialog[open]")) {
      setTimeout(show, 400);
      return;
    }
    const line = text();
    if (!line) return;
    // Brief and large: the first sentence is the result, the rest stands small under it.
    const cut = /^(.*?[.!?])\s+(.+)$/s.exec(line),
      body = document.createElement("p"),
      head = document.createElement("b"),
      rest = document.createElement("span");
    body.className = "result-text";
    head.textContent = cut ? cut[1] : line;
    rest.textContent = cut ? cut[2] : "";
    body.append(head, ...(cut ? [rest] : []));
    modal("게임 결과", resultArt(outcome()) + body.outerHTML, [
      { text: "확인", action: () => {} },
      ...(setup ? [{ text: "새 게임", action: () => setupDialog(setup) }] : []),
    ]);
  };
  setTimeout(show, 900);
}
