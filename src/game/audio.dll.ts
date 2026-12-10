import { registerDll } from './registry.dll';
import { mulberry32 } from './mathx.dll';
import type { MusicDef } from './tracks.dll';

const MODES: Record<MusicDef['mode'], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 4, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

const PROGRESSIONS = [
  [0, 5, 3, 4],
  [0, 4, 5, 3],
  [0, 3, 5, 4],
  [0, 2, 3, 4],
];

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Song {
  def: MusicDef;
  scale: number[];
  prog: number[];
  lead: (number | null)[];
}

let sfxPlayed = 0;
let notesPlayed = 0;

class AudioEngine {
  ctx: AudioContext | null = null;
  muted = false;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private eng: { o1: OscillatorNode; o2: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private skid: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
  private rain: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private timer: number | undefined;
  private next = 0;
  private step = 0;
  private song: Song | null = null;

  get ready() {
    return !!this.ctx;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC() as AudioContext;
    } catch {
      return;
    }
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.9;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.32;
    this.musicBus.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  /* ---------- primitives ---------- */

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number, bus?: GainNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, f0: number, f1: number, type: BiquadFilterType = 'bandpass', when = 0, bus?: GainNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus ?? this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  /* ---------- engine + skid ---------- */

  startEngine() {
    const ctx = this.ctx;
    if (!ctx || this.eng) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    o1.connect(filter);
    o2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    o1.start();
    o2.start();
    this.eng = { o1, o2, filter, gain };

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const sf = ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 1700;
    sf.Q.value = 1.4;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    src.connect(sf);
    sf.connect(sg);
    sg.connect(this.sfxBus);
    src.start();
    this.skid = { src, filter: sf, gain: sg };

    const rs = ctx.createBufferSource();
    rs.buffer = this.noiseBuf;
    rs.loop = true;
    const rf = ctx.createBiquadFilter();
    rf.type = 'highpass';
    rf.frequency.value = 2600;
    const rg = ctx.createGain();
    rg.gain.value = 0;
    rs.connect(rf);
    rf.connect(rg);
    rg.connect(this.sfxBus);
    rs.start();
    this.rain = { src: rs, gain: rg };
  }

  setRain(level: number) {
    if (this.ctx && this.rain) this.rain.gain.gain.setTargetAtTime(level * 0.045, this.ctx.currentTime, 0.3);
  }

  setEngine(ratio: number, boosting: boolean, offroad: boolean, skidding: boolean, racing: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.eng) return;
    const t = ctx.currentTime;
    const r = Math.max(0, Math.min(1.3, ratio));
    const f = 52 + r * 150 + (boosting ? 26 : 0);
    this.eng.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.eng.o2.frequency.setTargetAtTime(f * 0.5 + (offroad ? Math.random() * 6 : 0), t, 0.05);
    this.eng.filter.frequency.setTargetAtTime(380 + r * 1500 + (boosting ? 500 : 0), t, 0.08);
    this.eng.gain.gain.setTargetAtTime(racing ? 0.035 + r * 0.04 : 0.025, t, 0.08);
    if (this.skid) {
      this.skid.gain.gain.setTargetAtTime(skidding ? 0.06 : offroad && r > 0.15 ? 0.03 : 0, t, 0.05);
      this.skid.filter.frequency.setTargetAtTime(offroad && !skidding ? 600 : 1700 + r * 500, t, 0.1);
    }
  }

  stopEngine() {
    if (this.eng) {
      try {
        this.eng.o1.stop();
        this.eng.o2.stop();
      } catch {
        /* already stopped */
      }
      this.eng = null;
    }
    if (this.skid) {
      try {
        this.skid.src.stop();
      } catch {
        /* already stopped */
      }
      this.skid = null;
    }
    if (this.rain) {
      try {
        this.rain.src.stop();
      } catch {
        /* already stopped */
      }
      this.rain = null;
    }
  }

  /* ---------- music ---------- */

  private buildSong(def: MusicDef): Song {
    const rnd = mulberry32(def.seed);
    const scale = MODES[def.mode];
    const prog = PROGRESSIONS[Math.floor(rnd() * PROGRESSIONS.length)];
    const lead: (number | null)[] = [];
    let deg = 7 + Math.floor(rnd() * 3);
    for (let bar = 0; bar < 4; bar++) {
      const chord = prog[bar];
      for (let s = 0; s < 16; s++) {
        if (s % 2 === 1) {
          lead.push(null);
          continue;
        }
        if (s === 0) deg = 7 + chord + [0, 2, 4][Math.floor(rnd() * 3)];
        else deg += [-2, -1, -1, 0, 1, 1, 2][Math.floor(rnd() * 7)];
        deg = Math.max(5, Math.min(13, deg));
        lead.push(rnd() < 0.18 ? null : deg);
      }
    }
    return { def, scale, prog, lead };
  }

