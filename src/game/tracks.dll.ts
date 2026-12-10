import { registerDll } from './registry.dll';
import { angleDiff } from './mathx.dll';

export interface TrackTheme {
  skyTop: number;
  skyHorizon: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  ground: number;
  groundAlt: number;
  road: number;
  curbA: number;
  curbB: number;
  wallA: number;
  wallB: number;
  mountain: number;
  mountainStyle: 'cones' | 'mesas' | 'city';
  deco: 'trees' | 'cactus' | 'pine' | 'neon';
  night: boolean;
  weather: 'none' | 'snow';
  offroad: number;
  sunColor: number;
  sunDir: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  sunIntensity: number;
  hemiIntensity: number;
}

export interface MusicDef {
  bpm: number;
  root: number;
  mode: 'major' | 'minor' | 'dorian' | 'phrygian' | 'lydian';
  seed: number;
}

export interface TrackDef {
  id: string;
  name: string;
  subtitle: string;
  emoji: string;
  difficulty: number; // 1..3
  laps: number;
  scale?: number;
  points: [number, number][];
  theme: TrackTheme;
  music: MusicDef;
  boxFracs: number[];
  padFracs: { f: number; lat: number }[];
}

export interface BoxRow {
  idx: number;
  lats: number[];
}
export interface Pad {
  idx: number;
  lat: number;
}

export interface Track {
  def: TrackDef;
  N: number;
  spacing: number;
  length: number;
  px: Float32Array;
  pz: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  nx: Float32Array; // right-hand normal
  nz: Float32Array;
  heading: Float32Array;
  curv: Float32Array; // signed curvature, + = left
  halfW: number;
  curbW: number;
  wallD: number;
  boxes: BoxRow[];
  pads: Pad[];
}

/* ------------------------------------------------------------------ */
/*  Track definitions                                                  */
/* ------------------------------------------------------------------ */

