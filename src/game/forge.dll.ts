import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { registerDll } from './registry.dll';

export const PI = Math.PI;
export const TAU = Math.PI * 2;
export type V3 = [number, number, number];
export type C = number | THREE.Color;

export const hexStr = (n: number) => '#' + n.toString(16).padStart(6, '0');
const colorOf = (c: C): THREE.Color => (c instanceof THREE.Color ? c : new THREE.Color(c));
export const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

let primitives = 0;
let texturesMade = 0;
let trisMerged = 0;

/** A bucket of vertex-coloured primitives. Everything in a Layer is merged into one draw call. */
export class Layer {
  geos: THREE.BufferGeometry[] = [];

  raw(g: THREE.BufferGeometry) {
    if (g.index) {
      const n = g.toNonIndexed();
      g.dispose();
      this.geos.push(n);
    } else this.geos.push(g);
    primitives++;
  }

  add(geo: THREE.BufferGeometry, c: C, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(vec(p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2])), vec(s)));
    const cc = colorOf(c);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = cc.r;
      arr[i * 3 + 1] = cc.g;
      arr[i * 3 + 2] = cc.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.geos.push(g);
    geo.dispose();
    primitives++;
  }

  box(c: C, w: number, h: number, d: number, p: V3, r?: V3, s?: V3) {
    this.add(new THREE.BoxGeometry(w, h, d), c, p, r, s);
  }

  rbox(c: C, w: number, h: number, d: number, rad: number, p: V3, r?: V3, s?: V3) {
    const rr = Math.max(0.002, Math.min(rad, Math.min(w, h, d) / 2 - 0.002));
    this.add(new RoundedBoxGeometry(w, h, d, 2, rr), c, p, r, s);
  }

  cyl(c: C, rt: number, rb: number, h: number, p: V3, r?: V3, seg = 16, open = false) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), c, p, r);
  }

  sph(c: C, rad: number, p: V3, s?: V3, seg = 16) {
    this.add(new THREE.SphereGeometry(rad, seg, Math.max(6, Math.floor(seg * 0.7))), c, p, undefined, s);
  }

  cone(c: C, rad: number, h: number, p: V3, r?: V3, seg = 12) {
    this.add(new THREE.ConeGeometry(rad, h, seg), c, p, r);
  }

  tor(c: C, R: number, t: number, p: V3, r?: V3, arc = TAU, seg = 28, tseg = 8) {
    this.add(new THREE.TorusGeometry(R, t, tseg, seg, arc), c, p, r);
  }

  /** torus whose axis points along `axis` */
  torAxis(c: C, R: number, t: number, p: V3, axis: V3, seg = 28, tseg = 8) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), vec(axis).normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    this.add(new THREE.TorusGeometry(R, t, tseg, seg), c, p, [e.x, e.y, e.z]);
  }

  cap(c: C, rad: number, len: number, p: V3, r?: V3, s?: V3) {
    this.add(new THREE.CapsuleGeometry(rad, len, 6, 14), c, p, r, s);
  }

  lathe(c: C, pts: THREE.Vector2[], p: V3, r?: V3, seg = 40, s?: V3) {
    this.add(new THREE.LatheGeometry(pts, seg), c, p, r, s);
  }

  /** cylinder between two points, optionally tapered (r1 at b) */
  limb(c: C, a: V3, b: V3, r0: number, r1 = r0, seg = 8) {
    const A = vec(a);
    const B = vec(b);
    const d = B.clone().sub(A);
    const len = d.length();
    if (len < 1e-5) return;
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    this.add(new THREE.CylinderGeometry(r1, r0, len, seg, 1), c, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
  }

  /** flat bar between two points: w across, t thick, `up` fixes the roll */
  bar(c: C, a: V3, b: V3, w: number, t: number, up: V3 = [0, 1, 0]) {
    const A = vec(a);
    const B = vec(b);
    const len = A.distanceTo(B);
    if (len < 1e-5) return;
    const m = new THREE.Matrix4().lookAt(B, A, vec(up));
    const q = new THREE.Quaternion().setFromRotationMatrix(m);
    const e = new THREE.Euler().setFromQuaternion(q);
    const mid = A.clone().add(B).multiplyScalar(0.5);
    this.add(new THREE.BoxGeometry(w, t, len), c, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
  }

  /** swept tube with an optional per-position colour function (heat gradients etc.) */
  tube(c: C | ((t: number) => THREE.Color), pts: V3[], rad: number, tseg = 48, rseg = 8, closed = false) {
    const curve = new THREE.CatmullRomCurve3(pts.map(vec), closed, 'catmullrom', 0.5);
    const geo = new THREE.TubeGeometry(curve, tseg, rad, rseg, closed);
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    const ring = rseg + 1;
    for (let i = 0; i < n; i++) {
      const t = Math.min(1, Math.floor(i / ring) / tseg);
      const cc = typeof c === 'function' ? c(t) : colorOf(c);
      arr[i * 3] = cc.r;
      arr[i * 3 + 1] = cc.g;
      arr[i * 3 + 2] = cc.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.raw(geo);
  }

  ext(c: C, shape: THREE.Shape, depth: number, p: V3, r?: V3, s?: V3) {
    this.add(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }), c, p, r, s);
  }

  get size() {
    return this.geos.length;
  }

  merged(): THREE.BufferGeometry | null {
    if (!this.geos.length) return null;
    const g = mergeGeometries(this.geos, false);
    this.geos.forEach((x) => x.dispose());
    this.geos = [];
    if (!g) throw new Error('forge: geometry merge failed (attribute mismatch)');
    trisMerged += g.attributes.position.count / 3;
    return g;
  }
}

