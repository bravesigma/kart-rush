import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { damp } from './mathx.dll';
import {
  Layer, PI, TAU, airfoilGeo, carbonTextures, heatColor, mkCanvas, roundelTexture, screenTexture,
  stripTexture, studioEnv, tireTexture, toTex, triCount,
} from './forge.dll';
import { canvasTex } from './textures.dll';
import type { Kart } from './types';
import type { KartLook, KartModel } from './karts3d.dll';

let built = 0;
let lastTris = 0;
const SCALE = 0.9;
const BK = 0x0a0b12;
const DK = 0x101726;
const ST = 0xc4d0df;
const CF = 0xffffff;
const CY = 0x3dd9ff;

export interface Callout { id: string; title: string; text: string; view: string; }

export const BLUECOMET_SPECS: [string, string][] = [
  ['Chassis', 'Widebody mountain coupe · stitch-welded shell · half cage · slammed drift stance'],
  ['Powertrain', 'Twin-cam turbo straight-six · front-mount intercooler · anti-lag pop tune'],
  ['Steering', 'Angle kit, deep lock and hydraulic handbrake built for absurd entries'],
  ['Aero', 'Swan-neck wing, front splitter, canards and rear diffuser tunnels'],
  ['Livery', 'Midnight gradient, comet stripe, star-speckle pearl and roundel #22'],
];

export const BLUECOMET_CALLOUTS: Callout[] = [
  { id: 'front', title: 'Intercooler nose', text: 'Huge front-mount intercooler, brake ducts and splitter for high-speed entries.', view: 'nose' },
  { id: 'wheel', title: 'Deep-dish drift wheels', text: 'Riveted lips, stretched tyres, drilled rotors and a hydraulic-angle front end.', view: 'frontWheel' },
  { id: 'cockpit', title: 'Driver office', text: 'Bucket seat, suede wheel, handbrake tower, gauge pod and a no-nonsense half cage.', view: 'cockpit' },
  { id: 'rear', title: 'Swan-neck wing', text: 'High-mounted wing and diffuser tunnels balance the car mid-slide.', view: 'wing' },
  { id: 'driver', title: 'Kuro', text: 'Visor down, shoulders loose, hands relaxed. Every motion says midnight mountain specialist.', view: 'driver' },
];

function liveryTexture(look: KartLook) {
  const W = 1024;
  const H = 2048;
  const { c, g } = mkCanvas(W, H);
  const top = new THREE.Color(look.color).lerp(new THREE.Color(0xffffff), 0.18);
  const base = new THREE.Color(look.color);
  const low = new THREE.Color(look.color).multiplyScalar(0.58);
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#' + top.getHexString());
  gr.addColorStop(0.45, '#' + base.getHexString());
  gr.addColorStop(1, '#' + low.getHexString());
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // pearl stars
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const a = Math.random();
    g.fillStyle = a < 0.55 ? 'rgba(255,255,255,0.08)' : a < 0.8 ? 'rgba(90,220,255,0.06)' : 'rgba(150,160,255,0.05)';
    g.fillRect(x, y, 2, 2);
  }
  // comet stripe
  g.strokeStyle = '#ffffff';
  g.lineWidth = 28;
  g.beginPath();
  g.moveTo(W * 0.18, H * 0.72);
  g.bezierCurveTo(W * 0.34, H * 0.66, W * 0.56, H * 0.56, W * 0.84, H * 0.32);
  g.stroke();
  g.strokeStyle = '#3dd9ff';
  g.lineWidth = 10;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(W * 0.22, H * 0.77);
  g.bezierCurveTo(W * 0.38, H * 0.72, W * 0.58, H * 0.62, W * 0.83, H * 0.38);
  g.stroke();
  // check strip at the rocker
  const sq = 24;
  for (let x = 0; x < W; x += sq) {
    for (let r = 0; r < 2; r++) {
      g.fillStyle = (x / sq + r) % 2 ? '#111' : '#fff';
      g.fillRect(x, H - 140 + r * sq, sq, sq);
    }
  }
  // side text + roundels
  const side = (left: boolean, text: string, d: number, h: number, size: number, color: string) => {
    g.save();
    g.translate(left ? W * 0.24 + h : W * 0.76 - h, d);
    g.rotate(left ? PI / 2 : -PI / 2);
    g.fillStyle = color;
    g.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 0, 0);
    g.restore();
  };
  for (const left of [true, false]) {
    side(left, 'BLUE COMET', 1360, 30, 66, '#ffffff');
    side(left, 'MIDNIGHT SPECIALIST', 1360, 82, 28, '#3dd9ff');
    const x = left ? W * 0.24 + 8 : W * 0.76 - 8;
    const y = 1690;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x, y, 94, 0, TAU); g.fill();
    g.fillStyle = '#0f172a';
    g.beginPath(); g.arc(x, y, 80, 0, TAU); g.fill();
    g.fillStyle = '#3dd9ff';
    g.font = '900 122px Impact';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(look.number).padStart(2, '0'), x, y + 6);
  }
  return toTex(c, true);
}

