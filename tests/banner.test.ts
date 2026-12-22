import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TableNotice } from "../src/ui/banner";

describe("table notices", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  function table() {
    const visible: string[] = [];
    const notice = new TableNotice(text => { visible.push(text); });
    return { visible, notice };
  }

  test("skips movement and short waits, but explains a long wait until a turn changes", () => {
    const {visible,notice} = table();
    notice.update("흑돌의 차례입니다");
    vi.advanceTimersByTime(100);
    notice.update("말이 움직이는 중…");
    vi.advanceTimersByTime(2000);
    notice.update("컴퓨터가 생각 중...");
    vi.advanceTimersByTime(300);
    notice.update("백돌의 차례입니다");
    vi.advanceTimersByTime(200);
    expect(visible.filter(Boolean)).toEqual(["백돌의 차례입니다"]);
    notice.update("컴퓨터가 생각 중…");
    vi.advanceTimersByTime(350);
    expect(visible.at(-1)).toBe("컴퓨터가 생각 중…");
    notice.update("백돌의 차례입니다");
    expect(visible.at(-1)).toBe("");
    notice.update("주사위가 구르는 중…");
    expect(visible.at(-1)).toBe("");
  });

  test("coalesces fast updates, lets the text expire, and does not re-open it on every redraw", () => {
    const {notice,visible} = table();
    for (let n=1;n<=6;n++) {
      notice.update(`판돈 ${n}`);
      vi.advanceTimersByTime(60);
    }
    vi.advanceTimersByTime(300);
    expect(visible).toEqual(["판돈 6"]);
    for (let n=0;n<10;n++) {
      notice.update("판돈 6");
      vi.advanceTimersByTime(500);
    }
    expect(visible).toEqual(["판돈 6",""]);
    notice.update("말이 움직이는 중…");
    notice.update("판돈 6");
    vi.advanceTimersByTime(300);
    expect(visible.at(-1)).toBe("");
    vi.advanceTimersByTime(18000);
    notice.update("말이 움직이는 중…");
    notice.update("판돈 6");
    vi.advanceTimersByTime(200);
    expect(visible.at(-1)).toBe("판돈 6");
  });

  test("warnings and deliberate requests take priority, including on a fresh table", () => {
    const {notice,visible} = table();
    notice.update("컴퓨터가 생각하는 중…");
    notice.update("둘 수 없는 수입니다.");
    expect(visible.at(-1)).toBe("둘 수 없는 수입니다.");
    notice.update("힌트 — 화살표 쪽으로 치세요.");
    vi.advanceTimersByTime(30000);
    expect(visible.at(-1)).toContain("힌트");
    notice.update("일시정지 · 왼쪽 위 메뉴에서 계속할 수 있습니다.");
    expect(visible.at(-1)).toBe("");
    const fresh = table();
    fresh.notice.update("수락이나 거절을 누르세요.");
    vi.advanceTimersByTime(20000);
    expect(fresh.visible).toEqual(["수락이나 거절을 누르세요."]);
  });
});