export function triCount(root: THREE.Object3D): { tris: number; meshes: number } {
  let tris = 0;
  let meshes = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      meshes++;
      const g = m.geometry;
      tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    }
  });
  return { tris: Math.round(tris), meshes };
}

/* ------------------------------------------------------------------ */
/*  Shapes & curves                                                    */
/* ------------------------------------------------------------------ */

/** NACA-style airfoil extruded along x. Leading edge at z=0, chord runs toward -z. */
export function airfoilGeo(chord: number, span: number, thick: number, camber: number, flip: boolean): THREE.BufferGeometry {
  const N = 26;
  const up: [number, number][] = [];
  const lo: [number, number][] = [];
  const sg = flip ? -1 : 1;
  for (let i = 0; i <= N; i++) {
    const x = (1 - Math.cos((i / N) * PI)) / 2;
    const yt = 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1015 * x * x * x * x);
    const p = 0.4;
    const yc = x < p ? (camber * (2 * p * x - x * x)) / (p * p) : (camber * (1 - 2 * p + 2 * p * x - x * x)) / ((1 - p) * (1 - p));
    up.push([x * chord, (yc + yt) * chord * sg]);
    lo.push([x * chord, (yc - yt) * chord * sg]);
  }
  const sh = new THREE.Shape();
  sh.moveTo(up[0][0], up[0][1]);
  for (let i = 1; i <= N; i++) sh.lineTo(up[i][0], up[i][1]);
  for (let i = N; i >= 0; i--) sh.lineTo(lo[i][0], lo[i][1]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: span, bevelEnabled: false, steps: 1 });
  g.translate(0, 0, -span / 2);
  g.rotateY(PI / 2);
  return g;
}

/** The classic lightning bolt, unit-sized, up = +y, facing +z. */
export function boltShape(): THREE.Shape {
  const pts: [number, number][] = [
    [13, 2], [3, 14], [12, 14], [11, 22], [21, 10], [12, 10], [13, 2],
  ];
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => {
    const px = (x - 12) / 20;
    const py = -(y - 12) / 20;
    if (i === 0) sh.moveTo(px, py);
    else sh.lineTo(px, py);
  });
  return sh;
}

export function helixPts(a: V3, b: V3, r: number, turns: number, per = 10): V3[] {
  const A = vec(a);
  const B = vec(b);
  const dir = B.clone().sub(A);
  const len = dir.length();
  dir.normalize();
  const ref = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  const n = Math.round(turns * per);
  const out: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ang = t * turns * TAU;
    const c = A.clone().addScaledVector(dir, len * t).addScaledVector(u, Math.cos(ang) * r).addScaledVector(v, Math.sin(ang) * r);
    out.push([c.x, c.y, c.z]);
  }
  return out;
}

/** steel → straw → bronze → violet → blue, like a tempered exhaust header */
export function heatColor(t: number): THREE.Color {
  const stops: [number, number][] = [
    [0, 0x4d505a], [0.25, 0x8a7a5a], [0.45, 0xc69a4a], [0.65, 0x7a4fb0], [0.85, 0x2f63e0], [1, 0x9fd0ff],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      return new THREE.Color(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0));
    }
  }
  return new THREE.Color(stops[stops.length - 1][1]);
}

