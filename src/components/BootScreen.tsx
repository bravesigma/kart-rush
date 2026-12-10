import { useEffect, useRef, useState } from 'react';
import { listDlls } from '../game/registry.dll';
import { audio } from '../game/audio.dll';
import { dllBase } from './ModuleMonitor';

export function BootScreen({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const [ready, setReady] = useState(false);
  const mods = useRef(listDlls());
  const bottom = useRef<HTMLDivElement>(null);
  const total = mods.current.length;

  useEffect(() => {
    const id = window.setInterval(() => {
      setShown((s) => {
        if (s + 1 >= total) {
          window.clearInterval(id);
          setReady(true);
        }
        return s + 1;
      });
    }, 85);
    return () => window.clearInterval(id);
  }, [total]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [shown, ready]);

  const go = () => {
    if (!ready) return;
    audio.init();
    audio.sfx('select');
    onDone();
  };

  useEffect(() => {
    const k = () => go();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const pct = Math.min(100, Math.round((shown / total) * 100));

  return (
    <div
      onPointerDown={go}
      className="absolute inset-0 flex cursor-pointer flex-col overflow-hidden bg-black p-4 font-mono text-[13px] leading-relaxed text-green-400 sm:p-8 sm:text-sm"
      style={{ textShadow: '0 0 6px rgba(74,255,120,0.55)' }}
    >
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: 'repeating-linear-gradient(to bottom, rgba(0,0,0,0) 0 2px, rgba(0,0,0,0.5) 2px 3px)' }} />
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="text-white">KART RUSH™ Runtime Loader v1.0.26</div>
        <div className="text-green-600">Copyright (c) 2026 Rush Interactive. Browser-safe build — no native binaries harmed.</div>
        <div className="mt-2 text-green-300">Initialising module registry…</div>
        <div className="mb-2 text-green-300">Resolving {total} dependencies…</div>
        {mods.current.slice(0, shown).map((m, i) => (
          <div key={m.name} className="whitespace-pre-wrap break-all">
            <span className="text-green-600">{dllBase(i)}</span> LoadLibrary(<span className="text-cyan-300">"{m.name}"</span>){' '}
            <span className="text-green-700">v{m.version}</span> <span className="text-green-500">[ OK ]</span>
            <span className="hidden text-green-700 md:inline"> — {m.description}</span>
          </div>
        ))}
        {ready && (
          <div className="mt-3">
            <div className="text-yellow-300">All {total} modules resident. 0 errors, 0 warnings, 0 missing .dll files.</div>
            <div className="mt-3 text-white" style={{ animation: 'blink 1s steps(2) infinite' }}>
              ▶ PRESS ANY KEY OR CLICK TO START_
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>
      <div className="relative mt-3">
        <div className="mb-1 flex justify-between text-xs text-green-500">
          <span>loading modules</span>
          <span>{pct}%</span>
        </div>
        <div className="h-3 w-full border border-green-500 p-[2px]">
          <div className="h-full bg-green-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  );
}
