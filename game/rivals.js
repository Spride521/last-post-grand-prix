// rivals.js — the seven clockwork rivals. Each steers toward a point ahead
// on the spline, brakes for curvature, shifts lanes around slower karts and
// keeps one visible habit the player can learn to read.

import { pointAt, sDelta, CHUTE, CHUTE_ENTRY_S } from './track.js';
import { angleWrap } from './kart.js';
import { useItem } from './items.js';

// Roster in grid order. The player starts eighth, behind all of them.
export const RIVAL_DEFS = [
  { name: 'RUBY', color: '#e11d48', trim: '#fecdd3', emblem: 'R', habit: 'late-apex', skill: 0.983 },
  { name: 'EMBER', color: '#f97316', trim: '#ffedd5', emblem: 'E', habit: 'early-brake', skill: 0.973 },
  { name: 'MUSTARD', color: '#eab308', trim: '#fef9c3', emblem: 'M', habit: 'pickup-hunter', skill: 0.968 },
  { name: 'FERN', color: '#22c55e', trim: '#dcfce7', emblem: 'F', habit: 'chute-runner', skill: 0.978 },
  { name: 'LAGOON', color: '#14b8a6', trim: '#ccfbf1', emblem: 'L', habit: 'long-drifter', skill: 0.976 },
  { name: 'POSTMAN BLUE', color: '#2563eb', trim: '#dbeafe', emblem: 'B', habit: 'inside-guard', skill: 0.98 },
  { name: 'VIOLET', color: '#8b5cf6', trim: '#ede9fe', emblem: 'V', habit: 'exit-boost', skill: 0.985 },
];

export const PLAYER_DEF = {
  name: 'YOU · LAST POST', color: '#f8fafc', trim: '#dc2626', emblem: '✉',
  habit: 'player', skill: 1,
};

// Where a rival wants to be sideways on the road, by habit and corner.
function desiredLane(kart, turnAhead, pickups) {
  const inside = turnAhead > 0.12 ? 3.4 : turnAhead < -0.12 ? -3.4 : 0;
  switch (kart.habit) {
    case 'late-apex': return -inside * 0.7;          // wide in, late to apex
    case 'inside-guard': return inside;              // hugs the inside line
    case 'long-drifter': return -inside * 0.55;      // wide entry for drift
    case 'pickup-hunter': {
      let best = null, bestGap = 60;
      for (const p of pickups) {
        if (!p.active) continue;
        const gap = sDelta(p.s, kart.s);
        if (gap > 4 && gap < bestGap) { bestGap = gap; best = p; }
      }
      return best ? best.lane : kart.laneBias;
    }
    default: return kart.laneBias;
  }
}

// Speed a rival is willing to carry given the bend ahead and its habit.
function cornerSpeed(kart, turnAhead) {
  const bend = Math.abs(turnAhead);
  let target = 32;
  if (bend > 0.25) target = 27;
  if (bend > 0.55) target = 21.5;
  if (bend > 0.95) target = 16.5;
  if (bend > 1.4) target = 13;
  if (kart.habit === 'early-brake') target -= 2.2;
  if (kart.habit === 'late-apex') target += 0.8;
  return target * kart.skill;
}

function steerToward(kart, tx, ty) {
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleWrap(want - kart.heading);
  kart.steer = Math.max(-1, Math.min(1, diff * 2.1));
  return diff;
}

// Set one rival's controls for this tick. `ctx` carries the whole field so
// rivals can avoid each other and time their items.
export function driveRival(kart, dt, ctx) {
  const { karts, pickups, world, events, leaderProgress } = ctx;
  if (kart.finished) { kart.throttle = 0.55; kart.brake = 0; }

  // Catch-up help is capped at 4% extra acceleration, and only from behind.
  const behind = leaderProgress - kart.progress;
  kart.catchUp = behind > 60 ? 1.04 : behind > 25 ? 1.02 : 1;

  const look = 9 + kart.speed * 0.42;
  const ahead = pointAt(kart.s + look + 16, 0);
  let lane = desiredLane(kart, ahead.turn, pickups);

  // Shift lanes around a slower kart directly ahead.
  for (const other of karts) {
    if (other === kart) continue;
    const gap = sDelta(other.s, kart.s);
    if (gap > 2 && gap < 13 && Math.abs(other.lateral - kart.lateral) < 3 &&
        other.speed < kart.speed - 1) {
      lane = Math.max(-4.6, Math.min(4.6,
        kart.lateral + (kart.lateral >= other.lateral ? 3.6 : -3.6)));
    }
  }
  kart.laneBias += (lane - kart.laneBias) * Math.min(1, 1.6 * dt);

  // Fern takes the mailbag chute when she is boosting; everyone else takes
  // the paved chicane. The chute path is a short list of waypoints.
  const chuteGap = sDelta(CHUTE_ENTRY_S, kart.s);
  const wantsChute = kart.habit === 'chute-runner' &&
    (kart.expressTime > 0 || kart.boostTime > 0) &&
    chuteGap > -6 && chuteGap < 46;
  if (wantsChute || (kart.inChute && kart.habit === 'chute-runner')) {
    // Only waypoints still ahead of the nose count, so a kart deep in the
    // chute never steers back toward the mailbag mouth behind it.
    const wp = CHUTE.find((p) => {
      const dx = p.x - kart.x, dy = p.y - kart.y;
      return Math.hypot(dx, dy) > 7 &&
        dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading) > 0;
    }) || CHUTE[CHUTE.length - 1];
    steerToward(kart, wp.x, wp.y);
    kart.throttle = 1; kart.brake = 0; kart.wantDrift = false;
  } else {
    const target = pointAt(kart.s + look, kart.laneBias);
    const diff = steerToward(kart, target.x, target.y);
    const limit = cornerSpeed(kart, ahead.turn);
    if (kart.speed > limit + 1.5 && !kart.finished) {
      kart.throttle = 0; kart.brake = Math.min(1, (kart.speed - limit) / 7);
    } else {
      kart.throttle = 1; kart.brake = 0;
    }
    // Lagoon drifts the long sweepers; others drift only sharp bends.
    const driftBend = kart.habit === 'long-drifter' ? 0.5 : 0.95;
    kart.wantDrift = Math.abs(ahead.turn) > driftBend && kart.speed > 17 &&
      Math.abs(diff) > 0.12;
    if (kart.drifting && kart.driftTier >= 1 &&
        Math.abs(ahead.turn) < 0.35) {
      kart.wantDrift = false;             // release on the exit, take boost
    }
  }

  // Item timing by habit: Violet saves boosts for corner exits, Mustard
  // fires quickly, leaders drop glue when someone is close behind.
  if (kart.item && !kart.finished) {
    kart.aiItemDelay -= dt;
    let fire = kart.aiItemDelay <= 0;
    if (kart.item === 'express' && kart.habit === 'exit-boost') {
      fire = fire && Math.abs(ahead.turn) < 0.3;
    }
    if (kart.item === 'glue') {
      const chaser = karts.some((o) => o !== kart &&
        sDelta(kart.s, o.s) > 3 && sDelta(kart.s, o.s) < 26);
      fire = fire && (chaser || kart.aiItemDelay < -3);
    }
    if (kart.item === 'roller') {
      const targetAhead = karts.some((o) => o !== kart &&
        sDelta(o.s, kart.s) > 8 && sDelta(o.s, kart.s) < 70);
      fire = fire && targetAhead;
    }
    if (fire) useItem(kart, world, events);
  }
}
