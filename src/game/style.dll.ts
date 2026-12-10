import { registerDll } from './registry.dll';
import { on } from './events.dll';
import type { Race } from './race.dll';

let totalPoints = 0;

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';

/** Style scoring: chain drifts, hits, overtakes and slipstreams into a combo multiplier. */
export class StyleTracker {
  score = 0;
  mult = 1;
  comboT = 0;
  maxMult = 1;
  private chain = 0;
  private lastRank: number;
  private offs: Array<() => void> = [];

  constructor(private race: Race) {
    this.lastRank = race.player.rank;
    const me = () => race.player;
    this.offs.push(
      on('boost', (d) => {
        if (d.kart !== me()) return;
        if (d.source === 'drift') this.add([0, 80, 160, 260][d.level] ?? 80, 'DRIFT BOOST');
        else if (d.source === 'pad') this.add(30, 'BOOST PAD');
        else if (d.source === 'start') this.add(100, 'ROCKET START');
      }),
      on('draftboost', (d) => d.kart === me() && this.add(70, 'SLIPSTREAM')),
      on('hit', (d) => {
        if (d.kart === me()) this.reset();
        else if (d.by === me().id) this.add(250, 'DIRECT HIT');
      }),
      on('shield', (d) => d.kart === me() && this.add(60, 'BLOCKED')),
      on('itemuse', (d) => {
        if (d.kart === me() && (d.item === 'aura' || d.item === 'mega' || d.item === 'ghost')) this.add(40, 'POWER UP');
      }),
      on('lap', (d) => d.kart === me() && !d.done && this.add(150, 'LAP')),
    );
  }

  private add(points: number, label: string) {
    this.chain++;
    this.mult = Math.min(5, 1 + Math.floor(this.chain / 3));
    this.maxMult = Math.max(this.maxMult, this.mult);
    const gain = Math.round(points * this.mult);
    this.score += gain;
    totalPoints += gain;
    this.comboT = 4;
    void label; // quiet background stat, never a popup
  }

  private reset() {
    this.chain = 0;
    this.mult = 1;
    this.comboT = 0;
  }

  update(dt: number) {
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.reset();
    }
    const r = this.race.player.rank;
    if (this.race.time > 3 && r < this.lastRank) this.add(70 * (this.lastRank - r), 'OVERTAKE');
    this.lastRank = r;
  }

  grade(): Grade {
    const s = this.score;
    return s >= 5000 ? 'S' : s >= 3000 ? 'A' : s >= 1600 ? 'B' : s >= 700 ? 'C' : 'D';
  }

  dispose() {
    this.offs.forEach((f) => f());
    this.offs = [];
  }
}

registerDll({
  name: 'style.dll',
  version: '1.2.0',
  description: 'Silent style scoring for the results grade. Never renders, never toasts.',
  layer: 'gameplay',
  sizeKB: 5,
  exports: ['StyleTracker'],
  stats: () => `${totalPoints.toLocaleString()} style points awarded`,
});
