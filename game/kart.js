// kart.js — one clockwork mail kart: arcade handling with an intentional
// drift, two boost tiers, a single-spin hit reaction and lap bookkeeping.

import {
  TRACK_LENGTH, CHECKPOINTS, TOTAL_LAPS, ROAD_HALF,
  nearestOnTrack, chuteDistance, CHUTE_HALF, sDelta, pointAt,
} from './track.js';

export const TOP_SPEED = 32;          // m/s under engine power
export const GOLD_BOOST = { speed: 38, time: 0.55, charge: 0.65 };
export const CYAN_BOOST = { speed: 43, time: 0.9, charge: 1.35 };
export const EXPRESS_SPEED = 43;

export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

let nextKartId = 0;

export function makeKart({ name, color, trim, emblem, isPlayer = false, habit = '' }) {
  return {
    id: nextKartId++,
    name, color, trim, emblem, isPlayer, habit,
    x: 0, y: 0, heading: 0, velAngle: 0, speed: 0,
    steer: 0, throttle: 0, brake: 0, wantDrift: false,
    drifting: false, driftDir: 0, driftTime: 0, driftTier: 0,
    boostTime: 0, boostSpeed: 0, expressTime: 0,
    spinTime: 0, spinFrom: 0, immuneTime: 0, shieldTime: 0,
    item: null, itemTimer: 0, rollerWindup: 0,
    s: 0, sampleIndex: 0, lateral: 0, offRoad: false, inChute: false,
    progress: 0, lap: 1, nextGate: 0, gatesThisLap: 0,
    position: 8, finished: false, finishTime: 0, bestLap: 0, lapStart: 0,
    wrongWay: false, wheelSpin: 0, bobPhase: Math.random() * 6.28,
    skill: 1, laneBias: 0, aiThink: 0, aiItemDelay: 0,
  };
}

export function placeKart(kart, x, y, heading, s) {
  kart.x = x; kart.y = y;
  kart.heading = heading; kart.velAngle = heading;
  kart.speed = 0; kart.s = s;
  kart.sampleIndex = nearestOnTrack(x, y).index;
  // Progress is measured from the finish stripe: grid slots sit a few
  // metres behind it, so they start slightly negative on lap one.
  kart.progress = s > TRACK_LENGTH / 2 ? s - TRACK_LENGTH : s;
  kart.lap = 1; kart.nextGate = 0; kart.gatesThisLap = 0;
  kart.finished = false; kart.finishTime = 0;
}

// A hit spins the kart exactly once over 0.55 s, sheds 35% of its speed
// and grants brief immunity so a second hit cannot chain.
export function hitKart(kart, events) {
  if (kart.spinTime > 0 || kart.immuneTime > 0 || kart.finished) return false;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.immuneTime = 1.2;
    events.push({ type: 'shieldPop', kart });
    return true;
  }
  kart.spinTime = 0.55;
  kart.spinFrom = kart.heading;
  kart.speed *= 0.65;
  kart.drifting = false; kart.driftTime = 0; kart.driftTier = 0;
  kart.boostTime = 0; kart.expressTime = 0;
  kart.immuneTime = 1.2;
  events.push({ type: 'hit', kart });
  return true;
}

export function grantBoost(kart, speed, time) {
  kart.boostSpeed = Math.max(kart.boostSpeed, speed);
  kart.boostTime = Math.max(kart.boostTime, time);
}

function releaseDrift(kart, events) {
  if (kart.driftTier === 2) {
    grantBoost(kart, CYAN_BOOST.speed, CYAN_BOOST.time);
    events.push({ type: 'boost', kart, tier: 2 });
  } else if (kart.driftTier === 1) {
    grantBoost(kart, GOLD_BOOST.speed, GOLD_BOOST.time);
    events.push({ type: 'boost', kart, tier: 1 });
  }
  kart.drifting = false; kart.driftTime = 0; kart.driftTier = 0;
}

