import { registerDll } from './registry.dll';
import { emit } from './events.dll';
import { hitKart } from './physics.dll';
import { pointAt, type TrackPoint } from './tracks.dll';
import { updateStorm, type StormState } from './weather.dll';
import type { RaceState } from './types';

export type EventKind = 'meteors' | 'frenzy' | 'surge' | 'storm' | 'spill' | 'fog' | 'wind' | 'reverse' | 'leader' | 'coinrain' | 'blackout';

export const EVENT_INFO: Record<EventKind, { text: string; sub: string; icon: string; dur: number }> = {
  meteors: { text: 'METEOR SHOWER!', sub: 'Watch the red rings!', icon: '☄️', dur: 9 },
  frenzy: { text: 'ITEM FRENZY!', sub: 'Boxes respawn instantly', icon: '🎁', dur: 18 },
  surge: { text: 'SPEED SURGE!', sub: 'Everyone is faster', icon: '⚡', dur: 14 },
  storm: { text: 'THUNDERSTORM!', sub: 'Slippery roads ahead', icon: '⛈️', dur: 24 },
  spill: { text: 'OIL SPILL!', sub: 'Slicks all over the road', icon: '🛢️', dur: 4 },
  fog: { text: 'DENSE FOG!', sub: 'Visibility is gone', icon: '🌫️', dur: 16 },
  wind: { text: 'CROSSWIND!', sub: 'Hold the wheel tight', icon: '💨', dur: 14 },
  reverse: { text: 'CONTROLS REVERSED!', sub: 'Left is right…', icon: '🔁', dur: 8 },
  leader: { text: 'TARGET THE LEADER!', sub: 'The front runner gets zapped', icon: '🎯', dur: 3 },
  coinrain: { text: 'COIN RAIN!', sub: 'Grab the gold', icon: '🪙', dur: 18 },
  blackout: { text: 'LIGHTS OUT!', sub: 'Drive by instinct', icon: '🌑', dur: 14 },
};

const WEIGHTS: [EventKind, number][] = [
  ['meteors', 3],
  ['frenzy', 3],
  ['surge', 2],
  ['storm', 2],
  ['spill', 3],
  ['fog', 2],
  ['wind', 2],
  ['reverse', 2],
  ['leader', 2],
  ['coinrain', 3],
  ['blackout', 2],
];

const tp: TrackPoint = { x: 0, z: 0, heading: 0 };
let eventsStarted = 0;
let meteorsDropped = 0;

/** The race director: schedules and runs random track-wide events. */
export class Director {
  private nextAt = 20 + Math.random() * 8;
  private last: EventKind | null = null;
  private meteorTimer = 0;
  private storm: StormState = { next: 1.5 };

  private pick(): EventKind {
    const pool = WEIGHTS.filter(([k]) => k !== this.last);
    let total = pool.reduce((a, [, w]) => a + w, 0);
    let x = Math.random() * total;
    for (const [k, w] of pool) {
      x -= w;
      if (x <= 0) return k;
    }
    total = 0;
    return pool[0][0];
  }

  private start(race: RaceState, kind: EventKind) {
    const info = EVENT_INFO[kind];
    eventsStarted++;
    this.last = kind;
    this.nextAt = race.time + info.dur + 20 + Math.random() * 14;
    race.events.push({ kind, text: info.text, icon: info.icon, t: info.dur, dur: info.dur });
    emit('trackevent', { kind, ...info });
    emit('toast', { text: `${info.icon} ${info.text}`, kind: 'warn' });
    switch (kind) {
      case 'frenzy':
        race.boxRespawn = 0.5;
        for (const b of race.boxes) b.t = 0;
        break;
      case 'surge':
        race.surgeT = info.dur;
        break;
      case 'storm':
        race.wet = true;
        this.storm.next = 1.2;
        break;
      case 'meteors':
        this.meteorTimer = 0.4;
        break;
      case 'spill':
        this.spill(race);
        break;
      case 'reverse':
        race.reverseT = info.dur;
        break;
      case 'leader': {
        const l = race.karts.find((k) => k.rank === 0 && !k.finished);
        if (l) {
          l.frozenT = 1.6;
          l.speed *= 0.5;
          l.invulnT = 3.4;
          emit('hit', { kart: l, kind: 'lightning', by: -1 });
          emit('lightningbolt', { kart: l });
        }
        break;
      }
      case 'coinrain': {
        for (let i = 0; i < 26; i++) {
          pointAt(race.track, Math.floor(Math.random() * race.track.N), (Math.random() - 0.5) * 15, tp);
          race.coins.push({ id: race.nextId++, x: tp.x, z: tp.z, t: 24, taken: false });
        }
        break;
      }
    }
  }

