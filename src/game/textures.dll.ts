import * as THREE from 'three';
import { registerDll } from './registry.dll';

export interface TexPair {
  map: THREE.Texture;
  rough: THREE.Texture;
}

export function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  repeat = true,
  aniso = 8,
) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

/** Grey-scale roughness/metalness companion drawn from the same noise. */
export function grayTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------------ */
/*  The road: one baked texture across the full width (asphalt + curbs) */
/*  u = 0..1 across the track, v = metres along it.                     */
/* ------------------------------------------------------------------ */

export const ROAD_W = 1024;
export const ROAD_H = 1024;

export function buildRoadSurface(o: {
  road: number;
  curbA: number;
  curbB: number;
  paint: number;
  night: boolean;
  wet: boolean;
  rnd: () => number;
}) {
  const g0 = '#' + o.road.toString(16).padStart(6, '0');
  const ca = '#' + o.curbA.toString(16).padStart(6, '0');
  const cb = '#' + o.curbB.toString(16).padStart(6, '0');
  const px = '#' + o.paint.toString(16).padStart(6, '0');
  const rnd = o.rnd;

  const map = canvasTex(ROAD_W, ROAD_H, (g) => {
    const W = ROAD_W;
    const H = ROAD_H;
    const shoulder = 0.085; // fraction of width each side that is curb/kerb
    const x0 = W * shoulder;
    const x1 = W - W * shoulder;

    // asphalt base with longitudinal tonal banding (lane wear)
    g.fillStyle = g0;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const w = 6 + rnd() * 26;
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.035)';
      g.fillRect(x, 0, w, H);
    }
    // darker wheel tracks
    for (const fx of [0.24, 0.4, 0.6, 0.76]) {
      const x = x0 + (x1 - x0) * fx;
      const grad = g.createLinearGradient(x - 26, 0, x + 26, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.16)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(x - 26, 0, 52, H);
    }
    // aggregate speckle
    for (let i = 0; i < 5200; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const y = rnd() * H;
      const v = rnd();
      g.fillStyle = v < 0.5 ? 'rgba(0,0,0,0.18)' : v < 0.8 ? 'rgba(255,255,255,0.10)' : 'rgba(120,110,100,0.16)';
      g.fillRect(x, y, 1 + (rnd() < 0.2 ? 1 : 0), 1 + (rnd() < 0.2 ? 1 : 0));
    }
    // tar seams across the road
    for (let i = 0; i < 7; i++) {
      const y = rnd() * H;
      g.strokeStyle = 'rgba(20,20,22,0.55)';
      g.lineWidth = 2 + rnd() * 2;
      g.beginPath();
      g.moveTo(x0 - 4, y);
      g.bezierCurveTo(W * 0.35, y + (rnd() - 0.5) * 14, W * 0.65, y + (rnd() - 0.5) * 14, x1 + 4, y + (rnd() - 0.5) * 8);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.06)';
      g.lineWidth = 1;
      g.stroke();
    }
    // longitudinal crack
    for (let i = 0; i < 3; i++) {
      const x = x0 + 40 + rnd() * (x1 - x0 - 80);
      g.strokeStyle = 'rgba(15,15,17,0.5)';
      g.lineWidth = 1.5 + rnd();
      g.beginPath();
      g.moveTo(x, 0);
      for (let y = 0; y < H; y += 40) g.lineTo(x + (rnd() - 0.5) * 7, y);
      g.stroke();
    }
    // repair patches
    for (let i = 0; i < 5; i++) {
      const x = x0 + rnd() * (x1 - x0 - 90);
      const y = rnd() * H;
      const w = 60 + rnd() * 130;
      const h = 40 + rnd() * 120;
      g.fillStyle = 'rgba(18,18,20,0.4)';
      g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = 3;
      g.strokeRect(x, y, w, h);
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      g.lineWidth = 1;
      g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    }
    // oil / fluid stains
    for (let i = 0; i < 4; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const y = rnd() * H;
      const r = 20 + rnd() * 45;
      const gr = g.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(30,26,22,0.4)');
      gr.addColorStop(1, 'rgba(30,26,22,0)');
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // potholes
    for (let i = 0; i < 6; i++) {
      const x = x0 + 20 + rnd() * (x1 - x0 - 40);
      const y = rnd() * H;
      const r = 5 + rnd() * 11;
      g.fillStyle = 'rgba(10,10,12,0.75)';
      g.beginPath();
      g.ellipse(x, y, r, r * (0.6 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.14)';
      g.lineWidth = 1.5;
      g.stroke();
    }
    // painted lines: solid edges, dashed centre
    g.fillStyle = px;
    g.globalAlpha = o.night ? 0.95 : 0.86;
    g.fillRect(x0 + 7, 0, 9, H);
    g.fillRect(x1 - 16, 0, 9, H);
    const dash = H / 8;
    for (let y = 0; y < H; y += dash) {
      g.fillRect(W / 2 - 5, y, 10, dash * 0.5);
    }
    // racing line guides (faint)
    g.globalAlpha = 0.1;
    for (const fx of [0.3, 0.7]) {
      const x = x0 + (x1 - x0) * fx;
      for (let y = 0; y < H; y += 46) g.fillRect(x, y, 4, 24);
    }
    g.globalAlpha = 1;

    // curbs (kerbs): red/white or theme colours, alternating every 128 px (~3.5 m)
    const curbW = x0;
    for (let i = 0; i < 8; i++) {
      const y = (i * H) / 8;
      const hh = H / 8;
      g.fillStyle = i % 2 ? ca : cb;
      g.fillRect(0, y, curbW, hh);
      g.fillRect(W - curbW, y, curbW, hh);
      // kerb bevel + shadow
      const gr = g.createLinearGradient(0, 0, curbW, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0.35)');
      gr.addColorStop(0.7, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = gr;
      g.fillRect(0, y, curbW, hh);
      const gr2 = g.createLinearGradient(W, 0, W - curbW, 0);
      gr2.addColorStop(0, 'rgba(0,0,0,0.35)');
      gr2.addColorStop(0.7, 'rgba(0,0,0,0)');
      gr2.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = gr2;
      g.fillRect(W - curbW, y, curbW, hh);
      // kerb scuffs
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (let k = 0; k < 10; k++) {
        const x = rnd() < 0.5 ? rnd() * curbW : W - curbW + rnd() * curbW;
        g.fillRect(x, y + rnd() * hh, 3 + rnd() * 8, 2 + rnd() * 5);
      }
    }
    // kerb joint lines
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      const y = (i * H) / 8;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(curbW, y);
      g.moveTo(W - curbW, y);
      g.lineTo(W, y);
      g.stroke();
    }
    // grass / gravel verge beyond the kerb
    g.fillStyle = o.night ? '#141026' : '#3f7a35';
    g.fillRect(0, 0, 3, H);
    g.fillRect(W - 3, 0, 3, H);

    if (o.wet) {
      g.fillStyle = 'rgba(20,30,50,0.28)';
      g.fillRect(0, 0, W, H);
    }
  });

  const rough = grayTex(ROAD_W, ROAD_H, (g) => {
    const W = ROAD_W;
    const H = ROAD_H;
    const x0 = W * 0.085;
    const x1 = W - W * 0.085;
    g.fillStyle = '#b0b0b0';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 4200; i++) {
      const x = rnd() < 0.5 ? rnd() * W : x0 + rnd() * (x1 - x0);
      const y = rnd() * H;
      const v = 120 + Math.floor(rnd() * 110);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, y, 1 + (rnd() < 0.25 ? 1 : 0), 1);
    }
    // painted lines are smoother (lower roughness → darker grey)
    g.fillStyle = '#787878';
    g.fillRect(x0 + 7, 0, 9, H);
    g.fillRect(x1 - 16, 0, 9, H);
    // kerbs: polished
    g.fillStyle = '#8a8a8a';
    g.fillRect(0, 0, W * 0.085, H);
    g.fillRect(W - W * 0.085, 0, W * 0.085, H);
  });

  return { map, rough };
}

