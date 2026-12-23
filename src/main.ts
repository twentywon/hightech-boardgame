import "./style.css";
import "./ui/personal.css";
import "./ui/app-update";
import "./ui/collection.css";
import "./ui/table-options.css";
import { Sound } from "./engine/sound";
import { appBack, firstNickname } from "./ui/personal";
import { playIntro } from "./ui/intro";
import { handheld } from "./ui/soccer-room";
import "./ui/app";
import { attachMusic, musicFor } from "./engine/music";

const root = document.querySelector<HTMLElement>("#app")!;
// ?intro=1 also exercises the Android app's first-run nickname flow.
const appLaunch = location.href.startsWith("file:///android_asset/") || new URLSearchParams(location.search).get("intro") === "1";
function desktopIntro() {
  if (handheld()) return false;
  try {
    return localStorage.getItem("wtg.intro.v1") !== "off";
  } catch {
    return true; // Offline HTML viewers can disallow storage.
  }
}
let opening = appLaunch || desktopIntro();
const syncMusic = attachMusic(() => {
  if (opening) return null;
  if (root.querySelector(":scope > main.library")) return "lounge";
  if (!root.querySelector(":scope > main.game-layout:not([data-menu-paused]), :scope > main.table-preparation")) return null;
  return musicFor(document.documentElement.dataset.game ?? "");
});
const menuChanges = new MutationObserver(syncMusic);
if (opening) playIntro(() => {
  opening = false;
  syncMusic();
  const welcome = new Sound();
  if (welcome.enabled) {
    welcome.unlock(false);
    welcome.chime();
    window.setTimeout(() => welcome.dispose(), 1400);
  }
  if (appLaunch) firstNickname();
});
window.addEventListener("wtg-back", () => {
  if (!document.getElementById("wtg-intro") && !atTable()) appBack();
});

// Phones play in landscape. A page cannot turn the screen by itself except in full screen, and not on every phone:
// the button tries that, and where it is refused the notice asks for the phone to be turned.
document.getElementById("rotate-go")?.addEventListener("click", async () => {
  const help = document.getElementById("rotate-help")!;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock(orientation: string): Promise<void> }).lock("landscape");
  } catch {
    help.textContent = "이 브라우저는 화면을 대신 돌려 주지 못합니다. 화면 회전 잠금을 풀고 휴대폰을 가로로 돌려 주세요.";
  }
});

// Keep one history entry for the table so Back can open the pause menu without leaving play.
// The two collection steps and the game share one Back entry.
const atTable = () => !!root.querySelector(":scope > main.game-layout, :scope > main.entry-backdrop, :scope > dialog:is(.mode-sheet,.entry)[open]");
// The page puts the collection where it belongs itself (at the game just left): the browser must not scroll it back
// to where the page stood when the table's history entry was made.
try {
  history.scrollRestoration = "manual";
} catch {
  // A viewer that forbids it keeps the browser's own behaviour.
}
const remember = () => {
  try {
    if (!history.state?.table) history.pushState({ table: true }, "");
  } catch {
    // A page that may not touch its history (some embedded viewers) keeps the browser's own behaviour.
  }
};
new MutationObserver(() => {
  menuChanges.disconnect();
  const table = root.querySelector(":scope > main.game-layout");
  if (table) menuChanges.observe(table, { attributes: true, attributeFilter: ["data-menu-paused"] });
  syncMusic();
  if (atTable()) remember();
  // Left by the table's own button: the entry that stood for the table is used up.
  else if (history.state?.table) history.back();
}).observe(root, { childList: true });
window.addEventListener("popstate", () => {
  if (!atTable() || history.state?.table) return;
  // The topmost window first: the 게임 방법 opened over the window a game is entered through is closed before it.
  const prelude = root.querySelector(".table-preparation .table-opening");
  if (prelude) {
    prelude.remove();
    remember();
    return;
  }
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].pop();
  if (open?.classList.contains("mode-sheet") || open?.classList.contains("table-options")) {
    appBack();
    if (open.classList.contains("table-options")) remember();
    return;
  }
  // Each Back press moves one step towards the collection.
  if (open?.classList.contains("entry")) {
    open.querySelector<HTMLButtonElement>("#setup-cancel")?.click();
    return;
  }
  if (open) {
    // A window over the table is closed first; the table stays.
    if (open.classList.contains("pause-menu")) open.querySelector<HTMLButtonElement>("#resume")?.click();
    // Match Escape/Android cancel behavior. Some notices return to the collection on cancel.
    else appBack();
    if (atTable()) remember();
    return;
  }
  if (root.querySelector(":scope > main.game-layout") && !root.querySelector(".board-area > .board-finale")) {
    remember();
    document.getElementById("pg-pause")?.click();
  } else document.getElementById("back")?.click();
});
