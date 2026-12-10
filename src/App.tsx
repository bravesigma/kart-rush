import { useCallback, useRef, useState } from 'react';
import { TRACKS } from './game/tracks.dll';
import { ROSTER } from './game/characters.dll';
import { loadSave, patchSave } from './game/save.dll';
import { audio } from './game/audio.dll';
import type { CC } from './game/race.dll';
import type { ResultData } from './game/renderer.dll';
import { BootScreen } from './components/BootScreen';
import { TitleScreen } from './components/TitleScreen';
import { SetupScreen, type Selection } from './components/SetupScreen';
import { GameView } from './components/GameView';
import { Results, type GPInfo } from './components/Results';
import { ModuleMonitor } from './components/ModuleMonitor';
import { Achievements } from './components/Achievements';
import { Garage } from './components/Garage';
import { Roadmap } from './components/Roadmap';
import { unlock } from './game/achievements.dll';

type Screen = 'boot' | 'title' | 'setup' | 'race';
type Mode = 'gp' | 'quick';

interface Session {
  mode: Mode;
  racerId: string;
  cc: CC;
  trackId: string;
  trackIdx: number;
  totals: Record<string, number>;
  raceNo: number;
  gridOrder?: string[];
}

const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export default function App() {
  const [screen, setScreen] = useState<Screen>('boot');
  const [mode, setMode] = useState<Mode>('quick');
  const [session, setSession] = useState<Session | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const [raceKey, setRaceKey] = useState(0);
  const [result, setResult] = useState<ResultData | null>(null);
  const [gp, setGp] = useState<GPInfo | null>(null);
  const [showModules, setShowModules] = useState(false);
  const [showAch, setShowAch] = useState(false);
  const [showGarage, setShowGarage] = useState(false);
  const [showRoadmap, setShowRoadmap] = useState(false);
  const [selection, setSelection] = useState<Selection>(() => {
    const s = loadSave();
    return { racerId: s.racer, cc: (s.cc as CC) ?? 100, trackId: TRACKS[0].id };
  });

  const setSess = useCallback((s: Session | null) => {
    sessionRef.current = s;
    setSession(s);
  }, []);

  const startSession = (sel: Selection) => {
    setSelection(sel);
    patchSave({ racer: sel.racerId, cc: sel.cc });
    const zero = Object.fromEntries(ROSTER.map((r) => [r.id, 0]));
    setSess({
      mode,
      racerId: sel.racerId,
      cc: sel.cc,
      trackId: mode === 'gp' ? TRACKS[0].id : sel.trackId,
      trackIdx: 0,
      totals: zero,
      raceNo: 1,
    });
    setResult(null);
    setGp(null);
    setRaceKey((k) => k + 1);
    setScreen('race');
  };

  const handleResults = useCallback(
    (r: ResultData) => {
      const s = sessionRef.current;
      if (!s) return;
      let res = r;
      if (s.mode === 'gp') {
        const gained: Record<string, number> = {};
        const totals = { ...s.totals };
        r.standings.forEach((row, i) => {
          gained[row.racerId] = POINTS[i] ?? 0;
          totals[row.racerId] = (totals[row.racerId] ?? 0) + (POINTS[i] ?? 0);
        });
        const final = s.raceNo >= TRACKS.length;
        // next race grid: standings leader on pole, ties broken by this race
        const lastRank = Object.fromEntries(r.standings.map((row, i) => [row.racerId, i]));
        const gridOrder = [...ROSTER.map((x) => x.id)].sort((a, b) => totals[b] - totals[a] || lastRank[a] - lastRank[b]);
        setSess({ ...s, totals, gridOrder });
        setGp({ raceNo: s.raceNo, total: TRACKS.length, gained, totals, final });
        if (final) {
          const order = [...ROSTER.map((x) => x.id)].sort((a, b) => totals[b] - totals[a] || lastRank[a] - lastRank[b]);
          const pos = order.indexOf(s.racerId);
          if (pos === 0) {
            const n = unlock('gp_champion');
            if (n) res = { ...r, achievements: [...r.achievements, n] };
          }
          if (pos < 3) {
            const save = loadSave();
            patchSave({ trophies: { ...save.trophies, [String(s.cc)]: (['gold', 'silver', 'bronze'] as const)[pos] } });
          }
        }
      }
      setResult(res);
    },
    [setSess],
  );

  const nextRace = () => {
    const s = sessionRef.current;
    if (!s) return;
    const idx = s.trackIdx + 1;
    setSess({ ...s, trackIdx: idx, trackId: TRACKS[idx].id, raceNo: s.raceNo + 1 });
    setResult(null);
    setGp(null);
    setRaceKey((k) => k + 1);
  };

  const restart = () => {
    setResult(null);
    setGp(null);
    setRaceKey((k) => k + 1);
  };

  const toMenu = () => {
    audio.stopAll();
    setResult(null);
    setGp(null);
    setScreen('title');
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      {screen === 'boot' && <BootScreen onDone={() => setScreen('title')} />}
      {screen === 'title' && (
        <TitleScreen
          onGP={() => {
            setMode('gp');
            setScreen('setup');
          }}
          onQuick={() => {
            setMode('quick');
            setScreen('setup');
          }}
          onModules={() => setShowModules(true)}
          onAchievements={() => setShowAch(true)}
          onGarage={() => setShowGarage(true)}
          onRoadmap={() => setShowRoadmap(true)}
        />
      )}
      {screen === 'setup' && <SetupScreen mode={mode} initial={selection} onStart={startSession} onBack={() => setScreen('title')} />}
      {screen === 'race' && session && (
        <GameView
          key={raceKey}
          trackId={session.trackId}
          cc={session.cc}
          racerId={session.racerId}
          gridOrder={session.mode === 'gp' && session.raceNo > 1 ? session.gridOrder : undefined}
          hideHud={!!result}
          onResults={handleResults}
          onRestart={restart}
          onQuit={toMenu}
        >
          {result && (
            <Results
              result={result}
              gp={gp}
              onNext={nextRace}
              onRetry={restart}
              onTrackSelect={() => {
                setResult(null);
                setMode('quick');
                setScreen('setup');
              }}
              onMenu={toMenu}
            />
          )}
        </GameView>
      )}
      {showModules && screen !== 'race' && <ModuleMonitor onClose={() => setShowModules(false)} />}
      {showAch && screen !== 'race' && <Achievements onClose={() => setShowAch(false)} />}
      {showGarage && (
        <Garage
          onClose={() => setShowGarage(false)}
          onRoadmap={() => {
            setShowGarage(false);
            setShowRoadmap(true);
          }}
        />
      )}
      {showRoadmap && (
        <Roadmap
          onClose={() => setShowRoadmap(false)}
          onGarage={() => {
            setShowRoadmap(false);
            setShowGarage(true);
          }}
        />
      )}
    </div>
  );
}
