import { registerDll } from './registry.dll';
import { angleDiff, clamp, damp } from './mathx.dll';
import { PHYS } from './physics.dll';
import { curvAt, pointAt, type Track, type TrackPoint } from './tracks.dll';
import type { Kart, RaceState } from './types';

const tp: TrackPoint = { x: 0, z: 0, heading: 0 };
let decisions = 0;

export const AI_TUNING = { drift: true, steerGain: 2.6, laneGain: 520 };

function maxCurv(tr: Track, idx: number, from: number, to: number): number {
  let best = 0;
  for (let o = from; o <= to; o += 3) {
    const c = curvAt(tr, idx + o);
    if (Math.abs(c) > Math.abs(best)) best = c;
  }
  return best;
}

function rel(k: Kart, o: Kart) {
  const dx = o.x - k.x;
  const dz = o.z - k.z;
  const sh = Math.sin(k.heading);
  const ch = Math.cos(k.heading);
  return { f: dx * sh + dz * ch, s: dx * ch - dz * sh }; // s > 0 → on our left
}

export function aiDrive(k: Kart, race: RaceState, dt: number) {
  decisions++;
  const tr = race.track;
  const ai = k.ai;
  const inp = k.input;
  const sp = Math.max(k.speed, 8);
  const look = (8 + sp * 0.42) / tr.spacing;

  // ---- lane choice ----
  const cAhead = maxCurv(tr, k.idx, 6, 6 + look * 1.6);
  let want = k.autopilot ? 0 : -clamp(cAhead * AI_TUNING.laneGain, -6.5, 6.5);

  if (!k.autopilot && !k.item && k.rouletteT <= 0) {
    for (let r = 0; r < tr.boxes.length; r++) {
      const row = tr.boxes[r];
      let d = row.idx - k.idx;
      if (d < -tr.N / 2) d += tr.N;
      if (d > tr.N / 2) d -= tr.N;
      if (d > 4 && d < 45) {
        want = row.lats[(ai.boxPick + r) % row.lats.length];
        break;
      }
    }
  }

  if (!k.autopilot) {
    for (const o of race.karts) {
      if (o === k) continue;
      const r = rel(k, o);
      if (r.f > 0 && r.f < 18 && Math.abs(r.s) < 3.3) {
        want = clamp(k.lat + (r.s > 0 ? 4.4 : -4.4), -7, 7);
        break;
      }
    }
  }
  ai.laneTarget = want;
  ai.lane = damp(ai.lane, want, 2.4, dt);

  // ---- steering ----
  pointAt(tr, k.idx + look, ai.lane, tp);
  const desired = Math.atan2(tp.x - k.x, tp.z - k.z);
  let steer = clamp(angleDiff(k.heading, desired) * AI_TUNING.steerGain, -1, 1);
  steer += Math.sin(race.time * 1.3 + ai.noiseSeed) * 0.05 * ai.sloppy;
  if (k.inkT > 0) steer += Math.sin(race.time * 9 + ai.noiseSeed) * 0.3;

  // ---- speed management ----
  const cNeed = Math.abs(maxCurv(tr, k.idx, 2, look * 1.4));
  const need = cNeed * k.speed;
  const avail = PHYS.TURN * k.stats.handling * 0.75 * (k.drifting ? 1.3 : 1);
  let throttle = k.autopilot ? 0.85 : 1;
  let brake = 0;
  if (need > avail * 0.92) {
    throttle = 0.4;
    if (need > avail * 1.15) {
      throttle = 0;
      brake = 0.6;
    }
  }

  // ---- drifting ----
  if (!k.autopilot && k.spinT <= 0 && AI_TUNING.drift) {
    const cNear = maxCurv(tr, k.idx, 2, 9);
    const cHere = maxCurv(tr, k.idx, -2, 6);
    if (!ai.drifting) {
      if (Math.abs(cNear) > 0.02 && Math.abs(cHere) > 0.013 && k.speed > 26 && !k.offroad && Math.abs(k.lat) < 7) {
        ai.drifting = true;
        ai.driftWait = 0;
        ai.driftSign = Math.sign(cHere);
      }
    }
    if (ai.drifting) {
      if (!k.drifting) {
        ai.driftWait += dt;
        steer = ai.driftSign * Math.max(Math.abs(steer), 0.7);
        if (ai.driftWait > 0.4) ai.drifting = false;
      } else if (
        Math.abs(cHere) < 0.011 ||
        k.speed < 14 ||
        Math.sign(cHere) * k.driftDir < 0 ||
        Math.abs(k.lat) > 8.5
      ) {
        ai.drifting = false;
      }
    }
  } else {
    ai.drifting = false;
  }

  // ---- items ----
  inp.item = false;
  if (!k.autopilot && k.item && k.rouletteT <= 0 && k.spinT <= 0) {
    ai.holdT += dt;
    ai.itemTimer -= dt;
    if (ai.itemTimer <= 0) {
      const straight = Math.abs(maxCurv(tr, k.idx, 0, 10)) < 0.01;
      let use = false;
      switch (k.item) {
        case 'nitro':
        case 'triple':
          use = straight;
          break;
        case 'oil':
        case 'mine':
          use = race.karts.some((o) => {
            if (o === k || o.finished) return false;
            const r = rel(k, o);
            return r.f < -3 && r.f > -35 && Math.abs(r.s) < 9;
          });
          break;
        case 'rocket':
        case 'ice':
          use = race.karts.some((o) => {
            if (o === k || o.finished) return false;
            const r = rel(k, o);
            return r.f > 6 && r.f < 75 && Math.abs(r.s) < 4.5;
          });
          break;
        case 'boomerang':
          use = race.karts.some((o) => {
            if (o === k || o.finished) return false;
            const r = rel(k, o);
            return r.f > 5 && r.f < 55 && Math.abs(r.s) < 8;
          });
          break;
        case 'magnet':
          use = race.karts.some((o) => {
            if (o === k || o.finished) return false;
            const r = rel(k, o);
            return r.f > 20 && r.f < 90;
          });
          break;
        case 'ink':
          use = race.karts.some((o) => o !== k && !o.finished && o.rank < k.rank);
          break;
        default:
          use = true;
      }
      if (ai.holdT > 14) use = true;
      if (use) {
        inp.item = true;
        ai.itemTimer = 0.9 + Math.random() * 2;
      } else {
        ai.itemTimer = 0.25;
      }
    }
  }

  inp.steer = clamp(steer, -1, 1);
  inp.throttle = k.inkT > 0 ? Math.min(throttle, 0.85) : throttle;
  inp.brake = brake;
  inp.drift = ai.drifting;
}

registerDll({
  name: 'ai.dll',
  version: '2.7.5',
  description: 'Rival driver brains: racing line, lane picking, drifting, item tactics.',
  layer: 'gameplay',
  sizeKB: 12,
  exports: ['aiDrive'],
  stats: () => `${decisions.toLocaleString()} decisions made`,
});
