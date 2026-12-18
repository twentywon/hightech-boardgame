import { joinOnline, onlineAvailable, type OnlineJoin } from "../net/online";

export const onlineNotice = "인터넷으로 직접 연결합니다. 상대와 연결 서비스에 IP 주소가 보일 수 있습니다.";
export const nameField = `<label class="net-name-field">내 이름<input id="net-name" maxlength="12" placeholder="플레이어" autocomplete="nickname"></label>`;
export const unavailable = "이 기기는 온라인 연결을 지원하지 않습니다. Chrome 또는 Android 시스템 WebView를 업데이트해 주세요.";

/** A single numeric field accepts typing, paste, the return key and leading zeroes. */
export const pinForm = `<form class="net-pin-form" novalidate>
  <label for="net-pin">초대 코드 4자리</label>
  <div class="net-pin-entry">
    <input id="net-pin" inputmode="numeric" enterkeyhint="go" autocomplete="off" pattern="[0-9]{4}" maxlength="4" placeholder="····" aria-describedby="net-pin-note" required>
    <button id="net-pin-join" class="primary" type="submit">참가하기</button>
  </div>
  <p id="net-pin-note" class="net-pair-note" role="status"></p>
</form>`;

export function bindOnline(body: HTMLElement, name: () => string, join: (target: OnlineJoin) => string | void, game?: string, id?: string) {
  const form = body.querySelector<HTMLFormElement>(".net-pin-form");
  if (!form) return;
  const input = form.querySelector<HTMLInputElement>("#net-pin")!;
  const button = form.querySelector<HTMLButtonElement>("#net-pin-join")!;
  const note = form.querySelector<HTMLElement>("#net-pin-note")!;
  let pending: AbortController | null = null;
  const problem = (text: string) => {
    input.setAttribute("aria-invalid", "true");
    button.disabled = false;
    note.textContent = text;
  };
  const reset = () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 4);
    input.removeAttribute("aria-invalid");
    pending?.abort();
    pending = null;
    button.disabled = false;
    note.textContent = "";
  };
  input.oninput = reset;
  const nameInput = body.querySelector<HTMLInputElement>("#net-name");
  if (nameInput) nameInput.oninput = reset;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const pin = input.value;
    if (pin.length !== 4) return problem("숫자 4자리를 입력해 주세요.");
    input.blur();
    input.removeAttribute("aria-invalid");
    button.disabled = true;
    if (!onlineAvailable()) return problem(unavailable);
    note.textContent = "온라인 방에 연결하는 중…";
    const request = (pending = new AbortController());
    try {
      const target = await joinOnline(pin, name(), request.signal, () => {
        note.textContent = "방장에게 참가를 요청했습니다. 수락을 기다리는 중…";
      }, game, id);
      if (request.signal.aborted || !form.isConnected) return target.link.close();
      const error = join(target);
      if (error) target.link.close();
      if (error && !request.signal.aborted && form.isConnected) problem(error);
    } catch (e) {
      if (!request.signal.aborted && form.isConnected) problem(e instanceof Error ? e.message : "방을 찾지 못했습니다.");
    }
  };
  return () => pending?.abort();
}
