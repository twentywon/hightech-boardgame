/** Only the hosted export supplies a manifest. The APK and single HTML stay independent. */
export const webApp = typeof document !== "undefined" && !!document.querySelector('link[rel="manifest"]');
type InstallEvent = Event & { prompt(): Promise<void> };
let install: InstallEvent | undefined;
let installed = false;
let offline = "오프라인 실행을 준비하고 있습니다.";

function refresh() {
  const status = document.querySelector<HTMLElement>("#offline-status");
  if (!status) return;
  status.textContent = offline;
  const button = document.querySelector<HTMLButtonElement>("#web-install")!;
  const tip = document.querySelector<HTMLElement>("#web-install-tip")!;
  button.hidden = installed || !install;
  tip.hidden = !button.hidden;
  if (installed) tip.textContent = "설치한 앱에서 바로 실행할 수 있습니다.";
}

if (webApp) {
  installed = matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone;
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    install = event as InstallEvent;
    refresh();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    install = undefined;
    refresh();
  });
  const unavailable = () => {
    offline = "오프라인 저장을 사용할 수 없습니다. 저장 공간과 브라우저 설정을 확인해 주세요.";
    refresh();
  };
  if (window.isSecureContext && "serviceWorker" in navigator) {
    window.addEventListener("wtg-offline-error", unavailable);
    navigator.serviceWorker.ready.then(() => {
      offline = "오프라인 실행 준비 완료";
      refresh();
    }, unavailable);
  } else unavailable();
}

export function installLabel() {
  return installed ? "웹앱 정보" : "웹앱 설치";
}

export function showWebApp(host: HTMLElement) {
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const help = apple ? "Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요."
    : /Android/.test(navigator.userAgent) ? "Chrome 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요."
    : "Chrome이나 Edge의 주소창에서 설치 아이콘을 누르세요. Mac용 Safari에서는 ‘파일’ 메뉴에서 ‘Dock에 추가’를 선택하세요.";
  host.innerHTML = `<div class="web-app-info">
    <img width="72" height="72" alt="" src="./icon-192.png">
    <strong>World Table Games</strong>
    <p id="web-install-tip">${help}</p>
    <button type="button" id="web-install" hidden>이 기기에 설치</button>
    <p id="offline-status" role="status"></p>
    <p class="pref-hint">저장이 끝나면 인터넷 없이 혼자 또는 한 기기로 함께 플레이할 수 있습니다. 온라인 멀티에는 인터넷 연결이 필요합니다.</p>
  </div>`;
  host.querySelector<HTMLButtonElement>("#web-install")!.onclick = async () => {
    const prompt = install;
    if (!prompt) return;
    install = undefined;
    try { await prompt.prompt(); } catch { /* The browser menu remains available. */ }
    refresh();
  };
  refresh();
}
