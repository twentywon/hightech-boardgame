/** Only the hosted export supplies a manifest. The APK and single HTML stay independent. */
export const webApp = typeof document !== "undefined" && !!document.querySelector('link[rel="manifest"]');
type InstallEvent = Event & { prompt(): Promise<void> };
let install: InstallEvent | undefined;
let installed = false;
let offline = "오프라인 실행을 준비하고 있습니다.";

let checking = false;
let ready = false;
let statusText = "";
let registration: ServiceWorkerRegistration | undefined;

function refresh() {
  const status = document.querySelector<HTMLElement>("#offline-status");
  if (!status) return;
  status.textContent = offline;
  const update = document.querySelector<HTMLButtonElement>("#web-update")!;
  update.hidden = !registration && !ready;
  update.disabled = !ready && checking;
  update.textContent = ready ? "새 버전으로 열기" : checking ? "확인 중…" : "업데이트 확인";
  document.querySelector<HTMLElement>("#update-status")!.textContent = ready ? "업데이트 준비 완료" : statusText;
  const button = document.querySelector<HTMLButtonElement>("#web-install")!;
  const tip = document.querySelector<HTMLElement>("#web-install-tip")!;
  button.hidden = installed || !install;
  tip.hidden = !button.hidden;
  if (installed) tip.textContent = "설치한 앱에서 바로 실행할 수 있습니다.";
}

// A newly activated worker serves the next navigation. Never force an active
// game, lobby, setup, nickname or settings dialog to reload.
function applyWhenIdle() {
  ready = true;
  refresh();
  const watch = new MutationObserver(apply);
  function apply() {
    if (document.hidden || history.state?.table || document.documentElement.dataset.game || document.documentElement.dataset.menuMotion ||
        !document.querySelector("main.library") || document.querySelector("dialog[open]")) return;
    watch.disconnect();
    document.removeEventListener("visibilitychange", apply);
    window.removeEventListener("popstate", apply);
    document.removeEventListener("close", apply, true);
    location.reload();
  }
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-game", "data-menu-motion"] });
  watch.observe(document.body, { childList: true });
  watch.observe(document.querySelector("#app")!, { childList: true });
  document.addEventListener("visibilitychange", apply);
  window.addEventListener("popstate", apply);
  document.addEventListener("close", apply, true);
  apply();
}

function trackInstall(worker: ServiceWorker) {
  checking = true;
  statusText = "새 버전을 저장하고 있습니다.";
  const sync = () => {
    if (worker.state === "redundant") {
      checking = false;
      statusText = "업데이트를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.";
      if (!registration?.active) offline = "오프라인 저장에 실패했습니다.";
    } else if (worker.state === "activated") {
      checking = false;
      statusText = "최신 버전입니다.";
    }
    refresh();
  };
  worker.addEventListener("statechange", sync);
  sync();
}

async function checkUpdate() {
  if (!registration || checking || ready) return;
  checking = true;
  statusText = "";
  refresh();
  try {
    await registration.update();
    if (registration.installing || registration.waiting) return;
    statusText = "최신 버전입니다.";
  } catch {
    statusText = "업데이트를 확인할 수 없습니다. 인터넷 연결을 확인해 주세요.";
  }
  checking = false;
  refresh();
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
    const service = navigator.serviceWorker;
    let controller = service.controller;
    service.addEventListener("controllerchange", () => {
      const previous = controller;
      controller = service.controller;
      if (previous && controller && previous !== controller && !ready) applyWhenIdle();
    });
    window.addEventListener("load", async () => {
      try {
        registration = await service.register("./sw.js", { updateViaCache: "none" });
        const registered = registration;
        const observe = () => {
          if (registered.installing) trackInstall(registered.installing);
        };
        registered.addEventListener("updatefound", observe);
        observe();
        refresh();
        if (controller && !registered.installing) void checkUpdate();
        // A home screen app often stays alive for days without another load.
        window.addEventListener("online", checkUpdate);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) void checkUpdate(); });
        window.addEventListener("pageshow", e => { if (e.persisted) void checkUpdate(); });
      } catch { unavailable(); }
    }, { once: true });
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
    <div class="update-row"><button type="button" id="web-update" hidden>업데이트 확인</button>
      <small>버전 ${document.querySelector<HTMLMetaElement>('meta[name="wtg-build"]')?.content ?? ""}</small></div>
    <p id="update-status" role="status"></p>
    <p class="pref-hint">저장이 끝나면 인터넷 없이 혼자 또는 한 기기로 함께 플레이할 수 있습니다. 온라인 멀티에는 인터넷 연결이 필요합니다.</p>
  </div>`;
  host.querySelector<HTMLButtonElement>("#web-update")!.onclick = () => {
    if (ready) location.reload();
    else void checkUpdate();
  };
  host.querySelector<HTMLButtonElement>("#web-install")!.onclick = async () => {
    const prompt = install;
    if (!prompt) return;
    install = undefined;
    try { await prompt.prompt(); } catch { /* The browser menu remains available. */ }
    refresh();
  };
  refresh();
}
