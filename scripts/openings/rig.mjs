// Offline camera rig. Keep the game's meshes, motions and light rigs while
// sampling their timelines at exact film times instead of using wall time.
import * as T from "three";

export const clamp = x => Math.min(1, Math.max(0, x));
export const ramp = (a, b, t) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
export function film(view, frame) {
  const { scene, camera, renderer } = view;
  cancelAnimationFrame(view.raf);
  cancelAnimationFrame(view.ticking);
  view.observer.disconnect();
  renderer.setPixelRatio(1);
  renderer.setSize(1120, 630);
  camera.aspect = 16 / 9;
  scene.traverse(light => {
    if (light.isDirectionalLight && light.castShadow) light.shadow.mapSize.set(1024, 1024);
  });
  const aim = (eye, target, fov) => {
    camera.position.set(...eye);
    camera.lookAt(...target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
  };
  window.frame = index => {
    frame(index / 30, aim);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL("image/jpeg", .97).split(",")[1];
  };
}
export function timeline(view) {
  const tracks = [];
  view.tween = (start, duration, update) => tracks.push({ start, duration, update });
  return ms => {
    for (const track of tracks) {
      if (track.done || ms < track.start) continue;
      const position = clamp((ms-track.start)/track.duration);
      track.update(position);
      track.done = position === 1;
    }
  };
}
export function light(scene, color, radius) {
  const lamp = new T.PointLight(color, 0, radius);
  scene.add(lamp);
  return lamp;
}

// The game warms the deck well before play. Our blank studio page goes
// straight to the table, so wait for these same inline images to decode.
export async function prepareDeck() {
  const Original = window.Image, cards = [];
  window.Image = class extends Original {
    constructor() {
      super();
      cards.push(this);
    }
  };
  try {
    await import("/src/games/cards/faces.ts");
    await Promise.all(cards.map(card => card.decode()));
  } finally {
    window.Image = Original;
  }
}
