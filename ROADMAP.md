# Kart Rush Roadmap

> Every ten seconds of racing should end with a small win: a boost, a near miss, a spark, a pickup, an overtake. Right now the roads and maps are generic and flat, so the moment-to-moment feel is missing. This roadmap fixes that in layers, starting with feel and then moving to the world, the cars and the long-term loop.

**Overall:** 9/74 items shipped across 10 phases.

| Status | Meaning |
|---|---|
| ✅ | Shipped |
| 🔨 | In progress |
| 🎯 | Next up |
| 🗓 | Planned |
| 🌠 | Moonshot |

## Timeline at a glance

| Version | Codename | Goal | Progress |
|---|---|---|---|
| v0.5 | 🔑 Ignition | Playable core: physics, AI, items, events, four circuits and a modular engine. | 9/9 |
| v0.6 | 🧃 Juice | Make speed, drifting and hits feel incredible before adding anything else. | 0/9 |
| v0.7 | 🏔 World-Building | Replace generic flat roads with tracks that have height, risk, spectacle and a memorable identity. | 0/10 |
| v0.8 | 🏎 The Garage | Cars players want to collect: ultra-detailed hero models, deep customisation and a showroom. | 0/8 |
| v0.9 | 📈 Progression | A reason to come back tomorrow: collection, mastery and daily goals. | 0/8 |
| v0.95 | 🧠 Depth | A skill ceiling worth climbing, with more ways to play. | 0/7 |
| v0.97 | 🎨 Look & Sound | AAA-grade presentation: lighting, props, cinematics and music. | 0/7 |
| v1.0 RC | 🛠 Platform & Polish | Fast, accessible and robust on any device. | 0/6 |
| v1.x | 🌍 Live & Community | Keep the game alive with players, creators and seasons. | 0/5 |
| ∞ | 🌠 Moonshots | Ideas that could define the game later. | 0/5 |

## Dopamine design rules

1. **A reward every 10 seconds.** Boost, near-miss, drift spark, pickup, overtake or a landmark reveal. Silence is a bug.
2. **Anticipation beats reward.** Telegraph the payoff with rumble, rising pitch, sparks and screen shake before it lands.
3. **Variable rewards.** Item roulette, random events and secrets mean no two laps feel the same.
4. **Celebrate near-misses.** Dodging a meteor, mine or wall at speed earns style points and a visible flourish.
5. **One story per track.** Every circuit has a signature set-piece players describe to friends.
6. **Fail forward.** Crashes are funny and recovery takes under 1.5 s. Comeback mechanics keep last place fun.
7. **Layer the feedback.** Every beat gets visual + audio + haptic + UI feedback at the same moment.
8. **Always show progress.** Meters fill, combos climb, XP ticks and the ghost delta is always on screen.
9. **Easy to boost, hard to master.** A mini-turbo is trivial. A perfect S-rank chain is a lifetime goal.
10. **Respect the player.** No pay-to-win, no dark patterns, and restarts that take under 4 seconds.

## Phases

### 🔑 v0.5 · Ignition

**Goal:** Playable core: physics, AI, items, events, four circuits and a modular engine.

**How it should feel:** Proof that the racing loop works end to end.

- ✅ **Modular engine (34 .dll modules)** — Registry, Module Manager window, boot loader and per-module counters. _(engine)_
- ✅ **Arcade physics and drifting** — Fixed-step kart model with hop, 3 mini-turbo tiers, slipstream drafting and spin-outs. _(gameplay)_
- ✅ **Four spline circuits** — Meadow, Dune, Frostbite and Neon with grid, pads, item rows and AI-verified lap times. _(tracks)_
- ✅ **14 drivers on 14 chassis** — Roadster, drifter, dragster, buggy, monster, hot rod, dune hopper, hover, loco, trolley, forklift, lander, kettle and beetle. _(cars)_
- ✅ **20 power-ups** — Rank-weighted roulette with projectiles, mines, barrels, ice, magnets, phantoms, mega mode, coins and more. _(items)_
- ✅ **11 random track events** — Meteors, storms, fog, crosswind, reversed controls, coin rain, blackouts and others. _(events)_
- ✅ **Style, commentary, achievements** — Combo scoring with an S–D grade, a play-by-play ticker and 11 persistent medals. _(meta)_
- ✅ **Minimap v2 and PBR textures** — Detailed live map and a procedural texture foundry for road, terrain and barriers. _(art)_
- ✅ **Hero asset #1: Bolt, Voltstreak V-9** — First fully hand-modelled car with PBR, livery, animated parts and the Garage showroom. _(cars, art)_

**Exit criteria**

- [ ] All four tracks finish in headless AI sims with no NaNs
- [ ] No console errors across a full Grand Prix

