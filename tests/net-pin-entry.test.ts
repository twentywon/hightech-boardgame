import { beforeEach, expect, test, vi } from "vitest";
import { joinOnline, type OnlineJoin } from "../src/net/online";
import { bindOnline } from "../src/ui/net-pin";

vi.mock("../src/net/online", () => ({ joinOnline: vi.fn(), onlineAvailable: () => true }));
const dial = vi.mocked(joinOnline);
beforeEach(() => { dial.mockReset(); });

// Only the form and its listeners are needed to test late network responses.
function entry() {
  const input = {
    value: "", oninput: () => {}, blur() {}, addEventListener() {},
    dispatchEvent() { this.oninput(); },
    onpaste: (_e: { clipboardData: { getData: () => string }; preventDefault(): void }) => {},
    setAttribute() {}, removeAttribute() {}, hasAttribute: () => false,
  };
  const keys = ["0", "2", "clear", "back"].map(digit => ({ dataset: { digit }, onclick() {} }));
  const slots = Array.from({length: 4}, () => ({ textContent: "", classList: { toggle() {} } }));
  const retry = { hidden: true }, note = { textContent: "" };
  const form = {
    isConnected: true, setAttribute() {}, removeAttribute() {},
    querySelectorAll: (selector: string) => selector === "[data-digit]" ? keys : slots,
    querySelector: (selector: string) => selector === "#net-pin" ? input : selector === "#net-pin-retry" ? retry : note,
    onsubmit: (_event: { preventDefault(): void }) => {},
  };
  const joined = vi.fn();
  const close = bindOnline({ querySelector: () => form } as unknown as HTMLElement, joined)!;
  const type = (digits: string) => { input.value = digits; input.oninput(); };
  const submit = () => form.onsubmit({ preventDefault() {} });
  const press = (digit: string) => keys.find(key => key.dataset.digit === digit)!.onclick();
  const paste = (text: string) => input.onpaste({ clipboardData: { getData: () => text }, preventDefault() {} });
  return { type, submit, close, joined, retry, note, press, paste, slots };
}

function connection() {
  let resolve!: (target: OnlineJoin) => void;
  const promise = new Promise<OnlineJoin>(done => { resolve = done; });
  const link = { close: vi.fn() };
  dial.mockReturnValueOnce(promise);
  return { link, finish: async () => { resolve({ link } as unknown as OnlineJoin); await promise; } };
}

test("the fourth digit joins once, preserving zeroes and ignoring duplicate input and Enter", async () => {
  const box = entry(), first = connection();
  box.type("00a7");
  expect(dial).not.toHaveBeenCalled();
  box.type("0071");
  box.type("0071");
  box.submit();
  expect(dial).toHaveBeenCalledTimes(1);
  expect(dial.mock.calls[0][0]).toBe("0071");
  await first.finish();
  expect(box.joined).toHaveBeenCalledOnce();
});

test("a corrected code or a closed form cancels the pending join and drops stale channels", async () => {
  const box = entry(), stale = connection(), next = connection();
  box.type("1234");
  box.type("123");
  expect(dial.mock.calls[0][2].aborted).toBe(true);
  box.type("1235");
  await stale.finish();
  expect(stale.link.close).toHaveBeenCalledOnce();
  box.close();
  expect(dial.mock.calls[1][2].aborted).toBe(true);
  await next.finish();
  expect(next.link.close).toHaveBeenCalledOnce();
  expect(box.joined).not.toHaveBeenCalled();
});

test("only a failed connection offers a manual retry", async () => {
  dial.mockRejectedValueOnce(new Error("연결 실패"));
  const box = entry(), next = connection();
  box.type("1023");
  await vi.waitFor(() => expect(box.note.textContent).toBe("연결 실패"));
  expect(box.retry.hidden).toBe(false);
  box.submit();
  expect(box.retry.hidden).toBe(true);
  expect(dial.mock.calls[1][0]).toBe("1023");
  await next.finish();
  expect(box.joined).toHaveBeenCalledOnce();
});

test("the keypad edits one shared code and a pasted invitation preserves leading zeros", async () => {
  const box = entry(), first = connection();
  box.press("0");
  box.press("2");
  box.press("back");
  expect(box.slots.map(s => s.textContent)).toEqual(["0", "", "", ""]);
  box.press("clear");
  expect(box.slots.every(s => !s.textContent)).toBe(true);
  expect(dial).not.toHaveBeenCalled();
  box.paste("World Table Games 초대 코드 ００２７");
  expect(dial.mock.calls[0][0]).toBe("0027");
  await first.finish();
  expect(box.joined).toHaveBeenCalledOnce();
});
