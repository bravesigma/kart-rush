import { ACHIEVEMENTS, progressOf } from '../game/achievements.dll';
import { loadSave } from '../game/save.dll';

export function Achievements({ onClose }: { onClose: () => void }) {
  const save = loadSave();
  const done = ACHIEVEMENTS.filter((a) => save.unlocked.includes(a.id)).length;
  const trophies = Object.entries(save.trophies);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-2xl flex-col rounded-3xl border border-white/20 bg-gradient-to-b from-slate-800 to-slate-950 p-5 text-white shadow-2xl"
        style={{ animation: 'riseIn 0.35s ease-out' }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-display text-3xl">🏆 ACHIEVEMENTS</div>
            <div className="text-sm text-white/60">
              {done}/{ACHIEVEMENTS.length} unlocked · best style score {save.bestStyle.toLocaleString()}
              {trophies.length > 0 && (
                <span className="ml-2">
                  {trophies.map(([cc, t]) => `${t === 'gold' ? '🥇' : t === 'silver' ? '🥈' : '🥉'} ${cc}cc`).join('  ')}
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="rounded-xl bg-white/10 px-4 py-2 font-display text-sm hover:bg-white/20 active:scale-95">
            CLOSE
          </button>
        </div>
        <div className="mt-4 grid min-h-0 flex-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {ACHIEVEMENTS.map((a) => {
            const got = save.unlocked.includes(a.id);
            const prog = progressOf(a);
            return (
              <div
                key={a.id}
                className={`flex items-center gap-3 rounded-2xl border p-3 ${got ? 'border-yellow-300/70 bg-yellow-300/10' : 'border-white/10 bg-white/5'}`}
              >
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${got ? 'bg-yellow-300/90' : 'bg-white/10 grayscale'}`}>{a.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className={`font-display text-sm ${got ? 'text-yellow-200' : 'text-white/80'}`}>{a.name}</div>
                  <div className="text-xs text-white/60">{a.desc}</div>
                  {a.goal && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/40">
                        <div className="h-full bg-lime-400" style={{ width: `${Math.min(100, (prog / a.goal) * 100)}%` }} />
                      </div>
                      <span className="text-[10px] tabular-nums text-white/60">
                        {Math.min(prog, a.goal)}/{a.goal}
                      </span>
                    </div>
                  )}
                </div>
                {got && <span className="text-lg">✅</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
