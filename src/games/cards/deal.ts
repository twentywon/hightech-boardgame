/** Flight of a dealt card. It slides the last few centimetres after the leading edge lands. */
export function dealPose(t: number, side: number) {
  const air = Math.min(1, t / 0.82);
  const arc = 4 * air * (1 - air);
  const settle = Math.sin(Math.PI * (t - 0.82) / 0.18) * (1 - t);
  const turn = Math.max(0, Math.min(1, (t - 0.13) / 0.65));
  return {
    travel: 1 - (1 - t) ** 2,
    lift: arc + (air === 1 ? settle : 0),
    yaw: side * (0.47 * arc - 0.12 * Math.sin(Math.PI * t)),
    pitch: arc * (0.38 - 0.65 * air),
    flip: turn * turn * (3 - 2 * turn),
  };
}
