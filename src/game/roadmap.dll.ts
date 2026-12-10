import { registerDll } from './registry.dll';

export type RoadStatus = 'done' | 'now' | 'next' | 'later' | 'dream';

export interface RoadItem {
  t: string;
  d: string;
  s: RoadStatus;
  tags: string[];
}

export interface RoadPhase {
  id: string;
  version: string;
  codename: string;
  icon: string;
  color: string;
  goal: string;
  feel: string;
  items: RoadItem[];
  exit: string[];
}

const i = (t: string, d: string, s: RoadStatus, ...tags: string[]): RoadItem => ({ t, d, s, tags });

export const VISION =
  'Every ten seconds of racing should end with a small win: a boost, a near miss, a spark, a pickup, an overtake. Right now the roads and maps are generic and flat, so the moment-to-moment feel is missing. This roadmap fixes that in layers, starting with feel and then moving to the world, the cars and the long-term loop.';

export const RULES: { t: string; d: string }[] = [
  { t: 'A reward every 10 seconds', d: 'Boost, near-miss, drift spark, pickup, overtake or a landmark reveal. Silence is a bug.' },
  { t: 'Anticipation beats reward', d: 'Telegraph the payoff with rumble, rising pitch, sparks and screen shake before it lands.' },
  { t: 'Variable rewards', d: 'Item roulette, random events and secrets mean no two laps feel the same.' },
  { t: 'Celebrate near-misses', d: 'Dodging a meteor, mine or wall at speed earns style points and a visible flourish.' },
  { t: 'One story per track', d: 'Every circuit has a signature set-piece players describe to friends.' },
  { t: 'Fail forward', d: 'Crashes are funny and recovery takes under 1.5 s. Comeback mechanics keep last place fun.' },
  { t: 'Layer the feedback', d: 'Every beat gets visual + audio + haptic + UI feedback at the same moment.' },
  { t: 'Always show progress', d: 'Meters fill, combos climb, XP ticks and the ghost delta is always on screen.' },
  { t: 'Easy to boost, hard to master', d: 'A mini-turbo is trivial. A perfect S-rank chain is a lifetime goal.' },
  { t: 'Respect the player', d: 'No pay-to-win, no dark patterns, and restarts that take under 4 seconds.' },
];

