import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { damp } from './mathx.dll';
import {
  Layer, PI, TAU, airfoilGeo, carbonTextures, roundelTexture, screenTexture,
  stripTexture, studioEnv, tireTexture, triCount,
} from './forge.dll';
import type { Kart } from './types';
import type { KartLook, KartModel } from './karts3d.dll';

let regulatorBuilt = 0;
const SCALE = 0.86;
const ZSHIFT = 0.35;

export interface Callout { id: string; title: string; text: string; view: string; }

export const REGULATOR_SPECS: [string, string][] = [
  ['Chassis', 'Next-gen pursuit widebody · Composite safety cell · Active aero'],
  ['Powertrain', 'Twin-turbo 5.2L V8 · AWD torque vectoring · Rapid-deploy KERS'],
  ['Pursuit Tech', 'Low-profile LED strobes · EMP shielded · Reinforced ram-bars'],
  ['Aero', 'Carbon GT wing · Slotted hood vents · Ground-effect diffuser'],
  ['Livery', 'Metallic deep-blue and white pursuit wrap · High-contrast branding'],
];

export const REGULATOR_CALLOUTS: Callout[] = [
  { id: 'ram', title: 'Heavy Push Bar', text: 'Reinforced steel ram-bar with lower angled deflectors for clearing hazards at 200+ km/h.', view: 'nose' },
  { id: 'lights', title: 'LED Strobe Array', text: 'Sleek, aerodynamic roof lightbar minimizing drag while maximizing visual warning range.', view: 'top' },
  { id: 'aero', title: 'Carbon GT Wing', text: 'High-downforce rear wing on swan-neck mounts, keeping the rear planted during high-speed drifts.', view: 'wing' },
  { id: 'wheels', title: 'Pursuit Alloys', text: 'Lightweight split-spoke forged wheels housing massive multi-piston brake calipers.', view: 'frontWheel' },
];

function wheelParts(front: boolean) {
  const R = front ? 0.38 : 0.44;
  const hw = front ? 0.14 : 0.18;
  const rr = front ? 0.22 : 0.26;
  const tire = new Layer();
  const lip = new Layer();
  const spokes = new Layer();
  const bolts = new Layer();
  const brake = new Layer();

  tire.cyl(0x0a0b0f, R, R, hw * 2, [0, 0, 0], [0, 0, PI / 2], 32);
  tire.cyl(0x1a1a1c, R * 0.95, R * 0.95, hw * 2.1, [0, 0, 0], [0, 0, PI / 2], 32);
  
  lip.cyl(0x111111, rr * 1.02, rr * 1.02, hw * 1.8, [0, 0, 0], [0, 0, PI / 2], 32);
  lip.tor(0x222222, rr * 0.96, 0.02, [0, hw * 0.8, 0], [PI / 2, 0, 0], TAU, 48, 8);
  
  const nSpokes = 7;
  for (let i = 0; i < nSpokes; i++) {
    const th = (i / nSpokes) * TAU;
    const bx = Math.cos(th) * rr * 0.9;
    const bz = Math.sin(th) * rr * 0.9;
    spokes.limb(0x1a1a1c, [0, hw * 0.4, 0], [bx + Math.cos(th+0.1)*0.05, hw * 0.6, bz + Math.sin(th+0.1)*0.05], 0.02, 0.015, 8);
    spokes.limb(0x1a1a1c, [0, hw * 0.4, 0], [bx + Math.cos(th-0.1)*0.05, hw * 0.6, bz + Math.sin(th-0.1)*0.05], 0.02, 0.015, 8);
    bolts.cyl(0xaaaaaa, 0.01, 0.01, 0.02, [Math.cos(th)*rr*0.2, hw*0.45, Math.sin(th)*rr*0.2], [PI/2, 0, 0], 6);
  }
  spokes.cyl(0x111111, 0.08, 0.08, 0.04, [0, hw * 0.45, 0], [0, 0, PI / 2], 16);
  
  brake.cyl(0xaaaaaa, rr * 0.8, rr * 0.8, 0.01, [0, hw * 0.2, 0], [0, 0, PI / 2], 32);
  brake.rbox(0xff2a2a, 0.06, 0.12, 0.2, 0.02, [0, hw * 0.25, rr * 0.65]);

  const ring = new THREE.RingGeometry(rr * 1.05, R * 0.88, 64);
  ring.rotateX(-PI / 2);
  ring.translate(0, hw + 0.001, 0);
  ring.rotateZ(-PI / 2);

  return { tire: tire.merged(), lip: lip.merged(), spokes: spokes.merged(), bolts: bolts.merged(), brake: brake.merged(), ring, R };
}

