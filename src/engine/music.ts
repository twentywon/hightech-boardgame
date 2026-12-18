import { audioOn } from "../core/personal";
import { games } from "../core/catalog";
import lounge from "./tracks/lounge.mp3?inline";
import board from "./tracks/board.mp3?inline";
import cards from "./tracks/cards.mp3?inline";
import dice from "./tracks/dice.mp3?inline";
import puzzle from "./tracks/puzzle.mp3?inline";
import arcade from "./tracks/arcade.mp3?inline";
import sports from "./tracks/sports.mp3?inline";
import east from "./tracks/east.mp3?inline";

const recordings = { lounge, board, cards, dice, puzzle, arcade, sports, east };
type Track = keyof typeof recordings;
const genres: Record<string, Track> = {
  보드게임: "board", 카드게임: "cards", 주사위게임: "dice", 퍼즐게임: "puzzle", 아케이드게임: "arcade", 스포츠게임: "sports",
};
const traditional = new Set(["오목", "돌림 오목", "장기", "윷놀이", "고누", "바둑", "투호", "알까기", "마작 솔리테어", "주몽게임"]);
const score = new Map(games.map(g => [
  g.en.toLowerCase().replaceAll(" ", "-"),
  traditional.has(g.name) ? "east" as const : genres[g.category],
]));

export function musicFor(game: string): Track {
  return score.get(game) ?? "board";
}

/** Preserve the position of the lobby jazz and the current game through pause and tab switches. */
export function attachMusic(selection: () => Track | null) {
  let active: HTMLAudioElement | undefined;
  let lobby: HTMLAudioElement | undefined;
  let table: HTMLAudioElement | undefined;
  let theme: Track | undefined;
  function create(name: Track) {
    const audio = new Audio(recordings[name]);
    audio.loop = true;
    audio.volume = name === "lounge" ? 0.32 : 0.21;
    return audio;
  }

  const sync = () => {
    const wanted = audioOn("music") && !document.hidden ? selection() : null;
    if (wanted === null) {
      active?.pause();
      return;
    }
    if (wanted !== "lounge" && theme !== wanted) {
      table?.pause();
      table = create(wanted);
      theme = wanted;
    }
    const next = wanted === "lounge" ? (lobby ??= create("lounge")) : table!;
    if (active !== next) active?.pause();
    active = next;
    // Mobile browsers can require a fresh gesture after returning to the app.
    if (next.paused) void next.play().catch(() => {});
  };
  const activate = (event: Event) => {
    if (!event.isTrusted) return;
    if (!active || active.paused) sync();
  };
  document.addEventListener("click", activate, true);
  document.addEventListener("keydown", activate, true);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => active?.pause());
  window.addEventListener("pageshow", sync);
  window.addEventListener("wtg-audio", sync);
  sync();
  return sync;
}
