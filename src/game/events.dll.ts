import { registerDll } from './registry.dll';

type Handler = (data: any) => void;

const handlers = new Map<string, Set<Handler>>();
let silenced = false;
let emitted = 0;

export function on(type: string, fn: Handler): () => void {
  let set = handlers.get(type);
  if (!set) {
    set = new Set();
    handlers.set(type, set);
  }
  set.add(fn);
  return () => {
    set!.delete(fn);
  };
}

export function emit(type: string, data?: any) {
  if (silenced) return;
  emitted++;
  const set = handlers.get(type);
  if (set) set.forEach((h) => h(data));
}

export function silenceEvents(b: boolean) {
  silenced = b;
}

registerDll({
  name: 'events.dll',
  version: '1.2.0',
  description: 'Message bus connecting simulation, audio, particles and HUD.',
  layer: 'core',
  sizeKB: 1,
  exports: ['on', 'emit', 'silenceEvents'],
  stats: () => `${emitted} messages dispatched`,
});