function wheelParts(front: boolean) {
  const R = front ? 0.46 : 0.56;
  const hw = front ? 0.15 : 0.19;
  const rr = front ? 0.25 : 0.32;
  const tire = new Layer();
  const lip = new Layer();
  const spokes = new Layer();
  const bolts = new Layer();
  tire.cyl(BK, R, R, hw * 2, [0, 0, 0], [0, 0, PI / 2], 28);
  tire.cyl(0x15171e, R * 0.92, R * 0.92, hw * 2.1, [0, 0, 0], [0, 0, PI / 2], 28);
  lip.cyl(ST, rr * 1.02, rr * 1.02, hw * 2.1, [0, 0, 0], [0, 0, PI / 2], 26);
  lip.tor(ST, rr * 0.98, 0.02, [0, hw * 0.9, 0], [PI / 2, 0, 0], TAU, 48, 8);
  lip.tor(ST, rr * 0.98, 0.02, [0, -hw * 0.9, 0], [PI / 2, 0, 0], TAU, 48, 8);
  const spokesN = front ? 9 : 7;
  for (let i = 0; i < spokesN; i++) {
    const th = (i / spokesN) * TAU + 0.1;
    const ax = Math.cos(th) * rr * 0.2;
    const az = Math.sin(th) * rr * 0.2;
    const bx = Math.cos(th) * rr * 0.9;
    const bz = Math.sin(th) * rr * 0.9;
    spokes.limb(front ? CY : ST, [ax, hw * 0.45, az], [bx, hw * 0.42, bz], 0.028, 0.018, 8);
    spokes.limb(front ? CY : ST, [ax, -hw * 0.12, az], [bx, hw * 0.36, bz], 0.02, 0.015, 8);
    bolts.cyl(ST, 0.012, 0.012, 0.02, [bx * 0.97, hw * 0.5, bz * 0.97], [PI / 2, 0, 0], 6);
  }
  spokes.cyl(0xfacc15, 0.07, 0.08, 0.08, [0, hw * 0.46, 0], [0, 0, PI / 2], 10);
  const ring = new THREE.RingGeometry(rr * 1.03, R * 0.88, 80);
  ring.rotateX(-PI / 2);
  ring.translate(0, hw + 0.001, 0);
  ring.rotateZ(-PI / 2);
  return {
    tire: tire.merged()!, lip: lip.merged()!, spokes: spokes.merged()!, bolts: bolts.merged()!, ring, R,
  };
}

