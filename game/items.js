// items.js — floating envelope pickups and the four postal items:
// Express (comeback boost), Stamp Roller (telegraphed projectile),
// Glue Pot (dropped hazard) and Wax Seal (one-hit shield).

import { PICKUP_ROWS, PICKUP_LANES, pointAt, nearestOnTrack } from './track.js';
import { hitKart, EXPRESS_SPEED } from './kart.js';

export const ITEM_INFO = {
  express: { label: 'EXPRESS', color: '#22d3ee', hint: 'Twin fans · full speed' },
  roller: { label: 'STAMP ROLLER', color: '#ef4444', hint: 'Rolls down the road' },
  glue: { label: 'GLUE POT', color: '#f59e0b', hint: 'Drop it behind you' },
  wax: { label: 'WAX SEAL', color: '#a78bfa', hint: 'Absorbs one hit' },
};

export function makePickups() {
  const pickups = [];
  for (const s of PICKUP_ROWS) {
    for (const lane of PICKUP_LANES) {
      const p = pointAt(s, lane);
      pickups.push({
        x: p.x, y: p.y, s, lane, active: true, respawn: 0,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  return pickups;
}

// Comeback-weighted draw: leaders mostly get defence, the back of the pack
// mostly gets Express, and a kart far behind almost always does.
export function drawItem(kart, leaderProgress, rng = Math.random) {
  const gapSeconds = Math.max(0, (leaderProgress - kart.progress) / 26);
  const roll = rng();
  if (kart.position >= 6) {
    const expressChance = gapSeconds > 4 ? 0.8 : 0.6;
    if (roll < expressChance) return 'express';
    return roll < 0.85 ? 'roller' : 'wax';
  }
  if (kart.position <= 2) {
    if (roll < 0.45) return 'wax';
    if (roll < 0.8) return 'glue';
    return 'roller';
  }
  if (roll < 0.3) return 'express';
  if (roll < 0.55) return 'roller';
  if (roll < 0.8) return 'glue';
  return 'wax';
}

export function makeItemWorld() {
  return { rollers: [], glues: [] };
}

// Fire the held item. Returns true when something actually launched.
export function useItem(kart, world, events) {
  if (!kart.item || kart.spinTime > 0 || kart.finished) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'express') {
    kart.expressTime = 1.3;
    events.push({ type: 'express', kart });
  } else if (item === 'wax') {
    kart.shieldTime = 4;
    events.push({ type: 'wax', kart });
  } else if (item === 'glue') {
    const back = 3.4;
    world.glues.push({
      x: kart.x - Math.cos(kart.heading) * back,
      y: kart.y - Math.sin(kart.heading) * back,
      owner: kart, armTime: 0.7, life: 22, phase: Math.random() * 6.28,
    });
    events.push({ type: 'glueDrop', kart });
  } else if (item === 'roller') {
    // Half a second of windup with a flashing red path before it launches.
    kart.rollerWindup = 0.5;
    events.push({ type: 'rollerWindup', kart });
  }
  return true;
}

function launchRoller(kart, world, events) {
  const near = nearestOnTrack(kart.x, kart.y, kart.sampleIndex);
  world.rollers.push({
    s: near.s + 3, lane: Math.max(-4.5, Math.min(4.5, near.lateral)),
    speed: Math.max(38, kart.speed + 9), owner: kart, life: 9,
    x: kart.x, y: kart.y, spin: 0,
  });
  events.push({ type: 'rollerLaunch', kart });
}

// Advance pickups, rollers and glue; resolve every item collision.
export function stepItems(world, pickups, karts, dt, leaderProgress, events) {
  for (const pickup of pickups) {
    if (!pickup.active) {
      pickup.respawn -= dt;
      if (pickup.respawn <= 0) pickup.active = true;
      continue;
    }
    for (const kart of karts) {
      if (kart.item || kart.finished) continue;
      const dx = kart.x - pickup.x, dy = kart.y - pickup.y;
      if (dx * dx + dy * dy < 2.3 * 2.3) {
        pickup.active = false;
        pickup.respawn = 8;
        kart.item = drawItem(kart, leaderProgress);
        kart.aiItemDelay = 0.8 + Math.random() * 2.4;
        events.push({ type: 'pickup', kart, item: kart.item });
        break;
      }
    }
  }

  for (const kart of karts) {
    if (kart.rollerWindup > 0) {
      kart.rollerWindup -= dt;
      if (kart.rollerWindup <= 0) launchRoller(kart, world, events);
    }
  }

  for (let i = world.rollers.length - 1; i >= 0; i--) {
    const roller = world.rollers[i];
    roller.life -= dt;
    roller.s += roller.speed * dt;
    roller.spin += roller.speed * dt * 1.6;
    const p = pointAt(roller.s, roller.lane);
    roller.x = p.x; roller.y = p.y;
    let dead = roller.life <= 0;
    if (!dead) {
      for (const kart of karts) {
        if (kart === roller.owner || kart.finished) continue;
        const dx = kart.x - roller.x, dy = kart.y - roller.y;
        if (dx * dx + dy * dy < 2.2 * 2.2) {
          if (hitKart(kart, events)) { dead = true; break; }
        }
      }
    }
    if (dead) world.rollers.splice(i, 1);
  }

  for (let i = world.glues.length - 1; i >= 0; i--) {
    const glue = world.glues[i];
    glue.life -= dt;
    glue.armTime = Math.max(0, glue.armTime - dt);
    let dead = glue.life <= 0;
    if (!dead && glue.armTime <= 0) {
      for (const kart of karts) {
        if (kart.finished) continue;
        // The dropper gets a grace window so a fresh puddle is not a trap
        // for its own kart while it is still pulling away.
        if (kart === glue.owner && glue.life > 20.5) continue;
        const dx = kart.x - glue.x, dy = kart.y - glue.y;
        if (dx * dx + dy * dy < 2.4 * 2.4) {
          if (hitKart(kart, events)) { dead = true; break; }
        }
      }
    }
    if (dead) world.glues.splice(i, 1);
  }
}

export { EXPRESS_SPEED };
