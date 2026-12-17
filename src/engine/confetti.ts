import * as T from "three";

/** A short shower of paper, rendered in one draw call. Reuse a bounded set of pieces. */
export class Confetti {
  private mesh: T.InstancedMesh;
  private pieces: { origin: T.Vector3; at: number; reach: number; speed: number; angle: number }[] = [];
  private paper = new T.Object3D();

  constructor(scene: T.Scene, own: <R extends { dispose(): void }>(item: R) => R, colours: string[]) {
    this.mesh = own(new T.InstancedMesh(
      own(new T.PlaneGeometry(0.09, 0.155)),
      own(new T.MeshBasicMaterial({ side: T.DoubleSide })), 64,
    ));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    colours.forEach((_, i) => {
      const colour = new T.Color(colours[i]);
      for (let k = i; k < 64; k += colours.length) this.mesh.setColorAt(k, colour);
    });
    scene.add(this.mesh);
  }

  burst(now: number, x: number, y: number, z: number, reach: number, count: number) {
    const origin = new T.Vector3(x, y, z);
    for (let i = 0; i < count; i++) {
      this.pieces.push({ origin, at: now, reach, speed: 0.6 + Math.random() * 0.6, angle: i * 2.4 });
    }
    if (this.pieces.length > 64) this.pieces.splice(0, this.pieces.length - 64);
  }

  render(now: number) {
    if (!this.pieces.length) return;
    this.pieces = this.pieces.filter(({ at }) => now - at < 730);
    this.mesh.count = this.pieces.length;
    this.pieces.forEach(({ origin, at, reach, speed, angle }, k) => {
      const p = Math.max(0, (now - at) / 730), distance = reach * p * speed;
      this.paper.position.set(
        origin.x + distance * Math.cos(angle),
        origin.y + distance * 3.7 - reach * 4.5 * p * p,
        origin.z + distance * Math.sin(angle),
      );
      this.paper.rotation.set(angle + p * 11, p * 6, angle + p * 9);
      this.paper.scale.setScalar(reach * Math.min(1, 3 * (1 - p)));
      this.paper.updateMatrix();
      this.mesh.setMatrixAt(k, this.paper.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
