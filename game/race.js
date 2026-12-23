// race.js — the race director: state machine (title, countdown, racing,
// finish hold, results), keyboard + mouse input, kart collisions, position
// ranking, particles, synthesized sound and the main loop.

import {
  TRACK_LENGTH, TOTAL_LAPS, gridSlot, pointAt, wrapS, nearestOnTrack,
} from './track.js';
import { makeKart, placeKart, stepKart, resetKartToRoad } from './kart.js';
import { RIVAL_DEFS, PLAYER_DEF, driveRival } from './rivals.js';
import { makePickups, makeItemWorld, stepItems, useItem, ITEM_INFO } from './items.js';
import { makeCamera, updateCamera } from './camera.js';
import { drawWorld } from './paint.js';
import { drawHud, ordinal, START_BUTTON } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  phase: 'title',           // title | countdown | racing | finishHold | results
  paused: false, muted: false, frozen: false,
  time: 0, raceTime: 0, countdown: 0, finishHold: 0,
  karts: [], player: null, pickups: [], world: makeItemWorld(),
  particles: [], banner: null,
  mouse: { x: 0, y: 0, down: false, downAt: 0, downX: 0 },
  keys: new Set(), lastCountBeep: 99,
};
const cam = makeCamera();

// ---------------------------------------------------------------- audio ---
let audio = null;
function ensureAudio() {
  if (audio || state.muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const engineOsc = ac.createOscillator();
    const engineGain = ac.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineGain.gain.value = 0;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineOsc.connect(filter).connect(engineGain).connect(ac.destination);
    engineOsc.start();
    audio = { ac, engineOsc, engineGain };
  } catch { audio = null; }
}

function beep(freq, dur = 0.14, type = 'square', gain = 0.05, slideTo = 0) {
  if (!audio || state.muted) return;
  const { ac } = audio;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(); osc.stop(ac.currentTime + dur + 0.02);
}

function updateEngineSound() {
  if (!audio) return;
  const p = state.player;
  const active = (state.phase === 'racing' || state.phase === 'countdown') &&
    !state.paused && !state.muted;
  const target = active ? 0.016 + Math.abs(p.speed) * 0.0006 : 0;
  audio.engineGain.gain.setTargetAtTime(target, audio.ac.currentTime, 0.08);
  audio.engineOsc.frequency.setTargetAtTime(
    52 + Math.abs(p.speed) * 4.6 + (p.throttle > 0 ? 14 : 0),
    audio.ac.currentTime, 0.06);
}

// -------------------------------------------------------------- particles -
function spawnParticles(x, y, count, color, speed, life, size, dirAngle = null) {
  for (let i = 0; i < count; i++) {
    const ang = dirAngle === null ? Math.random() * Math.PI * 2
      : dirAngle + (Math.random() - 0.5) * 1.1;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      color, size: size * (0.6 + Math.random() * 0.8),
    });
  }
  if (state.particles.length > 700) {
    state.particles.splice(0, state.particles.length - 700);
  }
}

function stepParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= 1 - 2.4 * dt; p.vy *= 1 - 2.4 * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
}

function rearWheelPos(kart, side) {
  const cos = Math.cos(kart.heading), sin = Math.sin(kart.heading);
  return {
    x: kart.x + (-1.7 * cos - side * sin),
    y: kart.y + (-1.7 * sin + side * cos),
  };
}

function emitKartParticles(kart, dt) {
  if (kart.drifting && kart.speed > 12) {
    const color = kart.driftTier === 2 ? '#22d3ee'
      : kart.driftTier === 1 ? '#facc15' : '#e2e8f0';
    for (const side of [-1.5, 1.5]) {
      const w = rearWheelPos(kart, side);
      if (Math.random() < dt * 55) {
        spawnParticles(w.x, w.y, 1, color, 5.5, 0.42, 0.3,
          kart.velAngle + Math.PI);
      }
    }
  }
  if ((kart.boostTime > 0 || kart.expressTime > 0) && Math.random() < dt * 40) {
    const back = rearWheelPos(kart, (Math.random() - 0.5) * 1.6);
    spawnParticles(back.x, back.y, 1, '#67e8f9', 3, 0.5, 0.42,
      kart.heading + Math.PI);
  }
  if (kart.offRoad && kart.speed > 9 && Math.random() < dt * 26) {
    const w = rearWheelPos(kart, (Math.random() - 0.5) * 2.6);
    spawnParticles(w.x, w.y, 1, '#94a3b8', 3.4, 0.55, 0.4,
      kart.velAngle + Math.PI);
  }
}

