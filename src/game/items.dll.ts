import { registerDll } from './registry.dll';
import { emit } from './events.dll';
import { angleDiff, clamp } from './mathx.dll';
import { applyBoost, baseSpeed, freezeKart, hitKart } from './physics.dll';
import { locate, pointAt, type Locate, type Track, type TrackPoint } from './tracks.dll';
import type { ItemBoxState, ItemType, Kart, Projectile, RaceState } from './types';

export const ITEM_ORDER: ItemType[] = [
  'nitro', 'triple', 'oil', 'rocket', 'homing', 'aura', 'shock', 'bubble',
  'ice', 'boomerang', 'mine', 'magnet', 'ghost', 'mega', 'ink',
  'lightning', 'barrel', 'ram', 'decoy', 'coins',
];

export const ITEM_INFO: Record<ItemType, { name: string; emoji: string; color: string; blurb: string }> = {
  nitro: { name: 'Nitro', emoji: '⚡', color: '#ffd23f', blurb: 'Instant speed burst' },
  triple: { name: 'Triple Nitro', emoji: '🔥', color: '#ff7a1a', blurb: 'Three speed bursts' },
  oil: { name: 'Oil Slick', emoji: '🛢️', color: '#9b6bff', blurb: 'Drop it. Spin them out.' },
  rocket: { name: 'Rocket', emoji: '🚀', color: '#ff4d4d', blurb: 'Fires straight ahead' },
  homing: { name: 'Seeker', emoji: '🎯', color: '#ff3df2', blurb: 'Hunts the kart ahead' },
  aura: { name: 'Super Aura', emoji: '🌟', color: '#7dffb2', blurb: 'Invincible + fast!' },
  shock: { name: 'Shockwave', emoji: '🌩️', color: '#58d6ff', blurb: 'Slows every rival' },
  bubble: { name: 'Bubble Shield', emoji: '🛡️', color: '#6ad1ff', blurb: 'Blocks one hit' },
  ice: { name: 'Ice Bomb', emoji: '🧊', color: '#8fe3ff', blurb: 'Freezes whoever it hits' },
  boomerang: { name: 'Boomerang', emoji: '🌀', color: '#ffe14d', blurb: 'Hits on the way out & back' },
  mine: { name: 'Proximity Mine', emoji: '💣', color: '#ff6a3d', blurb: 'Big blast radius' },
  magnet: { name: 'Slip Magnet', emoji: '🧲', color: '#ff5c8a', blurb: 'Reels you toward the kart ahead' },
  ghost: { name: 'Phantom', emoji: '👻', color: '#c9b8ff', blurb: 'Pass through karts & hazards' },
  mega: { name: 'Mega Mode', emoji: '🦖', color: '#7be04a', blurb: 'Grow huge, squash rivals' },
  ink: { name: 'Ink Splat', emoji: '🦑', color: '#7a5cff', blurb: 'Blinds everyone ahead' },
  lightning: { name: 'Thunder Bolt', emoji: '⚡', color: '#ffe566', blurb: 'Zaps the race leader' },
  barrel: { name: 'Rolling Barrel', emoji: '🛢️', color: '#c98a5a', blurb: 'A drum that sweeps the road' },
  ram: { name: 'Bull Ram', emoji: '🐏', color: '#b0bec5', blurb: 'Ricochets off the barriers' },
  decoy: { name: 'Trap Box', emoji: '🎁', color: '#ff8ae0', blurb: 'A fake box that explodes' },
  coins: { name: 'Coin Rush', emoji: '🪙', color: '#ffd23f', blurb: 'A trail of boost coins' },
};

//                         1st 2nd 3rd 4th 5th 6th 7th 8th
const WEIGHTS: Record<ItemType, number[]> = {
  nitro: [6, 14, 20, 24, 26, 24, 20, 16],
  triple: [0, 2, 6, 10, 14, 18, 20, 22],
  oil: [36, 26, 18, 12, 8, 4, 2, 0],
  rocket: [24, 24, 22, 18, 12, 8, 4, 2],
  homing: [0, 8, 14, 18, 22, 22, 20, 16],
  aura: [0, 0, 2, 6, 10, 16, 22, 26],
  shock: [0, 0, 0, 0, 2, 6, 10, 16],
  bubble: [34, 26, 18, 12, 8, 4, 2, 2],
  ice: [0, 4, 8, 12, 14, 14, 12, 10],
  boomerang: [10, 12, 12, 10, 8, 6, 4, 2],
  mine: [16, 14, 12, 8, 6, 4, 2, 0],
  magnet: [0, 2, 6, 10, 14, 16, 16, 14],
  ghost: [4, 6, 8, 8, 8, 6, 4, 2],
  mega: [0, 0, 2, 4, 6, 10, 14, 18],
  ink: [0, 2, 6, 10, 12, 12, 10, 6],
  lightning: [0, 6, 10, 12, 12, 10, 8, 6],
  barrel: [12, 12, 10, 8, 6, 4, 2, 0],
  ram: [0, 4, 8, 12, 14, 14, 12, 10],
  decoy: [10, 10, 8, 6, 4, 2, 0, 0],
  coins: [8, 10, 12, 12, 10, 8, 6, 4],
};

