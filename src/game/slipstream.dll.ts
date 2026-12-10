import { registerDll } from './registry.dll';
import { emit } from './events.dll';
import { applyBoost } from './physics.dll';
import type { RaceState } from './types';

let draftBoosts = 0;

/** Tuck in behind another kart to charge a slipstream; a full charge pops a free boost. */
export function updateSlipstream(race: RaceState, dt: number) {
  for (const k of race.karts) {
    let drafting = false;
    if (!k.finished && k.speed > 22 && k.spinT <= 0 && k.frozenT <= 0) {
      const sh = Math.sin(k.heading);
      const ch = Math.cos(k.heading);
      for (const o of race.karts) {
        if (o === k || o.ghostT > 0 || o.speed < 18) continue;
        const dx = o.x - k.x;
        const dz = o.z - k.z;
        const f = dx * sh + dz * ch;
        const s = dx * ch - dz * sh;
        if (f > 3 && f < 17 && Math.abs(s) < 2.6) {
          drafting = true;
          break;
        }
      }
    }
    k.drafting = drafting;
    if (drafting) {
      k.draftT += dt;
      if (k.draftT >= 1.15) {
        k.draftT = 0;
        draftBoosts++;
        applyBoost(k, 1.05, 1.4, 'draft');
        emit('draftboost', { kart: k });
      }
    } else {
      k.draftT = Math.max(0, k.draftT - dt * 1.6);
    }
  }
}

registerDll({
  name: 'slipstream.dll',
  version: '1.0.4',
  description: 'Aerodynamic drafting: tuck behind a rival, charge the slipstream, get a free boost.',
  layer: 'gameplay',
  sizeKB: 3,
  exports: ['updateSlipstream'],
  stats: () => `${draftBoosts} slipstream boosts`,
});