// Advance one kart by dt seconds. `events` collects lap/boost/hit news for
// the race director (sound, banners, particles).
export function stepKart(kart, dt, raceTime, events) {
  kart.immuneTime = Math.max(0, kart.immuneTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.boostTime = Math.max(0, kart.boostTime - dt);
  if (kart.boostTime === 0) kart.boostSpeed = 0;
  kart.expressTime = Math.max(0, kart.expressTime - dt);
  kart.wheelSpin += kart.speed * dt * 2.4;

  const boosting = kart.boostTime > 0 || kart.expressTime > 0;
  const boostCap = Math.max(kart.boostTime > 0 ? kart.boostSpeed : 0,
    kart.expressTime > 0 ? EXPRESS_SPEED : 0);

  // --- steering and drift -------------------------------------------------
  if (kart.spinTime > 0) {
    kart.spinTime = Math.max(0, kart.spinTime - dt);
    const f = 1 - kart.spinTime / 0.55;
    kart.heading = kart.spinFrom + f * Math.PI * 2;   // exactly one turn
    if (kart.spinTime === 0) kart.heading = kart.velAngle;
    kart.speed = Math.max(0, kart.speed - 14 * dt);
  } else {
    const speedFactor = Math.min(1, Math.abs(kart.speed) / 16);
    const reversing = kart.speed < -0.5;
    if (!kart.drifting && kart.wantDrift && Math.abs(kart.steer) > 0.25 &&
        kart.speed > 14) {
      kart.drifting = true;
      kart.driftDir = Math.sign(kart.steer);
      kart.driftTime = 0; kart.driftTier = 0;
      events.push({ type: 'driftStart', kart });
    }
    if (kart.drifting) {
      if (!kart.wantDrift || kart.speed < 9) {
        releaseDrift(kart, events);
      } else {
        kart.driftTime += dt;
        kart.driftTier = kart.driftTime >= CYAN_BOOST.charge ? 2
          : kart.driftTime >= GOLD_BOOST.charge ? 1 : 0;
        // Latched slide direction; countersteer opens or tightens the exit.
        const counter = kart.steer * kart.driftDir;   // +1 into, -1 against
        const yaw = (95 + counter * 26) * Math.PI / 180;
        kart.heading += kart.driftDir * yaw * dt * Math.max(0.35, speedFactor);
      }
    } else {
      const yaw = 72 * Math.PI / 180 * speedFactor;
      kart.heading += kart.steer * yaw * dt * (reversing ? -1 : 1);
    }
    kart.heading = angleWrap(kart.heading);
  }

  // Velocity direction trails the nose: tightly on grip, loosely in a drift
  // where it lags by up to ~24 degrees of slip.
  const slipTarget = kart.drifting ? -kart.driftDir * 0.42 : 0;
  const gripRate = kart.drifting ? 3.2 : 9.5;
  const desiredVel = kart.heading + slipTarget;
  kart.velAngle += angleWrap(desiredVel - kart.velAngle) *
    Math.min(1, gripRate * dt);
  kart.velAngle = angleWrap(kart.velAngle);

  // --- longitudinal forces ------------------------------------------------
  const near = nearestOnTrack(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  kart.lateral = near.lateral;
  kart.inChute = chuteDistance(kart.x, kart.y) <= CHUTE_HALF;
  kart.offRoad = near.dist > ROAD_HALF && !kart.inChute;

  let cap = TOP_SPEED * kart.skill;
  if (boosting) cap = Math.max(cap, boostCap);
  if (kart.inChute && !boosting) cap = Math.min(cap, 15);
  if (kart.offRoad && !boosting) cap = Math.min(cap, 12);

  if (kart.spinTime <= 0) {
    if (kart.throttle > 0) {
      // Full shove off the line, tapering as speed approaches the current
      // cap so engine power alone can never push past it.
      const headroom = Math.max(0, Math.min(1, (cap - kart.speed) / 7));
      const accel = 11 * (kart.offRoad ? 0.5 : 1) *
        kart.throttle * (kart.catchUp || 1) * headroom;
      kart.speed += accel * dt;
    }
    if (kart.brake > 0) {
      if (kart.speed > 0.6) kart.speed -= 22 * kart.brake * dt;
      else kart.speed = Math.max(-9, kart.speed - 8 * kart.brake * dt);
    }
  }
  // Drag pulls speed toward the current cap (felt flooring, chute canvas,
  // or simply the engine limit once a boost ends).
  if (kart.speed > cap) {
    const pull = kart.offRoad || kart.inChute ? 2.6 : 1.1;
    kart.speed += (cap - kart.speed) * Math.min(1, pull * dt);
  }
  if (kart.throttle === 0 && kart.brake === 0 && kart.spinTime <= 0) {
    kart.speed -= kart.speed * 0.35 * dt;      // gentle coast-down
    if (Math.abs(kart.speed) < 0.05) kart.speed = 0;
  }
  kart.speed = Math.max(-10, Math.min(46, kart.speed));

  kart.x += Math.cos(kart.velAngle) * kart.speed * dt;
  kart.y += Math.sin(kart.velAngle) * kart.speed * dt;

  updateProgress(kart, dt, raceTime, events);
}

// Track arc-length progress, checkpoint order and lap counting. A lap only
// counts when all eight gates were passed in order before the stripe.
function updateProgress(kart, dt, raceTime, events) {
  const near = nearestOnTrack(kart.x, kart.y, kart.sampleIndex);
  kart.sampleIndex = near.index;
  let delta = sDelta(near.s, kart.s);
  const maxStep = 55 * dt + 0.6;               // no infield teleports
  delta = Math.max(-maxStep, Math.min(maxStep, delta));
  const before = kart.progress;
  kart.progress += delta;
  kart.s = near.s;
  kart.lateral = near.lateral;
  kart.wrongWay = kart.speed > 5 &&
    Math.cos(angleWrap(kart.velAngle - near.heading)) < -0.35;

  // Checkpoint gates, in order, forward only.
  if (kart.nextGate < CHECKPOINTS.length) {
    const gateS = CHECKPOINTS[kart.nextGate];
    // The next occurrence of this gate in unwrapped progress space.
    let gateProgress = Math.floor((before - gateS) / TRACK_LENGTH) *
      TRACK_LENGTH + gateS;
    if (gateProgress <= before) gateProgress += TRACK_LENGTH;
    if (before < gateProgress && kart.progress >= gateProgress) {
      kart.nextGate++;
      kart.gatesThisLap++;
      events.push({ type: 'gate', kart, gate: kart.nextGate });
    }
  }

  // Crossing the finish stripe forward. The epsilon matters: progress can
  // land a hair under the line in floating point and must still count.
  const lapLine = (Math.floor(before / TRACK_LENGTH) + 1) * TRACK_LENGTH;
  if (before < lapLine && kart.progress >= lapLine - 1e-6 && lapLine > 0) {
    if (kart.gatesThisLap >= CHECKPOINTS.length) {
      const lapTime = raceTime - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 5 &&
          (kart.bestLap === 0 || lapTime < kart.bestLap)) {
        kart.bestLap = lapTime;
      }
      kart.lapStart = raceTime;
      if (kart.lap >= TOTAL_LAPS && !kart.finished) {
        kart.finished = true;
        kart.finishTime = raceTime;
        events.push({ type: 'finish', kart });
      } else if (!kart.finished) {
        kart.lap++;
        events.push({ type: 'lap', kart, lap: kart.lap });
      }
    } else if (!kart.finished) {
      events.push({ type: 'missedGate', kart });
    }
    kart.nextGate = 0;
    kart.gatesThisLap = 0;
  }
}

// Put a stuck kart back on the centreline, facing along the road.
export function resetKartToRoad(kart) {
  const p = pointAt(kart.s, 0);
  kart.x = p.x; kart.y = p.y;
  kart.heading = p.heading; kart.velAngle = p.heading;
  kart.speed = Math.min(kart.speed, 8);
  kart.drifting = false; kart.driftTime = 0; kart.driftTier = 0;
  kart.spinTime = 0;
}
