/**
 * 관리자 모드 (secret; the user asked, and it is never named in the update log): the red dot before "The world, at
 * your table" turns it on and off. While it is on, a pencil beside each game's name in the collection renames the game;
 * the names are kept on this device (src/core/names.ts) and, copied out with 변경 내역 복사 and written into
 * src/core/game-names.ts, carried by every build. It lasts until the dot is pressed again or the app is closed.
 */
import { allGames } from "../core/catalog";
import { BAKED_NAMES } from "../core/game-names";
import { changedNames, namesText, ORIGINAL_NAMES, rename, retitle } from "../core/names";

let on = false;
/** Whether 관리자 모드 is on. */
export const adminOn = () => on;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The red dot (it was a mark drawn by CSS); pressing it turns 관리자 모드 on or off. */
export const adminDot = () => `<span id="admin-dot" class="admin-dot${on ? " on" : ""}"></span>`;

/** The pencil beside a game's name while 관리자 모드 is on. */
export const pencil = (en: string, name: string) =>
  on ? `<span class="rename-game" role="button" tabindex="0" data-rename="${esc(en)}" aria-label="${esc(name)} 이름 바꾸기">✎</span>` : "";

/** The bar under the title block while 관리자 모드 is on. */
export const adminBar = () =>
  on ? `<div class="admin-bar" role="group" aria-label="관리자 모드"><b>관리자 모드</b><button id="admin-export" class="text-button">변경 내역 복사</button><button id="admin-off" class="text-button">끄기</button></div>` : "";

/** Wires the dot, the pencils and the bar of the collection just drawn; `redraw` draws it again. */
export function bindAdmin(redraw: () => void) {
  const dot = document.getElementById("admin-dot");
  if (dot) dot.onclick = () => ((on = !on), redraw());
  const off = document.getElementById("admin-off");
  if (off) off.onclick = () => ((on = false), redraw());
  const out = document.getElementById("admin-export");
  if (out) out.onclick = exportNames;
  const rail = document.getElementById("game-rail");
  if (!rail || !on) return;
  const open = (e: Event) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-rename]");
    if (!t) return;
    // The pencil sits on the game's card: the card is not chosen.
    e.preventDefault();
    e.stopPropagation();
    renameDialog(t.dataset.rename!, redraw);
  };
  rail.addEventListener("click", open, true);
  rail.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && open(e), true);
}

function dialog(title: string, body: string) {
  document.querySelector("dialog.admin-dialog")?.remove();
  const d = document.createElement("dialog");
  d.className = "admin-dialog";
  d.innerHTML = `<div class="eyebrow">관리자 모드</div><h2>${title}</h2><div class="dialog-body">${body}</div>`;
  document.body.append(d);
  d.addEventListener("cancel", () => d.remove());
  d.showModal();
  return d;
}

/** A window to rename the game `en`. */
function renameDialog(en: string, redraw: () => void) {
  const game = allGames.find((g) => g.en === en);
  if (!game) return;
  const original = ORIGINAL_NAMES[en] ?? game.name;
  const d = dialog(
    "게임 이름 바꾸기",
    `<label class="admin-field"><span>새 이름</span><input id="admin-name" maxlength="30" value="${esc(game.name)}" autocomplete="off"></label><p class="admin-note">원래 이름: ${esc(original)}${BAKED_NAMES[en] ? ` · 빌드에 들어간 이름: ${esc(BAKED_NAMES[en])}` : ""}</p><div class="dialog-actions"><button id="admin-reset">원래 이름</button><button id="admin-cancel">취소</button><button id="admin-save" class="primary">저장</button></div>`,
  );
  const input = d.querySelector<HTMLInputElement>("#admin-name")!;
  const done = (name: string | null) => {
    d.close();
    d.remove();
    if (name === null) return;
    rename(allGames, en, name);
    redraw();
  };
  d.querySelector<HTMLButtonElement>("#admin-cancel")!.onclick = () => done(null);
  d.querySelector<HTMLButtonElement>("#admin-save")!.onclick = () => done(input.value);
  // The original name, even over a name a build carries (it then stays on this device as a change).
  d.querySelector<HTMLButtonElement>("#admin-reset")!.onclick = () => done(BAKED_NAMES[en] ? original : "");
  input.onkeydown = (e) => e.key === "Enter" && done(input.value);
  input.focus();
  input.select();
}

/** Shows every change in force, ready to copy into src/core/game-names.ts (and so into every build). */
function exportNames() {
  const text = namesText();
  const d = dialog(
    "변경 내역 복사",
    `<p class="admin-note">이 내용을 개발자에게 보내면 다음 빌드부터 모든 기기에 바뀐 이름이 들어갑니다.</p><textarea id="admin-text" readonly rows="8">${esc(text)}</textarea><div class="dialog-actions"><button id="admin-close">닫기</button><button id="admin-copy" class="primary">복사</button></div>`,
  );
  const area = d.querySelector<HTMLTextAreaElement>("#admin-text")!;
  const copy = d.querySelector<HTMLButtonElement>("#admin-copy")!;
  copy.onclick = async () => {
    area.select();
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
    }
    copy.textContent = ok ? "복사했습니다" : "직접 선택해 복사하세요";
  };
  d.querySelector<HTMLButtonElement>("#admin-close")!.onclick = () => (d.close(), d.remove());
}

/** Game screens write their own titles: a changed name replaces the original in each `.game-top h1`. */
export function watchTitles() {
  const fix = () => {
    if (!Object.keys(changedNames()).length) return;
    document.querySelectorAll(".game-top h1").forEach(retitle);
  };
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true });
  fix();
}