export function rollItem(rank: number): ItemType {
  const r = clamp(rank, 0, 7);
  let total = 0;
  for (const it of ITEM_ORDER) total += WEIGHTS[it][r];
  let x = Math.random() * total;
  for (const it of ITEM_ORDER) {
    x -= WEIGHTS[it][r];
    if (x <= 0) return it;
  }
  return 'nitro';
}

export function buildBoxes(tr: Track): ItemBoxState[] {
  const out: ItemBoxState[] = [];
  const p: TrackPoint = { x: 0, z: 0, heading: 0 };
  for (const row of tr.boxes) {
    for (const lat of row.lats) {
      pointAt(tr, row.idx, lat, p);
      out.push({ x: p.x, z: p.z, idx: row.idx, lat, t: 0 });
    }
  }
  return out;
}

let fired = 0;
let pickups = 0;
let detonations = 0;
const loc: Locate = { idx: 0, lat: 0, i: 0 };
const tp: TrackPoint = { x: 0, z: 0, heading: 0 };

function consume(k: Kart) {
  k.itemCount -= 1;
  if (k.itemCount <= 0) {
    k.item = null;
    k.itemCount = 0;
  }
}

function spawnProj(race: RaceState, k: Kart, kind: Projectile['kind'], speed: number, life: number, target = -1) {
  race.projs.push({
    id: race.nextId++,
    kind,
    x: k.x + Math.sin(k.heading) * 3,
    z: k.z + Math.cos(k.heading) * 3,
    heading: k.heading,
    speed,
    life,
    owner: k.id,
    target,
    armT: 0.4,
    idx: k.idx,
    lastIdx: k.idx,
    age: 0,
    returning: false,
    hitIds: [],
  });
}