// ------------------------------------------------------------------ setup -
function buildField() {
  state.karts = RIVAL_DEFS.map((def) => {
    const kart = makeKart(def);
    kart.skill = def.skill;
    return kart;
  });
  state.player = makeKart({ ...PLAYER_DEF, isPlayer: true });
  state.karts.push(state.player);
  const laneBiases = [-2.2, 1.6, -0.6, 2.4, -3, 0.8, -1.4];
  state.karts.forEach((kart, i) => {
    const slot = gridSlot(i);
    placeKart(kart, slot.x, slot.y, slot.heading, slot.s);
    kart.position = i + 1;
    kart.laneBias = laneBiases[i] || 0;
    kart.catchUp = 1;
  });
  state.pickups = makePickups();
  state.world = makeItemWorld();
  state.particles = [];
  state.raceTime = 0;
  state.banner = null;
  updateCamera(cam, state.player, 0, true);
  cam.scale = 8.6;
}

function startRace() {
  ensureAudio();
  buildField();
  state.phase = 'countdown';
  state.countdown = 3.35;
  state.lastCountBeep = 99;
  state.paused = false;
  state.frozen = false;
}

function showBanner(text, sub = '', color = '#f8fafc', time = 2.1) {
  state.banner = { text, sub, color, time };
}

// --------------------------------------------------------------- rankings -
function updatePositions() {
  const ranked = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((kart, i) => { kart.position = i + 1; });
  return ranked[0].progress;
}

// ----------------------------------------------------------------- events -
function handleEvents(events) {
  for (const ev of events) {
    const kart = ev.kart;
    if (ev.type === 'pickup' && kart.isPlayer) {
      beep(880, 0.12, 'square', 0.045, 1320);
      showBanner(ITEM_INFO[ev.item].label, ITEM_INFO[ev.item].hint,
        ITEM_INFO[ev.item].color, 1.25);
      spawnParticles(kart.x, kart.y, 14, '#facc15', 6, 0.55, 0.34);
    } else if (ev.type === 'boost' && kart.isPlayer) {
      beep(ev.tier === 2 ? 520 : 420, 0.32, 'sawtooth', 0.05,
        ev.tier === 2 ? 1240 : 900);
    } else if (ev.type === 'express') {
      if (kart.isPlayer) beep(440, 0.5, 'sawtooth', 0.055, 1560);
      spawnParticles(kart.x, kart.y, 18, '#22d3ee', 7, 0.6, 0.4);
    } else if (ev.type === 'hit') {
      spawnParticles(kart.x, kart.y, 16, '#fde047', 7, 0.6, 0.38);
      if (kart.isPlayer) { beep(190, 0.4, 'square', 0.07, 70); cam.shake = 7; }
    } else if (ev.type === 'shieldPop') {
      spawnParticles(kart.x, kart.y, 18, '#a78bfa', 7, 0.6, 0.4);
      if (kart.isPlayer) beep(660, 0.25, 'triangle', 0.06, 990);
    } else if (ev.type === 'wax' && kart.isPlayer) {
      beep(587, 0.22, 'triangle', 0.05, 880);
    } else if (ev.type === 'rollerLaunch' && kart.isPlayer) {
      beep(300, 0.3, 'sawtooth', 0.045, 720);
    } else if (ev.type === 'lap' && kart.isPlayer) {
      if (ev.lap >= TOTAL_LAPS) {
        showBanner('FINAL LAP!', 'Last dispatch — bring it home', '#facc15', 2.4);
        beep(784, 0.35, 'square', 0.055, 1175);
      } else {
        showBanner(`LAP ${ev.lap}/${TOTAL_LAPS}`, '', '#f8fafc', 1.8);
        beep(659, 0.2, 'square', 0.05, 988);
      }
    } else if (ev.type === 'missedGate' && kart.isPlayer) {
      showBanner('CHECKPOINT MISSED!', 'That lap does not count', '#ef4444', 2.2);
      beep(220, 0.35, 'square', 0.06, 160);
    } else if (ev.type === 'finish') {
      spawnParticles(kart.x, kart.y, 42,
        kart.isPlayer ? '#facc15' : kart.color, 10, 1.1, 0.42);
      if (kart.isPlayer) {
        updatePositions();
        state.phase = 'finishHold';
        state.finishHold = 1.7;
        showBanner(kart.position === 1 ? '🏆 1ST — DELIVERED!'
          : `FINISH — ${ordinal(kart.position)}`,
        `FINAL ${TOTAL_LAPS}/${TOTAL_LAPS}`, '#facc15', 1.7);
        beep(784, 0.5, 'square', 0.06, 1568);
      } else if (state.phase === 'racing') {
        showBanner(`${kart.name} FINISHED`, '', kart.color, 1.6);
      }
    }
  }
}

