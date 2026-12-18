import { games } from "../core/catalog";

/** Games whose network tables live outside the shared point-game screen. */
export const OWN_ONLINE = ["gomoku", "reversi", "chess", "janggi", "yut-nori", "yacht-dice", "world-tour", "continent-conquest"];
export const idOf = (en: string) => en.toLowerCase().replaceAll(" ", "-");

/** Only route an approved connection into an installed, multiplayer-capable game. */
export function onlineGames(hasPointTable: (id: string) => boolean) {
  return new Set(games.filter((g) => g.available).map((g) => idOf(g.en)).filter((id) => OWN_ONLINE.includes(id) || hasPointTable(id)));
}
