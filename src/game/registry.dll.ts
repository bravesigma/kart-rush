// registry.dll — the module registry. Every subsystem of the game is an isolated
// "*.dll" module that registers itself here when it is loaded (browsers can't load
// native Windows DLLs, so these are ES modules wearing a DLL costume).

export type DllLayer = 'core' | 'sim' | 'gameplay' | 'render' | 'audio' | 'ui' | 'system';

export interface DllInfo {
  name: string;
  version: string;
  description: string;
  layer: DllLayer;
  sizeKB: number;
  exports: string[];
  stats?: () => string;
}

const modules = new Map<string, DllInfo>();

const BOOT_ORDER = [
  'registry.dll',
  'mathx.dll',
  'events.dll',
  'save.dll',
  'characters.dll',
  'tracks.dll',
  'physics.dll',
  'collision.dll',
  'ai.dll',
  'items.dll',
  'director.dll',
  'weather.dll',
  'slipstream.dll',
  'style.dll',
  'commentary.dll',
  'achievements.dll',
  'race.dll',
  'input.dll',
  'shaders.dll',
  'textures.dll',
  'forge.dll',
  'world3d.dll',
  'bolt3d.dll',
  'regulator3d.dll',
  'bluecomet3d.dll',
  'karts3d.dll',
  'particles.dll',
  'camera.dll',
  'renderer.dll',
  'audio.dll',
  'hud.dll',
  'minimap.dll',
  'results.dll',
  'monitor.dll',
  'garage.dll',
  'roadmap.dll',
];

export function registerDll(info: DllInfo): DllInfo {
  modules.set(info.name, info);
  return info;
}

export function listDlls(): DllInfo[] {
  return [...modules.values()].sort((a, b) => {
    const ia = BOOT_ORDER.indexOf(a.name);
    const ib = BOOT_ORDER.indexOf(b.name);
    return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
  });
}

registerDll({
  name: 'registry.dll',
  version: '1.0.0',
  description: 'Module registry & loader. Keeps track of every loaded subsystem.',
  layer: 'system',
  sizeKB: 2,
  exports: ['registerDll', 'listDlls'],
  stats: () => `${modules.size} modules resident`,
});
