import { registerDll } from './registry.dll';
import { emit, silenceEvents } from './events.dll';
import { clamp, mulberry32, shuffle } from './mathx.dll';
import { ROSTER, getRacer, statsFor } from './characters.dll';
import { buildTrack, getTrackDef, gridSlot, type Track } from './tracks.dll';
import { applyBoost, createKart, idleInput, stepKart } from './physics.dll';
import { collideKarts, updateTrackState } from './collision.dll';
import { aiDrive } from './ai.dll';
import { buildBoxes, updateItems, useItem } from './items.dll';
import { Director } from './director.dll';
import { updateSlipstream } from './slipstream.dll';
import { StyleTracker } from './style.dll';
import { Commentator } from './commentary.dll';
import { AchievementTracker } from './achievements.dll';
import type { ActiveEvent, Coin, Hazard, Input, ItemBoxState, Kart, Meteor, Projectile, RaceState } from './types';

export type CC = 50 | 100 | 150;

export interface RaceConfig {
  trackId: string;
  cc: CC;
  racerId: string;
  laps?: number;
  gridOrder?: string[]; // racer ids, front → back
  playerSlot?: number;
  getPlayerInput?: () => Input;
  autoPlayer?: boolean;
  seed?: number;
}

const CC_SCALE: Record<CC, number> = { 50: 0.82, 100: 1, 150: 1.13 };
const AI_BASE: Record<CC, number> = { 50: 0.86, 100: 0.92, 150: 0.97 };

let racesRun = 0;
let simSteps = 0;

export class Race implements RaceState {
  cfg: RaceConfig;
  track: Track;
  karts: Kart[] = [];
  player!: Kart;
  boxes: ItemBoxState[];
  hazards: Hazard[] = [];
  projs: Projectile[] = [];
  meteors: Meteor[] = [];
  coins: Coin[] = [];
  leaderFreezeT = 0;
  reverseT = 0;
  narrowT = 0;
  events: ActiveEvent[] = [];
  wet = false;
  surgeT = 0;
  boxRespawn = 5;
  director = new Director();
  style!: StyleTracker;
  commentator!: Commentator;
  ach!: AchievementTracker;
  time = 0;
  cc: number;
  laps: number;
  nextId = 1000;

  phase: 'countdown' | 'racing' = 'countdown';
  countdown = 3.6;
  private lastSec = 99;
  private throttleAt: number | null = null;
  private wasThrottle = false;

  afterFinish = 0;
  resultsReady = false;
  frozen = false;
  standings: Kart[] = [];
  private finalizing = false;

  constructor(cfg: RaceConfig) {
    racesRun++;
    this.cfg = cfg;
    const def = getTrackDef(cfg.trackId);
    this.track = buildTrack(def);
    this.laps = cfg.laps ?? def.laps;
    this.cc = CC_SCALE[cfg.cc];
    const rnd = mulberry32(cfg.seed ?? Math.floor(Math.random() * 1e9));

    let order: string[];
    if (cfg.gridOrder && cfg.gridOrder.length === ROSTER.length) {
      order = cfg.gridOrder.slice();
    } else {
      order = shuffle(
        ROSTER.filter((r) => r.id !== cfg.racerId).map((r) => r.id),
        rnd,
      );
      order.splice(clamp(cfg.playerSlot ?? 6, 0, order.length), 0, cfg.racerId);
    }

    order.forEach((rid, slot) => {
      const r = getRacer(rid);
      const g = gridSlot(this.track, slot);
      const k = createKart({
        id: slot,
        racerId: r.id,
        name: r.name,
        isPlayer: r.id === cfg.racerId,
        color: r.color,
        accent: r.accent,
        helmet: r.helmet,
        suit: r.suit,
        stats: statsFor(r),
        design: r.design,
        number: r.number,
        x: g.x,
        z: g.z,
        heading: g.heading,
        idx: g.idx,
        progress: g.idx - this.track.N,
        skill: AI_BASE[cfg.cc] + rnd() * 0.07,
        sloppy: cfg.cc === 50 ? 2.2 : cfg.cc === 100 ? 1.2 : 0.5,
        seed: rnd() * 100,
      });
      this.karts.push(k);
      if (k.isPlayer) this.player = k;
    });
    this.boxes = buildBoxes(this.track);
    this.updateRanks();
    const inner = cfg.getPlayerInput;
    if (inner) this.cfg.getPlayerInput = () => {
      const i = inner();
      return this.reverseT > 0 ? { ...i, steer: -i.steer } : i;
    };
    this.style = new StyleTracker(this);
    this.commentator = new Commentator(this);
    this.ach = new AchievementTracker(this);
  }

  dispose() {
    this.style.dispose();
    this.commentator.dispose();
    this.ach.dispose();
  }

