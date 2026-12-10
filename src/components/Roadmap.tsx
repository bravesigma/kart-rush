import { useMemo, useState } from 'react';
import { BOLT_ASSET_NOTES, METRICS, PHASES, RULES, SPRINT, TRACK_BIBLE, VISION, type RoadStatus } from '../game/roadmap.dll';

const STATUS: Record<RoadStatus, { icon: string; label: string; cls: string }> = {
  done: { icon: '✅', label: 'Shipped', cls: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/40' },
  now: { icon: '🔨', label: 'In progress', cls: 'bg-amber-400/15 text-amber-300 border-amber-400/40' },
  next: { icon: '🎯', label: 'Next up', cls: 'bg-sky-400/15 text-sky-300 border-sky-400/40' },
  later: { icon: '🗓', label: 'Planned', cls: 'bg-violet-400/15 text-violet-300 border-violet-400/40' },
  dream: { icon: '🌠', label: 'Moonshot', cls: 'bg-pink-400/15 text-pink-300 border-pink-400/40' },
};

type Filter = 'all' | RoadStatus;

export function Roadmap({ onClose, onGarage }: { onClose: () => void; onGarage: () => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string>('p1');

  const totals = useMemo(() => {
    const all = PHASES.flatMap((p) => p.items);
    const count = (s: RoadStatus) => all.filter((x) => x.s === s).length;
    return { all: all.length, done: count('done'), now: count('now'), next: count('next'), later: count('later'), dream: count('dream') };
  }, []);

  const pct = Math.round(((totals.done + totals.now * 0.5) / totals.all) * 100);

  return (
    <div className="absolute inset-0 z-50 overflow-y-auto bg-gradient-to-b from-[#080a1c] via-[#10143a] to-[#1a0f3a] text-white">
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-5 sm:px-6">
        {/* header */}
        <div className="flex items-center justify-between gap-3">
          <button onClick={onClose} className="rounded-xl bg-white/10 px-4 py-2 font-display text-sm hover:bg-white/20 active:scale-95">
            ◀ BACK
          </button>
          <button onClick={onGarage} className="rounded-xl bg-gradient-to-r from-yellow-400 to-orange-500 px-4 py-2 font-display text-sm text-slate-900 hover:brightness-110 active:scale-95">
            🏎 SEE THE BOLT MODEL
          </button>
        </div>

        <div className="mt-6 text-center">
          <div className="text-xs font-bold uppercase tracking-[0.4em] text-cyan-300/80">product roadmap</div>
          <h1 className="font-display text-4xl sm:text-6xl" style={{ textShadow: '0 5px 0 rgba(0,0,0,0.45)' }}>
            The Road to <span className="bg-gradient-to-r from-yellow-300 via-orange-400 to-pink-500 bg-clip-text text-transparent">Peak Kart Rush</span>
          </h1>
          <p className="mx-auto mt-3 max-w-3xl text-sm leading-relaxed text-white/75 sm:text-base">{VISION}</p>
        </div>

        {/* overall progress */}
        <div className="mt-6 rounded-3xl border border-white/10 bg-white/5 p-4 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-display text-lg">Overall progress · {pct}%</span>
            <span className="text-white/60">
              {totals.done} shipped · {totals.now} in progress · {totals.next} next · {totals.later} planned · {totals.dream} moonshots
            </span>
          </div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-black/40">
            <div className="bg-emerald-400" style={{ width: `${(totals.done / totals.all) * 100}%` }} />
            <div className="bg-amber-400" style={{ width: `${(totals.now / totals.all) * 100}%` }} />
            <div className="bg-sky-400/80" style={{ width: `${(totals.next / totals.all) * 100}%` }} />
            <div className="bg-violet-400/60" style={{ width: `${(totals.later / totals.all) * 100}%` }} />
          </div>
          {/* timeline strip */}
          <div className="mt-4 flex gap-1 overflow-x-auto pb-1">
            {PHASES.map((p) => {
              const d = p.items.filter((x) => x.s === 'done').length;
              return (
                <button
                  key={p.id}
                  onClick={() => setOpen(p.id)}
                  className={`min-w-[96px] flex-1 rounded-xl border px-2 py-2 text-left transition hover:-translate-y-0.5 ${open === p.id ? 'border-white/70 bg-white/15' : 'border-white/10 bg-white/5'}`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-widest" style={{ color: p.color }}>
                    {p.version}
                  </div>
                  <div className="truncate text-xs font-bold">
                    {p.icon} {p.codename}
                  </div>
                  <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/40">
                    <div className="h-full" style={{ width: `${(d / p.items.length) * 100}%`, background: p.color }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* dopamine rules */}
        <h2 className="mt-8 font-display text-2xl">🧠 Dopamine design rules</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {RULES.map((r, n) => (
            <div key={r.t} className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="font-display text-2xl text-yellow-300">{n + 1}</div>
              <div>
                <div className="text-sm font-bold">{r.t}</div>
                <div className="text-xs text-white/65">{r.d}</div>
              </div>
            </div>
          ))}
        </div>

        {/* phases */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">🗺 Phases</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'done', 'now', 'next', 'later', 'dream'] as Filter[]).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${filter === f ? 'border-white bg-white text-slate-900' : 'border-white/20 bg-white/5 text-white/80 hover:bg-white/10'}`}
              >
                {f === 'all' ? 'All' : `${STATUS[f].icon} ${STATUS[f].label}`}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-4 space-y-3 border-l-2 border-white/10 pl-4 sm:pl-6">
          {PHASES.map((p) => {
            const items = p.items.filter((x) => filter === 'all' || x.s === filter);
            if (items.length === 0) return null;
            const d = p.items.filter((x) => x.s === 'done').length;
            const isOpen = open === p.id;
            return (
              <div key={p.id} className="relative">
                <div className="absolute -left-[25px] top-4 h-3.5 w-3.5 rounded-full border-2 border-slate-900 sm:-left-[33px]" style={{ background: p.color, boxShadow: `0 0 12px ${p.color}` }} />
                <button
                  onClick={() => setOpen(isOpen ? '' : p.id)}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition hover:bg-white/10"
                  style={isOpen ? { borderColor: p.color + '99' } : undefined}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-2xl">{p.icon}</span>
                    <span className="rounded-md px-2 py-0.5 text-[11px] font-black uppercase tracking-widest text-slate-900" style={{ background: p.color }}>
                      {p.version}
                    </span>
                    <span className="font-display text-xl">{p.codename}</span>
                    <span className="ml-auto text-xs text-white/60">
                      {d}/{p.items.length} shipped
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-white/80">{p.goal}</div>
                  <div className="mt-1 text-xs italic text-white/55">“{p.feel}”</div>
                </button>
                {isOpen && (
                  <div className="mt-2 space-y-2" style={{ animation: 'riseIn 0.25s ease-out' }}>
                    {items.map((it) => (
                      <div key={it.t} className={`flex gap-3 rounded-xl border p-3 ${STATUS[it.s].cls}`}>
                        <div className="text-xl leading-none">{STATUS[it.s].icon}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">{it.t}</span>
                            <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">{STATUS[it.s].label}</span>
                          </div>
                          <div className="text-xs text-white/70">{it.d}</div>
                          {it.tags.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {it.tags.map((t) => (
                                <span key={t} className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] font-semibold text-white/60">
                                  #{t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    <div className="rounded-xl border border-dashed border-white/20 bg-black/20 p-3">
                      <div className="text-[11px] font-bold uppercase tracking-widest text-white/50">Exit criteria</div>
                      <ul className="mt-1 space-y-0.5 text-xs text-white/75">
                        {p.exit.map((e) => (
                          <li key={e}>☐ {e}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* sprint */}
        <h2 className="mt-10 font-display text-2xl">⚡ Next 10 tasks</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {SPRINT.map((s) => (
            <div key={s.n} className="flex gap-3 rounded-2xl border border-sky-400/30 bg-sky-400/10 p-3">
              <div className="font-display text-2xl text-sky-300">{s.n}</div>
              <div>
                <div className="text-sm font-bold">{s.t}</div>
                <div className="text-xs text-white/65">{s.why}</div>
              </div>
            </div>
          ))}
        </div>

        {/* bible + metrics */}
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl">📖 Track Design Bible</h2>
            <p className="text-xs text-white/55">Every new track must tick all of these before it ships.</p>
            <ul className="mt-3 space-y-1.5">
              {TRACK_BIBLE.map((t) => (
                <li key={t} className="flex gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs text-white/80">
                  <span className="text-emerald-300">☐</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-2xl">📊 Success metrics</h2>
            <div className="mt-3 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
              {METRICS.map((m) => (
                <div key={m.k} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                  <span className="font-bold">{m.k}</span>
                  <span className="text-right text-white/65">{m.v}</span>
                </div>
              ))}
            </div>
            <h2 className="mt-6 font-display text-2xl">🏎 Hero asset #1: Bolt</h2>
            <ul className="mt-3 space-y-1.5">
              {BOLT_ASSET_NOTES.map((t) => (
                <li key={t} className="flex gap-2 rounded-xl bg-yellow-300/10 px-3 py-2 text-xs text-yellow-100/90">
                  <span>⚡</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