/* ------------------------------------------------------------------ */
/*  Textures                                                           */
/* ------------------------------------------------------------------ */

export function mkCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

export function toTex(c: HTMLCanvasElement, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  texturesMade++;
  return t;
}

let envCache: THREE.CanvasTexture | null = null;

/** A procedural photo-studio: sky gradient, softboxes, warm key and cool rim — gives chrome and clearcoat something to reflect. */
export function studioEnv(): THREE.CanvasTexture {
  if (envCache) return envCache;
  const W = 1024;
  const H = 512;
  const { c, g } = mkCanvas(W, H);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#7f97bd');
  gr.addColorStop(0.3, '#cdd9ec');
  gr.addColorStop(0.48, '#f4f7fb');
  gr.addColorStop(0.5, '#ffffff');
  gr.addColorStop(0.52, '#7d8594');
  gr.addColorStop(0.7, '#2a2e38');
  gr.addColorStop(1, '#0c0d12');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  const boxes: [number, number, number, number][] = [
    [360, 40, 300, 64], [60, 150, 100, 190], [860, 160, 110, 170], [540, 118, 150, 34], [200, 70, 80, 40], [760, 70, 90, 38],
  ];
  for (const [x, y, w, h] of boxes) g.fillRect(x, y, w, h);
  const warm = g.createRadialGradient(300, 140, 4, 300, 140, 90);
  warm.addColorStop(0, 'rgba(255,220,160,1)');
  warm.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = warm;
  g.fillRect(200, 40, 200, 200);
  const cool = g.createRadialGradient(780, 210, 4, 780, 210, 110);
  cool.addColorStop(0, 'rgba(120,175,255,0.95)');
  cool.addColorStop(1, 'rgba(120,175,255,0)');
  g.fillStyle = cool;
  g.fillRect(660, 100, 240, 240);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 6; i++) g.fillRect(0, 232 + i * 5, W, 2);
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  texturesMade++;
  envCache = t;
  return t;
}

function drawWeave(g: CanvasRenderingContext2D, S: number, c0: string, c1: string) {
  const cell = 8;
  for (let j = 0; j < S / cell; j++) {
    for (let i = 0; i < S / cell; i++) {
      const warp = (i + j) % 4 < 2;
      const x = i * cell;
      const y = j * cell;
      const gr = warp ? g.createLinearGradient(x, 0, x + cell, 0) : g.createLinearGradient(0, y, 0, y + cell);
      gr.addColorStop(0, c0);
      gr.addColorStop(0.5, c1);
      gr.addColorStop(1, c0);
      g.fillStyle = gr;
      g.fillRect(x, y, cell, cell);
    }
  }
}

function normalFromCanvas(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const S = src.width;
  const data = src.getContext('2d')!.getImageData(0, 0, S, S).data;
  const { c, g } = mkCanvas(S, S);
  const out = g.createImageData(S, S);
  const h = (x: number, y: number) => data[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h(x + 1, y) - h(x - 1, y);
      const dy = h(x, y + 1) - h(x, y - 1);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * S + x) * 4;
      out.data[i] = (nx * 0.5 + 0.5) * 255;
      out.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      out.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return c;
}

let carbonCache: { map: THREE.CanvasTexture; normal: THREE.CanvasTexture } | null = null;

/** 2×2 twill carbon-fibre colour + normal maps. UV scale ≈ 3 per metre. */
export function carbonTextures() {
  if (carbonCache) return carbonCache;
  const S = 128;
  const col = mkCanvas(S, S);
  drawWeave(col.g, S, '#08090b', '#32353d');
  const nrm = normalFromCanvas(col.c, 3.2);
  carbonCache = { map: toTex(col.c, true, true), normal: toTex(nrm, false, true) };
  return carbonCache;
}

