import { getPlayerName } from "../core/storage";
import { joinOnline, onlineAvailable, type OnlineJoin } from "../net/online";

export const unavailable = "이 기기는 온라인 연결을 지원하지 않습니다. Chrome 또는 Android 시스템 WebView를 업데이트해 주세요.";

/** Only the four displayed digits may leave the room. Cancelling the share sheet leaves the clipboard alone. */
export async function shareRoomCode(code: HTMLElement): Promise<string> {
  const pin = code.textContent ?? "";
  if (!/^[0-9]{4}$/.test(pin)) return "";
  try {
    if (window.wtgShare?.code) {
      window.wtgShare.code(pin);
      return "";
    }
    if (navigator.share) {
      await navigator.share({ text: `World Table Games 초대 코드 ${pin}` });
      return "";
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return "";
  }
  try {
    await navigator.clipboard.writeText(pin);
    return "초대 코드를 복사했습니다.";
  } catch {
    // A local HTML file or a non-secure context may not expose the clipboard API.
    if (!code.isConnected) return "";
    const selection = window.getSelection();
    selection?.selectAllChildren(code);
    try {
      if (selection && document.execCommand?.("copy")) {
        selection.removeAllRanges();
        return "초대 코드를 복사했습니다.";
      }
    } catch { /* The code stays selected for manual copying. */ }
    return "숫자 네 자리를 직접 복사해 주세요.";
  }
}

/** Enter a complete code to join. A failed connection can be retried with the same four digits. */
export const pinForm = `<form class="net-pin-form" novalidate>
  <div class="join-details">
    <span class="join-kicker"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.4" ry="10"/><path d="M2 12h20"/></svg>온라인 멀티</span>
    <h2 id="join-heading">참가하기</h2>
    <label for="net-pin">초대 코드 4자리를 입력하세요.</label>
    <div class="join-digits">
      <input id="net-pin" inputmode="numeric" enterkeyhint="go" autocomplete="one-time-code" pattern="[0-9]{4}" maxlength="4" aria-describedby="net-pin-note" required>
      <span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>
    </div>
    <div class="join-status">
      <p id="net-pin-note" class="net-pair-note" role="status"></p>
      <button id="net-pin-retry" class="primary" type="submit" hidden>다시 연결</button>
    </div>
  </div>
  <div class="join-keypad" role="group" aria-label="숫자 키패드">
    ${[1,2,3,4,5,6,7,8,9].map(n => `<button type="button" data-digit="${n}">${n}</button>`).join("")}
    <button type="button" data-digit="clear" aria-label="전체 삭제">지우기</button>
    <button type="button" data-digit="0">0</button>
    <button type="button" data-digit="back" aria-label="한 자리 삭제"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 5h11q2 0 2 2v10q0 2-2 2H9L2 12Z M12 9l6 6m0-6-6 6"/></svg></button>
  </div>
</form>`;

export function bindOnline(body: HTMLElement, join: (target: OnlineJoin) => string | void) {
  const form = body.querySelector<HTMLFormElement>(".net-pin-form");
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>("#net-pin")!;
  const retry = form.querySelector<HTMLButtonElement>("#net-pin-retry")!;
  const note = form.querySelector<HTMLElement>("#net-pin-note")!;
  let pending: AbortController | null = null;
  let code = "";
  const slots = form.querySelectorAll<HTMLElement>(".join-digits span");
  const paint = () => {
    const cursor = input.selectionStart ?? code.length;
    slots.forEach((slot, i) => {
      slot.textContent = code[i] ?? "";
      slot.classList.toggle("active", i === cursor && code.length < 4);
      slot.classList.toggle("selected", i >= cursor && i < (input.selectionEnd ?? 0));
    });
  };
  const digits = (text: string) => text.normalize("NFKC").replace(/[^0-9]/g, "").slice(0, 4);
  const change = (value: string) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  form.querySelectorAll<HTMLButtonElement>("[data-digit]").forEach(button => {
    button.onclick = () => {
      const key = button.dataset.digit!;
      if (key === "clear") change("");
      else if (key === "back") change(code.slice(0, -1));
      else if (code.length < 4 || input.hasAttribute("aria-invalid")) change(code.length === 4 ? key : code + key);
    };
  });
  input.onpaste = event => {
    const text = event.clipboardData?.getData("text");
    if (!text) return;
    const pin = digits(text.match(/(?:초대\s*코드\s*|^)([0-9０-９]{4})(?![0-9０-９])/)?.[1] ?? text);
    if (pin.length === 4) {
      event.preventDefault();
      change(pin);
    }
  };
  input.addEventListener("selectionchange", paint);
  input.onfocus = () => {
    if (code.length === 4) input.select();
  };
  input.onclick = () => {
    if (code.length === 4) input.select();
    else input.setSelectionRange(code.length, code.length);
  };
  paint();
  const problem = (text: string) => {
    input.setAttribute("aria-invalid", "true");
    retry.hidden = input.value.length !== 4;
    note.textContent = text;
  };
  const connect = async () => {
    if (pending) return;
    const pin = input.value;
    if (!/^[0-9]{4}$/.test(pin)) return problem("숫자 4자리를 입력해 주세요.");
    if (!onlineAvailable()) return problem(unavailable);
    const request = (pending = new AbortController());
    input.blur();
    input.removeAttribute("aria-invalid");
    retry.hidden = true;
    form.setAttribute("aria-busy", "true");
    note.textContent = "온라인 방에 연결하는 중…";
    try {
      const target = await joinOnline(pin, getPlayerName(), request.signal);
      if (request.signal.aborted || !form.isConnected) return target.link.close();
      const error = join(target);
      if (error) target.link.close();
      if (error && !request.signal.aborted && form.isConnected) problem(error);
    } catch (e) {
      if (!request.signal.aborted && form.isConnected) problem(e instanceof Error ? e.message : "방을 찾지 못했습니다.");
    } finally {
      if (pending === request) {
        pending = null;
        form.removeAttribute("aria-busy");
      }
    }
  };
  input.oninput = () => {
    const cleaned = digits(input.value);
    if (cleaned !== input.value) input.value = cleaned;
    if (code === input.value) return;
    code = input.value;
    paint();
    form.removeAttribute("aria-busy");
    pending?.abort();
    pending = null;
    input.removeAttribute("aria-invalid");
    retry.hidden = true;
    note.textContent = "";
    if (code.length === 4) void connect();
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    void connect();
  };
  return () => pending?.abort();
}
