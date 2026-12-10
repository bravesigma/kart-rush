import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { clamp, damp, dampAngle } from './mathx.dll';
import type { Kart } from './types';

let updates = 0;

export class ChaseCamera {
  camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.8, 6000);
  shake = 0;
  private ch = 0;
  private fov = 68;
  private ready = false;
  private orbit = 0;
  private lookV = new THREE.Vector3();
  private dist = 9.3;

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  get currentFov() {
    return this.fov;
  }

  /**
   * @param intro remaining countdown seconds (null once racing)
   * @param orbiting slow cinematic orbit used on the results screen
   */
  update(dt: number, k: Kart, intro: number | null, back: boolean, orbiting: boolean) {
    updates++;
    const sp = Math.abs(k.speed);
    let target = k.heading + k.slip * 0.4;
    let dist = 9.3 + clamp(sp / 60, 0, 1) * 1.3 + (k.boostT > 0 ? 1.6 : 0);
    let height = 3.9;
    if (intro !== null) {
      const u = clamp(intro / 3.6, 0, 1);
      target += u * u * 2.6;
      dist += u * 5;
      height += u * 2.5;
    }
    if (orbiting) {
      this.orbit += dt * 0.5;
      target = k.heading + this.orbit;
      dist = 11;
      height = 4.5;
    } else {
      this.orbit = 0;
    }
    if (back) target += Math.PI;
    if (!this.ready) {
      this.ch = target;
      this.ready = true;
    } else {
      this.ch = dampAngle(this.ch, target, intro !== null || back ? 5 : 7, dt);
    }
    this.dist = damp(this.dist, dist, 4, dt);

    const sh = Math.sin(this.ch);
    const ch = Math.cos(this.ch);
    this.shake = Math.max(0, this.shake - dt * 2.8);
    const s = this.shake * 0.35;
    const cam = this.camera;
    cam.position.set(
      k.x - sh * this.dist + (Math.random() - 0.5) * s,
      height + k.y * 0.5 + (Math.random() - 0.5) * s,
      k.z - ch * this.dist + (Math.random() - 0.5) * s,
    );
    this.lookV.set(k.x + sh * 5, 1.7, k.z + ch * 5);
    if (back) this.lookV.set(k.x - sh * 5, 1.7, k.z - ch * 5);
    cam.lookAt(this.lookV);

    const targetFov = 68 + clamp(sp / 64, 0, 1) * 12 + (k.boostT > 0 ? 12 : 0) + (k.starT > 0 ? 5 : 0);
    const nf = damp(this.fov, targetFov, 4, dt);
    if (Math.abs(nf - this.fov) > 0.01) {
      this.fov = nf;
      cam.fov = nf;
      cam.updateProjectionMatrix();
    }
  }
}

registerDll({
  name: 'camera.dll',
  version: '1.6.0',
  description: 'Chase cam with speed FOV, boost kick, impact shake, intro fly-in and rear view.',
  layer: 'render',
  sizeKB: 4,
  exports: ['ChaseCamera'],
  stats: () => `${updates.toLocaleString()} frames framed`,
});
