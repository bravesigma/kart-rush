import { registerDll } from './registry.dll';
import { clamp, damp, smoothstep } from './mathx.dll';
import { emit } from './events.dll';
import type { Input, Kart, KartDesign, KartStats } from './types';

export const PHYS = {
  BASE_MAX: 60,
  ACCEL: 50,
  BRAKE: 82,
  TURN: 2.55,
  DRIFT_TURN: 2.5,
  SPIN_DUR: 1.0,
  HOP_CHAIN: 0.42,
};

export const idleInput = (): Input => ({ throttle: 0, brake: 0, steer: 0, drift: false, item: false });

export interface KartInit {
  id: number;
  racerId: string;
  name: string;
  isPlayer: boolean;
  color: number;
  accent: number;
  helmet: number;
  suit: number;
  stats: KartStats;
  design: KartDesign;
  number: number;
  x: number;
  z: number;
  heading: number;
  idx: number;
  progress: number;
  skill: number;
  sloppy: number;
  seed: number;
}

let stepCount = 0;

export function createKart(o: KartInit): Kart {
  return {
    id: o.id,
    racerId: o.racerId,
    name: o.name,
    isPlayer: o.isPlayer,
    color: o.color,
    accent: o.accent,
    helmet: o.helmet,
    suit: o.suit,
    stats: o.stats,
    design: o.design,
    number: o.number,
    x: o.x,
    z: o.z,
    heading: o.heading,
    speed: 0,
    bx: 0,
    bz: 0,
    slip: 0,
    steerVis: 0,
    y: 0,
    vy: 0,
    wheelRot: 0,
    spinT: 0,
    spinAngle: 0,
    spinDir: 1,
    drifting: false,
    driftDir: 0,
    driftT: 0,
    driftLevel: 0,
    driftArm: 0,
    prevDrift: false,
    boostT: 0,
    boostPow: 1.4,
    starT: 0,
    shieldT: 0,
    shockT: 0,
    frozenT: 0,
    ghostT: 0,
    megaT: 0,
    magnetT: 0,
    inkT: 0,
    draftT: 0,
    drafting: false,
    invulnT: 0,
    item: null,
    itemCount: 0,
    rouletteT: 0,
    rouletteShown: 'nitro',
    idx: o.idx,
    progress: o.progress,
    lat: 0,
    lap: 0,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: Infinity,
    finishProgress: 0,
    rank: o.id,
    offroad: false,
    wrongWay: 0,
    wallHit: 0,
    nmT: 0,
    nmChain: 0,
    hopT: 0,
    hopFlash: 0,
    speedMul: 1,
    input: idleInput(),
    ai: {
      skill: o.skill,
      lane: 0,
      laneTarget: 0,
      itemTimer: 2,
      noiseSeed: o.seed,
      sloppy: o.sloppy,
      drifting: false,
      driftWait: 0,
      driftSign: 1,
      holdT: 0,
      boxPick: o.id,
    },
    autopilot: false,
  };
}

export function applyBoost(k: Kart, dur: number, pow: number, source: string, level = 0) {
  const was = k.boostT;
  if (dur > k.boostT) k.boostT = dur;
  if (was <= 0.05 || pow > k.boostPow) k.boostPow = pow;
  if (was < 0.15) emit('boost', { kart: k, source, level });
}

function immune(k: Kart) {
  return k.starT > 0 || k.megaT > 0 || k.invulnT > 0 || k.spinT > 0 || k.ghostT > 0 || k.frozenT > 0;
}

/** spin the kart out. Returns true if the hit landed. `by` = id of the kart responsible (-1 = environment). */
export function hitKart(k: Kart, kind: string, by = -1): boolean {
  if (immune(k)) return false;
  if (k.shieldT > 0) {
    k.shieldT = 0;
    k.invulnT = 0.9;
    emit('shield', { kart: k });
    return false;
  }
  k.spinT = PHYS.SPIN_DUR;
  k.spinDir = Math.random() < 0.5 ? -1 : 1;
  k.speed *= 0.25;
  k.boostT = 0;
  k.invulnT = PHYS.SPIN_DUR + 1.6;
  emit('hit', { kart: k, kind, by });
  return true;
}

