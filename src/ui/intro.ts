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
  cover.append(film);
  document.body.append(cover);
  app.inert = true;
  let timer: number;
  const finish = () => {
    if (!cover.isConnected) return;
    window.clearTimeout(timer);
    app.inert = false;
    cover.remove();
    film.pause();
    film.removeAttribute("src");
    film.load();
    onFinish();
  };
  film.addEventListener("ended", finish, { once: true });
  // Showing an attached video before its first frame can flash the native play overlay.
  const reveal = () => film.classList.add("ready");
  if (typeof film.requestVideoFrameCallback === "function") film.requestVideoFrameCallback(reveal);
  else film.addEventListener("playing", reveal, { once: true });
  const unavailable = () => {
    if (cover.isConnected) cover.innerHTML = '<div>World <em>Table</em> Games</div>';
  };
  film.addEventListener("error", unavailable, { once: true });
  film.src = opening;
  void film.play().catch(unavailable);
  // A stalled decoder or disabled media cannot hold the screen open.
  window.setTimeout(() => cover.classList.add("out"), 4790);
  timer = window.setTimeout(finish, 5000);
}