export function buildBlueCometModel(look: KartLook): KartModel {
  built++;
  const env = studioEnv();
  const carbon = carbonTextures();
  const livery = liveryTexture(look);
  const screenTex = screenTexture();
  const ownTex: THREE.Texture[] = [livery, screenTex];
  const keep = <T extends THREE.Texture>(t: T) => (ownTex.push(t), t);

  const shell = new Layer();
  const carbonL = new Layer();
  const metal = new Layer();
  const glass = new Layer();
  const glow = new Layer();
  const trim = new Layer();
  const cabin = new Layer();
  const wingL = new Layer();

  const mats = {
    shell: new THREE.MeshPhysicalMaterial({ map: livery, roughness: 0.28, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06, envMap: env, envMapIntensity: 0.8 }),
    carbon: new THREE.MeshPhysicalMaterial({ map: carbon.map, normalMap: carbon.normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.34, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, envMap: env, envMapIntensity: 0.9, vertexColors: true }),
    metal: new THREE.MeshStandardMaterial({ color: ST, roughness: 0.28, metalness: 1, envMap: env, envMapIntensity: 1.2, vertexColors: true }),
    dark: new THREE.MeshStandardMaterial({ color: DK, roughness: 0.65, metalness: 0.3, envMap: env, envMapIntensity: 0.5, vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x0b1730, transparent: true, opacity: 0.45, roughness: 0.03, metalness: 0.85, envMap: env, envMapIntensity: 1.5, vertexColors: true, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9, metalness: 0.05, vertexColors: true }),
    cabin: new THREE.MeshStandardMaterial({ color: 0x1c2430, roughness: 0.86, metalness: 0.08, vertexColors: true }),
    screen: new THREE.MeshBasicMaterial({ map: screenTex }),
  };
  const envMats = [mats.shell, mats.carbon, mats.metal, mats.dark, mats.glass, mats.cabin];
  const baseEnv = envMats.map((m) => m.envMapIntensity);

  // body shell — low coupe silhouette with widebody fenders
  shell.rbox(0xffffff, 1.88, 0.34, 3.9, 0.11, [0, 0.72, 0.02]);
  shell.rbox(0xffffff, 1.58, 0.42, 1.72, 0.1, [0, 1.08, -0.34]);
  shell.rbox(0xffffff, 1.5, 0.25, 1.3, 0.08, [0, 1.3, -0.48], [0.15, 0, 0]);
  shell.rbox(0xffffff, 1.72, 0.2, 1.0, 0.07, [0, 0.62, 1.78], [-0.2, 0, 0]);
  shell.rbox(0xffffff, 1.86, 0.24, 0.7, 0.06, [0, 0.56, -1.95], [0.12, 0, 0]);
  // overfenders
  for (const s of [-1, 1]) {
    shell.rbox(0xffffff, 0.46, 0.46, 0.86, 0.08, [s * 1.03, 0.68, 1.35], [0, 0, s * 0.05]);
    shell.rbox(0xffffff, 0.52, 0.5, 0.98, 0.1, [s * 1.08, 0.8, -1.18], [0, 0, s * 0.07]);
    shell.rbox(0xffffff, 0.18, 0.24, 2.3, 0.05, [s * 0.89, 0.48, -0.03]); // side skirt swell
  }
  // roof + pillars + hatch
  shell.rbox(0xffffff, 1.34, 0.18, 1.08, 0.06, [0, 1.5, -0.32]);
  shell.rbox(0xffffff, 1.2, 0.12, 1.1, 0.05, [0, 1.36, -1.34], [0.22, 0, 0]);
  trim.rbox(BK, 1.26, 0.04, 3.1, 0.04, [0, 1.1, -0.06]); // window surround shadow
  // bonnet vent / roof vent
  for (let i = 0; i < 4; i++) trim.rbox(BK, 0.1, 0.03, 0.28, 0.01, [-0.35 + i * 0.23, 0.85, 1.15], [-0.15, 0, 0]);
  trim.rbox(BK, 0.24, 0.04, 0.18, 0.02, [0, 1.62, -0.45]);

  // aero package
  carbonL.rbox(CF, 2.0, 0.03, 1.0, 0.02, [0, 0.18, 2.15]); // splitter tray
  for (const s of [-1, 1]) {
    carbonL.rbox(CF, 0.08, 0.22, 0.92, 0.02, [s * 1.04, 0.2, 2.1]);
    carbonL.rbox(CF, 0.22, 0.02, 0.18, 0.01, [s * 0.88, 0.55, 1.95], [0, s * 0.22, s * -0.2]); // canard
  }
  carbonL.rbox(CF, 0.9, 0.04, 0.85, 0.01, [0, 0.2, -2.25], [0.15, 0, 0]); // diffuser tray
  for (const x of [-0.25, 0, 0.25]) carbonL.rbox(CF, 0.04, 0.18, 0.62, 0.01, [x, 0.28, -2.3], [0.22, 0, 0]);

  // swan-neck wing
  wingL.add(airfoilGeo(0.42, 2.12, 0.12, 0.05, true), look.accent, [0, 1.62, -2.72]);
  wingL.rbox(CF, 0.04, 0.84, 0.78, 0.02, [-1.1, 1.58, -2.72]);
  wingL.rbox(CF, 0.04, 0.84, 0.78, 0.02, [1.1, 1.58, -2.72]);
  for (const s of [-1, 1]) {
    carbonL.bar(CF, [s * 0.42, 1.26, -2.0], [s * 0.32, 1.58, -2.52], 0.08, 0.025);
    carbonL.bar(CF, [s * 0.18, 1.28, -2.04], [s * 0.22, 1.58, -2.62], 0.06, 0.02);
  }

  // front-mount intercooler + radiator opening
  metal.rbox(ST, 0.92, 0.22, 0.16, 0.03, [0, 0.52, 2.08]);
  for (let i = 0; i < 10; i++) metal.rbox(0x8896a8, 0.02, 0.2, 0.18, 0.005, [-0.42 + i * 0.094, 0.52, 2.08]);
  for (const s of [-1, 1]) {
    metal.tube(ST, [[s * 0.28, 0.52, 1.95], [s * 0.52, 0.62, 1.42], [s * 0.5, 0.88, 0.4]], 0.05, 18, 8);
    metal.rbox(0x111318, 0.2, 0.14, 0.2, 0.04, [s * 0.58, 0.68, 1.8]);
  }

  // exhaust (single side exit with heat colour)
  metal.tube(heatColor, [[0.72, 0.72, -1.1], [0.94, 0.62, -1.32], [1.2, 0.46, -1.18]], 0.055, 28, 10);
  metal.cyl(0x9fd0ff, 0.065, 0.075, 0.12, [1.23, 0.46, -1.18], [0, 0, PI / 2], 18);

  // lights
  for (const s of [-1, 1]) {
    glass.rbox(0x0f1828, 0.24, 0.11, 0.04, 0.015, [s * 0.58, 0.74, 1.98], [-0.18, s * 0.1, 0]);
    glow.rbox(0xaee9ff, 0.16, 0.02, 0.01, 0.005, [s * 0.58, 0.73, 2.0], [-0.18, s * 0.1, 0]);
    glow.rbox(0xff4d4d, 0.2, 0.05, 0.01, 0.005, [s * 0.64, 0.82, -2.0]);
  }

  // windows / glasshouse
  glass.rbox(0x0a1429, 1.18, 0.32, 0.03, 0.02, [0, 1.24, 0.44], [-0.68, 0, 0]);
  glass.rbox(0x091320, 1.0, 0.24, 0.03, 0.02, [0, 1.28, -1.0], [0.56, 0, 0]);
  for (const s of [-1, 1]) {
    glass.rbox(0x0b1524, 0.03, 0.24, 0.72, 0.015, [s * 0.64, 1.18, -0.1]);
    glass.rbox(0x0b1524, 0.03, 0.26, 0.68, 0.015, [s * 0.56, 1.25, -0.76], [0.1, 0, s * 0.14]);
    metal.bar(ST, [s * 0.82, 1.14, 0.2], [s * 1.0, 1.32, 0.42], 0.04, 0.02); // mirrors
    shell.rbox(0xffffff, 0.16, 0.08, 0.12, 0.02, [s * 1.06, 1.34, 0.48], [0, s * 0.24, 0]);
  }

  // interior: seat, wheel, handbrake, gauges, cage
  cabin.rbox(0x141821, 0.58, 0.92, 0.08, 0.04, [0, 1.16, -0.48], [-0.22, 0, 0]);
  cabin.rbox(0x141821, 0.54, 0.08, 0.66, 0.03, [0, 0.64, -0.34]);
  for (const s of [-1, 1]) {
    cabin.rbox(0x1e2530, 0.12, 0.28, 0.16, 0.03, [s * 0.28, 1.77, -0.5], [-0.22, 0, s * 0.15]);
    metal.bar(ST, [s * 0.72, 0.46, -2.0], [s * 0.56, 1.58, -1.4], 0.05, 0.02);
    metal.bar(ST, [s * 0.64, 1.0, 0.14], [s * 0.48, 1.62, -0.96], 0.05, 0.02);
  }
  metal.bar(ST, [-0.56, 1.62, -0.96], [0.56, 1.62, -0.96], 0.05, 0.02);
  metal.bar(ST, [-0.52, 1.9, -0.45], [0.52, 1.9, -0.45], 0.05, 0.02);
  cabin.rbox(0x0f1220, 0.84, 0.18, 0.08, 0.02, [0, 1.1, 0.32], [-0.34, 0, 0]);
  for (const x of [-0.22, 0, 0.22]) metal.cyl(ST, 0.06, 0.06, 0.02, [x, 1.13, 0.32], [PI / 2, 0, 0], 12);
  metal.bar(ST, [0.18, 0.78, 0.08], [0.42, 1.18, -0.12], 0.025, 0.02); // handbrake tower
  cabin.rbox(0xff4d4d, 0.03, 0.22, 0.06, 0.01, [0.44, 1.22, -0.14], [0.4, 0, 0]);

  const steerPivot = new THREE.Group();
  steerPivot.position.set(0, 1.16, 0.02);
  steerPivot.rotation.x = 0.64;
  const steerGeo = new Layer();
  steerGeo.tor(0x111111, 0.17, 0.022, [0, 0, 0], undefined, TAU, 40, 10);
  steerGeo.bar(0xf5f7fb, [-0.12, 0, 0], [0.12, 0, 0], 0.04, 0.025);
  steerGeo.bar(0xf5f7fb, [0, -0.12, 0], [0, 0.12, 0], 0.04, 0.025);
  steerGeo.cyl(0xfacc15, 0.04, 0.04, 0.04, [0, 0, 0.03], [PI / 2, 0, 0], 12);
  const steer = new THREE.Mesh(steerGeo.merged()!, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.3, vertexColors: true }));
  steerPivot.add(steer);
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.045), new THREE.MeshBasicMaterial({ map: screenTex }));
  disp.position.set(0, 0.045, -0.02);
  disp.rotation.y = PI;
  steerPivot.add(disp);

  // driver
  const helmetMat = new THREE.MeshStandardMaterial({ color: look.helmet, roughness: 0.22, metalness: 0.35, envMap: env, envMapIntensity: 0.8 });
  const driver = new THREE.Group();
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 18), helmetMat);
  head.position.set(0, 1.78, -0.46);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.304, 28, 14, PI / 2 - 1.02, 2.02, 0.96, 0.92), new THREE.MeshStandardMaterial({ color: 0x0a1833, transparent: true, opacity: 0.55, roughness: 0.02, metalness: 0.95, envMap: env, envMapIntensity: 1.3 }));
  visor.position.copy(head.position);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.34, 8, 18), new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.8, metalness: 0.05 }));
  torso.position.set(0, 1.24, -0.54);
  torso.rotation.x = -0.2;
  driver.add(head, visor, torso);
  // relaxed arms
  const armMat = new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.8, metalness: 0.05 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9, metalness: 0.02 });
  for (const s of [-1, 1]) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.34, 10), armMat);
    upper.position.set(s * 0.23, 1.38, -0.38);
    upper.rotation.z = s * 0.8;
    upper.rotation.x = 0.4;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.36, 10), armMat);
    lower.position.set(s * 0.13, 1.22, -0.05);
    lower.rotation.z = s * 1.2;
    lower.rotation.x = 0.6;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), gloveMat);
    hand.position.set(s * 0.12, 1.15, 0.08);
    driver.add(upper, lower, hand);
  }

  // deep-dish wheels
  const FW = wheelParts(true);
  const RW = wheelParts(false);
  const ringF = new THREE.MeshStandardMaterial({ map: keep(tireTexture(0.73, 'BLUE COMET', 'ANGLE KIT · DRIFT', '#3dd9ff')), transparent: true, alphaTest: 0.04, roughness: 0.82, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ringR = new THREE.MeshStandardMaterial({ map: keep(tireTexture(0.68, 'BLUE COMET', '265/35-18', '#3dd9ff')), transparent: true, alphaTest: 0.04, roughness: 0.82, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const wheelObjs: THREE.Object3D[] = [];
  const frontPivots: THREE.Group[] = [];
  const wheelSpin: { g: THREE.Object3D; r: number }[] = [];
  const addWheel = (W: ReturnType<typeof wheelParts>, x: number, y: number, z: number, front: boolean, left: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = new THREE.Group();
    const inner = new THREE.Group();
    if (left) inner.rotation.y = PI;
    inner.add(
      new THREE.Mesh(W.tire, new THREE.MeshStandardMaterial({ color: BK, roughness: 0.92, metalness: 0 })),
      new THREE.Mesh(W.lip, new THREE.MeshStandardMaterial({ color: ST, roughness: 0.12, metalness: 1, envMap: env, envMapIntensity: 1.15, vertexColors: true })),
      new THREE.Mesh(W.spokes, new THREE.MeshStandardMaterial({ color: ST, roughness: 0.18, metalness: 0.95, envMap: env, envMapIntensity: 1.1, vertexColors: true })),
      new THREE.Mesh(W.bolts, new THREE.MeshStandardMaterial({ color: ST, roughness: 0.15, metalness: 1, envMap: env, envMapIntensity: 1.1, vertexColors: true })),
      new THREE.Mesh(W.ring, front ? ringF : ringR),
    );
    spin.add(inner);
    pivot.add(spin);
    if (front) frontPivots.push(pivot);
    wheelObjs.push(spin);
    wheelSpin.push({ g: spin, r: W.R });
    return pivot;
  };

  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  body.position.z = 0.18;
  const addLayer = (geo: THREE.BufferGeometry | null, mat: THREE.Material) => {
    if (!geo) return;
    body.add(new THREE.Mesh(geo, mat));
  };
  addLayer(shell.merged(), mats.shell);
  const cfGeo = carbonL.merged();
  if (cfGeo) {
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
      let u: number; let v: number;
      if (ay >= ax && ay >= az) { u = x; v = z; }
      else if (ax >= az) { u = z; v = y; }
      else { u = x; v = y; }
      uv[i * 2] = u * 3.2;
      uv[i * 2 + 1] = v * 3.2;
    }
    cfGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    body.add(new THREE.Mesh(cfGeo, mats.carbon));
  }
  addLayer(metal.merged(), mats.metal);
  addLayer(trim.merged(), mats.dark);
  addLayer(cabin.merged(), mats.cabin);
  addLayer(glass.merged(), mats.glass);
  addLayer(glow.merged(), mats.glow);
  addLayer(wingL.merged(), mats.metal);
  body.add(steerPivot, driver);
  // wheels
  body.add(addWheel(FW, 1.1, 0.46, 1.22, true, false));
  body.add(addWheel(FW, -1.1, 0.46, 1.22, true, true));
  body.add(addWheel(RW, 1.14, 0.56, -1.22, false, false));
  body.add(addWheel(RW, -1.14, 0.56, -1.22, false, true));

  // plate + side roundels
  const decalMats: THREE.Material[] = [];
  const decal = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, metalness: 0.08, envMap: env, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
    decalMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.renderOrder = 2;
    body.add(m);
  };
  const roundel = keep(roundelTexture(look.number, '#0b1220', '#ffffff'));
  decal(roundel, 0.48, 0.48, 0.96, 0.92, -0.46, PI / 2);
  decal(roundel, 0.48, 0.48, -0.96, 0.92, -0.46, -PI / 2);
  const doorStrip = keep(stripTexture('KURO · BLUE COMET · #22', '#0b1220', '#3dd9ff', 1024, 160, '#ffffff'));
  decal(doorStrip, 1.06, 0.16, 0.92, 0.6, -0.02, PI / 2);
  decal(doorStrip, 1.06, 0.16, -0.92, 0.6, -0.02, -PI / 2);

  const root = new THREE.Group();
  const lift = new THREE.Group();
  root.add(lift);
  lift.add(body);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 6.2), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (g: CanvasRenderingContext2D) => {
    const grd = g.createRadialGradient(32, 64, 4, 32, 64, 60);
    grd.addColorStop(0, 'rgba(0,0,0,0.72)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 128);
  }, false), transparent: true, depthWrite: false }));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = 0.05;
  root.add(shadow);
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 16), new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.24, depthWrite: false }));
  bubble.position.y = 1.1;
  bubble.visible = false;
  lift.add(bubble);
  const ice = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 6.4), new THREE.MeshStandardMaterial({ color: 0xaee9ff, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.1, emissive: 0x3ab6e6, emissiveIntensity: 0.35 }));
  ice.position.y = 1.2;
  ice.visible = false;
  lift.add(ice);

  const under = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.3).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x3dd9ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  under.position.set(0, 0.08, -0.02);
  body.add(under);

  const flames: THREE.Mesh[] = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9a1f, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flameGeo = new THREE.ConeGeometry(0.18, 0.9, 8);
  for (const off of [0.02, -0.06]) {
    const fl = new THREE.Mesh(flameGeo, flameMat);
    fl.rotation.z = -PI / 2;
    fl.position.set(1.32, 0.46, -1.18 + off);
    fl.visible = false;
    body.add(fl);
    flames.push(fl);
  }

  const tris = triCount(body);
  lastTris = tris.tris;
  let wingBounce = 0;
  const tick = (k: Kart, time: number, dt: number) => {
    const base = k.frozenT > 0 ? 0 : k.wheelRot;
    for (const sp of wheelSpin) sp.g.rotation.x = base * (0.55 / sp.r);
    wingBounce = damp(wingBounce, Math.abs(k.speed) / 80 + (k.boostT > 0 ? 0.3 : 0), 4, dt);
    body.position.y = Math.sin(time * 28) * (0.004 + wingBounce * 0.003);
    body.rotation.z = Math.sin(time * 2.2) * 0.01 * Math.min(1, Math.abs(k.speed) / 35);
    under.visible = k.speed > 8;
    (under.material as THREE.MeshBasicMaterial).opacity = 0.08 + Math.min(0.18, Math.abs(k.speed) / 420) + (k.boostT > 0 ? 0.08 : 0);
    for (const fl of flames) {
      fl.visible = k.boostT > 0 || k.starT > 0;
      if (fl.visible) fl.scale.set(1 + Math.random() * 0.25, 0.9 + Math.random() * 0.8, 1 + Math.random() * 0.2);
    }
  };
  const tune = (night: boolean) => envMats.forEach((m, i) => (m.envMapIntensity = baseEnv[i] * (night ? 0.65 : 1)));

  const model: KartModel = {
    root,
    lift,
    shadow,
    frontPivots,
    wheels: wheelObjs,
    steering: steerPivot,
    flames,
    bubble,
    ice,
    auraMats: [mats.shell, mats.carbon],
    mats: [...Object.values(mats), ringF, ringR, flameMat],
    decalMats,
    ghostOn: false,
    scale: 1,
    tick,
    tune,
    info: { name: 'Blue Comet', tris: tris.tris, meshes: tris.meshes },
    dispose: () => {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
      [...Object.values(mats), ringF, ringR, flameMat, helmetMat, armMat, gloveMat, (bubble.material as THREE.Material), (ice.material as THREE.Material), (under.material as THREE.Material)].forEach((m) => m.dispose());
      ownTex.forEach((t) => t.dispose());
      decalMats.forEach((m) => m.dispose());
    },
  };
  return model;
}

registerDll({
  name: 'bluecomet3d.dll',
  version: '1.0.0',
  description: 'Hero asset #3 — Kuro\'s Blue Comet: midnight drift coupe with widebody, intercooler, swan-neck wing and deep-dish wheels.',
  layer: 'render',
  sizeKB: 43,
  exports: ['buildBlueCometModel', 'BLUECOMET_SPECS', 'BLUECOMET_CALLOUTS'],
  stats: () => `${built} built, ${lastTris.toLocaleString()} triangles`,
});
