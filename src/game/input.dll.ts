import { registerDll } from './registry.dll';
import { clamp } from './mathx.dll';
import type { Input } from './types';

const keys = new Set<string>();
let itemEdge = false;
let steerVal = 0;
let lastRead = 0;
let backLook = false;

export const touch = { left: false, right: false, gas: false, brake: false, drift: false };

export interface InputHooks {
  onPause?: () => void;
  onMute?: () => void;
  onMonitor?: () => void;
  onMap?: () => void;
  onAnyKey?: () => void;
}

let hooks: InputHooks = {};
let reads = 0;

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
]);

function keyDown(e: KeyboardEvent) {
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  hooks.onAnyKey?.();
  if (e.code === 'KeyE' || e.code === 'KeyX' || e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'Enter') {
    itemEdge = true;
  }
  if (e.code === 'KeyC') backLook = true;
  if (e.code === 'KeyP' || e.code === 'Escape') hooks.onPause?.();
  if (e.code === 'KeyM') hooks.onMute?.();
  if (e.code === 'Tab') {
    e.preventDefault();
    hooks.onMap?.();
  }
  if (e.code === 'F3' || e.code === 'Backquote') {
    e.preventDefault();
    hooks.onMonitor?.();
  }
}
function keyUp(e: KeyboardEvent) {
  keys.delete(e.code);
  if (e.code === 'KeyC') backLook = false;
}
function blur() {
  keys.clear();
  backLook = false;
}

export function attachInput(h: InputHooks) {
  hooks = h;
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);
}

export function detachInput() {
  window.removeEventListener('keydown', keyDown);
  window.removeEventListener('keyup', keyUp);
  window.removeEventListener('blur', blur);
  keys.clear();
  hooks = {};
}

export function pressItem() {
  itemEdge = true;
}

export function isLookingBack() {
  return backLook || keys.has('KeyC') || keys.has('KeyB');
}

const any = (...c: string[]) => c.some((k) => keys.has(k));

export function readPlayerInput(): Input {
  reads++;
  const now = performance.now();
  const dt = lastRead ? Math.min(0.05, (now - lastRead) / 1000) : 0.016;
  lastRead = now;

  let throttle = any('ArrowUp', 'KeyW') || touch.gas ? 1 : 0;
  let brake = any('ArrowDown', 'KeyS') || touch.brake ? 1 : 0;
  let drift = any('Space', 'ShiftLeft', 'ShiftRight') || touch.drift;
  let item = itemEdge;
  itemEdge = false;

  const target = (any('ArrowLeft', 'KeyA') || touch.left ? 1 : 0) - (any('ArrowRight', 'KeyD') || touch.right ? 1 : 0);

  let analog: number | null = null;
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      const ax = gp.axes[0] ?? 0;
      if (Math.abs(ax) > 0.15) analog = -ax;
      if (gp.buttons[0]?.pressed || (gp.buttons[7]?.value ?? 0) > 0.1) throttle = Math.max(throttle, gp.buttons[7]?.value || 1);
      if (gp.buttons[1]?.pressed || (gp.buttons[6]?.value ?? 0) > 0.1) brake = 1;
      if (gp.buttons[4]?.pressed || gp.buttons[5]?.pressed) drift = true;
      if (gp.buttons[2]?.pressed || gp.buttons[3]?.pressed) {
        if (!padItemHeld) item = true;
        padItemHeld = true;
      } else padItemHeld = false;
    }
  } catch {
    /* gamepad API unavailable */
  }

  if (analog !== null) {
    steerVal = analog;
  } else {
    const rate = target === 0 || Math.sign(target) !== Math.sign(steerVal) ? 11 : 7;
    const diff = target - steerVal;
    const stepv = rate * dt;
    steerVal = Math.abs(diff) <= stepv ? target : steerVal + Math.sign(diff) * stepv;
  }

  return { throttle, brake, steer: clamp(steerVal, -1, 1), drift, item };
}
let padItemHeld = false;

export function resetInput() {
  keys.clear();
  steerVal = 0;
  itemEdge = false;
  lastRead = 0;
}

registerDll({
  name: 'input.dll',
  version: '1.8.0',
  description: 'Keyboard, gamepad and touch controller with smoothed steering.',
  layer: 'system',
  sizeKB: 6,
  exports: ['attachInput', 'readPlayerInput', 'touch', 'pressItem', 'isLookingBack'],
  stats: () => `${reads.toLocaleString()} polls, ${keys.size} keys held`,
});
