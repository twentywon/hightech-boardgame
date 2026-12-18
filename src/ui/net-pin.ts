import type { Lan, RoomAd } from "../net/lan";

/** A single numeric field accepts typing, paste, the return key and leading zeroes. */
export const pinForm = `<form class="net-pin-form" novalidate>
  <label for="net-pin">초대 코드 4자리</label>
  <div class="net-pin-entry">
    <input id="net-pin" inputmode="numeric" enterkeyhint="go" autocomplete="off" pattern="[0-9]{4}" maxlength="4" placeholder="····" aria-describedby="net-pin-note" required>
    <button id="net-pin-join" class="primary" type="submit">참가하기</button>
  </div>
  <p id="net-pin-note" class="net-pair-note" role="status"></p>
</form>`;

export function bindPin(body: HTMLElement, lan: Lan, join: (ad: RoomAd, pin: string) => string | void) {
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
  input.oninput = () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 4);
    input.removeAttribute("aria-invalid");
    pending?.abort();
    pending = null;
    button.disabled = false;
    note.textContent = "";
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const pin = input.value;
    if (pin.length !== 4) return problem("숫자 4자리를 입력해 주세요.");
    input.blur();
    input.removeAttribute("aria-invalid");
    button.disabled = true;
    note.textContent = "같은 와이파이에서 방을 찾는 중…";
    const request = (pending = new AbortController());
    try {
      if (lan.findProblem) lan.refind();
      const ad = await lan.resolvePin(pin, request.signal);
      if (request.signal.aborted || !form.isConnected) return;
      const error = join(ad, pin);
      if (error) problem(error);
    } catch (e) {
      if (!request.signal.aborted && form.isConnected) problem(e instanceof Error ? e.message : "방을 찾지 못했습니다.");
    }
  };
  return () => pending?.abort();
}
