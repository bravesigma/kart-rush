import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { clamp, damp } from './mathx.dll';
import {
  Layer, PI, TAU, airfoilGeo, boltShape, carbonTextures, heatColor, helixPts, hexStr, mkCanvas, roundelTexture, screenTexture,
  stripTexture, studioEnv, tireTexture, toTex, triCount, vec, type V3,
} from './forge.dll';
import type { Kart } from './types';
import type { KartLook, KartModel } from './karts3d.dll';

let boltBuilt = 0;
let lastTris = 0;

/** Design-space units are metres; the finished body group is scaled by SCALE and nudged so the car is centred. */
const SCALE = 0.8;
const ZSHIFT = 0.54;

const BK = 0x0a0b0f;
const DK = 0x1a1c23;
const GR = 0x2b2f38;
const ST = 0x5a6070;
const AL = 0xc6ccd7;
const CH = 0xf4f7fb;
const RD = 0xe5201b;
const WH = 0xf5f7fb;
const GD = 0xd8a31c;
const CP = 0xb8693a;
const IRON = 0x23262e;
const CF = 0xffffff;
const BLUE = 0x2b6cff;
const HARNESS = 0xd01818;

const sm = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const BOLT_SPECS: [string, string][] = [
  ['Chassis', 'Chrome-moly rail frame · carbon seat tub · 6-point harness · roll cage'],
  ['Powerplant', '8.2 L supercharged Voltaic V8 · belt-driven blower · twin nitrous bottles'],
  ['Exhaust', 'Eight heat-tempered zoomie headers, blued from port to tip'],
  ['Aero', 'Inverted-airfoil rear wing with working DRS flap · front wing, canards and pitot'],
  ['Tyres', 'Voltstreak 33.0/17.0-15 slicks at the rear · 4.5/26-17 spindle fronts'],
  ['Brakes', 'Cross-drilled front discs · red calipers · braided lines'],
  ['Safety', 'HANS device · fire bottle · parachute pack · wheelie bars'],
  ['Livery', 'Pearl-flake clearcoat · lightning-bolt graphics · race number 09'],
];

export interface Callout {
  id: string;
  title: string;
  text: string;
  view: string;
}

export const BOLT_CALLOUTS: Callout[] = [
  { id: 'engine', title: 'Voltaic V8 + blower', text: 'Polished valve covers with cooling fins, a belt-driven supercharger, injector hat and a forward-facing scoop.', view: 'engine' },
  { id: 'wing', title: 'DRS rear wing', text: 'Inverted airfoil main plane and a flap that opens at speed or under boost. Louvred end plates carry the bolt graphics.', view: 'wing' },
  { id: 'rear', title: 'Slicks & beadlocks', text: 'Smooth drag slicks with sidewall lettering, gold five-spoke wheels and 28 beadlock bolts per side.', view: 'rearWheel' },
  { id: 'front', title: 'Spindle fronts', text: 'Turbine-spoke wheels with cross-drilled discs, red calipers, wishbones and a tie rod.', view: 'frontWheel' },
  { id: 'cockpit', title: 'Cockpit', text: 'Carbon seat, six-point harness, quick-release wheel with a live display, dash toggles and a fire bottle.', view: 'cockpit' },
  { id: 'driver', title: 'Bolt', text: 'Mirrored visor, helmet bolt decals, HANS yoke, gloves and a spotter antenna with a red beacon.', view: 'driver' },
  { id: 'nose', title: 'Nose & aero', text: 'Fuselage lathe with a pearl livery, DRL lights, vents, pitot probe and a two-element front wing.', view: 'nose' },
];

/* ------------------------------------------------------------------ */
/*  Livery                                                             */
/* ------------------------------------------------------------------ */

