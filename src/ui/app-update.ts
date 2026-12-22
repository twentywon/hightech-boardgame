export {};

declare global {
  interface Window {
    wtgShare?: { code(pin: string): void };
  }
}

/** Only the installed app receives a private port from its Android WebView. */
if (window === window.top && location.href === "file:///android_asset/index.html") {
  window.addEventListener("message", connect);
}

function connect(event: MessageEvent) {
  if (!event.isTrusted || (event.source && event.source !== window) ||
      event.data !== "wtg-android-v1" || event.ports.length !== 1) return;
  window.removeEventListener("message", connect);
  const port = event.ports[0];
  window.wtgHaptic = {
    tap(strength) {
      if (strength === "light" || strength === "medium" || strength === "heavy") port.postMessage("tap-" + strength);
    },
  };
  window.wtgShare = {
    code(pin) {
      if (typeof pin === "string" && /^[0-9]{4}$/.test(pin) && navigator.userActivation?.isActive !== false)
        port.postMessage("share-" + pin);
    },
  };
  port.onmessage = ({ data }) => {
    if (data !== "update-available") return;
    port.onmessage = null;
    offerUpdate(port);
  };
}

function offerUpdate(port: MessagePort) {
  // Do not cover the film, nickname form, room or a game already in progress.
  const changes = new MutationObserver(whenIdle);
  changes.observe(document.body, { childList: true });
  changes.observe(document.getElementById("app")!, { childList: true });
  document.addEventListener("visibilitychange", whenIdle);
  document.addEventListener("close", whenIdle, true);
  whenIdle();
  function whenIdle() {
    if (document.hidden || document.querySelector("#wtg-intro, dialog[open]") ||
        !document.querySelector("#app > main.library")) return;
    changes.disconnect();
    document.removeEventListener("visibilitychange", whenIdle);
    document.removeEventListener("close", whenIdle, true);
    const dialog = document.createElement("dialog");
    dialog.className = "personal-sheet exit-sheet";
    dialog.setAttribute("aria-labelledby", "update-title");
    dialog.innerHTML = `<div class="exit-brand">WORLD TABLE GAMES</div>
      <h2 id="update-title">새 버전이 있어요</h2>
      <p class="pref-hint">브라우저에서 새 APK 파일을 받은 뒤 직접 열어 설치해 주세요.</p>
      <div class="exit-actions"><button autofocus>나중에</button><button id="update-download">다운로드</button></div>`;
    document.body.append(dialog);
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    dialog.querySelector("button")!.onclick = () => dialog.close();
    dialog.querySelector<HTMLButtonElement>("#update-download")!.onclick = event => {
      if (!event.isTrusted) return;
      dialog.close();
      port.postMessage("download");
    };
    dialog.showModal();
  }
}