/* ------------------------------------------------------------------ */
/*  Ground: grass / sand / snow with large-scale variation             */
/* ------------------------------------------------------------------ */

export function buildGroundSurface(o: { base: number; alt: number; kind: 'grass' | 'sand' | 'snow' | 'city'; rnd: () => number }) {
  const base = '#' + o.base.toString(16).padStart(6, '0');
  const alt = '#' + o.alt.toString(16).padStart(6, '0');
  const rnd = o.rnd;
  const map = canvasTex(512, 512, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    // large blotches for non-uniformity
    for (let i = 0; i < 70; i++) {
      g.fillStyle = alt;
      g.globalAlpha = 0.25 + rnd() * 0.4;
      g.beginPath();
      g.ellipse(rnd() * 512, rnd() * 512, 30 + rnd() * 90, 24 + rnd() * 70, rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    if (o.kind === 'grass') {
      for (let i = 0; i < 3600; i++) {
        const x = rnd() * 512;
        const y = rnd() * 512;
        g.strokeStyle = rnd() < 0.5 ? 'rgba(30,90,30,0.5)' : 'rgba(150,210,110,0.45)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 3);
        g.stroke();
      }
      for (let i = 0; i < 40; i++) {
        g.fillStyle = ['rgba(255,255,255,0.5)', 'rgba(255,230,90,0.6)', 'rgba(255,150,200,0.5)'][i % 3];
        g.beginPath();
        g.arc(rnd() * 512, rnd() * 512, 1.6 + rnd() * 1.6, 0, Math.PI * 2);
        g.fill();
      }
    } else if (o.kind === 'sand') {
      for (let i = 0; i < 4200; i++) {
        const v = rnd();
        g.fillStyle = v < 0.5 ? 'rgba(120,86,44,0.35)' : 'rgba(255,238,200,0.4)';
        g.fillRect(rnd() * 512, rnd() * 512, 2, 1);
      }
      g.strokeStyle = 'rgba(255,240,205,0.18)';
      g.lineWidth = 6;
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        const y = rnd() * 512;
        g.moveTo(0, y);
        g.bezierCurveTo(140, y + 30, 340, y - 30, 512, y + 10);
        g.stroke();
      }
    } else if (o.kind === 'snow') {
      for (let i = 0; i < 3200; i++) {
        g.fillStyle = rnd() < 0.4 ? 'rgba(190,215,235,0.5)' : 'rgba(255,255,255,0.7)';
        g.beginPath();
        g.arc(rnd() * 512, rnd() * 512, 1 + rnd() * 2.4, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = 'rgba(170,200,225,0.22)';
      g.lineWidth = 10;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        const y = rnd() * 512;
        g.moveTo(0, y);
        g.bezierCurveTo(170, y + 40, 340, y - 40, 512, y);
        g.stroke();
      }
    } else {
      // city tarmac apron with painted bays
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = 4;
      for (let i = 0; i < 512; i += 64) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 512);
        g.stroke();
      }
      for (let i = 0; i < 3000; i++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.06)';
        g.fillRect(rnd() * 512, rnd() * 512, 2, 2);
      }
    }
  });

  const rough = grayTex(512, 512, (g) => {
    g.fillStyle = o.kind === 'snow' ? '#5a5a5a' : '#d0d0d0';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2400; i++) {
      const v = o.kind === 'snow' ? 60 + Math.floor(rnd() * 90) : 150 + Math.floor(rnd() * 100);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(rnd() * 512, rnd() * 512, 3, 3);
    }
  });

  return { map, rough };
}