export const PHASES: RoadPhase[] = [
  {
    id: 'p0',
    version: 'v0.5',
    codename: 'Ignition',
    icon: '🔑',
    color: '#34d399',
    goal: 'Playable core: physics, AI, items, events, four circuits and a modular engine.',
    feel: 'Proof that the racing loop works end to end.',
    items: [
      i('Modular engine (34 .dll modules)', 'Registry, Module Manager window, boot loader and per-module counters.', 'done', 'engine'),
      i('Arcade physics and drifting', 'Fixed-step kart model with hop, 3 mini-turbo tiers, slipstream drafting and spin-outs.', 'done', 'gameplay'),
      i('Four spline circuits', 'Meadow, Dune, Frostbite and Neon with grid, pads, item rows and AI-verified lap times.', 'done', 'tracks'),
      i('14 drivers on 14 chassis', 'Roadster, drifter, dragster, buggy, monster, hot rod, dune hopper, hover, loco, trolley, forklift, lander, kettle and beetle.', 'done', 'cars'),
      i('20 power-ups', 'Rank-weighted roulette with projectiles, mines, barrels, ice, magnets, phantoms, mega mode, coins and more.', 'done', 'items'),
      i('11 random track events', 'Meteors, storms, fog, crosswind, reversed controls, coin rain, blackouts and others.', 'done', 'events'),
      i('Style, commentary, achievements', 'Combo scoring with an S–D grade, a play-by-play ticker and 11 persistent medals.', 'done', 'meta'),
      i('Minimap v2 and PBR textures', 'Detailed live map and a procedural texture foundry for road, terrain and barriers.', 'done', 'art'),
      i('Hero asset #1: Bolt, Voltstreak V-9', 'First fully hand-modelled car with PBR, livery, animated parts and the Garage showroom.', 'done', 'cars', 'art'),
    ],
    exit: ['All four tracks finish in headless AI sims with no NaNs', 'No console errors across a full Grand Prix'],
  },
  {
    id: 'p1',
    version: 'v0.6',
    codename: 'Juice',
    icon: '🧃',
    color: '#fbbf24',
    goal: 'Make speed, drifting and hits feel incredible before adding anything else.',
    feel: 'You should grin the first time you hit a boost pad, with the screen, sound and controller all responding.',
    items: [
      i('Post-processing stack', 'Bloom on emissives, ACES tone mapping, vignette, chromatic aberration at speed and radial blur on boost.', 'now', 'render'),
      i('Camera language', 'Drift roll, boost FOV punch, landing shake, overtake kick and a hold-to-look-ahead shoulder cam.', 'next', 'camera'),
      i('Hit-stop and slow-mo', '40 ms freeze on big impacts and a photo-finish slow-motion on last-lap overtakes.', 'next', 'feel'),
      i('Tyre marks and trails', 'Skid decals, dust, snow and mud trails, spark pools and heat shimmer behind boosting karts.', 'next', 'vfx'),
      i('Layered engine audio', 'RPM-crossfaded stems, turbo flutter and blow-off, tyre squeal pitch, doppler and speed-scaled wind roar.', 'next', 'audio'),
      i('Adaptive music', 'Stems that layer in per lap, +8% tempo on the final lap and ducking on hits.', 'next', 'audio'),
      i('Haptics', 'Gamepad rumble profiles for drifts, boosts, hits and surfaces, plus mobile vibration.', 'next', 'input'),
      i('UI juice', 'Rolling number counters, combo flares, item-slot pop and position-change slides.', 'next', 'ui'),
      i('Boost pad v2', 'Glow, shockwave ring, camera punch and a chime that rises with chained pads.', 'later', 'feel'),
    ],
    exit: ['Blind test: players call the game fast without being told', 'Boost, hit and drift each have 4 simultaneous feedback channels'],
  },
  {
    id: 'p2',
    version: 'v0.7',
    codename: 'World-Building',
    icon: '🏔',
    color: '#38bdf8',
    goal: 'Replace generic flat roads with tracks that have height, risk, spectacle and a memorable identity.',
    feel: 'Crest a hill, get air, land into a banked corner and see a volcano erupt on the horizon. Every lap has a story.',
    items: [
      i('Track format v2', '3D splines with elevation, banking, variable width and surface zones (asphalt, dirt, ice, water, boost glass).', 'next', 'tracks', 'engine'),
      i('Slope and banking physics', 'Crests give air, compressions plant the kart, banked turns add grip and wall-ride strips exist.', 'next', 'physics'),
      i('Set-piece library', 'Jump ramps with trick boosts, vertical loop, corkscrew, half-pipe, spiral descent, tunnel, bridge and cliff-edge road.', 'next', 'tracks'),
      i('Branching routes and shortcuts', 'Risk/reward alternates, breakable walls and gates that require a boost to clear.', 'next', 'tracks', 'gameplay'),
      i('Dynamic hazards', 'Rolling boulders, crossing trains, drawbridges, tide waves, laser grids, UFO beams, geysers and stalactites.', 'later', 'tracks'),
      i('Landmarks visible from 1 km', 'Windmill, volcano, ferris wheel, lighthouse, castle and launch tower double as navigation cues.', 'next', 'art'),
      i('Living scenery', 'Animated crowds, flags, turbines, bird flocks, fireworks and fauna that scatter as karts pass.', 'later', 'art'),
      i('Time-of-day and weather arcs', 'Dusk to night across three laps, storm fronts rolling in and puddles that reflect.', 'later', 'render'),
      i('Track art-direction bible', 'Three-colour scripts, landmark composition rules and lighting setups per biome.', 'next', 'process'),
      i('Tracks 5–8', 'Volcano Rim, Sky Harbor (anti-gravity), Clockwork Canyon and Sakura Pass.', 'later', 'tracks'),
    ],
    exit: ['Every track passes the Track Design Bible checklist', 'Median lap contains at least 2 airtime moments and 1 visible landmark reveal'],
  },
  {
    id: 'p3',
    version: 'v0.8',
    codename: 'The Garage',
    icon: '🏎',
    color: '#f472b6',
    goal: 'Cars players want to collect: ultra-detailed hero models, deep customisation and a showroom.',
    feel: 'Open the Garage, orbit your car and notice a new detail every time.',
    items: [
      i('Hero models for all 14 racers', 'Reuse the Forge kit and the Bolt build as the template. Juno (Drift Viper) is next.', 'next', 'cars', 'art'),
      i('Garage showroom', 'Turntable, camera presets, wireframe, lighting rigs and part callouts. Prototype shipped with Bolt.', 'now', 'ui', 'cars'),
      i('Paint shop', 'Colours, finishes (matte, pearl, chrome, candy), liveries, number and decal editor.', 'later', 'customise'),
      i('Parts catalogue', 'Wheels, wings, exhausts, horns, boost-flame colours and trails.', 'later', 'customise'),
      i('Tuning with trade-offs', 'Engine, tyres, aero and weight sliders with synergy bonuses between parts.', 'later', 'gameplay'),
      i('Driver and kart separate', 'Mix and match with emotes, celebrations and reactions to hits.', 'later', 'cars'),
      i('Visual wear and damage', 'Dirt, scratches, snow and mud build-up, and detachable bodywork after heavy impacts.', 'later', 'art'),
      i('Photo mode', 'Free camera, depth of field, filters and shareable stills.', 'dream', 'ui'),
    ],
    exit: ['Four hero-grade cars', 'Garage reaches 60 fps on integrated GPUs'],
  },
  {
    id: 'p4',
    version: 'v0.9',
    codename: 'Progression',
    icon: '📈',
    color: '#a78bfa',
    goal: 'A reason to come back tomorrow: collection, mastery and daily goals.',
    feel: 'Always one more thing nearly unlocked.',
    items: [
      i('Coins, XP and mastery', 'Driver levels 1–30 with cosmetic and part unlocks tied to play style.', 'later', 'meta'),
      i('Daily and weekly challenges', 'Rotating objectives, streak rewards and a featured cup of the week.', 'later', 'meta'),
      i('Earnable crates', 'No purchases. Crates come from play, with a juicy opening animation.', 'later', 'meta', 'ui'),
      i('Collection book', 'Items, tracks, shortcuts and emotes with completion percentages.', 'later', 'meta'),
      i('Time-trial medals and ghosts', 'Bronze to author medals, personal-best ghost and an always-on delta bar.', 'next', 'modes'),
      i('3D trophy cabinet', 'Trophies, titles and profile cards you can show off.', 'later', 'ui'),
      i('Achievements 11 → 60', 'Plus hidden ones that reward curiosity and exploration.', 'later', 'meta'),
      i('Share codes', 'Export ghosts and challenge friends with a short code.', 'later', 'social'),
    ],
    exit: ['Median player unlocks something every session', 'No unlock is gated behind money'],
  },
  {
    id: 'p5',
    version: 'v0.95',
    codename: 'Depth',
    icon: '🧠',
    color: '#fb923c',
    goal: 'A skill ceiling worth climbing, with more ways to play.',
    feel: 'Sharper drifts, smarter rivals and modes that change what winning means.',
    items: [
      i('Drift 2.0', 'Counter-steer, cross-drift, air-drift and tiered boosts that reward line choice.', 'later', 'physics'),
      i('Tricks and wall-rides', 'Chain ramp tricks into boosts and ride walls on dedicated strips.', 'later', 'gameplay'),
      i('Item system 2.0', 'Held-item shields, throw backwards, steal, combos and comeback items.', 'later', 'items'),
      i('AI 2.0', 'Personalities, rivalries that remember you, believable mistakes and adaptive difficulty.', 'later', 'ai'),
      i('New modes', 'Time Trial, Battle Arena, Coin Rush, Elimination, Relay, Boss Chase, Mirror and 200cc.', 'later', 'modes'),
      i('Split-screen', 'Local 2–4 players on one machine.', 'later', 'multiplayer'),
      i('Custom rules', 'Item frequency, events on/off, aggression and lap count.', 'later', 'modes'),
    ],
    exit: ['A 100-lap soak test shows no balance outliers among the 14 racers'],
  },
  {
    id: 'p6',
    version: 'v0.97',
    codename: 'Look & Sound',
    icon: '🎨',
    color: '#f87171',
    goal: 'AAA-grade presentation: lighting, props, cinematics and music.',
    feel: 'Screenshots you would post unprompted.',
    items: [
      i('Lighting overhaul', 'Cascaded shadows, SSAO, volumetric light shafts, lens flare and rain on the lens.', 'later', 'render'),
      i('Environment probes and baked AO', 'Per-track reflections and terrain ambient occlusion.', 'later', 'render'),
      i('200+ prop library', 'Instanced, LOD-ready trackside props and animated crowds.', 'later', 'art'),
      i('Decal system', 'Skids, scorch marks and splatter that persist for the whole race.', 'later', 'vfx'),
      i('Podium and replays', 'Cinematic podium, crane cam, replay and kill-cam.', 'later', 'camera'),
      i('Composed adaptive music', 'Per-track stems, announcer lines and ambience beds.', 'later', 'audio'),
      i('Alternate looks', 'Toon outline and retro pixel modes.', 'dream', 'render'),
    ],
    exit: ['Art review sign-off per track', 'Audio mix passes loudness targets'],
  },
  {
    id: 'p7',
    version: 'v1.0 RC',
    codename: 'Platform & Polish',
    icon: '🛠',
    color: '#2dd4bf',
    goal: 'Fast, accessible and robust on any device.',
    feel: 'It just works and everybody can play.',
    items: [
      i('Performance budgets', 'LOD, instancing, occlusion and dynamic resolution with Low to Ultra presets. 60 fps on integrated GPUs and 30 fps on mobile.', 'next', 'perf'),
      i('Accessibility suite', 'Colour-blind palettes, steering assist, auto-drift, reduced motion, subtitles and remappable controls.', 'later', 'a11y'),
      i('Driving school', 'Interactive tutorial plus contextual tips that fade as you learn.', 'later', 'ux'),
      i('Localisation and cloud save', '10 languages and synced profiles.', 'later', 'platform'),
      i('Automated QA', 'Extend headless sim fuzzing, add perf budgets to CI and opt-in crash telemetry.', 'next', 'qa'),
      i('Wheel and mobile layouts', 'Steering wheel support and a tuned touch layout.', 'later', 'input'),
    ],
    exit: ['p95 frame time under 16.6 ms on target hardware', 'Zero P1 bugs for two consecutive weeks'],
  },
  {
    id: 'p8',
    version: 'v1.x',
    codename: 'Live & Community',
    icon: '🌍',
    color: '#60a5fa',
    goal: 'Keep the game alive with players, creators and seasons.',
    feel: 'Players make content for each other.',
    items: [
      i('Online ghost racing', 'Download friends’ and global top ghosts.', 'later', 'multiplayer'),
      i('Real-time lobbies', 'WebRTC peer-to-peer rooms with rollback netcode.', 'dream', 'multiplayer'),
      i('Track editor', 'Create, share and rate tracks. Track of the week.', 'dream', 'community'),
      i('Seasons', 'Themed cups and limited cosmetics that never touch stats.', 'later', 'live'),
      i('Plugin API', 'Expose the .dll-style module registry for mods.', 'dream', 'engine'),
    ],
    exit: ['Creators publish at least 100 tracks in the first month'],
  },
  {
    id: 'p9',
    version: '∞',
    codename: 'Moonshots',
    icon: '🌠',
    color: '#e879f9',
    goal: 'Ideas that could define the game later.',
    feel: 'The things people will talk about for years.',
    items: [
      i('VR cockpit', 'Head-tracked cockpit with the Bolt-level car models.', 'dream', 'platform'),
      i('Infinite procedural tracks', 'Seed-based generation using the set-piece library.', 'dream', 'tracks'),
      i('Generative liveries', 'AI-assisted paint jobs you can tweak.', 'dream', 'customise'),
      i('Esports ladder', 'Ranked time-trial seasons and spectator mode.', 'dream', 'live'),
      i('Party mode', 'Up to 8 controllers on one screen.', 'dream', 'multiplayer'),
    ],
    exit: ['Pick two for prototyping after v1.0'],
  },
];

