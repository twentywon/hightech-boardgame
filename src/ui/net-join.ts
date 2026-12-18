import { cleanName } from "../net/room";
import { webrtcAvailable } from "../net/peer";
import { cameraProblem, scan } from "../net/scan";
import { codeProblem, PREFIX } from "../net/sdp";
import { LOCAL_APP, appLan } from "../net/lan";
import { bindPin, bindOnline, onlineNotice, pinForm, transportTabs } from "./net-pin";
import { routeRoom, routeText, type Playable } from "../net/route";
import { keepName, openQuietly, typedName, type JoinPlan } from "./net-lobby";

/** Route an app invitation or browser offer straight to the host's chosen game. */
export interface JoinWindow {
  /** The games in the catalog and whether each has Wi-Fi play. */
  games: Playable[];
  /** A room was chosen: open its game as a guest that joins it at once. */
  go(plan: JoinPlan): void;
}
/** Whether this page can take part in a room from the collection (the app's rooms, or the two-way QR way). */
export const canJoin = () => !!appLan(LOCAL_APP) || webrtcAvailable();

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The picture on the QR 찍기 button: a QR code's three corners and a few modules. */
const QR_MARK = `<svg class="net-qr-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 3h7v7H3zm2 2v3h3V5zm9-2h7v7h-7zm2 2v3h3V5zM3 14h7v7H3zm2 2v3h3v-3zm9-2h2v2h-2zm2 2h2v2h-2zm2-2h3v2h-3zm-4 4h2v3h-2zm4 0h3v3h-3zm-2 2h2v1h-2z"/></svg>`;
const PIN_MARK = `<svg class="net-qr-mark" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
  <path d="M3 3h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 10h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4zM3 17h4v4H3zm7 0h4v4h-4zm7 0h4v4h-4z"/>
</svg>`;
export function joinLabel() {
  const lan = appLan(LOCAL_APP);
  return `${lan ? PIN_MARK : QR_MARK}<span><b>참가하기</b><small>${lan ? "와이파이 · 온라인 4자리" : "와이파이 QR · 온라인 4자리"}</small></span>`;
}

