import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerDll } from './registry.dll';
import { clamp, damp } from './mathx.dll';
import { buildBoltModel } from './bolt3d.dll';
import { buildRegulatorModel } from './regulator3d.dll';
import { buildBlueCometModel } from './bluecomet3d.dll';
import type { Kart, KartDesign } from './types';

let built = 0;
const PI = Math.PI;

type V3 = [number, number, number];

export interface KartLook {
  color: number;
  accent: number;
  helmet: number;
  suit: number;
  design: KartDesign;
  number: number;
}

export interface KartModel {
  root: THREE.Group;
  lift: THREE.Group;
  shadow: THREE.Mesh;
  frontPivots: THREE.Group[];
  wheels: THREE.Object3D[];
  steering: THREE.Object3D;
  flames: THREE.Mesh[];
  bubble: THREE.Mesh;
  ice: THREE.Mesh;
  auraMats: THREE.MeshStandardMaterial[];
  mats: THREE.Material[];
  decalMats: THREE.Material[];
  ghostOn: boolean;
  scale: number;
  dispose: () => void;
  /** hero models animate extra parts every frame */
  tick?: (k: Kart, time: number, dt: number) => void;
  /** hero models retune reflections for night tracks */
  tune?: (night: boolean) => void;
  info?: { name: string; tris: number; meshes: number };
}

let shadowTex: THREE.CanvasTexture | null = null;
function getShadowTex() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grd.addColorStop(0, 'rgba(0,0,0,0.65)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.3)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

function colorize(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = color.r;
    col[i * 3 + 1] = color.g;
    col[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Collects vertex-coloured primitives; everything is merged into a single mesh at the end. */
class Parts {
  list: THREE.BufferGeometry[] = [];

  private put(geo: THREE.BufferGeometry, c: THREE.Color, p: V3, r?: V3, s?: V3) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(p[0], p[1], p[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)),
      new THREE.Vector3(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1),
    );
    const g = colorize(geo, c);
    g.applyMatrix4(m);
    geo.dispose();
    this.list.push(g);
  }
  box(c: THREE.Color, w: number, h: number, d: number, p: V3, r?: V3, s?: V3) {
    this.put(new THREE.BoxGeometry(w, h, d), c, p, r, s);
  }
  cyl(c: THREE.Color, rt: number, rb: number, h: number, p: V3, r?: V3, seg = 10, s?: V3) {
    this.put(new THREE.CylinderGeometry(rt, rb, h, seg), c, p, r, s);
  }
  sph(c: THREE.Color, rad: number, p: V3, s?: V3, seg = 12) {
    this.put(new THREE.SphereGeometry(rad, seg, Math.max(6, seg - 4)), c, p, undefined, s);
  }
  cone(c: THREE.Color, rad: number, h: number, p: V3, r?: V3, seg = 8, s?: V3) {
    this.put(new THREE.ConeGeometry(rad, h, seg), c, p, r, s);
  }
  tor(c: THREE.Color, R: number, t: number, p: V3, r?: V3, arc = PI * 2, s?: V3) {
    this.put(new THREE.TorusGeometry(R, t, 6, 20, arc), c, p, r, s);
  }
  cap(c: THREE.Color, rad: number, len: number, p: V3, s?: V3) {
    this.put(new THREE.CapsuleGeometry(rad, len, 4, 10), c, p, undefined, s);
  }
  helm(c: THREE.Color, p: V3, r?: V3) {
    this.put(new THREE.SphereGeometry(0.44, 16, 12, 0, PI * 2, 0, PI * 0.6), c, p, r);
  }
  limb(c: THREE.Color, a: V3, b: V3, rad: number) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const len = d.length();
    const mid = A.clone().addScaledVector(d, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const g = colorize(new THREE.CylinderGeometry(rad, rad, len, 8), c);
    g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
    this.list.push(g);
  }
}

interface Pal {
  body: THREE.Color;
  accent: THREE.Color;
  dark: THREE.Color;
  chrome: THREE.Color;
  suit: THREE.Color;
  helmet: THREE.Color;
  skin: THREE.Color;
  glass: THREE.Color;
  glint: THREE.Color;
  white: THREE.Color;
  tire: THREE.Color;
  red: THREE.Color;
  lamp: THREE.Color;
  cyan: THREE.Color;
  amber: THREE.Color;
  pink: THREE.Color;
  ice: THREE.Color;
  green: THREE.Color;
}

function palette(l: KartLook): Pal {
  const C = (h: number) => new THREE.Color(h);
  return {
    body: C(l.color), accent: C(l.accent), dark: C(0x1d1f27), chrome: C(0xc4c9d4), suit: C(l.suit),
    helmet: C(l.helmet), skin: C(0xf1c9a5), glass: C(0x1b3b5e), glint: C(0x9fdcff), white: C(0xf4f4f4),
    tire: C(0x17181c), red: C(0xff2a2a), lamp: C(0xfff3b0), cyan: C(0x38d5ff), amber: C(0xffa31a),
    pink: C(0xff5fb0), ice: C(0xbff6ff), green: C(0x43a047),
  };
}

interface Spec {
  fR: number; fW: number; fx: number; fz: number;
  rR: number; rW: number; rx: number; rz: number;
  wheel: 'slick' | 'knobby' | 'turbine';
  exhaust: V3;
  dy: number;
  dz: number;
  helmet: string;
  shadow: [number, number];
}

type DesignFn = (S: Parts, G: Parts, P: Pal) => Spec;

/* ------------------------------------------------------------------ */
/*  The eight chassis                                                  */
/* ------------------------------------------------------------------ */

const roadster: DesignFn = (S, G, P) => {
  S.box(P.body, 1.7, 0.5, 2.7, [0, 0.62, -0.1]);
  S.cyl(P.body, 0.34, 0.8, 1.4, [0, 0.58, 1.55], [PI / 2, 0, 0], 12);
  S.sph(P.accent, 0.36, [0, 0.58, 2.25]);
  S.box(P.accent, 0.3, 0.03, 2.6, [0, 0.89, 0]);
  S.box(P.dark, 1.4, 0.06, 0.5, [0, 0.3, 2.4]);
  S.box(P.dark, 1.5, 0.12, 0.9, [0, 0.35, 0.9]);
  S.box(P.glass, 1.0, 0.45, 0.06, [0, 1.3, 0.55], [-0.5, 0, 0]);
  S.box(P.accent, 2.1, 0.1, 0.6, [0, 1.58, -1.55]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.42, 0.36, 1.8, [sx * 1.02, 0.5, -0.1]);
    S.box(P.dark, 0.08, 0.08, 0.3, [sx * 0.95, 1.1, 0.4]);
    S.box(P.body, 0.2, 0.14, 0.04, [sx * 1.05, 1.12, 0.55]);
    S.box(P.white, 0.04, 0.34, 0.34, [sx * 0.87, 0.72, 0.3]);
    S.box(P.dark, 0.12, 0.8, 0.12, [sx * 0.6, 1.15, -1.5]);
    S.box(P.body, 0.08, 0.42, 0.7, [sx * 1.05, 1.55, -1.55]);
    S.cyl(P.chrome, 0.16, 0.2, 0.55, [sx * 0.45, 0.58, -1.5], [PI / 2, 0, 0]);
    G.box(P.lamp, 0.28, 0.16, 0.08, [sx * 0.55, 0.7, 1.27]);
    G.box(P.red, 0.4, 0.12, 0.06, [sx * 0.5, 0.7, -1.46]);
  }
  return { fR: 0.46, fW: 0.5, fx: 1.08, fz: 1.15, rR: 0.58, rW: 0.68, rx: 1.12, rz: -1.0, wheel: 'slick', exhaust: [0.45, 0.58, -2.35], dy: 0, dz: 0, helmet: 'visor', shadow: [2.8, 4] };
};