/* ------------------------------------------------------------------ */
/*  Barriers: tyre-wall, guardrail, armco, concrete, neon panel         */
/* ------------------------------------------------------------------ */

export function buildBarrierSurface(kind: 'armco' | 'tyre' | 'concrete' | 'neon', colors: [number, number], rnd: () => number) {
  const a = '#' + colors[0].toString(16).padStart(6, '0');
  const b = '#' + colors[1].toString(16).padStart(6, '0');
  const W = 512;
  const H = 128;
  const map = canvasTex(W, H, (g) => {
    if (kind === 'armco') {
      // corrugated steel with bolt line
      for (let x = 0; x < W; x += 16) {
        const t = (x % 32) / 32;
        const shade = 0.55 + 0.45 * Math.sin(t * Math.PI * 2);
        g.fillStyle = `rgba(${Math.round(190 * shade)},${Math.round(195 * shade)},${Math.round(205 * shade)},1)`;
        g.fillRect(x, 0, 16, H);
      }
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, 0, W, 8);
      g.fillRect(0, H - 26, W, 8);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let x = 24; x < W; x += 64) {
        g.beginPath();
        g.arc(x, H * 0.5, 5, 0, Math.PI * 2);
        g.fill();
      }
      // scuffs
      for (let i = 0; i < 26; i++) {
        g.fillStyle = 'rgba(0,0,0,0.16)';
        g.fillRect(rnd() * W, rnd() * H, 10 + rnd() * 40, 3 + rnd() * 7);
      }
    } else if (kind === 'tyre') {
      // stacked tyres (3 visible rows)
      g.fillStyle = '#0d0d10';
      g.fillRect(0, 0, W, H);
      for (let row = 0; row < 3; row++) {
        const cy = 22 + row * 42;
        for (let x = 16; x < W + 32; x += 34) {
          const off = row % 2 ? 17 : 0;
          g.fillStyle = '#1a1a1f';
          g.beginPath();
          g.ellipse(x + off, cy, 18, 19, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.16)';
          g.lineWidth = 2;
          g.stroke();
          g.fillStyle = '#08080a';
          g.beginPath();
          g.ellipse(x + off, cy, 7, 8, 0, 0, Math.PI * 2);
          g.fill();
          if ((x + row) % 3 === 0) {
            g.fillStyle = '#c62828';
            g.beginPath();
            g.ellipse(x + off, cy, 18, 19, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = '#08080a';
            g.beginPath();
            g.ellipse(x + off, cy, 7, 8, 0, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    } else if (kind === 'concrete') {
      g.fillStyle = '#b9bcc4';
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 3000; i++) {
        const v = rnd();
        g.fillStyle = v < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.14)';
        g.fillRect(rnd() * W, rnd() * H, 2, 2);
      }
      g.fillStyle = a;
      for (let x = 0; x < W; x += 128) g.fillRect(x, 0, 64, H);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, H - 10, W, 10);
      g.strokeStyle = 'rgba(60,60,66,0.8)';
      g.lineWidth = 3;
      for (let x = 0; x < W; x += 128) {
        g.strokeRect(x, 4, 128, H - 14);
      }
      for (let i = 0; i < 30; i++) {
        g.fillStyle = 'rgba(0,0,0,0.14)';
        g.fillRect(rnd() * W, 20 + rnd() * 80, 8 + rnd() * 30, 3 + rnd() * 8);
      }
    } else {
      // neon panel
      g.fillStyle = '#0b0620';
      g.fillRect(0, 0, W, H);
      g.fillStyle = a;
      g.fillRect(0, 0, W, 6);
      g.fillRect(0, H - 6, W, 6);
      g.fillStyle = b;
      for (let x = 0; x < W; x += 64) {
        g.fillRect(x + 6, 20, 52, 6);
        g.fillRect(x + 6, H - 26, 52, 6);
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      for (let x = 0; x < W; x += 32) g.fillRect(x + 14, H * 0.5 - 3, 4, 6);
    }
  });

  const rough = grayTex(W, H, (g) => {
    g.fillStyle = kind === 'neon' ? '#404040' : kind === 'concrete' ? '#e0e0e0' : '#909090';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 1600; i++) {
      const v = kind === 'neon' ? 40 + Math.floor(rnd() * 60) : 110 + Math.floor(rnd() * 120);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(rnd() * W, rnd() * H, 4, 4);
    }
  });

  return { map, rough };
}

