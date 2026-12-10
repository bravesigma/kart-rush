import { useEffect, useState } from 'react';
import { listDlls, registerDll, type DllInfo } from '../game/registry.dll';

registerDll({
  name: 'monitor.dll',
  version: '0.9.9',
  description: 'Module Manager window — live view of every loaded .dll and its counters.',
  layer: 'ui',
  sizeKB: 6,
  exports: ['ModuleMonitor'],
  stats: () => 'watching the other modules',
});

const LAYER_COLORS: Record<string, string> = {
  core: '#2a6df4',
  sim: '#d9480f',
  gameplay: '#2b8a3e',
  render: '#862e9c',
  audio: '#c2255c',
  ui: '#0b7285',
  system: '#5c5f66',
};

export function dllBase(i: number) {
  return '0x' + (0x10000000 + i * 0x00180000).toString(16).toUpperCase().padStart(8, '0');
}

export function ModuleMonitor({ onClose }: { onClose: () => void }) {
  const [mods, setMods] = useState<DllInfo[]>(() => listDlls());
  const [, setTick] = useState(0);
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setMods(listDlls());
      setTick((t) => t + 1);
    }, 400);
    return () => window.clearInterval(id);
  }, []);

  const total = mods.reduce((a, m) => a + m.sizeKB, 0);
  const selected = mods.find((m) => m.name === sel) ?? null;

  return (
    <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/40 p-3" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-3xl flex-col border-2 border-white border-b-slate-800 border-r-slate-800 bg-[#c0c0c0] text-black shadow-[6px_6px_0_rgba(0,0,0,0.5)]"
        style={{ fontFamily: '"MS Sans Serif", Tahoma, "Segoe UI", Arial, sans-serif' }}
      >
        <div className="flex items-center justify-between bg-gradient-to-r from-[#000080] to-[#1084d0] px-2 py-1 text-sm font-bold text-white">
          <span>🧩 Module Manager — KARTRUSH.EXE</span>
          <button
            onClick={onClose}
            className="flex h-5 w-5 items-center justify-center border border-white border-b-slate-700 border-r-slate-700 bg-[#c0c0c0] text-xs font-black text-black active:border-slate-700 active:border-b-white active:border-r-white"
          >
            ✕
          </button>
        </div>
        <div className="border-b border-slate-500 px-2 py-1 text-xs">
          Every subsystem of this game lives in its own <b>.dll</b> module and registers itself with <b>registry.dll</b> at startup.
        </div>
        <div className="min-h-0 flex-1 overflow-auto border-2 border-slate-600 border-b-white border-r-white bg-white m-2">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-[#c0c0c0]">
              <tr className="[&>th]:border [&>th]:border-slate-500 [&>th]:px-2 [&>th]:py-1">
                <th>Module</th>
                <th>Ver</th>
                <th>Base</th>
                <th>KB</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {mods.map((m, i) => (
                <tr
                  key={m.name}
                  onClick={() => setSel(m.name)}
                  className={`cursor-pointer ${sel === m.name ? 'bg-[#000080] text-white' : 'odd:bg-slate-50 hover:bg-sky-100'}`}
                >
                  <td className="whitespace-nowrap px-2 py-[3px] font-mono font-bold">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: '#22c55e', boxShadow: '0 0 4px #22c55e' }} />
                    <span className="mr-1.5 inline-block h-2 w-2 align-middle" style={{ background: LAYER_COLORS[m.layer] }} />
                    {m.name}
                  </td>
                  <td className="px-2 font-mono">{m.version}</td>
                  <td className="px-2 font-mono">{dllBase(i)}</td>
                  <td className="px-2 text-right font-mono">{m.sizeKB}</td>
                  <td className="px-2 font-mono">{m.stats ? m.stats() : 'resident'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mx-2 mb-2 min-h-[54px] border-2 border-slate-600 border-b-white border-r-white bg-[#ffffe1] px-2 py-1 text-xs">
          {selected ? (
            <>
              <div>
                <b>{selected.name}</b> <span className="text-slate-600">[{selected.layer}]</span> — {selected.description}
              </div>
              <div className="mt-1 font-mono text-[11px] text-slate-700">exports: {selected.exports.join(', ')}</div>
            </>
          ) : (
            <span className="text-slate-600">Select a module to see what it exports.</span>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-white px-2 py-1 text-xs">
          <span>
            {mods.length} modules loaded · {total} KB resident
          </span>
          <button
            onClick={onClose}
            className="border-2 border-white border-b-slate-700 border-r-slate-700 bg-[#c0c0c0] px-5 py-0.5 font-bold active:border-slate-700 active:border-b-white active:border-r-white"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
