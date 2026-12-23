import { pickStone } from "./stone-picker";
import { beginTableVisit, handleOpeningKey, moveMenu, revealTable } from "./menu-motion";
import { escapeHtml } from "./text";
import { bindCollection, collectionMarkup, playSheet, type Play } from "./collection";
import { handheld } from "./soccer-room";
import { settingsButton, personalSettings, dailyButton, bindProgress } from "./personal";
import { setEntryMode, trackStart } from "./progress";
import { autoQuality } from "../engine/quality";
import { mirrorStatus } from "./banner";
import { RESULT_WINDOWS, dress, finale, resultArt } from "./chrome";
import { chessGuide, mountChess } from "./chess";
import { yachtGuide, mountYacht, type YachtOptions } from "./yacht";
import { yutGuide, mountYut, type YutOptions } from "./yut";
import { mountPointGame, type PointOptions } from "./point-game";
import { hexaConfig } from "../games/hexa/config";
import { morrisConfig } from "../games/morris/config";
import { gonuConfig } from "../games/gonu/config";
import { checkersConfig } from "../games/checkers/config";
import { dotsConfig } from "../games/dots/config";
import { hexConfig } from "../games/hex/config";
import { mancalaConfig } from "../games/mancala/config";
import { snakesConfig } from "../games/snakes/config";
import { seaBattleConfig } from "../games/seabattle/config";
import { fourRowConfig } from "../games/fourrow/config";
import { twistConfig } from "../games/twist/config";
import { hareConfig } from "../games/hare/config";
import { hitBlowConfig } from "../games/hitblow/config";
import { wallRaceConfig } from "../games/wallrace/config";
import { dominoConfig } from "../games/domino/config";
import { alkkagiConfig } from "../games/alkkagi/config";
import { carromConfig } from "../games/carrom/config";
import { tileRummyConfig } from "../games/tilerummy/config";
import { starHopConfig } from "../games/starhop/config";
import { ludoConfig } from "../games/ludo/config";
import { indianConfig } from "../games/indian/config";
import { poolConfig } from "../games/pool/config";
import { foosballConfig } from "../games/foosball/config";
import { blocksConfig } from "../games/blocks/config";
import { mergeConfig } from "../games/merge/config";
import { bricksConfig } from "../games/bricks/config";
import { pegConfig } from "../games/peg/config";
import { marbleConfig } from "../games/marble/config";
import { pourConfig } from "../games/pour/config";
import { riverConfig } from "../games/river/config";
import { hanoiConfig } from "../games/hanoi/config";
import { lightsConfig } from "../games/lights/config";
import { queensConfig } from "../games/queens/config";
import { knightConfig } from "../games/knight/config";
import { tiltConfig } from "../games/tilt/config";
import { hauntConfig } from "../games/haunt/config";
import { skylineConfig } from "../games/skyline/config";
import { balanceConfig } from "../games/scale/config";
import { snakeConfig } from "../games/snake/config";
import { whackConfig } from "../games/whack/config";
import { fishingConfig } from "../games/fishing/config";
import { valetConfig } from "../games/valet/config";
import { tictactoeConfig } from "../games/tictactoe/config";
import { airHockeyConfig } from "../games/airhockey/config";
import { tableTennisConfig } from "../games/pingpong/config";
import { badmintonConfig } from "../games/badminton/config";
import { basketballConfig } from "../games/basketball/config";
import { clawConfig } from "../games/claw/config";
import { foxGeeseConfig } from "../games/foxgeese/config";
import { taflConfig } from "../games/tafl/config";
import { urConfig } from "../games/ur/config";
import { tentsConfig } from "../games/tents/config";
import { amazonsConfig } from "../games/amazons/config";
import { backgammonConfig } from "../games/backgammon/config";
import { oneCardConfig } from "../games/onecard/config";
import { hulaConfig } from "../games/hula/config";
import { oldMaidConfig } from "../games/oldmaid/config";
import { curlingConfig } from "../games/curling/config";
import { starBattleConfig } from "../games/starbattle/config";
import { pipesConfig } from "../games/pipes/config";
import { goConfig } from "../games/go/config";
import { bridgesConfig } from "../games/bridges/config";
import { tracksConfig } from "../games/tracks/config";
import { parkingConfig } from "../games/parking/config";
import { glideConfig } from "../games/glide/config";
import { trapCatConfig } from "../games/trapcat/config";
import { bulbLinkConfig } from "../games/bulblink/config";
import { telescopeConfig } from "../games/telescope/config";
import { lightCableConfig } from "../games/lightcable/config";
import { mahjongConfig } from "../games/mahjong/config";
import { minesConfig } from "../games/mines/config";
import { fruitConfig } from "../games/fruit/config";
import { grillConfig } from "../games/grill/config";
import { slideConfig } from "../games/slide/config";
import { dartsConfig } from "../games/darts/config";
import { bowlingConfig } from "../games/bowling/config";
import { minigolfConfig } from "../games/minigolf/config";
import { frogConfig } from "../games/frog/config";
import { laserConfig } from "../games/laser/config";
import { nimConfig } from "../games/nim/config";
import { tacticsConfig } from "../games/tactics/config";
import { numberCodeConfig } from "../games/numbercode/config";
import { caromConfig } from "../games/carom/config";
import { laserChessConfig } from "../games/laserchess/config";
import { archeryConfig } from "../games/archery/config";
import { tuhoConfig } from "../games/tuho/config";
import { shootingConfig } from "../games/shooting/config";
import { marblePushConfig } from "../games/push/config";
import { hexConquestConfig } from "../games/hexconquest/config";
import { slotCarConfig } from "../games/slotcar/config";
import { soccerConfig, gravitySoccerConfig } from "../games/soccer/config";
import { goldRaidConfig } from "../games/goldraid/config";
import { rRouletteConfig } from "../games/rroulette/config";
import { bowDuelConfig } from "../games/bowduel/config";
import { territoryConfig } from "../games/territory/config";
import type { PointConfig } from "./point-game";
import { thumb } from "./thumbs";
import { mountSpider, type SpiderController, type SpiderOptions } from "./spider";
import { mountPatience, type PatienceController } from "./patience";
import { klondikeConfig, type KlondikeOptions } from "../games/klondike/config";
import { freecellConfig } from "../games/freecell/config";
import { tourGuide, mountTour, type TourOptions } from "./tour";
import { conquestGuide, CONQUEST_DEFAULTS, mountConquest, type ConquestOptions } from "./conquest";
import { janggiGuide, mountJanggi, type JanggiOptions } from "./janggi";
import { reversiGuide, mountReversi } from "./reversi";
import { getOptions as getReversiOptions, setOptions as setReversiOptions } from "../games/reversi/storage";
import { entryDialog, guideDialog, modal, setupDialog } from "./dialog";
import { UPDATES } from "../core/updates";
import {
  type Mode,
  getAIOptions,
  setAIOptions,
  getStats,
  addResult,
  type Record as Tally,
} from "../core/storage";
import {
  createGame,
  play,
  undo,
  type Point,
  type Player,
} from "../games/gomoku/rules";
import { AIClient } from "../games/gomoku/ai/client";
import {
  profiles,
  aiLevels, ONLINE_AI,
  type Difficulty,
} from "../games/gomoku/ai/difficulty";
import { BoardView } from "../engine/board-view";
import { Sound } from "../engine/sound";
import { NetTable } from "./net-table";
import { canJoin, openJoin, joinLabel } from "./net-join";
import type { OnlineJoin } from "../net/online";
import type { TableController } from "./net-lobby";
import { onlineGames } from "../net/route";
import { conquestNet, tourNet, yutNet } from "../net/screens";
import { installRoomRouter } from "./room-switch";
import { gomokuMove, gomokuNet } from "../net/boards";
const app = document.querySelector<HTMLDivElement>("#app")!;
let state = createGame(),
  mode: Mode = "ai",
  view: BoardView | null = null,
  candidate: Point | null = null,
  timer: ReturnType<typeof setTimeout> | null = null,
  resultTimer: ReturnType<typeof setTimeout> | null = null,
  lockedUntil = 0;
