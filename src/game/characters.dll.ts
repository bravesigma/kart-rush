import { registerDll } from './registry.dll';
import type { KartDesign, KartStats } from './types';

export interface Racer {
  id: string;
  /** short handle used in standings and on the HUD */
  name: string;
  /** full name / nickname */
  full: string;
  /** one-line personality — shown in the character select and results */
  vibe: string;
  /** signature line the commentator quotes */
  quote: string;
  /** 2–3 word archetype chip */
  tagline: string;
  design: KartDesign;
  ride: string;
  number: number;
  color: number;
  accent: number;
  helmet: number;
  suit: number;
  // 1..5 display values
  speed: number;
  accel: number;
  handling: number;
  weight: number;
}

export const ROSTER: Racer[] = [
  {
    id: 'rex', name: 'SGT. BLACKWELL', full: 'Silas Blackwell', tagline: 'The Law',
    vibe: 'Twenty years on the precinct. He doesn\'t race for glory; he races for compliance.',
    quote: 'Pull over or eat dust.',
    design: 'regulator', ride: 'Interceptor Mk. V', number: 867,
    color: 0x071b40, accent: 0xffffff, helmet: 0x263238, suit: 0x37474f,
    speed: 3, accel: 3, handling: 3, weight: 4,
  },
  {
    id: 'juno', name: 'KURO', full: 'Kuro \'Spirit\' Kurosawa', tagline: 'Ghost Drift',
    vibe: 'A legend of the midnight mountain passes. She moves like a shadow and turns like a dream.',
    quote: 'The apex is a suggestion.',
    design: 'bluecomet', ride: 'Blue Comet', number: 22,
    color: 0x1e3a8a, accent: 0x00e5ff, helmet: 0x0f172a, suit: 0x1e293b,
    speed: 2, accel: 4, handling: 5, weight: 1,
  },
  {
    id: 'bolt', name: 'BARON VON BOLT', full: 'Bo Tanaka', tagline: 'Redline Baron',
    vibe: 'He was born in a pit lane and baptized in high-octane fuel. Silence bores him.',
    quote: 'If you can hear me, you\'re losing.',
    design: 'voltstreak', ride: 'Voltstreak V-9', number: 0,
    color: 0xfacc15, accent: 0x111111, helmet: 0xca8a04, suit: 0x111111,
    speed: 5, accel: 2, handling: 2, weight: 3,
  },
  {
    id: 'mochi', name: 'COCO', full: 'Coco \'Gumball\' Vallee', tagline: 'Hyper-Pop',
    vibe: 'A manic sugar-rush in a kart. She thinks the explosions are part of the celebration.',
    quote: 'Needs more sparkles!',
    design: 'buggy', ride: 'Sugar Rush', number: 7,
    color: 0xdb2777, accent: 0xffffff, helmet: 0x9d174d, suit: 0xfdf2f8,
    speed: 2, accel: 5, handling: 4, weight: 1,
  },
  {
    id: 'zed', name: 'IRON JAX', full: 'Jax Okafor', tagline: 'The Wall',
    vibe: 'A heavy-lifting foreman who treats other karts like loose gravel. Built like a skyscraper.',
    quote: 'Get. Out. The. Way.',
    design: 'monster', ride: 'Iron Verdict', number: 88,
    color: 0x4c1d95, accent: 0xf59e0b, helmet: 0x2e1065, suit: 0x1e1b4b,
    speed: 4, accel: 1, handling: 2, weight: 5,
  },
  {
    id: 'pepper', name: 'STERLING', full: 'Sterling Vance', tagline: 'Heat Lap',
    vibe: 'The fastest chef in the world. He likes his rubber burnt and his corners spicy.',
    quote: 'Cooking up some trouble!',
    design: 'hotrod', ride: 'Magma Rod', number: 5,
    color: 0x991b1b, accent: 0x111111, helmet: 0x7f1d1d, suit: 0x111111,
    speed: 4, accel: 3, handling: 3, weight: 2,
  },
  {
    id: 'sprout', name: 'RIPLEY', full: 'Ripley Sprout', tagline: 'Wildcard',
    vibe: 'A self-taught engineering prodigy in a scrap-metal buggy. Completely unhinged.',
    quote: 'Is that bolt important?',
    design: 'dune', ride: 'Thorny Devil', number: 13,
    color: 0x166534, accent: 0xbef264, helmet: 0x14532d, suit: 0xf0fdf4,
    speed: 3, accel: 4, handling: 3, weight: 2,
  },
  {
    id: 'frost', name: 'INGA', full: 'Frida \'Ice\' Inga', tagline: 'Deep Freeze',
    vibe: 'As cold as a sub-zero winter. She doesn\'t blink, she doesn\'t sweat, and she never misses.',
    quote: 'Stay frosty.',
    design: 'hover', ride: 'Glacier Glider', number: 4,
    color: 0x0891b2, accent: 0xffffff, helmet: 0x164e63, suit: 0xecfeff,
    speed: 3, accel: 2, handling: 4, weight: 3,
  },
  {
    id: 'vex', name: 'CAIN', full: 'Victor \'Iron\-Horse\' Cain', tagline: 'Conductor',
    vibe: 'Freight engineer who brings the weight of the rails to the road. The train is on time.',
    quote: 'All aboard the pain-train.',
    design: 'loco', ride: 'The Steel Behemoth', number: 6,
    color: 0x1e293b, accent: 0xd97706, helmet: 0x0f172a, suit: 0x1e293b,
    speed: 4, accel: 3, handling: 2, weight: 5,
  },
  {
    id: 'pip', name: 'CASH', full: 'Stick-Fingers Cash', tagline: 'The Ghost',
    vibe: 'Professional scavenger. If it\'s not bolted down, it\'s his. If it is bolted down, he takes the bolts too.',
    quote: 'That\'s mine now.',
    design: 'trolley', ride: 'Market Sweeper', number: 99,
    color: 0x15803d, accent: 0xffffff, helmet: 0x166534, suit: 0xf0fdf4,
    speed: 2, accel: 5, handling: 5, weight: 1,
  },
  {
    id: 'atlas', name: 'FORGE', full: 'Atlas Forge', tagline: 'The Loader',
    vibe: 'Industrial mechanic. He views karts as logic problems to be solved with brute force.',
    quote: 'Heavy is a mindset.',
    design: 'forklift', ride: 'Atlas-Lift X', number: 12,
    color: 0xc2410c, accent: 0x111111, helmet: 0x9a3412, suit: 0x1c1917,
    speed: 3, accel: 3, handling: 3, weight: 4,
  },
  {
    id: 'luna', name: 'CASSIE', full: 'Cosmo Cassie', tagline: 'Astronaut',
    vibe: 'A commercial astronaut who finds terrestrial gravity \'cute\'. Thinks every jump is an orbit.',
    quote: 'One more orbit.',
    design: 'lander', ride: 'Moonshot Mk-II', number: 8,
    color: 0x64748b, accent: 0xfacc15, helmet: 0x475569, suit: 0x0f172a,
    speed: 3, accel: 4, handling: 4, weight: 2,
  },
  {
    id: 'brisk', name: 'PADDY', full: 'Paddy \'Piston\' O-Malley', tagline: 'Full Pressure',
    vibe: 'An angry Irishman running a coal-fired steam kettle. He\'s always whistling and always late.',
    quote: 'Give it some steam!',
    design: 'kettle', ride: 'Boiler-Room', number: 14,
    color: 0x7c2d12, accent: 0xea580c, helmet: 0x431407, suit: 0x451a03,
    speed: 3, accel: 4, handling: 3, weight: 3,
  },
  {
    id: 'dash', name: 'WADE', full: 'Beau Waverider', tagline: 'Tidal',
    vibe: 'Surfs the asphalt. He\'s so relaxed he occasionally falls asleep in the lead.',
    quote: 'Cowaboom.',
    design: 'beetle', ride: 'Tidal Wave', number: 21,
    color: 0x0e7490, accent: 0xfef08a, helmet: 0x155e75, suit: 0xecfeff,
    speed: 4, accel: 3, handling: 3, weight: 2,
  },
];

export function getRacer(id: string): Racer {
  return ROSTER.find((r) => r.id === id) ?? ROSTER[0];
}

export function statsFor(r: Racer): KartStats {
  return {
    speed: 0.94 + (r.speed - 1) * 0.03,
    accel: 0.85 + (r.accel - 1) * 0.09,
    handling: 0.9 + (r.handling - 1) * 0.05,
    weight: 0.8 + (r.weight - 1) * 0.12,
  };
}

registerDll({
  name: 'characters.dll',
  version: '3.0.0',
  description: 'Driver roster: 14 personalities with full names, signature lines, rides and stat curves.',
  layer: 'gameplay',
  sizeKB: 7,
  exports: ['ROSTER', 'getRacer', 'statsFor'],
  stats: () => `${ROSTER.length} drivers with opinions on the grid`,
});
