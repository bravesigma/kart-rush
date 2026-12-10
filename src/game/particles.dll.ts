import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { PARTICLE_FRAG, PARTICLE_VERT } from './shaders.dll';

let alive = 0;
let spawned = 0;

export class ParticleLayer {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
  private max: number;
  private cursor = 0;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private s0: Float32Array;
  private s1: Float32Array;
  private a0: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private geo: THREE.BufferGeometry;
  count = 0;

  constructor(max: number, additive: boolean) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: { uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 11 : 10;
  }

  spawn(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number,
    r: number, g: number, b: number,
    grav = 0, a0 = 1, drag = 0,
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    if (this.life[i] <= 0) this.count++;
    spawned++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = r;
    this.col[i * 3 + 1] = g;
    this.col[i * 3 + 2] = b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.a0[i] = a0;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.size[i] = s0;
    this.alpha[i] = a0;
  }

  update(dt: number) {
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.size[i] = 0;
        this.alpha[i] = 0;
        continue;
      }
      n++;
      const t = 1 - this.life[i] / this.maxLife[i];
      const k = this.drag[i] > 0 ? Math.exp(-this.drag[i] * dt) : 1;
      this.vel[i * 3] *= k;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k - this.grav[i] * dt;
      this.vel[i * 3 + 2] *= k;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      this.alpha[i] = this.a0[i] * (1 - t * t);
    }
    this.count = n;
    alive = n;
    const a = this.geo.attributes;
    a.position.needsUpdate = true;
    a.aSize.needsUpdate = true;
    a.aAlpha.needsUpdate = true;
    a.aColor.needsUpdate = true;
  }

  dispose() {
    this.geo.dispose();
    this.material.dispose();
  }
}

function hex(c: number): [number, number, number] {
  return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
}

export class ParticleSystem {
  smokeLayer = new ParticleLayer(1400, false);
  glow = new ParticleLayer(1800, true);
  group = new THREE.Group();

  constructor() {
    this.group.add(this.smokeLayer.points, this.glow.points);
  }

  setViewport(heightPx: number, fovDeg: number) {
    const s = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.smokeLayer.material.uniforms.uScale.value = s;
    this.glow.material.uniforms.uScale.value = s;
  }

  smoke(x: number, y: number, z: number, vx: number, vz: number, color = 0xdddddd, size = 0.9, life = 0.7) {
    const [r, g, b] = hex(color);
    this.smokeLayer.spawn(
      x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4,
      vx * 0.15 + (Math.random() - 0.5) * 1.5, 0.8 + Math.random() * 1.2, vz * 0.15 + (Math.random() - 0.5) * 1.5,
      life * (0.7 + Math.random() * 0.6), size * 0.5, size * 2.4, r, g, b, -0.4, 0.55, 1.5,
    );
  }

  spark(x: number, y: number, z: number, vx: number, vz: number, color: number, size = 0.35) {
    const [r, g, b] = hex(color);
    this.glow.spawn(
      x, y, z,
      vx * 0.2 + (Math.random() - 0.5) * 7, 2 + Math.random() * 4, vz * 0.2 + (Math.random() - 0.5) * 7,
      0.35 + Math.random() * 0.25, size, size * 0.3, r, g, b, 18, 1, 0.5,
    );
  }

  flame(x: number, y: number, z: number, vx: number, vz: number, dirx: number, dirz: number) {
    const sp = 6 + Math.random() * 6;
    const t = Math.random();
    this.glow.spawn(
      x, y, z,
      vx * 0.6 - dirx * sp, (Math.random() - 0.5) * 1.5, vz * 0.6 - dirz * sp,
      0.22 + Math.random() * 0.18, 0.65, 0.12,
      1, 0.55 + t * 0.4, 0.1 + t * 0.2, 0, 0.9, 1,
    );
  }

  burst(x: number, y: number, z: number, n: number, color: number, speed = 8, size = 0.5, life = 0.7, additive = true) {
    const [r, g, b] = hex(color);
    const layer = additive ? this.glow : this.smokeLayer;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = (Math.random() - 0.2) * 1.2;
      const s = speed * (0.4 + Math.random() * 0.8);
      layer.spawn(
        x, y, z, Math.cos(a) * s * (1 - Math.abs(e) * 0.4), e * s + 2, Math.sin(a) * s * (1 - Math.abs(e) * 0.4),
        life * (0.6 + Math.random() * 0.7), size, size * 0.2, r, g, b, 10, 1, 0.8,
      );
    }
  }

  explosion(x: number, z: number, small = false) {
    const n = small ? 14 : 40;
    this.burst(x, 1, z, n, 0xffa020, small ? 9 : 16, small ? 0.9 : 1.6, 0.6);
    this.burst(x, 1, z, Math.floor(n * 0.5), 0xfff0a0, small ? 6 : 11, small ? 0.6 : 1.1, 0.45);
    for (let i = 0; i < (small ? 6 : 16); i++) {
      this.smokeLayer.spawn(
        x + (Math.random() - 0.5) * 2, 0.8, z + (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6,
        1 + Math.random() * 0.8, 1.2, 5, 0.25, 0.25, 0.28, -0.5, 0.7, 1,
      );
    }
  }

  confetti(x: number, y: number, z: number) {
    const cols = [0xff4d4d, 0xffd23f, 0x4dd2ff, 0x7dff6a, 0xff6ad5, 0xffffff];
    for (let i = 0; i < 90; i++) {
      const [r, g, b] = hex(cols[i % cols.length]);
      const a = Math.random() * Math.PI * 2;
      const s = 4 + Math.random() * 10;
      this.smokeLayer.spawn(
        x, y + 1, z, Math.cos(a) * s, 8 + Math.random() * 10, Math.sin(a) * s,
        1.6 + Math.random() * 1.2, 0.45, 0.35, r, g, b, 12, 1, 0.6,
      );
    }
  }

  update(dt: number) {
    this.smokeLayer.update(dt);
    this.glow.update(dt);
  }

  dispose() {
    this.smokeLayer.dispose();
    this.glow.dispose();
  }
}

registerDll({
  name: 'particles.dll',
  version: '2.2.0',
  description: 'GPU point-sprite particles: drift smoke, mini-turbo sparks, flames, confetti.',
  layer: 'render',
  sizeKB: 11,
  exports: ['ParticleSystem', 'ParticleLayer'],
  stats: () => `${alive} live, ${spawned.toLocaleString()} spawned`,
});