let resultPending = false;
let tableController: TableController | null = null;
let janggiOptions: JanggiOptions = {
  mode: "ai",
  difficulty: "normal",
  color: "black",
  formation: "NENE",
  rivalFormation: "NENE",
};
// Kept for this page only, like the chess preferences.
let yachtOptions: YachtOptions = { mode: "ai" };
let yutOptions: YutOptions = { mode: "ai", players: 2 };
let spider: SpiderController | null = null;
let spiderOptions: SpiderOptions = { suits: "1" };
/** Klondike and FreeCell share the patience screen; what was last chosen for each is kept for this page only. */
let patience: PatienceController | null = null;
let klondikeOptions: KlondikeOptions = { draw: "1" };
let tourOptions: TourOptions = { opponents: 1, humans: 1 };
let conquestOptions: ConquestOptions = { ...CONQUEST_DEFAULTS };
/** The games that share the point-board screen, and what was last chosen for each. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pointGames: Record<string, { config: PointConfig<any>; options: PointOptions }> = {
  "hexa-germ-war": { config: hexaConfig, options: { mode: "ai", variant: "classic", level: "normal" } },
  "nine-men's-morris": { config: morrisConfig, options: { mode: "ai", variant: "", level: "normal" } },
  gonu: { config: gonuConfig, options: { mode: "ai", variant: "well", level: "normal" } },
  checkers: { config: checkersConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "dots-and-boxes": { config: dotsConfig, options: { mode: "ai", variant: "5", level: "normal" } },
  hex: { config: hexConfig, options: { mode: "ai", variant: "9", level: "normal" } },
  mancala: { config: mancalaConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "snakes-and-ladders": { config: snakesConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "battleship": { config: seaBattleConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "four-in-a-row": { config: fourRowConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "twist-five": { config: twistConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "hare-and-hounds": { config: hareConfig, options: { mode: "ai", variant: "hounds", level: "normal" } },
  "number-baseball": { config: hitBlowConfig, options: { mode: "ai", variant: "3", level: "normal" } },
  "wall-race": { config: wallRaceConfig, options: { mode: "ai", variant: "", level: "normal" } },
  dominoes: { config: dominoConfig, options: { mode: "ai", variant: "", level: "normal" } },
  alkkagi: { config: alkkagiConfig, options: { mode: "ai", variant: "go-5", level: "normal" } },
  carrom: { config: carromConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "tile-rummy": { config: tileRummyConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "chinese-checkers": { config: starHopConfig, options: { mode: "ai", variant: "", level: "normal" } },
  ludo: { config: ludoConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "pocket-ball": { config: poolConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "indian-poker": { config: indianConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "table-soccer": { config: foosballConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "falling-blocks": { config: blocksConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "2048": { config: mergeConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "brick-breaker": { config: bricksConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "peg-solitaire": { config: pegConfig, options: { mode: "ai", variant: "full", level: "normal" } },
  "marble-shot": { config: marbleConfig, options: { mode: "ai", variant: "6", level: "normal" } },
  "water-pouring": { config: pourConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "river-crossing": { config: riverConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "tower-of-hanoi": { config: hanoiConfig, options: { mode: "ai", variant: "3", level: "normal" } },
  "lights-on": { config: lightsConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "queens-on-the-board": { config: queensConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "knight-tour": { config: knightConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "turning-maze": { config: tiltConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "haunted-mirrors": { config: hauntConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "building-puzzle": { config: skylineConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "balance-quiz": { config: balanceConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  snake: { config: snakeConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "whack-a-mole": { config: whackConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  fishing: { config: fishingConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "valet-parking": { config: valetConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "tic-tac-toe": { config: tictactoeConfig, options: { mode: "ai", variant: "classic", level: "normal" } },
  "air-hockey": { config: airHockeyConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "table-tennis": { config: tableTennisConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  badminton: { config: badmintonConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  basketball: { config: basketballConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "claw-machine": { config: clawConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "fox-and-geese": { config: foxGeeseConfig, options: { mode: "ai", variant: "geese", level: "normal" } },
  hnefatafl: { config: taflConfig, options: { mode: "ai", variant: "defenders", level: "normal" } },
  "royal-game-of-ur": { config: urConfig, options: { mode: "ai", variant: "", level: "normal" } },
  tents: { config: tentsConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "game-of-the-amazons": { config: amazonsConfig, options: { mode: "ai", variant: "", level: "normal" } },
  backgammon: { config: backgammonConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "one-card": { config: oneCardConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "old-maid": { config: oldMaidConfig, options: { mode: "ai", variant: "", level: "normal" } },
  hula: { config: hulaConfig, options: { mode: "ai", variant: "3", level: "normal" } },
  curling: { config: curlingConfig, options: { mode: "ai", variant: "3", level: "normal" } },
  "star-battle": { config: starBattleConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  pipes: { config: pipesConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  // Titled 하시 (HASHI) at the user's request; its id follows the catalog's English name.
  hashi: { config: bridgesConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "train-tracks": { config: tracksConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "parking-escape": { config: parkingConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "glide-cube": { config: glideConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "trap-the-cat": { config: trapCatConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "bulb-link": { config: bulbLinkConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "telescope-push": { config: telescopeConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "light-cable": { config: lightCableConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "mahjong-solitaire": { config: mahjongConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  minesweeper: { config: minesConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "fruit-merge": { config: fruitConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "meat-grill": { config: grillConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  go: { config: goConfig, options: { mode: "ai", variant: "19", level: "normal" } },
  "sliding-puzzle": { config: slideConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  darts: { config: dartsConfig, options: { mode: "ai", variant: "countup", level: "normal" } },
  bowling: { config: bowlingConfig, options: { mode: "ai", variant: "duel", level: "normal" } },
  "mini-golf": { config: minigolfConfig, options: { mode: "ai", variant: "duel", level: "normal" } },
  "frog-hop": { config: frogConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  "laser-reflection": { config: laserConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  nim: { config: nimConfig, options: { mode: "ai", variant: "nim", level: "normal" } },
  "tactical-battle": { config: tacticsConfig, options: { mode: "ai", variant: "dungeon", level: "normal" } },
  "number-code": { config: numberCodeConfig, options: { mode: "ai", variant: "", level: "normal" } },
  "carom-billiards": { config: caromConfig, options: { mode: "ai", variant: "four", level: "normal" } },
  "laser-chess": { config: laserChessConfig, options: { mode: "ai", variant: "classic", level: "normal" } },
  archery: { config: archeryConfig, options: { mode: "ai", variant: "match", level: "normal" } },
  tuho: { config: tuhoConfig, options: { mode: "ai", variant: "1", level: "normal" } },
  shooting: { config: shootingConfig, options: { mode: "ai", variant: "bb", level: "normal" } },
  "marble-push": { config: marblePushConfig, options: { mode: "ai", variant: "standard", level: "normal" } },
  // 헥스 정복전 is a territory game like 대륙 쟁탈전, played on the point-game screen.
  "hex-conquest": { config: hexConquestConfig, options: { mode: "ai", variant: "", level: "normal" } },
  // 슬롯 카: the course is the variant; laps, computers and people are its settings.
  "slot-car": { config: slotCarConfig, options: { mode: "ai", variant: "eight", level: "normal" } },
  // 축구: the variant is the pitch (flat or gravity); the waiting room's teams and the limits are its settings.
  "gravity-soccer": { config: gravitySoccerConfig, options: { mode: "ai", variant: "gravity", level: "normal" } },
  soccer: { config: soccerConfig, options: { mode: "ai", variant: "flat", level: "normal" } },
  // 금화 쟁탈전: the variant is the castle's size (60, 100 or 150 gold) or three minutes on the clock.
  "gold-raid": { config: goldRaidConfig, options: { mode: "ai", variant: "100", level: "normal" } },
  "russian-roulette": { config: rRouletteConfig, options: { mode: "ai", variant: "", level: "normal" } },
  // 주몽게임: the variant is the field (windy or calm); the gap and the mounds are laid afresh each game.
  "archer-duel": { config: bowDuelConfig, options: { mode: "ai", variant: "calm", level: "normal" } },
  // 땅따먹기: the variant is the round's length (2, 3 or 5 minutes); the computers beside me are its setting.
  territory: { config: territoryConfig, options: { mode: "ai", variant: "180", level: "normal" } },
};
let chessOptions = { difficulty: "normal", color: "white" } as import("../core/ai").AIOptions;
const ai = new AIClient();
/** Offline play waits for a colour choice on the board before the first turn. */
let pickingStone = false;
/** Why the last point chosen was refused, shown until the next choice. */
let refusal = "";
const tally = (t: Tally) => `${t.win}승 ${t.loss}패 ${t.draw}무`;
let reversiOptions = getReversiOptions();
let aiOptions = getAIOptions(),
  difficulty: Difficulty = aiOptions.difficulty,
  human: Player = 1;