export function buildRegulatorModel(look: KartLook): KartModel {
  regulatorBuilt++;
  const env = studioEnv();
  const carbon = carbonTextures();
  const screenTex = screenTexture();
  
  const ownTex: THREE.Texture[] = [screenTex];
  const keep = <T extends THREE.Texture>(t: T) => (ownTex.push(t), t);

  const blueL = new Layer();
  const whiteL = new Layer();
  const carbonL = new Layer();
  const darkL = new Layer();
  const metalL = new Layer();
  const glassL = new Layer();
  const glowL = new Layer();
  const interiorL = new Layer();

  const P_BLU = 0xffffff; // Color driven by material
  const P_WHI = 0xffffff;
  const P_BLK = 0xffffff;
  const P_GLS = 0xffffff;
  const P_STL = 0xffffff;
  const CF = 0xffffff;

  const mats = {
    screen: new THREE.MeshBasicMaterial({ map: screenTex }),
    fRed: new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.9 }),
    fBlue: new THREE.MeshBasicMaterial({ color: 0x0055ff, transparent: true, opacity: 0.9 }),
    bluePaint: new THREE.MeshPhysicalMaterial({ color: 0x09143a, roughness: 0.2, metalness: 0.6, clearcoat: 1.0, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.2 }),
    whitePaint: new THREE.MeshPhysicalMaterial({ color: 0xf0f4f8, roughness: 0.15, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.0 }),
    carbon: new THREE.MeshPhysicalMaterial({ map: carbon.map, normalMap: carbon.normal, normalScale: new THREE.Vector2(1.2, 1.2), color: 0x555555, roughness: 0.4, metalness: 0.3, envMap: env, envMapIntensity: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.85, metalness: 0.2, envMap: env, envMapIntensity: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.2, metalness: 0.9, envMap: env, envMapIntensity: 1.5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x050810, transparent: true, opacity: 0.65, roughness: 0.02, metalness: 0.95, envMap: env, envMapIntensity: 2.0, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    sirenRed: new THREE.MeshBasicMaterial({ color: 0xff1111, transparent: true, opacity: 0.9 }),
    sirenBlue: new THREE.MeshBasicMaterial({ color: 0x1144ff, transparent: true, opacity: 0.9 }),
    sirenWhite: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    interior: new THREE.MeshStandardMaterial({ color: 0x1a1c23, roughness: 0.9, metalness: 0.1 }),
  };

  const envMats = [mats.bluePaint, mats.whitePaint, mats.carbon, mats.dark, mats.metal, mats.glass, mats.interior];
  const baseEnv = envMats.map((m) => m.envMapIntensity);

  // --- Main Body / Blue Sections ---
  // Lower side sills (blue)
  blueL.rbox(P_BLU, 1.84, 0.2, 2.0, 0.05, [0, 0.25, 0]);
  // Front Fenders & Nose
  blueL.rbox(P_BLU, 1.82, 0.35, 1.2, 0.06, [0, 0.45, 1.4]);
  blueL.rbox(P_BLU, 1.76, 0.15, 1.0, 0.04, [0, 0.6, 1.5], [0.08, 0, 0]); // Sloped hood base
  blueL.rbox(P_BLU, 0.8, 0.05, 1.0, 0.02, [0, 0.65, 1.4], [0.09, 0, 0]); // Hood power bulge
  
  // Rear Fenders & Trunk
  blueL.rbox(P_BLU, 1.9, 0.45, 1.3, 0.06, [0, 0.45, -1.25]);
  blueL.rbox(P_BLU, 1.84, 0.15, 0.9, 0.04, [0, 0.65, -1.4], [-0.05, 0, 0]); // Sloped trunk
  blueL.rbox(P_BLU, 1.78, 0.3, 0.2, 0.04, [0, 0.5, -1.85], [-0.1, 0, 0]); // Rear fascia
  
  // --- White Sections (Doors, Roof) ---
  whiteL.rbox(P_WHI, 1.78, 0.45, 1.5, 0.04, [0, 0.45, 0.1]); // Doors
  whiteL.rbox(P_WHI, 1.2, 0.1, 1.1, 0.02, [0, 1.05, -0.2]); // Roof
  
  // Pillars
  whiteL.limb(P_WHI, [-0.5, 1.05, -0.6], [-0.65, 0.7, -1.2], 0.06, 0.08, 8); // C-pillar L
  whiteL.limb(P_WHI, [0.5, 1.05, -0.6], [0.65, 0.7, -1.2], 0.06, 0.08, 8); // C-pillar R
  whiteL.limb(P_WHI, [-0.5, 1.05, 0.3], [-0.65, 0.7, 0.7], 0.05, 0.07, 8); // A-pillar L
  whiteL.limb(P_WHI, [0.5, 1.05, 0.3], [0.65, 0.7, 0.7], 0.05, 0.07, 8); // A-pillar R

  // --- Carbon Aero ---
  carbonL.rbox(CF, 1.86, 0.04, 0.5, 0.01, [0, 0.14, 1.9]); // Front splitter
  carbonL.rbox(CF, 1.92, 0.04, 1.6, 0.01, [0, 0.15, 0.1]); // Side skirts
  carbonL.rbox(CF, 1.86, 0.06, 0.6, 0.02, [0, 0.18, -1.7], [0.15, 0, 0]); // Rear diffuser
  
  for (const x of [-0.4, -0.15, 0.15, 0.4]) {
    carbonL.box(CF, 0.04, 0.2, 0.5, [x, 0.15, -1.8], [0.15, 0, 0]); // Diffuser strakes
  }
  
  // GT Wing
  carbonL.add(airfoilGeo(0.35, 1.9, 0.1, 0.05, true), CF, [0, 1.15, -1.8]);
  for(const s of [-1, 1]) {
    carbonL.rbox(CF, 0.02, 0.4, 0.4, 0.01, [s * 0.95, 1.1, -1.8]); // Endplates
    darkL.limb(P_BLK, [s * 0.4, 0.7, -1.5], [s * 0.4, 1.15, -1.7], 0.03, 0.02, 8); // Swan neck mounts
  }

  // --- Front Fascia & Push Bar ---
  darkL.rbox(P_BLK, 1.6, 0.25, 0.2, 0.02, [0, 0.35, 1.95]); // Grille area
  darkL.box(P_BLK, 1.5, 0.05, 0.1, [0, 0.4, 2.0]); // Grille slat
  
  // Bull Bar
  const pbZ = 2.05;
  darkL.rbox(P_BLK, 0.1, 0.75, 0.15, 0.02, [0.35, 0.4, pbZ], [-0.05, 0, 0]);
  darkL.rbox(P_BLK, 0.1, 0.75, 0.15, 0.02, [-0.35, 0.4, pbZ], [-0.05, 0, 0]);
  // Angled deflectors
  darkL.rbox(P_BLK, 0.1, 0.4, 0.15, 0.02, [0.35, 0.15, pbZ + 0.1], [0.3, 0, 0]);
  darkL.rbox(P_BLK, 0.1, 0.4, 0.15, 0.02, [-0.35, 0.15, pbZ + 0.1], [0.3, 0, 0]);
  
  metalL.cyl(P_STL, 0.025, 0.025, 0.6, [0, 0.6, pbZ + 0.05], [0,0,PI/2]);
  metalL.cyl(P_STL, 0.025, 0.025, 0.6, [0, 0.4, pbZ + 0.05], [0,0,PI/2]);
  metalL.cyl(P_STL, 0.025, 0.025, 0.6, [0, 0.2, pbZ + 0.05], [0,0,PI/2]);

  // --- Lighting ---
  // Mean Headlights
  glassL.box(P_GLS, 0.4, 0.06, 0.1, [0.55, 0.5, 1.88], [0, -0.1, 0.05]);
  glassL.box(P_GLS, 0.4, 0.06, 0.1, [-0.55, 0.5, 1.88], [0, 0.1, -0.05]);
  glowL.box(0xffffff, 0.35, 0.015, 0.02, [0.55, 0.49, 1.9], [0, -0.1, 0.05]); 
  glowL.box(0xffffff, 0.35, 0.015, 0.02, [-0.55, 0.49, 1.9], [0, 0.1, -0.05]);
  const fRed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02), mats.fRed);
