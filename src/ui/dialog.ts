import { trackSetup } from "./progress";
import { canTransition, moveMenu } from "./menu-motion";
import { games } from "../core/catalog";
import { choiceIcon, modeIcon } from "./choice-icons";
import { shownGuide } from "./guide";
type DialogAction = { text: string; action: () => void };

export function guideDialog(title: string, rules: string) {
  const id = document.documentElement.dataset.game ?? "";
  const game = games.find((g) => g.en.toLowerCase().replaceAll(" ", "-") === id);
  return messageDialog(game?.name ?? title, shownGuide(rules, id), undefined, "game-guide");
}

export const modal = messageDialog;

export function messageDialog(
  title: string,
  body: string,
  actions: DialogAction[] = [
    { text: "확인", action: () => {} },
  ],
  kind?: "game-guide",
) {
  // A window over the window a game is entered through (its 게임 방법) leaves that one open beneath it.
  const under = document.querySelector("dialog");
  if (under && !under.matches("dialog.entry[open]")) under.remove();
  const d = document.createElement("dialog");
  if (kind) d.className = kind;
  d.setAttribute("aria-label", kind ? `${title} 게임 방법` : title);
  d.innerHTML = `<div class="eyebrow">${kind ? "게임 방법" : "WORLD TABLE GAMES"}</div><h2>${title}</h2><div class="dialog-body">${body}</div><div class="dialog-actions">${actions.map((a, i) => `<button ${i === actions.length - 1 ? 'class="primary"' : ""}>${a.text}</button>`).join("")}</div>`;
  document.body.append(d);
  // Only the action row: a body may carry buttons of its own.
  d.querySelectorAll<HTMLButtonElement>(".dialog-actions button").forEach(
    (b, i) =>
      (b.onclick = () => {
        d.close();
        d.remove();
        actions[i].action();
      }),
  );
  d.addEventListener("cancel", () => d.remove());
  d.showModal();
  return d;
}
/**
 * The setup's lists offered as rows of buttons, as the puzzles offer their stages (the user asked: no lists in the
 * settings window). Each list stays in the page, a pixel and unseen, as the control it always was (its label, its
 * value, its change event, which the setup listens to); its buttons follow it: rebuilt when its options change,
 * pressed as its value is, hidden or disabled with it. A setup that redraws itself gets buttons for its new lists.
 */
function buttonize(host: HTMLElement) {
  const groups = new Map<HTMLSelectElement, HTMLElement>(),
    rebuild = (select: HTMLSelectElement, group: HTMLElement) => {
      // Up to five choices stand in one row (the user asked for the five levels of the computer on one line).
      group.dataset.count = String(select.options.length);
      group.replaceChildren(
        ...[...select.options].map((option) => {
          const button = document.createElement("button"),
            label = option.textContent ?? "",
            // A setup may give an option its own picture (`data-icon`, as the point games' boards); else one is drawn.
            icon = option.dataset.icon ? { svg: option.dataset.icon, only: false } : choiceIcon(select.id, option.value, label, document.documentElement.dataset.game);
          button.type = "button";
          button.className = icon ? "choice with-icon" : "choice";
          button.dataset.value = option.value;
          button.dataset.label = label;
          // What a picture can show is shown as one (the user asked); the words stay for readers, or under it.
          if (icon) {
            const picture = document.createElement("span"),
              words = document.createElement("span");
            picture.className = "choice-icon";
            picture.setAttribute("aria-hidden", "true");
            picture.innerHTML = icon.svg;
            words.className = icon.only && !host.closest("[data-single-choice]") ? "sr-only" : "choice-text";
            words.textContent = label;
            button.append(picture, words);
            if (icon.only) button.title = label;
          } else button.textContent = label;
          button.onclick = () => {
            if (select.value !== option.value) {
              select.value = option.value;
              select.dispatchEvent(new Event("input", { bubbles: true }));
              select.dispatchEvent(new Event("change", { bubbles: true }));
            }
            sync();
          };
          return button;
        }),
      );
    },
    sync = () => {
      for (const [select, group] of groups) {
        // A list gone from the page (its window closed) is let go; nothing is drawn for it again.
        if (!select.isConnected) {
          groups.delete(select);
          continue;
        }
        const options = [...select.options];
        let buttons = [...group.children] as HTMLButtonElement[];
        if (buttons.length !== options.length || options.some((o, i) => buttons[i].dataset.value !== o.value || buttons[i].dataset.label !== o.textContent)) {
          rebuild(select, group);
          buttons = [...group.children] as HTMLButtonElement[];
        }
        // Only what changes is written: the watch below sees `disabled` and `hidden`, and writing a disabled button's
        // attribute again (even unchanged) is a mutation, which would sync again for ever.
        buttons.forEach((button, i) => {
          const pressed = String(options[i].value === select.value);
          if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
          const off = select.disabled || options[i].disabled;
          if (button.disabled !== off) button.disabled = off;
        });
        if (group.hidden !== select.hidden) group.hidden = select.hidden;
      }
    },
    adopt = () => {
      // The mode buttons get their pictures too (one person, two, a person against the computer).
      host.querySelectorAll<HTMLLabelElement>(".mode-select label:not(.with-icon)").forEach((label) => {
        const input = label.querySelector<HTMLInputElement>("input"),
          icon = input && modeIcon(input.value);
        if (!input || !icon) return;
        label.classList.add("with-icon");
        const picture = document.createElement("span");
        picture.className = "choice-icon";
        picture.setAttribute("aria-hidden", "true");
        picture.innerHTML = icon;
        input.after(picture);
      });
      host.querySelectorAll<HTMLSelectElement>("select").forEach((select) => {
        if (groups.has(select) || select.multiple || !select.isConnected) return;
        const group = document.createElement("div");
        group.className = "choice-group";
        group.setAttribute("role", "group");
        select.classList.add("choice-source");
        select.after(group);
        groups.set(select, group);
        rebuild(select, group);
      });
      sync();
    };
  adopt();
  // The window closed (its form carried off or thrown away), the buttons are done with: the watch ends.
  const watch = new MutationObserver(() => (host.isConnected ? adopt() : watch.disconnect()));
  watch.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "disabled"] });
  host.addEventListener("change", sync);
  host.addEventListener("click", () => queueMicrotask(() => host.isConnected && sync()));
}
/**
 * A setup window's start drawn at the right end of its row of actions, level with the button at its left end (다른
 * 게임 in the entry window, 계속하기 in 새 게임: the user asked for both). It stays where the setup put it, for setups
 * find it there by their own panel: it is only drawn in the row (`.entry-start`, placed against the window), and
 * nothing between it and the window may be its containing block. One a setup draws anew later (the tour's form when
 * the number of people changes) is placed the same way.
 */