let sessionGeneration = 0;
let aiError = "";
/** Gomoku online (온라인 멀티): the room's game is on the table; `wantWifi`, the setup chose it. */
let wifi = false,
  wantWifi = false;
const isAITurn = () => (wifi ? gomokuRoom.computer(state) : mode === "ai" && state.turn !== human);
const gomokuRoom: NetTable<typeof state> = new NetTable<typeof state>({
  net: gomokuNet,
  title: "오목",
  options: () => ({ noDoubleThree: false }),
  begin(next, fresh) {
    wifi = true;
    mode = "local";
    difficulty = ONLINE_AI;
    if (fresh) {
      state = next;
      lockedUntil = 0;
      refusal = "";
      game();
      return;
    }
    // Rebuilt from the room's list (an undo, a return): shown at once.
    sessionGeneration++;
    ai.cancel();
    if (timer) clearTimeout(timer);
    if (resultTimer) clearTimeout(resultTimer);
    timer = resultTimer = null;
    resultPending = false;
    state = next;
    candidate = null;
    refusal = "";
    aiError = "";
    lockedUntil = performance.now() + 200;
    view?.renderState(state, false);
    update();
    scheduleAI();
  },
  show: (next) => accept(next),
  resting: () => !!view && !view.animating && performance.now() >= lockedUntil,
  table: () => !!view && !!document.getElementById("undo"),
  update: () => update(),
  resume: () => scheduleAI(),
  back: () => leave(),
});
function newMatch() {
  // Keep the current selection even when browser storage is unavailable.
  difficulty = aiOptions.difficulty;
  human =
    aiOptions.color === "white"
      ? 2
      : aiOptions.color === "random"
        ? Math.random() < 0.5
          ? 1
          : 2
        : 1;
  state = createGame();
  lockedUntil = 0;
  refusal = "";
}
function difficultyOptions(selected: Difficulty) {
  return aiLevels
    .map(
      (d) =>
        `<option value="${d}" ${d === selected ? "selected" : ""}>${profiles[d].label}</option>`,
    )
    .join("");
}
function aiForm() {
  return `<div id="ai-options" class="ai-options" ${mode === "ai" ? "" : "hidden"}><label>AI 난이도<select id="ai-difficulty">${difficultyOptions(aiOptions.difficulty)}</select></label></div>`;
}
const sound = new Sound();
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
function header() {
  return `<header><button class="brand" id="home" aria-label="World Table Games 홈"><span class="brand-mark" aria-hidden="true"><i></i><i></i></span><span class="brand-name">World Table Games<small>세계의 게임, 한 테이블에서</small></span></button></header>`;
}
function bindHeader() {
  $("home").onclick = () => menu();
}
function clear() {
  tableController?.dispose();
  tableController = null;
  spider?.dispose();
  spider = null;
  patience?.dispose();
  patience = null;
  sessionGeneration++;
  ai.cancel();
  if (timer) clearTimeout(timer);
  if (resultTimer) clearTimeout(resultTimer);
  timer = resultTimer = null;
  view?.dispose();
  view = null;
  candidate = null;
  pickingStone = false;
  aiError = "";
  resultPending = false;
}
type GameSelection =
  | "gomoku"
  | "reversi"
  | "chess"
  | "yacht-dice"
  | "janggi"
  | "yut-nori"
  | "hexa-germ-war"
  | "nine-men's-morris"
  | "gonu"
  | "checkers"
  | "dots-and-boxes"
  | "hex"
  | "mancala"
  | "snakes-and-ladders"
  | "spider"
  | "klondike"
  | "freecell"
  | "world-tour"
  | "continent-conquest"
  | "hex-conquest"
  | "battleship"
  | "four-in-a-row"
  | "twist-five"
  | "hare-and-hounds"
  | "number-baseball"
  | "wall-race"
  | "dominoes"
  | "alkkagi"
  | "carrom"
  | "tile-rummy"
  | "chinese-checkers"
  | "ludo"
  | "pocket-ball"
  | "indian-poker"
  | "table-soccer"
  | "falling-blocks"
  | "2048"
  | "brick-breaker"
  | "peg-solitaire"
  | "marble-shot"
  | "water-pouring"
  | "river-crossing"
  | "tower-of-hanoi"
  | "lights-on"
  | "queens-on-the-board"
  | "knight-tour"
  | "turning-maze"
  | "haunted-mirrors"
  | "building-puzzle"
  | "balance-quiz"
  | "snake"
  | "whack-a-mole"
  | "fishing"
  | "valet-parking"
  | "tic-tac-toe"
  | "air-hockey"
  | "table-tennis"
  | "badminton"
  | "basketball"
  | "claw-machine"
  | "fox-and-geese"
  | "hnefatafl"
  | "royal-game-of-ur"
  | "tents"
  | "game-of-the-amazons"
  | "backgammon"
  | "one-card"
  | "old-maid"
  | "hula"
  | "curling"
  | "star-battle"
  | "pipes"
  | "hashi"
  | "train-tracks"
  | "parking-escape"
  | "glide-cube"
  | "trap-the-cat"
  | "bulb-link"
  | "telescope-push"
  | "light-cable"
  | "mahjong-solitaire"
  | "minesweeper"
  | "fruit-merge"
  | "meat-grill"
  | "go"
  | "sliding-puzzle"
  | "darts"
  | "bowling"
  | "mini-golf"
  | "frog-hop"
  | "laser-reflection"
  | "nim"
  | "tactical-battle"
  | "number-code"
  | "carom-billiards"
  | "laser-chess"
  | "archery"
  | "tuho"
  | "shooting"
  | "marble-push"
  | "slot-car"
  | "soccer"
  | "gravity-soccer"
  | "gold-raid"
  | "russian-roulette"
  | "archer-duel"
  | "territory"
  | null;
