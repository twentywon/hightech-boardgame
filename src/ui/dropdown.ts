/** A single-choice list anchored to its trigger, including in the Android WebView. */
let dismiss: (() => void) | undefined;
document.addEventListener("pointerdown", event => {
  if (!(event.target as Element).closest(".game-dropdown")) dismiss?.();
}, true);

export function dropdown(root: HTMLElement, items: string[], initial: number, change: (index: number) => void) {
  root.classList.add("game-dropdown");
  const trigger = root.querySelector("button")!;
  const value = trigger.querySelector("span")!;
  const list = document.createElement("div");
  list.className = "option-list";
  list.id = root.id + "-choices";
  list.hidden = true;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", root.dataset.label!);
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-label", root.dataset.label!);
  trigger.setAttribute("aria-controls", list.id);
  trigger.setAttribute("aria-expanded", "false");
  root.append(list);
  let selected = initial, cursor = initial;
  const options = items.map((label, index) => {
    const row = document.createElement("div");
    row.id = `${list.id}-${index}`;
    row.setAttribute("role", "option");
    row.textContent = label;
    row.onclick = () => choose(index);
    list.append(row);
    return row;
  });
  function paint() {
    value.textContent = items[selected];
    options.forEach((row, i) => row.setAttribute("aria-selected", String(i === selected)));
  }
  function highlight(index: number) {
    cursor = Math.max(0, Math.min(index, items.length - 1));
    options.forEach((row, i) => row.classList.toggle("active", i === cursor));
    const row = options[cursor];
    trigger.setAttribute("aria-activedescendant", row.id);
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }
  function close() {
    if (dismiss === close) dismiss = undefined;
    list.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-activedescendant");
  }
  function open() {
    dismiss?.();
    dismiss = close;
    list.hidden = false;
    trigger.focus({ preventScroll: true });
    trigger.setAttribute("aria-expanded", "true");
    highlight(selected);
  }
  function choose(index: number) {
    selected = index;
    close();
    paint();
    change(index);
  }
  trigger.onclick = () => list.hidden ? open() : close();
  list.onmousedown = event => event.preventDefault();
  trigger.onkeydown = event => {
    const key = event.key;
    if (key === "Tab") return close();
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Escape", "Enter", " "].includes(key)) return;
    if (list.hidden && key === "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (key === "Escape") return close();
    if (list.hidden) return open();
    if (key === "Enter" || key === " ") return choose(cursor);
    highlight(key === "Home" ? 0 : key === "End" ? items.length - 1 : cursor + (key === "ArrowDown" ? 1 : -1));
  };
  trigger.onblur = () => { if (!list.hidden) close(); };
  paint();
  return (index: number) => { selected = index; paint(); };
}