const drifter: DesignFn = (S, G, P) => {
  S.box(P.body, 1.9, 0.34, 3.0, [0, 0.5, -0.1]);
  S.box(P.body, 1.5, 0.18, 1.5, [0, 0.46, 1.8], [0.1, 0, 0]);
  S.cone(P.accent, 0.32, 1.0, [0, 0.45, 2.7], [PI / 2, 0, 0], 6);
  S.box(P.dark, 1.2, 0.05, 0.5, [0, 0.28, 2.55]);
  S.box(P.accent, 2.2, 0.08, 0.5, [0, 1.5, -1.65]);
  S.box(P.body, 2.2, 0.07, 0.38, [0, 1.74, -1.7]);
  S.box(P.dark, 1.5, 0.1, 0.6, [0, 0.34, -1.75], [-0.3, 0, 0]);
  S.box(P.glass, 0.9, 0.3, 0.05, [0, 1.1, 0.45], [-0.6, 0, 0]);
  S.box(P.accent, 0.2, 0.03, 2.9, [0, 0.68, 0]);
  G.box(P.cyan, 1.5, 0.04, 2.6, [0, 0.2, -0.1]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.12, 0.18, 2.6, [sx * 1.0, 0.36, -0.1]);
    S.box(P.accent, 0.7, 0.05, 0.35, [sx * 0.95, 0.44, 2.1], [0, sx * 0.3, 0]);
    S.box(P.dark, 0.5, 0.03, 0.7, [sx * 0.4, 0.68, 0.9]);
    S.box(P.dark, 0.1, 0.75, 0.1, [sx * 0.6, 1.1, -1.55]);
    S.box(P.dark, 0.08, 0.6, 0.85, [sx * 1.1, 1.58, -1.65]);
    S.cyl(P.chrome, 0.14, 0.18, 0.4, [sx * 0.5, 0.5, -1.75], [PI / 2, 0, 0]);
    G.box(P.lamp, 0.5, 0.06, 0.14, [sx * 0.6, 0.58, 1.46]);
    G.box(P.red, 0.6, 0.07, 0.06, [sx * 0.5, 0.7, -1.61]);
  }
  return { fR: 0.44, fW: 0.46, fx: 1.12, fz: 1.35, rR: 0.56, rW: 0.74, rx: 1.15, rz: -1.05, wheel: 'slick', exhaust: [0.5, 0.5, -2.3], dy: -0.18, dz: -0.1, helmet: 'crest', shadow: [3, 4.4] };
};

const dragster: DesignFn = (S, G, P) => {
  S.cyl(P.body, 0.38, 0.5, 4.4, [0, 0.75, 0.2], [PI / 2, 0, 0], 14);
  S.cone(P.accent, 0.38, 0.9, [0, 0.75, 2.85], [PI / 2, 0, 0], 14);
  S.box(P.dark, 0.9, 0.4, 1.0, [0, 0.95, -0.9]);
  S.box(P.accent, 1.7, 0.05, 0.4, [0, 0.42, 2.5]);
  S.box(P.dark, 1.4, 0.08, 0.08, [0, 0.35, 1.7]);
  S.box(P.dark, 2.4, 0.12, 0.12, [0, 0.85, -1.4]);
  S.box(P.chrome, 0.9, 0.5, 0.8, [0, 1.0, -1.75]);
  S.box(P.dark, 0.6, 0.25, 0.5, [0, 1.45, -1.5], [-0.3, 0, 0]);
  for (const x of [-0.45, -0.15, 0.15, 0.45]) S.cyl(P.chrome, 0.07, 0.1, 0.6, [x, 1.45, -2.05], [-0.5, 0, 0]);
  S.box(P.accent, 0.06, 0.9, 1.0, [0, 1.35, -2.1], [0.25, 0, 0]);
  S.cyl(P.dark, 0.22, 0.22, 0.5, [0, 0.9, -2.45], [PI / 2, 0, 0]);
  G.sph(P.lamp, 0.1, [0, 0.78, 2.2]);
  G.box(P.amber, 0.9, 0.04, 3.4, [0, 0.15, 0.1]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.05, 0.2, 0.45, [sx * 0.85, 0.5, 2.5]);
    S.box(P.accent, 0.04, 0.1, 0.55, [sx * 0.44, 0.8, 1.5], [0.6, 0, 0]);
    S.box(P.accent, 0.04, 0.1, 0.55, [sx * 0.44, 0.78, 1.0], [-0.6, 0, 0]);
    S.box(P.accent, 0.04, 0.1, 0.55, [sx * 0.46, 0.76, 0.5], [0.6, 0, 0]);
    G.box(P.red, 0.3, 0.1, 0.06, [sx * 0.4, 0.8, -2.2]);
  }
  return { fR: 0.35, fW: 0.28, fx: 0.78, fz: 1.7, rR: 0.85, rW: 0.95, rx: 1.3, rz: -1.4, wheel: 'slick', exhaust: [0.45, 1.2, -2.4], dy: -0.1, dz: -0.75, helmet: 'antenna', shadow: [3.2, 5.6] };
};

const buggy: DesignFn = (S, G, P) => {
  S.sph(P.body, 1.0, [0, 0.7, -0.1], [1.05, 0.55, 1.4], 20);
  S.sph(P.accent, 0.6, [0, 0.5, 1.55], [1.1, 0.7, 0.9]);
  S.box(P.glass, 0.9, 0.4, 0.05, [0, 1.45, 0.5], [-0.6, 0, 0]);
  S.sph(P.white, 0.35, [0, 0.8, -1.8]);
  S.cyl(P.dark, 0.03, 0.03, 1.0, [0.5, 1.6, -1.3], [0.2, 0, -0.15]);
  G.sph(P.pink, 0.12, [0.56, 2.1, -1.35]);
  G.box(P.pink, 1.3, 0.04, 2.0, [0, 0.2, 0]);
  for (const sx of [-1, 1]) {
    S.sph(P.accent, 0.42, [sx * 1.0, 0.55, 0.0], [0.8, 0.8, 1.2]);
    S.box(P.dark, 0.5, 0.025, 0.025, [sx * 0.75, 0.78, 1.95], [0, 0, sx * 0.15]);
    S.box(P.dark, 0.5, 0.025, 0.025, [sx * 0.75, 0.7, 1.95], [0, 0, -sx * 0.15]);
    G.sph(P.lamp, 0.2, [sx * 0.55, 0.85, 1.35]);
    G.sph(P.red, 0.12, [sx * 0.5, 0.8, -1.55]);
  }
  return { fR: 0.55, fW: 0.55, fx: 1.15, fz: 1.05, rR: 0.62, rW: 0.6, rx: 1.15, rz: -0.95, wheel: 'slick', exhaust: [0.4, 0.7, -2.1], dy: 0.3, dz: 0, helmet: 'ears', shadow: [3, 4.4] };
};

