import { games } from "../core/catalog";
import { audioOn, setAudio, onlineScores, type AudioOption } from "../core/personal";
import { getPlayerName, setPlayerName } from "../core/storage";
import { cleanName } from "../net/room";
import { idOf } from "../net/route";

const glyph = (paths: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const arrow = glyph('<path d="m9 6 6 6-6 6"/>');
const gear = glyph('<circle cx="12" cy="12" r="3.3"/><path d="m10 2-.75 2.6-1.9.8-2.4-1.1-2.8 4 2 1.9v3.6l-2 1.9 2.8 4 2.4-1.1 1.9.8L10 22h4l.75-2.6 1.9-.8 2.4 1.1 2.8-4-2-1.9v-3.6l2-1.9-2.8-4-2.4 1.1-1.9-.8L14 2Z"/>');
const music = glyph('<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.6"/><ellipse cx="18" cy="15.5" rx="3" ry="2.6"/>');
const speaker = glyph('<path d="m4 9 4 0 5-5v16l-5-5H4zM16 9q3 3 0 6M19 6q6 6 0 12"/>');
const trophy = glyph('<path d="M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10"/>');
const log = glyph('<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>');
const cross = glyph('<path d="M6 6l12 12M6 18 18 6"/>');
const exit = glyph('<path d="M12 3v9m5-6a8.3 8.3 0 1 1-10 0"/>');

export const settingsButton = `<button id="personal" aria-haspopup="dialog">${gear}개인 설정</button>`;
const soundRow = (key: AudioOption, label: string) =>
  `<button type="button" class="pref-switch" data-audio="${key}" role="switch" aria-label="${label}" aria-checked="${audioOn(key)}">${key === "music" ? music : speaker}${label}<i aria-hidden="true"></i></button>`;

function standings() {
  const scores = onlineScores();
  const played = games.flatMap(g => {
    const score = scores[idOf(g.en)];
    return score ? [{ ...score, name: g.name }] : [];
  });
  const totals = played.reduce((s, row) => ({
    win: s.win + row.win, draw: s.draw + row.draw, lose: s.lose + row.lose,
  }), { win: 0, draw: 0, lose: 0 });
  return `<div class="records-overview"><span><b>${totals.win}</b>승</span><span><b>${totals.draw}</b>무</span><span><b>${totals.lose}</b>패</span></div>
    ${played.length ? `<table class="record-list"><thead><tr><th>게임</th><th>승</th><th>무</th><th>패</th></tr></thead>
    <tbody>${played.map(row => `<tr><td>${row.name}</td><td>${row.win}</td><td>${row.draw}</td><td>${row.lose}</td></tr>`).join("")}</tbody></table>` :
    `<p class="no-matches">아직 끝낸 온라인 경기가 없습니다.</p>`}
    <p class="pref-hint">이 기기에서 다른 사람과 끝까지 플레이한 온라인 경기만 기록합니다.</p>`;
}

/** The name is the completion marker, including names saved by older versions. */
export function firstNickname() {
  if (getPlayerName()) return;
  const d = document.createElement("dialog");
  d.className = "personal-sheet first-nickname";
  d.setAttribute("aria-labelledby", "nickname-title");
  d.innerHTML = `<form>
    <div class="nickname-emblem">${glyph('<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2Z"/>')}</div>
    <h2 id="nickname-title" tabindex="-1" autofocus>닉네임을 정해 주세요</h2>
    <p id="nickname-tip">개인 설정에서 언제든 바꿀 수 있어요.</p>
    <label class="pref-name"><span class="sr-only">플레이어 닉네임</span>
      <input id="first-name" maxlength="12" placeholder="닉네임 입력" autocomplete="nickname" enterkeyhint="done" aria-describedby="nickname-tip"></label>
    <button type="submit" class="primary" disabled>시작하기</button>
  </form>`;
  const input = d.querySelector("input")!;
  const start = d.querySelector("button")!;
  input.oninput = () => { start.disabled = !cleanName(input.value, ""); };
  d.querySelector("form")!.onsubmit = e => {
    e.preventDefault();
    const name = cleanName(input.value, "");
    if (!name) return;
    setPlayerName(name);
    d.close();
    d.remove();
  };
  d.oncancel = e => e.preventDefault();
  document.body.append(d);
  d.showModal();
}

export function personalSettings(updateLog: () => string) {
  const d = document.createElement("dialog");
  d.className = "personal-sheet";
  d.setAttribute("aria-labelledby", "pref-title");
  document.body.append(d);
  const close = () => d.close();
  d.addEventListener("close", () => d.remove(), { once: true });
  function show(page: "settings" | "history" | "updates") {
    const main = page === "settings";
    d.dataset.page = page;
    const heading = main ? "개인 설정" : page === "history" ? "온라인 전적" : "업데이트 로그";
    d.innerHTML = `<div class="pref-titlebar">${main ? "" : `<button class="pref-back" aria-label="개인 설정으로 돌아가기">${arrow}</button>`}
      <h2 id="pref-title" tabindex="-1" autofocus>${heading}</h2><button class="pref-close" aria-label="닫기">${cross}</button></div>
      <div class="pref-body">${main ? `
        <label class="pref-name" for="personal-name"><span>플레이어 닉네임</span>
          <input id="personal-name" maxlength="12" placeholder="플레이어" autocomplete="nickname" enterkeyhint="done"></label>
        <div class="pref-audio">${soundRow("music", "배경음")}${soundRow("effects", "효과음")}</div>
        <div class="pref-links"><button id="online-history">${trophy}온라인 전적${arrow}</button>
          <button id="update-log">${log}업데이트 로그${arrow}</button></div>`
        : page === "history" ? standings() : updateLog()}</div>`;
    d.querySelector<HTMLButtonElement>(".pref-close")!.onclick = close;
    d.querySelector<HTMLButtonElement>(".pref-back")?.addEventListener("click", () => show("settings"));
    if (d.open) d.querySelector<HTMLElement>("h2")!.focus();
    if (!main) return;
    const name = d.querySelector<HTMLInputElement>("#personal-name")!;
    name.value = getPlayerName();
    name.oninput = () => {
      const value = cleanName(name.value, "");
      if (value) setPlayerName(value);
    };
    name.onblur = () => { name.value = getPlayerName(); };
    name.onkeydown = (e) => { if (!e.isComposing && e.key === "Enter") name.blur(); };
    d.querySelectorAll<HTMLButtonElement>("[data-audio]").forEach(b => {
      const key = b.dataset.audio as AudioOption;
      b.onclick = () => {
        setAudio(key, !audioOn(key));
        b.setAttribute("aria-checked", String(audioOn(key)));
      };
    });
    d.querySelector<HTMLButtonElement>("#online-history")!.onclick = () => show("history");
    d.querySelector<HTMLButtonElement>("#update-log")!.onclick = () => show("updates");
  }
  d.addEventListener("cancel", e => {
    if (d.dataset.page !== "settings") { e.preventDefault(); show("settings"); }
  });
  show("settings");
  d.showModal();
}

/** Android Back closes the top library sheet first, then offers to finish the activity. */
export function appBack() {
  const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].pop();
  if (open) {
    if (open.dispatchEvent(new Event("cancel", { cancelable: true }))) open.close();
    return;
  }
  const d = document.createElement("dialog");
  d.className = "personal-sheet exit-sheet";
  d.setAttribute("aria-labelledby", "exit-title");
  d.innerHTML = `<div class="exit-mark">${exit}</div><div class="exit-brand">WORLD TABLE GAMES</div>
    <h2 id="exit-title">게임을 종료할까요?</h2>
    <div class="exit-actions"><button id="exit-cancel" autofocus>취소</button><button id="exit-confirm">종료하기</button></div>`;
  document.body.append(d);
  d.addEventListener("close", () => d.remove(), { once: true });
  d.querySelector<HTMLButtonElement>("#exit-cancel")!.onclick = () => d.close();
  d.querySelector<HTMLButtonElement>("#exit-confirm")!.onclick = () => {
    d.close();
    window.dispatchEvent(new Event("wtg-exit"));
    if (location.href.startsWith("file:///android_asset/")) location.assign("wtg://exit");
  };
  d.showModal();
}