  private end(race: RaceState, kind: string) {
    if (kind === 'frenzy') race.boxRespawn = 5;
    if (kind === 'storm') race.wet = false;
    emit('trackeventend', { kind });
  }

  private dropMeteor(race: RaceState) {
    const live = race.karts.filter((k) => !k.finished);
    if (!live.length) return;
    const k = live[Math.floor(Math.random() * live.length)];
    const lead = Math.max(12, k.speed) * 1.9;
    pointAt(race.track, k.idx + lead / race.track.spacing, (Math.random() - 0.5) * 14, tp);
    meteorsDropped++;
    race.meteors.push({ id: race.nextId++, x: tp.x, z: tp.z, t: 1.9, total: 1.9, r: 5.4 });
    emit('meteorwarn', { x: tp.x, z: tp.z });
  }

  private spill(race: RaceState) {
    const live = race.karts.filter((k) => !k.finished);
    const base = live.length ? live[Math.floor(Math.random() * live.length)] : race.karts[0];
    for (let i = 0; i < 12; i++) {
      pointAt(race.track, base.idx + 25 + Math.random() * 230, (Math.random() - 0.5) * 17, tp);
      race.hazards.push({ id: race.nextId++, kind: 'oil', x: tp.x, z: tp.z, owner: -1, armT: 0, life: 35 });
    }
  }

  update(race: RaceState, dt: number) {
    if (race.time >= this.nextAt && race.events.length === 0) this.start(race, this.pick());

    // crosswind
    if (race.events.some((e) => e.kind === 'wind')) {
      const gust = Math.sin(race.time * 0.9) * 11 + Math.sin(race.time * 2.7) * 5;
      for (const k of race.karts) {
        if (k.finished) continue;
        const nx = race.track.nx[Math.floor(k.idx) % race.track.N];
        const nz = race.track.nz[Math.floor(k.idx) % race.track.N];
        k.bx += nx * gust * dt;
        k.bz += nz * gust * dt;
        const m = Math.hypot(k.bx, k.bz);
        if (m > 13) {
          k.bx *= 13 / m;
          k.bz *= 13 / m;
        }
      }
    }
    // reverse controls countdown
    if (race.reverseT > 0) race.reverseT = Math.max(0, race.reverseT - dt);

    // falling meteors
    for (const m of race.meteors) {
      m.t -= dt;
      if (m.t <= 0) {
        emit('explosion', { x: m.x, z: m.z, big: true });
        for (const k of race.karts) {
          const dx = k.x - m.x;
          const dz = k.z - m.z;
          if (dx * dx + dz * dz < m.r * m.r) hitKart(k, 'meteor');
        }
      }
    }
    race.meteors = race.meteors.filter((m) => m.t > 0);

    // active events
    for (const ev of race.events) {
      ev.t -= dt;
      if (ev.kind === 'meteors') {
        this.meteorTimer -= dt;
        if (this.meteorTimer <= 0 && ev.t > 1) {
          this.dropMeteor(race);
          this.meteorTimer = 0.7 + Math.random() * 0.5;
        }
      } else if (ev.kind === 'storm') {
        updateStorm(race, dt, this.storm);
      }
    }
    const done = race.events.filter((e) => e.t <= 0);
    if (done.length) {
      race.events = race.events.filter((e) => e.t > 0);
      for (const e of done) this.end(race, e.kind);
    }
    race.surgeT = Math.max(0, race.surgeT - dt);
  }
}

registerDll({
  name: 'director.dll',
  version: '1.3.0',
  description: 'Race director: meteor showers, item frenzies, speed surges, thunderstorms & oil spills.',
  layer: 'gameplay',
  sizeKB: 9,
  exports: ['Director', 'EVENT_INFO'],
  stats: () => `${eventsStarted} events fired, ${meteorsDropped} meteors dropped`,
});
