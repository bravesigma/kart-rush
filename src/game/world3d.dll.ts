import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { registerDll } from './registry.dll';
import { mulberry32, smoothstep, clamp } from './mathx.dll';
import { SKY_FRAG, SKY_VERT } from './shaders.dll';
import { buildBarrierSurface, buildGroundSurface, buildRoadSurface, buildSignTexture, buildStandTexture, canvasTex } from './textures.dll';
import { gridSlot, pointAt, type Track, type TrackPoint } from './tracks.dll';

let worldsBuilt = 0;
let lastObjects = 0;

export interface World {
  group: THREE.Group;
  setStorm: (on: boolean) => void;
  flash: () => void;
  readonly storm: number;
  update: (dt: number, camera: THREE.Camera, time: number) => void;
  dispose: () => void;
}

const css = (c: number) => '#' + c.toString(16).padStart(6, '0');
const mixHex = (a: number, b: number, t: number) => {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
};

/* ---------------- geometry helpers ---------------- */

interface Pt {
  x: number;
  z: number;
  rot: number;
  s: number;
}

function mergeParts(parts: { geo: THREE.BufferGeometry; color: number; pos?: [number, number, number]; rot?: [number, number, number]; scale?: [number, number, number] }[]): THREE.BufferGeometry {
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.deleteAttribute('uv');
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...(p.pos ?? [0, 0, 0])),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
      new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
    );
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  return mergeGeometries(geos, false)!;
}