const monster: DesignFn = (S, G, P) => {
  S.box(P.body, 2.0, 0.6, 2.9, [0, 1.1, -0.1]);
  S.box(P.body, 1.6, 0.35, 1.4, [0, 1.5, 1.2], [0.08, 0, 0]);
  S.box(P.dark, 1.7, 0.1, 0.1, [0, 1.0, 2.15]);
  S.box(P.chrome, 1.8, 0.4, 0.12, [0, 0.85, 2.1]);
  S.box(P.dark, 0.8, 0.25, 0.06, [0, 1.15, 1.62]);
  for (const x of [-0.7, -0.35, 0, 0.35, 0.7]) S.cyl(P.dark, 0.06, 0.06, 0.7, [x, 1.0, 2.15]);
  S.cyl(P.dark, 0.07, 0.07, 1.7, [0, 2.95, -0.9], [0, 0, PI / 2]);
  S.cyl(P.dark, 0.07, 0.07, 1.7, [0, 2.95, 0.3], [0, 0, PI / 2]);
  G.box(P.lamp, 1.5, 0.14, 0.14, [0, 3.05, 0.45]);
  G.box(P.accent, 1.7, 0.05, 2.6, [0, 0.75, -0.1]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.5, 0.15, 1.0, [sx * 1.1, 1.6, 1.1]);
    S.box(P.accent, 0.5, 0.15, 1.0, [sx * 1.2, 1.65, -1.0]);
    S.cyl(P.dark, 0.07, 0.07, 1.5, [sx * 0.85, 2.2, -0.9]);
    S.cyl(P.dark, 0.07, 0.07, 1.5, [sx * 0.85, 2.2, 0.3]);
    S.cyl(P.dark, 0.07, 0.07, 1.2, [sx * 0.85, 2.95, -0.3], [PI / 2, 0, 0]);
    S.cyl(P.chrome, 0.12, 0.12, 1.6, [sx * 0.55, 2.3, -1.6]);
    S.cone(P.chrome, 0.12, 0.4, [sx * 1.2, 1.95, -1.0]);
    S.cone(P.chrome, 0.12, 0.4, [sx * 1.1, 1.9, 1.2]);
    G.box(P.red, 0.4, 0.14, 0.06, [sx * 0.7, 1.2, -1.56]);
    G.sph(P.lamp, 0.14, [sx * 0.7, 1.3, 1.8]);
  }
  return { fR: 0.8, fW: 0.8, fx: 1.38, fz: 1.25, rR: 0.85, rW: 0.85, rx: 1.4, rz: -1.0, wheel: 'knobby', exhaust: [0.55, 1.6, -2.4], dy: 0.45, dz: -0.2, helmet: 'mohawk', shadow: [3.6, 4.4] };
};

const hotrod: DesignFn = (S, G, P) => {
  S.box(P.body, 1.5, 0.5, 2.2, [0, 0.65, -0.3]);
  S.box(P.body, 1.3, 0.45, 1.8, [0, 0.7, 1.3]);
  S.tor(P.chrome, 0.4, 0.07, [0, 0.7, 2.22]);
  S.cyl(P.dark, 0.36, 0.36, 0.1, [0, 0.7, 2.2], [PI / 2, 0, 0]);
  S.box(P.chrome, 0.7, 0.35, 0.7, [0, 1.1, 1.3]);
  S.box(P.dark, 0.5, 0.3, 0.4, [0, 1.45, 1.5], [-0.3, 0, 0]);
  S.tor(P.chrome, 0.5, 0.05, [0, 1.5, -0.95], [0, 0, 0], PI);
  S.box(P.accent, 1.4, 0.08, 0.4, [0, 1.0, -1.5]);
  G.box(P.amber, 1.3, 0.04, 2.6, [0, 0.2, 0.1]);
  for (const sx of [-1, 1]) {
    S.cyl(P.chrome, 0.05, 0.05, 0.9, [sx * 0.5, 1.05, -0.95]);
    S.cyl(P.chrome, 0.06, 0.08, 0.3, [sx * 0.2, 1.35, 1.2]);
    S.cyl(P.chrome, 0.09, 0.09, 2.0, [sx * 0.95, 0.38, 0.0], [PI / 2, 0, 0]);
    S.box(P.accent, 0.8, 0.1, 1.2, [sx * 1.15, 1.2, -1.0]);
    S.sph(P.chrome, 0.2, [sx * 0.5, 0.95, 1.9]);
    G.sph(P.lamp, 0.13, [sx * 0.5, 0.95, 2.05]);
    G.box(P.red, 0.4, 0.12, 0.06, [sx * 0.5, 0.8, -1.42]);
    for (let i = 0; i < 3; i++) S.cone(P.accent, 0.14, 0.55, [sx * 0.76, 0.75, 1.9 - i * 0.6], [-PI / 2, 0, 0]);
  }
  return { fR: 0.4, fW: 0.3, fx: 1.0, fz: 1.9, rR: 0.66, rW: 0.85, rx: 1.2, rz: -1.0, wheel: 'slick', exhaust: [0.95, 0.38, -2.05], dy: 0, dz: -0.2, helmet: 'goggles', shadow: [3, 4.6] };
};