function gomokuSetup() {
  return `<section class="featured"><div class="feature-copy"><span class="game-number">NO. 01 — STRATEGY</span><h2>오목 <span>Gomoku</span></h2><div class="game-meta">2인 · 약 10분 · 전략 보드게임</div><div class="mode-select"><label><input type="radio" name="mode" value="ai" ${mode === "ai" && !wantWifi ? "checked" : ""}> AI 대전</label><label><input type="radio" name="mode" value="local" ${mode === "local" && !wantWifi ? "checked" : ""}> 로컬 멀티</label><label><input type="radio" name="mode" value="net" ${wantWifi ? "checked" : ""}> 온라인 방 만들기</label></div>${aiForm()}<button class="primary" id="start">테이블에 앉기 <span>↗</span></button></div><div class="feature-art" role="img" aria-label="나무 오목판 미리보기"><div class="mini-board"><div class="mini-grid">${[35, 36, 37, 48, 49, 61, 62, 73].map((n, i) => `<i style="--r:${Math.floor(n / 11)};--c:${n % 11}" class="${i % 2 ? "white" : "black"}"></i>`).join("")}</div></div><span>한 수에 담긴 작은 여행</span></div></section>`;
}
/** Wires the gomoku setup panel, in the collection or in the new-game dialog. */
function bindGomokuSetup() {
  const rememberAI = () => {
    aiOptions = {
      difficulty: $<HTMLSelectElement>("ai-difficulty").value as Difficulty,
      color: aiOptions.color,
    };
    setAIOptions(aiOptions);
  };
  $("ai-difficulty").onchange = rememberAI;
  const arrange = (chosen: string) => {
    $("ai-options").hidden = chosen !== "ai";
  };
  arrange(document.querySelector<HTMLInputElement>("input[name=mode]:checked")!.value);
  document.querySelectorAll<HTMLInputElement>("input[name=mode]").forEach((input) =>
    (input.onchange = () => arrange(document.querySelector<HTMLInputElement>("input[name=mode]:checked")!.value)),
  );
  $("start").onclick = () => {
    const chosen = document.querySelector<HTMLInputElement>("input[name=mode]:checked")!.value;
    wantWifi = chosen === "net";
    // Online the room's window comes first; the game begins when the host starts it.
    if (wantWifi) return gomokuRoom.open();
    gomokuRoom.leave();
    wifi = false;
    mode = chosen as Mode;
    newMatch();
    game(true);
  };
}
/** The new-game dialog: the same panel as in the collection. */
function askNewGame() {
  setupDialog(fillGomokuSetup);
}
/** The setup in a window over the table: online a request to the room instead. */
function fillGomokuSetup(host: HTMLElement) {
  if (wifi && gomokuRoom.playing) return gomokuRoom.newGame(host);
  host.innerHTML = gomokuSetup();
  bindGomokuSetup();
}
type GameId = NonNullable<GameSelection>;

// Instructions can open before a controller has been mounted. Use the
// same reference tables as the in-game guide without starting a match.
const guides: Partial<Record<GameId, () => void>> = {
  gomoku: showRules,
  janggi: janggiGuide,
  chess: chessGuide,
  "yacht-dice": yachtGuide,
  "world-tour": tourGuide,
  "yut-nori": yutGuide,
  "continent-conquest": conquestGuide,
  reversi: reversiGuide,
};