export function useItem(race: RaceState, k: Kart) {
  if (!k.item || k.rouletteT > 0 || k.spinT > 0 || k.frozenT > 0 || k.finished) return;
  const item = k.item;
  const base = baseSpeed(k, race.cc);
  fired++;
  switch (item) {
    case 'nitro':
    case 'triple':
      applyBoost(k, 1.7, 1.45, 'item');
      break;
    case 'oil':
    case 'mine':
      race.hazards.push({
        id: race.nextId++,
        kind: item,
        x: k.x - Math.sin(k.heading) * 3.4,
        z: k.z - Math.cos(k.heading) * 3.4,
        owner: k.id,
        armT: item === 'mine' ? 1.2 : 0.6,
        life: item === 'mine' ? 50 : 60,
      });
      break;
    case 'rocket':
      spawnProj(race, k, 'rocket', Math.max(base * 1.5, k.speed + 20), 6);
      break;
    case 'ice':
      spawnProj(race, k, 'ice', Math.max(base * 1.4, k.speed + 18), 6);
      break;
    case 'boomerang':
      spawnProj(race, k, 'boomerang', Math.max(base * 1.45, k.speed + 18), 7);
      break;
    case 'homing': {
      const ahead = race.karts.find((o) => o.rank === k.rank - 1 && !o.finished);
      spawnProj(race, k, 'homing', base * 1.35, 12, ahead ? ahead.id : -1);
      break;
    }
    case 'aura':
      k.starT = 7.5;
      k.invulnT = Math.max(k.invulnT, 0.2);
      break;
    case 'shock':
      for (const o of race.karts) {
        if (o.id === k.id || o.starT > 0 || o.megaT > 0 || o.ghostT > 0 || o.finished) continue;
        if (o.shieldT > 0) {
          o.shieldT = 0;
          o.invulnT = 0.8;
          emit('shield', { kart: o });
          continue;
        }
        o.shockT = 3.2;
        o.speed *= 0.6;
        o.boostT = 0;
      }
      break;
    case 'bubble':
      k.shieldT = 14;
      break;
    case 'magnet':
      k.magnetT = 4.5;
      break;
    case 'ghost':
      k.ghostT = 5.5;
      break;
    case 'mega':
      k.megaT = 6.5;
      break;
    case 'lightning': {
      const leader = race.karts.find((o) => o.rank === 0 && !o.finished);
      if (leader && leader.id !== k.id) {
        if (leader.shieldT > 0) {
          leader.shieldT = 0;
          leader.invulnT = 0.8;
          emit('shield', { kart: leader });
        } else {
          leader.shockT = 4;
          leader.speed *= 0.45;
          leader.boostT = 0;
          leader.frozenT = Math.max(leader.frozenT, 0.9);
          emit('hit', { kart: leader, kind: 'lightning', by: k.id });
        }
        emit('lightningbolt', { kart: leader });
        if (k.isPlayer) emit('toast', { text: 'THUNDER STRIKES THE LEADER!', kind: 'good' });
      }
      break;
    }
    case 'barrel':
      race.hazards.push({
        id: race.nextId++,
        kind: 'barrel',
        x: k.x + Math.sin(k.heading) * 4,
        z: k.z + Math.cos(k.heading) * 4,
        owner: k.id,
        armT: 0.5,
        life: 9,
        vx: Math.sin(k.heading) * (k.speed * 0.8 + 16),
        vz: Math.cos(k.heading) * (k.speed * 0.8 + 16),
        spin: 0,
      });
      break;
    case 'ram':
      race.projs.push({
        id: race.nextId++,
        kind: 'ram',
        x: k.x + Math.sin(k.heading) * 3,
        z: k.z + Math.cos(k.heading) * 3,
        heading: k.heading,
        speed: Math.max(base * 1.4, k.speed + 16),
        life: 5,
        owner: k.id,
        target: -1,
        armT: 0.3,
        idx: k.idx,
        lastIdx: k.idx,
        age: 0,
        returning: false,
        hitIds: [],
      });
      break;
    case 'decoy':
      race.hazards.push({
        id: race.nextId++,
        kind: 'decoy',
        x: k.x - Math.sin(k.heading) * 6,
        z: k.z - Math.cos(k.heading) * 6,
        owner: k.id,
        armT: 1.2,
        life: 40,
      });
      break;
    case 'coins': {
      for (let i = 0; i < 12; i++) {
        const lat = Math.sin(i * 1.1) * 6;
        pointAt(race.track, k.idx + 8 + i * 5, lat, tp);
        race.coins.push({ id: race.nextId++, x: tp.x, z: tp.z, t: 22, taken: false });
      }
      if (k.isPlayer) emit('toast', { text: 'COIN TRAIL!', kind: 'good' });
      break;
    }
    case 'ink': {
      const victims: number[] = [];
      for (const o of race.karts) {
        if (o.id === k.id || o.rank > k.rank || o.finished || o.starT > 0 || o.ghostT > 0 || o.megaT > 0) continue;
        if (o.shieldT > 0) {
          o.shieldT = 0;
          o.invulnT = 0.8;
          emit('shield', { kart: o });
          continue;
        }
        o.inkT = 4.5;
        victims.push(o.id);
      }
      emit('ink', { by: k, victims });
      break;
    }
  }
  emit('itemuse', { kart: k, item });
  consume(k);
}