const dune: DesignFn = (S, G, P) => {
  S.box(P.dark, 1.5, 0.15, 2.6, [0, 0.55, -0.1]);
  S.box(P.body, 1.2, 0.35, 1.0, [0, 0.75, 1.5], [0.1, 0, 0]);
  S.sph(P.accent, 0.3, [0, 0.65, 2.1]);
  S.box(P.dark, 1.0, 0.6, 0.7, [0, 0.95, -1.55]);
  S.tor(P.dark, 0.45, 0.2, [0, 1.1, -2.15]);
  S.cyl(P.accent, 0.2, 0.2, 0.1, [0, 1.1, -2.15], [PI / 2, 0, 0]);
  S.cyl(P.dark, 0.03, 0.03, 1.4, [-0.8, 2.4, -1.1]);
  S.sph(P.accent, 0.35, [-0.8, 3.1, -1.1], [0.15, 1, 0.6]);
  S.cyl(P.accent, 0.06, 0.06, 1.7, [0, 2.05, -1.1], [0, 0, PI / 2]);
  G.box(P.lamp, 1.0, 0.1, 0.1, [0, 1.45, 0.62]);
  G.box(P.accent, 1.4, 0.04, 2.4, [0, 0.3, -0.1]);
  for (const sx of [-1, 1]) {
    S.limb(P.accent, [sx * 0.8, 2.05, -1.1], [sx * 0.8, 1.4, 0.6], 0.06);
    S.limb(P.accent, [sx * 0.8, 0.6, 1.0], [sx * 0.8, 1.4, 0.6], 0.06);
    S.cyl(P.accent, 0.06, 0.06, 1.5, [sx * 0.8, 1.3, -1.1]);
    S.cyl(P.accent, 0.06, 0.06, 2.6, [sx * 0.8, 0.7, -0.1], [PI / 2, 0, 0]);
    S.box(P.body, 0.55, 0.1, 1.2, [sx * 1.25, 1.35, 1.05]);
    S.box(P.body, 0.55, 0.1, 1.2, [sx * 1.3, 1.4, -1.0]);
    S.cyl(P.chrome, 0.1, 0.12, 0.7, [sx * 0.3, 1.4, -1.65], [0.4, 0, 0]);
    G.box(P.red, 0.4, 0.1, 0.06, [sx * 0.5, 0.75, -1.45]);
  }
  return { fR: 0.6, fW: 0.6, fx: 1.15, fz: 1.1, rR: 0.66, rW: 0.7, rx: 1.2, rz: -1.0, wheel: 'knobby', exhaust: [0.3, 0.9, -2.5], dy: -0.05, dz: 0, helmet: 'leaf', shadow: [3, 4.8] };
};

const hover: DesignFn = (S, G, P) => {
  S.sph(P.body, 1.0, [0, 0.75, -0.1], [0.9, 0.5, 1.7], 20);
  S.box(P.glass, 0.9, 0.4, 0.05, [0, 1.3, 0.6], [-0.6, 0, 0]);
  S.cone(P.ice, 0.22, 0.9, [0, 0.75, 2.2], [PI / 2, 0, 0], 6);
  S.cone(P.ice, 0.14, 0.6, [-0.3, 0.7, 1.9], [PI / 2, 0, 0], 6);
  S.cone(P.ice, 0.14, 0.6, [0.3, 0.7, 1.9], [PI / 2, 0, 0], 6);
  G.box(P.cyan, 1.8, 0.05, 3.2, [0, 0.18, 0]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.1, 0.5, 1.4, [sx * 1.0, 0.95, -0.7], [0, sx * 0.15, sx * 0.3]);
    S.cone(P.ice, 0.18, 0.6, [sx * 1.1, 1.4, -1.1], [0, 0, -sx * 0.25], 6);
    S.cyl(P.chrome, 0.28, 0.34, 0.5, [sx * 0.5, 0.7, -1.9], [PI / 2, 0, 0]);
    G.cyl(P.cyan, 0.2, 0.2, 0.1, [sx * 0.5, 0.7, -2.17], [PI / 2, 0, 0]);
    G.box(P.lamp, 0.4, 0.05, 0.1, [sx * 0.4, 0.75, 1.9]);
    G.box(P.cyan, 0.06, 0.06, 2.4, [sx * 0.95, 0.5, -0.1]);
  }
  return { fR: 0.42, fW: 0.22, fx: 1.0, fz: 1.3, rR: 0.52, rW: 0.26, rx: 1.05, rz: -0.9, wheel: 'turbine', exhaust: [0.5, 0.7, -2.4], dy: -0.05, dz: 0, helmet: 'ice', shadow: [3, 4.6] };
};


const loco: DesignFn = (S, G, P) => {
  S.box(P.body, 1.7, 1.0, 2.6, [0, 1.0, -0.2]);
  S.box(P.dark, 1.5, 0.7, 1.0, [0, 1.75, -0.9]); // cab
  S.box(P.glass, 1.2, 0.4, 0.05, [0, 1.85, -0.36], [-0.2, 0, 0]);
  S.cyl(P.body, 0.5, 0.55, 2.4, [0, 1.3, 1.0], [PI / 2, 0, 0], 14); // boiler
  S.cone(P.accent, 0.5, 0.6, [0, 1.3, 2.35], [PI / 2, 0, 0], 14);
  S.cyl(P.chrome, 0.3, 0.34, 0.7, [0, 1.95, 1.9]); // chimney
  S.cyl(P.accent, 0.36, 0.36, 0.14, [0, 2.34, 1.9]);
  S.sph(P.chrome, 0.3, [0, 1.3, 0.0]); // dome
  S.box(P.accent, 1.8, 0.14, 0.14, [0, 0.5, 2.35]); // cowcatcher bar
  for (let i = 0; i < 5; i++) S.box(P.accent, 0.1, 0.5, 0.08, [(i - 2) * 0.34, 0.55, 2.3], [0.5, 0, 0]);
  S.box(P.dark, 1.9, 0.1, 0.1, [0, 2.5, -0.9]); // whistle pipe
  S.cyl(P.chrome, 0.07, 0.07, 1.8, [0, 2.5, -0.9], [0, 0, PI / 2]);
  G.box(P.lamp, 0.5, 0.4, 0.1, [0, 1.5, 2.5]);
  G.box(P.amber, 1.6, 0.05, 2.4, [0, 0.42, -0.2]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.08, 0.1, 2.4, [sx * 0.88, 1.4, -0.2]);
    S.cyl(P.chrome, 0.09, 0.09, 1.7, [sx * 0.98, 0.7, -0.2], [PI / 2, 0, 0]); // side rod
    for (const z of [-1.0, 0.2, 1.4]) S.cyl(P.chrome, 0.12, 0.12, 0.24, [sx * 1.0, 0.7, z], [0, 0, PI / 2]);
    G.box(P.red, 0.3, 0.1, 0.06, [sx * 0.6, 1.0, -1.56]);
  }
  return { fR: 0.5, fW: 0.4, fx: 1.0, fz: 1.5, rR: 0.7, rW: 0.5, rx: 1.0, rz: -1.1, wheel: 'turbine', exhaust: [0.3, 2.2, 1.9], dy: 0.1, dz: -0.5, helmet: 'antenna', shadow: [3, 4.6] };
};