function pickGame(id: GameId, restoreMode?: Play) {
  const config = pointGames[id]?.config;
  const solo = config?.solo || id === "spider" || id === "klondike" || id === "freecell";
  const modes: Play[] = ["ai"];
  if (!config?.computerOnly && !((id === "soccer" || id === "gravity-soccer") && handheld())) modes.push("local");
  if (!config || config.net) modes.push("net");
  if (solo || modes.length === 1) return enter(id);
  const sheet = playSheet(id, leave, modes, play => enter(id, sheet, play));
  sheet.querySelector<HTMLButtonElement>("#entry-rules")!.onclick =
    guides[id] ?? (() => guideDialog(config!.rulesTitle, config!.rules, id));
  openSheet(sheet);
  if (restoreMode) {
    sheet.querySelector<HTMLButtonElement>(`.mode-choices [data-play="${restoreMode}"]`)?.click();
    beginTableVisit(null);
  }
}

function openSheet(sheet: HTMLDialogElement, panel?: HTMLElement, rules?: () => void) {
  // Keep the form connected when its native selects become buttons.
  if (!sheet.isConnected) app.append(sheet);
  if (panel) entryDialog(sheet, panel, () => prepareTable(sheet), rules);
  if (sheet.open) return;
  sheet.showModal();
  sound.menuOpen();
}

/** Apply the chosen mode through each game's own form before showing its remaining options. */
function enter(id: GameId, sheet?: HTMLDialogElement, play?: Play) {
  // Drop the previous form before binding the next one by ID. Keep the mode buttons focused.
  sheet?.querySelector(".entry-panel")?.remove();
  if (id === "gomoku") {
    mode = "ai";
    wantWifi = false;
  }
  menu(id, play);
  const panel = $("game-detail");
  setEntryMode(id, play, panel);
  if (play && id !== "soccer" && id !== "gravity-soccer") {
    const radio = panel.querySelector<HTMLInputElement>(`.mode-select input[value="${play}"]`);
    if (radio && !radio.checked) radio.click();
  }
  // Keep the live grid, its focus, and the menu music until Start. Only the actual
  // online room uses the table backdrop. The game's form must stay connected
  // while reading the final choices, including forms rebuilt as seats change.
  panel.hidden = false;
  if (play === "net") panel.addEventListener("click", event => {
    if (event.target instanceof Element && event.target.closest("button.primary")) {
      const shot = thumb(id);
      app.querySelector("main.library")?.replaceWith(roomBackdrop(shot));
    }
  }, true);
  const rules = id === "gomoku" ? showRules : (tableController ?? spider ?? patience)?.rules;
  openSheet(sheet ?? playSheet(id, leave), panel, rules);
}

/** Enter the game before selecting its layout. The full table photograph stays
 * behind the picker until its settings are final, so previews never deal cards,
 * consume a turn, create a room, or start a clock. */
function prepareTable(sheet: HTMLDialogElement) {
  const id = document.documentElement.dataset.game!;
  const table = roomBackdrop(thumb(id));
  table.classList.add("table-preparation");
  table.removeAttribute("aria-hidden");
  const library = app.querySelector<HTMLElement>("main.library")!;
  const rail = library.querySelector<HTMLElement>("#game-rail")!;
  const position = rail.scrollLeft;
  library.replaceWith(table);
  // An online table plays its opening when everyone starts together.
  if (sheet.dataset.play !== "net") revealTable(table, id);
  const present = () => {
    if (table.querySelector(".table-opening, .table-reveal")) return;
    changes.disconnect();
    if (sheet.isConnected && table.isConnected && !sheet.open) sheet.showModal();
  };
  const changes = new MutationObserver(present);
  changes.observe(table, {childList:true});
  present();
  return () => {
    table.replaceWith(library);
    rail.scrollTo({ left: position, behavior: "instant" });
  };
}

function roomBackdrop(shot?: string) {
  const backdrop = document.createElement("main");
  backdrop.className = "entry-backdrop";
  backdrop.setAttribute("aria-hidden", "true");
  if (shot) {
    const img = new Image();
    img.alt = "";
    img.src = shot;
    backdrop.append(img);
  }
  return backdrop;
}

/** Open the host’s online room directly from the collection. */
function joinRoom(plan: OnlineJoin) {
  menu(plan.game as Exclude<GameSelection, null>);
  setEntryMode(plan.game, "net");
  const backdrop = roomBackdrop(thumb(plan.game));
  backdrop.dataset.invitation = "";
  app.replaceChildren(backdrop);
  // Admission is already complete. No setup clicks or changes to the guest's local preferences.
  if (plan.game === "gomoku") return gomokuRoom.open(plan);
  if (tableController) return tableController.join(plan);
  plan.link.close();
  leave();
}

// Re-enter through the same controllers as a guest arriving by code. Both ends
// keep the current channel and identity, and the host supplies the new settings.
const roomTitles = onlineGames(id => !!pointGames[id]?.config.net);
installRoomRouter({
  capacity(id) {
    if (!roomTitles.has(id)) return 0;
    const point = pointGames[id];
    if (!point) {
      const own = [yutNet, tourNet, conquestNet].find(table => table.game === id);
      return own?.seats.length ?? 2;
    }
    const net = point.config.net!;
    const variant = net.variant?.(point.options.variant) ?? point.options.variant;
    return net.seats?.(variant).length ?? 2;
  },
  open(id, guest) {
    document.querySelectorAll<HTMLDialogElement>("dialog[open]").forEach(d => { d.close(); d.remove(); });
    menu(id as GameId, "net");
    setEntryMode(id, "net");
    const backdrop = roomBackdrop(thumb(id));
    if (guest) backdrop.dataset.invitation = "";
    app.replaceChildren(backdrop);
    if (id === "gomoku") gomokuRoom.open();
    else tableController?.join();
  },
});