### 🧃 v0.6 · Juice

**Goal:** Make speed, drifting and hits feel incredible before adding anything else.

**How it should feel:** You should grin the first time you hit a boost pad, with the screen, sound and controller all responding.

- 🔨 **Post-processing stack** — Bloom on emissives, ACES tone mapping, vignette, chromatic aberration at speed and radial blur on boost. _(render)_
- 🎯 **Camera language** — Drift roll, boost FOV punch, landing shake, overtake kick and a hold-to-look-ahead shoulder cam. _(camera)_
- 🎯 **Hit-stop and slow-mo** — 40 ms freeze on big impacts and a photo-finish slow-motion on last-lap overtakes. _(feel)_
- 🎯 **Tyre marks and trails** — Skid decals, dust, snow and mud trails, spark pools and heat shimmer behind boosting karts. _(vfx)_
- 🎯 **Layered engine audio** — RPM-crossfaded stems, turbo flutter and blow-off, tyre squeal pitch, doppler and speed-scaled wind roar. _(audio)_
- 🎯 **Adaptive music** — Stems that layer in per lap, +8% tempo on the final lap and ducking on hits. _(audio)_
- 🎯 **Haptics** — Gamepad rumble profiles for drifts, boosts, hits and surfaces, plus mobile vibration. _(input)_
- 🎯 **UI juice** — Rolling number counters, combo flares, item-slot pop and position-change slides. _(ui)_
- 🗓 **Boost pad v2** — Glow, shockwave ring, camera punch and a chime that rises with chained pads. _(feel)_

**Exit criteria**

- [ ] Blind test: players call the game fast without being told
- [ ] Boost, hit and drift each have 4 simultaneous feedback channels

### 🏔 v0.7 · World-Building

**Goal:** Replace generic flat roads with tracks that have height, risk, spectacle and a memorable identity.

**How it should feel:** Crest a hill, get air, land into a banked corner and see a volcano erupt on the horizon. Every lap has a story.

- 🎯 **Track format v2** — 3D splines with elevation, banking, variable width and surface zones (asphalt, dirt, ice, water, boost glass). _(tracks, engine)_
- 🎯 **Slope and banking physics** — Crests give air, compressions plant the kart, banked turns add grip and wall-ride strips exist. _(physics)_
- 🎯 **Set-piece library** — Jump ramps with trick boosts, vertical loop, corkscrew, half-pipe, spiral descent, tunnel, bridge and cliff-edge road. _(tracks)_
- 🎯 **Branching routes and shortcuts** — Risk/reward alternates, breakable walls and gates that require a boost to clear. _(tracks, gameplay)_
- 🗓 **Dynamic hazards** — Rolling boulders, crossing trains, drawbridges, tide waves, laser grids, UFO beams, geysers and stalactites. _(tracks)_
- 🎯 **Landmarks visible from 1 km** — Windmill, volcano, ferris wheel, lighthouse, castle and launch tower double as navigation cues. _(art)_
- 🗓 **Living scenery** — Animated crowds, flags, turbines, bird flocks, fireworks and fauna that scatter as karts pass. _(art)_
- 🗓 **Time-of-day and weather arcs** — Dusk to night across three laps, storm fronts rolling in and puddles that reflect. _(render)_
- 🎯 **Track art-direction bible** — Three-colour scripts, landmark composition rules and lighting setups per biome. _(process)_
- 🗓 **Tracks 5–8** — Volcano Rim, Sky Harbor (anti-gravity), Clockwork Canyon and Sakura Pass. _(tracks)_

**Exit criteria**

- [ ] Every track passes the Track Design Bible checklist
- [ ] Median lap contains at least 2 airtime moments and 1 visible landmark reveal

### 🏎 v0.8 · The Garage

**Goal:** Cars players want to collect: ultra-detailed hero models, deep customisation and a showroom.

**How it should feel:** Open the Garage, orbit your car and notice a new detail every time.

- 🎯 **Hero models for all 14 racers** — Reuse the Forge kit and the Bolt build as the template. Juno (Drift Viper) is next. _(cars, art)_
- 🔨 **Garage showroom** — Turntable, camera presets, wireframe, lighting rigs and part callouts. Prototype shipped with Bolt. _(ui, cars)_
- 🗓 **Paint shop** — Colours, finishes (matte, pearl, chrome, candy), liveries, number and decal editor. _(customise)_
- 🗓 **Parts catalogue** — Wheels, wings, exhausts, horns, boost-flame colours and trails. _(customise)_
- 🗓 **Tuning with trade-offs** — Engine, tyres, aero and weight sliders with synergy bonuses between parts. _(gameplay)_
- 🗓 **Driver and kart separate** — Mix and match with emotes, celebrations and reactions to hits. _(cars)_
- 🗓 **Visual wear and damage** — Dirt, scratches, snow and mud build-up, and detachable bodywork after heavy impacts. _(art)_
- 🌠 **Photo mode** — Free camera, depth of field, filters and shareable stills. _(ui)_

