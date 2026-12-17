import lounge from "./tracks/lounge.mp3?inline";

/** Keep one playhead across filters, visits to a table, and trips to the background. */
export function attachLobbyMusic(inLobby: () => boolean) {
  let track: HTMLAudioElement | undefined;
  let interacted = false;

  const sync = () => {
    if (!interacted || document.hidden || !inLobby()) {
      track?.pause();
      return;
    }
    if (!track) {
      track = new Audio(lounge);
      track.loop = true;
      track.volume = 0.32;
    }
    // Some mobile browsers grant playback only on release. Retry on the next gesture.
    if (track.paused) void track.play().catch(() => {});
  };
  const activate = (event: Event) => {
    if (!event.isTrusted) return;
    interacted = true;
    if (!track || track.paused) sync();
  };
  document.addEventListener("click", activate, true);
  document.addEventListener("keydown", activate, true);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => track?.pause());
  window.addEventListener("pageshow", sync);
  return sync;
}
