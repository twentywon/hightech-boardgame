import { dropdown } from "./dropdown";
import { bindGrid } from "./collection-grid";
import { moveMenu } from "./menu-motion";
import { games } from "../core/catalog";
import { modeIcon } from "./choice-icons";
import { gameGuides } from "./game-guides";
import { thumb } from "./thumbs";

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
      </nav>
      <div id="party" class="grid-party" data-label="인원">
        <button type="button">${peopleIcon}<span></span>${arrow}</button>
      </div>
    </div>
    <div class="game-grid" id="game-rail" role="region" aria-label="게임 목록"></div>
    <nav class="grid-pager" aria-label="게임 페이지">
      <button class="grid-prev" aria-label="이전 페이지">${arrow}</button>
      <div class="grid-dots"></div>
      <button class="grid-next" aria-label="다음 페이지">${arrow}</button>
    </nav>
    <div class="empty-games" hidden>조건에 맞는 게임이 없습니다.<button>전체 게임 보기</button></div>
  </main>`;
}

/** Retain the page and filters for the current visit, including a return from play. */
export function bindCollection(root: HTMLElement, pick: (id: string) => void) {
  const grid = bindGrid(root, game => {
    selected = game;
    pick(game.id);
  }, game => { selected = game; });
  const filters = root.querySelectorAll<HTMLButtonElement>(".grid-genres button");
  const setPeople = dropdown(root.querySelector<HTMLElement>("#party")!,
    ["인원 전체", ...counts.slice(1)], counts.indexOf(people), index => {
      people = counts[index];
      refresh();
    });
  function refresh() {
    const group = titles.filter(g => people === "전체" || people === g.players);
    const list = group.filter(g => category === "전체" || category === g.category);
    if (list.length && !list.includes(selected)) selected = list[0];
    root.querySelector(".grid-genres span")!.textContent = String(group.length);
    root.querySelector<HTMLElement>(".empty-games")!.hidden = !!list.length;
    root.classList.toggle("no-titles", !list.length);
    for (const b of filters) b.setAttribute("aria-pressed", String(b.dataset.category === category));
    grid(list, selected);
  }
  filters.forEach(b => b.onclick = () => { category = b.dataset.category!; refresh(); });
  root.querySelector<HTMLButtonElement>(".empty-games button")!.onclick = () => {
    category = people = "전체";
    setPeople(0);
    refresh();
  };
  refresh();
}

const names = { ai: "AI 대전", local: "로컬 멀티", net: "온라인 방 만들기" };
export type Play = keyof typeof names;

export function chooseMode(app: HTMLElement, id: string, modes: Play[], enter: (choice: Play) => void) {
  if (modes.length === 1) return moveMenu("setup", () => enter(modes[0]));
  const game = titles.find(g => g.id === id)!;
  const dialog = document.createElement("dialog");
  dialog.className = "mode-sheet mode-reveal";
  dialog.setAttribute("aria-labelledby", "choose-title");
  dialog.innerHTML = `<div class="mode-head">
    <img alt="" class="mode-preview">
    <div class="mode-copy"><h2 id="choose-title">${game.name}</h2><p id="choose-goal"></p></div>
    <button aria-label="닫기">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
    <div class="mode-choices">${modes.map(m => `<button data-play="${m}"><span>${modeIcon(m)}</span>${names[m]}</button>`).join("")}</div>`;
  dialog.querySelector("img")!.src = thumb(id) ?? game.model;
  dialog.querySelector("#choose-goal")!.textContent = gameGuides[id]?.goal ?? "";
  dialog.setAttribute("aria-describedby", "choose-goal");
  const remove = () => { dialog.close(); dialog.remove(); };
  const close = () => moveMenu("dismiss", remove);
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientY < box.top || e.clientY > box.bottom || e.clientX < box.left || e.clientX > box.right) close();
  };
  dialog.querySelector<HTMLButtonElement>(".mode-head button")!.onclick = close;
  dialog.querySelectorAll<HTMLButtonElement>("[data-play]").forEach(button => {
    button.onclick = () => moveMenu("setup", () => {
      remove();
      enter(button.dataset.play as Play);
    });
  });
  app.append(dialog);
  dialog.showModal();
}

/** The compact header repeats the selected game and the mode tile, in the same order. */
export function setupHeading(id: string, choice?: Play) {
  const game = titles.find(g => g.id === id)!;
  const head = document.createElement("div");
  head.className = "mode-head setup-head";
  head.innerHTML = `<img alt="" class="mode-preview">
    <div class="mode-copy"><h2 id="setup-title">${game.name}</h2>
      ${choice ? `<span class="picked-mode">${modeIcon(choice)}${names[choice]}</span>` : ""}</div>`;
  head.querySelector("img")!.src = thumb(id) ?? game.model;
  return head;
}
