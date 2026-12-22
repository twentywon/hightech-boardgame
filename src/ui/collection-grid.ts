import { favoriteGestures, starIcon } from "./favorites";
import type { Title } from "./collection";

const pageSize = 12;

/** One horizontal snap point per page. Keep offscreen titles reachable by Tab and browser find. */
export function bindGrid(root: HTMLElement, open: (g: Title) => void, remember: (g: Title) => void, change: (id: string) => void) {
  const rail = root.querySelector<HTMLElement>("#game-rail")!;
  favoriteGestures(rail, change);
  const pager = root.querySelector<HTMLElement>(".grid-pager")!;
  const dots = pager.querySelector<HTMLElement>(".grid-dots")!;
  const prev = pager.querySelector<HTMLButtonElement>(".grid-prev")!;
  const next = pager.querySelector<HTMLButtonElement>(".grid-next")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let games: Title[] = [], page = -1;

  function indicate(index: number, first = games[index * pageSize]) {
    if (index === page || !games.length || !dots.children[index]) return;
    page = index;
    prev.disabled = page === 0;
    next.disabled = page === dots.childElementCount - 1;
    Array.from(dots.children).forEach((dot, i) => dot.setAttribute("aria-current", String(i === page)));
    remember(first);
  }

  function go(index: number, instant = false) {
    const group = rail.children[index] as HTMLElement | undefined;
    if (!group) return;
    rail.scrollTo({ left: group.offsetLeft, behavior: instant || reduced.matches ? "instant" : "smooth" });
  }

  prev.onclick = () => go(page - 1);
  next.onclick = () => go(page + 1);
  rail.onscroll = () => {
    if (rail.clientWidth) indicate(Math.round(rail.scrollLeft / rail.clientWidth));
  };

  // Horizontal trackpads and touch screens use native scrolling. A mouse wheel steps by pages.
  let lastWheel = -Infinity;
  rail.addEventListener("wheel", e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    if (e.timeStamp - lastWheel > 220) go(page + Math.sign(e.deltaY));
    lastWheel = e.timeStamp;
  });

  // Only capture a mouse drag after it moves far enough to distinguish it from a click.
  let drag: { id: number; x: number; left: number; start: number } | undefined;
  rail.onpointerdown = e => {
    if (e.pointerType !== "mouse" || e.button || dots.childElementCount < 2) return;
    drag = { id: e.pointerId, x: e.clientX, left: rail.scrollLeft, start: page };
    (e.target as Element).setPointerCapture(e.pointerId);
  };
  rail.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = drag.x - e.clientX;
    if (!rail.hasPointerCapture(e.pointerId)) {
      if (Math.abs(dx) < 7) return;
      rail.setPointerCapture(e.pointerId);
      rail.classList.add("dragging");
    }
    rail.scrollLeft = drag.left + dx;
  };
  function release(e: PointerEvent) {
    if (drag?.id !== e.pointerId) return;
    const { start, x } = drag;
    drag = undefined;
    if (!rail.classList.contains("dragging")) return;
    const dx = x - e.clientX;
    const step = e.type === "pointerup" && Math.abs(dx) > rail.clientWidth * .1 ? Math.sign(dx) : 0;
    rail.classList.remove("dragging");
    go(Math.min(dots.childElementCount - 1, Math.max(0, start + step)));
  }
  rail.onpointerup = rail.onpointercancel = release;

  rail.onkeydown = e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const all = Array.from(rail.querySelectorAll<HTMLButtonElement>(".game-card"));
    const index = all.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    const cols = getComputedStyle(rail.firstElementChild!).gridTemplateColumns.split(" ").length;
    const steps: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, PageUp: -pageSize, PageDown: pageSize,
      Home: -index, End: all.length - 1 - index,
    };
    if (!(e.key in steps)) return;
    e.preventDefault();
    const dest = Math.max(0, Math.min(index + steps[e.key], all.length - 1));
    if (all[dest]?.disabled) return;
    go(Math.floor(dest / pageSize), true);
    all[dest].focus({ preventScroll: true });
  };

  // Reuse each card, its decoded image and click handler across filter changes.
  const cards = new Map<Title, HTMLElement>();
  function cell(game: Title) {
    const cached = cards.get(game);
    if (cached) return cached;
    const el = document.createElement("article");
    el.className = "game-entry";
    el.dataset.game = game.id;
    el.dataset.players = game.players;
    el.dataset.category = game.category;
    const button = document.createElement("button");
    button.className = "game-card";
    button.id = `select-game-${game.index}`;
    button.disabled = !game.available;
    button.setAttribute("aria-label", `${game.name} ${game.available ? "살펴보기" : "개발 예정"}`);
    button.setAttribute("aria-description", `${game.category} · ${game.players}`);
    if (game.available) button.setAttribute("aria-haspopup", "dialog");
    const img = document.createElement("img");
    img.alt = "";
    img.src = game.model;
    img.draggable = false;
    const label = document.createElement("span");
    label.className = game.name.length >= 8 ? "mini-title long" : "mini-title";
    label.textContent = game.name;
    button.append(img, label);
    button.setAttribute("aria-keyshortcuts", "F");
    button.style.setProperty("--tilt", game.index % 2 ? "5deg" : "-5deg");
    const star = document.createElement("button");
    star.className = "grid-star";
    star.tabIndex = -1; // F toggles it from the main tab stop.
    star.title = `${game.name} 즐겨찾기 (F)`;
    star.setAttribute("aria-label", game.name + " 즐겨찾기");
    star.innerHTML = starIcon;
    star.onclick = () => change(game.id);
    button.onclick = () => open(game);
    el.append(button, star);
    cards.set(game, el);
    return el;
  }

  function render(list: Title[], selected: Title, favorites: Set<string>) {
    games = list;
    page = -1;
    drag = undefined;
    rail.classList.remove("dragging");
    const groups = document.createDocumentFragment();
    const markers = document.createDocumentFragment();
    const count = Math.ceil(list.length / pageSize);
    for (let i = 0; i < count; i++) {
      const group = document.createElement("div");
      group.className = "grid-page";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", `전체 ${count}쪽 중 ${i + 1}쪽`);
      group.append(...list.slice(i * pageSize, (i + 1) * pageSize).map(cell));
      groups.append(group);
      const dot = document.createElement("button");
      dot.setAttribute("aria-label", `${i + 1}쪽`);
      dot.onclick = () => go(i);
      markers.append(dot);
    }
    for (const game of list)
      cards.get(game)!.querySelector(".grid-star")!.setAttribute("aria-pressed",String(favorites.has(game.id)));
    rail.replaceChildren(groups);
    dots.replaceChildren(markers);
    pager.hidden = count < 2;
    if (list.length) {
      const index = Math.floor(list.indexOf(selected) / pageSize);
      indicate(index, selected);
      go(index, true);
    }
  }
  function focus(game: Title) {
    go(Math.floor(games.indexOf(game) / pageSize), true);
    cards.get(game)?.querySelector<HTMLButtonElement>(".game-card")!.focus({preventScroll:true});
  }
  return {render, focus};
}