function leave() {
  const id = document.documentElement.dataset.game;
  const fromInvite = !!app.querySelector(".entry-backdrop[data-invitation]");
  menu();
  if (fromInvite) {
    const join = document.getElementById("join-room");
    join?.scrollIntoView({ block: "center", behavior: "instant" });
    join?.focus({ preventScroll: true });
    return;
  }
  const entry = id ? document.querySelector<HTMLElement>(`.game-entry[data-game="${CSS.escape(id)}"]`) : null;
  if (!entry) return;
  entry.querySelector<HTMLButtonElement>(".game-card")?.focus({ preventScroll: true });
}
function menu(selected: GameSelection = null, play?: Play) {
  beginTableVisit(selected);
  if (selected) {
    // The table sat down at knows which game it is (its information is laid over the table for some).
    document.documentElement.dataset.game = selected;
  }
  // A gomoku room online is left with its table.
  gomokuRoom.leave();
  wifi = false;
  clear();
  if (!selected) {
    delete document.documentElement.dataset.game;
    // Leaving setup can reveal the original collection without rebuilding all 107 cards.
    if (app.querySelector("main.library")) return;
    const joinButton = canJoin() ? `<button id="join-room" class="hero-join" aria-haspopup="dialog">${joinLabel()}</button>` : "";
    app.innerHTML = header() + collectionMarkup(dailyButton + joinButton + settingsButton);
    bindHeader();
    const choose = bindCollection(app.querySelector<HTMLElement>(".library")!, id => pickGame(id as GameId));
    bindProgress(choose);
    const join = document.getElementById("join-room");
    if (join) join.onclick = () => openJoin(onlineGames(id => !!pointGames[id]?.config.net), joinRoom);
    $("personal").onclick = () => personalSettings(updateLog);
    return;
  }
  // Controllers bind their form by ID before it moves into the dialog.
  const panel = document.createElement("div");
  panel.hidden = true;
  panel.id = panel.className = "game-detail";
  if (play) panel.dataset.play = play;
  if (selected === "gomoku") panel.innerHTML = gomokuSetup();
  app.append(panel);
  if (selected === "reversi") {
    tableController = mountReversi(app, {
      header, bindHeader, back: leave,
      setupHost: panel,
      preferences: reversiOptions,
      remember: (options) => { reversiOptions = options; setReversiOptions(options); },
    });
  }
  if (selected === "chess") {
    tableController = mountChess(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: chessOptions,
      remember: (options) => { chessOptions = options; },
    });
  }
  if (selected === "janggi") {
    tableController = mountJanggi(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...janggiOptions, mode: "ai" },
      remember: (options) => { janggiOptions = options; },
    });
  }
  if (selected === "spider") {
    spider = mountSpider(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: spiderOptions,
      remember: (options) => { spiderOptions = options; },
    });
  }
  if (selected === "klondike")
    patience = mountPatience(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: klondikeOptions,
      remember: (options: KlondikeOptions) => { klondikeOptions = options; },
    }, klondikeConfig);
  if (selected === "freecell")
    patience = mountPatience(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: undefined,
    }, freecellConfig);
  if (selected === "world-tour") {
    tableController = mountTour(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...tourOptions, humans: 1, wifi: false, opponents: Math.max(1, tourOptions.opponents) },
      remember: (options) => { tourOptions = options; },
    });
  }
  if (selected === "continent-conquest") {
    tableController = mountConquest(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...conquestOptions, humans: 1, wifi: false, opponents: Math.max(1, conquestOptions.opponents) },
      remember: (options) => { conquestOptions = options; },
    });
  }
  if (selected && pointGames[selected]) {
    const entry = pointGames[selected];
    tableController = mountPointGame(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...entry.options, mode: "ai" },
      remember: (options: PointOptions) => { entry.options = options; },
    }, entry.config);
  }
  if (selected === "yut-nori") {
    tableController = mountYut(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...yutOptions, mode: "ai" },
      remember: (options) => { yutOptions = options; },
    });
  }
  if (selected === "yacht-dice") {
    tableController = mountYacht(app, {
      header, bindHeader, back: leave,
      setupHost: panel, preferences: { ...yachtOptions, mode: "ai" },
      remember: (options) => { yachtOptions = options; },
    });
  }
  if (selected === "gomoku") bindGomokuSetup();
}
function game(askColor = false) {
  clear();
  pickingStone = askColor;
  const playerName = (stone: Player) => {
    if (wifi) return gomokuRoom.who(stone - 1);
    if (pickingStone) return "";
    if (mode === "local") return human === stone ? "플레이어 1" : "플레이어 2";
    return human === stone ? "나" : `컴퓨터 · ${profiles[difficulty].label}`;
  };
  app.innerHTML =
    header() +
    `<main class="game-layout"><div class="game-top"><div><button class="text-button" id="back">← 컬렉션</button><h1>오목 <small>GOMOKU</small></h1></div><div class="game-actions"><button id="rules">게임 방법</button><button id="restart">새 게임</button></div></div><div class="table-layout"><section class="board-area"><div class="board-label"><span>THE GOMOKU TABLE</span><span>15 × 15 · ${state.noDoubleThree ? "삼삼 금지" : "삼삼 허용"}</span></div><div id="board"></div><div class="board-bottom"><span>✦ WORLD TABLE GAMES</span><span id="move-count">0수</span></div></section><aside class="game-sidebar"><div id="turn" role="status" aria-live="polite"></div><div class="player"><i class="stone black"></i><span>흑돌<small>${escapeHtml(playerName(1))}</small></span><b>선공</b></div><div class="player"><i class="stone white"></i><span>백돌<small>${escapeHtml(playerName(2))}</small></span></div><p class="hint">가로, 세로, 대각선으로<br>다섯 개의 돌을 먼저 연결하세요.</p><div class="assist"><button id="undo">무르기</button></div><p class="input-help">마우스: 교차점을 클릭하여 착수<br>터치: 교차점을 누르면 바로 착수<br>키보드: 방향키로 선택, Enter로 착수</p></aside></div></main>`;
  bindHeader();
  $("back").onclick = leave;
  $("rules").onclick = showRules;
  const table = $("board").closest<HTMLElement>("main")!;
  if (askColor && document.documentElement.dataset.capture !== "1") table.dataset.pickStone = "";
  let firstPlayer = human;
  dress(fillGomokuSetup, () => {
    aiOptions = { difficulty, color: firstPlayer === 1 ? "black" : "white" };
    newMatch();
    game();
  });
  if (wifi) gomokuRoom.dress();
  $("undo").onclick = takeBack;
  try {
    view = new BoardView($("board"), autoQuality());
    view.onContact = () => sound.stone();
    view.onSelect = (p, confirm) => {
      refusal = "";
      // Online a tap out of my turn is told why.
      if (wifi && p && confirm && view && !view.moving && state.winner === null && !gomokuRoom.mine(state)) return gomokuRoom.warn(state);
      if (!p || !canPlay() || state.board[p.row][p.col] || barred(p)) {
        if (p && canPlay() && barred(p)) refusal = "삼삼 금지 자리입니다. 다른 곳에 두세요.";
        view?.preview(null, state.turn);
        candidate = null;
        update();
        return;
      }
      candidate = p;
      view?.preview(p, state.turn);
      update();
      if (confirm) place(p);
    };
    view.renderState(state, false);
    const canvas = view.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.addEventListener("keydown", (e) => {
      if (!canPlay()) return;
      const p = candidate ?? { row: 7, col: 7 };
      const directions: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
      if (directions[e.key]) {
        e.preventDefault();
        const [r, c] = directions[e.key];
        candidate = {
          row: Math.max(0, Math.min(14, p.row + r)),
          col: Math.max(0, Math.min(14, p.col + c)),
        };
        view?.preview(candidate, state.turn);
        update();
      } else if (e.key === "Enter") {
        e.preventDefault();
        place(p);
      }
    });
  } catch {
    view?.dispose();
    view = null;
    $("board").innerHTML =
      '<div class="webgl-error"><h2>3D 화면을 시작할 수 없습니다</h2><p>WebGL을 지원하는 최신 브라우저에서 하드웨어 가속을 켜고 다시 시도해 주세요.</p></div>';
  }
  if (pickingStone && view && document.documentElement.dataset.capture !== "1") {
    $<HTMLButtonElement>("undo").disabled = true;
    pickStone(table, mode === "local", color => {
      delete table.dataset.pickStone;
      trackStart(table, "gomoku");
      pickingStone = false;
      firstPlayer = human = color === "black" ? 1 : 2;
      if (mode === "ai") {
        aiOptions = { difficulty, color };
        setAIOptions(aiOptions);
      }
      document.querySelectorAll(".game-sidebar .player small").forEach((label, i) => {
        label.textContent = playerName(i === 0 ? 1 : 2);
      });
      update();
      view?.renderer.domElement.focus({ preventScroll: true });
      scheduleAI();
    }, () => {
      // Gomoku has a live board while picking stones. Release it before returning.
      const previous = mode;
      leave();
      pickGame("gomoku", previous);
    });
    return;
  }
  pickingStone = false;
  update();
  scheduleAI();
  if (state.winner) {
    resultPending = true;
    showResult();
  }
}
function canPlay() {
  return (
    !pickingStone &&
    view !== null &&
    !view.moving &&
    state.winner === null &&
    performance.now() >= lockedUntil &&
    !isAITurn() &&
    (!wifi || gomokuRoom.mine(state)) &&
    !document.querySelector("dialog[open]")
  );
}
/** A point the double-three rule refuses to the player to move. */
const barred = (p: Point) =>
  !!state.noDoubleThree && !state.board[p.row][p.col] && play(state, p) === null;
