import { registerDll } from './registry.dll';
import { emit } from './events.dll';
import { applyBoost, hitKart } from './physics.dll';
import { locate, type Locate, type Track } from './tracks.dll';
import type { Kart } from './types';

const scratch: Locate = { idx: 0, lat: 0, i: 0 };
let wallBumps = 0;
let kartBumps = 0;
let nearMisses = 0;

/** Re-locate a kart on the track: progress, lateral offset, walls, boost pads. */
export function updateTrackState(k: Kart, tr: Track, dt: number) {
  locate(tr, k.x, k.z, k.idx, scratch);
  const N = tr.N;
  let d = scratch.idx - k.idx;
  if (d > N / 2) d -= N;
  else if (d < -N / 2) d += N;
  k.progress += d;
  k.idx = scratch.idx;
  k.lat = scratch.lat;

  if (d < -0.02 && k.speed > 4) k.wrongWay = Math.min(3, k.wrongWay + dt);
  else k.wrongWay = Math.max(0, k.wrongWay - dt * 2);

  // walls
  const alat = Math.abs(scratch.lat);
  if (alat > tr.wallD) {
    const s = Math.sign(scratch.lat);
    const ox = tr.nx[scratch.i] * s;
    const oz = tr.nz[scratch.i] * s;
    const pen = alat - tr.wallD;
    k.x -= ox * pen;
    k.z -= oz * pen;
    let vx = Math.sin(k.heading) * k.speed;
    let vz = Math.cos(k.heading) * k.speed;
    const vn = vx * ox + vz * oz;
    if (vn > 0) {
      vx -= ox * vn * 1.25;
      vz -= oz * vn * 1.25;
      if (k.speed > 0) {
        k.heading = Math.atan2(vx, vz);
        k.speed = Math.hypot(vx, vz) * 0.93;
      } else {
        k.speed *= 0.5;
      }
      k.bx -= ox * vn * 0.12;
      k.bz -= oz * vn * 0.12;
      if (vn > 6) {
        k.wallHit = 1;
        wallBumps++;
        emit('wall', { kart: k, strength: vn, nx: -ox, nz: -oz });
      }
    }
  }
  k.offroad = alat > tr.halfW + tr.curbW;

  // brushing the barrier at speed = controlled chaos, rewarded
  if (alat > tr.wallD - 1.6 && alat <= tr.wallD && k.speed > 34 && k.nmT <= 0 && k.spinT <= 0) {
    k.nmT = 1.1;
    k.nmChain = Math.min(3, k.nmChain + 1);
    nearMisses++;
    applyBoost(k, 0.35, 1.2 + k.nmChain * 0.04, 'near');
    emit('nearmiss', { kart: k, chain: k.nmChain, x: k.x, z: k.z, wall: true });
  }
  if (k.offroad) k.nmChain = Math.max(0, k.nmChain - dt);

  // boost pads
  for (let p = 0; p < tr.pads.length; p++) {
    const pad = tr.pads[p];
    let di = k.idx - pad.idx;
    if (di > N / 2) di -= N;
    else if (di < -N / 2) di += N;
    if (Math.abs(di) * tr.spacing < 4.4 && Math.abs(k.lat - pad.lat) < 3.8 && k.boostT < 0.85) {
      applyBoost(k, 1.4, 1.55, 'pad');
    }
  }
}

export function collideKarts(karts: Kart[]) {
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    for (let j = i + 1; j < karts.length; j++) {
      const b = karts[j];
      if (a.ghostT > 0 || b.ghostT > 0) continue; // phantoms pass through everything
      const ra = a.megaT > 0 ? 2.3 : 1.55;
      const rb = b.megaT > 0 ? 2.3 : 1.55;
      const sum = ra + rb;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= sum * sum) continue;
      const d = Math.sqrt(d2) || 0.001;
      const nx = dx / d;
      const nz = dz / d;
      const ia = 1 / (a.stats.weight * (a.megaT > 0 ? 3 : 1));
      const ib = 1 / (b.stats.weight * (b.megaT > 0 ? 3 : 1));
      const pen = sum - d;
      a.x -= (nx * pen * ia) / (ia + ib);
      a.z -= (nz * pen * ia) / (ia + ib);
      b.x += (nx * pen * ib) / (ia + ib);
      b.z += (nz * pen * ib) / (ia + ib);

      const vax = Math.sin(a.heading) * a.speed + a.bx;
      const vaz = Math.cos(a.heading) * a.speed + a.bz;
      const vbx = Math.sin(b.heading) * b.speed + b.bx;
      const vbz = Math.cos(b.heading) * b.speed + b.bz;
      const rel = (vbx - vax) * nx + (vbz - vaz) * nz;
      if (rel < 0) {
        const imp = (-(1 + 0.55) * rel) / (ia + ib);
        a.bx -= nx * imp * ia;
        a.bz -= nz * imp * ia;
        b.bx += nx * imp * ib;
        b.bz += nz * imp * ib;
        const strength = -rel;
        if (strength > 3) {
          kartBumps++;
          const rear = a.speed > b.speed ? a : b;
          rear.speed *= 1 - Math.min(0.08, strength * 0.004);
          emit('bump', { a, b, strength, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
        }
      }
      // near-miss: threading the needle at speed pays in momentum
      if (d < sum + 1.5 && Math.max(a.speed, b.speed) > 26) {
        const runner = a.speed > b.speed ? a : b;
        if (runner.nmT <= 0 && runner.spinT <= 0) {
          runner.nmT = 1.1;
          runner.nmChain = Math.min(3, runner.nmChain + 1);
          nearMisses++;
          applyBoost(runner, 0.4, 1.22 + runner.nmChain * 0.04, 'near');
          emit('nearmiss', { kart: runner, chain: runner.nmChain, x: runner.x, z: runner.z });
        }
      }
      const aPow = a.starT > 0 || a.megaT > 0;
      const bPow = b.starT > 0 || b.megaT > 0;
      if (aPow && !bPow) hitKart(b, a.megaT > 0 ? 'mega' : 'star', a.id);
      else if (bPow && !aPow) hitKart(a, b.megaT > 0 ? 'mega' : 'star', b.id);
    }
  }
}

registerDll({
  name: 'collision.dll',
  version: '2.4.0',
  description: 'Track locator, wall brushing, boost pads, kart impulses and near-miss momentum.',
  layer: 'sim',
  sizeKB: 9,
  exports: ['updateTrackState', 'collideKarts'],
  stats: () => `${wallBumps} wall hits, ${kartBumps} kart bumps, ${nearMisses} near-misses`,
});