/** Road ribbon across the full width with an optional berm on the outer band. */
function roadRibbon(tr: Track, halfW: number, vScale: number, berm: number) {
  const N = tr.N;
  const INNER = 40; // columns across
  const pos = new Float32Array((N + 1) * (INNER + 1) * 3);
  const nor = new Float32Array((N + 1) * (INNER + 1) * 3);
  const uv = new Float32Array((N + 1) * (INNER + 1) * 2);
  let p = 0;
  let q = 0;
  let r = 0;
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const v = (i * tr.spacing) / vScale;
    for (let j = 0; j <= INNER; j++) {
      const u = j / INNER;
      const lat = -halfW + u * halfW * 2;
      const alat = Math.abs(lat);
      const y = alat > halfW * 0.86 ? smoothstep((alat - halfW * 0.86) / (halfW * 0.14)) * berm : 0;
      pos[p++] = tr.px[k] + tr.nx[k] * lat;
      pos[p++] = y;
      pos[p++] = tr.pz[k] + tr.nz[k] * lat;
      nor[q++] = 0;
      nor[q++] = 1;
      nor[q++] = 0;
      uv[r++] = u;
      uv[r++] = v;
    }
  }
  const idx: number[] = [];
  const W = INNER + 1;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < INNER; j++) {
      const a = i * W + j;
      const b = a + 1;
      const c = a + W;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Flat ribbon for barriers / guardrails (two rows: bottom & top). */
function wallRibbon(tr: Track, off: number, y0: number, y1: number, tile: number) {
  const N = tr.N;
  const pos = new Float32Array((N + 1) * 2 * 3);
  const uv = new Float32Array((N + 1) * 2 * 2);
  for (let i = 0; i <= N; i++) {
    const k = i % N;
    const u = (i * tr.spacing) / tile;
    const x = tr.px[k] + tr.nx[k] * off;
    const z = tr.pz[k] + tr.nz[k] * off;
    pos.set([x, y0, z, x, y1, z], i * 6);
    uv.set([u, 0, u, 1], i * 4);
  }
  const idx: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function scatter(tr: Track, count: number, rnd: () => number, minOff: number, maxOff: number, clearance: number): Pt[] {
  const spots: Pt[] = [];
  const sub: number[] = [];
  for (let i = 0; i < tr.N; i += 2) sub.push(tr.px[i], tr.pz[i]);
  const c2 = (tr.wallD + clearance) * (tr.wallD + clearance);
  let tries = 0;
  while (spots.length < count && tries < count * 12) {
    tries++;
    const i = Math.floor(rnd() * tr.N);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = tr.wallD + minOff + rnd() * (maxOff - minOff);
    const x = tr.px[i] + tr.nx[i] * side * off;
    const z = tr.pz[i] + tr.nz[i] * side * off;
    let ok = true;
    for (let j = 0; j < sub.length; j += 2) {
      const dx = x - sub[j];
      const dz = z - sub[j + 1];
      if (dx * dx + dz * dz < c2) {
        ok = false;
        break;
      }
    }
    if (ok) spots.push({ x, z, rot: rnd() * Math.PI * 2, s: 0.8 + rnd() * 0.9 });
  }
  return spots;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: Pt[], rnd: () => number, tint = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  spots.forEach((sp, i) => {
    q.setFromEuler(e.set(0, sp.rot, 0));
    s.set(sp.s, sp.s * (0.9 + rnd() * 0.4), sp.s);
    p.set(sp.x, 0, sp.z);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
    if (tint) {
      const b = 0.78 + rnd() * 0.22;
      c.setRGB(b + (rnd() - 0.5) * 0.12, b + (rnd() - 0.5) * 0.12, b + (rnd() - 0.5) * 0.12);
      mesh.setColorAt(i, c);
    }
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Distance from a point to the track centreline (coarse sample + spatial hash). */
function makeDistField(tr: Track) {
  const CELL = 40;
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < tr.N; i += 4) {
    const key = `${Math.floor(tr.px[i] / CELL)},${Math.floor(tr.pz[i] / CELL)}`;
    let arr = buckets.get(key);
    if (!arr) {
      arr = [];
      buckets.set(key, arr);
    }
    arr.push(i);
  }
  return (x: number, z: number, maxR = 340) => {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const range = Math.ceil(maxR / CELL);
    let best = maxR;
    let bestD2 = maxR * maxR;
    for (let gx = cx - range; gx <= cx + range; gx++) {
      for (let gz = cz - range; gz <= cz + range; gz++) {
        const arr = buckets.get(`${gx},${gz}`);
        if (!arr) continue;
        for (const i of arr) {
          const dx = tr.px[i] - x;
          const dz = tr.pz[i] - z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = Math.sqrt(d2);
          }
        }
      }
    }
    return best;
  };
}

/* ---------------- main ---------------- */

export function buildWorld(scene: THREE.Scene, tr: Track): World {
  worldsBuilt++;
  const theme = tr.def.theme;
  const rnd = mulberry32(tr.def.music.seed * 7919 + 13);
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];
  const keep = (t: THREE.Texture) => {
    textures.push(t);
    return t;
  };
  const keepPair = (p: { map: THREE.Texture; rough: THREE.Texture }) => {
    textures.push(p.map, p.rough);
    return p;
  };

  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);
  scene.background = new THREE.Color(theme.fog);

  // ----- lights -----
  const sunDir = new THREE.Vector3(...theme.sunDir).normalize();
  const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
  sun.position.copy(sunDir).multiplyScalar(300);
  sun.castShadow = false;
  group.add(sun);

  // ----- sky -----
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3200, 32, 16),
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: new THREE.Color(theme.skyTop) },
        uHorizon: { value: new THREE.Color(theme.skyHorizon) },
        uSunDir: { value: sunDir.clone() },
        uSunColor: { value: new THREE.Color(theme.sunColor) },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  const clouds = new THREE.Group();
  let stars: THREE.Points | null = null;
  if (!theme.night) {
    const ct = keep(
      canvasTex(128, 128, (g) => {
        const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
        gr.addColorStop(0, 'rgba(255,255,255,0.95)');
        gr.addColorStop(0.5, 'rgba(255,255,255,0.45)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
      }, false),
    );
    const cmat = new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const R = 1700 + rnd() * 900;
      const y = 260 + rnd() * 260;
      const cx = Math.cos(a) * R;
      const cz = Math.sin(a) * R;
      const blobs = 3 + Math.floor(rnd() * 3);
      for (let b = 0; b < blobs; b++) {
        const sp = new THREE.Sprite(cmat);
        const sc = 220 + rnd() * 240;
        sp.scale.set(sc * 1.6, sc * 0.6, 1);
        sp.position.set(cx + (b - blobs / 2) * 150 * (0.8 + rnd() * 0.4), y + rnd() * 30, cz + (rnd() - 0.5) * 120);
        clouds.add(sp);
      }
    }
    group.add(clouds);
  } else {
    const n = 700;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const e = Math.acos(1 - rnd() * 0.95);
      const R = 2900;
      p[i * 3] = Math.sin(e) * Math.cos(a) * R;
      p[i * 3 + 1] = Math.cos(e) * R;
      p[i * 3 + 2] = Math.sin(e) * Math.sin(a) * R;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false }));
    stars.frustumCulled = false;
    group.add(stars);
  }

  // track centre for terrain centring
  let cx = 0, cz = 0;
  for (let i = 0; i < tr.N; i++) {
    cx += tr.px[i];
    cz += tr.pz[i];
  }
  cx /= tr.N;
  cz /= tr.N;

  // ----- terrain with elevation -----
  const distField = makeDistField(tr);
  const groundKind: 'grass' | 'sand' | 'snow' | 'city' =
    theme.deco === 'trees' ? 'grass' : theme.deco === 'cactus' ? 'sand' : theme.deco === 'pine' ? 'snow' : 'city';
  const gsurf = keepPair(buildGroundSurface({ base: theme.ground, alt: theme.groundAlt, kind: groundKind, rnd }));
  gsurf.map.repeat.set(70, 70);
  gsurf.rough.repeat.set(70, 70);

  const RES = 74;
  const SIZE = 1700;
  const terrGeo = new THREE.PlaneGeometry(SIZE, SIZE, RES, RES).rotateX(-Math.PI / 2);
  const tp = terrGeo.attributes.position as THREE.BufferAttribute;
  const tcol = new Float32Array(tp.count * 3);
  const baseC = new THREE.Color(theme.ground);
  const altC = new THREE.Color(theme.groundAlt);
  const rockC = new THREE.Color(theme.mountain);
  const tmp = new THREE.Color();
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i) + cx;
    const z = tp.getZ(i) + cz;
    const d = distField(x, z, 360);
    const n1 = Math.sin(x * 0.021) * Math.cos(z * 0.017) + Math.sin(x * 0.007 + z * 0.009) * 0.7;
    const n2 = Math.sin(x * 0.061 + 1.7) * Math.cos(z * 0.053 - 0.6);
    let h = 1.15;
    h += smoothstep((d - 24) / 46) * 7;
    h += smoothstep((d - 70) / 190) * 30;
    h += smoothstep((d - 130) / 240) * 26;
    h += n1 * smoothstep((d - 45) / 90) * 7 + n2 * smoothstep((d - 60) / 120) * 3.5;
    if (groundKind === 'snow') h += smoothstep((d - 90) / 220) * 16;
    tp.setY(i, h - 1.15);
    // colour: grass/sand at low altitude, rock on steep/high ground, snow caps
    const alt = clamp((h - 8) / 34, 0, 1);
    tmp.copy(baseC).lerp(altC, 0.35 + n1 * 0.25 + 0.2);
    tmp.lerp(rockC, alt * 0.75);
    if (h > 34 + n2 * 6) tmp.lerp(new THREE.Color(0xf2f8ff), clamp((h - 34) / 14, 0, 1) * (groundKind === 'snow' ? 1 : 0.85));
    tcol[i * 3] = tmp.r;
    tcol[i * 3 + 1] = tmp.g;
    tcol[i * 3 + 2] = tmp.b;
  }
  tp.needsUpdate = true;
  terrGeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  terrGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrGeo,
    new THREE.MeshStandardMaterial({ map: gsurf.map, roughnessMap: gsurf.rough, vertexColors: true, roughness: 1, metalness: 0 }),
  );
  terrain.position.set(cx, -1.15, cz);
  group.add(terrain);

  // ----- road (baked surface: asphalt, kerbs, lines, patches, grid) -----
  const finishStraight = (() => {
    let n = 0;
    for (let k = 0; k < 60; k++) {
      if (Math.abs(tr.curv[k]) < 0.004) n = k;
      else break;
    }
    return n;
  })();
  void finishStraight;
  const rsurf = keepPair(
    buildRoadSurface({
      road: theme.road,
      curbA: theme.curbA,
      curbB: theme.curbB,
      paint: theme.night ? 0xdfe8ff : 0xf6f6f6,
      night: theme.night,
      wet: false,
      rnd,
    }),
  );
  const vScale = 34;
  rsurf.map.repeat.set(1, 1);
  rsurf.rough.repeat.set(1, 1);
  const road = new THREE.Mesh(
    roadRibbon(tr, tr.halfW + tr.curbW + 1.9, vScale, 1.15),
    new THREE.MeshStandardMaterial({
      map: rsurf.map,
      roughnessMap: rsurf.rough,
      roughness: 1,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  group.add(road);

  // ----- barriers: guardrail + posts (or neon panels for the city) -----
  const neon = theme.mountainStyle === 'city';
  const bkind: 'armco' | 'neon' = neon ? 'neon' : 'armco';
  const bsurf = keepPair(buildBarrierSurface(bkind === 'neon' ? 'neon' : 'armco', [theme.wallA, theme.wallB], rnd));
  const wallTile = 8;
  const barrierMat = new THREE.MeshStandardMaterial({
    map: bsurf.map,
    roughnessMap: bsurf.rough,
    roughness: 1,
    metalness: neon ? 0.1 : 0.65,
    side: THREE.DoubleSide,
  });
  const bh = neon ? 2.6 : 1.35;
  group.add(new THREE.Mesh(wallRibbon(tr, -tr.wallD, 0.1, bh, wallTile), barrierMat));
  group.add(new THREE.Mesh(wallRibbon(tr, tr.wallD, 0.1, bh, wallTile), barrierMat));
  if (!neon) {
    // guardrail posts
    const postGeo = new THREE.BoxGeometry(0.35, 1.5, 0.35);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8b93a3, roughness: 0.6, metalness: 0.7 });
    const spots: Pt[] = [];
    for (let i = 0; i < tr.N; i += 9) {
      for (const side of [-1, 1]) {
        spots.push({ x: tr.px[i] + tr.nx[i] * side * tr.wallD, z: tr.pz[i] + tr.nz[i] * side * tr.wallD, rot: 0, s: 1 });
      }
    }
    const posts = new THREE.InstancedMesh(postGeo, postMat, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach((sp, i) => {
      m.makeTranslation(sp.x, 0.7, sp.z);
      posts.setMatrixAt(i, m);
    });
    posts.instanceMatrix.needsUpdate = true;
    posts.frustumCulled = false;
    group.add(posts);
  }

  // ----- start line + gantry with lights -----
  const sx = tr.px[0], sz = tr.pz[0], sh = tr.heading[0];
  const checkerTex = keep(
    canvasTex(256, 32, (g) => {
      for (let c = 0; c < 16; c++)
        for (let r = 0; r < 2; r++) {
          g.fillStyle = (c + r) % 2 ? '#111' : '#fff';
          g.fillRect(c * 16, r * 16, 16, 16);
        }
    }, false),
  );
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(tr.halfW * 2, 3.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: checkerTex, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  );
  line.position.set(sx, 0.07, sz);
  line.rotation.y = sh;
  group.add(line);

  // start-grid boxes (separate decals so they do not repeat around the lap)
  {
    const tp: TrackPoint = { x: 0, z: 0, heading: 0 };
    const slotMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const slotGeo = new THREE.PlaneGeometry(3.6, 6.4).rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const g = gridSlot(tr, i);
      pointAt(tr, g.idx, 0, tp);
      const m = new THREE.Mesh(slotGeo, slotMat);
      m.position.set(tp.x, 0.075, tp.z);
      m.rotation.y = tp.heading;
      m.renderOrder = 2;
      group.add(m);
    }
  }

  const gantry = new THREE.Group();
  gantry.position.set(sx, 0, sz);
  gantry.rotation.y = sh;
  const postMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.7 });
  const span = tr.halfW + tr.curbW + 1.6;
  const lightMeshes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.2, 12, 1.2), postMat);
    post.position.set(s * span, 6, 0);
    gantry.add(post);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1.6), new THREE.MeshBasicMaterial({ color: theme.curbA }));
    cap.position.set(s * span, 12.1, 0);
    gantry.add(cap);
    for (let i = 0; i < 3; i++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), new THREE.MeshBasicMaterial({ color: 0x3a0f0f }));
      lamp.position.set(s * span * 0.55, 10.6, 0.7 + i * 0.0);
      lamp.position.x = s * (0.9 + i * 0.75) * 0.55 * 0 + (i - 1) * 1.1;
      lamp.position.z = 0.75;
      gantry.add(lamp);
      lightMeshes.push(lamp);
    }
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.2, 1.1, 1.1), postMat);
  beam.position.set(0, 12, 0);
  gantry.add(beam);
  const bannerTex = keep(
    canvasTex(
      1024,
      192,
      (g) => {
        const gr = g.createLinearGradient(0, 0, 1024, 0);
        gr.addColorStop(0, css(theme.curbA));
        gr.addColorStop(1, css(theme.curbB === 0xffffff ? 0x1e88e5 : theme.curbB));
        g.fillStyle = gr;
        g.fillRect(0, 0, 1024, 192);
        for (let i = 0; i < 64; i++) {
          g.fillStyle = i % 2 ? '#000' : '#fff';
          g.fillRect(i * 16, 0, 16, 14);
          g.fillStyle = i % 2 ? '#fff' : '#000';
          g.fillRect(i * 16, 178, 16, 14);
        }
        g.fillStyle = '#fff';
        g.font = '900 104px Impact, "Arial Black", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 10;
        g.strokeStyle = 'rgba(0,0,0,0.55)';
        g.strokeText('START · FINISH', 512, 100);
        g.fillText('START · FINISH', 512, 100);
      },
      false,
    ),
  );
  for (const flip of [0, Math.PI]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(span * 2 - 1, 4.2), new THREE.MeshBasicMaterial({ map: bannerTex }));
    banner.position.set(0, 9.4, flip ? 0.6 : -0.6);
    banner.rotation.y = flip;
    gantry.add(banner);
  }
  group.add(gantry);

  // ----- boost pads -----
  const padTex = keep(
    canvasTex(128, 256, (g) => {
      g.clearRect(0, 0, 128, 256);
      const bg = g.createLinearGradient(0, 0, 128, 0);
      bg.addColorStop(0, 'rgba(0,30,90,0)');
      bg.addColorStop(0.5, 'rgba(0,60,160,0.55)');
      bg.addColorStop(1, 'rgba(0,30,90,0)');
      g.fillStyle = bg;
      g.fillRect(0, 0, 128, 256);
      for (let k = 0; k < 4; k++) {
        const y = 14 + k * 62;
        const gr = g.createLinearGradient(0, y, 0, y + 50);
        gr.addColorStop(0, '#fff7a0');
        gr.addColorStop(1, '#ff9a1f');
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(10, y + 44);
        g.lineTo(64, y);
        g.lineTo(118, y + 44);
        g.lineTo(118, y + 58);
        g.lineTo(64, y + 14);
        g.lineTo(10, y + 58);
        g.closePath();
        g.fill();
      }
    }),
  );
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  const padGeo = new THREE.PlaneGeometry(6.6, 9).rotateX(-Math.PI / 2);
  for (const p of tr.pads) {
    const k = ((Math.floor(p.idx) % tr.N) + tr.N) % tr.N;
    const m = new THREE.Mesh(padGeo, padMat);
    m.position.set(tr.px[k] + tr.nx[k] * p.lat, 0.09, tr.pz[k] + tr.nz[k] * p.lat);
    m.rotation.y = tr.heading[k] + Math.PI;
    m.renderOrder = 3;
    group.add(m);
  }

  // ----- billboards -----
  const brands = ['NITRO-COLA', 'TURBO TIRES', 'KART RUSH', 'BOOST ENERGY', 'SPEEDY OIL', 'PIT STOP DINER'];
  const hues = [350, 205, 48, 130, 280, 18];
  brands.forEach((name, bi) => {
    const t = keep(
      canvasTex(512, 192, (g) => {
        const gr = g.createLinearGradient(0, 0, 512, 192);
        gr.addColorStop(0, `hsl(${hues[bi]},85%,52%)`);
        gr.addColorStop(1, `hsl(${(hues[bi] + 40) % 360},85%,35%)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, 512, 192);
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 8;
        g.strokeRect(10, 10, 492, 172);
        g.fillStyle = '#fff';
        g.font = '900 70px Impact, "Arial Black", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(name, 256, 100);
      }, false),
    );
    const side = bi % 2 === 0 ? 1 : -1;
    const k = (tr.N - 20 + bi * 14) % tr.N;
    const off = tr.wallD + 4;
    const bx = tr.px[k] + tr.nx[k] * side * off;
    const bz = tr.pz[k] + tr.nz[k] * side * off;
    const inwX = -tr.nx[k] * side;
    const inwZ = -tr.nz[k] * side;
    const board = new THREE.Group();
    board.position.set(bx, 0, bz);
    board.rotation.y = Math.atan2(inwX, inwZ);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 4.9),
      theme.night ? new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, emissive: 0x222222, emissiveMap: t, roughness: 0.8 }),
    );
    panel.position.y = 6.2;
    board.add(panel);
    for (const px of [-5, 5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.5, 0.4), postMat);
      leg.position.set(px, 3.2, -0.25);
      board.add(leg);
    }
    group.add(board);
  });

  // ----- spectator stands, marshal posts, road signs, tyre stacks, bales -----
  const standTex = keep(buildStandTexture(rnd));
  const standMat = new THREE.MeshStandardMaterial({ map: standTex, roughness: 0.9 });
  const standSpots = scatter(tr, 6, rnd, 12, 60, 40);
  for (const sp of standSpots) {
    // face the track
    let bi = 0;
    let bd = Infinity;
    for (let i = 0; i < tr.N; i += 3) {
      const d = (tr.px[i] - sp.x) ** 2 + (tr.pz[i] - sp.z) ** 2;
      if (d < bd) {
        bd = d;
        bi = i;
      }
    }
    const inwX = tr.px[bi] - sp.x;
    const inwZ = tr.pz[bi] - sp.z;
    const yaw = Math.atan2(inwX, inwZ);
    const stand = new THREE.Group();
    stand.position.set(sp.x, 0, sp.z);
    stand.rotation.y = yaw;
    const w = 22 + rnd() * 12;
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, 3), new THREE.MeshStandardMaterial({ color: 0x39404f, roughness: 0.9 }));
      deck.position.set(0, 1 + t * 1.5, -t * 2.4);
      stand.add(deck);
      const crowd = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4), standMat);
      crowd.position.set(0, 1.75 + t * 1.5, -t * 2.4 + 1.52);
      stand.add(crowd);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.4, tiers * 2.6 + 3), new THREE.MeshStandardMaterial({ color: theme.curbA, roughness: 0.7 }));
    roof.position.set(0, 1 + tiers * 1.5 + 2.4, -((tiers - 1) * 2.4) / 2);
    stand.add(roof);
    for (const px of [-w / 2, w / 2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, tiers * 1.5 + 3, 8), postMat);
      col.position.set(px, (tiers * 1.5 + 3) / 2, -((tiers - 1) * 2.4) / 2);
      stand.add(col);
    }
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8), new THREE.MeshBasicMaterial({ color: rnd() < 0.5 ? theme.curbA : theme.curbB, side: THREE.DoubleSide }));
    flag.position.set(w / 2, tiers * 1.5 + 4.4, 1.5);
    stand.add(flag);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), postMat);
    pole.position.set(w / 2, tiers * 1.5 + 3.4, 1.5);
    stand.add(pole);
    group.add(stand);
  }

  // road signs
  const signDefs: [string, string][] = [
    ['50', '#1a56db'],
    ['!', '#dc2626'],
    ['PIT', '#16a34a'],
    ['RUSH', '#7c3aed'],
  ];
  const signSpots = scatter(tr, 14, rnd, 4, 26, 14);
  signSpots.forEach((sp, i) => {
    const t = keep(buildSignTexture(signDefs[i % signDefs.length][0], signDefs[i % signDefs.length][1]));
    let bi = 0;
    let bd = Infinity;
    for (let k2 = 0; k2 < tr.N; k2 += 3) {
      const d = (tr.px[k2] - sp.x) ** 2 + (tr.pz[k2] - sp.z) ** 2;
      if (d < bd) {
        bd = d;
        bi = k2;
      }
    }
    const yaw = Math.atan2(tr.px[bi] - sp.x, tr.pz[bi] - sp.z);
    const g = new THREE.Group();
    g.position.set(sp.x, 0, sp.z);
    g.rotation.y = yaw;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.6 }));
    panel.position.y = 3.1;
    g.add(panel);
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 6), postMat);
    p1.position.y = 1.2;
    g.add(p1);
    group.add(g);
  });

  // tyre stacks + hay bales hugging the outside of corners
  const tyreGeo = new THREE.TorusGeometry(1.1, 0.42, 8, 16).rotateX(Math.PI / 2);
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x141419, roughness: 0.95 });
  const tyreSpots: Pt[] = [];
  const baleSpots: Pt[] = [];
  for (let i = 0; i < tr.N; i += 2) {
    const c = Math.abs(tr.curv[i]);
    if (c < 0.014) continue;
    const side = tr.curv[i] > 0 ? -1 : 1; // outside of the corner
    if (rnd() < 0.16) {
      const off = tr.wallD + 2.4 + rnd() * 2;
      const stack = 1 + Math.floor(rnd() * 3);
      for (let s = 0; s < stack; s++) {
        tyreSpots.push({
          x: tr.px[i] + tr.nx[i] * side * off,
          z: tr.pz[i] + tr.nz[i] * side * off,
          rot: rnd() * 3,
          s: 1 - s * 0.06,
        });
      }
      // lift the stack by editing after? simple: offset via instance matrix below
    }
    if (rnd() < 0.1) {
      const off = tr.wallD + 3.4;
      baleSpots.push({ x: tr.px[i] + tr.nx[i] * side * off, z: tr.pz[i] + tr.nz[i] * side * off, rot: rnd() * 3, s: 0.9 + rnd() * 0.5 });
    }
  }
  const tyres = instanced(tyreGeo, tyreMat, tyreSpots, rnd, false);
  // raise each tyre instance to sit in a stack (index-based rows of 3)
  {
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < tyreSpots.length; i++) {
      const row = i % 3;
      m.decompose(p, q, sc);
      p.set(tyreSpots[i].x, 0.42 + row * 0.8, tyreSpots[i].z);
      q.setFromEuler(new THREE.Euler(0, tyreSpots[i].rot, 0));
      sc.setScalar(1);
      m.compose(p, q, sc);
      tyres.setMatrixAt(i, m);
      tyres.setColorAt(i, col.setHex(row === 1 && i % 7 === 0 ? 0xc62828 : 0x141419));
    }
    tyres.instanceMatrix.needsUpdate = true;
    if (tyres.instanceColor) tyres.instanceColor.needsUpdate = true;
  }
  group.add(tyres);

  const baleGeo = new THREE.CylinderGeometry(1.4, 1.4, 2.2, 12).rotateZ(Math.PI / 2);
  const baleMat = new THREE.MeshStandardMaterial({ color: 0xd9b26a, roughness: 0.95 });
  group.add(instanced(baleGeo, baleMat, baleSpots, rnd, false));

  // ----- mountains / skyline -----
  const cen = new THREE.Vector3(cx, 0, cz);
  const haze = mixHex(theme.mountain, theme.skyHorizon, theme.night ? 0.05 : 0.28);
  if (theme.mountainStyle === 'city') {
    const winTex = keep(
      canvasTex(64, 128, (g) => {
        g.fillStyle = '#0c0820';
        g.fillRect(0, 0, 64, 128);
        const cols = ['#ffd96a', '#6af0ff', '#ff6ad5', '#ffffff'];
        for (let y = 0; y < 16; y++)
          for (let x = 0; x < 8; x++) {
            if (rnd() < 0.42) {
              g.fillStyle = cols[Math.floor(rnd() * cols.length)];
              g.globalAlpha = 0.6 + rnd() * 0.4;
              g.fillRect(x * 8 + 1, y * 8 + 1, 5, 5);
            }
          }
        g.globalAlpha = 1;
      }),
    );
    const bmat = new THREE.MeshBasicMaterial({ map: winTex });
    const spots = scatter(tr, 120, rnd, 38, 260, 30);
    for (const sp of spots) {
      const w = 14 + rnd() * 22;
      const d = 14 + rnd() * 22;
      const h = 30 + rnd() * 120 * (0.4 + Math.hypot(sp.x - cx, sp.z - cz) / 700);
      const geo = new THREE.BoxGeometry(w, h, d);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) {
        const face = Math.floor(i / 4);
        if (face < 2) uv.setXY(i, uv.getX(i) * (d / 18), uv.getY(i) * (h / 18));
        else if (face < 4) uv.setXY(i, 0.02, 0.02);
        else uv.setXY(i, uv.getX(i) * (w / 18), uv.getY(i) * (h / 18));
      }
      const b = new THREE.Mesh(geo, bmat);
      b.position.set(sp.x, h / 2, sp.z);
      b.rotation.y = Math.floor(sp.rot / (Math.PI / 2)) * (Math.PI / 2);
      group.add(b);
    }
    const ring: { geo: THREE.BufferGeometry; color: number; pos?: [number, number, number] }[] = [];
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2 + rnd() * 0.05;
      const R = 1300 + rnd() * 500;
      const w = 50 + rnd() * 80;
      const h = 120 + rnd() * 320;
      ring.push({ geo: new THREE.BoxGeometry(w, h, w), color: mixHex(0x2a1560, 0x6a2aa0, rnd()), pos: [cen.x + Math.cos(a) * R, h / 2, cen.z + Math.sin(a) * R] });
    }
    group.add(new THREE.Mesh(mergeParts(ring), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  } else {
    const parts: { geo: THREE.BufferGeometry; color: number; pos?: [number, number, number]; rot?: [number, number, number] }[] = [];
    const count = 46;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd() * 0.1;
      const R = 1500 + rnd() * 700;
      const r = 150 + rnd() * 260;
      const h = (theme.mountainStyle === 'mesas' ? 90 : 130) + rnd() * 240;
      const x = cen.x + Math.cos(a) * R;
      const z = cen.z + Math.sin(a) * R;
      const col = mixHex(haze, 0xffffff, rnd() * 0.12);
      if (theme.mountainStyle === 'mesas') {
        parts.push({ geo: new THREE.CylinderGeometry(r * 0.55, r, h, 7), color: col, pos: [x, h / 2 - 4, z], rot: [0, rnd() * 3, 0] });
        parts.push({ geo: new THREE.CylinderGeometry(r * 0.58, r * 0.56, 10, 7), color: mixHex(col, 0xffe0b0, 0.4), pos: [x, h - 4, z] });
      } else {
        parts.push({ geo: new THREE.ConeGeometry(r, h, 7, 1), color: col, pos: [x, h / 2 - 4, z], rot: [0, rnd() * 3, 0] });
        parts.push({ geo: new THREE.ConeGeometry(r * 0.34, h * 0.34, 7, 1), color: 0xf4f9ff, pos: [x, h * 0.83 - 4, z] });
      }
    }
    group.add(new THREE.Mesh(mergeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, flatShading: true })));
  }

  // ----- trackside scenery -----
  const decoMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const ico = (r: number) => new THREE.IcosahedronGeometry(r, 0);
  const cyl = (rt: number, rb: number, h: number, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
  if (theme.deco === 'trees') {
    const tree = mergeParts([
      { geo: cyl(0.35, 0.55, 3.2, 6), color: 0x6b4423, pos: [0, 1.6, 0] },
      { geo: ico(2.3), color: 0x2f9e44, pos: [0, 4.4, 0], scale: [1, 1.1, 1] },
      { geo: ico(1.7), color: 0x3fbf58, pos: [0.2, 6.3, 0.1] },
    ]);
    group.add(instanced(tree, decoMat, scatter(tr, 560, rnd, 16, 170, 5), rnd));
    const bush = mergeParts([
      { geo: ico(1.3), color: 0x3a9d3a, pos: [0, 0.8, 0], scale: [1.3, 0.9, 1.2] },
      { geo: ico(0.9), color: 0x4cc04c, pos: [0.9, 0.7, 0.3] },
      { geo: ico(0.35), color: 0xff6ad5, pos: [0.2, 1.9, 0.5] },
    ]);
    group.add(instanced(bush, decoMat, scatter(tr, 220, rnd, 14, 40, 3), rnd));
  } else if (theme.deco === 'cactus') {
    const cactus = mergeParts([
      { geo: cyl(0.55, 0.65, 5.2, 8), color: 0x3e9a46, pos: [0, 2.6, 0] },
      { geo: ico(0.58), color: 0x4aae52, pos: [0, 5.3, 0] },
      { geo: cyl(0.3, 0.3, 1.5, 7), color: 0x3e9a46, pos: [1.0, 3.2, 0], rot: [0, 0, Math.PI / 2] },
      { geo: cyl(0.3, 0.3, 1.7, 7), color: 0x3e9a46, pos: [1.7, 4.0, 0] },
      { geo: cyl(0.28, 0.28, 1.2, 7), color: 0x3e9a46, pos: [-0.9, 2.6, 0], rot: [0, 0, Math.PI / 2] },
      { geo: cyl(0.28, 0.28, 1.3, 7), color: 0x3e9a46, pos: [-1.5, 3.2, 0] },
    ]);
    group.add(instanced(cactus, decoMat, scatter(tr, 300, rnd, 16, 170, 5), rnd));
    const rock = mergeParts([
      { geo: new THREE.DodecahedronGeometry(1.6, 0), color: 0xa98055, pos: [0, 0.8, 0], scale: [1.3, 0.8, 1] },
      { geo: new THREE.DodecahedronGeometry(1, 0), color: 0xbf9a6a, pos: [1.6, 0.5, 0.4] },
    ]);
    group.add(instanced(rock, decoMat, scatter(tr, 200, rnd, 14, 110, 3), rnd));
  } else if (theme.deco === 'pine') {
    const pine = mergeParts([
      { geo: cyl(0.3, 0.45, 2.4, 6), color: 0x5a3b22, pos: [0, 1.2, 0] },
      { geo: new THREE.ConeGeometry(2.8, 3.6, 7), color: 0x1f6b3a, pos: [0, 3.8, 0] },
      { geo: new THREE.ConeGeometry(1.7, 1.4, 7), color: 0xf4faff, pos: [0, 4.9, 0] },
      { geo: new THREE.ConeGeometry(2.2, 3.2, 7), color: 0x25804a, pos: [0, 6.0, 0] },
      { geo: new THREE.ConeGeometry(1.3, 1.2, 7), color: 0xf4faff, pos: [0, 6.9, 0] },
      { geo: new THREE.ConeGeometry(1.5, 2.8, 7), color: 0x2a9450, pos: [0, 8.1, 0] },
      { geo: new THREE.ConeGeometry(0.85, 1.0, 7), color: 0xf4faff, pos: [0, 8.9, 0] },
    ]);
    group.add(instanced(pine, decoMat, scatter(tr, 620, rnd, 16, 170, 5), rnd));
    const rock = mergeParts([
      { geo: new THREE.DodecahedronGeometry(1.6, 0), color: 0x8c9bb0, pos: [0, 0.7, 0], scale: [1.3, 0.8, 1] },
      { geo: new THREE.DodecahedronGeometry(1.5, 0), color: 0xffffff, pos: [0, 1.3, 0], scale: [0.9, 0.4, 0.8] },
    ]);
    group.add(instanced(rock, decoMat, scatter(tr, 120, rnd, 14, 110, 3), rnd));
  } else {
    const pylon = mergeParts([
      { geo: new THREE.BoxGeometry(0.9, 16, 0.9), color: 0x1b1840, pos: [0, 8, 0] },
      { geo: new THREE.BoxGeometry(1.2, 0.7, 1.2), color: 0xffffff, pos: [0, 4, 0] },
      { geo: new THREE.BoxGeometry(1.2, 0.7, 1.2), color: 0xffffff, pos: [0, 9, 0] },
      { geo: new THREE.BoxGeometry(1.6, 1.4, 1.6), color: 0xffffff, pos: [0, 15.8, 0] },
    ]);
    const spots: Pt[] = [];
    for (let i = 4; i < tr.N; i += 13) {
      for (const side of [-1, 1]) {
        const off = tr.wallD + 2.4;
        spots.push({ x: tr.px[i] + tr.nx[i] * side * off, z: tr.pz[i] + tr.nz[i] * side * off, rot: 0, s: 1 });
      }
    }
    const mesh = new THREE.InstancedMesh(pylon, new THREE.MeshBasicMaterial({ vertexColors: true }), spots.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    spots.forEach((sp, i) => {
      m.makeTranslation(sp.x, 0, sp.z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(i % 2 ? 0x00e5ff : 0xff2bd6));
    });
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // ----- weather: snow -----
  let snow: THREE.Points | null = null;
  const SN = 700;
  const snowPos = new Float32Array(SN * 3);
  if (theme.weather === 'snow') {
    for (let i = 0; i < SN; i++) {
      snowPos[i * 3] = (rnd() - 0.5) * 140;
      snowPos[i * 3 + 1] = rnd() * 50;
      snowPos[i * 3 + 2] = (rnd() - 0.5) * 140;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const dot = keep(
      canvasTex(32, 32, (c) => {
        const gr = c.createRadialGradient(16, 16, 1, 16, 16, 15);
        gr.addColorStop(0, 'rgba(255,255,255,1)');
        gr.addColorStop(0.6, 'rgba(255,255,255,0.8)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = gr;
        c.fillRect(0, 0, 32, 32);
      }, false),
    );
    snow = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, color: 0xffffff, size: 0.5, transparent: true, opacity: 0.95, depthWrite: false, fog: false, alphaTest: 0.02 }));
    snow.frustumCulled = false;
    group.add(snow);
  }

  // ----- storm: rain, gloom, lightning -----
  const RN = 650;
  const rainBase = new Float32Array(RN * 3);
  const rainPos = new Float32Array(RN * 6);
  for (let i = 0; i < RN; i++) {
    rainBase[i * 3] = (rnd() - 0.5) * 90;
    rainBase[i * 3 + 1] = rnd() * 40;
    rainBase[i * 3 + 2] = (rnd() - 0.5) * 90;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xcfe2ff, transparent: true, opacity: 0, fog: false, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.visible = false;
  group.add(rain);
  let stormTarget = 0;
  let stormLevel = 0;
  let flashT = 0;
  const base = { near: theme.fogNear, far: theme.fogFar, hemi: theme.hemiIntensity, sun: theme.sunIntensity };
  const fogBase = new THREE.Color(theme.fog);
  const fogStorm = new THREE.Color(0x46505f);
  const topBase = new THREE.Color(theme.skyTop);
  const horBase = new THREE.Color(theme.skyHorizon);
  const gray = new THREE.Color(0x343b49);
  const white = new THREE.Color(0xffffff);
  const tmpC = new THREE.Color();
  const skyMat = sky.material as THREE.ShaderMaterial;

  scene.add(group);
  let objs = 0;
  group.traverse(() => objs++);
  lastObjects = objs;

  const update = (dt: number, camera: THREE.Camera, time: number) => {
    sky.position.copy(camera.position);
    clouds.position.set(camera.position.x, 0, camera.position.z);
    clouds.rotation.y += dt * 0.004;
    if (stars) stars.position.copy(camera.position);
    padTex.offset.y -= dt * 1.4;

    // storm state
    stormLevel += (stormTarget - stormLevel) * Math.min(1, dt * 0.9);
    if (flashT > 0) flashT = Math.max(0, flashT - dt);
    const fl = flashT > 0 ? (flashT / 0.3) * 5 : 0;
    const fog = scene.fog as THREE.Fog;
    fog.near = base.near * (1 - 0.5 * stormLevel);
    fog.far = base.far * (1 - 0.45 * stormLevel);
    tmpC.copy(fogBase).lerp(fogStorm, stormLevel * 0.55);
    if (fl > 0) tmpC.lerp(white, 0.45);
    fog.color.copy(tmpC);
    (scene.background as THREE.Color).copy(tmpC);
    skyMat.uniforms.uTop.value.copy(topBase).lerp(gray, stormLevel * 0.7);
    skyMat.uniforms.uHorizon.value.copy(horBase).lerp(fogStorm, stormLevel * 0.6);
    if (fl > 0) skyMat.uniforms.uHorizon.value.lerp(white, 0.4);
    hemi.intensity = base.hemi * (1 - 0.3 * stormLevel) + fl;
    sun.intensity = base.sun * (1 - 0.6 * stormLevel) + fl * 1.5;
    road.material.color.setScalar(1 - 0.22 * stormLevel);
    rain.visible = stormLevel > 0.02;
    if (rain.visible) {
      rainMat.opacity = 0.5 * stormLevel;
      rain.position.set(camera.position.x, 0, camera.position.z);
      for (let i = 0; i < RN; i++) {
        let y = rainBase[i * 3 + 1] - dt * 40;
        if (y < 0) y += 40;
        rainBase[i * 3 + 1] = y;
        const x = rainBase[i * 3];
        const z = rainBase[i * 3 + 2];
        rainPos[i * 6] = x;
        rainPos[i * 6 + 1] = y;
        rainPos[i * 6 + 2] = z;
        rainPos[i * 6 + 3] = x - 0.12;
        rainPos[i * 6 + 4] = y + 1.6;
        rainPos[i * 6 + 5] = z;
      }
      (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    if (snow) {
      const cp = camera.position;
      for (let i = 0; i < SN; i++) {
        let y = snowPos[i * 3 + 1] - dt * (4 + (i % 5));
        let x = snowPos[i * 3] + Math.sin(time * 0.8 + i) * dt * 0.8;
        let z = snowPos[i * 3 + 2] + Math.cos(time * 0.6 + i * 1.3) * dt * 0.6;
        if (y < 0) y += 50;
        if (x > 70) x -= 140;
        if (x < -70) x += 140;
        if (z > 70) z -= 140;
        if (z < -70) z += 140;
        snowPos[i * 3] = x;
        snowPos[i * 3 + 1] = y;
        snowPos[i * 3 + 2] = z;
      }
      snow.position.set(cp.x, 0, cp.z);
      (snow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // start lights blink
    const goPhase = time % 6;
    lightMeshes.forEach((l, i) => {
      const mat = l.material as THREE.MeshBasicMaterial;
      const on = goPhase > 2 && i < 3;
      mat.color.setHex(on ? 0xff2a2a : 0x3a0f0f);
    });
  };

  const dispose = () => {
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    textures.forEach((t) => t.dispose());
    scene.remove(group);
  };

  return {
    group,
    update,
    dispose,
    setStorm: (on: boolean) => {
      stormTarget = on ? 1 : 0;
    },
    flash: () => {
      flashT = 0.3;
    },
    get storm() {
      return stormLevel;
    },
  };
}

registerDll({
  name: 'world3d.dll',
  version: '4.0.0',
  description: 'Environment builder: baked road surface, elevation terrain, guardrails, stands, signs, tyre stacks & storm.',
  layer: 'render',
  sizeKB: 44,
  exports: ['buildWorld'],
  stats: () => `${worldsBuilt} worlds built, ${lastObjects} scene nodes`,
});