const trolley: DesignFn = (S, G, P) => {
  S.box(P.chrome, 1.5, 0.9, 2.2, [0, 1.15, -0.1]); // basket
  for (let i = 0; i < 6; i++) {
    S.cyl(P.chrome, 0.03, 0.03, 2.2, [(i - 2.5) * 0.26, 1.6, -0.1], [PI / 2, 0, 0], 6);
    S.cyl(P.chrome, 0.03, 0.03, 1.5, [0, 1.15 + (i - 2.5) * 0.0, -0.1], [0, 0, PI / 2], 6);
  }
  for (const sx of [-1, 1]) S.cyl(P.chrome, 0.035, 0.035, 1.0, [sx * 0.75, 1.75, -1.15], [0.35, 0, 0], 6);
  S.cyl(P.accent, 0.06, 0.06, 1.5, [0, 2.2, -1.4], [0, 0, PI / 2]); // handle
  for (const sx of [-1, 1]) S.cyl(P.dark, 0.05, 0.05, 0.7, [sx * 0.7, 1.9, -1.3], [0.4, 0, 0], 6);
  S.box(P.accent, 1.6, 0.06, 0.4, [0, 1.66, 0.9]); // child seat flap
  S.box(P.white, 1.3, 0.5, 0.06, [0, 0.9, 1.1]); // front panel
  S.box(P.red, 0.5, 0.24, 0.05, [0, 0.9, 1.14]);
  G.sph(P.red, 0.1, [-0.6, 1.7, 1.05]);
  G.sph(P.red, 0.1, [0.6, 1.7, 1.05]);
  for (const sx of [-1, 1]) {
    S.cyl(P.chrome, 0.05, 0.05, 1.4, [sx * 0.8, 0.7, -0.1], [PI / 2, 0, 0], 6);
    G.box(P.accent, 0.06, 0.5, 1.9, [sx * 0.78, 1.0, -0.1]);
  }
  S.sph(P.accent, 0.3, [0.3, 1.5, -0.6]); // groceries
  S.box(P.green, 0.3, 0.4, 0.3, [-0.3, 1.55, -0.5]);
  return { fR: 0.34, fW: 0.2, fx: 0.75, fz: 1.05, rR: 0.34, rW: 0.2, rx: 0.75, rz: -1.05, wheel: 'turbine', exhaust: [0.4, 0.6, -1.7], dy: 0.35, dz: -0.1, helmet: 'ears', shadow: [2.4, 3.6] };
};

const forklift: DesignFn = (S, G, P) => {
  S.box(P.body, 1.6, 0.9, 2.2, [0, 0.9, -0.5]);
  S.box(P.dark, 1.4, 0.5, 1.0, [0, 1.5, -0.8]);
  S.box(P.accent, 1.5, 0.08, 1.1, [0, 2.9, -0.9]); // roof
  for (const sx of [-1, 1]) S.cyl(P.accent, 0.06, 0.06, 1.6, [sx * 0.7, 2.2, -0.9]);
  S.box(P.accent, 0.14, 2.4, 0.16, [-0.55, 1.4, 1.35]); // mast rails
  S.box(P.accent, 0.14, 2.4, 0.16, [0.55, 1.4, 1.35]);
  S.box(P.dark, 1.4, 0.2, 0.14, [0, 2.5, 1.35]);
  for (const sx of [-1, 1]) {
    S.box(P.chrome, 0.18, 0.08, 1.5, [sx * 0.3, 0.4, 2.1]); // forks
    S.box(P.chrome, 0.18, 0.5, 0.1, [sx * 0.3, 0.6, 1.45]);
  }
  S.box(P.white, 1.0, 0.5, 0.7, [0, 0.85, 2.3]); // pallet crate
  S.box(P.accent, 1.05, 0.1, 0.75, [0, 0.55, 2.3]);
  S.cyl(P.dark, 0.4, 0.4, 0.16, [0, 1.0, -1.6], [PI / 2, 0, 0]); // counterweight
  G.box(P.lamp, 0.7, 0.12, 0.1, [0, 1.7, -0.25]);
  G.sph(P.red, 0.12, [-0.6, 2.95, -0.9]);
  G.sph(P.red, 0.12, [0.6, 2.95, -0.9]);
  for (const sx of [-1, 1]) {
    S.box(P.dark, 0.5, 0.1, 1.4, [sx * 0.95, 1.3, -0.6]);
    G.box(P.amber, 0.4, 0.05, 0.9, [sx * 0.95, 1.36, -0.6]);
  }
  return { fR: 0.55, fW: 0.45, fx: 0.95, fz: 0.9, rR: 0.5, rW: 0.5, rx: 1.0, rz: -1.3, wheel: 'knobby', exhaust: [0.5, 1.1, -1.9], dy: 0.1, dz: -0.5, helmet: 'goggles', shadow: [3, 4.4] };
};

const lander: DesignFn = (S, G, P) => {
  S.cyl(P.body, 1.0, 1.1, 0.5, [0, 0.85, 0], undefined, 16);
  S.cyl(P.accent, 0.85, 0.9, 0.35, [0, 1.2, 0], undefined, 16);
  S.box(P.glass, 0.9, 0.35, 0.06, [0, 1.35, 0.62], [-0.5, 0, 0]);
  S.box(P.glass, 0.9, 0.35, 0.06, [0, 1.35, -0.62], [0.5, 0, 0]);
  S.cone(P.white, 0.4, 0.9, [0, 1.6, 0]); // docking cone
  S.cyl(P.chrome, 0.16, 0.16, 0.7, [0.5, 1.5, 0.2], [0, 0, 0.4]);
  S.sph(P.red, 0.1, [0.62, 1.85, 0.2]);
  G.cyl(P.cyan, 0.9, 0.9, 0.1, [0, 0.6, 0], undefined, 18); // under glow
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + 0.78;
    const lx = Math.cos(a) * 1.15;
    const lz = Math.sin(a) * 1.15;
    S.limb(P.accent, [lx * 0.55, 1.0, lz * 0.55], [lx, 0.3, lz], 0.07);
    S.cyl(P.chrome, 0.28, 0.3, 0.12, [lx, 0.12, lz]); // foot pad
    G.sph(P.cyan, 0.09, [lx, 1.05, lz]);
  }
  G.box(P.lamp, 0.6, 0.08, 0.08, [0, 1.3, 0.95]);
  for (const sx of [-1, 1]) S.box(P.accent, 0.1, 0.6, 1.2, [sx * 1.0, 0.9, -0.1], [0, 0, sx * 0.2]);
  return { fR: 0.4, fW: 0.24, fx: 1.0, fz: 1.1, rR: 0.44, rW: 0.26, rx: 1.0, rz: -1.0, wheel: 'turbine', exhaust: [0.4, 0.7, -1.7], dy: 0.05, dz: 0, helmet: 'ice', shadow: [3, 3.8] };
};

const kettle: DesignFn = (S, G, P) => {
  S.sph(P.body, 1.05, [0, 1.0, -0.1], [1, 0.95, 1.05], 20); // kettle body
  S.cyl(P.dark, 0.5, 0.55, 0.3, [0, 1.95, -0.1]); // lid rim
  S.sph(P.accent, 0.4, [0, 2.15, -0.1]); // lid knob
  S.cyl(P.chrome, 0.24, 0.3, 0.9, [0.75, 1.7, 0.35], [0, 0, -0.5]); // spout
  S.cyl(P.chrome, 0.16, 0.16, 1.4, [0, 2.5, -0.9], [0.4, 0, 0]); // whistle pipe
  S.sph(P.accent, 0.16, [0, 3.0, -1.2]);
  S.tor(P.chrome, 0.9, 0.07, [0, 1.0, -0.1], [0, 0, 0]); // handle
  S.box(P.accent, 1.5, 0.1, 0.3, [0, 0.45, 1.5]); // front rail
  G.box(P.lamp, 0.4, 0.3, 0.1, [0, 1.3, 1.0]);
  G.box(P.amber, 1.3, 0.05, 1.8, [0, 0.42, -0.1]);
  for (const sx of [-1, 1]) {
    S.box(P.accent, 0.1, 0.5, 1.6, [sx * 1.0, 0.85, -0.1]);
    S.cyl(P.chrome, 0.1, 0.1, 1.5, [sx * 1.05, 0.5, -0.1], [PI / 2, 0, 0]);
    G.box(P.red, 0.3, 0.1, 0.06, [sx * 0.5, 1.0, -1.15]);
  }
  return { fR: 0.45, fW: 0.35, fx: 1.0, fz: 1.2, rR: 0.5, rW: 0.4, rx: 1.0, rz: -1.0, wheel: 'turbine', exhaust: [0, 3.1, -1.25], dy: 0.15, dz: -0.1, helmet: 'mohawk', shadow: [3, 4] };
};