/** encase the kart in ice for a moment. */
export function freezeKart(k: Kart, by = -1): boolean {
  if (immune(k)) return false;
  if (k.shieldT > 0) {
    k.shieldT = 0;
    k.invulnT = 0.9;
    emit('shield', { kart: k });
    return false;
  }
  k.frozenT = 1.7;
  k.speed *= 0.3;
  k.boostT = 0;
  k.invulnT = 3.4;
  emit('hit', { kart: k, kind: 'ice', by });
  return true;
}

function endDrift(k: Kart, award: boolean) {
  if (award && k.driftLevel > 0) {
    applyBoost(k, [0, 1.05, 1.7, 2.3][k.driftLevel], 1.55, 'drift', k.driftLevel);
  }
  k.drifting = false;
  k.driftT = 0;
  k.driftLevel = 0;
}

function updateDrift(k: Kart, inp: Input, dt: number) {
  if (inp.drift && !k.prevDrift) k.driftArm = 0.3;
  if (!k.drifting) {
    if (inp.drift && k.driftArm > 0 && k.speed > 16 && Math.abs(inp.steer) > 0.25) {
      k.drifting = true;
      k.driftDir = Math.sign(inp.steer);
      k.driftT = 0;
      k.driftLevel = 0;
      k.vy = 6.5;
      k.driftArm = 0;
      emit('driftstart', { kart: k });
    }
  } else if (!inp.drift || k.speed < 11) {
    endDrift(k, true);
  } else {
    const aligned = inp.steer * k.driftDir;
    k.driftT += dt * (aligned > 0.3 ? 1.15 : aligned < -0.3 ? 0.8 : 1);
    const lvl = k.driftT > 1.7 ? 3 : k.driftT > 1.05 ? 2 : k.driftT > 0.5 ? 1 : 0;
    if (lvl > k.driftLevel) {
      k.driftLevel = lvl;
      emit('driftlevel', { kart: k, level: lvl });
    }
  }
}

export interface StepEnv {
  cc: number;
  offroadMul: number;
  racing: boolean;
  wet: boolean;
  surge: boolean;
}

export function baseSpeed(k: Kart, cc: number) {
  return PHYS.BASE_MAX * cc * k.stats.speed * k.speedMul;
}

