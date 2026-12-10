import { registerDll } from './registry.dll';

export interface SaveData {
  bestLap: Record<string, number>;
  bestRace: Record<string, number>;
  wins: number;
  races: number;
  muted: boolean;
  cc: number;
  racer: string;
  trophies: Record<string, 'gold' | 'silver' | 'bronze'>;
  unlocked: string[];
  counters: Record<string, number>;
  itemsUsed: string[];
  bestStyle: number;
}

const KEY = 'kartrush.save.v1';

const defaults = (): SaveData => ({
  bestLap: {},
  bestRace: {},
  wins: 0,
  races: 0,
  muted: false,
  cc: 100,
  racer: 'rex',
  trophies: {},
  unlocked: [],
  counters: {},
  itemsUsed: [],
  bestStyle: 0,
});

let cache: SaveData | null = null;

export function loadSave(): SaveData {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...defaults(), ...JSON.parse(raw) } : defaults();
  } catch {
    cache = defaults();
  }
  return cache!;
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage unavailable */
  }
}

export function patchSave(p: Partial<SaveData>) {
  cache = { ...loadSave(), ...p };
  persist();
}

/** returns true when the lap is a new personal best */
export function recordLap(trackId: string, t: number): boolean {
  const s = loadSave();
  const prev = s.bestLap[trackId];
  if (prev === undefined || t < prev) {
    s.bestLap = { ...s.bestLap, [trackId]: t };
    persist();
    return prev !== undefined;
  }
  return false;
}

export function recordRace(trackId: string, t: number, rank: number) {
  const s = loadSave();
  const prev = s.bestRace[trackId];
  if (prev === undefined || t < prev) s.bestRace = { ...s.bestRace, [trackId]: t };
  s.races += 1;
  if (rank === 0) s.wins += 1;
  persist();
}

export function formatTime(t: number): string {
  if (!isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

registerDll({
  name: 'save.dll',
  version: '1.0.3',
  description: 'Persistent profile: best laps, wins, settings (localStorage).',
  layer: 'system',
  sizeKB: 3,
  exports: ['loadSave', 'patchSave', 'recordLap', 'recordRace', 'formatTime'],
  stats: () => {
    const s = loadSave();
    return `${s.races} races, ${s.wins} wins on record`;
  },
});
