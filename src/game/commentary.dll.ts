import { registerDll } from './registry.dll';
import { emit, on } from './events.dll';
import type { Race } from './race.dll';

let lines = 0;

const CATCH: Record<string, string> = {
  REX: '"Smooth is fast."',
  JUNO: '"Watch the line."',
  BOLT: '"If it ain\'t redlined, it\'s a warm-up."',
  MOCHI: '"Again! Again!"',
  ZED: '"Move."',
  PEPPER: '"Too hot to handle!"',
  SPROUT: '"Is it meant to shake this much?"',
  FROST: '"Relax."',
  VEX: '"All aboard."',
  PIP: '"That\'s mine now!"',
  ATLAS: '"Heavy is a mindset."',
  LUNA: '"One more orbit."',
  BRISK: '"Give it steam!"',
  DASH: '"Cowaboom."',
};

const HIT_LINES = [
  '{n} is spinning like a top!',
  'Ouch! {n} takes a hit!',
  '{n} gets rattled!',
  'Big trouble for {n}!',
];

/** Race commentator: turns events into short ticker lines. */
export class Commentator {
  private cool = 0;
  private leader = -1;
  private finalSaid = false;
  private offs: Array<() => void> = [];

  constructor(private race: Race) {
    this.offs.push(
      on('hit', (d) => {
        const n = d.kart.name;
        if (d.kind === 'ice') this.say(`${n} is frozen solid!`);
        else if (d.kind === 'meteor') this.say(`${n} meets a meteor!`);
        else this.say(HIT_LINES[Math.floor(Math.random() * HIT_LINES.length)].replace('{n}', n));
      }),
      on('trackevent', (d) => this.say(`Heads up — ${String(d.text).toLowerCase()}`, true)),
      on('ink', (d) => this.say(`${d.by.name} squirts ink everywhere!`)),
      on('itemuse', (d) => {
        if (d.item === 'mega') this.say(`${d.kart.name} goes MEGA!`);
        if (d.item === 'ghost') this.say(`${d.kart.name} vanishes like a phantom...`);
      }),
      on('lap', (d) => {
        if (d.final && !this.finalSaid) {
          this.finalSaid = true;
          this.say(`${d.kart.name} starts the final lap!`, true);
        }
      }),
      on('finish', (d) => {
        if (d.rank === 0) this.say(`${d.kart.name} wins — ${CATCH[d.kart.name] ?? ''}`, true);
      }),
    );
  }

  private say(text: string, priority = false) {
    if (this.cool > 0 && !priority) return;
    this.cool = 2.6;
    lines++;
    emit('toast', { text, kind: 'ticker' });
  }

  update(dt: number) {
    this.cool -= dt;
    if (this.race.time < 6) return;
    const lead = this.race.karts.find((k) => k.rank === 0);
    if (lead && lead.id !== this.leader) {
      if (this.leader !== -1 && !lead.finished) this.say(`${lead.name} takes the lead!`);
      this.leader = lead.id;
    }
  }

  dispose() {
    this.offs.forEach((f) => f());
    this.offs = [];
  }
}

registerDll({
  name: 'commentary.dll',
  version: '0.8.2',
  description: 'Play-by-play commentator: lead changes, wipeouts, events and winner catchphrases.',
  layer: 'gameplay',
  sizeKB: 4,
  exports: ['Commentator'],
  stats: () => `${lines} lines spoken`,
});
