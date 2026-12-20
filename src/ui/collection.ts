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
const key = "wtg.collection.view.v1";
let shelf = false;
try { shelf = localStorage.getItem(key) === "shelf"; } catch { /* File viewers may block storage. */ }
let category = "전체", people = "전체", selected = titles[0];
const categories = ["전체", "보드게임", "카드게임", "주사위게임", "퍼즐게임", "아케이드게임", "스포츠게임"];
const counts = ["전체", "1인용", "2인용"];
const number = (n: number) => String(n).padStart(2, "0");
const icon = (paths: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const gridIcon = icon('<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>');
const railIcon = icon('<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3 7v10M21 7v10"/>');
const arrow = icon('<path d="m9 5 7 7-7 7"/>');
const shuffle = icon('<path d="M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q2 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3"/>');

const peopleIcon = icon('<circle cx="9" cy="7" r="3"/><path d="M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M16 4a3 3 0 0 1 0 6m2 3c3 1 3.5 3.5 3.5 6"/>');

function options(values: string[], all: string) {
  return values.map(x => `<option value="${x}">${x === "전체" ? all : x}</option>`).join("");
}

export function collectionMarkup(actions: string) {
  return `<main class="library" data-view="${shelf ? "shelf" : "grid"}">
    <section class="hero">
      <div class="hero-copy"><h1>World <em>Table</em> Games</h1></div>
      <div class="hero-actions">
        <div class="collection-views" role="group" aria-label="보기 방식">
          <button data-layout="grid" aria-label="격자 보기" title="격자 보기">${gridIcon}</button>
          <button data-layout="shelf" aria-label="넘겨 보기" title="넘겨 보기">${railIcon}</button>
        </div>
        ${actions}
      </div>
    </section>
    <div class="grid-bar">
      <nav class="grid-genres" aria-label="게임 카테고리">
        ${categories.map(x => `<button data-category="${x}" aria-label="${x}">${x === "전체" ? '전체<span aria-hidden="true"></span>' : x.replace("게임", "")}</button>`).join("")}
      </nav>
      <label class="grid-party">${peopleIcon}<select aria-label="인원">${options(counts, "인원 전체")}</select>${arrow}</label>
    </div>
    <div class="game-grid" id="game-rail" role="region" aria-label="게임 목록"></div>
    <nav class="grid-pager" aria-label="게임 페이지">
      <button class="grid-prev" aria-label="이전 페이지">${arrow}</button>
      <div class="grid-dots"></div>
      <button class="grid-next" aria-label="다음 페이지">${arrow}</button>
    </nav>
    <section class="showcase" aria-label="게임 넘겨 보기">
      <div class="showcase-top">
        <button class="game-preview" aria-haspopup="dialog">
          <img alt="" draggable="false">
          <span class="preview-copy">
            <span class="preview-meta"></span>
            <span class="preview-heading"><span></span><strong></strong></span>
            <span class="preview-goal"></span>
          </span>
        </button>
      </div>
      <div class="shelf-track" role="group" aria-label="게임 목록"></div>
      <div class="shelf-controls">
        <div class="shelf-filters">
          <select aria-label="게임 카테고리">${options(categories, "전체 장르")}</select>
          <select aria-label="인원">${options(counts, "인원 전체")}</select>
        </div>
        <div class="shelf-pager">
          <button id="prev-game" aria-label="이전 게임">${arrow}</button>
          <output aria-live="polite"></output>
          <button id="next-game" aria-label="다음 게임">${arrow}</button>
        </div>
        <button id="random-game">${shuffle}무작위 게임</button>
      </div>
    </section>
    <div class="empty-games" hidden>조건에 맞는 게임이 없습니다.<button>전체 게임 보기</button></div>
  </main>`;
}

/** Only the view preference is persisted. A return from setup or play keeps the session's filters and focus. */
export function bindCollection(root: HTMLElement, pick: (id: string) => void) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const grid = bindGrid(root, open, game => { selected = game; });
  const layouts = root.querySelectorAll<HTMLButtonElement>(".collection-views button");
  const filters = root.querySelectorAll<HTMLButtonElement>(".grid-genres button");
  const gridParty = find<HTMLSelectElement>(".grid-party select");
  const preview = find<HTMLButtonElement>(".game-preview"), track = find(".shelf-track");
  const genre = find<HTMLSelectElement>(".shelf-filters select:first-child");
  const party = find<HTMLSelectElement>(".shelf-filters select:last-child");
  const prev = find<HTMLButtonElement>("#prev-game"), next = find<HTMLButtonElement>("#next-game");
  const random = find<HTMLButtonElement>("#random-game"), counter = find("output");
  let list: Title[] = [], shown: Title | undefined;
  let position = 0, target = 0, frame = 0;
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  const wrap = (n: number) => ((n % list.length) + list.length) % list.length;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = new Map<Title, HTMLButtonElement>();

  function open(g: Title) {
    if (!g.available) return;
    selected = g;
    if (shelf) snap(list.indexOf(g));
    pick(g.id);
  }

  function show(g: Title) {
    if (shown === g) return;
    shown = g;
    preview.disabled = !g.available;
    preview.setAttribute("aria-label", `${g.name} 설정 열기`);
    find<HTMLImageElement>(".game-preview img").src = thumb(g.id) ?? g.model;
    find(".preview-meta").textContent = `${g.category}   /   ${g.players}`;
    find(".preview-heading span").textContent = number(g.index + 1);
    find(".preview-heading strong").textContent = g.name;
    find(".preview-goal").textContent = gameGuides[g.id]?.goal ?? "";
  }

  // Positions are measured in games. Only the visible neighbours need a transform per frame.
  function paint() {
    const center = Math.round(position);
    const count = Math.min(list.length, 11);
    const start = Math.floor(position - count / 2) + 1;
    const visible = new Set<Title>();
    for (let i = start; i < start + count; i++) {
      const g = list[wrap(i)];
      visible.add(g);
      let button = buttons.get(g);
      if (!button) {
        button = document.createElement("button");
        button.className = "shelf-game";
        button.dataset.game = g.id;
        button.disabled = !g.available;
        button.setAttribute("aria-label", `${g.name} 살펴보기`);
        button.setAttribute("aria-haspopup", "dialog");
        button.innerHTML = `<span class="model"><img alt="" draggable="false"></span><span class="model-name">${g.name}</span>`;
        button.querySelector("img")!.src = g.model;
        button.onclick = () => open(g);
        buttons.set(g, button);
        track.append(button);
      }
      const delta = i - position;
      const emphasis = Math.max(0, 1 - Math.abs(delta));
      button.style.transform = `translate3d(${(delta - .5) * 100}%,0,0)`;
      button.style.setProperty("--emphasis", String(emphasis));
      if (button.tabIndex !== (i === center ? 0 : -1)) button.tabIndex = i === center ? 0 : -1;
      button.toggleAttribute("data-current", i === center);
    }
    for (const [g, button] of buttons) {
      if (!visible.has(g)) {
        button.remove();
        buttons.delete(g);
      }
    }
    show(list[wrap(center)]);
  }

  function stop() {
    clearTimeout(wheelTimer);
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function snap(index: number) {
    stop();
    position = target = wrap(Math.round(index));
    selected = list[target];
    const focused = track.contains(document.activeElement);
    paint();
    counter.textContent = `${number(target + 1)} / ${number(list.length)}`;
    counter.setAttribute("aria-label", `${selected.name}, ${list.length}개 중 ${target + 1}번째`);
    if (focused) buttons.get(selected)?.focus({ preventScroll: true });
  }
  function glide(to: number) {
    stop();
    target = Math.round(to);
    const from = position, distance = target - from;
    if (reduced.matches || Math.abs(distance) < .01) return snap(target);
    const duration = Math.min(920, 165 + 110 * Math.sqrt(Math.abs(distance)) + Math.abs(distance) * 16);
    const start = performance.now();
    function tick(time: number) {
      if (!track.isConnected || !shelf) return;
      const t = Math.min(1, Math.max(0, (time - start) / duration));
      if (t === 1) return snap(target);
      position = from + distance * (1 - (1 - t) ** 3);
      paint();
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  prev.onclick = () => glide(target - 1);
  next.onclick = () => glide(target + 1);
  random.onclick = () => glide(target + 1 + Math.floor(Math.random() * (list.length - 1)));
  preview.onclick = () => open(shown!);
  root.onkeydown = e => {
    if (!shelf || e.target instanceof HTMLSelectElement || !list.length || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    glide(target + step);
  };

  type Drag = { id: number; x: number; start: number; pitch: number; last: number; time: number; velocity: number; moved: boolean };
  let drag: Drag | undefined;
  track.onpointerdown = e => {
    if (e.button || drag || !list.length) return;
    stop();
    drag = { id: e.pointerId, x: e.clientX, start: position, pitch: track.firstElementChild!.getBoundingClientRect().width,
      last: e.clientX, time: e.timeStamp, velocity: 0, moved: false };
    // Capture on the original target until the movement threshold, preserving taps on buttons.
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  track.onpointermove = e => {
    if (e.pointerId !== drag?.id || list.length < 2) return;
    const dx = drag.x - e.clientX;
    if (!drag.moved && Math.abs(dx) < 6) return;
    if (!drag.moved) {
      track.setPointerCapture(e.pointerId);
      drag.moved = true;
    }
    const dt = Math.max(8, e.timeStamp - drag.time);
    const speed = (drag.last - e.clientX) / drag.pitch / dt;
    drag.velocity = (dt > 85 ? 0 : drag.velocity * .45) + speed * .55;
    drag.last = e.clientX;
    drag.time = e.timeStamp;
    position = drag.start + dx / drag.pitch;
    paint();
  };
  function release(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = undefined;
    if (e.type !== "pointerup" || !d.moved) {
      glide(position);
      return;
    }
    const momentum = (e.timeStamp - d.time < 90) ? Math.max(-17, Math.min(17, d.velocity * 195)) : 0;
    const delta = position - d.start;
    let to = Math.round(position + momentum);
    if (Math.abs(delta) > .23 && to === Math.round(d.start)) to += Math.sign(delta);
    glide(to);
  }
  track.onpointerup = track.onpointercancel = release;
  // Trackpads already supply a decaying stream of deltas. Snap only after it stops.
  track.addEventListener("wheel", e => {
    if (drag || e.ctrlKey || list.length < 2) return;
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    if (!dx || (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(dx))) return;
    e.preventDefault();
    stop();
    const width = track.firstElementChild!.getBoundingClientRect().width;
    position += dx * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? width : 1) / width;
    target = Math.round(position);
    paint();
    wheelTimer = setTimeout(() => glide(position), 90);
  }, { passive: false });

  function refresh() {
    stop();
    drag = undefined;
    list = titles.filter(g => (category === "전체" || category === g.category) && (people === "전체" || people === g.players));
    if (list.length && !list.includes(selected)) selected = list[0];
    root.dataset.view = shelf ? "shelf" : "grid";
    for (const b of layouts) b.setAttribute("aria-pressed", String(b.dataset.layout === root.dataset.view));
    genre.value = category;
    gridParty.value = party.value = people;
    find(".grid-genres span").textContent = String(titles.filter(g => people === "전체" || g.players === people).length);
    find(".empty-games").hidden = !!list.length;
    root.classList.toggle("no-titles", !list.length);
    for (const b of filters) b.setAttribute("aria-pressed", String(b.dataset.category === category));
    if (shelf) {
      prev.disabled = next.disabled = random.disabled = list.length < 2;
      if (list.length) snap(list.indexOf(selected));
    } else {
      grid(list, selected);
    }
  }
  layouts.forEach(button => button.onclick = () => {
    const next = button.dataset.layout === "shelf" ? "shelf" : "grid";
    if (next === root.dataset.view) return;
    stop();
    moveMenu(next, () => {
      if (shelf && shown) selected = shown;
      shelf = next === "shelf";
      try { localStorage.setItem(key, next); } catch { /* Keep it in memory. */ }
      refresh();
      window.scrollTo(0, 0);
    });
  });
  filters.forEach(b => b.onclick = () => { category = b.dataset.category!; refresh(); });
  gridParty.onchange = () => { people = gridParty.value; refresh(); };
  genre.onchange = () => { category = genre.value; refresh(); };
  party.onchange = () => { people = party.value; refresh(); };
  find(".empty-games button").onclick = () => { category = people = "전체"; refresh(); };
  refresh();
}

const names = { ai: "AI 대전", local: "로컬 멀티", net: "온라인 방 만들기" };
export type Play = keyof typeof names;

export function chooseMode(app: HTMLElement, id: string, modes: Play[], enter: (choice: Play) => void) {
  if (modes.length === 1) return moveMenu("setup", () => enter(modes[0]));
  const game = titles.find(g => g.id === id)!;
  const dialog = document.createElement("dialog");
  dialog.className = "mode-sheet";
  // A return from setup already animates this sheet as part of the screen transition.
  if (document.documentElement.dataset.menuMotion !== "back") dialog.classList.add("mode-reveal");
  dialog.setAttribute("aria-labelledby", "choose-title");
  dialog.innerHTML = `<div class="mode-head"><h2 id="choose-title">${game.name}</h2>
    <button aria-label="닫기">${icon('<path d="m6 6 12 12M18 6 6 18"/>')}</button></div>
    <div class="mode-choices">${modes.map(m => `<button data-play="${m}"><span>${modeIcon(m)}</span>${names[m]}</button>`).join("")}</div>`;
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

export function setPlayLabel(dialog: HTMLDialogElement, choice: Play) {
  dialog.dataset.play = choice;
  dialog.querySelector<HTMLElement>(".eyebrow")!.textContent = names[choice];
  dialog.querySelector("#setup-cancel")!.textContent = "← 방식 선택";
}