export function updateItems(race: RaceState, dt: number) {
  const { karts, boxes, hazards, projs, track } = race;

  // ----- boxes & roulette -----
  for (const b of boxes) {
    if (b.t > 0) {
      b.t -= dt;
      continue;
    }
    for (const k of karts) {
      if (k.item !== null || k.rouletteT > 0 || k.finished) continue;
      const dx = k.x - b.x;
      const dz = k.z - b.z;
      if (dx * dx + dz * dz < 3.6 * 3.6) {
        b.t = race.boxRespawn;
        k.rouletteT = 1.6;
        pickups++;
        emit('pickup', { kart: k, x: b.x, z: b.z });
        break;
      }
    }
  }
  for (const k of karts) {
    if (k.rouletteT > 0) {
      k.rouletteT -= dt;
      k.rouletteShown = ITEM_ORDER[Math.floor(race.time * 14 + k.id) % ITEM_ORDER.length];
      if (k.rouletteT <= 0) {
        k.rouletteT = 0;
        k.item = rollItem(k.rank);
        k.itemCount = k.item === 'triple' ? 3 : 1;
        k.ai.itemTimer = 1 + Math.random() * 3;
        k.ai.holdT = 0;
        emit('itemget', { kart: k, item: k.item });
      }
    }
  }

  // ----- magnet: reel toward the kart ahead -----
  for (const k of karts) {
    if (k.magnetT <= 0 || k.finished) continue;
    let best: Kart | null = null;
    let bestF = 1e9;
    const sh = Math.sin(k.heading);
    const ch = Math.cos(k.heading);
    for (const o of karts) {
      if (o === k || o.finished) continue;
      const f = (o.x - k.x) * sh + (o.z - k.z) * ch;
      if (f > 4 && f < 90 && f < bestF) {
        best = o;
        bestF = f;
      }
    }
    if (best) {
      const dx = best.x - k.x;
      const dz = best.z - k.z;
      const d = Math.hypot(dx, dz) || 1;
      k.bx += (dx / d) * 34 * dt;
      k.bz += (dz / d) * 34 * dt;
      const m = Math.hypot(k.bx, k.bz);
      if (m > 16) {
        k.bx *= 16 / m;
        k.bz *= 16 / m;
      }
      k.speed = Math.min(k.speed + 16 * dt, baseSpeed(k, race.cc) * 1.12);
    }
  }

  // ----- hazards -----
  for (const h of hazards) {
    h.armT -= dt;
    h.life -= dt;
    if (h.kind === 'barrel' && h.vx !== undefined && h.vz !== undefined) {
      // roll forward with a lazy sweep across the road
      h.spin = (h.spin ?? 0) + dt * 6;
      const sw = Math.sin(race.time * 1.6 + h.id) * 9;
      const nx = track.nx[Math.floor(h.x) % track.N] || 0;
      const nz = track.nz[Math.floor(h.z) % track.N] || 0;
      h.x += (h.vx + nx * sw) * dt;
      h.z += (h.vz + nz * sw) * dt;
      if (Math.abs(h.x) > 4000 || Math.abs(h.z) > 4000) h.life = 0;
    }
    for (const k of karts) {
      if (h.life <= 0) break;
      if (k.id === h.owner && h.armT > 0) continue;
      if (k.ghostT > 0) continue;
      const dx = k.x - h.x;
      const dz = k.z - h.z;
      if (h.kind === 'mine') {
        if (h.armT > 0 || dx * dx + dz * dz > 2.9 * 2.9) continue;
        detonations++;
        h.life = 0;
        emit('explosion', { x: h.x, z: h.z, big: true });
        for (const o of karts) {
          const ox = o.x - h.x;
          const oz = o.z - h.z;
          if (ox * ox + oz * oz < 6.8 * 6.8) {
            hitKart(o, 'mine', h.owner);
            const d = Math.hypot(ox, oz) || 1;
            o.bx += (ox / d) * 10;
            o.bz += (oz / d) * 10;
          }
        }
      } else if (h.kind === 'barrel' && dx * dx + dz * dz < 2.9 * 2.9) {
        if (k.starT > 0 || k.megaT > 0) {
          h.life = 0;
          emit('explosion', { x: h.x, z: h.z, small: true });
        } else if (hitKart(k, 'barrel', h.owner)) {
          h.life = 0;
          emit('explosion', { x: h.x, z: h.z, small: true });
        }
      } else if (h.kind === 'decoy' && h.armT <= 0 && dx * dx + dz * dz < 3.2 * 3.2) {
        detonations++;
        h.life = 0;
        emit('explosion', { x: h.x, z: h.z, big: true });
        for (const o of karts) {
          const ox = o.x - h.x;
          const oz = o.z - h.z;
          if (ox * ox + oz * oz < 6 * 6) hitKart(o, 'mine', h.owner);
        }
      } else if (dx * dx + dz * dz < 2.4 * 2.4 && k.y < 1.2) {
        if (k.starT > 0 || k.megaT > 0) {
          h.life = 0;
          emit('explosion', { x: h.x, z: h.z, small: true });
        } else if (hitKart(k, 'oil', h.owner)) {
          h.life = 0;
        }
      }
    }
  }
  let w = 0;
  for (let i = 0; i < hazards.length; i++) if (hazards[i].life > 0) hazards[w++] = hazards[i];
  hazards.length = w;

  // ----- projectiles -----
  for (const p of projs) {
    p.life -= dt;
    p.armT -= dt;
    p.age += dt;
    locate(track, p.x, p.z, p.lastIdx, loc);
    p.lastIdx = loc.idx;

    if (p.kind === 'homing') {
      const target = karts.find((o) => o.id === p.target);
      let ax: number;
      let az: number;
      if (target && !target.finished) {
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        if (Math.hypot(dx, dz) > 50) {
          pointAt(track, loc.idx + 9, clamp(target.lat, -7, 7), tp);
          ax = tp.x;
          az = tp.z;
        } else {
          ax = target.x;
          az = target.z;
        }
      } else {
        pointAt(track, loc.idx + 9, 0, tp);
        ax = tp.x;
        az = tp.z;
      }
      const want = Math.atan2(ax - p.x, az - p.z);
      p.heading += clamp(angleDiff(p.heading, want), -5 * dt, 5 * dt);
    } else if (p.kind === 'boomerang') {
      if (!p.returning && (p.age > 1.15 || Math.abs(loc.lat) > track.wallD - 1)) p.returning = true;
      if (p.returning) {
        const owner = karts.find((o) => o.id === p.owner);
        if (!owner) p.life = 0;
        else {
          const want = Math.atan2(owner.x - p.x, owner.z - p.z);
          p.heading += clamp(angleDiff(p.heading, want), -7 * dt, 7 * dt);
          p.speed = Math.max(p.speed, owner.speed + 22);
          if (p.age > 1.3 && Math.hypot(owner.x - p.x, owner.z - p.z) < 3.2) p.life = 0;
        }
      }
    } else if (Math.abs(loc.lat) > track.wallD - 0.8) {
      if (p.kind === 'ram') {
        // ricochet along the barrier instead of dying
        const s = Math.sign(loc.lat);
        const nx = track.nx[loc.i] * s;
        const nz = track.nz[loc.i] * s;
        const vx = Math.sin(p.heading) * p.speed;
        const vz = Math.cos(p.heading) * p.speed;
        const vn = vx * nx + vz * nz;
        p.heading = Math.atan2(vx - 2 * vn * nx, vz - 2 * vn * nz);
        p.x = track.px[loc.i] + nx * (track.wallD - 1.6);
        p.z = track.pz[loc.i] + nz * (track.wallD - 1.6);
        p.speed *= 0.96;
        emit('bumpram', { x: p.x, z: p.z });
      } else {
        p.life = 0;
        emit('explosion', { x: p.x, z: p.z, ice: p.kind === 'ice' });
      }
    }

    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;

    if (p.life <= 0) continue;
    for (const k of karts) {
      if (k.id === p.owner && (p.armT > 0 || p.kind === 'homing' || p.kind === 'boomerang')) continue;
      if (k.ghostT > 0 || p.hitIds.includes(k.id)) continue;
      const dx = k.x - p.x;
      const dz = k.z - p.z;
      if (dx * dx + dz * dz < 2.7 * 2.7) {
        if (p.kind === 'ice') {
          freezeKart(k, p.owner);
          emit('explosion', { x: p.x, z: p.z, ice: true });
          p.life = 0;
          break;
        }
        hitKart(k, p.kind, p.owner);
        emit('explosion', { x: p.x, z: p.z, small: p.kind === 'boomerang' || p.kind === 'ram' });
        if (p.kind === 'boomerang' || p.kind === 'ram') {
          p.hitIds.push(k.id);
          if (p.kind === 'ram') p.speed = Math.max(26, p.speed * 0.85);
        } else {
          p.life = 0;
          break;
        }
      }
    }
  }
  w = 0;
  for (let i = 0; i < projs.length; i++) if (projs[i].life > 0) projs[w++] = projs[i];
  projs.length = w;

  // ----- coins -----
  if (race.coins.length) {
    for (const c of race.coins) {
      c.t -= dt;
      if (c.t <= 0 || c.taken) continue;
      for (const k of karts) {
        if (k.finished) continue;
        const dx = k.x - c.x;
        const dz = k.z - c.z;
        if (dx * dx + dz * dz < 2.6 * 2.6) {
          c.taken = true;
          applyBoost(k, 0.45, 1.28, 'coin');
          emit('coin', { kart: k, x: c.x, z: c.z });
          break;
        }
      }
    }
    w = 0;
    for (let i = 0; i < race.coins.length; i++) {
      const c = race.coins[i];
      if (!c.taken && c.t > 0) race.coins[w++] = c;
    }
    race.coins.length = w;
  }
}

registerDll({
  name: 'items.dll',
  version: '4.1.0',
  description: '20 power-ups: rank-weighted roulette, projectiles, mines, barrels, traps, coins, magnets, phantoms & mega mode.',
  layer: 'gameplay',
  sizeKB: 33,
  exports: ['ITEM_INFO', 'ITEM_ORDER', 'rollItem', 'buildBoxes', 'useItem', 'updateItems'],
  stats: () => `${pickups} boxes popped, ${fired} items fired, ${detonations} mines blown`,
});