function arcText(g: CanvasRenderingContext2D, text: string, cx: number, cy: number, radius: number, centerAngle: number, size: number, color: string, bottom = false, spacing = 3) {
  g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const ws = chars.map((ch) => g.measureText(ch).width + spacing);
  const total = ws.reduce((a, b) => a + b, 0);
  let a = centerAngle + (bottom ? total / radius / 2 : -total / radius / 2);
  chars.forEach((ch, i) => {
    const w = ws[i];
    const ang = a + (bottom ? -w / radius / 2 : w / radius / 2);
    g.save();
    g.translate(cx + Math.cos(ang) * radius, cy + Math.sin(ang) * radius);
    g.rotate(ang + (bottom ? -PI / 2 : PI / 2));
    g.fillText(ch, 0, 0);
    g.restore();
    a += bottom ? -w / radius : w / radius;
  });
}

/** Sidewall lettering drawn on a disc; map it onto a RingGeometry (inner/outer ratio = `inner`). */
export function tireTexture(inner: number, top: string, bottom: string, accent = '#ffd23f') {
  const S = 512;
  const { c, g } = mkCanvas(S, S);
  g.clearRect(0, 0, S, S);
  const band = 256 * (1 - inner);
  const rTop = 256 * inner + band * 0.66;
  const rBot = 256 * inner + band * 0.3;
  arcText(g, top, 256, 256, rTop, -PI / 2, band * 0.4, 'rgba(244,246,250,0.94)');
  arcText(g, bottom, 256, 256, rBot, PI / 2, band * 0.26, 'rgba(244,246,250,0.82)', true, 2);
  g.strokeStyle = accent;
  g.lineWidth = band * 0.07;
  g.beginPath();
  g.arc(256, 256, 256 * inner + band * 0.06, 0, TAU);
  g.stroke();
  return toTex(c, true);
}

export function roundelTexture(n: number, bg: string, fg: string) {
  const { c, g } = mkCanvas(256, 256);
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = fg;
  g.beginPath();
  g.arc(128, 128, 122, 0, TAU);
  g.fill();
  g.fillStyle = bg;
  g.beginPath();
  g.arc(128, 128, 106, 0, TAU);
  g.fill();
  g.fillStyle = fg;
  g.font = '900 140px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n).padStart(2, '0'), 128, 138);
  return toTex(c, true);
}

export function stripTexture(text: string, bg: string, fg: string, w = 512, h = 128, accent = '') {
  const { c, g } = mkCanvas(w, h);
  if (bg !== 'transparent') { g.fillStyle = bg; g.fillRect(0, 0, w, h); } else { g.clearRect(0, 0, w, h); }
  if (accent) {
    g.fillStyle = accent;
    g.fillRect(0, 0, w, h * 0.1);
    g.fillRect(0, h * 0.9, w, h * 0.1);
  }
  g.fillStyle = fg;
  g.font = `900 ${Math.round(h * 0.6)}px Impact, "Arial Black", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + h * 0.04);
  return toTex(c, true);
}

/** Steering-wheel display: RPM LEDs, big gear digit, tiny readouts. */
export function screenTexture() {
  const { c, g } = mkCanvas(256, 96);
  g.fillStyle = '#04070b';
  g.fillRect(0, 0, 256, 96);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i < 9 ? '#38f06a' : i < 13 ? '#ffd23f' : '#ff3b30';
    g.fillRect(8 + i * 15, 8, 11, 12);
  }
  g.fillStyle = '#7de7ff';
  g.font = '900 52px Impact, "Arial Black", sans-serif';
  g.textAlign = 'left';
  g.fillText('9.1', 14, 74);
  g.font = '700 16px monospace';
  g.fillStyle = '#9aa7b8';
  g.fillText('x1000 RPM', 14, 90);
  g.fillStyle = '#ffd23f';
  g.font = '900 54px Impact, "Arial Black", sans-serif';
  g.textAlign = 'right';
  g.fillText('3', 244, 70);
  g.font = '700 14px monospace';
  g.fillStyle = '#9aa7b8';
  g.fillText('GEAR  NOS 92%', 244, 90);
  return toTex(c, true);
}

registerDll({
  name: 'forge.dll',
  version: '1.0.0',
  description: 'Parametric model forge: vertex-coloured Layers, airfoils, heat-gradient tubes, studio env map, carbon weave & decals.',
  layer: 'render',
  sizeKB: 26,
  exports: ['Layer', 'airfoilGeo', 'boltShape', 'helixPts', 'heatColor', 'studioEnv', 'carbonTextures', 'tireTexture', 'triCount'],
  stats: () => `${primitives.toLocaleString()} primitives, ${Math.round(trisMerged).toLocaleString()} tris merged, ${texturesMade} textures`,
});
