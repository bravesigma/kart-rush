import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ROSTER, getRacer } from '../game/characters.dll';
import { buildKartModel, type KartModel } from '../game/karts3d.dll';
import { BOLT_CALLOUTS, BOLT_SPECS } from '../game/bolt3d.dll';
import { REGULATOR_CALLOUTS, REGULATOR_SPECS } from '../game/regulator3d.dll';
import { BLUECOMET_CALLOUTS, BLUECOMET_SPECS } from '../game/bluecomet3d.dll';
import { studioEnv, triCount } from '../game/forge.dll';
import { registerDll } from '../game/registry.dll';
import type { Kart } from '../game/types';

registerDll({
  name: 'garage.dll',
  version: '1.0.0',
  description: 'Showroom: orbit camera, presets per assembly, wireframe, boost demo, paint swatches and live triangle counts.',
  layer: 'ui',
  sizeKB: 14,
  exports: ['Garage'],
  stats: () => 'studio lights on',
});

interface View {
  id: string;
  label: string;
  t: [number, number, number];
  r: number;
  az: number;
  el: number;
}

const VIEWS: View[] = [
  { id: 'hero', label: 'Hero 3/4', t: [0, 0.9, 0.3], r: 10.5, az: 0.8, el: 0.2 },
  { id: 'rear34', label: 'Rear 3/4', t: [0, 1.0, -0.5], r: 9.5, az: 2.5, el: 0.25 },
  { id: 'side', label: 'Profile', t: [0, 0.95, 0], r: 12.5, az: 1.571, el: 0.04 },
  { id: 'top', label: 'Top', t: [0, 0.8, 0], r: 12, az: 0.2, el: 1.35 },
  { id: 'cockpit', label: 'Cockpit', t: [0, 1.35, 0.05], r: 2.9, az: 0.45, el: 0.55 },
  { id: 'driver', label: 'Driver', t: [0, 1.6, -0.05], r: 2.1, az: 0.7, el: 0.12 },
  { id: 'engine', label: 'Engine', t: [0, 1.2, -0.95], r: 4.2, az: 2.5, el: 0.4 },
  { id: 'wing', label: 'Wing', t: [0, 1.95, -2.7], r: 5.2, az: 2.6, el: 0.15 },
  { id: 'rearWheel', label: 'Rear wheel', t: [1.04, 0.7, -1.74], r: 3.4, az: 1.35, el: 0.12 },
  { id: 'frontWheel', label: 'Front wheel', t: [0.7, 0.3, 2.4], r: 2.6, az: 1.0, el: 0.1 },
  { id: 'nose', label: 'Nose', t: [0, 0.5, 3.0], r: 4.8, az: 0.4, el: 0.2 },
];

const PAINTS = [
  { name: 'Voltage', color: 0xfdd835, accent: 0x212121, helmet: 0xf9a825, css: '#fdd835' },
  { name: 'Crimson', color: 0xe53935, accent: 0x111111, helmet: 0xc62828, css: '#e53935' },
  { name: 'Cyan Pulse', color: 0x00bcd4, accent: 0x0b1020, helmet: 0x00838f, css: '#00bcd4' },
  { name: 'Magenta', color: 0xe91e8c, accent: 0x1a0a22, helmet: 0xad1457, css: '#e91e8c' },
  { name: 'Stealth', color: 0x2a2d36, accent: 0xffd23f, helmet: 0x3a3f4a, css: '#2a2d36' },
  { name: 'Pearl', color: 0xf2f4f8, accent: 0x2a6bff, helmet: 0xdfe6f0, css: '#f2f4f8' },
  { name: 'Toxic', color: 0x9be000, accent: 0x101810, helmet: 0x6aa800, css: '#9be000' },
];

const BGS = [
  'radial-gradient(ellipse at 50% 38%, #26315c 0%, #10142e 55%, #05060f 100%)',
  'radial-gradient(ellipse at 50% 40%, #ff9a5a 0%, #7b2f6e 50%, #14091f 100%)',
  'radial-gradient(ellipse at 50% 40%, #1c6c8a 0%, #43125e 50%, #07030f 100%)',
];

const wrap = (a: number) => ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

type Demo = 'idle' | 'roll' | 'boost';

