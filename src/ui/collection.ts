import "./favorites.css";
import { readFavorites, starIcon, toggleFavorite } from "./favorites";
import { dropdown } from "./dropdown";
import { bindGrid } from "./collection-grid";
import { moveMenu } from "./menu-motion";
import { games } from "../core/catalog";
import { modeIcon } from "./choice-icons";
import { gameGuides } from "./game-guides";
import { thumb } from "./thumbs";
import { mountPreview } from "./preview";

const models = import.meta.glob<string>("../assets/miniatures/*.webp", { query: "?inline", import: "default", eager: true });
const titles = games.map((game, index) => {
  const id = game.en.toLowerCase().replaceAll(" ", "-");
  return { ...game, id, index, model: models[`../assets/miniatures/${id}.webp`] };
});
export type Title = typeof titles[number];
let category = "전체", people = "전체", selected = titles[0];
const categories = ["전체", "보드게임", "카드게임", "주사위게임", "퍼즐게임", "아케이드게임", "스포츠게임"];
const counts = ["전체", "1인용", "2인용"];
const icon = (paths: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const arrow = icon('<path d="m9 5 7 7-7 7"/>');
const peopleIcon = icon('<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M16 4a3 3 0 0 1 0 6m2 3c3 1 3.5 3.5 3.5 6"/>');

export function collectionMarkup(actions: string) {
  return `<main class="library" data-view="grid">
    <section class="hero">
      <div class="hero-copy"><h1>World <em>Table</em> Games</h1></div>
      <div class="hero-actions">
        ${actions}
      </div>
    </section>
    <div class="grid-bar">
      <nav class="grid-genres" aria-label="게임 카테고리">
        ${categories.map(x => `<button data-category="${x}" aria-label="${x}">${x === "전체" ? '전체<span aria-hidden="true"></span>' : x.replace("게임", "")}</button>`).join("")}
        <button data-category="즐겨찾기" aria-label="즐겨찾기" title="게임을 길게 누르면 즐겨찾기에 추가합니다">${starIcon}<b>즐겨찾기</b></button>
      </nav>
      <div id="party" class="grid-party" data-label="인원">
        <button type="button">${peopleIcon}<span></span>${arrow}</button>
      </div>
    </div>
    <div class="game-grid" id="game-rail" role="region" aria-label="게임 목록"></div>
    <div class="grid-foot">
    <nav class="grid-pager" aria-label="게임 페이지">
      <button class="grid-prev" aria-label="이전 페이지">${arrow}</button>
      <div class="grid-dots"></div>
      <button class="grid-next" aria-label="다음 페이지">${arrow}</button>
    </nav>
    <button class="grid-random">${icon('<path d="M3 6h2c5 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2c2 0 3.5-1.6 5-4m4-5c1.5-2 2.2-3 4-3h3m-3-3 3 3-3 3"/>')}랜덤 게임</button>
    </div>
    <div class="grid-feedback" role="status"></div>
    <div class="empty-games" hidden><strong></strong><button>전체 게임 보기</button></div>
  </main>`;
}

/** Retain the page and filters for the current visit, including a return from play. */
export function bindCollection(root: HTMLElement, pick: (id: string) => void) {
  let favorites = readFavorites();
  const feedback = root.querySelector<HTMLElement>(".grid-feedback")!;
  const random = root.querySelector<HTMLButtonElement>(".grid-random")!;
  let hideFeedback = 0;
  function changed(id: string) {
    const index = list.findIndex(g => g.id === id);
    if (index < 0) return;
    const game = list[index];
    const saved = toggleFavorite(id);
    favorites = readFavorites();
    feedback.textContent = `${game.name} · 즐겨찾기 ${saved ? "추가" : "해제"}`;
    window.clearTimeout(hideFeedback);
    hideFeedback = window.setTimeout(() => { feedback.textContent = ""; }, 1500);
    if (category === "즐겨찾기") {
      selected = list[index+1] ?? list[index-1] ?? game;
      refresh();
      if (list.length) grid.focus(selected);
      else root.querySelector<HTMLButtonElement>(".empty-games button")!.focus({preventScroll:true});
    } else {
      const card = root.querySelector<HTMLElement>(`.game-entry[data-game="${id}"]`)!;
      card.querySelector(".grid-star")!.setAttribute("aria-pressed", String(saved));
    }
  }
  const grid = bindGrid(root, game => {
    selected = game;
    pick(game.id);
  }, game => { selected = game; }, changed);
  let list: Title[] = [], previousRandom: Title | undefined;
  random.onclick = () => {
    const options = list.filter(g => g.available && (g !== previousRandom || list.length === 1));
    if (!options.length) return;
    previousRandom = selected = options[Math.floor(Math.random() * options.length)];
    grid.focus(selected);
    pick(selected.id);
  };
  const filters = root.querySelectorAll<HTMLButtonElement>(".grid-genres button");
  const setPeople = dropdown(root.querySelector<HTMLElement>("#party")!,
    ["인원 전체", ...counts.slice(1)], counts.indexOf(people), index => {
      people = counts[index];
      refresh();
    });
  function refresh() {
    const group = titles.filter(g => people === "전체" || people === g.players);
    list = group.filter(g => category === "즐겨찾기" ? favorites.has(g.id) : category === "전체" || category === g.category);
    random.hidden = !list.length;
    root.querySelector(".empty-games strong")!.textContent = category === "즐겨찾기" && !favorites.size
      ? "게임을 길게 누르거나 별을 눌러 즐겨찾기에 추가하세요." : "조건에 맞는 게임이 없습니다.";
    if (list.length && !list.includes(selected)) selected = list[0];
    root.querySelector(".grid-genres span")!.textContent = String(group.length);
    root.querySelector<HTMLElement>(".empty-games")!.hidden = !!list.length;
    root.classList.toggle("no-titles", !list.length);
    for (const b of filters) b.setAttribute("aria-pressed", String(b.dataset.category === category));
    grid.render(list, selected, favorites);
  }
  filters.forEach(b => b.onclick = () => { category = b.dataset.category!; favorites = readFavorites(); refresh(); });
  root.querySelector<HTMLButtonElement>(".empty-games button")!.onclick = () => {
    category = people = "전체";
    setPeople(0);
    refresh();
  };
  refresh();
  return (id: string) => {
    const game = titles.find(g => g.id === id && g.available);
    if (!game) return;
    selected = game;
    if (!list.includes(game)) {
      category = people = "전체";
      setPeople(0);
      refresh();
    }
    grid.focus(game);
    pick(id);
  };
}

const names = { ai: "AI 대전", local: "로컬 멀티", net: "온라인 방 만들기" };
export type Play = keyof typeof names;

/** Keep the photo, description and mode buttons mounted while the form changes. */
export function playSheet(id: string, back: () => void, modes: Play[] = [], select?: (play: Play) => void) {
  const game = titles.find(g => g.id === id)!;
  const dialog = document.createElement("dialog");
  dialog.className = "play-sheet mode-sheet mode-reveal";
  dialog.setAttribute("aria-labelledby", "choose-title");
  dialog.setAttribute("aria-describedby", "choose-goal");
  dialog.innerHTML = `<button type="button" class="mode-close" aria-label="닫기">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button>
    <div class="mode-head">
    <div class="preview-frame"><img alt="" class="mode-preview"></div>
    <div class="mode-copy"><div class="mode-title"><h2 id="choose-title">${game.name}</h2><button type="button" id="entry-rules" class="entry-rules">게임방법</button></div>
      <p id="choose-goal"></p></div></div>
    <div class="mode-content"><button type="button" id="setup-cancel" class="mode-return">나가기</button>${modes.length ? `<div class="mode-choices" role="group" aria-label="대전 방식">
      ${modes.map(m => `<button data-play="${m}" aria-pressed="false"><span>${modeIcon(m)}</span>${names[m]}</button>`).join("")}
    </div>` : ""}</div>`;
  if (!modes.length) {
    const model = document.createElement("img");
    model.className = "solo-model";
    model.alt = "";
    model.src = game.model;
    dialog.querySelector(".mode-content")!.prepend(model);
  }
  const photo = thumb(id);
  dialog.querySelector("img")!.src = photo ?? game.model;
  mountPreview(dialog, id, game.players);
  dialog.querySelector("#choose-goal")!.textContent = gameGuides[id]?.goal ?? "";
  const close = () => moveMenu(() => {
    if (!dialog.open) return;
    dialog.close();
    dialog.remove();
    if (dialog.classList.contains("entry")) back();
  });
  dialog.oncancel = e => {
    e.preventDefault();
    const back = dialog.querySelector<HTMLButtonElement>("#setup-back");
    if (back) back.click();
    else close();
  };
  dialog.onclick = e => {
    if (e.target instanceof Element && e.target.closest("#setup-cancel, .mode-close")) return close();
    if (e.target !== dialog || dialog.classList.contains("table-options")) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right) close();
  };
  const buttons = dialog.querySelectorAll<HTMLButtonElement>(".mode-choices button");
  buttons.forEach(button => {
    button.onclick = () => {
      if (!dialog.open || button.getAttribute("aria-pressed") === "true") return;
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b === button)));
      select?.(button.dataset.play as Play);
    };
  });
  return dialog;
}
