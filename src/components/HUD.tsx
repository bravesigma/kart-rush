import { registerDll } from '../game/registry.dll';
import { ITEM_INFO } from '../game/items.dll';
import { formatTime } from '../game/save.dll';
import { ordinal } from '../game/mathx.dll';
import type { HudState, Toast } from '../game/renderer.dll';
import type { Race } from '../game/race.dll';
import { Minimap } from './Minimap';

registerDll({
  name: 'hud.dll',
  version: '3.0.0',
  description: 'Broadcast-style race HUD: position ladder with gaps, needle speedo, lap pips, item slot, event chips.',
  layer: 'ui',
  sizeKB: 19,
  exports: ['HUD'],
  stats: () => 'React overlay @ ~15 Hz',
});

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const DRIFT_COLORS = ['#ffffff', '#4aa8ff', '#ffa030', '#d050ff'];

export interface ToastItem extends Toast {
  id: number;
}
export interface TickerItem {
  id: number;
  text: string;
}

/* ------------------------------------------------------------------ */
/*  Needle speedometer                                                 */
/* ------------------------------------------------------------------ */
function Speedo({ hud }: { hud: HudState }) {
  const MAX = 260;
  const value = Math.min(MAX, hud.speed);
  const A0 = -220;
  const A1 = 40;
  const angle = A0 + (value / MAX) * (A1 - A0);
  const hot = hud.boosting || hud.aura;
  const ticks = [];
  for (let i = 0; i <= 20; i++) {
    const a = ((A0 + (i / 20) * (A1 - A0)) * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = major ? 62 : 68;
    const r2 = 74;
    ticks.push(
      <line
        key={i}
        x1={80 + Math.cos(a) * r1}
        y1={80 + Math.sin(a) * r1}
        x2={80 + Math.cos(a) * r2}
        y2={80 + Math.sin(a) * r2}
        stroke={major ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.4)'}
        strokeWidth={major ? 3 : 1.5}
      />,
    );
  }
  const arc = (() => {
    const a0 = (A0 * Math.PI) / 180;
    const a1 = (angle * Math.PI) / 180;
    const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
    return `M ${80 + Math.cos(a0) * 74} ${80 + Math.sin(a0) * 74} A 74 74 0 ${large} 1 ${80 + Math.cos(a1) * 74} ${80 + Math.sin(a1) * 74}`;
  })();
  return (
    <div className="relative h-[168px] w-[168px]">
      <svg viewBox="0 0 160 160" className="h-full w-full">
        <circle cx="80" cy="80" r="78" fill="rgba(6,8,20,0.72)" stroke="rgba(255,255,255,0.18)" strokeWidth="2" />
        <circle cx="80" cy="80" r="70" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="8" />
        <path d="M 8 80 A 72 72 0 0 1 152 80" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" strokeLinecap="round" />
        <path d={arc} fill="none" stroke={hot ? '#ffe14d' : hud.offroad ? '#ff8a3d' : '#3ee0ff'} strokeWidth="8" strokeLinecap="round" />
        {ticks}
        <g transform={`rotate(${angle} 80 80)`}>
          <path d="M 80 22 L 85 78 L 75 78 Z" fill={hot ? '#ffe14d' : '#ff4d4d'} stroke="rgba(0,0,0,0.5)" strokeWidth="1.5" />
        </g>
        <circle cx="80" cy="80" r="9" fill="#0b0e1c" stroke="rgba(255,255,255,0.5)" strokeWidth="2" />
        <circle cx="80" cy="80" r="3" fill="#ffe14d" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-[54px] text-center">
        <div className={`font-display text-[38px] leading-none tabular-nums ${hot ? 'text-yellow-300' : 'text-white'}`} style={{ textShadow: '0 3px 0 rgba(0,0,0,0.6)' }}>
          {hud.speed}
        </div>
        <div className="text-[9px] font-bold uppercase tracking-[0.3em] text-white/60">km/h</div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-[10px] font-bold uppercase tracking-[0.25em] text-white/45">
        {hud.aura ? 'aura' : hud.boosting ? 'boost' : hud.offroad ? 'offroad' : hud.drifting ? 'drifting' : 'throttle'}
      </div>
      {/* drift charge pips */}
      <div className="pointer-events-none absolute -bottom-1 left-1/2 flex w-[120px] -translate-x-1/2 gap-1">
        {[1, 2, 3].map((lvl) => (
          <div
            key={lvl}
            className="h-2 flex-1 rounded-full border border-black/50"
            style={{
              background: hud.drifting && hud.driftLevel >= lvl ? DRIFT_COLORS[lvl] : 'rgba(0,0,0,0.5)',
              boxShadow: hud.drifting && hud.driftLevel >= lvl ? `0 0 10px ${DRIFT_COLORS[lvl]}` : 'none',
            }}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function HUD({
  hud,
  toasts,
  getRace,
  muted,
  ticker,
  bigMap,
  onToggleMap,
  flash,
}: {
  hud: HudState;
  toasts: ToastItem[];
  getRace: () => Race | null;
  muted: boolean;
  ticker: TickerItem[];
  bigMap: boolean;
  onToggleMap: () => void;
  flash: boolean;
}) {
  const race = getRace();
  const place = hud.rank + 1;
  const placeColor = place === 1 ? '#ffd23f' : place === 2 ? '#dfe6f2' : place === 3 ? '#ff9f5a' : '#ffffff';
  const itemInfo = hud.item ? ITEM_INFO[hud.item] : null;
  const rollInfo = hud.rolling ? ITEM_INFO[hud.rolling] : null;

  // gap to leader + gap to car ahead, in seconds (rough: distance / pace)
  const spacing = race ? race.track.spacing : 2.5;
  const pace = Math.max(28, hud.speed / 3.2);
  // a finished kart's progress keeps growing (it parades around), so use the
  // moment it actually crossed the line when working out time gaps.
  const prog = (id: number) => {
    const k = race?.karts.find((x) => x.id === id);
    if (!k) return 0;
    return k.finished ? k.finishProgress : k.progress;
  };
  const gaps = hud.standings.map((s, i) => {
    if (i === 0) return { ...s, gap: 0, ahead: 0 };
    const leadId = hud.standings[0]?.id;
    const aheadId = hud.standings[i - 1]?.id;
    const gap = Math.max(0, ((prog(leadId) - prog(s.id)) * spacing) / pace);
    const aheadGap = Math.max(0, ((prog(aheadId) - prog(s.id)) * spacing) / pace);
    return { ...s, gap, ahead: aheadGap };
  });

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden text-white">
      {/* ---------- screen FX ---------- */}
      {flash && <div className="absolute inset-0 bg-white/80" style={{ animation: 'flashOut 0.18s ease-out forwards' }} />}
      {hud.boosting && (
        <div
          className="absolute inset-0 opacity-70"
          style={{
            background: 'repeating-conic-gradient(from 0deg at 50% 52%, rgba(255,255,255,0) 0deg 5deg, rgba(255,255,255,0.3) 5.5deg 6deg)',
            maskImage: 'radial-gradient(circle at 50% 52%, transparent 26%, black 74%)',
            WebkitMaskImage: 'radial-gradient(circle at 50% 52%, transparent 26%, black 74%)',
            animation: 'speedlines 0.25s linear infinite',
          }}
        />
      )}
      {hud.aura && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 120px 20px rgba(255,255,255,0.35)', animation: 'rainbow 1.2s linear infinite' }} />}
      {hud.damage > 0.01 && (
        <div className="absolute inset-0" style={{ boxShadow: `inset 0 0 140px 20px rgba(255,40,40,${(hud.damage * 0.7).toFixed(3)})`, background: `rgba(255,30,30,${(hud.damage * 0.12).toFixed(3)})` }} />
      )}
      {hud.spun && <div className="absolute inset-0 bg-red-500/20" />}
      {hud.shocked && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 160px 10px rgba(80,220,255,0.5)' }} />}
      {hud.offroad && !hud.boosting && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 90px 0 rgba(120,80,30,0.35)' }} />}
      {hud.inked && (
        <div
          className="absolute inset-0"
          style={{
            animation: 'inkIn 0.35s ease-out',
            filter: 'blur(5px)',
            background:
              'radial-gradient(ellipse 26% 22% at 20% 30%, rgba(22,10,56,0.96) 0 48%, transparent 72%), radial-gradient(ellipse 20% 30% at 78% 24%, rgba(22,10,56,0.95) 0 48%, transparent 72%), radial-gradient(ellipse 30% 20% at 50% 62%, rgba(22,10,56,0.92) 0 48%, transparent 72%), radial-gradient(ellipse 18% 18% at 14% 74%, rgba(22,10,56,0.95) 0 48%, transparent 72%), radial-gradient(ellipse 20% 26% at 86% 72%, rgba(22,10,56,0.95) 0 48%, transparent 72%)',
          }}
        />
      )}
      {hud.frozen && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 150px 30px rgba(150,230,255,0.75)', background: 'rgba(170,230,255,0.15)' }} />}
      {hud.mega && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 100px 8px rgba(120,230,70,0.35)' }} />}
      {hud.ghost && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 120px 10px rgba(190,170,255,0.4)' }} />}
      {hud.events.some((e) => e.text.includes('LIGHTS OUT')) && (
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 62%, rgba(0,0,0,0) 0 16%, rgba(2,2,8,0.72) 34%, rgba(0,0,0,0.94) 70%)', animation: 'inkIn 0.6s ease-out' }} />
      )}
      {hud.events.some((e) => e.text.includes('DENSE FOG')) && <div className="absolute inset-0" style={{ background: 'rgba(214,222,232,0.42)' }} />}
      {hud.wet && !flash && <div className="absolute inset-0 bg-slate-900/10" />}

      {/* ---------- top-left: item + power-ups ---------- */}
      <div className="absolute left-3 top-3 flex items-start gap-2 sm:left-5 sm:top-5">
        <div
          className="relative flex h-[92px] w-[92px] items-center justify-center rounded-2xl border-[3px] bg-gradient-to-br from-slate-800/85 to-slate-950/90 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-sm sm:h-[104px] sm:w-[104px]"
          style={itemInfo ? { borderColor: itemInfo.color, boxShadow: `0 0 26px ${itemInfo.color}77, 0 10px 30px rgba(0,0,0,0.55)` } : { borderColor: 'rgba(255,255,255,0.35)' }}
        >
          <div className="absolute inset-1 rounded-xl border border-white/10" />
          {rollInfo && <span className="text-[56px] blur-[0.5px]" style={{ animation: 'wiggle 0.14s linear infinite' }}>{rollInfo.emoji}</span>}
          {!rollInfo && itemInfo && (
            <>
              <span className="text-[56px] drop-shadow-lg" style={{ animation: 'pulseItem 0.9s ease-in-out infinite' }}>{itemInfo.emoji}</span>
              {hud.itemCount > 1 && (
                <span className="absolute -bottom-2 -right-2 rounded-full bg-orange-500 px-2 py-0.5 font-display text-sm shadow">×{hud.itemCount}</span>
              )}
            </>
          )}
          {!rollInfo && !itemInfo && <span className="text-4xl opacity-25">❔</span>}
          <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 rounded bg-black/70 px-2 text-[9px] font-black tracking-widest text-white/70">E</div>
        </div>
        <div className="mt-1 hidden flex-col gap-1 sm:flex">
          <div className="rounded-lg border border-white/10 bg-black/50 px-2 py-1 text-[11px] font-black uppercase tracking-widest text-white/85 backdrop-blur-sm">
            {itemInfo ? itemInfo.name : rollInfo ? 'Rolling…' : 'No item'}
          </div>
          {itemInfo && <div className="max-w-[150px] rounded-lg bg-black/35 px-2 py-1 text-[11px] leading-tight text-white/70 backdrop-blur-sm">{itemInfo.blurb}</div>}
        </div>
      </div>

      {/* ---------- power-up chips ---------- */}
      {hud.effects.length > 0 && (
        <div className="absolute left-3 top-[7.4rem] flex flex-col gap-1 sm:left-5 sm:top-[8.6rem]">
          {hud.effects.map((e) => (
            <div key={e.label} className="flex w-[124px] items-center gap-2 rounded-full border border-white/15 bg-black/55 px-2 py-0.5 backdrop-blur-sm">
              <span className="text-lg leading-none">{e.emoji}</span>
              <div className="flex-1">
                <div className="text-[9px] font-black uppercase tracking-widest text-white/85">{e.label}</div>
                <div className="h-1 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-lime-300" style={{ width: `${Math.min(100, (e.t / e.max) * 100)}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------- top-center: lap strip ---------- */}
      <div className="absolute left-1/2 top-3 -translate-x-1/2 sm:top-5">
        <div className="flex items-stretch gap-3 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-1.5 shadow-xl backdrop-blur-sm">
          <div className="flex flex-col items-center justify-center">
            <div className="text-[9px] font-black uppercase tracking-[0.3em] text-white/55">Lap</div>
            <div className="flex items-baseline gap-1">
              <span className="font-display text-3xl leading-none">{hud.lap}</span>
              <span className="font-display text-lg leading-none text-white/50">/{hud.laps}</span>
            </div>
            <div className="mt-0.5 flex gap-1">
              {Array.from({ length: hud.laps }).map((_, i) => (
                <span key={i} className={`h-1.5 w-5 rounded-full ${i < hud.lap ? 'bg-yellow-300' : 'bg-white/20'}`} />
              ))}
            </div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="flex flex-col items-center justify-center">
            <div className="text-[9px] font-black uppercase tracking-[0.3em] text-white/55">Race</div>
            <div className="font-display text-2xl leading-none tabular-nums">{formatTime(hud.time)}</div>
          </div>
          <div className="w-px bg-white/15" />
          <div className="flex flex-col items-center justify-center">
            <div className="text-[9px] font-black uppercase tracking-[0.3em] text-white/55">This lap</div>
            <div className="font-display text-2xl leading-none tabular-nums text-cyan-200">{formatTime(hud.lapTime)}</div>
          </div>
        </div>
        {hud.drafting || hud.draft > 0.02 ? (
          <div className="mx-auto mt-1.5 w-[220px]">
            <div className="mb-0.5 text-center text-[9px] font-black uppercase tracking-[0.3em] text-sky-200">{hud.drafting ? '⚡ slipstream' : 'slipstream'}</div>
            <div className="h-1.5 overflow-hidden rounded-full bg-black/50">
              <div className="h-full rounded-full bg-gradient-to-r from-sky-300 to-white" style={{ width: `${hud.draft * 100}%` }} />
            </div>
          </div>
        ) : null}
      </div>

      {/* ---------- track events ---------- */}
      {hud.events.length > 0 && (
        <div className="absolute left-1/2 top-[6.6rem] flex -translate-x-1/2 flex-col gap-1 sm:top-[7.6rem]">
          {hud.events.map((e) => (
            <div key={e.text} className="flex items-center gap-2 rounded-lg border border-yellow-300/60 bg-slate-950/75 px-3 py-1 shadow-lg backdrop-blur-sm" style={{ animation: 'riseIn 0.3s ease-out' }}>
              <span className="text-xl">{e.icon}</span>
              <div className="min-w-[120px]">
                <div className="font-display text-[13px] text-yellow-200">{e.text}</div>
                <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-yellow-300" style={{ width: `${Math.max(0, Math.min(100, (e.t / e.dur) * 100))}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------- top-right: map + timing tower ---------- */}
      <div className="absolute right-3 top-3 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        <div className="pointer-events-auto cursor-pointer" onClick={onToggleMap} title="Click or press Tab to resize the map">
          <Minimap getRace={getRace} size={bigMap ? 300 : 156} />
        </div>
        <div className={`${bigMap ? '!hidden' : 'hidden'} w-[190px] overflow-hidden rounded-xl border border-white/15 bg-slate-950/70 shadow-xl backdrop-blur-sm md:block`}>
          <div className="flex items-center justify-between bg-white/10 px-2 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-white/60">
            <span>Timing</span>
            <span>{hud.total} karts</span>
          </div>
          <div className="flex flex-col">
            {gaps.map((s, i) => (
              <div
                key={s.id}
                className={`flex items-center gap-1.5 px-1.5 py-[3px] text-[12px] font-bold ${s.isPlayer ? 'bg-yellow-300 text-slate-900' : 'text-white/90'}`}
              >
                <span className="w-4 text-right tabular-nums opacity-70">{i + 1}</span>
                <span className="h-2.5 w-2.5 rounded-full border border-black/40" style={{ background: hex(s.color) }} />
                <span className="flex-1 truncate">{s.name}</span>
                <span className={`tabular-nums text-[11px] ${s.isPlayer ? 'text-slate-800' : i === 0 ? 'text-lime-300' : 'text-white/55'}`}>
                  {i === 0 ? 'LEAD' : `+${s.gap.toFixed(1)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- bottom-left: speedo ---------- */}
      <div className="absolute bottom-3 left-3 sm:bottom-5 sm:left-5">
        <Speedo hud={hud} />
      </div>

      {/* ---------- bottom-right: position ---------- */}
      <div className="absolute bottom-2 right-3 text-right sm:bottom-4 sm:right-6">
        <div className="font-display leading-[0.8]" style={{ color: placeColor, textShadow: '0 6px 0 rgba(0,0,0,0.55), 0 0 34px rgba(0,0,0,0.5)' }}>
          <span className="text-[96px] sm:text-[124px]">{place}</span>
          <span className="text-3xl sm:text-4xl">{ordinal(place).replace(String(place), '')}</span>
        </div>
        <div className="-mt-1 flex items-center justify-end gap-2 pr-1">
          <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/60">of {hud.total}</span>
          {hud.rank > 0 && gaps[hud.rank] && (
            <span className="rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-bold tabular-nums text-white/80">
              {(gaps[hud.rank]?.ahead ?? 0).toFixed(1)}s to P{hud.rank}
            </span>
          )}
        </div>
      </div>

      {/* ---------- center overlays ---------- */}
      {hud.countdown !== null && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div
            key={hud.countdown}
            className="font-display text-[170px] leading-none sm:text-[230px]"
            style={{
              color: hud.countdown === 0 ? '#5dff7a' : hud.countdown === 1 ? '#ffd23f' : '#ff5a5a',
              textShadow: '0 8px 0 rgba(0,0,0,0.5), 0 0 70px currentColor',
              animation: 'pop 1s ease-out forwards',
            }}
          >
            {hud.countdown === 0 ? 'GO!' : hud.countdown}
          </div>
        </div>
      )}
      {hud.phase === 'countdown' && (
        <div className="absolute inset-x-0 top-[64%] flex justify-center">
          <div className="rounded-full bg-black/60 px-4 py-1.5 text-xs font-bold text-white/90 backdrop-blur-sm">
            Hold <span className="rounded bg-white/25 px-1.5">↑</span> as the lights hit <span className="text-yellow-300">1</span> for a ROCKET START
          </div>
        </div>
      )}
      {hud.wrongWay && (
        <div className="absolute inset-x-0 top-[28%] flex justify-center">
          <div className="rounded-xl border-4 border-red-300 bg-red-600/90 px-8 py-2 font-display text-4xl tracking-wider shadow-2xl" style={{ animation: 'blink 0.5s steps(2) infinite' }}>
            ⚠ WRONG WAY ⚠
          </div>
        </div>
      )}
      {hud.events.some((e) => e.text.includes('REVERSED')) && (
        <div className="absolute left-1/2 top-[42%] -translate-x-1/2 rounded-full border-2 border-white/60 bg-fuchsia-600/80 px-5 py-1.5 font-display text-xl text-white" style={{ animation: 'blink 0.7s steps(2) infinite' }}>
          🔁 CONTROLS REVERSED
        </div>
      )}

      {/* ---------- toasts ---------- */}
      <div className="absolute inset-x-0 top-[34%] flex flex-col items-center gap-1.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`font-display tracking-wide ${t.kind === 'good' ? 'text-lime-300' : t.kind === 'bad' ? 'text-red-400' : t.kind === 'warn' ? 'text-yellow-300' : 'text-white'} text-3xl sm:text-4xl`}
            style={{ textShadow: '0 4px 0 rgba(0,0,0,0.55), 0 0 24px rgba(0,0,0,0.5)', animation: 'toastIn 1.7s ease-out forwards' }}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* ---------- commentary ---------- */}
      <div className="absolute inset-x-0 bottom-[2.1rem] flex flex-col items-center gap-1">
        {ticker.map((t) => (
          <div key={t.id} className="max-w-[80%] rounded-full border border-white/10 bg-black/55 px-4 py-1 text-[11px] font-semibold text-white/90 backdrop-blur-sm sm:text-xs" style={{ animation: 'tickerIn 4.4s ease-out forwards' }}>
            🎙 {t.text}
          </div>
        ))}
      </div>

      {/* ---------- footer hints ---------- */}
      <div className="absolute bottom-2 left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-full bg-black/40 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white/55 sm:flex">
        <span>{muted ? '🔇 M' : '🔊 M'}</span>
        <span>P pause</span>
        <span>F3 modules</span>
        <span className="text-white/40">{hud.fps} fps</span>
      </div>
    </div>
  );
}