export function Garage({ onClose, onRoadmap }: { onClose: () => void; onRoadmap: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [racerId, setRacerId] = useState('bolt');
  const [paint, setPaint] = useState(0);
  const [view, setView] = useState('hero');
  const [turn, setTurn] = useState(true);
  const [wire, setWire] = useState(false);
  const [demo, setDemo] = useState<Demo>('idle');
  const [bg, setBg] = useState(0);
  const [info, setInfo] = useState({ tris: 0, meshes: 0, name: '' });
  const [panel, setPanel] = useState(true);
  const api = useRef<{ load: (id: string, p: number) => void; goto: (v: View) => void } | null>(null);
  const flags = useRef({ turn: true, wire: false, demo: 'idle' as Demo, bg: 0 });
  flags.current = { turn, wire, demo, bg };

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environment = studioEnv();
    scene.environmentIntensity = 0.22;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1d28, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(6, 9, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7fb0ff, 2.2);
    rim.position.set(-7, 5, -6);
    scene.add(rim);
    const warm = new THREE.PointLight(0xffb060, 30, 30);
    warm.position.set(4, 2.5, -4);
    scene.add(warm);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x080a12, metalness: 0.6, roughness: 0.38 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 96).rotateX(-Math.PI / 2), floorMat);
    scene.add(floor);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.035, 8, 160).rotateX(Math.PI / 2), ringMat);
    ring.position.y = 0.01;
    scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.02, 8, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.6 }));
    ring2.position.y = 0.01;
    scene.add(ring2);

    const o = { az: 0.8, el: 0.2, r: 10.5, tx: 0, ty: 0.9, tz: 0.3, gaz: 0.8, gel: 0.2, gr: 10.5, gtx: 0, gty: 0.9, gtz: 0.3 };
    let model: KartModel | null = null;
    let wireApplied = false;
    let fake: Kart | null = null;
    let wheelRot = 0;

    const applyWire = (on: boolean) => {
      wireApplied = on;
      if (!model) return;
      model.root.traverse((ob) => {
        const m = ob as THREE.Mesh;
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (!mat) return;
        (Array.isArray(mat) ? mat : [mat]).forEach((x) => ((x as THREE.MeshBasicMaterial).wireframe = on));
      });
    };

    const load = (id: string, p: number) => {
      if (model) {
        scene.remove(model.root);
        model.dispose();
        model = null;
      }
      const r = getRacer(id);
      const pal = PAINTS[p];
      const hero = r.design === 'voltstreak' || r.design === 'regulator' || r.design === 'bluecomet';
      const m = buildKartModel({
        color: hero ? pal.color : r.color,
        accent: hero ? pal.accent : r.accent,
        helmet: hero ? pal.helmet : r.helmet,
        suit: r.suit,
        design: r.design,
        number: r.number,
      });
      m.tune?.(false);
      m.root.scale.setScalar(hero ? 1 : 1.5);
      scene.add(m.root);
      model = m;
      fake = { wheelRot: 0, boostT: 0, starT: 0, frozenT: 0, speed: 0, input: { brake: 0 } } as unknown as Kart;
      const st = m.info ?? { name: r.ride, ...triCount(m.root) };
      setInfo({ tris: st.tris, meshes: st.meshes, name: st.name });
      applyWire(flags.current.wire);
    };

    const goto = (v: View) => {
      o.gaz = o.az + wrap(v.az - o.az);
      o.gel = v.el;
      o.gr = v.r;
      o.gtx = v.t[0];
      o.gty = v.t[1];
      o.gtz = v.t[2];
    };
    api.current = { load, goto };
    (window as unknown as { __garage?: { snap: () => void } }).__garage = {
      snap: () => Object.assign(o, { az: o.gaz, el: o.gel, r: o.gr, tx: o.gtx, ty: o.gty, tz: o.gtz }),
    };
    load('bolt', 0);

    // pointer orbit + wheel zoom
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      o.gaz -= (e.clientX - lx) * 0.006;
      o.gel = Math.max(-0.05, Math.min(1.45, o.gel + (e.clientY - ly) * 0.005));
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = () => (dragging = false);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      o.gr = Math.max(1.6, Math.min(22, o.gr * Math.exp(e.deltaY * 0.001)));
    };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('wheel', wheel, { passive: false });

    const resize = () => {
      const w = host.clientWidth || 800;
      const h = host.clientHeight || 600;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const f = flags.current;
      if (f.turn && !dragging) o.gaz += dt * 0.35;
      const k = Math.min(1, dt * 6);
      o.az += (o.gaz - o.az) * k;
      o.el += (o.gel - o.el) * k;
      o.r += (o.gr - o.r) * k;
      o.tx += (o.gtx - o.tx) * k;
      o.ty += (o.gty - o.ty) * k;
      o.tz += (o.gtz - o.tz) * k;
      camera.position.set(o.tx + o.r * Math.sin(o.az) * Math.cos(o.el), o.ty + o.r * Math.sin(o.el), o.tz + o.r * Math.cos(o.az) * Math.cos(o.el));
      camera.lookAt(o.tx, o.ty, o.tz);
      rim.color.set(f.bg === 1 ? 0xffa060 : f.bg === 2 ? 0xff5ce1 : 0x7fb0ff);

      if (wireApplied !== f.wire) applyWire(f.wire);
      if (model && fake) {
        const speed = f.demo === 'idle' ? 0 : f.demo === 'roll' ? 24 : 55;
        wheelRot += (speed * dt) / 0.55;
        fake.wheelRot = wheelRot;
        fake.speed = speed;
        fake.boostT = f.demo === 'boost' ? 1 : 0;
        if (model.tick) model.tick(fake, now / 1000, dt);
        else for (const w of model.wheels) w.rotation.x = wheelRot;
        for (const fl of model.flames) {
          fl.visible = f.demo === 'boost';
          if (fl.visible) fl.scale.set(1 + Math.random() * 0.2, 0.9 + Math.random() * 0.7, 1 + Math.random() * 0.2);
        }
        model.steering.rotation.z = Math.sin(now / 900) * 0.5 * (f.demo === 'idle' ? 0 : 1);
        model.frontPivots.forEach((p) => (p.rotation.y = Math.sin(now / 900) * 0.2 * (f.demo === 'idle' ? 0 : 1)));
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    const key2 = (e: KeyboardEvent) => {
      if (e.code === 'Escape') onClose();
    };
    window.addEventListener('keydown', key2);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', key2);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', down);
      renderer.domElement.removeEventListener('pointermove', move);
      renderer.domElement.removeEventListener('pointerup', up);
      renderer.domElement.removeEventListener('wheel', wheel);
      if (model) model.dispose();
      floor.geometry.dispose();
      floorMat.dispose();
      ring.geometry.dispose();
      ringMat.dispose();
      ring2.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.load(racerId, paint);
  }, [racerId, paint]);

  useEffect(() => {
    const v = VIEWS.find((x) => x.id === view);
    if (v) api.current?.goto(v);
  }, [view]);

  const r = getRacer(racerId);
  const hero = r.design === 'voltstreak' || r.design === 'regulator' || r.design === 'bluecomet';

  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-bold transition active:scale-95 ${on ? 'border-yellow-300 bg-yellow-300 text-slate-900' : 'border-white/25 bg-black/40 text-white/85 hover:bg-white/15'}`;

  return (
    <div className="absolute inset-0 z-50 text-white" style={{ background: BGS[bg] }}>
      <div ref={hostRef} className="absolute inset-0" />

      {/* header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-4">
        <div className="pointer-events-auto flex items-center gap-3">
          <button onClick={onClose} className="rounded-xl bg-black/50 px-4 py-2 font-display text-sm backdrop-blur hover:bg-black/70 active:scale-95">
            ◀ BACK
          </button>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.35em] text-cyan-300/80">{hero ? 'hero asset #1' : 'standard model'}</div>
            <div className="font-display text-2xl leading-none sm:text-4xl" style={{ textShadow: '0 4px 0 rgba(0,0,0,0.5)' }}>
              {r.ride.toUpperCase()}
            </div>
            <div className="mt-1 text-xs text-white/70">
              {r.full} · #{String(r.number).padStart(2, '0')} · {r.tagline}
            </div>
            <div className="max-w-[420px] text-[11px] italic text-white/55">{r.vibe}</div>
          </div>
        </div>
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <button className={chip(turn)} onClick={() => setTurn(!turn)}>
            ⟳ Turntable
          </button>
          <button className={chip(wire)} onClick={() => setWire(!wire)}>
            ▦ Wireframe
          </button>
          {(['idle', 'roll', 'boost'] as Demo[]).map((d) => (
            <button key={d} className={chip(demo === d)} onClick={() => setDemo(d)}>
              {d === 'idle' ? '■ Idle' : d === 'roll' ? '▶ Roll' : '🔥 Boost + DRS'}
            </button>
          ))}
          <button className={chip(false)} onClick={() => setBg((bg + 1) % BGS.length)}>
            🎨 Backdrop
          </button>
          <button className={chip(false)} onClick={onRoadmap}>
            🗺 Roadmap
          </button>
        </div>
      </div>

      {/* roster */}
      <div className="pointer-events-none absolute left-4 top-28 hidden max-h-[56vh] w-[170px] flex-col gap-1 overflow-y-auto sm:flex">
        <div className="pointer-events-auto flex flex-col gap-1 rounded-2xl bg-black/45 p-2 backdrop-blur">
          <div className="px-1 text-[10px] font-bold uppercase tracking-widest text-white/55">Garage</div>
          {ROSTER.map((x) => (
            <button
              key={x.id}
              onClick={() => setRacerId(x.id)}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-left text-xs font-bold transition ${racerId === x.id ? 'bg-yellow-300 text-slate-900' : 'text-white/85 hover:bg-white/10'}`}
            >
              <span className="h-3 w-3 rounded-full border border-black/40" style={{ background: '#' + x.color.toString(16).padStart(6, '0') }} />
              <span className="flex-1 truncate">{x.name}</span>
              {x.design === 'voltstreak' && <span title="hero model">★</span>}
            </button>
          ))}
        </div>
        {hero && (
          <div className="pointer-events-auto mt-2 rounded-2xl bg-black/45 p-2 backdrop-blur">
            <div className="px-1 text-[10px] font-bold uppercase tracking-widest text-white/55">Paint</div>
            <div className="mt-1 grid grid-cols-4 gap-1.5 px-1">
              {PAINTS.map((p, i) => (
                <button
                  key={p.name}
                  title={p.name}
                  onClick={() => setPaint(i)}
                  className={`h-7 w-7 rounded-full border-2 transition hover:scale-110 ${paint === i ? 'border-white' : 'border-black/50'}`}
                  style={{ background: p.css }}
                />
              ))}
            </div>
            <div className="mt-1 px-1 text-[10px] text-white/60">{PAINTS[paint].name}</div>
          </div>
        )}
      </div>

      {/* spec panel */}
      <div className="pointer-events-none absolute right-4 top-28 hidden w-[310px] sm:block">
        <div className="pointer-events-auto rounded-2xl bg-black/50 p-3 backdrop-blur">
          <button onClick={() => setPanel(!panel)} className="flex w-full items-center justify-between text-left">
            <span className="font-display text-sm">{hero ? 'SPEC SHEET' : 'ABOUT THIS MODEL'}</span>
            <span className="text-xs text-white/60">{panel ? '▾' : '▸'}</span>
          </button>
          {panel && hero && (
            <>
              <dl className="mt-2 space-y-1.5">
                {(r.design === 'regulator' ? REGULATOR_SPECS : r.design === 'bluecomet' ? BLUECOMET_SPECS : BOLT_SPECS).map(([k, v]) => (
                  <div key={k} className="text-[11px] leading-snug">
                    <dt className="font-bold uppercase tracking-widest text-yellow-300/90">{k}</dt>
                    <dd className="text-white/75">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 text-[10px] font-bold uppercase tracking-widest text-white/50">Tour</div>
              <div className="mt-1 grid gap-1">
                {(r.design === 'regulator' ? REGULATOR_CALLOUTS : r.design === 'bluecomet' ? BLUECOMET_CALLOUTS : BOLT_CALLOUTS).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setView(c.view)}
                    className={`rounded-lg px-2 py-1.5 text-left transition ${view === c.view ? 'bg-yellow-300/20 ring-1 ring-yellow-300/60' : 'bg-white/5 hover:bg-white/10'}`}
                  >
                    <div className="text-xs font-bold">{c.title}</div>
                    <div className="text-[10px] leading-snug text-white/60">{c.text}</div>
                  </button>
                ))}
              </div>
            </>
          )}
          {panel && !hero && (
            <p className="mt-2 text-xs leading-relaxed text-white/70">
              This is a standard-detail chassis. Bolt, Blackwell and Kuro are already on the hero-model pass; the rest are queued in the roadmap.
            </p>
          )}
        </div>
      </div>

      {/* views */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-4">
        <div className="pointer-events-auto flex max-w-full flex-wrap justify-center gap-1.5">
          {VIEWS.map((v) => (
            <button key={v.id} className={chip(view === v.id)} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
        <div className="rounded-full bg-black/45 px-4 py-1 text-[11px] font-semibold text-white/70 backdrop-blur">
          drag to orbit · scroll to zoom · {info.tris.toLocaleString()} triangles · {info.meshes} meshes · {info.name}
        </div>
      </div>
    </div>
  );
}