**Exit criteria**

- [ ] Four hero-grade cars
- [ ] Garage reaches 60 fps on integrated GPUs

### 📈 v0.9 · Progression

**Goal:** A reason to come back tomorrow: collection, mastery and daily goals.

**How it should feel:** Always one more thing nearly unlocked.

- 🗓 **Coins, XP and mastery** — Driver levels 1–30 with cosmetic and part unlocks tied to play style. _(meta)_
- 🗓 **Daily and weekly challenges** — Rotating objectives, streak rewards and a featured cup of the week. _(meta)_
- 🗓 **Earnable crates** — No purchases. Crates come from play, with a juicy opening animation. _(meta, ui)_
- 🗓 **Collection book** — Items, tracks, shortcuts and emotes with completion percentages. _(meta)_
- 🎯 **Time-trial medals and ghosts** — Bronze to author medals, personal-best ghost and an always-on delta bar. _(modes)_
- 🗓 **3D trophy cabinet** — Trophies, titles and profile cards you can show off. _(ui)_
- 🗓 **Achievements 11 → 60** — Plus hidden ones that reward curiosity and exploration. _(meta)_
- 🗓 **Share codes** — Export ghosts and challenge friends with a short code. _(social)_

**Exit criteria**

- [ ] Median player unlocks something every session
- [ ] No unlock is gated behind money

### 🧠 v0.95 · Depth

**Goal:** A skill ceiling worth climbing, with more ways to play.

**How it should feel:** Sharper drifts, smarter rivals and modes that change what winning means.

- 🗓 **Drift 2.0** — Counter-steer, cross-drift, air-drift and tiered boosts that reward line choice. _(physics)_
- 🗓 **Tricks and wall-rides** — Chain ramp tricks into boosts and ride walls on dedicated strips. _(gameplay)_
- 🗓 **Item system 2.0** — Held-item shields, throw backwards, steal, combos and comeback items. _(items)_
- 🗓 **AI 2.0** — Personalities, rivalries that remember you, believable mistakes and adaptive difficulty. _(ai)_
- 🗓 **New modes** — Time Trial, Battle Arena, Coin Rush, Elimination, Relay, Boss Chase, Mirror and 200cc. _(modes)_
- 🗓 **Split-screen** — Local 2–4 players on one machine. _(multiplayer)_
- 🗓 **Custom rules** — Item frequency, events on/off, aggression and lap count. _(modes)_

**Exit criteria**

- [ ] A 100-lap soak test shows no balance outliers among the 14 racers

### 🎨 v0.97 · Look & Sound

**Goal:** AAA-grade presentation: lighting, props, cinematics and music.

**How it should feel:** Screenshots you would post unprompted.

- 🗓 **Lighting overhaul** — Cascaded shadows, SSAO, volumetric light shafts, lens flare and rain on the lens. _(render)_
- 🗓 **Environment probes and baked AO** — Per-track reflections and terrain ambient occlusion. _(render)_
- 🗓 **200+ prop library** — Instanced, LOD-ready trackside props and animated crowds. _(art)_
- 🗓 **Decal system** — Skids, scorch marks and splatter that persist for the whole race. _(vfx)_
- 🗓 **Podium and replays** — Cinematic podium, crane cam, replay and kill-cam. _(camera)_
- 🗓 **Composed adaptive music** — Per-track stems, announcer lines and ambience beds. _(audio)_
- 🌠 **Alternate looks** — Toon outline and retro pixel modes. _(render)_

**Exit criteria**

- [ ] Art review sign-off per track
- [ ] Audio mix passes loudness targets

### 🛠 v1.0 RC · Platform & Polish

**Goal:** Fast, accessible and robust on any device.

**How it should feel:** It just works and everybody can play.

- 🎯 **Performance budgets** — LOD, instancing, occlusion and dynamic resolution with Low to Ultra presets. 60 fps on integrated GPUs and 30 fps on mobile. _(perf)_
- 🗓 **Accessibility suite** — Colour-blind palettes, steering assist, auto-drift, reduced motion, subtitles and remappable controls. _(a11y)_
- 🗓 **Driving school** — Interactive tutorial plus contextual tips that fade as you learn. _(ux)_
- 🗓 **Localisation and cloud save** — 10 languages and synced profiles. _(platform)_
- 🎯 **Automated QA** — Extend headless sim fuzzing, add perf budgets to CI and opt-in crash telemetry. _(qa)_
- 🗓 **Wheel and mobile layouts** — Steering wheel support and a tuned touch layout. _(input)_

