import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { audio } from '../game/audio.dll';
import { loadSave } from '../game/save.dll';
import { ACHIEVEMENTS } from '../game/achievements.dll';
import { getRacer } from '../game/characters.dll';
import { listDlls } from '../game/registry.dll';
import { buildKartModel, type KartModel } from '../game/karts3d.dll';
import { studioEnv } from '../game/forge.dll';
import type { Kart } from '../game/types';

function StatBar({ label, value, max = 5, color }: { label: string; value: number; max?: number; color: string }) {
  return (
    <div className="flex items-center gap-2 mb-1">
      <div className="w-16 text-[9px] font-black uppercase tracking-widest text-white/50 text-right">{label}</div>
      <div className="flex-1 flex gap-0.5 h-1.5 bg-black/40 p-0.5 rounded-sm skew-x-[-12deg]">
        {Array.from({ length: max }).map((_, i) => (
          <div
            key={i}
            className="flex-1 h-full"
            style={{
              backgroundColor: i < value ? color : 'transparent',
              boxShadow: i < value ? `0 0 8px ${color}80` : 'none',
              opacity: i < value ? 1 : 0.2
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function TitleScreen({
  onGP,
  onQuick,
  onModules,
  onAchievements,
  onGarage,
  onRoadmap,
}: {
  onGP: () => void;
  onQuick: () => void;
  onModules: () => void;
  onAchievements: () => void;
  onGarage: () => void;
  onRoadmap: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [sceneOk, setSceneOk] = useState(true);
  const save = useMemo(() => loadSave(), []);
  const driver = getRacer(save.racer);
    const unlocked = ACHIEVEMENTS.filter((a) => save.unlocked.includes(a.id)).length;
    const modCount = useMemo(() => listDlls().length, []);

  // 3D Cinematic Background Setup
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    let raf = 0;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
      host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070a);
    scene.fog = new THREE.FogExp2(0x05070a, 0.04);
    
    // Environment
    scene.environment = studioEnv();
    scene.environmentIntensity = 0.3;

    // Lighting (Cinematic high contrast)
    const hemi = new THREE.HemisphereLight(0x223344, 0x05070a, 0.4);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight(0xffffff, 400);
    keyLight.position.set(5, 8, 5);
    keyLight.angle = Math.PI / 6;
    keyLight.penumbra = 0.8;
    scene.add(keyLight);

    const rimLight = new THREE.SpotLight(0x00e5ff, 500);
    rimLight.position.set(-6, 4, -8);
    rimLight.angle = Math.PI / 4;
    rimLight.penumbra = 1;
    scene.add(rimLight);

    const warmFill = new THREE.PointLight(0xff5500, 150, 20);
    warmFill.position.set(4, 1, -4);
    scene.add(warmFill);

    // Showroom Floor (Glossy concrete/tiles)
    const floorGeo = new THREE.PlaneGeometry(60, 60);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({ 
      color: 0x0a0c12, 
      roughness: 0.15, 
      metalness: 0.8,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    scene.add(floor);
    
    // Add shadow catcher under kart
    const shadowTex = document.createElement('canvas');
    shadowTex.width = 128; shadowTex.height = 128;
    const ctx = shadowTex.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 9).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowTex), transparent: true, depthWrite: false })
    );
    shadowPlane.position.y = 0.005;
    scene.add(shadowPlane);

    // Neon Accents on the floor
    const ringGeo = new THREE.RingGeometry(4.8, 5.0, 64).rotateX(-Math.PI/2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.6 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.01;
    scene.add(ring);

    const ring2 = new THREE.Mesh(new THREE.RingGeometry(6.5, 6.6, 64).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial({ color: 0xff2bd6, transparent: true, opacity: 0.3 }));
    ring2.position.y = 0.01;
    scene.add(ring2);

    // Load Kart Model
    let model: KartModel | null = null;
    const hero = driver.design === 'voltstreak' || driver.design === 'regulator' || driver.design === 'bluecomet';
      try {
        model = buildKartModel({
          color: driver.color,
          accent: driver.accent,
          helmet: driver.helmet,
          suit: driver.suit,
          design: driver.design,
          number: driver.number,
        });
      } catch (heroError) {
        console.error('TitleScreen hero build failed, falling back to roadster:', heroError);
        model = buildKartModel({
          color: driver.color,
          accent: driver.accent,
          helmet: driver.helmet,
          suit: driver.suit,
          design: 'roadster',
          number: driver.number,
        });
      }
    model.tune?.(true); // Night mode lighting tuning
    model.root.scale.setScalar(hero ? 0.9 : 1.3);
    
    // Position kart nicely
    model.root.position.set(0, 0, 0);
    scene.add(model.root);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    
    let fakeKart = { wheelRot: 0, boostT: 0, starT: 0, frozenT: 0, speed: 0, input: { brake: 0 } } as unknown as Kart;
    
    const resize = () => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer!.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const time = t / 1000;
      const dt = 1/60;

      // Cinematic slow orbit
      const radius = 9.5;
      const speed = 0.12;
      const angle = time * speed + 0.5; // Start offset
      
      camera.position.x = Math.sin(angle) * radius;
      camera.position.z = Math.cos(angle) * radius;
      camera.position.y = 1.2 + Math.sin(time * 0.3) * 0.3;
      camera.lookAt(0, 0.5, 0);

      // Pulse neon rings
      ringMat.opacity = 0.4 + Math.sin(time * 2) * 0.2;

      // Slight idle animation for the kart
      if (model && model.tick) {
        fakeKart.wheelRot = time * 2; // slow roll
        model.tick(fakeKart, time, dt);
      } else if (model) {
         for (const w of model.wheels) w.rotation.x = time * 2;
      }

      renderer!.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        if (model) model.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        (shadowPlane.material as THREE.MeshBasicMaterial).map?.dispose();
        (shadowPlane.material as THREE.MeshBasicMaterial).dispose();
        shadowPlane.geometry.dispose();
        ringGeo.dispose();
        ringMat.dispose();
        ring2.geometry.dispose();
        (ring2.material as THREE.Material).dispose();
        renderer?.dispose();
        renderer?.forceContextLoss();
        if (renderer?.domElement && renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      };
    } catch (e) {
      console.error('TitleScreen scene init failed:', e);
      setSceneOk(false);
      try {
        renderer?.dispose();
        renderer?.forceContextLoss();
        if (renderer?.domElement && renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      } catch {
        /* noop */
      }
      return () => {};
    }
  }, [driver]);

  // CSS classes for UI
  const btnSkew = 'transform skew-x-[-10deg]';
  const unskew = 'transform skew-x-[10deg]';
  
  const menuBtn = `group relative overflow-hidden bg-white/5 border border-white/20 backdrop-blur-md transition-all hover:bg-white/15 active:scale-95 flex items-center ${btnSkew}`;
  const primaryBtn = `group relative overflow-hidden bg-gradient-to-r from-green-500 to-emerald-400 text-slate-900 border-2 border-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.4)] transition-all hover:brightness-125 active:scale-95 flex items-center justify-center ${btnSkew}`;
  const secondaryBtn = `group relative overflow-hidden bg-gradient-to-r from-orange-500 to-amber-400 text-slate-900 border-2 border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.4)] transition-all hover:brightness-125 active:scale-95 flex items-center justify-center ${btnSkew}`;

  return (
    <div className="absolute inset-0 overflow-hidden bg-black text-white font-body selection:bg-cyan-500">
      {/* 3D Background Container */}
      <div ref={hostRef} className="absolute inset-0 z-0" />
      {!sceneOk && (
        <div className="absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_30%,#1f2e57_0%,#0a0c15_58%,#000_100%)]" />
      )}
      
      {/* Overlay Vignette/Scanlines */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-40 bg-[radial-gradient(ellipse_at_center,transparent_0%,#000_100%)]" />
      <div className="absolute inset-0 z-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(rgba(255,255,255,0)_50%,rgba(0,0,0,1)_50%)] bg-[length:100%_4px]" />

      {/* UI Layer */}
      <div className="relative z-10 w-full h-full flex flex-col justify-between p-6 pointer-events-none">
        
        {/* Top Header Bar */}
        <div className="flex justify-between items-start pointer-events-auto">
          {/* Top Left: Title & Version */}
          <div className="flex flex-col">
            <div className={`font-display italic tracking-[0.2em] text-cyan-400 text-sm ${btnSkew}`}>
              <div className={unskew}>TURBO</div>
            </div>
            <div className={`font-display italic text-5xl md:text-6xl text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.5)] ${btnSkew}`}>
              <div className={unskew}>KART RUSH</div>
            </div>
            <div className="text-[10px] font-bold text-white/50 tracking-widest mt-1 ml-2">V1.0.26 // {modCount} MODULES</div>
          </div>

          {/* Top Right: Player Mini-Profile */}
          <div className={`bg-black/40 border border-white/10 backdrop-blur-md p-3 flex items-center gap-4 ${btnSkew}`}>
            <div className={unskew + " flex items-center gap-4"}>
              <div className="text-right">
                <div className="text-[10px] font-black uppercase text-cyan-400 tracking-widest">Driver Profile</div>
                <div className="font-display text-xl">{driver.name}</div>
                <div className="text-[10px] text-white/60">WINS: {save.wins} / RACES: {save.races}</div>
              </div>
              <div className="w-12 h-12 rounded-full border-2 border-cyan-400 overflow-hidden flex items-center justify-center bg-slate-800" style={{ boxShadow: '0 0 15px rgba(34,211,238,0.4)' }}>
                <span className="font-display text-2xl" style={{ color: '#' + driver.color.toString(16).padStart(6, '0') }}>{driver.name[0]}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center/Bottom Content */}
        <div className="flex justify-between items-end w-full h-full pb-4">
          
          {/* Left Panel: Secondary Navigation & Car Stats */}
          <div className="flex flex-col gap-6 w-[320px] pointer-events-auto">
            {/* Car Info Box */}
            <div className={`bg-gradient-to-b from-black/60 to-black/20 border-l-4 border-cyan-400 p-4 backdrop-blur-md shadow-2xl ${btnSkew}`}>
              <div className={unskew}>
                <div className="text-[10px] font-black text-cyan-400 tracking-[0.2em] mb-1">SELECTED VEHICLE</div>
                <div className="font-display text-3xl mb-1 truncate text-white drop-shadow-md">{driver.ride}</div>
                <div className="text-[11px] text-white/60 font-bold uppercase tracking-widest mb-4 border-b border-white/10 pb-2">CLASS: {driver.design}</div>
                
                <StatBar label="SPEED" value={driver.speed} color="#34d399" />
                <StatBar label="ACCEL" value={driver.accel} color="#fbbf24" />
                <StatBar label="HANDLING" value={driver.handling} color="#38bdf8" />
                <StatBar label="WEIGHT" value={driver.weight} color="#a78bfa" />
              </div>
            </div>

            {/* Nav Menu */}
            <div className="flex flex-col gap-3 ml-4">
              <button onClick={() => { audio.sfx('ui'); onGarage(); }} className={`${menuBtn} h-12 px-6 border-l-4 border-l-yellow-400`}>
                <div className={unskew + " font-display text-lg tracking-wide w-full text-left flex justify-between items-center"}>
                  <span>GARAGE</span>
                  <span className="text-yellow-400 text-sm">►</span>
                </div>
              </button>
              <button onClick={() => { audio.sfx('ui'); onAchievements(); }} className={`${menuBtn} h-12 px-6 border-l-4 border-l-white/40`}>
                <div className={unskew + " font-display text-lg tracking-wide w-full text-left"}>MEDALS ({unlocked}/{ACHIEVEMENTS.length})</div>
              </button>
              <button onClick={() => { audio.sfx('ui'); onRoadmap(); }} className={`${menuBtn} h-12 px-6 border-l-4 border-l-white/40`}>
                <div className={unskew + " font-display text-lg tracking-wide w-full text-left"}>ROADMAP</div>
              </button>
              <button onClick={() => { audio.sfx('ui'); onModules(); }} className={`${menuBtn} h-12 px-6 border-l-4 border-l-white/40`}>
                <div className={unskew + " font-display text-lg tracking-wide w-full text-left"}>SYSTEM MODULES</div>
              </button>
            </div>
          </div>

          {/* Right Panel: Primary Action */}
          <div className="flex flex-col items-end gap-4 pointer-events-auto">
            {/* Quick Race Button */}
            <button onClick={() => { audio.sfx('select'); onQuick(); }} className={`${primaryBtn} w-[360px] h-[88px] relative overflow-hidden group`}>
              {/* Shine effect */}
              <div className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/40 to-transparent group-hover:animate-[shimmer_1.5s_infinite]" />
              <div className={unskew + " flex flex-col items-center"}>
                <span className="font-display text-4xl italic drop-shadow-sm">QUICK RACE</span>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] opacity-80">JUMP INTO THE ACTION</span>
              </div>
            </button>

            {/* Grand Prix Button */}
            <button onClick={() => { audio.sfx('select'); onGP(); }} className={`${secondaryBtn} w-[300px] h-[64px]`}>
              <div className={unskew + " flex flex-col items-center"}>
                <span className="font-display text-2xl italic drop-shadow-sm">GRAND PRIX</span>
                <span className="text-[9px] font-black uppercase tracking-[0.2em] opacity-80">4 CUPS · TOURNAMENT</span>
              </div>
            </button>
            
            {/* Bottom Input Hints */}
            <div className="mt-4 mr-2 flex gap-4 text-[10px] font-bold text-white/40 uppercase tracking-widest">
              <span>[↑↓←→] NAVIGATE</span>
              <span>[ENTER] SELECT</span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