function place(p: Point) {
  if (!canPlay()) return;
  sound.unlock();
  const next = play(state, p);
  // Online the stone goes to the room; it is shown when the room tells it (at once on the host's device).
  if (next && wifi) {
    candidate = null;
    view?.preview(null, state.turn);
    gomokuRoom.commit(gomokuMove(p));
    update();
  } else if (next) accept(next);
  else if (barred(p)) {
    refusal = "삼삼 금지 자리입니다. 다른 곳에 두세요.";
    candidate = null;
    view?.preview(null, state.turn);
    update();
  }
}
function accept(next: typeof state) {
  state = next;
  aiError = "";
  refusal = "";
  candidate = null;
  if (state.winner && mode === "ai" && !wifi)
    addResult(
      difficulty,
      state.winner === "draw" ? "draw" : state.winner === human ? "win" : "loss",
    );
  lockedUntil = performance.now() + 320;
  view?.renderState(state);
  update();
  if (state.winner) {
    resultPending = true;
    resultTimer = setTimeout(showResult, 850);
  } else scheduleAI();
}
/** How many moves one press of 무르기 takes back; 0 when it is unavailable. */
function undoCount() {
  if (wifi) return gomokuRoom.canUndo() ? 1 : 0;
  if (state.winner || !state.moves.length) return 0;
  if (mode === "local") return 1;
  // Against the computer, return to the person's own previous turn.
  if (isAITurn()) return state.moves.at(-1)!.player === human ? 1 : 0;
  return state.moves.length >= 2 ? 2 : 0;
}
function takeBack() {
  const count = undoCount();
  // A take-back may come while the table is still turning to the next player.
  if (!count || !view || document.querySelector("dialog[open]")) return;
  // Online an undo is a request the other accepts; the room then rebuilds the game on both devices.
  if (wifi) return gomokuRoom.undo();
  const previous = undo(state, count);
  if (!previous) return;
  // Drop any search for the abandoned position before replacing the state.
  ai.cancel();
  if (timer) clearTimeout(timer);
  timer = null;
  state = previous;
  aiError = "";
  candidate = null;
  lockedUntil = performance.now() + 200;
  refusal = "";
  view.renderState(state, false);
  update();
  scheduleAI();
}
function scheduleAI() {
  if (pickingStone || !isAITurn() || state.winner || !view) return;
  const generation = sessionGeneration,
    snapshot = state;
  timer = setTimeout(async () => {
    if (generation !== sessionGeneration) return;
    if (document.querySelector("dialog[open]") || !view?.ready || view.moving) {
      scheduleAI();
      return;
    }
    try {
      const result = await ai.compute(
        snapshot,
        difficulty,
        1 + snapshot.moves.length * 7919,
      );
      if (
        generation !== sessionGeneration ||
        state !== snapshot ||
        !view ||
        !isAITurn()
      )
        return;
      const submit = () => {
        if (generation !== sessionGeneration || state !== snapshot || !view)
          return;
        // The online AI may think during the introduction, but its first stone
        // should land in full view, even after a slow initial render.
        if (document.querySelector("dialog[open], .table-reveal[data-kind], .table-opening[data-scene]") || view.moving) {
          timer = setTimeout(submit, 100);
          return;
        }
        const next = result.move && play(state, result.move);
        // Online the host's computer moves through the room, which tells both devices.
        if (next && wifi) {
          const refused = gomokuRoom.commit(gomokuMove(result.move!), state.turn - 1);
          if (refused) showAIError(refused);
        } else if (next) accept(next);
        else showAIError("컴퓨터가 유효한 수를 반환하지 못했습니다.");
      };
      submit();
    } catch (error) {
      if (
        generation !== sessionGeneration ||
        (error as Error).name === "AbortError"
      )
        return;
      showAIError((error as Error).message);
    }
  }, 350);
}
function showAIError(message: string) {
  aiError = message;
  update();
}
window.addEventListener("pagehide", (event) => {
  sessionGeneration++;
  ai.cancel();
  if (timer) clearTimeout(timer);
  if (resultTimer) clearTimeout(resultTimer);
  timer = resultTimer = null;
  if (!event.persisted) {
    view?.dispose();
    view = null;
    sound.dispose();
  }
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && view) {
    if (resultPending) showResult();
    else scheduleAI();
  }
});