  private updateCountdown(dt: number) {
    this.countdown -= dt;
    const sec = Math.ceil(this.countdown);
    if (sec <= 3 && sec > 0 && sec !== this.lastSec) {
      this.lastSec = sec;
      emit('countdown', { n: sec });
    }
    const inp = this.cfg.autoPlayer || !this.cfg.getPlayerInput ? idleInput() : this.cfg.getPlayerInput();
    const down = inp.throttle > 0.5;
    if (down && !this.wasThrottle && this.throttleAt === null) this.throttleAt = this.countdown;
    // holding the pedal from the very beginning doesn't count
    if (down && this.countdown > 3.3 && this.throttleAt === null) this.throttleAt = 99;
    this.wasThrottle = down;

    if (this.countdown <= 0) {
      this.phase = 'racing';
      if (this.cfg.autoPlayer) this.player.autopilot = false;
      if (this.throttleAt !== null && this.throttleAt > 0 && this.throttleAt <= 0.55) {
        applyBoost(this.player, 1.5, 1.5, 'start');
        emit('toast', { text: 'ROCKET START!', kind: 'good' });
      }
      for (const k of this.karts) {
        if (!k.isPlayer && Math.random() < 0.35) applyBoost(k, 1.1, 1.38, 'start');
      }
      emit('go');
    }
  }

  update(dt: number) {
    if (this.frozen) return;
    if (this.phase === 'countdown') {
      this.updateCountdown(dt);
      return;
    }
    this.stepSim(dt);
    if (this.player.finished && !this.finalizing) {
      this.afterFinish += dt;
      if (!this.resultsReady && this.afterFinish > 3.4) this.finalize();
    }
  }

  private stepSim(dt: number) {
    simSteps++;
    this.time += dt;
    const tr = this.track;
    const N = tr.N;
    const env = { cc: this.cc, offroadMul: tr.def.theme.offroad, racing: true, wet: this.wet, surge: this.surgeT > 0 };
    updateSlipstream(this, dt);
    const pp = this.player.progress;

    for (const k of this.karts) {
      const human = k.isPlayer && !k.autopilot && !this.cfg.autoPlayer;
      if (human) {
        const src = this.cfg.getPlayerInput ? this.cfg.getPlayerInput() : idleInput();
        k.input = src;
        k.speedMul = 1;
      } else {
        aiDrive(k, this, dt);
        const catchup = clamp((pp - k.progress) / (N * 0.3), -0.5, 1) * 0.07;
        k.speedMul = k.isPlayer ? k.ai.skill : k.ai.skill * (1 + catchup);
      }
      if (k.input.item) useItem(this, k);

      stepKart(k, dt, env);
      updateTrackState(k, tr, dt);

      const lapNow = Math.max(0, Math.floor(k.progress / N));
      if (!k.finished && lapNow > k.lap) {
        const lapTime = this.time - k.lapStart;
        k.lapTimes.push(lapTime);
        k.lapStart = this.time;
        k.lap = lapNow;
        if (k.lap >= this.laps) {
          k.finished = true;
          k.finishTime = this.time;
          k.finishProgress = k.progress;
          k.autopilot = true;
          k.drifting = false;
          k.item = null;
          emit('lap', { kart: k, lap: k.lap, time: lapTime, final: false, done: true });
          this.updateRanks();
          emit('finish', { kart: k, rank: k.rank });
        } else {
          emit('lap', { kart: k, lap: k.lap + 1, time: lapTime, final: k.lap + 1 === this.laps, done: false });
        }
      }
    }
    collideKarts(this.karts);
    updateItems(this, dt);
    if (!this.player.finished) this.director.update(this, dt);
    this.updateRanks();
    this.style.update(dt);
    this.commentator.update(dt);
    this.ach.update();
  }

  updateRanks() {
    const key = (k: Kart) => (k.finished ? 1e9 - k.finishTime * 1000 : k.progress);
    const sorted = [...this.karts].sort((a, b) => key(b) - key(a));
    sorted.forEach((k, i) => (k.rank = i));
  }

  /** Fast-forward the remaining karts to the line so the results are exact. */
  private finalize() {
    this.finalizing = true;
    silenceEvents(true);
    let guard = 0;
    while (this.karts.some((k) => !k.finished) && guard++ < 3600) this.stepSim(1 / 30);
    silenceEvents(false);
    this.updateRanks();
    this.standings = [...this.karts].sort((a, b) => a.rank - b.rank);
    this.resultsReady = true;
    this.frozen = true;
  }

  get sorted(): Kart[] {
    return [...this.karts].sort((a, b) => a.rank - b.rank);
  }
}

registerDll({
  name: 'race.dll',
  version: '6.1.0',
  description: 'Race manager: grid, countdown, rocket start, laps, rubber-banding, events & results.',
  layer: 'gameplay',
  sizeKB: 16,
  exports: ['Race', 'RaceConfig'],
  stats: () => `${racesRun} races started, ${simSteps.toLocaleString()} sim ticks`,
});
