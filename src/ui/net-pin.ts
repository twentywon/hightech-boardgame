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
  <label for="net-pin">초대 코드 4자리를 입력하면 바로 연결됩니다.</label>
  <div class="net-pin-entry">
    <input id="net-pin" inputmode="numeric" enterkeyhint="go" autocomplete="off" pattern="[0-9]{4}" maxlength="4" placeholder="····" aria-describedby="net-pin-note" required>
    <button id="net-pin-retry" class="primary" type="submit" hidden>다시 연결</button>
  </div>
  <p id="net-pin-note" class="net-pair-note" role="status"></p>
</form>`;

export function bindOnline(body: HTMLElement, join: (target: OnlineJoin) => string | void) {
  const form = body.querySelector<HTMLFormElement>(".net-pin-form");
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>("#net-pin")!;
  const retry = form.querySelector<HTMLButtonElement>("#net-pin-retry")!;
  const note = form.querySelector<HTMLElement>("#net-pin-note")!;
  let pending: AbortController | null = null;
  let code = "";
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
      if (pending === request) pending = null;
    }
  };
  input.oninput = () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 4);
    if (code === input.value) return;
    code = input.value;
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