/* ------------------------------------------------------------------ */
/*  Decals: spectator stands, marshal post, road signs, tyre stacks    */
/* ------------------------------------------------------------------ */

export function buildStandTexture(rnd: () => number) {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = '#1e2230';
    g.fillRect(0, 0, 256, 128);
    const cols = ['#ff5f5f', '#ffd23f', '#5ee0ff', '#7dff6a', '#ff8ae0', '#ffffff', '#c9b8ff'];
    for (let row = 0; row < 6; row++) {
      for (let x = 0; x < 256; x += 9) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.globalAlpha = 0.65 + rnd() * 0.35;
        g.beginPath();
        g.arc(x + 4 + (row % 2) * 4, 16 + row * 18, 4.2, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(20,24,34,0.85)';
        g.fillRect(x + 1 + (row % 2) * 4, 20 + row * 18, 7, 8);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = '#2a3040';
    g.fillRect(0, 0, 256, 8);
    g.fillRect(0, 120, 256, 8);
  });
}

export function buildSignTexture(label: string, bg: string, fg = '#ffffff') {
  return canvasTex(256, 128, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = fg;
    g.font = '900 44px Impact, "Arial Black", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 128, 66);
  });
}

registerDll({
  name: 'textures.dll',
  version: '1.0.0',
  description: 'Procedural texture foundry: road surface, terrain, barriers, kerbs, stands & signage.',
  layer: 'render',
  sizeKB: 12,
  exports: ['buildRoadSurface', 'buildGroundSurface', 'buildBarrierSurface', 'buildStandTexture', 'canvasTex'],
  stats: () => 'all bitmaps generated at runtime',
});
