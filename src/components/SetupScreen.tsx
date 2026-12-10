import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ROSTER, getRacer, type Racer } from '../game/characters.dll';
import { TRACKS, buildTrack, type TrackDef } from '../game/tracks.dll';
import { buildKartModel, type KartModel } from '../game/karts3d.dll';
import { audio } from '../game/audio.dll';
import { formatTime, loadSave } from '../game/save.dll';
import type { CC } from '../game/race.dll';
import { Avatar } from './Avatar';

export interface Selection {
  racerId: string;
  cc: CC;
  trackId: string;
}

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

function KartPreview({ racer }: { racer: Racer }) {
  const ref = useRef<HTMLDivElement>(null);
  const api = useRef<{ setRacer: (r: Racer) => void } | null>(null);

  useEffect(() => {
    const el = ref.current!;
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    el.appendChild(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 3.2, 9.5);
    camera.lookAt(0, 1.1, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 2.6));
    const dl = new THREE.DirectionalLight(0xffffff, 3);
    dl.position.set(4, 8, 6);
    scene.add(dl);
    const rim = new THREE.DirectionalLight(0x88b8ff, 1.6);
    rim.position.set(-5, 4, -6);
    scene.add(rim);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.8, 0.25, 48),
      new THREE.MeshStandardMaterial({ color: 0x141a2e, metalness: 0.7, roughness: 0.3 }),
    );
    disc.position.y = -0.14;
    scene.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.055, 8, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
    scene.add(ring);

    let model: KartModel | null = null;
    const setRacer = (r: Racer) => {
      if (model) {
        scene.remove(model.root);
        model.dispose();
      }
      model = buildKartModel({ color: r.color, accent: r.accent, helmet: r.helmet, suit: r.suit, design: r.design, number: r.number });
      model.root.scale.setScalar(r.design === 'voltstreak' ? 0.8 : 1.0);
      scene.add(model.root);
    };
    setRacer(racer);
    api.current = { setRacer };

    const resize = () => {
      const w = el.clientWidth || 300;
      const h = el.clientHeight || 300;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (model) {
        model.root.rotation.y = (t / 1000) * 0.7 + 0.6;
        for (const w of model.wheels) w.rotation.x = t / 1000 * 4;
        model.lift.position.y = Math.sin(t / 380) * 0.03;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (model) model.dispose();
      disc.geometry.dispose();
      (disc.material as THREE.Material).dispose();
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (canvas.parentNode === el) el.removeChild(canvas);
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.setRacer(racer);
  }, [racer]);

  return <div ref={ref} className="h-full w-full" />;
}

function Bars({ value, color, label }: { value: number; color: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[62px] text-[10px] font-black uppercase tracking-widest text-white/55">{label}</span>
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-2.5 flex-1 rounded-sm" style={{ background: i <= value ? color : 'rgba(255,255,255,0.12)', boxShadow: i <= value ? `0 0 8px ${color}66` : 'none' }} />
        ))}
      </div>
      <span className="w-4 text-right text-[10px] font-black text-white/45">{value}</span>
    </div>
  );
}

