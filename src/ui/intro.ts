import opening from "../assets/opening.mp4?inline";

/** Keep the opening silent. Only the completion callback starts the menu audio. */
export function playIntro(onFinish: () => void) {
  const app = document.getElementById("app")!;
  const cover = document.createElement("div");
  cover.id = "wtg-intro";
  const film = document.createElement("video");
  film.muted = true;
  film.disablePictureInPicture = true;
  film.playsInline = true;
  film.setAttribute("aria-hidden", "true");
  const skip = document.createElement("button");
  skip.className = "intro-skip";
  skip.textContent = "건너뛰기";
  cover.append(film, skip);
  document.body.append(cover);
  app.inert = true;
  skip.focus({ preventScroll: true });
  const fade = window.setTimeout(() => cover.classList.add("out"), 4790);
  const timer = window.setTimeout(finish, 5000);
  function finish() {
    if (!cover.isConnected) return;
    window.clearTimeout(timer);
    window.clearTimeout(fade);
    app.inert = false;
    cover.remove();
    film.pause();
    film.removeAttribute("src");
    film.load();
    onFinish();
  }
  cover.onclick = finish;
  cover.onkeydown = e => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      finish();
    }
  };
  film.addEventListener("ended", finish, { once: true });
  // Showing an attached video before its first frame can flash the native play overlay.
  const reveal = () => film.classList.add("ready");
  if (typeof film.requestVideoFrameCallback === "function") film.requestVideoFrameCallback(reveal);
  else film.addEventListener("playing", reveal, { once: true });
  const unavailable = () => {
    if (!cover.isConnected || !film.isConnected) return;
    const title = document.createElement("div");
    title.innerHTML = "World <em>Table</em> Games";
    film.replaceWith(title);
  };
  film.addEventListener("error", unavailable, { once: true });
  film.src = opening;
  void film.play().catch(unavailable);
}
