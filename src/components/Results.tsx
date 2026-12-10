import { registerDll } from '../game/registry.dll';
import { formatTime } from '../game/save.dll';
import { ordinal } from '../game/mathx.dll';
import { getTrackDef } from '../game/tracks.dll';
import { getRacer } from '../game/characters.dll';
import type { ResultData } from '../game/renderer.dll';
import { Avatar } from './Avatar';

registerDll({
  name: 'results.dll',
  version: '2.0.0',
  description: 'Podium screen: top-three ceremony, lap splits, Grand Prix points and style grade.',
  layer: 'ui',
  sizeKB: 9,
  exports: ['Results', 'GPInfo'],
  stats: () => 'ready for the ceremony',
});

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export interface GPInfo {
  raceNo: number;
  total: number;
  gained: Record<string, number>;
  totals: Record<string, number>;
  final: boolean;
}

const MEDAL = ['🥇', '🥈', '🥉'];
const GRADE_COLOR: Record<string, string> = { S: '#ffd23f', A: '#7dff6a', B: '#5ee0ff', C: '#c9b8ff', D: '#9aa3b5' };

function PodiumCard({ row, place, tall, quote }: { row: ResultData['standings'][number]; place: number; tall: boolean; quote?: string }) {
  const r = getRacer(row.racerId);
  const tone = place === 1 ? '#ffd23f' : place === 2 ? '#dfe6f2' : '#ff9f5a';
  return (
    <div
      className={`relative flex flex-col items-center rounded-2xl border-2 px-3 pb-3 pt-4 text-center transition-all ${tall ? 'z-10 scale-105' : ''}`}
      style={{
        borderColor: tone,
        background: `linear-gradient(180deg, ${hex(row.color)}33 0%, rgba(10,12,26,0.92) 60%)`,
        boxShadow: `0 0 30px ${tone}44, 0 14px 30px rgba(0,0,0,0.45)`,
        animation: `riseIn 0.45s ease-out ${place * 0.08}s both`,
      }}
    >
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-3xl drop-shadow-lg">{MEDAL[place - 1]}</div>
      <Avatar r={r} size={tall ? 92 : 74} />
      <div className="mt-1.5 font-display text-lg leading-none" style={{ color: tone, textShadow: '0 2px 0 rgba(0,0,0,0.6)' }}>
        {r.name}
      </div>
      <div className="text-[11px] font-bold uppercase tracking-widest text-white/55">{r.ride}</div>
      <div className="mt-1.5 font-display text-xl tabular-nums text-white">
        {row.finished ? formatTime(row.time) : 'DNF'}
      </div>
      {row.isPlayer && <div className="mt-1 rounded-full bg-yellow-300 px-2 py-0.5 text-[10px] font-black text-slate-900">YOU · {ordinal(place)}</div>}
      {quote && row.isPlayer && <div className="mt-1 text-[11px] italic text-white/60">“{quote}”</div>}
    </div>
  );
}