  private noteOf(song: Song, deg: number) {
    const oct = Math.floor(deg / 7);
    return song.def.root + song.scale[((deg % 7) + 7) % 7] + 12 * oct;
  }

  startMusic(def: MusicDef) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.stopMusic();
    this.song = this.buildSong(def);
    this.next = ctx.currentTime + 0.15;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 30);
  }

  stopMusic() {
    if (this.timer !== undefined) {
      window.clearInterval(this.timer);
      this.timer = undefined;
    }
    this.song = null;
  }

  private schedule() {
    const ctx = this.ctx;
    const song = this.song;
    if (!ctx || !song || ctx.state !== 'running') return;
    const spb = 60 / song.def.bpm / 4;
    while (this.next < ctx.currentTime + 0.14) {
      this.playStep(song, this.step, this.next - ctx.currentTime);
      this.next += spb;
      this.step++;
    }
  }

  private playStep(song: Song, step: number, when: number) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = song.prog[bar];
    const mb = this.musicBus;
    notesPlayed++;
    // drums
    if (s % 4 === 0) this.tone(150, 0.16, 'sine', 0.55, when, 42, mb);
    if (s === 4 || s === 12) this.noise(0.14, 0.22, 2400, 900, 'bandpass', when, mb);
    if (s % 2 === 0) this.noise(0.04, s % 4 === 2 ? 0.07 : 0.04, 7000, 6000, 'highpass', when, mb);
    // bass
    if (s % 4 === 0 || s === 10 || s === 14) {
      this.tone(mtof(this.noteOf(song, chord) - 24), 0.22, 'triangle', 0.32, when, undefined, mb);
    }
    // arp
    const arp = [0, 2, 4, 7][s % 4];
    this.tone(mtof(this.noteOf(song, chord + arp) - 12), 0.1, 'square', 0.035, when, undefined, mb);
    // lead
    const l = song.lead[step % 64];
    if (l !== null && l !== undefined) {
      this.tone(mtof(this.noteOf(song, l)), 0.2, 'square', 0.06, when, undefined, mb);
      this.tone(mtof(this.noteOf(song, l)) * 2.005, 0.12, 'triangle', 0.025, when, undefined, mb);
    }
  }

  /* ---------- sound effects ---------- */

  sfx(name: string, vol = 1, pitch = 1) {
    if (!this.ctx || this.muted || vol <= 0.02) return;
    sfxPlayed++;
    const v = vol;
    switch (name) {
      case 'count':
        this.tone(440 * pitch, 0.25, 'square', 0.18 * v);
        break;
      case 'go':
        this.tone(880, 0.6, 'square', 0.2 * v);
        this.tone(1320, 0.6, 'triangle', 0.12 * v);
        break;
      case 'pickup':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'square', 0.12 * v, i * 0.045));
        break;
      case 'itemget':
        this.tone(988, 0.1, 'triangle', 0.2 * v);
        this.tone(1319, 0.25, 'triangle', 0.2 * v, 0.08);
        break;
      case 'boost':
        this.noise(0.6, 0.35 * v, 500, 4500, 'bandpass');
        this.tone(180, 0.5, 'sawtooth', 0.12 * v, 0, 720);
        break;
      case 'hop':
        this.tone(320, 0.12, 'square', 0.1 * v, 0, 520);
        break;
      case 'level':
        this.tone(660 * pitch, 0.12, 'triangle', 0.18 * v);
        this.tone(990 * pitch, 0.12, 'triangle', 0.14 * v, 0.06);
        break;
      case 'hit':
        this.tone(520, 0.7, 'sawtooth', 0.22 * v, 0, 90);
        this.noise(0.35, 0.3 * v, 3000, 300, 'lowpass');
        break;
      case 'explosion':
        this.noise(0.8, 0.55 * v, 1800, 90, 'lowpass');
        this.tone(110, 0.5, 'sine', 0.5 * v, 0, 35);
        break;
      case 'bump':
        this.tone(90, 0.12, 'sine', 0.35 * v, 0, 50);
        this.noise(0.08, 0.15 * v, 1200, 400, 'lowpass');
        break;
      case 'wall':
        this.noise(0.18, 0.28 * v, 900, 200, 'lowpass');
        this.tone(70, 0.15, 'sine', 0.3 * v, 0, 40);
        break;
      case 'shield':
        this.tone(1200, 0.25, 'triangle', 0.2 * v, 0, 300);
        this.noise(0.2, 0.15 * v, 6000, 2000, 'highpass');
        break;
      case 'shock':
        this.noise(0.9, 0.45 * v, 8000, 200, 'bandpass');
        this.tone(1500, 0.7, 'sawtooth', 0.15 * v, 0, 100);
        break;
      case 'launch':
        this.noise(0.4, 0.25 * v, 1200, 3500, 'bandpass');
        this.tone(300, 0.3, 'sawtooth', 0.1 * v, 0, 900);
        break;
      case 'drop':
        this.tone(300, 0.15, 'sine', 0.2 * v, 0, 120);
        break;
      case 'aura':
        [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.15, 'square', 0.1 * v, i * 0.05));
        break;
      case 'lap':
        [659, 784, 988].forEach((f, i) => this.tone(f, 0.16, 'square', 0.14 * v, i * 0.08));
        break;
      case 'final':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 'square', 0.16 * v, i * 0.09));
        break;
      case 'finish':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'square', 0.16 * v, i * 0.11));
        break;
      case 'freeze':
        this.noise(0.5, 0.35 * v, 7000, 1500, 'highpass');
        [1568, 1319, 1047, 880].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.14 * v, i * 0.05));
        break;
      case 'boomerang':
        this.noise(0.5, 0.22 * v, 900, 2600, 'bandpass');
        this.noise(0.5, 0.18 * v, 2600, 700, 'bandpass', 0.45);
        break;
      case 'mine':
        this.tone(900, 0.06, 'square', 0.14 * v);
        this.tone(900, 0.06, 'square', 0.14 * v, 0.14);
        break;
      case 'magnet':
        this.tone(120, 0.9, 'sawtooth', 0.12 * v, 0, 520);
        this.tone(180, 0.9, 'square', 0.06 * v, 0, 780);
        break;
      case 'ghost':
        this.tone(900, 0.7, 'sine', 0.16 * v, 0, 260);
        this.tone(1200, 0.7, 'sine', 0.08 * v, 0.05, 340);
        break;
      case 'mega':
        this.tone(70, 0.9, 'sawtooth', 0.28 * v, 0, 190);
        this.noise(0.7, 0.3 * v, 300, 1200, 'lowpass');
        break;
      case 'ink':
        this.noise(0.45, 0.4 * v, 1400, 200, 'lowpass');
        this.tone(220, 0.3, 'sine', 0.2 * v, 0, 90);
        break;
      case 'meteor':
        this.tone(1800, 1.2, 'sine', 0.1 * v, 0, 120);
        this.noise(1.2, 0.12 * v, 4000, 500, 'bandpass');
        break;
      case 'thunder':
        this.noise(1.6, 0.6 * v, 1200, 60, 'lowpass');
        this.tone(60, 1.2, 'sine', 0.4 * v, 0, 28);
        break;
      case 'event':
        [880, 660, 880, 660].forEach((f, i) => this.tone(f, 0.14, 'square', 0.14 * v, i * 0.15));
        break;
      case 'style':
        this.tone(1568, 0.06, 'triangle', 0.08 * v);
        break;
      case 'draft':
        this.noise(0.4, 0.18 * v, 600, 3000, 'bandpass');
        break;
      case 'ui':
        this.tone(740, 0.07, 'square', 0.1 * v);
        break;
      case 'select':
        this.tone(520, 0.08, 'square', 0.1 * v);
        this.tone(780, 0.1, 'square', 0.1 * v, 0.06);
        break;
    }
  }

  stopAll() {
    this.stopMusic();
    this.stopEngine();
  }
}

export const audio = new AudioEngine();

registerDll({
  name: 'audio.dll',
  version: '4.0.0',
  description: 'Web Audio synth: engine & skid loops, SFX bank and procedural per-track chiptune.',
  layer: 'audio',
  sizeKB: 24,
  exports: ['audio', 'AudioEngine'],
  stats: () => `${audio.ready ? 'context live' : 'context idle'}, ${sfxPlayed} sfx, ${notesPlayed} notes`,
});