// -------------------------------------------------------------- collisions -
function collideKarts() {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 3.05;
      if (d2 > min * min || d2 < 0.0001) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      // A gentle nudge, never a launch: the faster kart sheds a little
      // speed and the slower one is helped along.
      if (Math.abs(a.speed - b.speed) > 2) {
        const fast = a.speed > b.speed ? a : b;
        const slow = fast === a ? b : a;
        slow.speed += (fast.speed - slow.speed) * 0.16;
        fast.speed *= 0.97;
      }
      if ((a.isPlayer || b.isPlayer) && Math.abs(a.speed - b.speed) > 7) {
        cam.shake = Math.max(cam.shake, 3.5);
        beep(140, 0.16, 'square', 0.05, 90);
      }
    }
  }
}

// ------------------------------------------------------------------ input -
function playerControls() {
  const p = state.player;
  const keys = state.keys;
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  p.steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (state.mouse.down && state.phase === 'racing') {
    if (state.mouse.x < 430) p.steer = -1;
    else if (state.mouse.x > 850) p.steer = 1;
  }
  p.throttle = (keys.has('arrowup') || keys.has('w')) ? 1 : 0;
  p.brake = (keys.has('arrowdown') || keys.has('s')) ? 1 : 0;
  p.wantDrift = keys.has('shift');
}

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    e.preventDefault();
  }
  ensureAudio();
  if (key === 'enter') {
    if (state.phase === 'title' || state.phase === 'results' || state.paused) {
      startRace();
    }
    return;
  }
  if (key === 'p' || key === 'escape') {
    if (state.phase === 'racing' || state.phase === 'countdown') {
      state.paused = !state.paused;
    }
    return;
  }
  if (key === 'm') {
    state.muted = !state.muted;
    if (!state.muted) ensureAudio();
    return;
  }
  if (state.paused) return;
  state.keys.add(key === ' ' ? 'space' : key);
  if (key === ' ' && state.phase === 'racing' && !e.repeat) {
    const events = [];
    if (useItem(state.player, state.world, events)) handleEvents(events);
  }
  if (key === 'r' && state.phase === 'racing') resetKartToRoad(state.player);
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  state.keys.delete(key === ' ' ? 'space' : key);
});
window.addEventListener('blur', () => state.keys.clear());

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (canvas.width / rect.width),
    y: (e.clientY - rect.top) * (canvas.height / rect.height),
  };
}
canvas.addEventListener('pointermove', (e) => {
  const pos = canvasPos(e);
  state.mouse.x = pos.x; state.mouse.y = pos.y;
});
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const pos = canvasPos(e);
  state.mouse.x = pos.x; state.mouse.y = pos.y;
  state.mouse.down = true;
  state.mouse.downAt = performance.now();
  state.mouse.downX = pos.x;
  if (state.phase === 'title') {
    const b = START_BUTTON;
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      startRace();
    }
  } else if (state.phase === 'results') {
    startRace();
  }
});
canvas.addEventListener('pointerup', () => {
  const quickClick = performance.now() - state.mouse.downAt < 260;
  state.mouse.down = false;
  // A quick click fires the item; holding a side of the screen steers.
  if (quickClick && state.phase === 'racing' && !state.paused) {
    const events = [];
    if (useItem(state.player, state.world, events)) handleEvents(events);
  }
});