const beetle: DesignFn = (S, G, P) => {
  S.sph(P.body, 1.15, [0, 0.85, -0.2], [1, 0.7, 1.35], 20);
  S.sph(P.accent, 0.75, [0, 0.75, 1.35], [1.1, 0.8, 0.9]);
  S.box(P.glass, 0.95, 0.42, 0.06, [0, 1.5, 0.55], [-0.55, 0, 0]);
  S.box(P.glass, 0.8, 0.3, 0.06, [0, 1.45, -0.85], [0.5, 0, 0]);
  S.tor(P.chrome, 1.05, 0.06, [0, 0.85, -0.2], [0, 0, 0]); // chrome ring
  S.cyl(P.chrome, 0.1, 0.1, 0.5, [-0.5, 1.75, 1.5], [0.5, 0, 0.2]); // antenna
  S.cyl(P.chrome, 0.1, 0.1, 0.5, [0.5, 1.75, 1.5], [0.5, 0, -0.2]);
  G.sph(P.red, 0.1, [-0.56, 1.95, 1.66]);
  G.sph(P.red, 0.1, [0.56, 1.95, 1.66]);
  S.box(P.accent, 1.5, 0.08, 0.5, [0, 1.3, -1.6]); // wing spoiler
  for (const sx of [-1, 1]) {
    S.box(P.dark, 0.4, 0.3, 0.5, [sx * 0.8, 0.5, 1.5]); // fender arch
    G.sph(P.lamp, 0.2, [sx * 0.55, 1.0, 1.9]);
    G.box(P.red, 0.4, 0.14, 0.06, [sx * 0.5, 1.0, -1.55]);
    S.box(P.accent, 0.06, 0.1, 2.2, [sx * 1.02, 0.7, -0.2]);
  }
  G.box(P.white, 1.2, 0.05, 2.0, [0, 0.3, -0.2]);
  return { fR: 0.5, fW: 0.42, fx: 1.05, fz: 1.2, rR: 0.56, rW: 0.5, rx: 1.1, rz: -1.05, wheel: 'knobby', exhaust: [0.4, 0.7, -2.0], dy: 0, dz: 0, helmet: 'leaf', shadow: [3.1, 4.2] };
};

const DESIGNS: Record<KartDesign, DesignFn> = { roadster, drifter, dragster, buggy, monster, hotrod, dune, hover, loco, trolley, forklift, lander, kettle, beetle, voltstreak: dragster, regulator: roadster, bluecomet: drifter };


/* ------------------------------------------------------------------ */
/*  Shared detail: cockpit, plates, mirrors, sponsor livery            */
/* ------------------------------------------------------------------ */

