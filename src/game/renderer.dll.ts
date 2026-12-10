import * as THREE from 'three';
import { registerDll } from './registry.dll';
import { on } from './events.dll';
import { clamp } from './mathx.dll';
import { getRacer } from './characters.dll';
import { Race, type RaceConfig } from './race.dll';
import { buildWorld, type World } from './world3d.dll';
import { buildKartModel, syncKartModel, type KartModel } from './karts3d.dll';
import { ParticleSystem } from './particles.dll';
import { ChaseCamera } from './camera.dll';
import { audio } from './audio.dll';
import { isLookingBack, readPlayerInput, resetInput } from './input.dll';
import { ITEM_INFO } from './items.dll';
import { loadSave, patchSave, recordLap, recordRace } from './save.dll';
import type { ItemType, Kart } from './types';

export interface HudRow {
  id: number;
  name: string;
  color: number;
  isPlayer: boolean;
  lap: number;
  finished: boolean;
}

export interface HudState {
  speed: number;
  speedRatio: number;
  boosting: boolean;
  drifting: boolean;
  driftLevel: number;
  offroad: boolean;
  rank: number;
  total: number;
  lap: number;
  laps: number;
  time: number;
  lapTime: number;
  item: ItemType | null;
  itemCount: number;
  rolling: ItemType | null;
  shield: boolean;
  aura: boolean;
  spun: boolean;
  shocked: boolean;
  wrongWay: boolean;
  countdown: number | null;
  phase: 'countdown' | 'racing';
  finished: boolean;
  fps: number;
  damage: number;
  inked: boolean;
  frozen: boolean;
  ghost: boolean;
  mega: boolean;
  magnet: boolean;
  drafting: boolean;
  draft: number;
  wet: boolean;
  events: { icon: string; text: string; t: number; dur: number }[];
  effects: { emoji: string; label: string; t: number; max: number }[];
  standings: HudRow[];
}

export interface ResultRow {
  id: number;
  racerId: string;
  name: string;
  color: number;
  isPlayer: boolean;
  rank: number;
  finished: boolean;
  time: number;
  bestLap: number;
}

export interface ResultData {
  trackId: string;
  standings: ResultRow[];
  playerRank: number;
  playerTime: number;
  playerQuote: string;
  lapTimes: number[];
  newBestLap: boolean;
  style: { score: number; grade: string; maxMult: number };
  achievements: string[];
}

export interface Toast {
  text: string;
  kind: 'good' | 'bad' | 'info' | 'warn' | 'ticker' | 'style' | 'flash';
}

export interface EngineCallbacks {
  onHud: (h: HudState) => void;
  onToast: (t: Toast) => void;
  onResults: (r: ResultData) => void;
}

const FOG_GREY = new THREE.Color(0xd8dde6);
let enginesCreated = 0;
let lastFps = 0;
let lastDrawCalls = 0;

function makeQuestionTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 118, 118);
  g.fillStyle = '#2b2b45';
  g.font = '900 104px Impact, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class GameEngine {
  race: Race;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  chase = new ChaseCamera();
  world: World;
  particles = new ParticleSystem();
  models: KartModel[] = [];
  paused = false;

  private boxMeshes: THREE.Mesh[] = [];
  private boxMat: THREE.MeshStandardMaterial;
  private boxGeo = new THREE.BoxGeometry(2.1, 2.1, 2.1);
  private boxTex: THREE.Texture;
  private hazardMeshes = new Map<number, THREE.Object3D>();
  private meteorMeshes = new Map<number, THREE.Group>();
  private projMeshes = new Map<number, THREE.Object3D>();
  private oilGeo = new THREE.CircleGeometry(2.4, 28).rotateX(-Math.PI / 2);
  private oilMat = new THREE.MeshStandardMaterial({ color: 0x140a24, roughness: 0.15, metalness: 0.85, emissive: 0x2a0a55, emissiveIntensity: 0.6 });
  private oilRimGeo = new THREE.RingGeometry(2.1, 2.45, 28).rotateX(-Math.PI / 2);
  private oilRimMat = new THREE.MeshBasicMaterial({ color: 0xb06bff, transparent: true, opacity: 0.55 });
  private mineGeo = new THREE.SphereGeometry(0.85, 14, 10);
  private spikeGeo = new THREE.ConeGeometry(0.16, 0.5, 6);
  private lightGeo = new THREE.SphereGeometry(0.28, 10, 8);
  private mineMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.7, roughness: 0.4 });
  private mineLightMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
  private rafId = 0;
  private last = 0;
  private time = 0;
  private hudAcc = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fps = 60;
  private offs: Array<() => void> = [];
  private cdShown: number | null = null;
  private cdTimer = 0;
  private resultsSent = false;
  /** impact freeze-frame (seconds remaining) */
  hitStop = 0;
  /** red damage vignette 0..1 */
  damageFlash = 0;
  private newBestLap = false;
  private prevBestLap: number | undefined;
  private disposed = false;
  private resizeHandler = () => this.resize();

  constructor(
    private canvas: HTMLCanvasElement,
    cfg: RaceConfig,
    private cb: EngineCallbacks,
  ) {
    enginesCreated++;
    resetInput();
    this.prevBestLap = loadSave().bestLap[cfg.trackId];
    this.race = new Race({ ...cfg, getPlayerInput: readPlayerInput });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.world = buildWorld(this.scene, this.race.track);
    this.scene.add(this.particles.group);

    for (const k of this.race.karts) {
      const m = buildKartModel(k);
      m.tune?.(this.race.track.def.theme.night);
      this.models.push(m);
      this.scene.add(m.root);
    }

    this.boxTex = makeQuestionTexture();
    this.boxMat = new THREE.MeshStandardMaterial({
      map: this.boxTex,
      transparent: true,
      opacity: 0.88,
      roughness: 0.2,
      metalness: 0.2,
      emissive: 0xffffff,
      emissiveMap: this.boxTex,
      emissiveIntensity: 0.8,
    });
    for (const b of this.race.boxes) {
      const m = new THREE.Mesh(this.boxGeo, this.boxMat);
      m.position.set(b.x, 1.9, b.z);
      this.scene.add(m);
      this.boxMeshes.push(m);
    }

    this.wireEvents();
    window.addEventListener('resize', this.resizeHandler);
    this.resize();
    // place camera right away so the first frame isn't empty
    this.syncAll(0);
    this.chase.update(0, this.race.player, this.race.countdown, false, false);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.chase.resize(w, h);
  }

  /* ------------------------------------------------------------ */

  private dist(x: number, z: number) {
    const p = this.race.player;
    return Math.hypot(p.x - x, p.z - z);
  }

  private toast(text: string, kind: Toast['kind'] = 'info') {
    this.cb.onToast({ text, kind });
  }

  private wireEvents() {
    const r = () => this.race;
    const o = this.offs;
    const vol = (x: number, z: number, range = 90) => clamp(1 - this.dist(x, z) / range, 0, 1);

    o.push(on('countdown', (d) => {
      this.cdShown = d.n;
      this.cdTimer = 1;
      audio.sfx('count', 1, d.n === 1 ? 1.2 : 1);
    }));
    o.push(on('go', () => {
      this.cdShown = 0;
      this.cdTimer = 1.1;
      audio.sfx('go');
      audio.startMusic(r().track.def.music);
    }));
    o.push(on('toast', (d) => this.toast(d.text, d.kind)));
    o.push(on('pickup', (d) => {
      this.particles.burst(d.x, 2, d.z, 16, 0xffe566, 7, 0.5, 0.6);
      this.particles.burst(d.x, 2, d.z, 8, 0x66e0ff, 5, 0.4, 0.5);
      if (d.kart.isPlayer) audio.sfx('pickup');
    }));
    o.push(on('itemget', (d) => {
      if (d.kart.isPlayer) audio.sfx('itemget');
    }));
    o.push(on('itemuse', (d) => {
      const k: Kart = d.kart;
      const v = k.isPlayer ? 1 : vol(k.x, k.z, 60);
      const item: ItemType = d.item;
      if (item === 'oil') audio.sfx('drop', v);
      else if (item === 'rocket' || item === 'homing') audio.sfx('launch', v);
      else if (item === 'aura') {
        audio.sfx('aura', v);
        if (k.isPlayer) this.toast('SUPER AURA!', 'good');
      } else if (item === 'shock') {
        audio.sfx('shock', 1);
        this.chase.shake = Math.max(this.chase.shake, 0.8);
        if (k.isPlayer) this.toast('SHOCKWAVE!', 'good');
        else this.toast(`${k.name} used SHOCKWAVE!`, 'bad');
      } else if (item === 'bubble') audio.sfx('shield', v);
    }));
    o.push(on('itemuse', (d) => {
      const k: Kart = d.kart;
      const v = k.isPlayer ? 1 : vol(k.x, k.z, 70);
      switch (d.item as ItemType) {
        case 'ice':
          audio.sfx('launch', v, 1.3);
          break;
        case 'boomerang':
          audio.sfx('boomerang', v);
          break;
        case 'mine':
          audio.sfx('mine', v);
          break;
        case 'magnet':
          audio.sfx('magnet', v);
          if (k.isPlayer) this.toast('MAGNET LOCK!', 'good');
          break;
        case 'ghost':
          audio.sfx('ghost', v);
          if (k.isPlayer) this.toast('PHANTOM MODE!', 'good');
          break;
        case 'mega':
          audio.sfx('mega', 1);
          this.chase.shake = Math.max(this.chase.shake, k.isPlayer ? 0.7 : 0.3);
          if (k.isPlayer) this.toast('MEGA MODE!', 'good');
          break;
        default:
          break;
      }
    }));
    o.push(on('ink', (d) => {
      audio.sfx('ink');
      const me = r().player;
      if (d.victims.includes(me.id)) this.toast(`${d.by.name} INKED YOU!`, 'bad');
      else if (d.by.isPlayer) this.toast('INK SPLAT!', 'good');
    }));
    o.push(on('trackevent', () => {
      audio.sfx('event');
      this.chase.shake = Math.max(this.chase.shake, 0.35);
    }));
    o.push(on('meteorwarn', (d) => audio.sfx('meteor', vol(d.x, d.z, 160))));
    o.push(on('lightning', (d) => {
      this.world.flash();
      this.cb.onToast({ text: '', kind: 'flash' });
      const dist = this.dist(d.x, d.z);
      window.setTimeout(() => audio.sfx('thunder', clamp(1 - dist / 220, 0.25, 1)), 150 + dist * 3);
    }));
    o.push(on('lightningbolt', (d) => {
      const k: Kart = d.kart;
      this.particles.burst(k.x, 2.5, k.z, 30, 0xfff2a0, 13, 0.6, 0.7);
      this.particles.burst(k.x, 2.5, k.z, 14, 0x9fd8ff, 9, 0.9, 0.6);
      this.cb.onToast({ text: '', kind: 'flash' });
      this.world.flash();
      audio.sfx('shock', 1);
      if (k.isPlayer) this.chase.shake = Math.max(this.chase.shake, 1);
      else audio.sfx('thunder', vol(k.x, k.z, 140));
    }));
    o.push(on('coin', (d) => {
      this.particles.burst(d.x, 1, d.z, 8, 0xffd23f, 6, 0.4, 0.5);
      audio.sfx('pickup', d.kart.isPlayer ? 1 : 0.4);
      if (d.kart.isPlayer) this.cb.onToast({ text: '+COIN', kind: 'style' });
    }));
    o.push(on('bumpram', (d) => {
      this.particles.burst(d.x, 1.1, d.z, 8, 0xffffff, 7, 0.4, 0.4);
      audio.sfx('bump', vol(d.x, d.z, 80));
    }));
    o.push(on('draftboost', (d) => {
      if (d.kart.isPlayer) audio.sfx('draft');
    }));
    o.push(on('hopchain', (d) => {
      if (d.kart.isPlayer) audio.sfx('hop');
    }));
    o.push(on('nearmiss', (d) => {
      const k: Kart = d.kart;
      if (d.wall) {
        this.particles.burst(k.x, 1.2, k.z, 6, 0xfff2a0, 7, 0.35, 0.35);
        if (k.isPlayer) audio.sfx('level', 0.5, 0.7);
      } else if (k.isPlayer) {
        audio.sfx('draft', 0.7);
        this.particles.burst(k.x, 1.4, k.z, 5, 0xffffff, 6, 0.3, 0.35);
      }
    }));
    o.push(on('land', (d) => {
      const k: Kart = d.kart;
      this.particles.burst(k.x, 0.4, k.z, 10, k.offroad ? 0xbfa06a : 0xdddddd, 7, 0.5, 0.5);
      if (k.isPlayer) {
        this.chase.shake = Math.max(this.chase.shake, 0.45);
        audio.sfx('bump', 0.5);
      }
    }));
    o.push(on('hit', (d) => {
      const k: Kart = d.kart;
      const impact = k.isPlayer ? 1 : vol(k.x, k.z, 70);
      if (impact > 0.4) {
        this.hitStop = Math.max(this.hitStop, 0.045 + impact * 0.055);
        this.damageFlash = Math.max(this.damageFlash, impact);
        this.chase.shake = Math.max(this.chase.shake, 0.9 * impact);
      }
      if (d.kind === 'ice') {
        this.particles.burst(k.x, 1.5, k.z, 20, 0xcff4ff, 7, 0.55, 0.8);
        audio.sfx('freeze', k.isPlayer ? 1 : vol(k.x, k.z));
        if (k.isPlayer) {
          this.chase.shake = Math.max(this.chase.shake, 0.8);
          this.toast('FROZEN!', 'bad');
        }
        return;
      }
      this.particles.burst(k.x, 2.4, k.z, 18, 0xffe266, 6, 0.5, 0.8);
      if (k.isPlayer) {
        this.chase.shake = Math.max(this.chase.shake, 1);
        this.toast('SPIN OUT!', 'bad');
        audio.sfx('hit');
      } else {
        audio.sfx('hit', vol(k.x, k.z) * 0.7);
      }
    }));
    o.push(on('shield', (d) => {
      const k: Kart = d.kart;
      this.particles.burst(k.x, 1.5, k.z, 24, 0x7fd8ff, 9, 0.5, 0.6);
      audio.sfx('shield', k.isPlayer ? 1 : vol(k.x, k.z));
      if (k.isPlayer) this.toast('BLOCKED!', 'good');
    }));
    o.push(on('boost', (d) => {
      const k: Kart = d.kart;
      if (k.isPlayer) {
        audio.sfx('boost');
        this.chase.shake = Math.max(this.chase.shake, 0.4);
        if (d.source === 'drift') this.toast(['', 'MINI-TURBO!', 'SUPER TURBO!', 'ULTRA TURBO!'][d.level] ?? 'TURBO!', 'good');
      } else {
        audio.sfx('boost', vol(k.x, k.z) * 0.5);
      }
    }));
    o.push(on('driftstart', (d) => {
      if (d.kart.isPlayer) audio.sfx('hop');
    }));
    o.push(on('driftlevel', (d) => {
      const k: Kart = d.kart;
      if (k.isPlayer) audio.sfx('level', 1, 0.8 + d.level * 0.25);
      const cols = [0, 0x4aa8ff, 0xffa030, 0xd050ff];
      this.particles.burst(k.x, 0.6, k.z, 10, cols[d.level] || 0xffffff, 5, 0.4, 0.4);
    }));
    o.push(on('bump', (d) => {
      const v = vol(d.x, d.z, 60);
      audio.sfx('bump', v * clamp(d.strength / 12, 0.3, 1));
      this.particles.burst(d.x, 0.9, d.z, 6, 0xfff0c0, 4, 0.3, 0.3);
      const mine = d.a.isPlayer || d.b.isPlayer;
      if (mine) {
        this.chase.shake = Math.max(this.chase.shake, clamp(d.strength / 18, 0.2, 0.75));
        this.hitStop = Math.max(this.hitStop, clamp(d.strength / 300, 0, 0.035));
        this.damageFlash = Math.max(this.damageFlash, clamp(d.strength / 22, 0, 0.55));
      }
    }));
    o.push(on('wall', (d) => {
      const k: Kart = d.kart;
      if (k.isPlayer) {
        audio.sfx('wall', clamp(d.strength / 20, 0.4, 1));
        this.chase.shake = Math.max(this.chase.shake, clamp(d.strength / 30, 0.2, 0.7));
      }
      this.particles.burst(k.x + d.nx * 1.3, 0.8, k.z + d.nz * 1.3, 8, 0xffd27a, 6, 0.3, 0.35);
    }));
    o.push(on('explosion', (d) => {
      if (d.ice) {
        this.particles.burst(d.x, 1.2, d.z, 36, 0xcff4ff, 11, 0.6, 0.8);
        this.particles.burst(d.x, 1.2, d.z, 18, 0x7fd8ff, 7, 0.8, 0.6);
        audio.sfx('freeze', vol(d.x, d.z, 120));
        return;
      }
      this.particles.explosion(d.x, d.z, !!d.small);
      if (d.big) {
        this.particles.explosion(d.x, d.z, false);
        this.particles.burst(d.x, 2, d.z, 30, 0xffd27a, 20, 0.9, 0.9);
      }
      const v = vol(d.x, d.z, 140);
      audio.sfx('explosion', v);
      if (v > 0.6) {
        this.chase.shake = Math.max(this.chase.shake, d.big ? 1.0 : 0.6);
        this.hitStop = Math.max(this.hitStop, 0.03 + v * 0.04);
        this.damageFlash = Math.max(this.damageFlash, v * 0.7);
      }
    }));
    o.push(on('lap', (d) => {
      const k: Kart = d.kart;
      if (!k.isPlayer) return;
      recordLap(r().track.def.id, d.time);
      if (this.prevBestLap !== undefined && d.time < this.prevBestLap) this.newBestLap = true;
      if (d.done) return;
      if (d.final) {
        this.toast('FINAL LAP!', 'warn');
        audio.sfx('final');
      } else {
        this.toast(`LAP ${d.lap}/${r().laps}`, 'info');
        audio.sfx('lap');
      }
    }));
    o.push(on('finish', (d) => {
      const k: Kart = d.kart;
      if (!k.isPlayer) return;
      this.toast(d.rank === 0 ? '1ST PLACE!' : 'FINISH!', 'good');
      audio.sfx('finish');
      this.particles.confetti(k.x, 2, k.z);
    }));
  }

  /* ------------------------------------------------------------ */

  start() {
    this.last = performance.now();
    audio.startEngine();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
      dt = Math.min(dt, 0.1);
      this.frame(dt);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) audio.suspend();
    else {
      audio.resume();
      this.last = performance.now();
    }
  }

  private frame(dt: number) {
    const race = this.race;
    if (this.hitStop > 0) {
      // impact freeze-frame: hold the world still, keep rendering
      this.hitStop = Math.max(0, this.hitStop - dt);
      this.time += dt;
      if (this.cdTimer > 0) {
        this.cdTimer -= dt;
        if (this.cdTimer <= 0) this.cdShown = null;
      }
    } else if (!this.paused) {
      const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) race.update(h);
      this.time += dt;
      if (this.cdTimer > 0) {
        this.cdTimer -= dt;
        if (this.cdTimer <= 0) this.cdShown = null;
      }
      if (race.resultsReady && !this.resultsSent) this.sendResults();
    }
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    const vdt = this.paused ? 0 : dt;
    this.syncAll(vdt);
    this.chase.update(
      vdt,
      race.player,
      race.phase === 'countdown' ? race.countdown : null,
      isLookingBack(),
      race.resultsReady,
    );
    this.world.update(vdt, this.chase.camera, this.time);
    this.world.setStorm(race.wet);
    const evKind = (k: string) => race.events.some((e) => e.kind === k);
    const fog = this.scene.fog as THREE.Fog | null;
    if (fog) {
      if (evKind('fog')) {
        fog.near *= 0.3;
        fog.far *= 0.22;
        fog.color.lerp(FOG_GREY, 0.6);
      }
      if (evKind('blackout')) {
        fog.far *= 0.45;
        fog.color.multiplyScalar(0.35);
      }
    }
    audio.setRain(this.world.storm);
    this.particles.setViewport(this.canvas.height || 720, this.chase.currentFov);
    this.particles.update(vdt);
    this.renderer.render(this.scene, this.chase.camera);
    lastDrawCalls = this.renderer.info.render.calls;

    // audio engine
    const p = race.player;
    audio.setEngine(Math.abs(p.speed) / 52, p.boostT > 0 || p.starT > 0, p.offroad, p.drifting && p.speed > 12, race.phase === 'racing' && !this.paused);

    // fps + hud
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      lastFps = this.fps;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
    this.hudAcc += dt;
    if (this.hudAcc >= 0.066) {
      this.hudAcc = 0;
      this.cb.onHud(this.makeHud());
    }
  }

  private sendResults() {
    this.resultsSent = true;
    const race = this.race;
    const p = race.player;
    const standings: ResultRow[] = race.standings.map((k) => ({
      id: k.id,
      racerId: k.racerId,
      name: k.name,
      color: k.color,
      isPlayer: k.isPlayer,
      rank: k.rank,
      finished: k.finished && isFinite(k.finishTime),
      time: k.finishTime,
      bestLap: k.lapTimes.length ? Math.min(...k.lapTimes) : Infinity,
    }));
    recordRace(race.track.def.id, p.finishTime, p.rank);
    const grade = race.style.grade();
    const achievements = race.ach.finish(grade);
    if (race.style.score > loadSave().bestStyle) patchSave({ bestStyle: race.style.score });
    this.cb.onResults({
      trackId: race.track.def.id,
      standings,
      playerRank: p.rank,
      playerTime: p.finishTime,
      playerQuote: getRacer(p.racerId).quote,
      lapTimes: p.lapTimes.slice(),
      newBestLap: this.newBestLap,
      style: { score: race.style.score, grade, maxMult: race.style.maxMult },
      achievements,
    });
  }

  private makeHud(): HudState {
    const race = this.race;
    const p = race.player;
    const sorted = race.sorted;
    return {
      speed: Math.round(Math.abs(p.speed) * 3.2),
      speedRatio: clamp(Math.abs(p.speed) / 62, 0, 1),
      boosting: p.boostT > 0,
      drifting: p.drifting,
      driftLevel: p.driftLevel,
      offroad: p.offroad,
      rank: p.rank,
      total: race.karts.length,
      lap: Math.min(p.lap + 1, race.laps),
      laps: race.laps,
      time: race.time,
      lapTime: race.time - p.lapStart,
      item: p.item,
      itemCount: p.itemCount,
      rolling: p.rouletteT > 0 ? p.rouletteShown : null,
      shield: p.shieldT > 0,
      aura: p.starT > 0,
      spun: p.spinT > 0,
      shocked: p.shockT > 0,
      wrongWay: p.wrongWay > 1.2 && !p.finished,
      countdown: this.cdShown,
      phase: race.phase,
      finished: p.finished,
      fps: this.fps,
      damage: this.damageFlash,
      inked: p.inkT > 0,
      frozen: p.frozenT > 0,
      ghost: p.ghostT > 0,
      mega: p.megaT > 0,
      magnet: p.magnetT > 0,
      drafting: p.drafting,
      draft: clamp(p.draftT / 1.8, 0, 1),
      wet: race.wet,
      events: race.events.map((e) => ({ icon: e.icon, text: e.text, t: e.t, dur: e.dur })),
      effects: [
        ...(p.starT > 0 ? [{ emoji: '🌟', label: 'Aura', t: p.starT, max: 7.5 }] : []),
        ...(p.shieldT > 0 ? [{ emoji: '🛡️', label: 'Shield', t: p.shieldT, max: 14 }] : []),
        ...(p.ghostT > 0 ? [{ emoji: '👻', label: 'Phantom', t: p.ghostT, max: 5.5 }] : []),
        ...(p.megaT > 0 ? [{ emoji: '🦖', label: 'Mega', t: p.megaT, max: 6.5 }] : []),
        ...(p.magnetT > 0 ? [{ emoji: '🧲', label: 'Magnet', t: p.magnetT, max: 4.5 }] : []),
        ...(p.inkT > 0 ? [{ emoji: '🦑', label: 'Inked', t: p.inkT, max: 4.5 }] : []),
      ],
      standings: sorted.map((k) => ({
        id: k.id,
        name: k.name,
        color: k.color,
        isPlayer: k.isPlayer,
        lap: Math.min(k.lap + 1, race.laps),
        finished: k.finished,
      })),
    };
  }

  /* ------------------------------------------------------------ */

  private makeProjectile(kind: 'rocket' | 'homing' | 'ice' | 'boomerang' | 'ram'): THREE.Object3D {
    const g = new THREE.Group();
    if (kind === 'ram') {
      const ball = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.0, 0),
        new THREE.MeshStandardMaterial({ color: 0xcfd6e0, metalness: 0.9, roughness: 0.25, flatShading: true, emissive: 0x54607a, emissiveIntensity: 0.4 }),
      );
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 1.0, 6).rotateX(Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xfff3c4, metalness: 0.5, roughness: 0.35 }),
      );
      horn.position.z = 1.1;
      g.add(ball, horn);
      g.position.y = 1.1;
      return g;
    }
    if (kind === 'ice') {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.85, 0),
        new THREE.MeshStandardMaterial({ color: 0xaee9ff, emissive: 0x3ab6e6, emissiveIntensity: 0.7, roughness: 0.1, flatShading: true }),
      );
      g.add(core);
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.7, 5), new THREE.MeshStandardMaterial({ color: 0xe9fbff, emissive: 0x7fd8ff, emissiveIntensity: 0.5 }));
        sp.position.set(Math.cos((i * Math.PI) / 3) * 0.85, 0, Math.sin((i * Math.PI) / 3) * 0.85);
        sp.rotation.z = -Math.cos((i * Math.PI) / 3) * 1.4;
        sp.rotation.x = Math.sin((i * Math.PI) / 3) * 1.4;
        g.add(sp);
      }
      g.position.y = 1.1;
      return g;
    }
    if (kind === 'boomerang') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa31a, emissiveIntensity: 0.6, roughness: 0.3 });
      for (const sgn of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.7), mat);
        arm.position.set(sgn * 0.55, 0, -0.55);
        arm.rotation.y = sgn * 0.62;
        g.add(arm);
      }
      g.position.y = 1.1;
      return g;
    }
    const bodyColor = kind === 'rocket' ? 0xe53935 : 0xd81bd0;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 2, 12).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.3, metalness: 0.4, emissive: bodyColor, emissiveIntensity: 0.25 }),
    );
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.9, 12).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.3, metalness: 0.5 }),
    );
    nose.position.z = 1.45;
    g.add(body, nose);
    const finMat = new THREE.MeshStandardMaterial({ color: kind === 'rocket' ? 0xffd23f : 0x7df9ff });
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.7), finMat);
      fin.position.z = -0.85;
      fin.rotation.z = (i * Math.PI) / 2;
      fin.translateY(0.45);
      g.add(fin);
    }
    g.position.y = 1.0;
    return g;
  }

  private syncAll(dt: number) {
    const race = this.race;
    const t = this.time;

    // karts
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i];
      syncKartModel(this.models[i], k, t, dt);
      if (dt > 0) this.emitKartParticles(k, dt);
    }

    // item boxes
    const hue = (t * 0.15) % 1;
    this.boxMat.color.setHSL(hue, 0.7, 0.72);
    this.boxMat.emissive.setHSL(hue, 1, 0.6);
    race.boxes.forEach((b, i) => {
      const m = this.boxMeshes[i];
      m.visible = b.t <= 0;
      m.rotation.y = t * 1.5 + i;
      m.rotation.x = t * 0.7;
      m.position.y = 1.9 + Math.sin(t * 2.2 + i) * 0.28;
    });

    // hazards (oil + mines)
    const seenH = new Set<number>();
    for (const h of race.hazards) {
      seenH.add(h.id);
      let m = this.hazardMeshes.get(h.id);
      if (!m) {
        m = h.kind === 'mine' ? this.makeMine() : h.kind === 'barrel' ? this.makeBarrel() : h.kind === 'decoy' ? this.makeDecoy() : this.makeOil();
        m.position.set(h.x, 0, h.z);
        this.scene.add(m);
        this.hazardMeshes.set(h.id, m);
      }
      if (h.kind === 'mine') {
        const light = m.getObjectByName('mineLight');
        if (light) light.scale.setScalar(h.armT > 0 ? 0.6 : 1 + Math.sin(t * 12) * 0.45);
        m.rotation.y += dt * 0.8;
      } else if (h.kind === 'barrel') {
        m.rotation.x += (h.vx ?? 0) * dt * 0.9;
        m.rotation.z -= (h.vz ?? 0) * dt * 0.9;
        m.position.y = 0.75;
      } else if (h.kind === 'decoy') {
        m.rotation.y = t * 2;
        m.position.y = 1.5 + Math.sin(t * 3) * 0.2;
      } else {
        m.scale.setScalar(1 + Math.sin(t * 3 + h.id) * 0.04);
      }
    }
    for (const [id, m] of this.hazardMeshes) {
      if (!seenH.has(id)) {
        this.scene.remove(m);
        this.hazardMeshes.delete(id);
      }
    }

    // projectiles
    const seenP = new Set<number>();
    for (const p of race.projs) {
      seenP.add(p.id);
      let m = this.projMeshes.get(p.id);
      if (!m) {
        m = this.makeProjectile(p.kind);
        this.scene.add(m);
        this.projMeshes.set(p.id, m);
      }
      m.position.set(p.x, 1.1, p.z);
      if (p.kind === 'boomerang') {
        m.rotation.y += dt * 20;
      } else {
        m.rotation.y = p.heading;
        m.rotation.z += dt * 12;
      }
      if (dt > 0) {
        const bx = p.x - Math.sin(p.heading) * 1.6;
        const bz = p.z - Math.cos(p.heading) * 1.6;
        if (p.kind === 'ice') {
          this.particles.spark(bx, 1.1, bz, 0, 0, 0xcff4ff, 0.35);
          if (Math.random() < 0.5) this.particles.smoke(bx, 1.0, bz, 0, 0, 0xdff8ff, 0.8, 0.5);
        } else if (p.kind === 'boomerang') {
          if (Math.random() < 0.7) this.particles.spark(p.x, 1.1, p.z, 0, 0, 0xffe14d, 0.3);
        } else {
          this.particles.flame(bx, 1.0, bz, 0, 0, Math.sin(p.heading), Math.cos(p.heading));
          if (Math.random() < 0.6) this.particles.smoke(bx, 1.0, bz, 0, 0, 0xbbbbbb, 0.8, 0.6);
        }
      }
    }
    for (const [id, m] of this.projMeshes) {
      if (!seenP.has(id)) {
        this.scene.remove(m);
        m.traverse((o) => {
          const me = o as THREE.Mesh;
          if (me.geometry) me.geometry.dispose();
        });
        this.projMeshes.delete(id);
      }
    }

    this.syncCoins(t);

    // meteors: warning ring on the road + falling fireball
    const seenM = new Set<number>();
    for (const mt of race.meteors) {
      seenM.add(mt.id);
      let g = this.meteorMeshes.get(mt.id);
      if (!g) {
        g = this.makeMeteor(mt.r);
        g.position.set(mt.x, 0, mt.z);
        this.scene.add(g);
        this.meteorMeshes.set(mt.id, g);
      }
      const ring = g.getObjectByName('ring') as THREE.Mesh | undefined;
      if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.4 * Math.abs(Math.sin(t * 14));
      const fill = g.getObjectByName('fill') as THREE.Mesh | undefined;
      if (fill) fill.scale.setScalar(Math.max(0.05, 1 - mt.t / mt.total));
      const ball = g.getObjectByName('ball');
      if (ball) {
        ball.position.y = 1.2 + mt.t * 48;
        if (dt > 0) {
          this.particles.flame(mt.x, ball.position.y, mt.z, 0, 0, 0, -1);
          this.particles.smoke(mt.x, ball.position.y + 1, mt.z, 0, 0, 0x555555, 1.8, 0.7);
        }
      }
    }
    for (const [id, g] of this.meteorMeshes) {
      if (!seenM.has(id)) {
        this.scene.remove(g);
        g.traverse((o) => {
          const me = o as THREE.Mesh;
          if (me.geometry) me.geometry.dispose();
          if (me.material) (me.material as THREE.Material).dispose();
        });
        this.meteorMeshes.delete(id);
      }
    }
  }

  private makeOil(): THREE.Group {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(this.oilGeo, this.oilMat);
    disc.position.y = 0.08;
    const rim = new THREE.Mesh(this.oilRimGeo, this.oilRimMat);
    rim.position.y = 0.09;
    g.add(disc, rim);
    return g;
  }

  private makeMine(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.mineGeo, this.mineMat);
    body.position.y = 0.75;
    g.add(body);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const sp = new THREE.Mesh(this.spikeGeo, this.mineMat);
      sp.position.set(Math.cos(a) * 0.85, 0.75, Math.sin(a) * 0.85);
      sp.rotation.z = -Math.cos(a) * Math.PI / 2;
      sp.rotation.x = Math.sin(a) * Math.PI / 2;
      g.add(sp);
    }
    const top = new THREE.Mesh(this.spikeGeo, this.mineMat);
    top.position.y = 1.7;
    g.add(top);
    const light = new THREE.Mesh(this.lightGeo, this.mineLightMat);
    light.position.y = 1.65;
    light.name = 'mineLight';
    g.add(light);
    return g;
  }

  private makeBarrel(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.5, 16), new THREE.MeshStandardMaterial({ color: 0xb5651d, roughness: 0.75, metalness: 0.25 }));
    body.position.y = 0.75;
    body.rotation.z = Math.PI / 2;
    g.add(body);
    for (const y of [-0.45, 0, 0.45]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.07, 6, 20), new THREE.MeshStandardMaterial({ color: 0x4e342e, roughness: 0.6, metalness: 0.5 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.75 + y;
      band.rotation.z = 0;
      g.add(band);
    }
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0x1b1b1b }));
    skull.position.set(0, 1.4, 0.4);
    g.add(skull);
    return g;
  }

  private makeDecoy(): THREE.Group {
    const g = new THREE.Group();
    const cube = new THREE.Mesh(this.boxGeo, this.boxMat);
    cube.position.y = 0;
    g.add(cube);
    return g;
  }

  private coinMeshes = new Map<number, THREE.Object3D>();
  private coinGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 14);
  private coinMat = new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.9, roughness: 0.2, emissive: 0xa06a00, emissiveIntensity: 0.5 });

  private syncCoins(t: number) {
    const race = this.race;
    const seen = new Set<number>();
    for (const c of race.coins) {
      seen.add(c.id);
      let m = this.coinMeshes.get(c.id);
      if (!m) {
        m = new THREE.Group();
        const disc = new THREE.Mesh(this.coinGeo, this.coinMat);
        disc.rotation.x = Math.PI / 2;
        disc.name = 'disc';
        m.add(disc);
        m.position.set(c.x, 1, c.z);
        this.scene.add(m);
        this.coinMeshes.set(c.id, m);
      }
      const disc = m.getObjectByName('disc');
      if (disc) {
        disc.rotation.y = t * 4;
        disc.position.y = Math.sin(t * 3 + c.id) * 0.2;
      }
      m.scale.setScalar(1 + Math.sin(t * 5 + c.id) * 0.06);
    }
    for (const [id, m] of this.coinMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(m);
        this.coinMeshes.delete(id);
      }
    }
  }

  private makeMeteor(r: number): THREE.Group {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 0.78, r, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.position.y = 0.12;
    ring.name = 'ring';
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    fill.position.y = 0.11;
    fill.name = 'fill';
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    ball.name = 'ball';
    g.add(ring, fill, ball);
    return g;
  }

  private emitKartParticles(k: Kart, dt: number) {
    const cam = this.chase.camera.position;
    const dx = k.x - cam.x;
    const dz = k.z - cam.z;
    if (dx * dx + dz * dz > 140 * 140) return;
    const P = this.particles;
    const yaw = k.heading + k.slip;
    const sh = Math.sin(yaw);
    const ch = Math.cos(yaw);
    const rx = -ch;
    const rz = sh;
    const vx = Math.sin(k.heading) * k.speed;
    const vz = Math.cos(k.heading) * k.speed;
    const rate = dt * 60;

    const rearX = k.x - sh * 1.1;
    const rearZ = k.z - ch * 1.1;
    if (k.drifting && k.y < 0.4) {
      for (const s of [-1, 1]) {
        if (Math.random() < 0.7 * rate) P.smoke(rearX + rx * 1.15 * s, 0.35, rearZ + rz * 1.15 * s, vx, vz, 0xe8e8e8, 0.9, 0.7);
        if (k.driftLevel > 0 && Math.random() < 0.9 * rate) {
          const cols = [0, 0x4aa8ff, 0xffa030, 0xd050ff];
          P.spark(rearX + rx * 1.15 * s, 0.35, rearZ + rz * 1.15 * s, vx, vz, cols[k.driftLevel], 0.4);
        }
      }
    }
    if (k.boostT > 0 || k.starT > 0) {
      for (const s of [-1, 1]) {
        P.flame(k.x - sh * 2.2 + rx * 0.45 * s, 0.7 + k.y, k.z - ch * 2.2 + rz * 0.45 * s, vx, vz, sh, ch);
        if (Math.random() < 0.5 * rate) P.flame(k.x - sh * 2.3 + rx * 0.45 * s, 0.7 + k.y, k.z - ch * 2.3 + rz * 0.45 * s, vx, vz, sh, ch);
      }
    }
    if (k.offroad && k.speed > 10 && k.y < 0.4) {
      const ground = this.race.track.def.theme.ground;
      const col = (ground & 0xfefefe) >> 1 | 0x303030;
      for (const s of [-1, 1]) {
        if (Math.random() < 0.5 * rate) P.smoke(rearX + rx * 1.1 * s, 0.3, rearZ + rz * 1.1 * s, vx, vz, col, 1.1, 0.8);
      }
    }
    if (k.starT > 0 && Math.random() < 0.7 * rate) {
      const cols = [0xfff2a0, 0xa0fff0, 0xffa0f0, 0xa0b8ff];
      P.burst(k.x + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 1.2, k.z + (Math.random() - 0.5) * 2, 2, cols[Math.floor(Math.random() * 4)], 3, 0.35, 0.4);
    }
    if (k.spinT > 0 && Math.random() < 0.5 * rate) {
      P.smoke(k.x, 0.4, k.z, vx, vz, 0xdddddd, 1.0, 0.6);
    }
    if (k.shockT > 0 && Math.random() < 0.6 * rate) {
      P.spark(k.x + (Math.random() - 0.5) * 2, 1.5 + Math.random(), k.z + (Math.random() - 0.5) * 2, 0, 0, 0x7fe9ff, 0.35);
    }
    if (k.magnetT > 0 && Math.random() < 0.8 * rate) {
      P.spark(k.x + (Math.random() - 0.5) * 2.6, 1.0 + Math.random() * 1.4, k.z + (Math.random() - 0.5) * 2.6, 0, 0, 0xff5c8a, 0.4);
    }
    if (k.ghostT > 0 && Math.random() < 0.6 * rate) {
      P.smoke(k.x, 1.2 + Math.random(), k.z, 0, 0, 0xcfc2ff, 1.2, 0.8);
    }
    if (k.megaT > 0 && k.speed > 8 && k.y < 0.3 && Math.random() < 0.7 * rate) {
      for (const s2 of [-1, 1]) P.smoke(rearX + rx * 1.6 * s2, 0.3, rearZ + rz * 1.6 * s2, vx, vz, 0xb8a98a, 1.6, 0.9);
    }
    if (k.frozenT > 0 && Math.random() < 0.8 * rate) {
      P.spark(k.x + (Math.random() - 0.5) * 3, 0.6 + Math.random() * 2, k.z + (Math.random() - 0.5) * 3, 0, 0, 0xcff4ff, 0.35);
    }
    if (k.drafting && Math.random() < 0.9 * rate) {
      P.spark(k.x + sh * 1.5 + rx * (Math.random() - 0.5) * 2, 0.9, k.z + ch * 1.5 + rz * (Math.random() - 0.5) * 2, vx, vz, 0xffffff, 0.22);
    }
  }

  /* ------------------------------------------------------------ */

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    this.offs.forEach((f) => f());
    this.offs = [];
    audio.stopAll();
    this.models.forEach((m) => m.dispose());
    for (const m of this.projMeshes.values()) this.scene.remove(m);
    this.world.dispose();
    this.particles.dispose();
    this.boxGeo.dispose();
    this.boxMat.dispose();
    this.boxTex.dispose();
    this.oilGeo.dispose();
    this.oilMat.dispose();
    this.oilRimGeo.dispose();
    this.oilRimMat.dispose();
    this.mineGeo.dispose();
    this.spikeGeo.dispose();
    this.lightGeo.dispose();
    this.mineMat.dispose();
    this.mineLightMat.dispose();
    this.coinGeo.dispose();
    this.coinMat.dispose();
    for (const m of this.coinMeshes.values()) this.scene.remove(m);
    this.race.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

export const itemName = (i: ItemType) => ITEM_INFO[i].name;

registerDll({
  name: 'renderer.dll',
  version: '7.3.0',
  description: 'Three.js engine core: scene graph, fixed-step game loop, event wiring, HUD feed.',
  layer: 'render',
  sizeKB: 27,
  exports: ['GameEngine', 'HudState', 'ResultData'],
  stats: () => `${lastFps} fps, ${lastDrawCalls} draw calls, ${enginesCreated} engine(s) spawned`,
});
