/**
 * Game names changed in 관리자 모드 that every build carries (keyed by the game's `en`). The admin's changes are
 * kept on the device that made them (`wtg.names.v1`); copied out with 변경 내역 복사 and written here, they are
 * baked into the next build of the page and both APKs. A secret feature: it is never named in the update log.
 */
export const BAKED_NAMES: Record<string, string> = {
  "LIGHTS ON": "라이트아웃",
  "ARCHER DUEL": "주몽게임",
  "ERA WAR": "전쟁시대",
  "TACTICAL BATTLE": "택틱스코어",
};
