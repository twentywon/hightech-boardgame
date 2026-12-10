import { BAKED_NAMES } from "./game-names";

/** Where 관리자 모드 keeps the names changed on this device (keyed by the game's `en`). */
const KEY = "wtg.names.v1";
/** Each game's name as written in the catalog, before any change. */
export const ORIGINAL_NAMES: Record<string, string> = {};

/** The names changed on this device. */
export function localNames(): Record<string, string> {
  try {
    const data = JSON.parse(globalThis.localStorage?.getItem(KEY) || "{}");
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

/** The changes a build carries, then this device's over them. */
export function changedNames(): Record<string, string> {
  return { ...BAKED_NAMES, ...localNames() };
}

/** Gives each game the name changed for it, keeping its original in `ORIGINAL_NAMES`. */
export function applyNames(list: { name: string; en: string }[]) {
  const changed = changedNames();
  for (const g of list) {
    ORIGINAL_NAMES[g.en] ??= g.name;
    g.name = changed[g.en] || ORIGINAL_NAMES[g.en];
  }
}

/**
 * Keeps `name` for the game `en` on this device and in `list`; an empty name, or the one the build already gives,
 * drops this device's change.
 */
export function rename(list: { name: string; en: string }[], en: string, name: string) {
  const local = localNames(),
    clean = name.replace(/\s+/g, " ").trim().slice(0, 30),
    built = BAKED_NAMES[en] || ORIGINAL_NAMES[en];
  if (!clean || clean === built) delete local[en];
  else local[en] = clean;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(local));
  } catch {
    /* The name still changes for this visit. */
  }
  applyNames(list);
}

/** Every change in force (the build's and this device's), as text to copy into `src/core/game-names.ts`. */
export function namesText() {
  const changed = changedNames();
  return JSON.stringify(
    Object.fromEntries(Object.entries(changed).filter(([en, name]) => name && name !== ORIGINAL_NAMES[en])),
    null,
    2,
  );
}

/** A game screen's title (`<h1>name <small>EN</small></h1>`) shows the changed name. */
export function retitle(h1: Element) {
  const en = h1.querySelector("small")?.textContent?.trim().toUpperCase(),
    first = h1.firstChild;
  if (!first || first.nodeType !== 3) return;
  const original = Object.keys(ORIGINAL_NAMES).find((k) => k === en) ?? Object.keys(ORIGINAL_NAMES).find((k) => ORIGINAL_NAMES[k] === first.textContent?.trim());
  if (!original) return;
  const name = changedNames()[original] || ORIGINAL_NAMES[original];
  if (first.textContent?.trim() !== name) first.textContent = `${name} `;
}
