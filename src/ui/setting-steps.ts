import { choiceIcon } from "./choice-icons";

type Field = HTMLSelectElement | HTMLInputElement;
type Choice = { value: string; label: string; art?: string };

export function optionChoice(option: HTMLOptionElement): Choice {
  return { value: option.value, label: option.textContent ?? "", art: option.dataset.icon };
}

/** Both setup views use the same artwork and accessible names. */
export function choiceButton(id: string, { value, label, art }: Choice, showLabel: boolean) {
  const button = document.createElement("button");
  const icon = art ? { svg: art, only: false } : choiceIcon(id, value, label, document.documentElement.dataset.game);
  button.type = "button";
  button.className = icon ? "choice with-icon" : "choice";
  button.dataset.value = value;
  button.dataset.label = label;
  if (icon) {
    const picture = document.createElement("span");
    picture.className = "choice-icon";
    picture.setAttribute("aria-hidden", "true");
    picture.innerHTML = icon.svg;
    const words = document.createElement("span");
    words.className = icon.only && !showLabel ? "sr-only" : "choice-text";
    words.textContent = label;
    button.append(picture, words);
    if (icon.only) button.title = label;
  } else button.textContent = label;
  return button;
}

function questions(panel: HTMLElement) {
  const fields = [...panel.querySelectorAll<Field>('select:not([multiple]),input[type="number"],input[type="checkbox"]')]
    .filter(field => !field.disabled && !field.closest("[hidden],.mode-select") &&
      !field.matches('[id$="-difficulty"], #pg-level') &&
      (!(field instanceof HTMLSelectElement) || field.querySelectorAll("option:enabled").length > 1));
  // Janggi has to establish the player's side before asking about their pieces.
  const side = fields.findIndex(el => el.id === "jg-color");
  if (side > 0) fields.unshift(...fields.splice(side, 1));
  return fields;
}

function choices(field: Field): Choice[] {
  if (field instanceof HTMLSelectElement) return [...field.querySelectorAll<HTMLOptionElement>("option:enabled")].map(optionChoice);
  if (field.type === "checkbox") {
    const labels = field.id === "pg-set-misere" ? ["승리", "패배"] : ["끄기", "켜기"];
    return labels.map((label, i) => ({ label, value: String(i === 1) }));
  }
  const min = Number(field.min);
  return Array.from({ length: Number(field.max) - min + 1 }, (_, i) => ({
    value: String(min + i), label: String(min + i) + (field.id === "pg-set-spins" ? "회" : ""),
  }));
}

function questionTitle(field: Field) {
  if (field.id === "pg-set-misere") return "마지막 고리를 가져가면";
  if (field.id === "pg-set-most") return "한 번에 가져갈 수 있는 고리 수";
  const label = field.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
  label?.querySelectorAll("input,select,.choice-group,small").forEach(el => el.remove());
  return label?.textContent?.trim() || "선택";
}

/** Present one question at a time, leaving each game's original form responsible
 * for its constraints, remembered choices and final start handler. */
export function settingSteps(panel: HTMLElement, body: HTMLElement, answers: Map<string, string>) {
  const initial = questions(panel);
  if (!initial.length || (initial.length === 1 && initial[0] instanceof HTMLSelectElement && !panel.querySelector("[data-dependent-variant]"))) return;
  const picker = document.createElement("section");
  picker.className = "step-picker";
  picker.setAttribute("aria-labelledby", "setting-question");
  const previous: string[] = [];
  body.after(picker);

  function show(field: Field, backwards = false) {
    const heading = document.createElement("h2");
    heading.id = "setting-question";
    heading.tabIndex = -1;
    heading.autofocus = true;
    heading.textContent = questionTitle(field);
    const group = document.createElement("div");
    group.className = "choice-group";
    group.setAttribute("role", "group");
    group.setAttribute("aria-labelledby", heading.id);
    const options = choices(field);
    group.style.setProperty("--count", String(options.length));
    group.dataset.count = String(options.length);
    const current = field instanceof HTMLInputElement && field.type === "checkbox" ? String(field.checked) : field.value;
    // Back may revisit an answer even after the form was rebuilt. A default
    // imposed by another setting is only highlighted if the player chose it.
    const answered = answers.get(field.id) === current;
    for (const option of options) {
      const button = choiceButton(field.id, option, true);
      button.setAttribute("aria-pressed", String(answered && option.value === current));
      button.onclick = () => {
        if (!button.isConnected || !picker.closest("dialog[open]")) return;
        answers.set(field.id, option.value);
        if (option.value !== current) {
          if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = option.value === "true";
          else field.value = option.value;
          field.dispatchEvent(new Event("input", { bubbles: true }));
          field.dispatchEvent(new Event("change", { bubbles: true }));
        }
        // A change can replace the entire form, reveal a new question or
        // leave only one valid value. Use fresh controls, never stale indices.
        const remaining = questions(panel).find(el => el.id !== field.id && !previous.includes(el.id));
        if (remaining) {
          previous.push(field.id);
          show(remaining);
        } else body.querySelector<HTMLButtonElement>("button.primary")!.click();
      };
      group.append(button);
    }
    picker.dataset.step = field.id;
    picker.classList.toggle("many", options.length > 10);
    picker.classList.toggle("reverse", backwards);
    picker.replaceChildren(heading, group);
    if (picker.closest("dialog[open]")) heading.focus({ preventScroll: true });
  }
  show(initial[0]);
  return {
    back() {
      const id = previous.pop();
      const field = questions(panel).find(el => el.id === id);
      if (!field) {
        picker.remove();
        return false;
      }
      show(field, true);
      return true;
    },
  };
}