export const TRACKS: TrackDef[] = [
  {
    id: 'meadow',
    name: 'Sunny Meadow Circuit',
    subtitle: 'Wide sweeping bends. A friendly warm-up.',
    emoji: '🌻',
    difficulty: 1,
    laps: 3,
    scale: 0.72,
    points: [
      [0, -260], [200, -260], [380, -230], [480, -140], [490, -20], [410, 70], [290, 100], [250, 190],
      [300, 290], [410, 340], [430, 440], [300, 490], [100, 450], [-40, 380], [-60, 270], [-170, 200],
      [-320, 230], [-440, 160], [-480, 40], [-450, -70], [-460, -190], [-370, -270], [-180, -275],
    ],
    theme: {
      skyTop: 0x2f8fff, skyHorizon: 0xd6f0ff, fog: 0xcfeaff, fogNear: 160, fogFar: 950,
      ground: 0x58b848, groundAlt: 0x4a9f3c, road: 0x5f636d, curbA: 0xe53935, curbB: 0xffffff,
      wallA: 0xffffff, wallB: 0x1e88e5, mountain: 0x7fa6c8, mountainStyle: 'cones', deco: 'trees',
      night: false, weather: 'none', offroad: 0.5, sunColor: 0xfff2d0, sunDir: [0.5, 0.75, 0.35],
      hemiSky: 0xbfe0ff, hemiGround: 0x5a8a45, sunIntensity: 2.4, hemiIntensity: 1.7,
    },
    music: { bpm: 142, root: 60, mode: 'major', seed: 11 },
    boxFracs: [0.1, 0.33, 0.55, 0.78],
    padFracs: [{ f: 0.2, lat: 0 }, { f: 0.45, lat: -4 }, { f: 0.66, lat: 4 }, { f: 0.9, lat: 0 }],
  },
  {
    id: 'dunes',
    name: 'Dune Dash Raceway',
    subtitle: 'Long straights, a dusty S-chicane and two hairpins.',
    emoji: '🏜️',
    difficulty: 2,
    laps: 3,
    scale: 0.93,
    points: [
      [100, 200], [-100, 200], [-300, 205], [-440, 190], [-520, 120], [-520, 20], [-450, -40],
      [-340, -50], [-220, -110], [-100, -50], [20, -110], [140, -60], [280, -80], [400, -70],
      [500, -20], [530, 80], [480, 170], [380, 205], [250, 200],
    ],
    theme: {
      skyTop: 0xff8a3d, skyHorizon: 0xffe7b8, fog: 0xffd9a0, fogNear: 200, fogFar: 1100,
      ground: 0xe6b86a, groundAlt: 0xd7a35a, road: 0x4f4a55, curbA: 0xff7a00, curbB: 0xfff3d0,
      wallA: 0xfff3d0, wallB: 0xc2410c, mountain: 0xc98a5a, mountainStyle: 'mesas', deco: 'cactus',
      night: false, weather: 'none', offroad: 0.42, sunColor: 0xffd9a0, sunDir: [-0.55, 0.55, 0.4],
      hemiSky: 0xffe1b0, hemiGround: 0xb98448, sunIntensity: 2.5, hemiIntensity: 1.7,
    },
    music: { bpm: 126, root: 57, mode: 'phrygian', seed: 29 },
    boxFracs: [0.08, 0.3, 0.52, 0.8],
    padFracs: [{ f: 0.15, lat: 0 }, { f: 0.38, lat: 4 }, { f: 0.58, lat: -4 }, { f: 0.9, lat: 0 }],
  },
  {
    id: 'frost',
    name: 'Frostbite Fields',
    subtitle: 'Snowy pines, long drifting arcs and tight S-bends.',
    emoji: '❄️',
    difficulty: 2,
    laps: 3,
    scale: 0.7,
    points: [
      [-150, 330], [50, 330], [250, 320], [400, 270], [460, 170], [400, 70], [270, 40], [190, -40],
      [240, -140], [360, -210], [380, -320], [290, -400], [140, -390], [40, -310], [-80, -330],
      [-190, -400], [-320, -370], [-380, -260], [-320, -160], [-200, -100], [-190, 0], [-290, 60],
      [-400, 130], [-410, 240], [-320, 320],
    ],
    theme: {
      skyTop: 0x5b9bd5, skyHorizon: 0xeaf4ff, fog: 0xe4f0fb, fogNear: 110, fogFar: 760,
      ground: 0xf2f8ff, groundAlt: 0xd8e6f4, road: 0x66728a, curbA: 0x1e88e5, curbB: 0xffffff,
      wallA: 0xffffff, wallB: 0x42a5f5, mountain: 0xaec3dc, mountainStyle: 'cones', deco: 'pine',
      night: false, weather: 'snow', offroad: 0.55, sunColor: 0xeaf4ff, sunDir: [0.3, 0.6, -0.5],
      hemiSky: 0xdcecff, hemiGround: 0x9fb4cc, sunIntensity: 2.2, hemiIntensity: 2.0,
    },
    music: { bpm: 132, root: 62, mode: 'lydian', seed: 47 },
    boxFracs: [0.07, 0.3, 0.5, 0.74],
    padFracs: [{ f: 0.14, lat: 0 }, { f: 0.4, lat: -4 }, { f: 0.62, lat: 4 }, { f: 0.88, lat: 0 }],
  },
  {
    id: 'neon',
    name: 'Neon Nights GP',
    subtitle: 'Midnight city streets. Technical, fast and glowing.',
    emoji: '🌃',
    difficulty: 3,
    laps: 3,
    scale: 0.82,
    points: [
      [-100, -220], [100, -220], [260, -220], [360, -170], [380, -80], [320, 0], [200, 20], [140, 90],
      [190, 170], [300, 200], [380, 270], [350, 360], [230, 380], [100, 340], [0, 260], [-100, 300],
      [-200, 360], [-320, 300], [-360, 200], [-270, 115], [-290, 15], [-380, -60], [-360, -160],
      [-260, -215],
    ],
    theme: {
      skyTop: 0x06001f, skyHorizon: 0x4a0f80, fog: 0x1a0640, fogNear: 90, fogFar: 700,
      ground: 0x150d2c, groundAlt: 0x1d1240, road: 0x2b2b3e, curbA: 0xff2bd6, curbB: 0x00e5ff,
      wallA: 0x00e5ff, wallB: 0xff2bd6, mountain: 0x24104a, mountainStyle: 'city', deco: 'neon',
      night: true, weather: 'none', offroad: 0.5, sunColor: 0x9a7bff, sunDir: [-0.3, 0.6, 0.5],
      hemiSky: 0x5a3cff, hemiGround: 0x2a1050, sunIntensity: 1.4, hemiIntensity: 1.6,
    },
    music: { bpm: 150, root: 57, mode: 'minor', seed: 83 },
    boxFracs: [0.09, 0.3, 0.52, 0.76],
    padFracs: [{ f: 0.16, lat: 0 }, { f: 0.4, lat: 4 }, { f: 0.6, lat: -4 }, { f: 0.88, lat: 0 }],
  },
];