function liveryTexture(look: KartLook) {
  const W = 1024;
  const H = 2048;
  const { c, g } = mkCanvas(W, H);
  const base = new THREE.Color(look.color);
  const light = base.clone().lerp(new THREE.Color(0xffffff), 0.32);
  const dark = base.clone().multiplyScalar(0.7);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#' + light.getHexString());
  gr.addColorStop(0.55, '#' + base.getHexString());
  gr.addColorStop(1, '#' + dark.getHexString());
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 14000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(255,200,80,0.06)';
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  const ink = hexStr(look.accent);
  const cx = W / 2;
  g.fillStyle = ink;
  g.fillRect(cx - 92, 0, 62, H);
  g.fillRect(cx + 30, 0, 62, H);
  g.fillStyle = '#ffffff';
  g.fillRect(cx - 100, 0, 6, H);
  g.fillRect(cx + 94, 0, 6, H);
  g.fillRect(cx - 4, 0, 8, H);
  const sq = 32;
  for (let x = 0; x < W; x += sq) {
    for (let r = 0; r < 2; r++) {
      g.fillStyle = (x / sq + r) % 2 ? '#111' : '#fff';
      g.fillRect(x, H - 2 * sq + r * sq, sq, sq);
    }
  }
  // side graphics. d = distance from the nose in px, h = height on the side (viewer-up positive)
  const P = (s: number, d: number, h: number): [number, number] => [s > 0 ? W * 0.25 + h : W * 0.75 - h, d];
  const zap: [number, number][] = [[13, 2], [3, 14], [12, 14], [11, 22], [21, 10], [12, 10]];
  const bolt = (s: number, d0: number, ds: number, hs: number, fill: string, stroke: string, lw: number) => {
    g.lineJoin = 'miter';
    if (lw > 0) {
      g.lineWidth = lw * 2.5; // wider outer stroke for the glow/shadow
      g.strokeStyle = 'rgba(0,0,0,0.85)';
      g.beginPath();
      zap.forEach(([x, y], i) => {
        const [px, py] = P(s, d0 + (y - 2) * ds, (x - 12) * hs);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.closePath();
      g.stroke();
    }
    g.beginPath();
    zap.forEach(([x, y], i) => {
      const [px, py] = P(s, d0 + (y - 2) * ds, (x - 12) * hs);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.closePath();
    g.lineJoin = 'miter';
    g.fillStyle = fill;
    g.fill();
    if (lw > 0) {
      g.lineWidth = lw;
      g.strokeStyle = stroke;
      g.stroke();
    }
  };
  const text = (s: number, str: string, d: number, h: number, size: number, color: string) => {
    const [x, y] = P(s, d, h);
    g.save();
    g.translate(x, y);
    g.rotate(s > 0 ? PI / 2 : -PI / 2);
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(str, 0, 0);
    g.restore();
  };
  for (const s of [1, -1]) {
    g.save();
    g.shadowColor = 'rgba(255,140,0,0.9)';
    g.shadowBlur = 28;
    bolt(s, 100, 52, 9, ink, '#ffffff', 14);
    g.restore();
    bolt(s, 100, 52, 9, ink, '#ff7a00', 5);
    text(s, 'VOLTSTREAK', 1340, -52, 58, ink);
    text(s, 'NITRO COLA', 1340, 52, 40, '#ff3b1f');
    const [rx, ry] = P(s, 1720, 6);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(rx, ry, 102, 0, TAU);
    g.fill();
    g.fillStyle = ink;
    g.beginPath();
    g.arc(rx, ry, 88, 0, TAU);
    g.fill();
    text(s, String(look.number).padStart(2, '0'), 1720, 8, 118, '#ffffff');
    // pin-stripes
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const h of [-100, 100]) {
      const [a, b] = P(s, 40, h);
      g.fillRect(a - 2, b, 4, 1640);
    }
  }
  return toTex(c, true);
}

/* ------------------------------------------------------------------ */
/*  Wheels                                                             */
/* ------------------------------------------------------------------ */

interface WheelParts {
  rubber: THREE.BufferGeometry;
  chrome: THREE.BufferGeometry;
  steel: THREE.BufferGeometry;
  paint: THREE.BufferGeometry;
  ring: THREE.BufferGeometry;
  R: number;
  hw: number;
  rr: number;
}

/** Builds in a lathe frame (axle = +Y) then rolls the axle onto +X so the outer face looks along +x. */
function wheelParts(front: boolean, look: KartLook): WheelParts {
  const R = front ? 0.37 : 0.86;
  const hw = front ? 0.13 : 0.49;
  const rr = front ? 0.225 : 0.5;
  const seg = front ? 56 : 76;
  const tire = new Layer();
  const rim = new Layer();
  const steel = new Layer();
  const paint = new Layer();

  // ----- tyre cross-section -----
  const plateau = (t: number) => 0.58 + 0.39 * sm(t / 0.22) * sm((1 - t) / 0.22);
  const N = 18;
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    pts.push(new THREE.Vector2(rr + (R - 0.012 - rr) * t, -hw * plateau(t)));
  }
  const tw = hw * 0.52;
  pts.push(new THREE.Vector2(R, -tw));
  if (front) {
    for (const gy of [-0.3 * hw, 0, 0.3 * hw]) {
      pts.push(new THREE.Vector2(R, gy - 0.014), new THREE.Vector2(R - 0.012, gy - 0.006), new THREE.Vector2(R - 0.012, gy + 0.006), new THREE.Vector2(R, gy + 0.014));
    }
  }
  pts.push(new THREE.Vector2(R, tw));
  for (let k = N; k >= 0; k--) {
    const t = k / N;
    pts.push(new THREE.Vector2(rr + (R - 0.012 - rr) * t, hw * plateau(t)));
  }
  tire.lathe(0x131418, pts, [0, 0, 0], undefined, seg);
  if (!front) {
    // wrinkle-wall ridges that real drag slicks show
    for (const sy of [-1, 1]) {
      for (const f of [0.1, 0.15]) tire.tor(0x1a1b20, rr + (R - rr) * f, 0.007, [0, sy * hw * (0.64 + 0.05 * (f - 0.1) * 6), 0], [PI / 2, 0, 0], TAU, 64, 6);
    }
  }

  // ----- rim -----
  if (front) {
    steel.cyl(0x0e0f13, rr * 0.96, rr * 0.96, 0.012, [0, -hw * 0.18, 0], undefined, 44);
    rim.tor(CH, rr, 0.012, [0, hw * 0.58, 0], [PI / 2, 0, 0], TAU, 52, 8);
    rim.tor(AL, rr * 0.9, 0.008, [0, hw * 0.5, 0], [PI / 2, 0, 0], TAU, 48, 6);
    for (let i = 0; i < 10; i++) {
      const th = (i / 10) * TAU;
      const a: V3 = [Math.cos(th) * 0.28 * rr, hw * 0.52, Math.sin(th) * 0.28 * rr];
      const b: V3 = [Math.cos(th + 0.32) * 0.95 * rr, hw * 0.5, Math.sin(th + 0.32) * 0.95 * rr];
      rim.limb(i % 2 ? GD : AL, a, b, 0.012, 0.007, 6);
    }
    rim.cyl(CH, 0.07, 0.075, 0.05, [0, hw * 0.56, 0], undefined, 6);
    paint.cyl(look.color, 0.048, 0.05, 0.03, [0, hw * 0.56 + 0.035, 0], undefined, 20);
    paint.ext(look.accent, boltShape(), 0.01, [0, hw * 0.56 + 0.052, 0], [-PI / 2, 0, 0], [0.075, 0.075, 1]);
    for (let i = 0; i < 5; i++) {
      const th = (i / 5) * TAU;
      rim.cyl(CH, 0.014, 0.014, 0.022, [Math.cos(th) * 0.1, hw * 0.585, Math.sin(th) * 0.1], undefined, 6);
    }
    // cross-drilled disc behind the spokes
    steel.cyl(AL, rr * 0.86, rr * 0.86, 0.014, [0, hw * 0.08, 0], undefined, 52);
    steel.cyl(GR, rr * 0.45, rr * 0.45, 0.04, [0, hw * 0.14, 0], undefined, 32);
    for (const fr of [0.62, 0.74]) {
      for (let i = 0; i < 22; i++) {
        const th = (i / 22) * TAU + (fr > 0.7 ? 0.14 : 0);
        for (const fy of [-1, 1]) steel.cyl(BK, 0.008, 0.008, 0.003, [Math.cos(th) * rr * fr, hw * 0.08 + fy * 0.0075, Math.sin(th) * rr * fr], undefined, 8);
      }
    }
  } else {
    const dish: THREE.Vector2[] = [
      [1.0, 0.6], [0.97, 0.52], [0.9, 0.4], [0.62, 0.34], [0.3, 0.42], [0.16, 0.5],
    ].map(([r, y]) => new THREE.Vector2(rr * r, hw * y));
    steel.lathe(GR, dish, [0, 0, 0], undefined, 56);
    rim.tor(CH, rr, 0.018, [0, hw * 0.6, 0], [PI / 2, 0, 0], TAU, 60, 8);
    rim.tor(AL, rr * 0.965, 0.022, [0, hw * 0.585, 0], [PI / 2, 0, 0], TAU, 60, 8);
    for (let i = 0; i < 28; i++) {
      const th = (i / 28) * TAU;
      rim.cyl(CH, 0.018, 0.018, 0.026, [Math.cos(th) * rr * 0.93, hw * 0.6 + 0.012, Math.sin(th) * rr * 0.93], undefined, 6);
    }
    for (let i = 0; i < 5; i++) {
      const th = (i / 5) * TAU + 0.3;
      rim.limb(GD, [0, hw * 0.5, 0], [Math.cos(th) * rr * 0.9, hw * 0.47, Math.sin(th) * rr * 0.9], 0.075, 0.042, 8);
      rim.sph(GD, 0.05, [Math.cos(th) * rr * 0.9, hw * 0.47, Math.sin(th) * rr * 0.9], undefined, 10);
    }
    rim.cyl(CH, 0.1, 0.11, 0.07, [0, hw * 0.56, 0], undefined, 6);
    paint.cyl(look.color, 0.075, 0.078, 0.03, [0, hw * 0.56 + 0.04, 0], undefined, 24);
    paint.ext(look.accent, boltShape(), 0.012, [0, hw * 0.56 + 0.058, 0], [-PI / 2, 0, 0], [0.11, 0.11, 1]);
  }
  // valve stem
  rim.limb(AL, [rr * 0.84, hw * 0.42, 0.02], [rr * 0.86, hw * 0.58, 0.02], 0.007);

  const fin = (l: Layer) => {
    const g = l.merged();
    if (g) g.rotateZ(-PI / 2);
    return g ?? new THREE.BufferGeometry();
  };

  const inner = rr + (R - rr) * 0.22;
  const outer = rr + (R - rr) * 0.78;
  const ring = new THREE.RingGeometry(inner, outer, 96);
  ring.rotateX(-PI / 2);
  ring.translate(0, hw * 0.972 + 0.002, 0);
  ring.rotateZ(-PI / 2);

  return { rubber: fin(tire), chrome: fin(rim), steel: fin(steel), paint: fin(paint), ring, R, hw, rr };
}

/* ------------------------------------------------------------------ */
/*  The car                                                            */
/* ------------------------------------------------------------------ */

export function buildBoltModel(look: KartLook): KartModel {
  boltBuilt++;
  const env = studioEnv();
  const cfx = carbonTextures();
  const livery = liveryTexture(look);
  const screenTex = screenTexture();
  const ownTex: THREE.Texture[] = [livery, screenTex];
  const keepTex = <T extends THREE.Texture>(t: T) => {
    ownTex.push(t);
    return t;
  };

  const YEL = look.color;
  const BLK = look.accent;

  const paint = new Layer();
  const cf = new Layer();
  const chrome = new Layer();
  const steel = new Layer();
  const rubber = new Layer();
  const glass = new Layer();
  const glow = new Layer();
  const cloth = new Layer();
  const steerL = new Layer();
  const tailL = new Layer();
  const flapL = new Layer();
  const flapC = new Layer();
  const wind = new Layer();

  /* ---------- materials ---------- */
  const mk = {
    paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 0.62 }),
    fuse: new THREE.MeshPhysicalMaterial({ map: livery, roughness: 0.3, metalness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMap: env, envMapIntensity: 0.58 }),
    carbon: new THREE.MeshPhysicalMaterial({ map: cfx.map, normalMap: cfx.normal, normalScale: new THREE.Vector2(0.9, 0.9), vertexColors: true, roughness: 0.34, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, envMap: env, envMapIntensity: 1.0 }),
    chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 1, envMap: env, envMapIntensity: 1.35 }),
    steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.85, envMap: env, envMapIntensity: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, envMap: env, envMapIntensity: 0.15 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.92, envMap: env, envMapIntensity: 1.7 }),
    wind: new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.6, envMap: env, envMapIntensity: 1.3, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02, envMap: env, envMapIntensity: 0.25 }),
    steer: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5, envMap: env, envMapIntensity: 0.8 }),
    tail: new THREE.MeshBasicMaterial({ color: 0x7a0a0a }),
    coil: new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.85 }),
    screen: new THREE.MeshBasicMaterial({ map: screenTex }),
  };
  const envMats = [mk.paint, mk.fuse, mk.carbon, mk.chrome, mk.steel, mk.rubber, mk.glass, mk.cloth, mk.steer];
  const envBase = envMats.map((m) => m.envMapIntensity);

  /* ================================================================== */
  /*  A. FUSELAGE (lathe + livery)                                       */
  /* ================================================================== */
  const FUSE: [number, number][] = [
    [0.0, 0.47], [0.3, 0.51], [0.8, 0.52], [1.4, 0.49], [2.0, 0.43], [2.6, 0.35], [3.05, 0.25], [3.38, 0.14], [3.56, 0.06], [3.64, 0.0],
  ];
  const FY = 0.98;
  const FS = 0.84;
  const rAt = (z: number) => {
    for (let i = 1; i < FUSE.length; i++) {
      if (z <= FUSE[i][0]) {
        const [z0, r0] = FUSE[i - 1];
        const [z1, r1] = FUSE[i];
        return r0 + (r1 - r0) * ((z - z0) / (z1 - z0));
      }
    }
    return 0;
  };
  const fuseCurve = new THREE.SplineCurve(FUSE.map(([a, r]) => new THREE.Vector2(r, a)));
  const fuseGeo = new THREE.LatheGeometry(fuseCurve.getSpacedPoints(120), 88);
  fuseGeo.rotateX(PI / 2);
  fuseGeo.scale(1, FS, 1);
  fuseGeo.translate(0, FY, 0);

  // firewall disc closing the open tail of the fuselage
  cf.add(new THREE.CylinderGeometry(0.47, 0.47, 0.03, 40), CF, [0, FY, 0.0], [PI / 2, 0, 0], [1, 1, FS]);
  // belly pan / skid plate
  cf.rbox(CF, 0.86, 0.03, 3.1, 0.012, [0, 0.46, 1.5]);
  // side vents + trim
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const z = 0.9 + i * 0.2;
      steel.rbox(BK, 0.03, 0.17, 0.1, 0.012, [s * (rAt(z) - 0.004), FY + 0.05, z], [0, 0, 0]);
      chrome.box(CH, 0.012, 0.012, 0.12, [s * (rAt(z) + 0.003), FY + 0.14, z]);
    }
    // DRL / headlight pods
    const hz = 2.55;
    const hx = s * (rAt(hz) - 0.01);
    chrome.torAxis(CH, 0.07, 0.014, [hx + s * 0.02, FY + 0.09, hz], [s * 0.9, 0.1, 0.4], 28, 8);
    glow.sph(0xfff2c0, 0.058, [hx + s * 0.03, FY + 0.09, hz + 0.01], [0.6, 1, 1], 14);
    glow.box(0xfff8e0, 0.012, 0.012, 0.34, [s * (rAt(2.35) + 0.006), FY + 0.2, 2.35]);
    // canards
    paint.rbox(YEL, 0.24, 0.018, 0.16, 0.008, [s * (rAt(2.0) + 0.1), FY - 0.05, 2.02], [0, s * 0.1, s * -0.12]);
    cf.rbox(CF, 0.02, 0.07, 0.17, 0.006, [s * (rAt(2.0) + 0.22), FY - 0.03, 2.02]);
  }
  // nose emblem + pitot probe
  const noseBolt = new THREE.ExtrudeGeometry(boltShape(), { depth: 0.012, bevelEnabled: false });
  noseBolt.rotateX(-PI / 2);
  noseBolt.rotateY(PI);
  noseBolt.scale(0.2, 1, 0.28);
  paint.add(noseBolt, BLK, [0, FY + rAt(2.45) * FS + 0.0, 2.45], [0.2, 0, 0]);
  steel.limb(ST, [0, FY, 3.6], [0, FY, 4.12], 0.013, 0.007);
  steel.limb(RD, [0, FY, 3.72], [0, FY, 3.78], 0.017);
  steel.limb(WH, [0, FY, 3.84], [0, FY, 3.9], 0.015);
  steel.limb(RD, [0, FY, 3.96], [0, FY, 4.02], 0.013);
  chrome.sph(CH, 0.012, [0, FY, 4.13], undefined, 8);

  /* ================================================================== */
  /*  B. FRAME, SEAT TUB, ROLL CAGE                                      */
  /* ================================================================== */
  const zs = [0.12, -0.38, -0.88, -1.4, -1.85, -2.3];
  for (const s of [-1, 1]) {
    steel.limb(GR, [s * 0.4, 0.42, 2.5], [s * 0.5, 0.42, 0.2], 0.036);
    steel.limb(GR, [s * 0.5, 0.42, 0.2], [s * 0.52, 0.44, -2.35], 0.042);
    steel.limb(GR, [s * 0.5, 1.1, 0.12], [s * 0.53, 1.1, -1.0], 0.032);
    steel.limb(GR, [s * 0.53, 1.1, -1.0], [s * 0.53, 1.06, -2.3], 0.03);
    zs.forEach((z, i) => {
      const x = s * (z > -1.0 ? 0.5 : 0.52);
      const yTop = z > -1.0 ? 1.1 : 1.06;
      steel.limb(GR, [x, 0.44, z], [x, yTop, z], 0.026);
      if (i < zs.length - 1) {
        const z2 = zs[i + 1];
        if (i % 2 === 0) steel.limb(GR, [x, 0.44, z], [x, yTop, z2], 0.02);
        else steel.limb(GR, [x, yTop, z], [x, 0.44, z2], 0.02);
      }
      steel.sph(ST, 0.04, [x, 0.44, z], undefined, 10);
      steel.sph(ST, 0.04, [x, yTop, z], undefined, 10);
      // gusset
      steel.box(ST, 0.012, 0.09, 0.09, [x, 0.5, z + 0.05], [0.7, 0, 0]);
    });
    // cockpit side tub + padded rim
    cf.rbox(CF, 0.04, 0.5, 1.2, 0.016, [s * 0.555, 0.88, -0.48]);
    cloth.rbox(DK, 0.08, 0.07, 1.15, 0.03, [s * 0.5, 1.17, -0.48]);
    chrome.box(AL, 0.012, 0.02, 1.14, [s * 0.545, 1.14, -0.48]);
    // roll cage side bars
    steel.tube(GR, [[s * 0.32, 2.42, -1.0], [s * 0.4, 2.0, -0.42], [s * 0.45, 1.56, 0.14], [s * 0.48, 1.12, 0.2]], 0.026, 24, 8);
    // rear stays
    steel.limb(GR, [s * 0.3, 2.43, -1.0], [s * 0.52, 1.1, -2.3], 0.024);
    steel.sph(ST, 0.038, [s * 0.32, 2.42, -1.0], undefined, 10);
  }
  for (const z of [0.12, -0.9, -1.4, -2.3]) {
    steel.limb(GR, [-0.5, 0.44, z], [0.5, 0.44, z], 0.026);
    steel.limb(GR, [-0.5, 1.08, z], [0.5, 1.08, z], 0.024);
  }
  // main hoop
  steel.tube(GR, [[-0.52, 1.08, -1.0], [-0.5, 2.1, -1.0], [-0.3, 2.43, -1.0], [0, 2.5, -1.0], [0.3, 2.43, -1.0], [0.5, 2.1, -1.0], [0.52, 1.08, -1.0]], 0.03, 48, 8);
  chrome.limb(CH, [-0.46, 1.6, 0.14], [0.46, 1.6, 0.14], 0.02);
  // floor + seat
  cf.rbox(CF, 1.0, 0.03, 1.6, 0.012, [0, 0.46, -0.5]);
  cf.rbox(CF, 0.62, 0.9, 0.1, 0.04, [0, 1.2, -1.0], [-0.22, 0, 0]);
  cloth.rbox(DK, 0.54, 0.8, 0.08, 0.03, [0, 1.22, -0.93], [-0.22, 0, 0]);
  cf.rbox(CF, 0.6, 0.08, 0.72, 0.03, [0, 0.62, -0.6]);
  cloth.rbox(DK, 0.52, 0.07, 0.62, 0.03, [0, 0.69, -0.58]);
  for (const s of [-1, 1]) cloth.rbox(DK, 0.12, 0.3, 0.16, 0.04, [s * 0.27, 1.88, -0.98], [-0.22, 0, s * 0.15]);
  cloth.rbox(DK, 0.34, 0.26, 0.1, 0.04, [0, 1.9, -1.02], [-0.22, 0, 0]);
  // 6-point harness
  for (const s of [-1, 1]) {
    cloth.bar(HARNESS, [s * 0.18, 1.62, -0.66], [s * 0.2, 2.0, -1.02], 0.07, 0.012, [1, 0, 0]);
    cloth.bar(HARNESS, [s * 0.18, 1.62, -0.66], [0, 1.1, -0.4], 0.07, 0.012, [1, 0, 0]);
    cloth.bar(HARNESS, [s * 0.3, 0.88, -0.92], [s * 0.05, 1.0, -0.4], 0.07, 0.012, [0, 1, 0]);
    chrome.rbox(AL, 0.03, 0.03, 0.05, 0.008, [s * 0.3, 0.88, -0.93]);
  }
  cloth.bar(HARNESS, [0, 0.68, -0.5], [0, 1.0, -0.4], 0.06, 0.012, [1, 0, 0]);
  chrome.rbox(CH, 0.1, 0.09, 0.03, 0.01, [0, 1.06, -0.38]);
  chrome.cyl(RD, 0.018, 0.018, 0.02, [0, 1.06, -0.36], [PI / 2, 0, 0], 12);
  // fire bottle + hose
  steel.cyl(RD, 0.06, 0.06, 0.34, [-0.3, 1.3, -1.18], undefined, 18);
  chrome.cyl(CH, 0.03, 0.04, 0.05, [-0.3, 1.5, -1.18], undefined, 12);
  steel.tube(BK, [[-0.3, 1.52, -1.18], [-0.22, 1.62, -1.1], [-0.12, 1.55, -0.95]], 0.008, 12, 6);
  steel.rbox(GR, 0.16, 0.03, 0.04, 0.01, [-0.3, 1.2, -1.18]);
  steel.rbox(GR, 0.16, 0.03, 0.04, 0.01, [-0.3, 1.4, -1.18]);
  // dash panel, gauges, toggles
  cf.rbox(CF, 0.72, 0.26, 0.05, 0.02, [0, 1.3, 0.02], [-0.35, 0, 0]);
  for (const [gx, gy] of [[-0.22, 0], [0, 0.02], [0.22, 0]] as [number, number][]) {
    chrome.cyl(CH, 0.07, 0.07, 0.025, [gx, 1.32 + gy, 0.0], [1.2, 0, 0], 20);
    glow.cyl(0x0a1a22, 0.058, 0.058, 0.006, [gx, 1.322 + gy, -0.012], [1.2, 0, 0], 20);
  }
  for (let i = 0; i < 5; i++) {
    steel.cyl(i === 0 ? RD : AL, 0.012, 0.012, 0.035, [-0.28 + i * 0.14, 1.2, 0.03], [-0.35, 0, 0], 8);
    glow.sph(i % 2 ? 0x44ff88 : 0xff4444, 0.007, [-0.28 + i * 0.14, 1.215, 0.02], undefined, 6);
  }

  // windscreen with frame
  wind.box(0x7aa6c8, 0.64, 0.34, 0.012, [0, 1.52, 0.1], [-0.95, 0, 0]);
  for (const s of [-1, 1]) chrome.bar(CH, [s * 0.32, 1.38, 0.2], [s * 0.32, 1.66, -0.0], 0.026, 0.02, [1, 0, 0]);
  chrome.bar(CH, [-0.33, 1.66, 0.0], [0.33, 1.66, 0.0], 0.03, 0.02, [0, 0, 1]);

  /* ---------- steering wheel (rotating group) ---------- */
  steerL.tor(DK, 0.17, 0.022, [0, 0, 0], undefined, TAU, 40, 10);
  steerL.rbox(GR, 0.22, 0.1, 0.045, 0.02, [0, 0, 0]);
  steerL.cyl(AL, 0.04, 0.04, 0.08, [0, 0, 0.05], [PI / 2, 0, 0], 16);
  for (const s of [-1, 1]) {
    steerL.rbox(DK, 0.2, 0.04, 0.03, 0.012, [s * 0.1, 0, 0]);
    steerL.cyl(YEL, 0.03, 0.03, 0.13, [s * 0.17, -0.02, 0], undefined, 14);
    steerL.rbox(AL, 0.1, 0.018, 0.012, 0.006, [s * 0.11, 0.08, 0.05]);
  }
  const btn = [RD, 0x38f06a, BLUE, 0xffd23a, WH, 0xff7a00];
  btn.forEach((c, i) => steerL.cyl(c, 0.012, 0.012, 0.01, [-0.07 + (i % 3) * 0.07, -0.025 - Math.floor(i / 3) * 0.028, -0.026], [PI / 2, 0, 0], 10));

  /* ================================================================== */
  /*  C. DRIVER                                                          */
  /* ================================================================== */
  const SU = look.suit;
  cloth.sph(SU, 0.27, [0, 0.9, -0.62], [1.25, 0.7, 1.1], 14);
  cloth.add(new THREE.CapsuleGeometry(0.27, 0.36, 8, 18), SU, [0, 1.32, -0.74], [-0.2, 0, 0], [1.2, 1, 0.85]);
  cloth.add(new THREE.CapsuleGeometry(0.2, 0.12, 6, 14), YEL, [0, 1.35, -0.6], [-0.2, 0, 0], [1.1, 1, 0.4]); // chest patch
  for (const s of [-1, 1]) {
    cloth.sph(YEL, 0.1, [s * 0.34, 1.56, -0.78], [1, 0.8, 1], 12); // shoulder pads
    const sh: V3 = [s * 0.34, 1.56, -0.78];
    const el: V3 = [s * 0.46, 1.3, -0.42];
    const wr: V3 = [s * 0.19, 1.42, -0.12];
    cloth.limb(SU, sh, el, 0.085, 0.07, 12);
    cloth.limb(SU, el, wr, 0.07, 0.058, 12);
    cloth.sph(SU, 0.075, el, undefined, 10);
    cloth.torAxis(YEL, 0.075, 0.012, lerp3(sh, el, 0.5), [el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]], 18, 6);
    cloth.torAxis(YEL, 0.062, 0.012, lerp3(el, wr, 0.8), [wr[0] - el[0], wr[1] - el[1], wr[2] - el[2]], 18, 6);
    cloth.sph(BK, 0.075, [wr[0], wr[1] - 0.01, wr[2] + 0.02], [1, 0.9, 1.1], 12); // glove
    for (let f = 0; f < 4; f++) cloth.cap(BK, 0.015, 0.05, [wr[0] + s * 0.0, wr[1] - 0.03 - f * 0.002, wr[2] + 0.07 - f * 0.026], [0, 0, PI / 2], undefined);
    cloth.sph(YEL, 0.04, [wr[0], wr[1] + 0.045, wr[2] + 0.02], [1, 0.5, 1], 8); // knuckle guard
    // thighs
    cloth.limb(SU, [s * 0.18, 0.88, -0.62], [s * 0.2, 0.8, 0.0], 0.1, 0.085, 10);
    // HANS yoke
    cf.rbox(CF, 0.17, 0.04, 0.36, 0.015, [s * 0.2, 1.67, -0.76], [0, 0, s * -0.2]);
    cloth.limb(HARNESS, [s * 0.15, 1.68, -0.82], [s * 0.22, 1.9, -0.8], 0.008);
  }
  cloth.tor(YEL, 0.14, 0.04, [0, 1.73, -0.76], [PI / 2, 0, 0], TAU, 20, 8); // collar

  // helmet
  const HC: V3 = [0, 1.98, -0.74];
  const HS: V3 = [1, 1.02, 1.1];
  paint.sph(look.helmet, 0.29, HC, HS, 36);
  paint.sph(look.helmet, 0.2, [0, 1.86, -0.56], [1.05, 0.85, 0.9], 20);
  cf.rbox(CF, 0.2, 0.12, 0.14, 0.04, [0, 1.8, -0.47]);
  glass.add(new THREE.SphereGeometry(0.296, 40, 20, PI / 2 - 1.0, 2.0, 0.98, 1.0), BK, HC, undefined, HS);
  glass.add(new THREE.SphereGeometry(0.302, 40, 20, PI / 2 - 0.86, 1.72, 1.04, 0.84), 0x0b1a2e, HC, undefined, HS);
  cf.rbox(CF, 0.3, 0.02, 0.18, 0.008, [0, 2.08, -1.0], [-0.3, 0, 0]);
  for (const s of [-1, 1]) {
    cf.rbox(CF, 0.012, 0.09, 0.06, 0.004, [s * 0.07, 2.05, -0.98]);
    chrome.sph(CH, 0.014, [s * 0.288, 1.99, -0.62], undefined, 8); // visor pivot screws
    const hb = new THREE.ExtrudeGeometry(boltShape(), { depth: 0.024, bevelEnabled: false });
    hb.rotateY(s * (PI / 2));
    paint.add(hb, BLK, [s * 0.268, 2.0, -0.76], undefined, [1, 0.26, 0.22]);
    chrome.rbox(CH, 0.05, 0.016, 0.11, 0.006, [s * 0.1, 2.26, -0.72], [0, 0, s * 0.25]);
  }
  chrome.rbox(CH, 0.07, 0.016, 0.16, 0.006, [0, 2.275, -0.74]);
  steel.limb(ST, [0.1, 2.24, -0.86], [0.1, 2.55, -0.9], 0.006);
  glow.sph(0xff2a2a, 0.018, [0.1, 2.56, -0.9], undefined, 8);

  /* ================================================================== */
  /*  D. ENGINE + BLOWER + HEADERS                                       */
  /* ================================================================== */
  const EZ = -1.8;
  steel.rbox(GR, 0.7, 0.16, 1.0, 0.04, [0, 0.62, EZ]);
  steel.rbox(IRON, 0.78, 0.46, 0.98, 0.05, [0, 0.95, EZ]);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) steel.rbox(GR, 0.02, 0.3, 0.08, 0.008, [s * 0.4, 0.95, EZ - 0.4 + i * 0.16]);
    steel.rbox(0x2f333d, 0.3, 0.3, 1.0, 0.05, [s * 0.42, 1.22, EZ], [0, 0, -s * 0.35]);
    chrome.rbox(AL, 0.22, 0.1, 0.9, 0.03, [s * 0.5, 1.42, EZ], [0, 0, -s * 0.35]);
    for (let i = 0; i < 9; i++) chrome.rbox(AL, 0.24, 0.03, 0.045, 0.01, [s * 0.5, 1.48, EZ - 0.4 + i * 0.1], [0, 0, -s * 0.35]);
    chrome.cyl(CH, 0.04, 0.04, 0.04, [s * 0.52, 1.5, EZ + 0.28], [0, 0, -s * 0.35], 14);
    for (let i = 0; i < 4; i++) chrome.cyl(CH, 0.012, 0.012, 0.02, [s * 0.44, 1.5, EZ - 0.35 + i * 0.24], [0, 0, 0], 8);
    // headers: four zoomies per side with a tempered heat gradient
    for (let i = 0; i < 4; i++) {
      const z0 = -1.35 - i * 0.3;
      steel.rbox(ST, 0.05, 0.12, 0.1, 0.012, [s * 0.52, 1.2, z0]); // flange
      steel.tube(heatColor, [[s * 0.52, 1.2, z0], [s * 0.62, 1.22, z0 - 0.01], [s * 0.68, 1.5, z0 - 0.05], [s * 0.68, 1.85, z0 - 0.14], [s * 0.62, 2.12, z0 - 0.36]], 0.032, 40, 10);
      {
        const a: V3 = [s * 0.68, 1.85, z0 - 0.14];
        const b: V3 = [s * 0.62, 2.12, z0 - 0.36];
        const d = vec([b[0] - a[0], b[1] - a[1], b[2] - a[2]]).normalize();
        steel.limb(0xa9c8ff, [b[0] - d.x * 0.05, b[1] - d.y * 0.05, b[2] - d.z * 0.05], [b[0] + d.x * 0.07, b[1] + d.y * 0.07, b[2] + d.z * 0.07], 0.034, 0.054, 14);
        steel.limb(0x050506, [b[0] + d.x * 0.06, b[1] + d.y * 0.06, b[2] + d.z * 0.06], [b[0] + d.x * 0.075, b[1] + d.y * 0.075, b[2] + d.z * 0.075], 0.044, 0.044, 12);
      }
    }
  }
  // supercharger
  chrome.rbox(AL, 0.6, 0.3, 0.78, 0.06, [0, 1.62, EZ]);
  for (let i = 0; i < 7; i++) chrome.rbox(AL, 0.62, 0.03, 0.05, 0.01, [0, 1.79, EZ - 0.3 + i * 0.1]);
  steel.cyl(GR, 0.13, 0.13, 0.16, [0, 1.62, EZ + 0.45], [PI / 2, 0, 0], 24);
  chrome.rbox(AL, 0.5, 0.14, 0.62, 0.04, [0, 1.92, EZ]);
  chrome.cyl(CH, 0.25, 0.21, 0.55, [0, 2.1, EZ + 0.05], [PI / 2, 0, 0], 28, true);
  steel.cyl(0x050506, 0.2, 0.2, 0.02, [0, 2.1, EZ - 0.2], [PI / 2, 0, 0], 22);
  chrome.limb(CH, [-0.21, 2.1, EZ + 0.33], [0.21, 2.1, EZ + 0.33], 0.008);
  chrome.limb(CH, [0, 1.89, EZ + 0.33], [0, 2.31, EZ + 0.33], 0.008);
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) chrome.cyl(AL, 0.03, 0.036, 0.1, [s * 0.18, 2.03, EZ - 0.2 + i * 0.16], undefined, 10);
  }
  // blower belt (stadium loop around two pulleys)
  const bz = EZ + 0.54;
  const belt: V3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = PI * (i / 6);
    belt.push([Math.cos(a) * 0.1, 1.62 + Math.sin(a) * 0.1, bz]);
  }
  for (let i = 0; i <= 6; i++) {
    const a = PI + PI * (i / 6);
    belt.push([Math.cos(a) * 0.12, 0.95 + Math.sin(a) * 0.12, bz]);
  }
  rubber.tube(0x0c0c0e, belt, 0.018, 48, 6, true);
  steel.cyl(ST, 0.1, 0.1, 0.05, [0, 1.62, bz], [PI / 2, 0, 0], 20);
  steel.cyl(ST, 0.12, 0.12, 0.05, [0, 0.95, bz], [PI / 2, 0, 0], 22);
  // nitrous bottles + braided lines + pump
  for (const s of [-1, 1]) {
    steel.cyl(BLUE, 0.095, 0.095, 0.55, [s * 0.66, 1.02, -2.28], [PI / 2, 0, 0], 20);
    steel.sph(BLUE, 0.095, [s * 0.66, 1.02, -2.0], undefined, 14);
    chrome.cyl(CH, 0.03, 0.04, 0.06, [s * 0.66, 1.02, -2.58], [PI / 2, 0, 0], 12);
    chrome.torAxis(RD, 0.1, 0.012, [s * 0.66, 1.02, -2.2], [0, 0, 1], 24, 6);
    steel.tube(RD, [[s * 0.66, 1.1, -2.58], [s * 0.7, 1.28, -2.45], [s * 0.6, 1.4, -2.2], [s * 0.5, 1.45, -1.9]], 0.012, 24, 6);
    chrome.cyl(CH, 0.018, 0.018, 0.03, [s * 0.5, 1.45, -1.9], [0.4, 0, 0], 8);
    steel.cyl(AL, 0.05, 0.05, 0.14, [s * 0.4, 0.78, -2.15], [PI / 2, 0, 0], 14);
    steel.tube(BLUE, [[s * 0.4, 0.84, -2.15], [s * 0.36, 1.0, -2.0], [s * 0.28, 1.25, -1.8]], 0.011, 18, 6);
  }
  // plasma coil tower (animated glow)
  chrome.cyl(CH, 0.1, 0.13, 0.12, [0, 1.6, -2.52], undefined, 18);
  for (let i = 0; i < 6; i++) chrome.tor(CP, 0.095, 0.014, [0, 1.74 + i * 0.1, -2.52], [PI / 2, 0, 0], TAU, 22, 6);
  chrome.sph(CH, 0.06, [0, 2.3, -2.52], undefined, 12);
  const coilGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.55, 16, 1, true);
  coilGeo.translate(0, 1.99, -2.52);

  /* ================================================================== */
  /*  E. REAR END: plate, axle, links, coilovers, wing, chute, bars      */
  /* ================================================================== */
  steel.rbox(GR, 1.1, 0.7, 0.05, 0.02, [0, 1.0, -2.45]);
  for (let i = 0; i < 14; i++) {
    const th = (i / 14) * TAU;
    chrome.cyl(CH, 0.014, 0.014, 0.02, [Math.cos(th) * 0.47, 1.0 + Math.sin(th) * 0.28, -2.48], [PI / 2, 0, 0], 6);
  }
  for (let i = 0; i < 14; i++) tailL.box(0xff2a2a, 0.055, 0.04, 0.02, [-0.46 + i * 0.0708, 0.72, -2.485]);
  tailL.rbox(0xff3a2a, 0.2, 0.05, 0.02, 0.01, [0, 0.8, -2.485]);
  // rear axle, pumpkin, links
  const RAZ = -2.85;
  steel.limb(GR, [-1.05, 0.86, RAZ], [1.05, 0.86, RAZ], 0.075);
  steel.sph(ST, 0.2, [0, 0.86, RAZ], [1, 1, 0.85], 20);
  chrome.cyl(CH, 0.17, 0.17, 0.03, [0, 0.86, RAZ - 0.17], [PI / 2, 0, 0], 28);
  for (let i = 0; i < 12; i++) {
    const th = (i / 12) * TAU;
    chrome.cyl(AL, 0.012, 0.012, 0.02, [Math.cos(th) * 0.14, 0.86 + Math.sin(th) * 0.14, RAZ - 0.19], [PI / 2, 0, 0], 6);
  }
  steel.limb(GR, [0, 0.86, RAZ + 0.2], [0, 0.9, -2.5], 0.04); // driveshaft
  for (const s of [-1, 1]) {
    steel.limb(GR, [s * 0.35, 0.72, RAZ + 0.05], [s * 0.42, 0.5, -2.0], 0.034);
    steel.limb(GR, [s * 0.28, 1.04, RAZ + 0.05], [s * 0.4, 1.22, -2.25], 0.03);
    chrome.sph(CH, 0.03, [s * 0.35, 0.72, RAZ + 0.05], undefined, 8);
    chrome.sph(CH, 0.03, [s * 0.42, 0.5, -2.0], undefined, 8);
    // coilovers: damper, shaft, yellow spring, reservoir
    const a: V3 = [s * 0.5, 0.95, RAZ + 0.08];
    const b: V3 = [s * 0.42, 1.58, -2.48];
    chrome.limb(AL, a, lerp3(a, b, 0.46), 0.034);
    chrome.limb(CH, lerp3(a, b, 0.46), lerp3(a, b, 0.96), 0.016);
    steel.tube(YEL, helixPts(lerp3(a, b, 0.1), lerp3(a, b, 0.86), 0.062, 9), 0.0085, 110, 6);
    steel.cyl(RD, 0.028, 0.028, 0.12, [s * 0.62, 1.2, -2.7], undefined, 10);
    steel.tube(BLK, [[s * 0.62, 1.14, -2.7], [s * 0.56, 1.0, -2.78], lerp3(a, b, 0.25)], 0.007, 12, 5);
  }
  steel.limb(GR, [-0.9, 0.7, -2.7], [0.2, 0.62, -2.5], 0.022); // panhard
  // parachute pack
  cloth.cyl(0xff7a00, 0.2, 0.2, 0.5, [0, 1.28, -2.82], [PI / 2, 0, 0], 24);
  cloth.cyl(BK, 0.205, 0.205, 0.04, [0, 1.28, -2.62], [PI / 2, 0, 0], 24);
  cloth.cyl(BK, 0.205, 0.205, 0.04, [0, 1.28, -3.02], [PI / 2, 0, 0], 24);
  cloth.sph(0xff7a00, 0.2, [0, 1.28, -3.07], [1, 1, 0.3], 14);
  chrome.tor(RD, 0.04, 0.008, [0, 1.52, -2.82], [0, PI / 2, 0], TAU, 14, 5);
  steel.limb(RD, [0, 1.48, -2.82], [0, 1.52, -2.82], 0.006);
  // nitro nozzles
  for (const s of [-1, 1]) {
    chrome.cyl(CH, 0.07, 0.13, 0.3, [s * 0.36, 1.2, -2.62], [PI / 2, 0, 0], 24);
    steel.cyl(0x0a0a0c, 0.1, 0.1, 0.02, [s * 0.36, 1.2, -2.77], [PI / 2, 0, 0], 20);
    chrome.torAxis(CH, 0.13, 0.014, [s * 0.36, 1.2, -2.76], [0, 0, 1], 28, 8);
  }
  // rear wing
  cf.add(airfoilGeo(0.6, 2.9, 0.12, 0.07, true), CF, [0, 2.4, -3.7]);
  cf.rbox(CF, 2.9, 0.03, 0.025, 0.008, [0, 2.4, -4.31]);
  for (const s of [-1, 1]) {
    cf.rbox(CF, 0.05, 0.8, 0.95, 0.02, [s * 1.46, 2.42, -4.1]);
    for (let i = 0; i < 4; i++) steel.rbox(BK, 0.058, 0.04, 0.4, 0.012, [s * 1.46, 2.2 + i * 0.11, -4.0], [0, 0, 0]);
    cf.rbox(CF, 0.05, 0.12, 0.2, 0.01, [s * 1.46, 2.86, -4.5]);
    const eb = new THREE.ExtrudeGeometry(boltShape(), { depth: 0.012, bevelEnabled: false });
    eb.rotateY(s * (PI / 2));
    paint.add(eb, YEL, [s * 1.49, 2.64, -4.12], undefined, [1, 0.3, 0.3]);
    // posts
    cf.bar(CF, [s * 0.5, 1.45, -2.5], [s * 0.5, 2.35, -3.8], 0.12, 0.03, [1, 0, 0]);
    cf.bar(CF, [s * 0.5, 1.2, -2.5], [s * 0.54, 2.3, -3.9], 0.08, 0.025, [1, 0, 0]);
    chrome.sph(CH, 0.03, [s * 0.5, 2.35, -3.8], undefined, 8);
  }
  cf.rbox(CF, 0.1, 0.5, 0.45, 0.02, [0, 2.15, -3.75]);
  // DRS flap (separate pivot)
  flapC.rbox(CF, 2.82, 0.025, 0.02, 0.006, [0, 0, -0.36]);
  flapC.rbox(CF, 0.04, 0.05, 0.3, 0.01, [-0.5, 0.03, -0.12]);
  flapC.rbox(CF, 0.04, 0.05, 0.3, 0.01, [0.5, 0.03, -0.12]);
  // wheelie bars
  for (const s of [-1, 1]) {
    const p0: V3 = [s * 0.52, 0.95, -2.5];
    const p1: V3 = [s * 0.72, 0.5, -3.85];
    const p2: V3 = [s * 1.0, 0.24, -5.2];
    steel.limb(ST, p0, p1, 0.03);
    steel.limb(ST, p1, p2, 0.032);
    steel.limb(ST, [s * 0.52, 0.62, -2.5], p1, 0.02);
    chrome.sph(CH, 0.036, p0, undefined, 10);
    chrome.sph(CH, 0.036, p1, undefined, 10);
    steel.rbox(GR, 0.1, 0.12, 0.16, 0.02, [s * 1.0, 0.3, -5.22]);
  }
  steel.limb(ST, [-0.74, 0.5, -3.85], [0.74, 0.5, -3.85], 0.026);
  steel.limb(ST, [-0.92, 0.3, -4.7], [0.92, 0.3, -4.7], 0.026);
  // diffuser / rear tray
  cf.rbox(CF, 1.0, 0.03, 0.6, 0.01, [0, 0.48, -2.62], [0.15, 0, 0]);

  /* ================================================================== */
  /*  F. FRONT: wing + suspension + hubs                                 */
  /* ================================================================== */
  cf.add(airfoilGeo(0.32, 1.9, 0.1, 0.06, true), CF, [0, 0.3, 3.35]);
  flapL.add(airfoilGeo(0.2, 1.84, 0.1, 0.05, true), YEL, [0, 0.4, 3.08]);
  for (const s of [-1, 1]) {
    cf.rbox(CF, 0.04, 0.24, 0.52, 0.016, [s * 0.97, 0.34, 3.2]);
    const fb = new THREE.ExtrudeGeometry(boltShape(), { depth: 0.01, bevelEnabled: false });
    fb.rotateY(s * (PI / 2));
    paint.add(fb, YEL, [s * 0.995, 0.36, 3.2], undefined, [1, 0.14, 0.14]);
    cf.bar(CF, [s * 0.16, 0.72, 3.02], [s * 0.16, 0.36, 3.22], 0.08, 0.025, [1, 0, 0]);
    const hubTop: V3 = [s * 0.84, 0.52, 2.3];
    const hubBot: V3 = [s * 0.84, 0.22, 2.3];
    const hubRear: V3 = [s * 0.84, 0.4, 2.15];
    steel.limb(GR, hubTop, [s * 0.3, 0.78, 2.08], 0.016);
    steel.limb(GR, hubTop, [s * 0.3, 0.78, 2.52], 0.016);
    steel.limb(GR, hubBot, [s * 0.34, 0.34, 2.06], 0.018);
    steel.limb(GR, hubBot, [s * 0.34, 0.34, 2.54], 0.018);
    steel.limb(GR, hubRear, [s * 0.18, 0.42, 1.95], 0.012);
    steel.limb(ST, [s * 0.82, 0.5, 2.3], [s * 0.34, 0.9, 2.2], 0.014);
    for (const hp of [hubTop, hubBot, hubRear]) chrome.sph(CH, 0.022, hp, undefined, 8);
  }

  /* ================================================================== */
  /*  G. PIVOTS: wheels                                                  */
  /* ================================================================== */
  const FP = wheelParts(true, look);
  const RP = wheelParts(false, look);
  const tireTexF = keepTex(tireTexture(0.757, 'VOLTSTREAK', '4.5/26-17  SPINDLE', hexStr(YEL)));
  const tireTexR = keepTex(tireTexture(0.741, 'VOLTSTREAK  SLICK', '33.0 / 17.0 – 15', hexStr(YEL)));
  const ringMatF = new THREE.MeshStandardMaterial({ map: tireTexF, transparent: true, alphaTest: 0.04, roughness: 0.85, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ringMatR = new THREE.MeshStandardMaterial({ map: tireTexR, transparent: true, alphaTest: 0.04, roughness: 0.85, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  // static front hub hardware (caliper, upright, stub axle) built per side
  const hubGeo = (s: number) => {
    const cal = new Layer();
    const hub = new Layer();
    const al = -0.78;
    const rc = 0.185;
    cal.rbox(RD, 0.09, 0.075, 0.15, 0.016, [s * 0.012, Math.cos(al) * rc, Math.sin(al) * rc], [al, 0, 0]);
    cal.cyl(BK, 0.01, 0.01, 0.02, [s * 0.062, Math.cos(al) * (rc + 0.03), Math.sin(al) * (rc + 0.03) + 0.04], [0, 0, PI / 2], 8);
    cal.cyl(BK, 0.01, 0.01, 0.02, [s * 0.062, Math.cos(al) * (rc + 0.03), Math.sin(al) * (rc + 0.03) - 0.04], [0, 0, PI / 2], 8);
    hub.cyl(ST, 0.025, 0.025, 0.34, [-s * 0.1, 0, 0], undefined, 12);
    hub.limb(ST, [0, 0, 0], [-s * 0.5, 0, 0], 0.03);
    hub.limb(BLUE, [s * 0.04, Math.cos(al) * rc, Math.sin(al) * rc - 0.02], [-s * 0.3, Math.cos(al) * rc + 0.1, Math.sin(al) * rc - 0.12], 0.008, 0.008, 6);
    return { cal: cal.merged(), hub: hub.merged() };
  };

  const wheelsOut: THREE.Object3D[] = [];
  const frontPivots: THREE.Group[] = [];
  const spinners: { g: THREE.Object3D; r: number }[] = [];
  const bodyMeshes: THREE.Mesh[] = [];
  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  body.position.z = ZSHIFT;

  const mkWheel = (P: WheelParts, front: boolean, s: number, x: number, y: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = new THREE.Group();
    const inner = new THREE.Group();
    if (s < 0) inner.rotation.y = PI;
    inner.add(new THREE.Mesh(P.rubber, mk.rubber), new THREE.Mesh(P.chrome, mk.chrome), new THREE.Mesh(P.steel, mk.steel), new THREE.Mesh(P.paint, mk.paint), new THREE.Mesh(P.ring, front ? ringMatF : ringMatR));
    spin.add(inner);
    pivot.add(spin);
    if (front) {
      const h = hubGeo(s);
      if (h.cal) pivot.add(new THREE.Mesh(h.cal, mk.paint));
      if (h.hub) pivot.add(new THREE.Mesh(h.hub, mk.steel));
      frontPivots.push(pivot);
    }
    body.add(pivot);
    wheelsOut.push(spin);
    spinners.push({ g: spin, r: P.R });
  };
  mkWheel(FP, true, 1, 0.88, 0.37, 2.3);
  mkWheel(FP, true, -1, -0.88, 0.37, 2.3);
  mkWheel(RP, false, 1, 1.3, 0.86, RAZ);
  mkWheel(RP, false, -1, -1.3, 0.86, RAZ);

  // wheelie-bar casters
  const wbR = new Layer();
  const wbC = new Layer();
  wbR.cyl(0x16171b, 0.2, 0.2, 0.14, [0, 0, 0], [0, 0, PI / 2], 28);
  wbC.cyl(CH, 0.12, 0.12, 0.16, [0, 0, 0], [0, 0, PI / 2], 18);
  wbC.cyl(GD, 0.05, 0.05, 0.18, [0, 0, 0], [0, 0, PI / 2], 12);
  const wbRG = wbR.merged();
  const wbCG = wbC.merged();
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * 1.0, 0.2, -5.25);
    if (wbRG) g.add(new THREE.Mesh(wbRG, mk.rubber));
    if (wbCG) g.add(new THREE.Mesh(wbCG, mk.chrome));
    body.add(g);
    spinners.push({ g, r: 0.2 });
  }

  /* ================================================================== */
  /*  H. ASSEMBLE MESHES                                                 */
  /* ================================================================== */
  const addMesh = (geo: THREE.BufferGeometry | null, mat: THREE.Material) => {
    if (!geo) return null;
    const m = new THREE.Mesh(geo, mat);
    body.add(m);
    bodyMeshes.push(m);
    return m;
  };
  addMesh(fuseGeo, mk.fuse);
  addMesh(paint.merged(), mk.paint);
  const cfGeo = cf.merged();
  if (cfGeo) {
    // box-project UVs so the carbon weave tiles evenly on every face
    const pos = cfGeo.attributes.position;
    const nor = cfGeo.attributes.normal;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(nor.getX(i));
      const ay = Math.abs(nor.getY(i));
      const az = Math.abs(nor.getZ(i));
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      let u: number;
      let v: number;
      if (ay >= ax && ay >= az) {
        u = x;
        v = z;
      } else if (ax >= az) {
        u = z;
        v = y;
      } else {
        u = x;
        v = y;
      }
      uv[i * 2] = u * 3;
      uv[i * 2 + 1] = v * 3;
    }
    cfGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  addMesh(cfGeo, mk.carbon);
  addMesh(chrome.merged(), mk.chrome);
  addMesh(steel.merged(), mk.steel);
  addMesh(rubber.merged(), mk.rubber);
  addMesh(glass.merged(), mk.glass);
  const windMesh = addMesh(wind.merged(), mk.wind);
  if (windMesh) windMesh.renderOrder = 3;
  addMesh(glow.merged(), mk.glow);
  addMesh(cloth.merged(), mk.cloth);
  addMesh(tailL.merged(), mk.tail);
  const coil = new THREE.Mesh(coilGeo, mk.coil);
  body.add(coil);

  // DRS flap pivot
  const flap = new THREE.Group();
  flap.position.set(0, 2.53, -4.2);
  addMesh(flapL.merged(), mk.paint); // front-wing flap
  const rearFlapL = new Layer();
  rearFlapL.add(airfoilGeo(0.36, 2.82, 0.1, 0.05, true), YEL, [0, 0, 0]);
  const rfg = rearFlapL.merged();
  if (rfg) flap.add(new THREE.Mesh(rfg, mk.paint));
  const fcg = flapC.merged();
  if (fcg) flap.add(new THREE.Mesh(fcg, mk.carbon));
  body.add(flap);

  // steering wheel pivot
  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 1.42, -0.06);
  steerPivot.rotation.x = 0.64;
  const steering = new THREE.Group();
  const sg = steerL.merged();
  if (sg) steering.add(new THREE.Mesh(sg, mk.steer));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.05), mk.screen);
  scr.position.set(0, 0.046, -0.028);
  scr.rotation.y = PI;
  steering.add(scr);
  steerPivot.add(steering);
  body.add(steerPivot);

  /* ---------- decals ---------- */
  const decalMats: THREE.Material[] = [];
  const decal = (tex: THREE.Texture, w: number, h: number, pos: V3, xAxis: V3, yAxis: V3) => {
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, metalness: 0.1, envMap: env, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
    decalMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    const X = vec(xAxis).normalize();
    const Y = vec(yAxis).normalize();
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)));
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.renderOrder = 2;
    body.add(mesh);
  };
  const wingStrip = keepTex(stripTexture('VOLTSTREAK  ·  V-9  ·  NITRO COLA', '#0b0c10', '#ffd23f', 1024, 160, '#ff7a00'));
  decal(wingStrip, 2.0, 0.3, [0, 2.52, -3.97], [-1, 0, 0], [0, 0, 1]);
  const roundel = keepTex(roundelTexture(look.number, '#0b0c10', '#ffffff'));
  decal(roundel, 0.4, 0.4, [1.4875, 2.5, -4.06], [0, 0, -1], [0, 1, 0]);
  decal(roundel, 0.4, 0.4, [-1.4875, 2.5, -4.06], [0, 0, 1], [0, 1, 0]);
  const plate = keepTex(stripTexture('BOLT · ' + String(look.number).padStart(2, '0'), '#ffd23f', '#0b0c10', 512, 128, '#0b0c10'));
  decal(plate, 0.5, 0.15, [0, 0.9, -2.49], [-1, 0, 0], [0, 1, 0]);

  /* ---------- flames, underglow ---------- */
  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa020, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameGeo = new THREE.ConeGeometry(0.24, 1.5, 10);
  for (const s of [-1, 1]) {
    const fl = new THREE.Mesh(flameGeo, flameMat);
    fl.rotation.x = -PI / 2;
    fl.position.set(s * 0.36, 1.2, -2.77 - 0.75);
    fl.visible = false;
    body.add(fl);
    flames.push(fl);
  }
  const glowGeo = new THREE.PlaneGeometry(1.5, 7).rotateX(-PI / 2);
  const underglow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xffb400, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  underglow.position.set(0, 0.1, -0.6);
  body.add(underglow);

  /* ---------- root ---------- */
  const root = new THREE.Group();
  const lift = new THREE.Group();
  root.add(lift);
  lift.add(body);

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 8.2), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.06;
  shadow.renderOrder = 2;
  root.add(shadow);

  const bubble = new THREE.Mesh(new THREE.SphereGeometry(3.3, 28, 18), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.24, depthWrite: false }));
  bubble.position.y = 1.2;
  bubble.visible = false;
  lift.add(bubble);

  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 2.6, 8.4),
    new THREE.MeshStandardMaterial({ color: 0xaee9ff, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.1, emissive: 0x3ab6e6, emissiveIntensity: 0.35 }),
  );
  ice.position.y = 1.3;
  ice.visible = false;
  lift.add(ice);

  /* ---------- live animation ---------- */
  let flapOpen = 0;
  const tick = (k: Kart, time: number, dt: number) => {
    const base = k.frozenT > 0 ? 0 : k.wheelRot;
    for (const sp of spinners) sp.g.rotation.x = base * (0.55 / sp.r);
    const boost = k.boostT > 0 || k.starT > 0;
    flapOpen = damp(flapOpen, boost || Math.abs(k.speed) > 38 ? 1 : 0, 7, dt);
    flap.rotation.x = 0.5 * flapOpen;
    const braking = k.input.brake > 0.1 && k.speed > 0.5;
    mk.tail.color.setRGB(braking ? 1 : 0.5, braking ? 0.08 : 0.02, braking ? 0.06 : 0.02);
    const p = 0.5 + 0.5 * Math.sin(time * 16);
    mk.coil.color.setRGB(1, 0.78 + 0.2 * p, boost ? 0.5 + 0.5 * p : 0.12 + 0.25 * p);
    mk.coil.opacity = boost ? 1 : 0.8;
    body.position.y = Math.sin(time * 61) * (Math.min(1, Math.abs(k.speed) / 40) * 0.004 + (boost ? 0.006 : 0));
    underglow.visible = true;
  };

  const tune = (night: boolean) => envMats.forEach((m, i) => (m.envMapIntensity = envBase[i] * (night ? 0.5 : 1)));

  const allMats: THREE.Material[] = [...Object.values(mk), ringMatF, ringMatR, ...decalMats];
  const stats = triCount(root);
  lastTris = stats.tris;

  const model: KartModel = {
    root,
    lift,
    shadow,
    frontPivots,
    wheels: wheelsOut,
    steering,
    flames,
    bubble,
    ice,
    auraMats: [mk.paint, mk.fuse, mk.carbon],
    mats: allMats,
    decalMats,
    ghostOn: false,
    scale: 1,
    tick,
    tune,
    info: { name: 'Voltstreak V-9', tris: stats.tris, meshes: stats.meshes },
    dispose: () => {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      allMats.forEach((m) => m.dispose());
      flameMat.dispose();
      (bubble.material as THREE.Material).dispose();
      (ice.material as THREE.Material).dispose();
      (underglow.material as THREE.Material).dispose();
      ownTex.forEach((t) => t.dispose());
      void bodyMeshes;
    },
  };
  return model;
}

let shadowTexCache: THREE.CanvasTexture | null = null;
function shadowTexture() {
  if (shadowTexCache) return shadowTexCache;
  const { c, g } = mkCanvas(64, 128);
  const grd = g.createRadialGradient(32, 64, 4, 32, 64, 62);
  grd.addColorStop(0, 'rgba(0,0,0,0.7)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.32)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  shadowTexCache = toTex(c, false);
  return shadowTexCache;
}

registerDll({
  name: 'bolt3d.dll',
  version: '1.0.0',
  description: 'Hero asset #1 — Bolt\'s Voltstreak V-9: 100+ part dragster with PBR clearcoat, livery, DRS wing, headers & animated parts.',
  layer: 'render',
  sizeKB: 58,
  exports: ['buildBoltModel', 'BOLT_SPECS', 'BOLT_CALLOUTS'],
  stats: () => `${boltBuilt} built, ${lastTris.toLocaleString()} triangles`,
});
