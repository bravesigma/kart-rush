import { useEffect, useRef } from 'react';
import { registerDll } from '../game/registry.dll';
import type { Race } from '../game/race.dll';

registerDll({
  name: 'minimap.dll',
  version: '2.1.0',
  description: 'Detailed canvas minimap: curbs, direction chevrons, pads, item boxes, hazards, projectiles, meteors & kart arrows.',
  layer: 'ui',
  sizeKB: 9,
  exports: ['Minimap'],
  stats: () => 'blitting at display refresh',
});

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const PROJ_COLORS: Record<string, string> = { rocket: '#ff4d4d', homing: '#ff3df2', ice: '#aee9ff', boomerang: '#ffe14d' };

export function Minimap({ getRace, size = 156 }: { getRace: () => Race | null; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const race = getRace();
    const canvas = ref.current;
    if (!race || !canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const tr = race.track;
    const th = tr.def.theme;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < tr.N; i++) {
      minX = Math.min(minX, tr.px[i]);
      maxX = Math.max(maxX, tr.px[i]);
      minZ = Math.min(minZ, tr.pz[i]);
      maxZ = Math.max(maxZ, tr.pz[i]);
    }
    const pad = 18;
    const sc = (size - pad * 2) / Math.max(maxX - minX, maxZ - minZ);
    const ox = (size - (maxX - minX) * sc) / 2;
    const oz = (size - (maxZ - minZ) * sc) / 2;
    const mx = (x: number) => (x - minX) * sc + ox;
    const mz = (z: number) => (z - minZ) * sc + oz;
    const W = Math.max(5, size / 24);

    // ----- baked layer -----
    const base = document.createElement('canvas');
    base.width = size * dpr;
    base.height = size * dpr;
    const b = base.getContext('2d')!;
    b.scale(dpr, dpr);
    // terrain tint + grid
    const bg = b.createRadialGradient(size / 2, size / 2, size * 0.1, size / 2, size / 2, size * 0.75);
    bg.addColorStop(0, hex(th.ground));
    bg.addColorStop(1, hex(th.groundAlt));
    b.globalAlpha = 0.3;
    b.fillStyle = bg;
    b.fillRect(0, 0, size, size);
    b.globalAlpha = 0.08;
    b.strokeStyle = '#fff';
    b.lineWidth = 0.5;
    for (let g = 0; g < size; g += size / 8) {
      b.beginPath();
      b.moveTo(g, 0);
      b.lineTo(g, size);
      b.moveTo(0, g);
      b.lineTo(size, g);
      b.stroke();
    }
    b.globalAlpha = 1;
    const path = () => {
      b.beginPath();
      for (let i = 0; i <= tr.N; i += 3) {
        const k = i % tr.N;
        if (i === 0) b.moveTo(mx(tr.px[k]), mz(tr.pz[k]));
        else b.lineTo(mx(tr.px[k]), mz(tr.pz[k]));
      }
      b.closePath();
    };
    b.lineJoin = 'round';
    b.lineCap = 'butt';
    b.setLineDash([]);
    path();
    b.strokeStyle = 'rgba(0,0,0,0.8)';
    b.lineWidth = W + 4;
    b.stroke();
    path();
    b.strokeStyle = hex(th.curbA);
    b.lineWidth = W + 1.6;
    b.setLineDash([5, 5]);
    b.stroke();
    path();
    b.strokeStyle = hex(th.curbB);
    b.lineDashOffset = 5;
    b.stroke();
    b.lineDashOffset = 0;
    b.setLineDash([]);
    path();
    b.strokeStyle = '#444b63';
    b.lineWidth = W - 0.6;
    b.stroke();
    path();
    b.strokeStyle = 'rgba(255,255,255,0.45)';
    b.lineWidth = 0.9;
    b.setLineDash([3, 4]);
    b.stroke();
    b.setLineDash([]);
    // direction chevrons
    b.strokeStyle = 'rgba(255,255,255,0.7)';
    b.lineWidth = 1.2;
    for (let i = 20; i < tr.N; i += 70) {
      b.save();
      b.translate(mx(tr.px[i]), mz(tr.pz[i]));
      b.rotate(Math.atan2(tr.tz[i], tr.tx[i]));
      b.beginPath();
      b.moveTo(-2, -2.2);
      b.lineTo(1.5, 0);
      b.lineTo(-2, 2.2);
      b.stroke();
      b.restore();
    }
    // boost pads
    b.fillStyle = '#ffd23f';
    for (const p of tr.pads) {
      const k = Math.floor(p.idx) % tr.N;
      b.save();
      b.translate(mx(tr.px[k] + tr.nx[k] * p.lat), mz(tr.pz[k] + tr.nz[k] * p.lat));
      b.rotate(Math.atan2(tr.tz[k], tr.tx[k]));
      b.beginPath();
      b.moveTo(3, 0);
      b.lineTo(-2.4, -2.6);
      b.lineTo(-1, 0);
      b.lineTo(-2.4, 2.6);
      b.closePath();
      b.fill();
      b.restore();
    }
    // start / finish checker
    {
      const nx = tr.nx[0] * sc;
      const nz = tr.nz[0] * sc;
      const l = Math.hypot(nx, nz) || 1;
      const ux = (nx / l) * (W * 0.7);
      const uz = (nz / l) * (W * 0.7);
      const cx = mx(tr.px[0]);
      const cz = mz(tr.pz[0]);
      b.lineWidth = 3;
      b.strokeStyle = '#fff';
      b.beginPath();
      b.moveTo(cx - ux, cz - uz);
      b.lineTo(cx + ux, cz + uz);
      b.stroke();
      b.strokeStyle = '#111';
      b.setLineDash([2, 2]);
      b.stroke();
      b.setLineDash([]);
    }

    const arrow = (x: number, y: number, heading: number, s: number, fill: string, stroke: string, lw = 1.4) => {
      ctx.save();
      ctx.translate(x, y);
      // map x = world x, map y = world z → forward = (sin h, cos h); tip at local +y rotated by -heading
      ctx.rotate(-heading);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, s);
      ctx.lineTo(s * 0.78, -s * 0.8);
      ctx.lineTo(0, -s * 0.35);
      ctx.lineTo(-s * 0.78, -s * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(base, 0, 0, size, size);
      const t = performance.now() / 1000;
      const small = size < 200;

      // item boxes
      for (const bx of race.boxes) {
        if (bx.t > 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fillRect(mx(bx.x) - 0.8, mz(bx.z) - 0.8, 1.6, 1.6);
        } else {
          ctx.fillStyle = `hsl(${(t * 90) % 360},90%,65%)`;
          ctx.fillRect(mx(bx.x) - 1.4, mz(bx.z) - 1.4, 2.8, 2.8);
        }
      }
      // hazards
      for (const h of race.hazards) {
        if (h.kind === 'mine') {
          ctx.strokeStyle = `rgba(255,70,50,${0.5 + 0.5 * Math.sin(t * 10)})`;
          ctx.fillStyle = '#ff3b2f';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(mx(h.x), mz(h.z), 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(mx(h.x), mz(h.z), 4, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(176,107,255,0.85)';
          ctx.beginPath();
          ctx.arc(mx(h.x), mz(h.z), 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // meteors
      for (const m of race.meteors) {
        const u = 1 - m.t / m.total;
        ctx.strokeStyle = `rgba(255,70,50,${0.5 + 0.5 * Math.sin(t * 16)})`;
        ctx.fillStyle = `rgba(255,90,40,${0.15 + 0.3 * u})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mx(m.x), mz(m.z), Math.max(3, m.r * sc), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // projectiles
      for (const p of race.projs) {
        ctx.fillStyle = PROJ_COLORS[p.kind] ?? '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx(p.x), mz(p.z), 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // karts
      for (const k of race.karts) {
        if (k.isPlayer) continue;
        ctx.globalAlpha = k.ghostT > 0 ? 0.45 : 1;
        arrow(mx(k.x), mz(k.z), k.heading, small ? 4.2 : 5.4, hex(k.color), 'rgba(0,0,0,0.85)', 1.2);
        if (k.frozenT > 0 || k.megaT > 0) {
          ctx.strokeStyle = k.frozenT > 0 ? '#aee9ff' : '#7be04a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(mx(k.x), mz(k.z), 6.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (k.rank < 3) {
          ctx.font = `bold ${small ? 8 : 10}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = 'rgba(0,0,0,0.85)';
          ctx.fillStyle = k.rank === 0 ? '#ffd23f' : '#fff';
          ctx.strokeText(String(k.rank + 1), mx(k.x), mz(k.z) - 7);
          ctx.fillText(String(k.rank + 1), mx(k.x), mz(k.z) - 7);
        }
      }
      // player: view cone, pulse ring, arrow
      const p = race.player;
      const px = mx(p.x);
      const pz = mz(p.z);
      const a = Math.atan2(Math.cos(p.heading), Math.sin(p.heading));
      // two static wedges instead of a gradient rebuilt every frame
      for (const [r, alpha] of [[size * 0.2, 0.1], [size * 0.12, 0.14]] as [number, number][]) {
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(px, pz);
        ctx.arc(px, pz, r, a - 0.42, a + 0.42);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(t * 5)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, pz, 9 + Math.sin(t * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      arrow(px, pz, p.heading, small ? 6.5 : 8.5, '#ffffff', hex(p.color), 2.2);

      // lap progress bar + lap label
      const N = tr.N;
      const frac = Math.max(0, Math.min(1, (((p.progress % N) + N) % N) / N));
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(8, size - 11, size - 16, 4);
      ctx.fillStyle = '#7dff6a';
      ctx.fillRect(8, size - 11, (size - 16) * (p.finished ? 1 : frac), 4);
      ctx.font = `bold ${small ? 8 : 10}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(`${tr.def.emoji} ${tr.def.name.split(' ')[0].toUpperCase()}`, 8, 12);
      ctx.textAlign = 'right';
      ctx.fillText(`${(tr.length / 1000).toFixed(2)} km`, size - 8, 12);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [getRace, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="rounded-2xl border border-white/20 bg-slate-950/60 shadow-lg backdrop-blur-sm"
    />
  );
}