export function stepKart(k: Kart, dt: number, env: StepEnv) {
  stepCount++;
  const inp = k.input;
  const controlled = env.racing && k.spinT <= 0 && k.frozenT <= 0;

  k.boostT = Math.max(0, k.boostT - dt);
  k.starT = Math.max(0, k.starT - dt);
  k.shieldT = Math.max(0, k.shieldT - dt);
  k.shockT = Math.max(0, k.shockT - dt);
  k.invulnT = Math.max(0, k.invulnT - dt);
  k.frozenT = Math.max(0, k.frozenT - dt);
  k.ghostT = Math.max(0, k.ghostT - dt);
  k.megaT = Math.max(0, k.megaT - dt);
  k.magnetT = Math.max(0, k.magnetT - dt);
  k.inkT = Math.max(0, k.inkT - dt);
  k.driftArm = Math.max(0, k.driftArm - dt);
  k.nmT = Math.max(0, k.nmT - dt);
  k.hopT = Math.max(0, k.hopT - dt);
  k.hopFlash = Math.max(0, k.hopFlash - dt);
  k.wallHit = Math.max(0, k.wallHit - dt * 4);

  const base = baseSpeed(k, env.cc);
  let cap = base;
  if (k.boostT > 0) cap = base * k.boostPow;
  if (k.starT > 0) cap = Math.max(cap, base * 1.2);
  if (k.shockT > 0) cap *= 0.55;
  if (k.megaT > 0) cap *= 1.06;
  if (env.surge) cap *= 1.08;
  if (k.drafting) cap *= 1.06;
  if (k.offroad && k.boostT <= 0 && k.starT <= 0) cap *= env.offroadMul;

  if (controlled) updateDrift(k, inp, dt);
  else if (k.drifting) endDrift(k, false);
  k.prevDrift = inp.drift;

  // ----- longitudinal -----
  if (controlled) {
    const thr = k.boostT > 0 ? 1 : inp.throttle;
    if (thr > 0.01) {
      if (k.speed < cap) {
        const ratio = clamp(k.speed / cap, 0, 1);
        let acc = PHYS.ACCEL * k.stats.accel * (0.3 + 0.7 * (1 - ratio));
        if (k.boostT > 0) acc *= 2.6;
        k.speed = Math.min(cap, k.speed + acc * thr * dt);
      }
    } else if (k.speed > 0) {
      k.speed = Math.max(0, k.speed - (3 + k.speed * 0.18) * dt);
    } else if (k.speed < 0) {
      k.speed = Math.min(0, k.speed + 8 * dt);
    }
    if (inp.brake > 0.01) {
      if (k.speed > 0.5) k.speed = Math.max(0, k.speed - PHYS.BRAKE * inp.brake * (env.wet ? 0.7 : 1) * dt);
      else k.speed = Math.max(-cap * 0.28, k.speed - 20 * inp.brake * dt);
    }
  } else if (env.racing) {
    k.speed *= Math.exp(-(k.frozenT > 0 ? 8 : 2.2) * dt);
  } else {
    k.speed = 0;
  }
  if (k.speed > cap) k.speed = Math.max(cap, k.speed - (k.offroad ? 45 : 16) * dt);

  // ----- steering -----
  const steerIn = controlled ? inp.steer : 0;
  const sp = k.speed;
  let rate: number;
  if (k.drifting) {
    const m = 0.55 + 0.45 * (1 + clamp(steerIn * k.driftDir, -1, 1));
    rate = k.driftDir * m * PHYS.DRIFT_TURN * k.stats.handling;
  } else {
    rate = steerIn * PHYS.TURN * k.stats.handling;
  }
  if (env.wet) rate *= 0.86;
  if (k.megaT > 0) rate *= 0.88;
  const ratio = clamp(Math.abs(sp) / base, 0, 1);
  const ts = clamp(Math.abs(sp) / 7, 0, 1) * (1 - 0.3 * ratio) * (sp < 0 ? -1 : 1);
  k.heading += rate * ts * dt;

  // visual slip: nose points into the corner
  const slipTarget = k.drifting
    ? k.driftDir * (0.32 + 0.16 * clamp(steerIn * k.driftDir, -1, 1))
    : steerIn * 0.1 * clamp(sp / 20, 0, 1);
  k.slip = damp(k.slip, slipTarget, 10, dt);
  k.steerVis = damp(k.steerVis, steerIn, 12, dt);

  // ----- movement -----
  k.x += (Math.sin(k.heading) * k.speed + k.bx) * dt;
  k.z += (Math.cos(k.heading) * k.speed + k.bz) * dt;
  const bd = Math.exp(-4 * dt);
  k.bx *= bd;
  k.bz *= bd;

  // ----- spin out -----
  if (k.spinT > 0) {
    k.spinT = Math.max(0, k.spinT - dt);
    const u = 1 - k.spinT / PHYS.SPIN_DUR;
    k.spinAngle = k.spinDir * Math.PI * 4 * smoothstep(u);
    if (k.spinT <= 0) k.spinAngle = 0;
  }

  // ----- hop & wheels -----
  k.vy -= 34 * dt;
  k.y += k.vy * dt;
  if (k.y <= 0) {
    const landed = k.vy < -3; // any real landing
    const hard = k.vy < -12; // one that shakes the camera
    k.y = 0;
    k.vy = 0;
    if (hard && k.speed > 12) emit('land', { kart: k });
    // bunny-hop chain: landing with the drift key held keeps momentum alive
    if (landed && controlled && inp.drift && k.speed > 20 && k.hopT <= 0) {
      k.hopT = 1.0;
      k.hopFlash = 0.35;
      applyBoost(k, PHYS.HOP_CHAIN, 1.26, 'hop');
      emit('hopchain', { kart: k });
    }
  }
  k.wheelRot += (k.speed * dt) / 0.55;
}

registerDll({
  name: 'physics.dll',
  version: '5.1.0',
  description: 'Arcade kart dynamics: 60 m/s top speed, drift hop, chained bunny-hops, mini-turbo tiers, spin-outs.',
  layer: 'sim',
  sizeKB: 22,
  exports: ['PHYS', 'createKart', 'stepKart', 'applyBoost', 'hitKart', 'freezeKart', 'baseSpeed'],
  stats: () => `${stepCount.toLocaleString()} kart integrations`,
});
