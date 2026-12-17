import { Vector3, type PerspectiveCamera } from "three";
import { SUBJECTS, cameraDistance } from "../../engine/camera";
import { SIZE } from "./dice";

export const GAP = 1.2,
  KEEP_Z = -1.45;
export const keptSpot = (slot: number) => new Vector3((slot - 2) * GAP, SIZE / 2 + 0.005, KEEP_Z);

/** Leave space for the cup and paper above the tray on wide displays. */
export function frameTray(camera: PerspectiveCamera) {
  const shift = camera.aspect > 1.45 ? -0.55 : 0;
  const subject = { ...SUBJECTS.yacht, halfZ: SUBJECTS.yacht.halfZ - shift };
  const distance = cameraDistance(camera.aspect, false, subject);
  camera.position.set(0, Math.sin(subject.tilt) * distance, Math.cos(subject.tilt) * distance + shift);
  camera.lookAt(0, 0, shift);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