export function getTrackDef(id: string): TrackDef {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

/* ------------------------------------------------------------------ */
/*  Spline sampling                                                    */
/* ------------------------------------------------------------------ */

type P2 = [number, number];

function mix(a: P2, b: P2, ta: number, tb: number, x: number): P2 {
  const w = (x - ta) / (tb - ta);
  return [a[0] * (1 - w) + b[0] * w, a[1] * (1 - w) + b[1] * w];
}

// centripetal Catmull-Rom (Barry–Goldman)
function crSeg(p0: P2, p1: P2, p2: P2, p3: P2, t: number): P2 {
  const d = (a: P2, b: P2) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]));
  const t0 = 0;
  const t1 = t0 + d(p0, p1);
  const t2 = t1 + d(p1, p2);
  const t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const A1 = mix(p0, p1, t0, t1, tt);
  const A2 = mix(p1, p2, t1, t2, tt);
  const A3 = mix(p2, p3, t2, t3, tt);
  const B1 = mix(A1, A2, t0, t2, tt);
  const B2 = mix(A2, A3, t1, t3, tt);
  return mix(B1, B2, t1, t2, tt);
}

export const TRACK_HALF_WIDTH = 10;
export const TRACK_CURB = 1.6;
export const TRACK_WALL = 19;

export function buildTrack(def: TrackDef): Track {
  const sc = def.scale ?? 1;
  const pts = def.points.map((p) => [p[0] * sc, p[1] * sc] as [number, number]);
  const M = pts.length;
  const STEPS = 40;
  const dense: number[] = [];
  for (let i = 0; i < M; i++) {
    const p0 = pts[(i - 1 + M) % M];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % M];
    const p3 = pts[(i + 2) % M];
    for (let s = 0; s < STEPS; s++) {
      const q = crSeg(p0, p1, p2, p3, s / STEPS);
      dense.push(q[0], q[1]);
    }
  }
  const D = dense.length / 2;
  const cum = new Float64Array(D + 1);
  for (let i = 0; i < D; i++) {
    const j = (i + 1) % D;
    cum[i + 1] = cum[i] + Math.hypot(dense[2 * j] - dense[2 * i], dense[2 * j + 1] - dense[2 * i + 1]);
  }
  const L = cum[D];
  const N = Math.round(L / 2.5);
  const spacing = L / N;

  const px = new Float32Array(N);
  const pz = new Float32Array(N);
  let j = 0;
  for (let k = 0; k < N; k++) {
    const s = k * spacing;
    while (j < D - 1 && cum[j + 1] < s) j++;
    const j2 = (j + 1) % D;
    const seg = cum[j + 1] - cum[j];
    const f = seg > 0 ? (s - cum[j]) / seg : 0;
    px[k] = dense[2 * j] + (dense[2 * j2] - dense[2 * j]) * f;
    pz[k] = dense[2 * j + 1] + (dense[2 * j2 + 1] - dense[2 * j + 1]) * f;
  }

  const tx = new Float32Array(N);
  const tz = new Float32Array(N);
  const nx = new Float32Array(N);
  const nz = new Float32Array(N);
  const heading = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const a = (k - 1 + N) % N;
    const b = (k + 1) % N;
    let dx = px[b] - px[a];
    let dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    tx[k] = dx;
    tz[k] = dz;
    nx[k] = -dz;
    nz[k] = dx;
    heading[k] = Math.atan2(dx, dz);
  }
  const curv = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const a = (k - 2 + N) % N;
    const b = (k + 2) % N;
    curv[k] = angleDiff(heading[a], heading[b]) / (4 * spacing);
  }

  const track: Track = {
    def,
    N,
    spacing,
    length: L,
    px,
    pz,
    tx,
    tz,
    nx,
    nz,
    heading,
    curv,
    halfW: TRACK_HALF_WIDTH,
    curbW: TRACK_CURB,
    wallD: TRACK_WALL,
    boxes: [],
    pads: [],
  };

  const straightest = (frac: number, range = 0.05) => {
    const c = Math.round(frac * N);
    const R = Math.round(range * N);
    let best = Infinity;
    let bi = c;
    for (let d = -R; d <= R; d += 2) {
      const i = (c + d + N) % N;
      let m = 0;
      for (let k = -10; k <= 10; k += 2) m = Math.max(m, Math.abs(curv[(i + k + N) % N]));
      if (m < best) {
        best = m;
        bi = i;
      }
    }
    return bi;
  };

  track.boxes = def.boxFracs.map((f) => ({ idx: straightest(f), lats: [-6, -2, 2, 6] }));
  track.pads = def.padFracs.map((p) => ({ idx: straightest(p.f, 0.04), lat: p.lat }));
  return track;
}