export function openJoin(o: JoinWindow) {
  const lan = appLan(LOCAL_APP);
  let closed = false,
    note = "",
    stopScan: (() => void) | null = null;
  const d = document.createElement("dialog");
  d.className = "setup-dialog net-lobby net-join";
  d.innerHTML = `<div class="eyebrow">WORLD TABLE GAMES · 멀티플레이</div><h2>참가하기</h2><p class="setup-note">${
    lan
      ? "같은 와이파이에 연결한 뒤 방장이 알려 준 숫자 4자리를 입력하세요."
      : "'방장 QR 찍기'로 방장의 기기에 나온 초대 QR 코드를 찍거나 초대 코드를 붙여 넣으면, 방장이 고른 게임으로 바로 들어갑니다."
  }</p><div class="dialog-body net-body"></div><div class="dialog-actions"><button id="net-cancel">← 뒤로</button></div>`;
  const body = d.querySelector<HTMLElement>(".net-body")!;
  keepName(body);
  document.body.append(d);
  let stopFind: (() => void) | undefined;
  let stopPin: (() => void) | undefined;
  const finish = () => {
    if (closed) return;
    closed = true;
    stopScan?.();
    stopFind?.();
    stopPin?.();
    if (d.open) d.close();
    d.remove();
  };
  d.querySelector<HTMLButtonElement>("#net-cancel")!.onclick = finish;
  d.addEventListener("close", finish);
  d.addEventListener("cancel", (e) => {
    e.preventDefault();
    finish();
  });
  const name = () => cleanName(body.querySelector<HTMLInputElement>("#net-name")?.value ?? "");
  /** The room's game opened as a guest that joins it. */
  const go = (plan: Omit<JoinPlan, "name">) => {
    const who = name();
    finish();
    o.go({ ...plan, name: who });
  };
  const say = (text: string) => {
    note = text;
    const line = body.querySelector(".net-pair-note");
    if (line) line.textContent = text;
  };

  /** A scanned or pasted code: its game opened, or the words why not. */
  function take(text: string) {
    const taken = routeText(text, LOCAL_APP, o.games);
    if (taken.kind === "room") return say("브라우저에서는 방장의 ‘다음 사람 연결’에서 만든 초대 QR 코드를 이용하세요.");
    if (taken.kind === "invite") return go({ game: taken.game, offer: taken.code });
    say(taken.problem);
  }

  const hint = d.querySelector<HTMLElement>(".setup-note")!;
  const wifiNotice = hint.textContent;
  const updateTabs = transportTabs(d, render);
  function render(online: boolean) {
    const typed = body.querySelector<HTMLInputElement>("#net-name")?.value ?? typedName();
    stopScan?.();
    stopFind?.();
    stopPin?.();
    stopScan = null;
    stopFind = stopPin = undefined;
    note = "";
    updateTabs(online);
    hint.textContent = online ? onlineNotice : wifiNotice;
    const nameField = `<label class="net-name-field">내 이름<input id="net-name" maxlength="12" value="${escape(typed)}" placeholder="플레이어" autocomplete="nickname"></label>`;
    if (online) {
      body.innerHTML = nameField + pinForm;
      stopPin = bindOnline(body, name, (target) => {
        if (!o.games.some((g) => g.id === target.game && g.wifi)) return "이 버전에서 참가할 수 없는 게임입니다.";
        finish();
        o.go({ game: target.game, name: target.name, online: target });
      });
    } else if (lan) {
      stopFind = lan.find();
      body.innerHTML = nameField + pinForm;
      stopPin = bindPin(body, lan, (ad, pin) => {
        const route = routeRoom(ad, lan.self, o.games);
        if ("problem" in route) return route.problem;
        go({ game: route.game, address: ad.address, roomId: ad.id, pin });
      });
    } else {
      const noteLine = `<p class="net-pair-note" role="status">${escape(note)}</p>`;
      body.innerHTML = `${nameField}<section class="net-pair net-join-pair"><ol class="net-steps"><li>방장: 게임을 고르고 와이파이 여럿이 → 방 만들기 → 다음 사람 연결을 누릅니다.</li><li>여기서 '방장 QR 찍기'로 방장의 기기에 나온 초대 QR 코드를 찍거나, 초대 코드를 붙여 넣고 들어가기를 누릅니다.</li><li>그 게임의 방이 열리고 답 QR 코드가 나옵니다. 방장이 '참가자 QR 찍기'로 찍으면 연결됩니다.</li></ol><div class="net-paste"><label>방장의 초대 코드<textarea id="net-offer-in" rows="2" spellcheck="false" autocapitalize="characters" placeholder="WTGG:…/${PREFIX}…"></textarea></label><div class="net-paste-actions"><button class="net-scan-start">방장 QR 찍기</button><button id="net-accept" class="net-go">들어가기</button></div><div class="net-scan" hidden><video playsinline muted></video><button class="net-scan-stop">그만 찍기</button></div></div>${noteLine}</section>`;
      const press = (selector: string, fn: () => void) => {
        const b = body.querySelector<HTMLButtonElement>(selector);
        if (b) b.onclick = fn;
      };
      // A new code typed or pasted: the words about the last one go.
      const pasting = body.querySelector<HTMLTextAreaElement>("#net-offer-in");
      if (pasting) pasting.oninput = () => note && say("");
      press("#net-accept", () => take(body.querySelector<HTMLTextAreaElement>("#net-offer-in")?.value ?? ""));
      // The browser's camera beside the paste field, as in a room window.
      const start = body.querySelector<HTMLButtonElement>(".net-scan-start");
      if (start) {
        const problem = cameraProblem();
        if (problem) {
          start.disabled = true;
          start.title = problem;
        }
        start.onclick = () => {
          const box = start.closest(".net-paste")!,
            view = box.querySelector<HTMLElement>(".net-scan")!,
            video = view.querySelector("video")!,
            field = box.querySelector<HTMLTextAreaElement>("textarea")!;
          view.hidden = false;
          stopScan?.();
          stopScan = scan(
            video,
            (text) => !codeProblem(text),
            (text) => {
              stopScan = null;
              view.hidden = true;
              field.value = text;
              take(text);
            },
            (words) => {
              stopScan = null;
              view.hidden = true;
              say(words);
            },
          );
          view.querySelector<HTMLButtonElement>(".net-scan-stop")!.onclick = () => {
            stopScan?.();
            stopScan = null;
            view.hidden = true;
          };
        };
      }
    }
  }
  render(false);
  openQuietly(d);
  return { dialog: d, close: finish };
}