function numberPlateTexture(n: number, fg: string, bg: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = fg;
  g.lineWidth = 10;
  g.strokeRect(6, 6, 244, 116);
  g.fillStyle = fg;
  g.font = '900 96px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n).padStart(2, '0'), 128, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function sponsorTexture(name: string, c1: number, c2: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, '#' + c1.toString(16).padStart(6, '0'));
  gr.addColorStop(1, '#' + c2.toString(16).padStart(6, '0'));
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#ffffff';
  g.font = '900 34px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SPONSORS = ['NITRO COLA', 'TURBO TYRES', 'RUSH OIL', 'BOOST ENERGY', 'DRIFT KING', 'KARTWORKS'];

/** Mirrors, dash, gauges, harness, legs, seat bolsters — added to every kart. */
function cockpit(S: Parts, G: Parts, P: Pal, dy: number, dz: number) {
  // seat bolsters
  for (const sx of [-1, 1]) {
    S.box(P.dark, 0.16, 0.5, 0.8, [sx * 0.45, 1.05 + dy, -0.55 + dz], [0, 0, sx * 0.12]);
  }
  // dashboard binnacle + gauges
  S.box(P.dark, 0.85, 0.3, 0.14, [0, 1.18 + dy, 0.5 + dz], [-0.35, 0, 0]);
  for (const gx of [-0.22, 0, 0.22]) {
    S.cyl(P.chrome, 0.1, 0.1, 0.04, [gx, 1.2 + dy, 0.56 + dz], [1.2, 0, 0], 10);
    G.sph(gx === 0 ? P.red : P.lamp, 0.03, [gx, 1.21 + dy, 0.58 + dz]);
  }
  // harness straps
  for (const sx of [-1, 1]) S.box(P.red, 0.1, 0.03, 0.5, [sx * 0.16, 1.42 + dy, -0.28 + dz], [-0.5, 0, sx * 0.12]);
  // driver legs + boots
  for (const sx of [-1, 1]) {
    S.limb(P.suit, [sx * 0.2, 1.1 + dy, -0.35 + dz], [sx * 0.26, 0.78 + dy, 0.42 + dz], 0.11);
    S.box(P.dark, 0.2, 0.12, 0.3, [sx * 0.27, 0.74 + dy, 0.52 + dz]);
  }
  // mirrors on stalks
  for (const sx of [-1, 1]) {
    S.cyl(P.chrome, 0.03, 0.03, 0.42, [sx * 0.78, 1.5 + dy, 0.42 + dz], [0, 0, sx * 0.5], 6);
    S.box(P.dark, 0.1, 0.16, 0.05, [sx * 0.94, 1.66 + dy, 0.42 + dz]);
    G.box(P.glint, 0.07, 0.12, 0.02, [sx * 0.96, 1.66 + dy, 0.45 + dz]);
  }
  // side number plate + sponsor stripe (both sides)
  for (const sx of [-1, 1]) {
    S.box(P.white, 0.03, 0.34, 0.5, [sx * 0.88, 0.98 + dy, 0.05 + dz]);
    S.box(P.accent, 0.035, 0.08, 1.5, [sx * 0.87, 0.72 + dy, -0.15 + dz]);
    S.box(P.dark, 0.04, 0.06, 0.9, [sx * 0.86, 1.24 + dy, -0.3 + dz]);
  }
  // rear number plate
  S.box(P.white, 0.44, 0.24, 0.03, [0, 0.86 + dy, -1.62 + dz]);
  // fuel filler + cap
  S.cyl(P.chrome, 0.1, 0.1, 0.08, [0.55, 0.92 + dy, -0.1 + dz]);
  // brake ducts
  for (const sx of [-1, 1]) S.box(P.dark, 0.18, 0.1, 0.06, [sx * 0.7, 0.55 + dy, 1.0 + dz]);
}

/* ------------------------------------------------------------------ */
/*  Driver + wheels                                                    */
/* ------------------------------------------------------------------ */

function driver(S: Parts, G: Parts, P: Pal, style: string, dy: number, dz: number) {
  S.box(P.dark, 1.1, 0.95, 0.3, [0, 1.15 + dy, -0.95 + dz]);
  S.cap(P.suit, 0.32, 0.4, [0, 1.3 + dy, -0.4 + dz], [1.1, 1, 0.9]);
  S.sph(P.skin, 0.36, [0, 1.88 + dy, -0.3 + dz], undefined, 14);
  const hy = 1.93 + dy;
  const hz = -0.3 + dz;
  S.helm(P.helmet, [0, hy, hz], [-0.12, 0, 0]);
  const visor = () => {
    S.box(P.glass, 0.58, 0.16, 0.12, [0, 1.86 + dy, 0.1 + dz]);
    G.box(P.glint, 0.34, 0.03, 0.02, [0, 1.92 + dy, 0.165 + dz]);
  };
  switch (style) {
    case 'goggles':
      S.tor(P.dark, 0.41, 0.035, [0, 1.9 + dy, hz], [PI / 2, 0, 0]);
      for (const sx of [-1, 1]) {
        S.sph(P.chrome, 0.15, [sx * 0.17, 1.9 + dy, 0.1 + dz]);
        G.sph(P.lamp, 0.1, [sx * 0.17, 1.9 + dy, 0.2 + dz]);
      }
      break;
    case 'ears':
      visor();
      for (const sx of [-1, 1]) {
        S.sph(P.helmet, 0.17, [sx * 0.32, 2.27 + dy, hz]);
        S.sph(P.accent, 0.1, [sx * 0.32, 2.27 + dy, hz + 0.1]);
      }
      break;
    case 'mohawk':
      visor();
      for (let i = 0; i < 5; i++) S.box(P.accent, 0.08, 0.3 - Math.abs(i - 2) * 0.06, 0.16, [0, 2.45 + dy, hz + (i - 2) * 0.2]);
      break;
    case 'leaf':
      visor();
      S.cone(P.accent, 0.11, 0.65, [-0.08, 2.55 + dy, hz], [0, 0, 0.5], 6);
      S.cone(P.accent, 0.11, 0.55, [0.1, 2.5 + dy, hz], [0, 0, -0.6], 6);
      break;
    case 'antenna':
      visor();
      S.cyl(P.dark, 0.025, 0.025, 0.6, [0.2, 2.6 + dy, hz - 0.1]);
      G.sph(P.red, 0.07, [0.2, 2.92 + dy, hz - 0.1]);
      break;
    case 'crest':
      visor();
      S.box(P.accent, 0.06, 0.3, 0.95, [0, 2.42 + dy, hz - 0.15], [0.2, 0, 0]);
      break;
    case 'ice':
      visor();
      S.cone(P.ice, 0.12, 0.5, [0, 2.5 + dy, hz], undefined, 6);
      S.cone(P.ice, 0.09, 0.35, [-0.2, 2.42 + dy, hz], [0, 0, 0.5], 6);
      S.cone(P.ice, 0.09, 0.35, [0.2, 2.42 + dy, hz], [0, 0, -0.5], 6);
      break;
    default:
      visor();
      S.tor(P.accent, 0.445, 0.035, [0, hy, hz], [-0.12, PI / 2, 0], PI);
  }
  for (const sx of [-1, 1]) {
    S.limb(P.suit, [sx * 0.42, 1.5 + dy, -0.4 + dz], [sx * 0.25, 1.2 + dy, 0.35 + dz], 0.09);
    S.sph(P.skin, 0.1, [sx * 0.25, 1.2 + dy, 0.36 + dz], undefined, 8);
  }
}

function wheelGeo(P: Pal, r: number, w: number, style: Spec['wheel']): THREE.BufferGeometry {
  const W = new Parts();
  W.cyl(P.tire, r, r, w, [0, 0, 0], [0, 0, PI / 2], 22);
  if (style === 'turbine') {
    W.cyl(P.accent, r * 0.72, r * 0.72, w + 0.04, [0, 0, 0], [0, 0, PI / 2], 16);
    for (let i = 0; i < 3; i++) W.box(P.chrome, w + 0.06, 0.07, r * 1.75, [0, 0, 0], [(i * PI) / 3, 0, 0]);
  } else {
    W.cyl(P.accent, r * 0.58, r * 0.58, w + 0.04, [0, 0, 0], [0, 0, PI / 2], 14);
    W.box(P.chrome, w + 0.08, 0.1, r * 1.5, [0, 0, 0]);
    if (style === 'knobby') {
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6;
        W.box(P.dark, w + 0.06, 0.18, r * 0.3, [0, Math.cos(a) * r, Math.sin(a) * r], [a, 0, 0]);
      }
    }
  }
  const g = mergeGeometries(W.list, false)!;
  W.list.forEach((x) => x.dispose());
  return g;
}

/* ------------------------------------------------------------------ */

