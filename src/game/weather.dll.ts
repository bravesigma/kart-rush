import { registerDll } from './registry.dll';
import { emit } from './events.dll';
import type { RaceState } from './types';

export interface StormState {
  next: number;
}

let strikes = 0;

/** Called every tick while a thunderstorm event is active: schedules lightning flashes. */
export function updateStorm(race: RaceState, dt: number, st: StormState) {
  st.next -= dt;
  if (st.next > 0) return;
  st.next = 2.2 + Math.random() * 3.8;
  const k = race.karts[Math.floor(Math.random() * race.karts.length)];
  strikes++;
  emit('lightning', {
    x: k.x + (Math.random() - 0.5) * 140,
    z: k.z + (Math.random() - 0.5) * 140,
  });
}

registerDll({
  name: 'weather.dll',
  version: '1.1.0',
  description: 'Thunderstorm logic: wet-road handling, lightning scheduler, atmosphere hooks.',
  layer: 'gameplay',
  sizeKB: 3,
  exports: ['updateStorm'],
  stats: () => `${strikes} lightning strikes`,
});
