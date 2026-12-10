import { registerDll } from './registry.dll';
import { emit, on } from './events.dll';
import { loadSave, patchSave } from './save.dll';
import type { Race } from './race.dll';

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  icon: string;
  goal?: number;
  counter?: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_win', name: 'Victory Lap', desc: 'Win a race', icon: '🥇' },
  { id: 'podium', name: 'Podium Regular', desc: 'Finish a race in the top 3', icon: '🏅' },
  { id: 'drift_100', name: 'Drift King', desc: 'Earn 100 drift boosts', icon: '🌀', goal: 100, counter: 'drifts' },
  { id: 'sharpshooter', name: 'Sharpshooter', desc: 'Land 25 item hits on rivals', icon: '🎯', goal: 25, counter: 'hits' },
  { id: 'clean', name: 'Clean Racer', desc: 'Finish a race without being hit', icon: '✨' },
  { id: 'comeback', name: 'Comeback Kid', desc: 'Win a race after running dead last', icon: '📈' },
  { id: 'gp_champion', name: 'Grand Champion', desc: 'Win a Grand Prix cup', icon: '🏆' },
  { id: 'style_s', name: 'Stylish!', desc: 'Earn an S style grade', icon: '💎' },
  { id: 'speed_demon', name: 'Speed Demon', desc: 'Reach 190 km/h', icon: '🚀' },
  { id: 'item_master', name: 'Item Master', desc: 'Use all 15 item types', icon: '🧰', goal: 15, counter: 'itemsUsed' },
  { id: 'storm_chaser', name: 'Storm Chaser', desc: 'Finish a race that had a track event', icon: '⛈️' },
];

let unlockCount = 0;

export function progressOf(a: Achievement): number {
  const s = loadSave();
  if (!a.counter) return s.unlocked.includes(a.id) ? 1 : 0;
  if (a.counter === 'itemsUsed') return s.itemsUsed.length;
  return s.counters[a.counter] ?? 0;
}

/** Unlock by id. Returns the achievement name if it was newly unlocked. */
export function unlock(id: string): string | null {
  const s = loadSave();
  if (s.unlocked.includes(id)) return null;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return null;
  patchSave({ unlocked: [...s.unlocked, id] });
  unlockCount++;
  emit('toast', { text: `${a.icon} ${a.name}`, kind: 'good' });
  return a.name;
}

function bump(counter: string, by = 1) {
  const s = loadSave();
  patchSave({ counters: { ...s.counters, [counter]: (s.counters[counter] ?? 0) + by } });
}

/** Tracks achievement progress during a single race. */
export class AchievementTracker {
  newly: string[] = [];
  private gotHit = false;
  private worstRank = 0;
  private sawEvent = false;
  private offs: Array<() => void> = [];

  constructor(private race: Race) {
    const me = () => race.player;
    const grab = (n: string | null) => n && this.newly.push(n);
    this.offs.push(
      on('boost', (d) => {
        if (d.kart !== me() || d.source !== 'drift') return;
        bump('drifts');
        const a = ACHIEVEMENTS.find((x) => x.id === 'drift_100')!;
        if (progressOf(a) >= (a.goal ?? 1)) grab(unlock(a.id));
      }),
      on('hit', (d) => {
        if (d.kart === me()) this.gotHit = true;
        else if (d.by === me().id) {
          bump('hits');
          const a = ACHIEVEMENTS.find((x) => x.id === 'sharpshooter')!;
          if (progressOf(a) >= (a.goal ?? 1)) grab(unlock(a.id));
        }
      }),
      on('itemuse', (d) => {
        if (d.kart !== me()) return;
        const s = loadSave();
        if (!s.itemsUsed.includes(d.item)) {
          patchSave({ itemsUsed: [...s.itemsUsed, d.item] });
          const a = ACHIEVEMENTS.find((x) => x.id === 'item_master')!;
          if (progressOf(a) >= (a.goal ?? 1)) grab(unlock(a.id));
        }
      }),
      on('trackevent', () => {
        this.sawEvent = true;
      }),
    );
  }

  update() {
    const p = this.race.player;
    this.worstRank = Math.max(this.worstRank, p.rank);
    if (p.speed >= 59.4) {
      const n = unlock('speed_demon');
      if (n) this.newly.push(n);
    }
  }

  /** Call when the results screen opens. Returns every achievement unlocked this race. */
  finish(grade: string): string[] {
    const p = this.race.player;
    const add = (id: string) => {
      const n = unlock(id);
      if (n) this.newly.push(n);
    };
    if (p.finished) {
      if (p.rank === 0) add('first_win');
      if (p.rank === 0 && this.worstRank >= this.race.karts.length - 1) add('comeback');
      if (p.rank < 3) add('podium');
      if (!this.gotHit) add('clean');
      if (this.sawEvent) add('storm_chaser');
    }
    if (grade === 'S') add('style_s');
    return this.newly.slice();
  }

  dispose() {
    this.offs.forEach((f) => f());
    this.offs = [];
  }
}

registerDll({
  name: 'achievements.dll',
  version: '1.0.0',
  description: 'Persistent achievement tracker: 11 medals with counters, unlock toasts and results hooks.',
  layer: 'system',
  sizeKB: 7,
  exports: ['ACHIEVEMENTS', 'AchievementTracker', 'unlock', 'progressOf'],
  stats: () => `${loadSave().unlocked.length}/${ACHIEVEMENTS.length} unlocked (+${unlockCount} this session)`,
});