function startInRow(d: HTMLDialogElement, host: HTMLElement) {
  const place = () => {
    host.querySelectorAll<HTMLButtonElement>("button.primary").forEach((button) => {
      if (d.classList.contains("entry") && button.textContent !== "시작") button.textContent = "시작";
      if (!button.classList.contains("entry-start")) button.classList.add("entry-start");
      for (let el = button.parentElement; el && el !== host; el = el.parentElement) {
        const look = getComputedStyle(el);
        if (look.position !== "static") el.style.position = "static";
        if (look.transform !== "none") el.style.transform = "none";
      }
    });
    d.classList.toggle("has-start", !!host.querySelector("button.primary"));
  };
  place();
  new MutationObserver(place).observe(host, { childList: true, subtree: true });
}
/**
 * Offers a game's own setup panel in a dialog, for starting anew from the
 * table. `fill` draws the panel into the host; its start button closes the
 * dialog once it has read the choices.
 */
export function setupDialog(fill: (host: HTMLElement) => void) {
  document.querySelector("dialog")?.remove();
  const d = document.createElement("dialog");
  // 계속하기 at the left end and 새 게임 시작 at the right end of one row (the user asked), as in the entry window.
  d.className = "setup-dialog anew";
  d.innerHTML = `<div class="eyebrow">WORLD TABLE GAMES</div><h2>새 게임</h2><p class="setup-note">지금 하던 게임은 끝내고 처음부터 다시 시작합니다.</p><div class="dialog-body setup-host"></div><div class="dialog-actions entry-actions"><button id="setup-cancel">계속하기</button></div>`;
  document.body.append(d);
  const close = () => {
    d.close();
    d.remove();
  };
  const host = d.querySelector<HTMLElement>(".setup-host")!;
  fill(host);
  buttonize(host);
  d.querySelector<HTMLButtonElement>("#setup-cancel")!.onclick = close;
  startInRow(d, host);
  d.querySelectorAll<HTMLButtonElement>(".setup-host button.primary").forEach((button) => {
    const begin = button.onclick;
    button.textContent = "새 게임 시작";
    button.onclick = (event) => {
      // The choices are read from the form, so it must outlive the handler.
      trackSetup(host);
      begin?.call(button, event);
      close();
    };
  });
  d.addEventListener("cancel", () => d.remove());
  d.showModal();
  return d;
}
export function setupBackButton(back: () => void) {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "setup-back";
  button.setAttribute("aria-label", "뒤로");
  button.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg><span>뒤로</span>`;
  button.onclick = () => moveMenu(() => {
    if (button.closest("dialog[open]")) back();
  });
  return button;
}

/** Fill the right pane without replacing the open dialog or the game's live form. */
export function entryDialog(d: HTMLDialogElement, panel: HTMLElement, enterTable: () => () => void, rules?: () => void) {
  d.classList.remove("mode-sheet");
  d.classList.add("setup-dialog", "entry");
  if (panel.dataset.play) d.dataset.play = panel.dataset.play;
  const body = document.createElement("div");
  body.className = "entry-panel";
  body.innerHTML = `<div class="dialog-body setup-host game-stage" role="region"></div>
    <div class="dialog-actions entry-actions"><button id="setup-cancel">나가기</button></div>`;
  d.querySelector(".mode-content")!.append(body);
  const head = d.querySelector(".mode-title")!;
  head.querySelector("#entry-rules")?.remove();
  if (rules) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "entry-rules";
    button.className = "entry-rules";
    button.textContent = "게임 방법";
    button.onclick = rules;
    head.append(button);
  }
  const host = d.querySelector<HTMLElement>(".setup-host")!;
  host.setAttribute("aria-label", `${head.querySelector("h2")!.textContent} 대국 설정`);
  host.append(panel);
  // Retain one live form. Games read it by ID and can redraw dependent rows
  // (teams, seats, maps). The first step only exposes the initial AI level.
  const fields = [...panel.querySelectorAll<HTMLElement>("button:enabled, input:enabled, select:enabled, textarea:enabled")]
    .filter(el => !el.closest(".mode-select, [hidden]") && !el.matches('input[type="hidden"],button.primary'));
  const level = fields.find(el => el.matches('select[id$="-difficulty"], select#pg-level'));
  const options = fields.filter(field => field !== level);
  const details = options.length > 0;
  d.toggleAttribute("data-single-choice", options.length === 1 && options[0] instanceof HTMLSelectElement);
  d.classList.toggle("confirm-only", !level);
  d.toggleAttribute("data-details", details);
  d.toggleAttribute("data-level", !!level);
  d.classList.remove("table-options");
  // Stage grids keep their start button in the fixed action row.
  const actions = d.querySelector<HTMLElement>(".dialog-actions")!;
  host.querySelectorAll("[data-entry-action]").forEach((button) => {
    button.textContent = "시작";
    actions.append(button);
  });
  buttonize(host);
  startInRow(d, host);
  // Team validation only applies at the table. An incomplete lineup must not
  // prevent the player from returning to that step to finish editing it.
  let invalidDetails = false;
  const start = body.querySelector<HTMLButtonElement>("button.primary");
  if (details && start?.disabled) {
    invalidDetails = true;
    start.disabled = false;
  }
  // Snapshot the open sheet before a game replaces it. Keep the live form connected:
  // several games read settings by ID and the online lobby listens on the form itself.
  body.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>("button.primary");
    if (!button || !d.open) return;
    if (details && !d.classList.contains("table-options")) {
      event.preventDefault();
      event.stopPropagation();
      moveMenu(() => {
        if (!d.open || !button.isConnected) return;
        d.close();
        d.classList.remove("confirm-only", "mode-reveal");
        d.classList.add("table-options");
        d.removeAttribute("aria-describedby");
        // The table needs only its choices. Keep the title as the accessible
        // name of the dialog and return all navigation to the first step.
        const firstStep = d.querySelectorAll<HTMLElement>("#choose-title, #entry-rules, #setup-cancel");
        firstStep.forEach(el => el.hidden = true);
        host.tabIndex = -1;
        host.autofocus = true;
        host.scrollTop = 0;
        button.disabled = invalidDetails;
        const restoreLibrary = enterTable();
        const back = setupBackButton(() => {
          invalidDetails = button.disabled;
          button.disabled = false;
          back.remove();
          firstStep.forEach(el => el.hidden = false);
          host.removeAttribute("tabindex");
          host.autofocus = false;
          d.classList.remove("table-options");
          d.classList.toggle("confirm-only", !level);
          d.setAttribute("aria-describedby", "choose-goal");
          host.scrollTop = 0;
          restoreLibrary();
          const selected = d.querySelector<HTMLButtonElement>('.mode-choices [aria-pressed="true"]');
          (selected ?? button).focus({ preventScroll: true });
        });
        head.prepend(back);
      }, "launch");
      return;
    }
    const close = () => {
      d.close();
      // Release the detached collection before passing control to the game.
      d.querySelector("#setup-back")?.remove();
    };
    if (!canTransition()) {
      // Keep the original tap, even for a programmatic click in an older WebView.
      close();
      setTimeout(() => d.isConnected && !d.open && d.remove());
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    moveMenu(() => {
      if (!d.open || !button.isConnected) return;
      close();
      // The closed dialog no longer intercepts the button's own start handler.
      button.click();
      d.remove();
    }, "launch");
  }, true);
}