function update() {
  if (pickingStone) return;
    // The status is read on the table itself: the panel's copy is not shown.
    mirrorStatus();
  if (!document.getElementById("turn")) return;
  $("turn").innerHTML =
    `<i class="stone ${state.turn === 1 ? "black" : "white"}"></i><span>${escapeHtml(state.winner ? (wifi ? gomokuRoom.verdict(state) : state.winner === "draw" ? "무승부" : `${state.winner === 1 ? "흑" : "백"}돌 승리`) : wifi ? refusal || (gomokuRoom.line(state) ?? `${gomokuRoom.who(state.turn - 1)} 차례입니다`) : isAITurn() ? "컴퓨터가 생각 중…" : refusal || `${state.turn === 1 ? "흑" : "백"}돌의 차례입니다`)}</span>`;
  if (aiError && !state.winner) {
    $("turn").textContent = aiError;
    const retry = document.createElement("button");
    retry.textContent = "AI 다시 시도";
    retry.onclick = () => {
      aiError = "";
      update();
      scheduleAI();
    };
    $("turn").append(retry);
  }
  $("move-count").textContent = `${state.moves.length}수`;
  // Where the next stone would go, now that no button names it.
  if (view) view.renderer.domElement.dataset.candidate = candidate ? `${String.fromCharCode(65 + candidate.col)}${candidate.row + 1}` : "";
  $<HTMLButtonElement>("undo").disabled = !undoCount();
}
function showResult() {
  resultTimer = null;
  if (!resultPending || !state.winner || !view) return;
  if (view.animating || document.querySelector("dialog[open]")) {
    resultTimer = setTimeout(showResult, 100);
    return;
  }
  resultPending = false;
  if (wifi ? gomokuRoom.outcome(state) === "lose" : mode === "ai" && state.winner !== "draw" && state.winner !== human)
    sound.lose();
  else sound.win();
  // No window at the end for now (the user asked): the result's word comes up in the middle of the table.
  if (!RESULT_WINDOWS) {
    finale(wifi ? gomokuRoom.outcome(state) : state.winner === "draw" ? "draw" : mode === "ai" && state.winner !== human ? "lose" : "win", $("turn").textContent?.trim());
    return;
  }
  modal(
    state.winner === "draw"
      ? "멋진 승부, 무승부!"
      : `${state.winner === 1 ? "흑돌" : "백돌"}이 승리했습니다!`,
    `${resultArt(state.winner === "draw" ? "draw" : mode === "ai" && state.winner !== human ? "lose" : "win")}<p>${state.moves.length}수의 이야기가 완성되었습니다.<br>테이블에서 한 판 더 만나볼까요?</p>${mode === "ai" ? `<p class="stats">${profiles[difficulty].label} 전적 · ${tally(getStats()[difficulty])}</p>` : ""}`,
    [
      { text: "게임판 보기", action: () => {} },
      { text: "새 게임", action: askNewGame },
    ],
  );
}
function showRules() {
  guideDialog(
    "다섯 개를 연결하세요",
    `<h3>기본 규칙</h3><ol><li>15×15 판의 <b>선이 만나는 점</b>에 돌을 놓습니다.</li><li><b>흑돌이 먼저</b> 두고, 한 번에 하나씩 번갈아 둡니다.</li><li>한 번 놓은 돌은 옮기거나 들어낼 수 없습니다.</li><li>가로·세로·대각선 중 한 방향으로 <b>자기 돌 5개 이상</b>을 먼저 이으면 이깁니다. 6개 이상(장목)도 승리로 칩니다.</li><li>225곳이 모두 찰 때까지 승부가 나지 않으면 무승부입니다.</li></ol><h3>알아 둘 모양</h3><dl class="piece-moves"><dt>열린 삼</dt><dd>양쪽이 비어 있는 세 돌. 한 수 더 두면 열린 사가 됩니다. 상대는 지금 막아야 합니다.</dd><dt>닫힌 삼</dt><dd>한쪽이 막힌 세 돌. 당장 위협은 아닙니다.</dd><dt>열린 사</dt><dd>양쪽이 비어 있는 네 돌. 양쪽을 다 막을 수 없어 사실상 승리입니다.</dd><dt>닫힌 사</dt><dd>한쪽이 막힌 네 돌. 상대가 남은 한쪽을 바로 막아야 합니다.</dd><dt>띈 삼·띈 사</dt><dd>사이에 한 칸이 빈 삼·사. 붙어 있는 모양과 같은 위협입니다.</dd></dl><h3>삼삼(3-3) 규칙</h3><dl class="piece-moves"><dt>삼삼이란</dt><dd>돌 하나로 열린 삼을 <b>한 번에 두 개</b> 만드는 수입니다.</dd><dt>허용 여부</dt><dd>이 게임에서는 삼삼을 허용합니다.</dd><dt>사삼·사사</dt><dd>사와 삼을 함께 만드는 수(사삼)와 사사는 제한하지 않습니다.</dd></dl><h3>처음이라면</h3><ul><li>첫 수는 가운데(H8) 근처에 두는 것이 좋습니다.</li><li>상대의 <b>열린 삼</b>과 <b>사</b>는 보이는 즉시 막습니다.</li><li>내 돌은 한 줄로만 늘리지 말고, 두 방향으로 동시에 이어지게 둡니다.</li><li>사와 삼을 한 번에 만드는 수(사삼)는 막기 어려운 결정타입니다.</li></ul><h3>조작</h3><dl class="piece-moves"><dt>마우스</dt><dd>교차점을 클릭하면 바로 착수</dd><dt>터치</dt><dd>교차점을 누르면 바로 착수</dd><dt>키보드</dt><dd>방향키로 자리 이동, Enter로 착수</dd></dl><p>돌이 놓이는 동안과 시점이 바뀌는 동안에는 착수할 수 없습니다.</p><h3>버튼</h3><dl class="piece-moves"><dt>무르기</dt><dd>직전 수를 되돌립니다. AI 대전에서는 컴퓨터의 응수까지 되돌려 내 차례로 돌아갑니다. 대국이 끝난 뒤에는 쓸 수 없습니다.</dd><dt>새 게임</dt><dd>설정 창이 뜹니다. 대전 방식과 AI 난이도를 고르고, 게임판에서 돌을 선택합니다. "계속하기"를 누르면 하던 대국으로 돌아갑니다.</dd></dl><h3>AI 대전</h3><ul><li>난이도는 쉬움·보통·어려움 세 단계입니다.</li><li>게임판에서 흑돌(선공) 또는 백돌(후공)을 고릅니다.</li><li>난이도별 승·패·무 전적이 이 기기에 기록됩니다.</li><li>대국 자체는 저장되지 않습니다. 새로고침하거나 컬렉션으로 나가면 끝납니다.</li></ul>`,
    "gomoku",
  );
}
window.addEventListener("keydown", handleOpeningKey, true);
menu();

/** Recent updates first, with earlier releases grouped by month. */
function updateLog() {
  return `<div class="update-log">${UPDATES
    .map((day) => `<section><h3>${day.date.replaceAll("-", ". ")}.</h3><ul>${day.items.map((item) => `<li>${item}</li>`).join("")}</ul></section>`)
    .join("")}</div>`;
}