export const SPRINT: { n: number; t: string; why: string }[] = [
  { n: 1, t: 'Bloom + ACES tone mapping', why: 'Instantly lifts every boost, neon sign and item box.' },
  { n: 2, t: 'Track format v2 prototype on Dune Dash', why: 'A dune crest with real air is the fastest proof of the new world.' },
  { n: 3, t: 'First set-piece: jump ramp + trick boost', why: 'Gives the player agency in the air and a reason to boost.' },
  { n: 4, t: 'Volcano Rim blockout', why: 'First track built under the new Track Design Bible.' },
  { n: 5, t: 'Tyre marks and spark pools', why: 'The ground should remember what the kart did.' },
  { n: 6, t: 'Layered engine audio', why: 'Sound sells speed more than visuals.' },
  { n: 7, t: 'Hero model #2: Juno Drift Viper', why: 'Validates the Forge kit as a repeatable pipeline.' },
  { n: 8, t: 'Hit-stop on rockets and mines', why: 'Cheap and powerful feel upgrade.' },
  { n: 9, t: 'Landmark system with LOD', why: 'Windmill on Sunny Meadow as the first test.' },
  { n: 10, t: 'Challenge system skeleton', why: 'Foundation for daily goals and progression.' },
];

export const TRACK_BIBLE: string[] = [
  'One signature set-piece players can describe to a friend',
  'At least 3 elevation changes and 1 banked corner',
  'At least 1 shortcut with real risk and reward',
  'At least 1 dynamic hazard that is not an item',
  'At least 5 landmarks, with one visible from the start line',
  'A three-colour script that is unique in the roster',
  'A sound identity: ambience bed, music mode and a unique surface sound',
  'A time-of-day or weather arc across the race',
  'One hidden secret that rewards curiosity',
  'Three visual zones per lap, such as forest, cliffs and harbour',
  'No straight longer than 12 seconds without something to react to',
  'Every corner has a purpose: line choice, drift opportunity or a spectacle reveal',
];