// ------------------------------------------------------------------- step -
function stepRace(dt) {
  const events = [];
  const leaderProgress = updatePositions();

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCountBeep && n >= 1 && n <= 3) {
      state.lastCountBeep = n;
      beep(440, 0.16, 'square', 0.055);
    }
    if (state.countdown <= 0) {
      state.phase = 'racing';
      state.raceTime = 0;
      state.karts.forEach((kart) => { kart.lapStart = 0; });
      showBanner('GO!', '', '#4ade80', 0.9);
      beep(880, 0.42, 'square', 0.065);
    }
    return;
  }
  if (state.phase === 'title') return;

  state.raceTime += dt;
  const ctxForAi = {
    karts: state.karts, pickups: state.pickups,
    world: state.world, events, leaderProgress,
  };
  for (const kart of state.karts) {
    if (kart.isPlayer && state.phase === 'racing') playerControls();
    else driveRival(kart, dt, ctxForAi);
  }
  for (const kart of state.karts) stepKart(kart, dt, state.raceTime, events);
  collideKarts();
  stepItems(state.world, state.pickups, state.karts, dt, leaderProgress, events);
  for (const kart of state.karts) emitKartParticles(kart, dt);
  handleEvents(events);
  updatePositions();

  if (state.phase === 'finishHold') {
    state.finishHold -= dt;
    if (state.finishHold <= 0) state.phase = 'results';
  }
}

// --------------------------------------------------------- screenshot rig -
// ?shot=cover|drift|shortcut|finish stages a real race state for the entry
// screenshots: same physics objects, same renderer, frozen at the moment.
function placeAtProgress(kart, progress, lane, speed, lap) {
  const s = wrapS(progress);
  const p = pointAt(s, lane);
  placeKart(kart, p.x, p.y, p.heading, s);
  kart.progress = progress;
  kart.speed = speed;
  kart.lap = lap;
  kart.lapStart = 0;
  kart.nextGate = 4;
  kart.gatesThisLap = 4;
  return p;
}