function MiniTrack({ d, active }: { d: string; active?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full">
      <path d={d} fill="none" stroke="rgba(0,0,0,0.65)" strokeWidth="9" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={active ? '#ffe066' : '#c9d2e6'} strokeWidth="5.5" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="#3a4260" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

function trackPath(def: TrackDef): string {
  const tr = buildTrack(def);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < tr.N; i++) {
    minX = Math.min(minX, tr.px[i]);
    maxX = Math.max(maxX, tr.px[i]);
    minZ = Math.min(minZ, tr.pz[i]);
    maxZ = Math.max(maxZ, tr.pz[i]);
  }
  const s = 84 / Math.max(maxX - minX, maxZ - minZ);
  const ox = (100 - (maxX - minX) * s) / 2;
  const oz = (100 - (maxZ - minZ) * s) / 2;
  let d = '';
  for (let i = 0; i < tr.N; i += 6) {
    d += `${i === 0 ? 'M' : 'L'}${((tr.px[i] - minX) * s + ox).toFixed(1)},${((tr.pz[i] - minZ) * s + oz).toFixed(1)} `;
  }
  return d + 'Z';
}

export function SetupScreen({
  mode,
  initial,
  onStart,
  onBack,
}: {
  mode: 'gp' | 'quick';
  initial: Selection;
  onStart: (s: Selection) => void;
  onBack: () => void;
}) {
  const [racerId, setRacerId] = useState(initial.racerId);
  const [cc, setCc] = useState<CC>(initial.cc);
  const [trackId, setTrackId] = useState(initial.trackId);
  const racer = getRacer(racerId);
  const save = useMemo(() => loadSave(), []);
  const paths = useMemo(() => Object.fromEntries(TRACKS.map((t) => [t.id, trackPath(t)])), []);

  const ccs: { v: CC; label: string; sub: string }[] = [
    { v: 50, label: '50cc', sub: 'Rookie' },
    { v: 100, label: '100cc', sub: 'Pro' },
    { v: 150, label: '150cc', sub: 'Maniac' },
  ];

  return (
    <div className="absolute inset-0 overflow-y-auto bg-[radial-gradient(ellipse_at_20%_0%,#1d2a6b_0%,#0b0e24_45%,#160a2e_100%)] text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'repeating-linear-gradient(115deg, transparent 0 46px, #fff 46px 92px)' }} />
      <div className="relative mx-auto flex min-h-full max-w-[1400px] flex-col gap-3 p-3 sm:p-5">
        {/* header */}
        <div className="flex items-center justify-between gap-3">
          <button onClick={() => { audio.sfx('ui'); onBack(); }} className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 font-display text-sm hover:bg-white/20 active:scale-95">
            ◀ BACK
          </button>
          <div className="text-center">
            <div className="text-[10px] font-black uppercase tracking-[0.4em] text-cyan-300/80">{mode === 'gp' ? 'grand prix · 4 races' : 'quick race'}</div>
            <div className="font-display text-2xl sm:text-4xl" style={{ textShadow: '0 4px 0 rgba(0,0,0,0.5)' }}>
              {mode === 'gp' ? '🏆 PICK YOUR DRIVER' : '🏁 SELECT & RACE'}
            </div>
          </div>
          <div className="w-[92px]" />
        </div>

        <div className="grid flex-1 gap-3 lg:grid-cols-[268px_minmax(0,1fr)_336px]">
          {/* ---------- roster ---------- */}
          <div className="rounded-2xl border border-white/10 bg-black/35 p-3 backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/55">Roster</span>
              <span className="text-[10px] font-black text-white/40">{ROSTER.length}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-2">
              {ROSTER.map((r) => {
                const on = racerId === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => { audio.sfx('ui'); setRacerId(r.id); }}
                    className={`group flex flex-col items-center gap-0.5 rounded-xl border-2 px-1 py-1.5 transition hover:-translate-y-0.5 ${on ? 'border-yellow-300 bg-yellow-300/15 shadow-[0_0_18px_rgba(255,220,80,0.35)]' : 'border-white/10 bg-white/5 hover:border-white/40 hover:bg-white/10'}`}
                  >
                    <Avatar r={r} size={44} ring={false} />
                    <span className={`text-[11px] font-black tracking-wide ${on ? 'text-yellow-200' : 'text-white/85'}`}>{r.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ---------- hero + preview ---------- */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-white/10 to-white/[0.02]">
              <div className="absolute left-3 top-3 z-10 flex items-center gap-3">
                <Avatar r={racer} size={76} />
                <div>
                  <div className="font-display text-3xl leading-none" style={{ color: hex(racer.color), textShadow: '0 3px 0 rgba(0,0,0,0.6)' }}>
                    {racer.name}
                  </div>
                  <div className="text-xs font-bold uppercase tracking-widest text-white/60">{racer.full}</div>
                  <div className="mt-0.5 inline-block rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-cyan-200">{racer.tagline}</div>
                </div>
              </div>
              <div className="absolute right-3 top-3 z-10 text-right">
                <div className="text-[10px] font-black uppercase tracking-[0.3em] text-white/50">Ride</div>
                <div className="font-display text-lg text-white" style={{ textShadow: '0 2px 0 rgba(0,0,0,0.6)' }}>🏎 {racer.ride}</div>
                <div className="text-[10px] font-black text-white/45">#{String(racer.number).padStart(2, '0')}</div>
              </div>
              <div className="h-[300px] pt-6 sm:h-[340px]">
                <KartPreview racer={racer} />
              </div>
              <div className="border-t border-white/10 bg-black/35 px-4 py-3">
                <p className="font-display text-sm text-yellow-200" style={{ textShadow: '0 2px 0 rgba(0,0,0,0.5)' }}>“{racer.quote}”</p>
                <p className="mt-1 text-xs leading-snug text-white/65">{racer.vibe}</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/35 p-3">
                <div className="mb-2 text-[10px] font-black uppercase tracking-[0.3em] text-white/55">Stats</div>
                <div className="space-y-1.5">
                  <Bars value={racer.speed} color="#ff6b5e" label="Speed" />
                  <Bars value={racer.accel} color="#ffd23f" label="Accel" />
                  <Bars value={racer.handling} color="#5ee0ff" label="Handling" />
                  <Bars value={racer.weight} color="#a78bfa" label="Weight" />
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/35 p-3">
                <div className="mb-2 text-[10px] font-black uppercase tracking-[0.3em] text-white/55">Engine class</div>
                <div className="grid grid-cols-3 gap-2">
                  {ccs.map((c) => (
                    <button
                      key={c.v}
                      onClick={() => { audio.sfx('ui'); setCc(c.v); }}
                      className={`rounded-xl border-2 px-1 py-2 text-center transition ${cc === c.v ? 'border-yellow-300 bg-yellow-300/20' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
                    >
                      <div className="font-display text-lg leading-none">{c.label}</div>
                      <div className="mt-0.5 text-[10px] text-white/60">{c.sub}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-2 text-[11px] leading-snug text-white/55">
                  {cc === 50 ? 'Forgiving top speed, rivals ease off.' : cc === 100 ? 'The balanced, competitive class.' : 'Everything is faster. Including the consequences.'}
                </div>
              </div>
            </div>
          </div>

          {/* ---------- tracks + start ---------- */}
          <div className="flex flex-col gap-3">
            <div className="flex-1 rounded-2xl border border-white/10 bg-black/35 p-3">
              <div className="mb-2 text-[10px] font-black uppercase tracking-[0.3em] text-white/55">
                {mode === 'gp' ? 'Cup schedule' : 'Choose a circuit'}
              </div>
              <div className="flex flex-col gap-2">
                {TRACKS.map((t, i) => {
                  const active = mode === 'quick' && trackId === t.id;
                  const best = save.bestLap[t.id];
                  return (
                    <button
                      key={t.id}
                      disabled={mode === 'gp'}
                      onClick={() => { audio.sfx('ui'); setTrackId(t.id); }}
                      className={`flex items-center gap-2.5 rounded-xl border-2 p-2 text-left transition ${active ? 'border-yellow-300 bg-yellow-300/15' : 'border-white/10 bg-white/5'} ${mode === 'quick' ? 'hover:border-white/40 hover:bg-white/10' : 'cursor-default'}`}
                    >
                      <div className="h-14 w-14 shrink-0 rounded-lg bg-slate-950/70 p-1">
                        <MiniTrack d={paths[t.id]} active={active || mode === 'gp'} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-display text-sm">
                          {mode === 'gp' && <span className="mr-1 text-white/50">{i + 1}.</span>}
                          {t.emoji} {t.name}
                        </div>
                        <div className="truncate text-[11px] text-white/60">{t.subtitle}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/70">
                          <span className="tracking-widest text-yellow-300">
                            {'★'.repeat(t.difficulty)}
                            <span className="text-white/20">{'★'.repeat(3 - t.difficulty)}</span>
                          </span>
                          <span>{t.laps} laps</span>
                          {best !== undefined && <span className="text-lime-300">best {formatTime(best)}</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => { audio.sfx('select'); onStart({ racerId, cc, trackId }); }}
              className="rounded-2xl border-b-4 border-green-900 bg-gradient-to-b from-lime-300 to-green-500 py-4 font-display text-2xl text-slate-900 transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-1 active:border-b-0 sm:text-3xl"
            >
              START RACE ▶
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