/* ------------------------------------------------------------------ */
/*  Queries                                                            */
/* ------------------------------------------------------------------ */

export interface Locate {
  idx: number;
  lat: number;
  i: number;
}

function finishLocate(tr: Track, x: number, z: number, bi: number, out: Locate) {
  const dx = x - tr.px[bi];
  const dz = z - tr.pz[bi];
  const s = dx * tr.tx[bi] + dz * tr.tz[bi];
  out.lat = dx * tr.nx[bi] + dz * tr.nz[bi];
  let idx = bi + s / tr.spacing;
  while (idx < 0) idx += tr.N;
  while (idx >= tr.N) idx -= tr.N;
  out.idx = idx;
  out.i = bi;
}

export function locate(tr: Track, x: number, z: number, hint: number, out: Locate, win = 26) {
  const N = tr.N;
  const h = Math.round(hint);
  let best = Infinity;
  let bi = 0;
  for (let d = -win; d <= win; d++) {
    let i = (h + d) % N;
    if (i < 0) i += N;
    const dx = x - tr.px[i];
    const dz = z - tr.pz[i];
    const dd = dx * dx + dz * dz;
    if (dd < best) {
      best = dd;
      bi = i;
    }
  }
  finishLocate(tr, x, z, bi, out);
}

export interface TrackPoint {
  x: number;
  z: number;
  heading: number;
}

/** world point at fractional sample index + lateral offset (+ = right) */
export function pointAt(tr: Track, idx: number, lat: number, out: TrackPoint) {
  const N = tr.N;
  let f = Math.floor(idx);
  const w = idx - f;
  f = ((f % N) + N) % N;
  const g = (f + 1) % N;
  const cx = tr.px[f] + (tr.px[g] - tr.px[f]) * w;
  const cz = tr.pz[f] + (tr.pz[g] - tr.pz[f]) * w;
  let tx = tr.tx[f] + (tr.tx[g] - tr.tx[f]) * w;
  let tz = tr.tz[f] + (tr.tz[g] - tr.tz[f]) * w;
  const l = Math.hypot(tx, tz) || 1;
  tx /= l;
  tz /= l;
  out.x = cx + -tz * lat;
  out.z = cz + tx * lat;
  out.heading = Math.atan2(tx, tz);
}

export function curvAt(tr: Track, idx: number): number {
  const N = tr.N;
  const i = ((Math.floor(idx) % N) + N) % N;
  return tr.curv[i];
}

/** grid slot 0 = pole position */
export function gridSlot(tr: Track, slot: number) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const dist = 9 + row * 7.5 + (col ? 3.6 : 0);
  let idx = -dist / tr.spacing;
  idx = ((idx % tr.N) + tr.N) % tr.N;
  const p: TrackPoint = { x: 0, z: 0, heading: 0 };
  pointAt(tr, idx, col === 0 ? -4.6 : 4.6, p);
  return { x: p.x, z: p.z, heading: p.heading, idx };
}

registerDll({
  name: 'tracks.dll',
  version: '4.2.0',
  description: 'Circuit designer: Catmull-Rom splines, arc-length sampling, grid, pads & item rows.',
  layer: 'sim',
  sizeKB: 14,
  exports: ['TRACKS', 'buildTrack', 'locate', 'pointAt', 'gridSlot', 'curvAt'],
  stats: () => `${TRACKS.length} circuits in the garage`,
});
