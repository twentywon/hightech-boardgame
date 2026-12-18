import opening from "../assets/opening.mp4?inline";

/** The opening runs only at app launch. Muting the clip lets the library's jazz keep playing. */
export function playIntro() {
  const app = document.getElementById("app")!;
  const cover = document.createElement("div");
  cover.id = "wtg-intro";
  cover.innerHTML = '<div>World <em>Table</em> Games</div>';
  const film = document.createElement("video");
  film.muted = true;
  film.playsInline = true;
  film.setAttribute("aria-hidden", "true");
  cover.append(film);
  document.body.append(cover);
  app.inert = true;
  const finish = () => {
    if (!cover.isConnected) return;
    app.inert = false;
    cover.remove();
    film.pause();
    film.removeAttribute("src");
    film.load();
  };
  film.addEventListener("error", () => film.remove(), { once: true });
  film.src = opening;
  void film.play().catch(() => film.remove());
  // A stalled decoder or disabled media cannot hold the screen open.
  window.setTimeout(() => cover.classList.add("out"), 2790);
  window.setTimeout(finish, 3000);
}
