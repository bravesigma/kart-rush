import type { Track } from './tracks.dll';

export type ItemType =
  | 'nitro'
  | 'triple'
  | 'oil'
  | 'rocket'
  | 'homing'
  | 'aura'
  | 'shock'
  | 'bubble'
  | 'ice'
  | 'boomerang'
  | 'mine'
  | 'magnet'
  | 'ghost'
  | 'mega'
  | 'ink'
  | 'lightning'
  | 'barrel'
  | 'ram'
  | 'decoy'
  | 'coins';

export type KartDesign =
  | 'roadster'
  | 'drifter'
  | 'dragster'
  | 'buggy'
  | 'monster'
  | 'hotrod'
  | 'dune'
  | 'hover'
  | 'loco'
  | 'trolley'
  | 'forklift'
  | 'lander'
  | 'kettle'
  | 'beetle'
  | 'voltstreak'
  | 'regulator'
  | 'bluecomet';

export interface Input {
  throttle: number;
  brake: number;
  steer: number; // +1 = left, -1 = right
  drift: boolean;
  item: boolean;
}

export interface KartStats {
  speed: number;
  accel: number;
  handling: number;
  weight: number;
}

export interface AIState {
  skill: number;
  lane: number;
  laneTarget: number;
  itemTimer: number;
  noiseSeed: number;
  sloppy: number;
  drifting: boolean;
  driftWait: number;
  driftSign: number;
  holdT: number;
  boxPick: number;
}

export interface Kart {
  id: number;
  racerId: string;
  name: string;
  isPlayer: boolean;
  color: number;
  accent: number;
  helmet: number;
  suit: number;
  design: KartDesign;
  number: number;
  stats: KartStats;

  x: number;
  z: number;
  heading: number;
  speed: number;
  bx: number;
  bz: number;
  slip: number;
  steerVis: number;
  y: number;
  vy: number;
  wheelRot: number;

  spinT: number;
  spinAngle: number;
  spinDir: number;

  drifting: boolean;
  driftDir: number;
  driftT: number;
  driftLevel: number;
  driftArm: number;
  prevDrift: boolean;

  boostT: number;
  boostPow: number;
  starT: number;
  shieldT: number;
  shockT: number;
  frozenT: number;
  ghostT: number;
  megaT: number;
  magnetT: number;
  inkT: number;
  draftT: number;
  drafting: boolean;
  invulnT: number;

  item: ItemType | null;
  itemCount: number;
  rouletteT: number;
  rouletteShown: ItemType;

  idx: number;
  progress: number;
  lat: number;
  lap: number;
  lapStart: number;
  lapTimes: number[];
  finished: boolean;
  finishTime: number;
  finishProgress: number;
  rank: number;
  offroad: boolean;
  wrongWay: number;
  wallHit: number;
  nmT: number;
  nmChain: number;
  hopT: number;
  hopFlash: number;

  speedMul: number;
  input: Input;
  ai: AIState;
  autopilot: boolean;
}

export interface ItemBoxState {
  x: number;
  z: number;
  idx: number;
  lat: number;
  t: number; // respawn timer (0 = active)
}

export interface Hazard {
  id: number;
  kind: 'oil' | 'mine' | 'barrel' | 'decoy';
  x: number;
  z: number;
  owner: number;
  armT: number;
  life: number;
  vx?: number;
  vz?: number;
  spin?: number;
}

export interface Projectile {
  id: number;
  kind: 'rocket' | 'homing' | 'ice' | 'boomerang' | 'ram';
  x: number;
  z: number;
  heading: number;
  speed: number;
  life: number;
  owner: number;
  target: number;
  armT: number;
  idx: number;
  lastIdx: number;
  age: number;
  returning: boolean;
  hitIds: number[];
}

export interface Meteor {
  id: number;
  x: number;
  z: number;
  t: number; // seconds until impact
  total: number;
  r: number;
}

export interface ActiveEvent {
  kind: string;
  text: string;
  icon: string;
  t: number;
  dur: number;
}

export interface Coin {
  id: number;
  x: number;
  z: number;
  t: number;
  taken: boolean;
}

export interface RaceState {
  track: Track;
  karts: Kart[];
  boxes: ItemBoxState[];
  coins: Coin[];
  leaderFreezeT: number;
  reverseT: number;
  narrowT: number;
  hazards: Hazard[];
  projs: Projectile[];
  meteors: Meteor[];
  events: ActiveEvent[];
  wet: boolean;
  surgeT: number;
  boxRespawn: number;
  time: number;
  cc: number;
  laps: number;
  nextId: number;
}
