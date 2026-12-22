/** True while the collection's thumbnails are being captured: tables are shown without selection marks. */
export const capturing = () => document.documentElement.dataset.capture === "1";

type Cue = "normal" | "motion" | "thinking" | "warning" | "prompt";
function cueFor(text: string): Cue {
  if (!text || /^일시정지|^(게임|대국|판|여행)이 끝났습니다\.$/.test(text)) return "motion";
  if (/생각(하는)? 중(…|\.{3})$/.test(text)) return "thinking";
  if (/중(…|\.{3})$/.test(text) && !/기다리|연결|불러오/.test(text)) return "motion";
  if (/금수|둘 수 없|오류|실패|끊겼|불가능/.test(text)) return "warning";
  if (/힌트|체크|장군|수락|거절|무늬를 고르|다시 시도|기다리|연결|선택해야/.test(text)) return "prompt";
  return "normal";
}

/** One notice per table. The sidebar's live region keeps the full, immediate status. */
export class TableNotice {
  private current = "";
  private timer?: ReturnType<typeof setTimeout>;
  private recent = new Map<string, number>();
  private readonly show: (text: string, cue: Cue) => void;
  constructor(show: (text: string, cue: Cue) => void) {
    this.show = show;
  }

  update(text: string, cue = cueFor(text)) {
    const key = cue + "\n" + text;
    if (this.current === key) return;
    if (this.current.startsWith("thinking\n") && cue !== "thinking") this.show("", "thinking");
    this.current = key;
    clearTimeout(this.timer);
    if (cue === "motion") {
      this.show("", cue);
      return;
    }
    // Avoid flashing an instruction every time a piece is selected, or after every computer move.
    const routine = cue === "normal" || cue === "thinking";
    if (routine && (this.recent.get(text) ?? 0) > Date.now()) {
      this.show("", cue);
      return;
    }
    const display = () => {
      this.show(text, cue);
      if (cue === "prompt" || cue === "thinking") return;
      const reading = Math.min(8500, Math.max(3200, 1700 + text.length * 110));
      if (routine) {
        const now = Date.now();
        for (const [message, until] of this.recent) if (until <= now) this.recent.delete(message);
        this.recent.set(text, now + 18000);
      }
      this.timer = setTimeout(() => {
        this.show("", cue);
        if (cue === "warning") this.current = "";
      }, cue === "warning" ? Math.max(4600, reading) : reading);
    };
    if (!routine) return display();
    // Fast turns pass silently. Changing a value several times produces just its final reading.
    if (cue === "thinking") this.show("", cue);
    this.timer = setTimeout(display, cue === "thinking" ? 330 : 180);
  }
}

const notices = new WeakMap<HTMLElement, TableNotice>();

export function mirrorStatus(cue?: Cue) {
  const host = document.querySelector<HTMLElement>(".board-area");
  if (!host) return;
  queueMicrotask(() => {
    if (!host.isConnected) return;
    const text = document.getElementById("turn")?.textContent?.trim() ?? "";
    let notice = notices.get(host);
    if (!notice) {
      const hint = document.createElement("div");
      hint.className = "board-hint";
      hint.setAttribute("aria-hidden", "true");
      hint.hidden = true;
      host.append(hint);
      notice = new TableNotice((line, tone) => {
        if (!host.isConnected) return;
        hint.hidden = !line;
        if (!line) return;
        hint.dataset.tone = tone;
        if (tone === "thinking") {
          hint.replaceChildren("AI 생각 중", document.createElement("i"));
          return;
        }
        // Highlight whose turn it is while keeping the instruction and its accessible text intact.
        const split = line.indexOf(" — ");
        if (split > 0 && split < 30) {
          const who = document.createElement("strong");
          who.textContent = line.slice(0, split);
          hint.replaceChildren(who, line.slice(split));
        } else hint.textContent = line;
      });
      notices.set(host, notice);
    }
    notice.update(text, capturing() || !text ? "motion" : cue);
  });
}


/**
 * A short, showy line in the middle of the table for something worth a
 * cheer (a piece taken). It is decoration: the status line says the same.
 */
export function cheer(text: string) {
  // The same heavy white letters as a check (the user asked for one look).
  shout(text);
}

/** A word across the middle of the table, white and heavy, for a moment: check in chess, 장군 in janggi. */
export function shout(text: string) {
  const board = document.querySelector<HTMLElement>(".board-area");
  if (!board || capturing()) return;
  board.querySelector(".board-shout")?.remove();
  const el = document.createElement("div");
  el.className = "board-shout";
  el.setAttribute("aria-hidden", "true");
  el.textContent = text;
  board.append(el);
  setTimeout(() => el.remove(), 1500);
}

/** A short ink impression at the centre, or a lasting mark beside an eliminated traveller. */
export function bankrupt(target?: HTMLElement, impact?: () => void) {
  if (capturing()) return;
  const host = target ?? document.querySelector<HTMLElement>(".board-area");
  if (!host || host.querySelector(":scope > .bankrupt-stamp")) return;
  const seal = document.createElement("div");
  seal.className = `bankrupt-stamp${target ? " small" : ""}`;
  seal.setAttribute("aria-hidden", "true");
  seal.innerHTML = "<strong>파산</strong>";
  host.append(seal);
  if (!target) {
    // A few short, uneven ink streaks spring out at the instant the rim strikes.
    for (let i = 0; i < 16; i++) {
      const mark = document.createElement("i");
      mark.style.setProperty("--angle", `${i * 22.5 + 11}deg`);
      mark.style.setProperty("--reach", `${0.26 + .1 * (i % 4)}em`);
      seal.append(mark);
    }
    setTimeout(() => { if (seal.isConnected) impact?.(); }, 210);
    setTimeout(() => seal.remove(), 2700);
  }
}