export function buildKartModel(look: KartLook): KartModel {
  built++;
  if (look.design === 'voltstreak') return buildBoltModel(look);
  if (look.design === 'regulator') return buildRegulatorModel(look);
  if (look.design === 'bluecomet') return buildBlueCometModel(look);
  const P = palette(look);
  const S = new Parts();
  const G = new Parts();
  const spec = (DESIGNS[look.design] ?? roadster)(S, G, P);
  driver(S, G, P, spec.helmet, spec.dy, spec.dz);
  cockpit(S, G, P, spec.dy, spec.dz);

  const root = new THREE.Group();
  const lift = new THREE.Group();
  root.add(lift);

  const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2 });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.15 });
  lift.add(new THREE.Mesh(mergeGeometries(S.list, false)!, solidMat));
  if (G.list.length) lift.add(new THREE.Mesh(mergeGeometries(G.list, false)!, glowMat));

  // number plates (left / right / rear) + sponsor band
  const plateTex = numberPlateTexture(look.number, '#111', '#fff');
  const plateMat = new THREE.MeshBasicMaterial({ map: plateTex, transparent: true });
  const plateGeo = new THREE.PlaneGeometry(0.46, 0.24);
  const sponsorTex = sponsorTexture(SPONSORS[look.number % SPONSORS.length], look.accent, look.color);
  const sponsorMat = new THREE.MeshBasicMaterial({ map: sponsorTex, transparent: true });
  const sponsorGeo = new THREE.PlaneGeometry(1.3, 0.3);
  const decals = new THREE.Group();
  for (const sx of [-1, 1]) {
    const pl = new THREE.Mesh(plateGeo, plateMat);
    pl.position.set(sx * 0.905, 0.98 + spec.dy, 0.05 + spec.dz);
    pl.rotation.y = sx * (PI / 2);
    decals.add(pl);
    const sp = new THREE.Mesh(sponsorGeo, sponsorMat);
    sp.position.set(sx * 0.895, 0.72 + spec.dy, -0.15 + spec.dz);
    sp.rotation.y = sx * (PI / 2);
    decals.add(sp);
  }
  const rear = new THREE.Mesh(plateGeo, plateMat);
  rear.position.set(0, 0.86 + spec.dy, -1.64 + spec.dz);
  rear.rotation.y = PI;
  decals.add(rear);
  lift.add(decals);
  S.list.forEach((g) => g.dispose());
  G.list.forEach((g) => g.dispose());

  // wheels (spin + steer)
  const wheels: THREE.Mesh[] = [];
  const frontPivots: THREE.Group[] = [];
  const frontGeo = wheelGeo(P, spec.fR, spec.fW, spec.wheel);
  const rearGeo = wheelGeo(P, spec.rR, spec.rW, spec.wheel);
  const mk = (x: number, z: number, r: number, geo: THREE.BufferGeometry, front: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const m = new THREE.Mesh(geo, wheelMat);
    pivot.add(m);
    lift.add(pivot);
    wheels.push(m);
    if (front) frontPivots.push(pivot);
  };
  mk(-spec.fx, spec.fz, spec.fR, frontGeo, true);
  mk(spec.fx, spec.fz, spec.fR, frontGeo, true);
  mk(-spec.rx, spec.rz, spec.rR, rearGeo, false);
  mk(spec.rx, spec.rz, spec.rR, rearGeo, false);

  // exhaust flames
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameGeo = new THREE.ConeGeometry(0.24, 1.5, 8);
  for (const sx of [-1, 1]) {
    const fl = new THREE.Mesh(flameGeo, flameMat);
    fl.rotation.x = -PI / 2;
    fl.position.set(sx * spec.exhaust[0], spec.exhaust[1], spec.exhaust[2]);
    fl.visible = false;
    lift.add(fl);
    flames.push(fl);
  }

  // steering wheel (animated)
  const sg = new THREE.Group();
  sg.position.set(0, 1.12 + spec.dy, 0.38 + spec.dz);
  sg.rotation.x = -0.95;
  const steering = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 8, 20), new THREE.MeshStandardMaterial({ color: 0x1d1f27, roughness: 0.6 }));
  sg.add(steering);
  lift.add(sg);

  // shadow stays on the ground
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.shadow[0], spec.shadow[1]),
    new THREE.MeshBasicMaterial({ map: getShadowTex(), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.06;
  shadow.renderOrder = 2;
  root.add(shadow);

  // shield bubble
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(2.4, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.26, depthWrite: false }),
  );
  bubble.position.y = 1.1;
  bubble.visible = false;
  lift.add(bubble);

  // ice block
  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(2.9, 2.5, spec.shadow[1] + 0.6),
    new THREE.MeshStandardMaterial({ color: 0xaee9ff, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.1, emissive: 0x3ab6e6, emissiveIntensity: 0.35 }),
  );
  ice.position.y = 1.25;
  ice.visible = false;
  lift.add(ice);

  return {
    root,
    lift,
    shadow,
    frontPivots,
    wheels,
    steering,
    flames,
    bubble,
    ice,
    auraMats: [solidMat],
    mats: [solidMat, glowMat, wheelMat],
    decalMats: [plateMat, sponsorMat],
    ghostOn: false,
    scale: 1,
    dispose: () => {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      [solidMat, glowMat, wheelMat, flameMat, steering.material as THREE.Material, bubble.material as THREE.Material, ice.material as THREE.Material, plateMat, sponsorMat].forEach((m) => m.dispose());
      plateTex.dispose();
      sponsorTex.dispose();
    },
  };
}

const tmpColor = new THREE.Color();

export function syncKartModel(m: KartModel, k: Kart, time: number, dt: number) {
  m.root.position.set(k.x, 0, k.z);
  m.root.rotation.y = k.heading + k.slip;
  m.lift.position.y = k.y;
  m.lift.rotation.y = k.spinAngle;
  const speedF = clamp(Math.abs(k.speed) / 30, 0, 1);
  m.lift.rotation.z = damp(m.lift.rotation.z, k.steerVis * 0.05 * speedF + (k.drifting ? k.driftDir * 0.07 : 0), 10, dt);
  m.lift.rotation.x = damp(m.lift.rotation.x, k.boostT > 0 ? -0.06 : 0, 8, dt);

  for (const p of m.frontPivots) p.rotation.y = k.steerVis * 0.5;
  for (const w of m.wheels) w.rotation.x = k.frozenT > 0 ? 0 : k.wheelRot;
  m.steering.rotation.z = -k.steerVis * 1.4;

  const boosting = k.boostT > 0 || k.starT > 0;
  for (const f of m.flames) {
    f.visible = boosting;
    if (boosting) f.scale.set(1 + Math.random() * 0.2, 0.9 + Math.random() * 0.7, 1 + Math.random() * 0.2);
  }

  m.bubble.visible = k.shieldT > 0 && (k.shieldT > 2 || Math.floor(time * 10) % 2 === 0);
  if (m.bubble.visible) m.bubble.scale.setScalar(1 + Math.sin(time * 6) * 0.03);
  m.ice.visible = k.frozenT > 0;

  // phantom: translucent
  const ghost = k.ghostT > 0 && (k.ghostT > 1.2 || Math.floor(time * 12) % 2 === 0);
  if (ghost !== m.ghostOn) {
    m.ghostOn = ghost;
    for (const mat of m.mats) {
      mat.transparent = ghost;
      mat.opacity = ghost ? 0.3 : 1;
      mat.depthWrite = !ghost;
      mat.needsUpdate = true;
    }
  }

  // aura / star rainbow
  for (const mat of m.auraMats) {
    if (k.starT > 0) {
      tmpColor.setHSL((time * 1.6 + k.id * 0.1) % 1, 1, 0.5);
      mat.emissive.copy(tmpColor);
      mat.emissiveIntensity = 0.8;
    } else if (mat.emissiveIntensity !== 0) {
      mat.emissive.setRGB(0, 0, 0);
      mat.emissiveIntensity = 0;
    }
  }

  // shocked karts shrink, mega karts grow
  const targetScale = k.megaT > 0 ? 1.55 : k.shockT > 0 ? 0.72 : 1;
  m.scale = damp(m.scale, targetScale, 9, dt);
  m.lift.scale.setScalar(m.scale);
  m.root.visible = !(
    k.invulnT > 0 && k.invulnT < 1.6 && k.spinT <= 0 && k.starT <= 0 && k.shieldT <= 0 && k.ghostT <= 0 && k.megaT <= 0 && k.frozenT <= 0 &&
    Math.floor(time * 14) % 2 === 0
  );
  m.tick?.(k, time, dt);
}

registerDll({
  name: 'karts3d.dll',
  version: '3.0.0',
  description: 'Procedural kart garage: 8 unique chassis, driver helmets, glow lights, status-effect visuals.',
  layer: 'render',
  sizeKB: 34,
  exports: ['buildKartModel', 'syncKartModel'],
  stats: () => `${built} karts assembled`,
});