export const METRICS: { k: string; v: string }[] = [
  { k: 'Time to first boost', v: '< 5 s from the green light' },
  { k: 'Reward cadence', v: '≥ 1 meaningful reward every 10 s' },
  { k: 'Events per lap', v: '≥ 2 (track events, hazards or set-pieces)' },
  { k: 'Restart to racing', v: '< 4 s' },
  { k: 'Frame time p95', v: '< 16.6 ms on integrated GPUs' },
  { k: 'Median session', v: '> 20 minutes' },
  { k: 'Crash recovery', v: '< 1.5 s from spin-out to control' },
  { k: 'AI sanity', v: 'Offroad < 2 %, no NaN states in 100-lap soak' },
];

export const BOLT_ASSET_NOTES: string[] = [
  'Parametric Forge kit: boxes, lathes, tubes, extrusions and airfoils merged into 8 material groups',
  'Fuselage lathe with a 1024×2048 pearl-flake livery and lightning-bolt graphics',
  'Heat-blued zoomie headers, supercharger, scoop, belt drive and plasma coil',
  'Rear wing with working DRS flap, wheelie bars and a parachute pack',
  'Rear slicks and front spindle tyres with sidewall text, cross-drilled discs and calipers',
  'Cockpit with carbon seat, harness, steering wheel with working screen and HANS device',
  'Driver with a mirrored visor, helmet decals and gloves',
  'Studio environment map for chrome, clearcoat and carbon weave normal map',
];

const total = PHASES.reduce((a, p) => a + p.items.length, 0);
const shipped = PHASES.reduce((a, p) => a + p.items.filter((x) => x.s === 'done').length, 0);

registerDll({
  name: 'roadmap.dll',
  version: '1.0.0',
  description: 'Product roadmap data: phases, dopamine rules, track design bible, sprint backlog and metrics.',
  layer: 'system',
  sizeKB: 12,
  exports: ['PHASES', 'RULES', 'SPRINT', 'TRACK_BIBLE', 'METRICS', 'VISION'],
  stats: () => `${total} items in ${PHASES.length} phases · ${shipped} shipped`,
});