export function Results({
  result,
  gp,
  onNext,
  onRetry,
  onTrackSelect,
  onMenu,
}: {
  result: ResultData;
  gp: GPInfo | null;
  onNext: () => void;
  onRetry: () => void;
  onTrackSelect: () => void;
  onMenu: () => void;
}) {
  const def = getTrackDef(result.trackId);
  const place = result.playerRank + 1;
  const isFinal = !!(gp && gp.final);
  const rows = isFinal
    ? [...result.standings].sort((a, b) => (gp!.totals[b.racerId] ?? 0) - (gp!.totals[a.racerId] ?? 0))
    : result.standings;
  const playerOverall = gp ? rows.findIndex((r) => r.isPlayer) + 1 : 0;

  const headline = isFinal
    ? `${playerOverall === 1 ? '🏆' : playerOverall <= 3 ? '🎖️' : '🏁'} ${ordinal(playerOverall)} OVERALL`
    : `${place <= 3 ? MEDAL[place - 1] : '🏁'} ${ordinal(place)} PLACE`;

  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-md">
      <div className="my-auto w-full max-w-3xl rounded-3xl border border-white/15 bg-gradient-to-b from-slate-800/95 to-slate-950/95 p-5 shadow-2xl" style={{ animation: 'riseIn 0.5s ease-out' }}>
        <div className="text-center">
          <div className="text-xs font-black uppercase tracking-[0.35em] text-white/50">
            {def.emoji} {def.name}
            {gp ? ` · Race ${gp.raceNo}/${gp.total}` : ''}
          </div>
          <div className="mt-1 font-display text-4xl text-white sm:text-5xl" style={{ textShadow: '0 4px 0 rgba(0,0,0,0.5)' }}>
            {headline}
          </div>
          {isFinal && playerOverall <= 3 && (
            <div className="mt-1 text-sm font-bold text-yellow-300">
              {playerOverall === 1 ? 'GOLD' : playerOverall === 2 ? 'SILVER' : 'BRONZE'} trophy added to your cabinet!
            </div>
          )}
          {result.newBestLap && <div className="mt-2 inline-block rounded-full bg-lime-400 px-3 py-1 text-xs font-black text-slate-900">NEW PERSONAL BEST LAP!</div>}
        </div>

        {!isFinal && (
          <div className="mt-7 grid grid-cols-3 items-end gap-2 px-1 pb-2">
            <PodiumCard row={rows[1]} place={2} tall={false} />
            <PodiumCard row={rows[0]} place={1} tall quote={result.playerQuote} />
            <PodiumCard row={rows[2]} place={3} tall={false} />
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs text-white/70">
          <span className="rounded-full bg-white/10 px-3 py-1">
            Your time <b className="text-white tabular-nums">{formatTime(result.playerTime)}</b>
          </span>
          {result.lapTimes.map((t, i) => (
            <span key={i} className="rounded-full bg-white/10 px-3 py-1 tabular-nums">
              L{i + 1} {formatTime(t)}
            </span>
          ))}
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-white/10">
          <div className="grid grid-cols-[30px_28px_1fr_auto_auto] gap-x-2 bg-white/10 px-3 py-1.5 text-[11px] font-black uppercase tracking-widest text-white/60">
            <span>#</span>
            <span />
            <span>Driver</span>
            <span className="text-right">{isFinal ? 'Points' : 'Time'}</span>
            <span className="w-14 text-right">{isFinal ? '' : gp ? 'Pts' : 'Best'}</span>
          </div>
          {rows.map((row, i) => {
            const r = getRacer(row.racerId);
            return (
              <div
                key={row.id}
                className={`grid grid-cols-[30px_28px_1fr_auto_auto] items-center gap-x-2 px-3 py-1.5 text-sm ${
                  row.isPlayer ? 'bg-yellow-300/90 font-bold text-slate-900' : i % 2 ? 'bg-white/[0.03] text-white/90' : 'text-white/90'
                }`}
              >
                <span className="font-display">{i + 1}</span>
                <Avatar r={r} size={22} ring={false} />
                <span className="flex items-center gap-2 truncate">
                  <span className="truncate">{r.name}</span>
                  <span className={`truncate text-[11px] ${row.isPlayer ? 'text-slate-700' : 'text-white/45'}`}>{r.ride}</span>
                </span>
                <span className="text-right tabular-nums">
                  {isFinal ? `${gp!.totals[row.racerId] ?? 0} pts` : row.finished ? formatTime(row.time) : 'DNF'}
                </span>
                <span className="w-14 text-right tabular-nums opacity-80">
                  {isFinal ? '' : gp ? `+${gp.gained[row.racerId] ?? 0}` : row.bestLap < Infinity ? formatTime(row.bestLap).slice(0, 7) : '—'}
                </span>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {gp ? (
            <button onClick={gp.final ? onMenu : onNext} className="rounded-2xl border-b-4 border-green-900 bg-gradient-to-b from-lime-300 to-green-500 px-8 py-3 font-display text-xl text-slate-900 transition hover:-translate-y-0.5 active:translate-y-1 active:border-b-0">
              {gp.final ? 'BACK TO MENU' : 'NEXT RACE ▶'}
            </button>
          ) : (
            <>
              <button onClick={onRetry} className="rounded-2xl border-b-4 border-green-900 bg-gradient-to-b from-lime-300 to-green-500 px-7 py-3 font-display text-lg text-slate-900 transition hover:-translate-y-0.5 active:translate-y-1 active:border-b-0">
                RACE AGAIN
              </button>
              <button onClick={onTrackSelect} className="rounded-2xl bg-white/15 px-6 py-3 font-display text-lg text-white transition hover:bg-white/25 active:scale-95">
                TRACK SELECT
              </button>
              <button onClick={onMenu} className="rounded-2xl bg-white/10 px-6 py-3 font-display text-lg text-white/80 transition hover:bg-white/20 active:scale-95">
                MENU
              </button>
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-[11px] text-white/55">
          <span>Style grade</span>
          <span className="font-display text-lg" style={{ color: GRADE_COLOR[result.style.grade] }}>
            {result.style.grade}
          </span>
          <span className="tabular-nums">{result.style.score.toLocaleString()} pts · ×{result.style.maxMult} best combo</span>
        </div>
        {result.achievements.length > 0 && (
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {result.achievements.map((n) => (
              <span key={n} className="rounded-full bg-yellow-300 px-3 py-1 text-xs font-black text-slate-900" style={{ animation: 'pulseItem 1s ease-in-out 3' }}>
                🏆 {n}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