**Exit criteria**

- [ ] p95 frame time under 16.6 ms on target hardware
- [ ] Zero P1 bugs for two consecutive weeks

### 🌍 v1.x · Live & Community

**Goal:** Keep the game alive with players, creators and seasons.

**How it should feel:** Players make content for each other.

- 🗓 **Online ghost racing** — Download friends’ and global top ghosts. _(multiplayer)_
- 🌠 **Real-time lobbies** — WebRTC peer-to-peer rooms with rollback netcode. _(multiplayer)_
- 🌠 **Track editor** — Create, share and rate tracks. Track of the week. _(community)_
- 🗓 **Seasons** — Themed cups and limited cosmetics that never touch stats. _(live)_
- 🌠 **Plugin API** — Expose the .dll-style module registry for mods. _(engine)_

**Exit criteria**

- [ ] Creators publish at least 100 tracks in the first month

### 🌠 ∞ · Moonshots

**Goal:** Ideas that could define the game later.

**How it should feel:** The things people will talk about for years.

- 🌠 **VR cockpit** — Head-tracked cockpit with the Bolt-level car models. _(platform)_
- 🌠 **Infinite procedural tracks** — Seed-based generation using the set-piece library. _(tracks)_
- 🌠 **Generative liveries** — AI-assisted paint jobs you can tweak. _(customise)_
- 🌠 **Esports ladder** — Ranked time-trial seasons and spectator mode. _(live)_
- 🌠 **Party mode** — Up to 8 controllers on one screen. _(multiplayer)_

**Exit criteria**

- [ ] Pick two for prototyping after v1.0

## Next 10 tasks (sprint backlog)

1. **Bloom + ACES tone mapping** — Instantly lifts every boost, neon sign and item box.
2. **Track format v2 prototype on Dune Dash** — A dune crest with real air is the fastest proof of the new world.
3. **First set-piece: jump ramp + trick boost** — Gives the player agency in the air and a reason to boost.
4. **Volcano Rim blockout** — First track built under the new Track Design Bible.
5. **Tyre marks and spark pools** — The ground should remember what the kart did.
6. **Layered engine audio** — Sound sells speed more than visuals.
7. **Hero model #2: Juno Drift Viper** — Validates the Forge kit as a repeatable pipeline.
8. **Hit-stop on rockets and mines** — Cheap and powerful feel upgrade.
9. **Landmark system with LOD** — Windmill on Sunny Meadow as the first test.
10. **Challenge system skeleton** — Foundation for daily goals and progression.

## Track Design Bible (every track must pass this)

- [ ] One signature set-piece players can describe to a friend
- [ ] At least 3 elevation changes and 1 banked corner
- [ ] At least 1 shortcut with real risk and reward
- [ ] At least 1 dynamic hazard that is not an item
- [ ] At least 5 landmarks, with one visible from the start line
- [ ] A three-colour script that is unique in the roster
- [ ] A sound identity: ambience bed, music mode and a unique surface sound
- [ ] A time-of-day or weather arc across the race
- [ ] One hidden secret that rewards curiosity
- [ ] Three visual zones per lap, such as forest, cliffs and harbour
- [ ] No straight longer than 12 seconds without something to react to
- [ ] Every corner has a purpose: line choice, drift opportunity or a spectacle reveal

## Success metrics

| Metric | Target |
|---|---|
| Time to first boost | < 5 s from the green light |
| Reward cadence | ≥ 1 meaningful reward every 10 s |
| Events per lap | ≥ 2 (track events, hazards or set-pieces) |
| Restart to racing | < 4 s |
| Frame time p95 | < 16.6 ms on integrated GPUs |
| Median session | > 20 minutes |
| Crash recovery | < 1.5 s from spin-out to control |
| AI sanity | Offroad < 2 %, no NaN states in 100-lap soak |

## Hero asset #1: Bolt, Voltstreak V-9

- Parametric Forge kit: boxes, lathes, tubes, extrusions and airfoils merged into 8 material groups
- Fuselage lathe with a 1024×2048 pearl-flake livery and lightning-bolt graphics
- Heat-blued zoomie headers, supercharger, scoop, belt drive and plasma coil
- Rear wing with working DRS flap, wheelie bars and a parachute pack
- Rear slicks and front spindle tyres with sidewall text, cross-drilled discs and calipers
- Cockpit with carbon seat, harness, steering wheel with working screen and HANS device
- Driver with a mirrored visor, helmet decals and gloves
- Studio environment map for chrome, clearcoat and carbon weave normal map

_Generated from `src/game/roadmap.dll.ts`. Edit the data there and re-run `npx tsx scripts/genroadmap.ts`._