function setupShot(name) {
  buildField();
  state.frozen = true;
  state.paused = false;
  const L = TRACK_LENGTH;
  const rivals = state.karts.filter((k) => !k.isPlayer);
  const player = state.player;

  if (name === 'cover') {
    state.phase = 'countdown';
    state.countdown = 0.82;              // the big "1" over the grid
    state.time = 4.2;
  } else if (name === 'drift') {
    state.phase = 'racing';
    state.raceTime = 74.6;
    state.time = 31.7;
    const drumS = nearestOnTrack(292, 108).s;
    const base = L + drumS;              // lap two at the stamp drum
    const p = placeAtProgress(player, base, -1.2, 24.5, 2);
    player.heading = p.heading + 0.42;   // nose angled across travel
    player.velAngle = p.heading;
    player.drifting = true;
    player.driftDir = 1;
    player.driftTime = 1.52;
    player.driftTier = 2;                // cyan sparks lit
    player.steer = 0.7;
    player.item = 'roller';
    placeAtProgress(rivals[0], base + 17, 1.8, 23, 2);
    placeAtProgress(rivals[5], base + 8.5, -2.6, 23.5, 2);
    placeAtProgress(rivals[4], base - 0.8, 3.3, 24, 2);   // side by side
    placeAtProgress(rivals[1], base - 14, 2.2, 22, 2);
    placeAtProgress(rivals[2], base - 27, -2.4, 21.5, 2);
    placeAtProgress(rivals[3], base - 41, 0.6, 21, 2);
    placeAtProgress(rivals[6], base - 58, -1.2, 20.5, 2);
    for (let i = 0; i < 46; i++) {
      const w = rearWheelPos(player, i % 2 ? -1.5 : 1.5);
      spawnParticles(w.x - Math.cos(p.heading) * Math.random() * 5,
        w.y - Math.sin(p.heading) * Math.random() * 5,
        1, i % 3 ? '#22d3ee' : '#a5f3fc', 1.2, 0.9, 0.34);
    }
    showBanner('CYAN DRIFT!', 'Release SHIFT for the big boost', '#22d3ee', 99);
  } else if (name === 'shortcut') {
    state.phase = 'racing';
    state.raceTime = 58.3;
    state.time = 22.4;
    const entryS = nearestOnTrack(188, -44).s;
    const base = L + entryS;
    placeKart(player, 188.5, -8, Math.PI / 2 + 0.05, entryS + 30);
    player.progress = base + 30;
    player.speed = 40;
    player.lap = 2;
    player.expressTime = 1.05;
    player.nextGate = 3; player.gatesThisLap = 3;
    // Two rivals take the long paved chicane, in frame to the west.
    placeAtProgress(rivals[0], base + 46, 1.5, 24, 2);
    placeAtProgress(rivals[6], base + 38, -2, 23.5, 2);
    placeAtProgress(rivals[5], base + 36, 2.4, 23, 2);
    const kinkA = nearestOnTrack(158, 8).s;
    placeAtProgress(rivals[1], L + kinkA + 4, -1.6, 19, 2);
    placeAtProgress(rivals[2], L + kinkA - 13, 2.2, 20, 2);
    placeAtProgress(rivals[3], base - 18, -2, 22, 2);
    placeAtProgress(rivals[4], base - 34, 1.8, 21.5, 2);
    for (let i = 0; i < 34; i++) {
      spawnParticles(player.x + (Math.random() - 0.5) * 2.4,
        player.y - 2.6 - Math.random() * 6,
        1, i % 3 ? '#22d3ee' : '#a5f3fc', 1, 0.9, 0.42);
    }
    showBanner('EXPRESS!', 'Through the mailbag chute', '#22d3ee', 99);
  } else if (name === 'finish') {
    state.phase = 'finishHold';
    state.finishHold = 99;
    state.raceTime = 137.4;
    state.time = 48.9;
    const p = placeAtProgress(player, 3 * L + 9.6, -1.4, 31, 3);
    player.finished = true;
    player.finishTime = state.raceTime;
    player.bestLap = 43.8;
    player.heading = p.heading;
    placeAtProgress(rivals[6], 3 * L + 5.9, 2.7, 30.5, 3);
    placeAtProgress(rivals[0], 3 * L - 16, -2.4, 29, 3);
    placeAtProgress(rivals[5], 3 * L - 31, 1.2, 28.5, 3);
    placeAtProgress(rivals[3], 3 * L - 52, -0.8, 28, 3);
    placeAtProgress(rivals[4], 3 * L - 74, 2.6, 27.5, 3);
    placeAtProgress(rivals[1], 3 * L - 96, -2.8, 27, 3);
    placeAtProgress(rivals[2], 3 * L - 121, 0.4, 26.5, 3);
    for (let i = 0; i < 60; i++) {
      spawnParticles(player.x + (Math.random() - 0.5) * 16,
        player.y + (Math.random() - 0.5) * 16, 1,
        ['#facc15', '#22d3ee', '#f472b6', '#4ade80'][i % 4], 1.4, 1.4, 0.4);
    }
    showBanner('🏆 1ST — DELIVERED!', 'FINAL 3/3 · nose across the stripe',
      '#facc15', 99);
  }
  updatePositions();
  updateCamera(cam, player, 0, true);
}

// ------------------------------------------------------------------- loop -
buildField();
const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam) setupShot(shotParam);

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  if (state.frozen) {
    state.time += dt * 0.3;              // scenery breathes, karts hold pose
  } else if (!state.paused) {
    state.time += dt;
    const steps = 2;
    for (let i = 0; i < steps; i++) stepRace(dt / steps);
    stepParticles(dt);
    if (state.banner) {
      state.banner.time -= dt;
      if (state.banner.time <= 0) state.banner = null;
    }
  }
  updateCamera(cam, state.player, state.frozen ? 0.016 : dt, state.frozen,
    state.phase === 'title' || state.phase === 'countdown');
  drawWorld(ctx, state, cam);
  drawHud(ctx, state);
  updateEngineSound();
}
requestAnimationFrame(frame);

// Test/debug hook: lets automated playtests read state and stage scenes.
window.__lastPost = { state, startRace, setupShot, cam };