fRed.position.set(0.45, 0.49, 1.91);
const fBlue = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02), mats.fBlue);
fBlue.position.set(-0.45, 0.49, 1.91);

  // Taillights
  darkL.box(P_BLK, 1.5, 0.12, 0.1, [0, 0.55, -1.82]);
  glowL.box(0xff0000, 0.5, 0.06, 0.02, [0.45, 0.55, -1.85]); 
  glowL.box(0xff0000, 0.5, 0.06, 0.02, [-0.45, 0.55, -1.85]); 

  // Sleek Roof Lightbar
  darkL.box(P_BLK, 0.9, 0.03, 0.15, [0, 1.11, -0.1]);
  glassL.rbox(P_GLS, 0.85, 0.06, 0.12, 0.02, [0, 1.14, -0.1]);
  
  const lbRed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.08), mats.sirenRed);
  lbRed.position.set(-0.25, 1.14, -0.1);
  const lbBlue = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.08), mats.sirenBlue);
  lbBlue.position.set(0.25, 1.14, -0.1);

  // Spotlights
  for (const s of [-1, 1]) {
    darkL.cyl(P_BLK, 0.03, 0.03, 0.1, [s*0.7, 0.9, 0.6], [0, 0, s*PI/2]); 
    darkL.cyl(P_BLK, 0.06, 0.06, 0.08, [s*0.75, 0.9, 0.62], [PI/2, s*0.2, 0]); 
  }
  const spotL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12).rotateX(PI/2), mats.sirenWhite);
  spotL.position.set(-0.75, 0.9, 0.66);
  spotL.rotation.y = -0.2;
  const spotR = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12).rotateX(PI/2), mats.sirenWhite);
  spotR.position.set(0.75, 0.9, 0.66);
  spotR.rotation.y = 0.2;

  // --- Glasshouse ---
  glassL.rbox(P_GLS, 1.1, 0.35, 0.04, 0.02, [0, 0.88, 0.45], [-0.55, 0, 0]); // Windshield
  glassL.rbox(P_GLS, 1.0, 0.35, 0.04, 0.02, [0, 0.88, -0.85], [0.65, 0, 0]); // Rear
  for (const s of [-1, 1]) {
    glassL.rbox(P_GLS, 0.02, 0.25, 0.8, 0.02, [s * 0.68, 0.88, -0.2], [0, 0, s * 0.15]); // Side
  }

  // --- Interior ---
  interiorL.box(P_BLK, 1.2, 0.15, 0.3, [0, 0.7, 0.2]); // Dash
  interiorL.rbox(P_BLK, 0.4, 0.5, 0.2, 0.04, [0, 0.6, -0.3], [-0.2, 0, 0]); // Seat

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), mats.screen);
  screen.position.set(0.25, 0.8, 0.35);
  screen.rotation.x = -0.2;
  screen.rotation.y = -0.2;

  const steerPivot = new THREE.Group();
  steerPivot.position.set(-0.35, 0.8, 0.25);
  steerPivot.rotation.x = 0.3;
  const steerGeo = new Layer();
  steerGeo.tor(0x222222, 0.14, 0.02, [0, 0, 0], undefined, TAU, 32, 8);
  steerGeo.bar(0x9ca3af, [-0.14, 0, 0], [0.14, 0, 0], 0.03, 0.02);
  const steerMesh = new THREE.Mesh(steerGeo.merged()!, mats.metal);
  steerPivot.add(steerMesh);

  // Driver
  const driver = new THREE.Group();
  driver.name = 'driver';
  const helmetMat = new THREE.MeshStandardMaterial({ color: look.helmet, roughness: 0.3, metalness: 0.2, envMap: env });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 18), helmetMat);
  head.position.set(-0.35, 0.95, -0.2);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.245, 28, 14, PI / 2 - 1.0, 2.0, 0.9, 0.9), mats.glass);
  visor.position.copy(head.position);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.25, 8, 16), new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.9 }));
  torso.position.set(-0.35, 0.65, -0.25);
  torso.rotation.x = -0.15;
  driver.add(head, visor, torso);

  // Arms
  const armMat = new THREE.MeshStandardMaterial({ color: look.suit, roughness: 0.9 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.25, 10), armMat);
    upper.position.set(-0.35 + s * 0.18, 0.75, -0.1);
    upper.rotation.z = s * 0.6;
    upper.rotation.x = 0.5;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), gloveMat);
    hand.position.set(-0.35 + s * 0.12, 0.75, 0.15);
    driver.add(upper, hand);
  }

  // --- Wheels Assembly ---
  const FW = wheelParts(true);
  const RW = wheelParts(false);
  
  const ringFMat = new THREE.MeshStandardMaterial({ map: keep(tireTexture(0.7, 'INTERCEPTOR', 'PURSUIT', '#ffffff')), transparent: true, alphaTest: 0.04, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ringRMat = new THREE.MeshStandardMaterial({ map: keep(tireTexture(0.66, 'INTERCEPTOR', 'PURSUIT', '#ffffff')), transparent: true, alphaTest: 0.04, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  
  const wheelObjs: THREE.Object3D[] = [];
  const frontPivots: THREE.Group[] = [];
  const wheelSpin: { g: THREE.Object3D; r: number }[] = [];
  
  const addWheel = (W: ReturnType<typeof wheelParts>, x: number, y: number, z: number, front: boolean, left: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const spin = new THREE.Group();
    const inner = new THREE.Group();
    if (left) inner.rotation.y = PI;
    
    if (W.tire) inner.add(new THREE.Mesh(W.tire, mats.dark)); 
    if (W.lip) inner.add(new THREE.Mesh(W.lip, mats.metal));
    if (W.spokes) inner.add(new THREE.Mesh(W.spokes, mats.dark));
    if (W.bolts) inner.add(new THREE.Mesh(W.bolts, mats.metal));
    if (W.brake) inner.add(new THREE.Mesh(W.brake, mats.metal));
    inner.add(new THREE.Mesh(W.ring, front ? ringFMat : ringRMat));

    spin.add(inner);
    pivot.add(spin);
    if (front) frontPivots.push(pivot);
    wheelObjs.push(spin);
    wheelSpin.push({ g: spin, r: W.R });
    return pivot;
  };

  const body = new THREE.Group();
  body.scale.setScalar(SCALE);
  body.position.z = ZSHIFT;

  const addLayer = (geo: THREE.BufferGeometry | null, mat: THREE.Material) => {
    if (geo) body.add(new THREE.Mesh(geo, mat));
  };
  
  addLayer(blueL.merged(), mats.bluePaint);
  addLayer(whiteL.merged(), mats.whitePaint);
  addLayer(carbonL.merged(), mats.carbon);
  addLayer(darkL.merged(), mats.dark);
  addLayer(metalL.merged(), mats.metal);
  addLayer(glassL.merged(), mats.glass);
  addLayer(glowL.merged(), mats.glow);
  addLayer(interiorL.merged(), mats.interior);

  body.add(lbRed, lbBlue, spotL, spotR, screen, steerPivot, driver);
  body.add(addWheel(FW, 0.95, 0.38, 1.4, true, false));
  body.add(addWheel(FW, -0.95, 0.38, 1.4, true, true));
  body.add(addWheel(RW, 0.95, 0.44, -1.2, false, false));
  body.add(addWheel(RW, -0.95, 0.44, -1.2, false, true));

  // --- Decals ---
  const decalMats: THREE.Material[] = [];
  const decal = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.3, metalness: 0.1, envMap: env, envMapIntensity: 1.0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
    decalMats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.rotation.x = rx;
    m.renderOrder = 2;
    body.add(m);
  };

  const policeTex = keep(stripTexture('POLICE', 'transparent', '#05070a', 1024, 256));
  decal(policeTex, 1.5, 0.38, 0.91, 0.4, 0.1, PI/2);
  decal(policeTex, 1.5, 0.38, -0.91, 0.4, 0.1, -PI/2);
  
  const unitTex = keep(stripTexture('UNIT ' + String(look.number).padStart(2, '0'), 'transparent', '#ffffff', 512, 128));
  decal(unitTex, 0.6, 0.15, 0.89, 0.45, 1.35, PI/2);
  decal(unitTex, 0.6, 0.15, -0.89, 0.45, 1.35, -PI/2);
  
  const interceptorTex = keep(stripTexture('INTERCEPTOR', 'transparent', '#ffffff', 1024, 256));
  decal(interceptorTex, 0.8, 0.2, 0, 0.72, 1.3, 0, -0.06);

  const badgeTex = keep(roundelTexture(look.number, '#050a14', '#ffffff'));
  decal(badgeTex, 0.35, 0.35, 0, 0.65, -1.91, PI);

  const root = new THREE.Group();
  const lift = new THREE.Group();
  root.add(lift);
  lift.add(body);

  const shadowTex = document.createElement('canvas');
  shadowTex.width = 128; shadowTex.height = 128;
  const ctx = shadowTex.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 6.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowTex), transparent: true, depthWrite: false })
  );
  shadowPlane.rotation.x = -PI / 2;
  shadowPlane.position.y = 0.05;
  root.add(shadowPlane);

  const emptyGeo = new THREE.BufferGeometry();
  const emptyMat = new THREE.MeshBasicMaterial({ visible: false });
  const emptyMesh = new THREE.Mesh(emptyGeo, emptyMat);

  const tris = triCount(body);
  
  const tick = (k: Kart, time: number, dt: number) => {
    const base = k.frozenT > 0 ? 0 : k.wheelRot;
    for (const sp of wheelSpin) sp.g.rotation.x = base * (0.55 / sp.r);
    
    const t = (time * 12) % 4; 
    const flashR = (t > 0 && t < 0.2) || (t > 0.4 && t < 0.6);
    const flashB = (t > 2.0 && t < 2.2) || (t > 2.4 && t < 2.6);
    
    lbRed.visible = fRed.visible = flashR;
    lbBlue.visible = fBlue.visible = flashB;

    body.position.y = Math.sin(time * 25) * 0.005;
    body.rotation.z = damp(body.rotation.z, (k.drifting ? k.driftDir * 0.03 : 0), 8, dt);
  };

  const tune = (night: boolean) => envMats.forEach((m, i) => (m.envMapIntensity = baseEnv[i] * (night ? 0.6 : 1)));

  const FW_W = FW;
  const RW_W = RW;

  const model: KartModel = {
    root, lift, shadow: shadowPlane, frontPivots, wheels: wheelObjs,
    steering: steerPivot,
    flames: [], bubble: emptyMesh, ice: emptyMesh,
    auraMats: [mats.bluePaint, mats.whitePaint, mats.carbon], 
    mats: [...Object.values(mats), ringFMat, ringRMat, emptyMat, ...decalMats], 
    decalMats,
    ghostOn: false, scale: 1, tick, tune,
    info: { name: 'Interceptor Mk. V', tris: tris.tris, meshes: tris.meshes },
    dispose: () => {
      root.traverse(o => { if ((o as any).geometry) (o as any).geometry.dispose(); });
      Object.values(mats).forEach(m => (m as any).dispose());
      ownTex.forEach(t => t.dispose());
      decalMats.forEach(m => m.dispose());
      ringFMat.dispose(); ringRMat.dispose();
      emptyGeo.dispose(); emptyMat.dispose();
      (shadowPlane.material as THREE.MeshBasicMaterial).map?.dispose();
      (shadowPlane.material as THREE.MeshBasicMaterial).dispose();
      shadowPlane.geometry.dispose();
      FW_W.tire?.dispose(); FW_W.lip?.dispose(); FW_W.spokes?.dispose(); FW_W.bolts?.dispose(); FW_W.brake?.dispose(); FW_W.ring.dispose();
      RW_W.tire?.dispose(); RW_W.lip?.dispose(); RW_W.spokes?.dispose(); RW_W.bolts?.dispose(); RW_W.brake?.dispose(); RW_W.ring.dispose();
    }
  };
  return model;
}

registerDll({
  name: 'regulator3d.dll',
  version: '2.0.0',
  description: 'Hero asset #2 — SGT. Blackwell Interceptor Mk. V: Sleek aerodynamic pursuit muscle car.',
  layer: 'render',
  sizeKB: 45,
  exports: ['buildRegulatorModel', 'REGULATOR_SPECS', 'REGULATOR_CALLOUTS'],
  stats: () => `${regulatorBuilt} units assembled`,
});
