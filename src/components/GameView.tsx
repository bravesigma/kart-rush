import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { GameEngine, type HudState, type ResultData, type Toast } from '../game/renderer.dll';
import type { CC } from '../game/race.dll';
import { attachInput, detachInput } from '../game/input.dll';
import { audio } from '../game/audio.dll';
import { loadSave, patchSave } from '../game/save.dll';
import { HUD, type TickerItem, type ToastItem } from './HUD';
import { ModuleMonitor } from './ModuleMonitor';
import { TouchControls } from './TouchControls';

interface Props {
  trackId: string;
  cc: CC;
  racerId: string;
  gridOrder?: string[];
  hideHud: boolean;
  onResults: (r: ResultData) => void;
  onRestart: () => void;
  onQuit: () => void;
  children?: ReactNode;
}

let toastId = 1;
let tickerId = 1;

export function GameView({ trackId, cc, racerId, gridOrder, hideHud, onResults, onRestart, onQuit, children }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const onResultsRef = useRef(onResults);
  onResultsRef.current = onResults;
  const [hud, setHud] = useState<HudState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [ticker, setTicker] = useState<TickerItem[]>([]);
  const [flash, setFlash] = useState(false);
  const [bigMap, setBigMap] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(() => loadSave().muted);
  const [monitor, setMonitor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isTouch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  const addToast = useCallback((t: Toast) => {
    if (t.kind === 'flash') {
      setFlash(true);
      window.setTimeout(() => setFlash(false), 190);
      return;
    }
    if (t.kind === 'ticker') {
      const tid = tickerId++;
      setTicker((prev) => [...prev.slice(-1), { id: tid, text: t.text }]);
      window.setTimeout(() => setTicker((prev) => prev.filter((x) => x.id !== tid)), 4400);
      return;
    }
    const id = toastId++;
    setToasts((prev) => [...prev.slice(-2), { ...t, id }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 1700);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 h-full w-full';
    host.appendChild(canvas);
    let engine: GameEngine;
    try {
      engine = new GameEngine(
        canvas,
        { trackId, cc, racerId, gridOrder, playerSlot: 6 },
        {
          onHud: (h) => setHud(h),
          onToast: addToast,
          onResults: (r) => onResultsRef.current(r),
        },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
      host.removeChild(canvas);
      return;
    }
    engineRef.current = engine;
    (window as unknown as { __kartrush?: GameEngine }).__kartrush = engine;
    audio.setMuted(loadSave().muted);
    engine.start();
    setLoading(false);
    attachInput({
      onPause: () => setPaused((p) => !p),
      onMute: () => {
        const m = !audio.muted;
        audio.setMuted(m);
        patchSave({ muted: m });
        setMuted(m);
      },
      onMonitor: () => setMonitor((m) => !m),
      onMap: () => setBigMap((b) => !b),
    });
    return () => {
      detachInput();
      engine.dispose();
      engineRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(paused || monitor);
  }, [paused, monitor]);

  const getRace = useCallback(() => engineRef.current?.race ?? null, []);

  return (
    <div className="absolute inset-0 bg-black">
      <div ref={hostRef} className="absolute inset-0" />
      {loading && <div className="absolute inset-0 flex items-center justify-center font-display text-3xl text-white">Loading…</div>}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-white">
          <div className="font-display text-3xl">WebGL unavailable</div>
          <div className="max-w-md text-sm text-white/70">{error}</div>
          <button onClick={onQuit} className="rounded-xl bg-white/15 px-5 py-2 font-bold">Back</button>
        </div>
      )}
      {hud && !hideHud && <HUD hud={hud} toasts={toasts} getRace={getRace} muted={muted} ticker={ticker} bigMap={bigMap} onToggleMap={() => setBigMap((b) => !b)} flash={flash} />}
      {isTouch && !hideHud && !paused && <TouchControls />}

      {paused && !monitor && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="w-80 rounded-3xl border border-white/20 bg-slate-900/95 p-6 text-center shadow-2xl">
            <div className="font-display text-4xl text-white">PAUSED</div>
            <div className="mt-5 flex flex-col gap-3">
              <button onClick={() => setPaused(false)} className="rounded-2xl bg-gradient-to-b from-lime-300 to-green-500 py-3 font-display text-lg text-slate-900 hover:scale-[1.03] active:scale-95">RESUME</button>
              <button onClick={onRestart} className="rounded-2xl bg-white/15 py-3 font-display text-lg text-white hover:bg-white/25 active:scale-95">RESTART</button>
              <button
                onClick={() => {
                  const m = !audio.muted;
                  audio.setMuted(m);
                  patchSave({ muted: m });
                  setMuted(m);
                }}
                className="rounded-2xl bg-white/10 py-2.5 font-display text-base text-white/90 hover:bg-white/20 active:scale-95"
              >
                {muted ? '🔇 SOUND OFF' : '🔊 SOUND ON'}
              </button>
              <button onClick={() => setMonitor(true)} className="rounded-2xl bg-white/10 py-2.5 font-display text-base text-white/90 hover:bg-white/20 active:scale-95">🧩 MODULES</button>
              <button onClick={onQuit} className="rounded-2xl bg-red-500/30 py-2.5 font-display text-base text-red-100 hover:bg-red-500/50 active:scale-95">QUIT TO MENU</button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1 text-left text-[11px] text-white/60">
              <span>↑ / W — accelerate</span>
              <span>↓ / S — brake / reverse</span>
              <span>← → / A D — steer</span>
              <span>Space / Shift — hop & drift</span>
              <span>E / Ctrl — use item</span>
              <span>C — look back</span>
              <span>Tab — resize map</span>
            </div>
          </div>
        </div>
      )}
      {monitor && <ModuleMonitor onClose={() => setMonitor(false)} />}
      {children}
    </div>
  );
}
