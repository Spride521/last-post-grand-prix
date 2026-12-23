// paint.js — all world art: felt floor, kraft-paper road ribbon with ivory
// edges and red chevrons, sorting-office scenery, envelope pickups, the
// four items in flight, eight saturated karts and the finish arch.

import {
  SAMPLES, ROAD_HALF, CHUTE, LANDMARKS, pointAt, gridSlot, nearestOnTrack,
  chuteDistance,
} from './track.js';
import { applyCamera, project, screenAngle, VIEW_W, VIEW_H } from './camera.js';

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Scenery placed once: parcel stacks, shelf runs, lamps and sorter machines
// offset from the ribbon, never on another leg of the circuit or the chute.
const PROPS = (() => {
  const props = [];
  const kinds = ['parcels', 'shelf', 'lamp', 'machine', 'parcels', 'crates'];
  for (let i = 0; i < 56; i++) {
    const s = (i / 56) * 1020 + hash(i) * 14;
    const side = i % 2 === 0 ? 1 : -1;
    const off = side * (11.8 + hash(i + 50) * 6.5);
    const p = pointAt(s, off);
    if (nearestOnTrack(p.x, p.y).dist < 11) continue;
    if (chuteDistance(p.x, p.y) < 9) continue;
    props.push({ x: p.x, y: p.y, angle: p.heading, kind: kinds[i % kinds.length], seed: i });
  }
  return props;
})();

function drawFloor(ctx, cam) {
  ctx.fillStyle = '#101a33';
  ctx.fillRect(-VIEW_W, -VIEW_H, VIEW_W * 3, VIEW_H * 3);
  const cell = 10;
  const x0 = Math.floor((cam.x - 125) / cell) * cell;
  const y0 = Math.floor((cam.y - 125) / cell) * cell;
  for (let x = x0; x < cam.x + 125; x += cell) {
    for (let y = y0; y < cam.y + 125; y += cell) {
      const checker = ((x / cell + y / cell) % 2 + 2) % 2 === 0;
      ctx.fillStyle = checker ? '#14213f' : '#111c36';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  // Scattered letters on the felt, deterministic per cell.
  for (let x = x0; x < cam.x + 125; x += 9) {
    for (let y = y0; y < cam.y + 125; y += 9) {
      const h = hash(x * 0.37 + y * 1.91);
      if (h < 0.62) continue;
      ctx.save();
      ctx.translate(x + h * 6, y + hash(y - x) * 6);
      ctx.rotate(h * 6.28);
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#f5eeda';
      ctx.fillRect(-1.1, -0.75, 2.2, 1.5);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  }
}

function ribbonPath(ctx, offset) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES.length; i += 2) {
    const sm = SAMPLES[i % SAMPLES.length];
    const x = sm.x + sm.nx * offset, y = sm.y + sm.ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawRoad(ctx) {
  // Kraft-paper asphalt with alternating worn bands.
  for (let i = 0; i < SAMPLES.length; i += 6) {
    const a = SAMPLES[i], b = SAMPLES[(i + 6) % SAMPLES.length];
    ctx.fillStyle = (i / 6) % 2 === 0 ? '#c9a468' : '#bf995c';
    ctx.beginPath();
    ctx.moveTo(a.x + a.nx * ROAD_HALF, a.y + a.ny * ROAD_HALF);
    ctx.lineTo(b.x + b.nx * ROAD_HALF, b.y + b.ny * ROAD_HALF);
    ctx.lineTo(b.x - b.nx * ROAD_HALF, b.y - b.ny * ROAD_HALF);
    ctx.lineTo(a.x - a.nx * ROAD_HALF, a.y - a.ny * ROAD_HALF);
    ctx.closePath();
    ctx.fill();
  }
  // Continuous ivory edges.
  for (const side of [ROAD_HALF, -ROAD_HALF]) {
    ribbonPath(ctx, side);
    ctx.strokeStyle = '#f7efdc';
    ctx.lineWidth = 0.55;
    ctx.stroke();
  }
  // Red-and-white kerbs where the road bends hard.
  for (let i = 0; i < SAMPLES.length; i += 3) {
    const sm = SAMPLES[i];
    if (Math.abs(sm.turn) < 0.5) continue;
    const side = sm.turn > 0 ? ROAD_HALF : -ROAD_HALF;
    const next = SAMPLES[(i + 3) % SAMPLES.length];
    ctx.strokeStyle = (i / 3) % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(sm.x + sm.nx * side, sm.y + sm.ny * side);
    ctx.lineTo(next.x + next.nx * side, next.y + next.ny * side);
    ctx.stroke();
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(247,239,220,0.5)';
  ctx.lineWidth = 0.3;
  for (let i = 0; i < SAMPLES.length; i += 8) {
    const a = SAMPLES[i], b = SAMPLES[(i + 3) % SAMPLES.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
}

function drawChute(ctx, time) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => {
    ctx.beginPath();
    CHUTE.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  };
  path(); ctx.strokeStyle = '#5d4226'; ctx.lineWidth = 7; ctx.stroke();
  path(); ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 5.9; ctx.stroke();
  path(); ctx.strokeStyle = '#a8845a'; ctx.lineWidth = 4.6; ctx.stroke();
  // Canvas seams across the slide.
  ctx.strokeStyle = 'rgba(60,40,20,0.55)';
  ctx.lineWidth = 0.35;
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const seg = Math.min(CHUTE.length - 2, Math.floor(t * (CHUTE.length - 1)));
    const f = t * (CHUTE.length - 1) - seg;
    const a = CHUTE[seg], b = CHUTE[seg + 1];
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
    const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 2.7, y + Math.sin(ang) * 2.7);
    ctx.lineTo(x - Math.cos(ang) * 2.7, y - Math.sin(ang) * 2.7);
    ctx.stroke();
  }
  // Torn-envelope sign pointing into the mailbag mouth.
  const sign = { x: CHUTE[0].x - 8.5, y: CHUTE[0].y - 3 };
  ctx.save();
  ctx.translate(sign.x, sign.y);
  ctx.rotate(0.5 + Math.sin(time * 2.2) * 0.04);
  ctx.fillStyle = '#3b2c1c';
  ctx.fillRect(-0.25, 0, 0.5, 4.6);
  ctx.fillStyle = '#f7efdc';
  ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.22;
  ctx.beginPath(); ctx.roundRect(-3.4, -3.1, 6.8, 4.4, 0.4); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.4, -3.1); ctx.lineTo(0, -0.4); ctx.lineTo(3.4, -3.1);
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-1.7, 0.55); ctx.lineTo(1.1, 0.55); ctx.lineTo(1.1, 0.05);
  ctx.lineTo(2.5, 0.95); ctx.lineTo(1.1, 1.85); ctx.lineTo(1.1, 1.35);
  ctx.lineTo(-1.7, 1.35); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Mailbag mouth: a dark canvas arch over the chute entry.
  ctx.save();
  ctx.translate(CHUTE[0].x, CHUTE[0].y);
  ctx.rotate(Math.PI / 2 + 0.12);
  ctx.fillStyle = '#6d5433';
  ctx.strokeStyle = '#2c2114'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.1, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#171008';
  ctx.beginPath(); ctx.ellipse(0, 0, 3.5, 1.45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawStartStripeAndGrid(ctx) {
  const origin = pointAt(0, 0);
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(origin.heading);
  const cols = 8, w = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#0f172a' : '#f8fafc';
      ctx.fillRect(-1.1 + r * 1.1, -ROAD_HALF + c * w, 1.1, w);
    }
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(248,250,252,0.75)';
  ctx.lineWidth = 0.28;
  for (let slot = 0; slot < 8; slot++) {
    const g = gridSlot(slot);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.heading);
    ctx.strokeRect(-2.6, -1.7, 5.2, 3.4);
    ctx.restore();
  }
}

function drawProp(ctx, prop, time) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.angle);
  const h = hash(prop.seed * 3.3);
  if (prop.kind === 'parcels' || prop.kind === 'crates') {
    for (let i = 0; i < 4; i++) {
      const px = (hash(prop.seed + i) - 0.5) * 6;
      const py = (hash(prop.seed + i + 9) - 0.5) * 5;
      const size = 2.4 + hash(prop.seed + i + 20) * 2.2;
      ctx.fillStyle = i % 2 ? '#9a7648' : '#b08a55';
      ctx.strokeStyle = 'rgba(40,26,12,0.7)'; ctx.lineWidth = 0.18;
      ctx.beginPath(); ctx.roundRect(px - size / 2, py - size / 2, size, size, 0.3);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px - size / 2, py); ctx.lineTo(px + size / 2, py);
      ctx.moveTo(px, py - size / 2); ctx.lineTo(px, py + size / 2);
      ctx.stroke();
    }
  } else if (prop.kind === 'shelf') {
    ctx.fillStyle = '#26355c';
    ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 0.25;
    ctx.beginPath(); ctx.roundRect(-5.5, -1.8, 11, 3.6, 0.4); ctx.fill(); ctx.stroke();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ['#c9a468', '#e7dcc3', '#94a3b8', '#b45309'][i % 4];
      ctx.fillRect(-5 + i * 1.75, -1.25, 1.35, 2.5);
    }
  } else if (prop.kind === 'machine') {
    ctx.fillStyle = '#1f2c4e';
    ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 0.3;
    ctx.beginPath(); ctx.roundRect(-4.6, -3, 9.2, 6, 0.8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(-2.6 + i * 2.6, 0, 0.95, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = h > 0.5 ? '#22d3ee' : '#facc15';
    ctx.beginPath(); ctx.arc(3.6, -2.1, 0.45, 0, Math.PI * 2); ctx.fill();
  } else { // lamp
    const glow = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 9);
    glow.addColorStop(0, 'rgba(250,204,21,0.30)');
    glow.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(0, 0, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(0, 0, 0.34 + Math.sin(time * 3 + prop.seed) * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawLandmarks(ctx, time) {
  // Parcel scales: a brass platform with a giant dial.
  const sc = LANDMARKS.scales;
  ctx.save(); ctx.translate(sc.x, sc.y);
  ctx.fillStyle = '#334155'; ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.roundRect(-8, -6, 16, 12, 1); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7efdc';
  ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 0.5;
  const needle = -0.7 + Math.sin(time * 0.9) * 0.35;
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(needle) * 3.9, Math.sin(needle) * 3.9); ctx.stroke();
  ctx.restore();

  // Stamp drum: the great toothed cylinder inside the U-turn.
  const drum = LANDMARKS.stampDrum;
  ctx.save(); ctx.translate(drum.x, drum.y); ctx.rotate(time * 0.22);
  ctx.fillStyle = '#7f1d1d';
  for (let i = 0; i < 14; i++) {
    ctx.save(); ctx.rotate((i / 14) * Math.PI * 2);
    ctx.fillRect(8.6, -1.15, 2.5, 2.3);
    ctx.restore();
  }
  ctx.fillStyle = '#b91c1c'; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.arc(0, 0, 9.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7efdc';
  ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 4.6px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('POST', 0, 0.2);
  ctx.restore();

  // Sorter machine inside the chicane.
  const sorter = LANDMARKS.sorter;
  ctx.save(); ctx.translate(sorter.x, sorter.y); ctx.rotate(0.35);
  ctx.fillStyle = '#1e3a5f'; ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.roundRect(-9, -5, 18, 10, 1.2); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = ['#f7efdc', '#c9a468', '#e2e8f0'][i % 3];
    ctx.save();
    ctx.translate(-6.5 + i * 3.3, Math.sin(time * 2 + i * 1.7) * 1.6);
    ctx.rotate(Math.sin(i * 2.3) * 0.4);
    ctx.fillRect(-1.3, -0.9, 2.6, 1.8);
    ctx.restore();
  }
  ctx.restore();
}

function drawPickup(ctx, pickup, time) {
  if (!pickup.active) return;
  const bob = Math.sin(time * 3.2 + pickup.phase) * 0.35;
  const p = pointAt(pickup.s, pickup.lane);
  ctx.save();
  ctx.translate(pickup.x, pickup.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0.3, 0.45, 1.7, 1.05, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 0.4, 0, 0, 3.4);
  glow.addColorStop(0, 'rgba(250,204,21,0.4)');
  glow.addColorStop(1, 'rgba(250,204,21,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(p.heading + Math.sin(time * 2.4 + pickup.phase) * 0.18);
  const scale = 1 + bob * 0.12;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff7e0';
  ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 0.2;
  ctx.beginPath(); ctx.roundRect(-1.75, -1.2, 3.5, 2.4, 0.28); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1.75, -1.2); ctx.lineTo(0, 0.25); ctx.lineTo(1.75, -1.2);
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath(); ctx.arc(1.15, -0.62, 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.font = '900 1.15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', -0.55, 0.45);
  ctx.restore();
}

function drawGlue(ctx, glue, time) {
  ctx.save();
  ctx.translate(glue.x, glue.y);
  const armed = glue.armTime <= 0;
  ctx.globalAlpha = armed ? 0.95 : 0.45;
  ctx.fillStyle = '#b45309';
  ctx.beginPath(); ctx.ellipse(0, 0, 2.55, 2.15, glue.phase, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.ellipse(-0.2, -0.15, 2.05, 1.7, glue.phase, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#78350f'; ctx.lineWidth = 0.42;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, ang = t * Math.PI * 4.4 + time * (armed ? 1.4 : 0);
    const r = 0.25 + t * 1.45;
    const x = Math.cos(ang) * r, y = Math.sin(ang) * r * 0.82;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-0.85, -0.75, 0.55, 0.3, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRoller(ctx, roller) {
  ctx.save();
  ctx.translate(roller.x, roller.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0.35, 0.5, 2, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(roller.spin);
  ctx.fillStyle = '#991b1b';
  for (let i = 0; i < 10; i++) {
    ctx.save(); ctx.rotate((i / 10) * Math.PI * 2);
    ctx.fillRect(1.55, -0.42, 0.85, 0.84);
    ctx.restore();
  }
  ctx.fillStyle = '#dc2626'; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 0.28;
  ctx.beginPath(); ctx.arc(0, 0, 1.85, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7efdc';
  ctx.beginPath(); ctx.arc(0, 0, 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 1.25px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✉', 0, 0.05);
  ctx.restore();
}

// Flashing red projected path while a Stamp Roller winds up.
function drawRollerTelegraph(ctx, kart, time) {
  if (kart.rollerWindup <= 0) return;
  const lane = Math.max(-4.5, Math.min(4.5, kart.lateral));
  ctx.save();
  ctx.globalAlpha = 0.45 + Math.sin(time * 26) * 0.3;
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2.2, 1.5]);
  ctx.beginPath();
  for (let d = 3; d <= 42; d += 3) {
    const p = pointAt(kart.s + d, lane);
    if (d === 3) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawKart(ctx, kart, time) {
  const boosting = kart.boostTime > 0 || kart.expressTime > 0;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow stays with the floor, body bobs on its clockwork springs.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(0.45, 0.65, 2.7, 1.85, kart.heading, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.heading);
  const bob = Math.sin(time * 17 + kart.bobPhase) * Math.min(1, Math.abs(kart.speed) / 24) * 0.07;
  ctx.translate(0, bob);

  // Cyan exhaust fans: the one colour reserved for speed.
  if (boosting) {
    const flicker = 0.75 + Math.sin(time * 46 + kart.id * 2) * 0.3;
    for (const side of [-0.85, 0.85]) {
      const grad = ctx.createLinearGradient(-2.3, side, -2.3 - 4.6 * flicker, side);
      grad.addColorStop(0, 'rgba(165,243,252,0.95)');
      grad.addColorStop(0.45, 'rgba(34,211,238,0.75)');
      grad.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-2.25, side - 0.52);
      ctx.lineTo(-2.3 - 4.8 * flicker, side);
      ctx.lineTo(-2.25, side + 0.52);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels: black silhouettes, front pair turned with the steering.
  ctx.fillStyle = '#0b0f1a';
  for (const [wx, wy, front] of [[1.55, -1.42, 1], [1.55, 1.42, 1], [-1.6, -1.48, 0], [-1.6, 1.48, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(kart.steer * 0.42);
    ctx.beginPath(); ctx.roundRect(-0.78, -0.42, 1.56, 0.84, 0.34); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(0, 0, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0b0f1a';
    ctx.restore();
  }

  // Body: saturated shell, ivory postal stripe, oversized emblem.
  ctx.fillStyle = kart.color;
  ctx.strokeStyle = 'rgba(2,6,23,0.85)'; ctx.lineWidth = 0.22;
  ctx.beginPath();
  ctx.moveTo(2.55, 0);
  ctx.quadraticCurveTo(2.35, -1.25, 1.15, -1.38);
  ctx.lineTo(-1.9, -1.42);
  ctx.quadraticCurveTo(-2.45, -1.4, -2.45, -0.7);
  ctx.lineTo(-2.45, 0.7);
  ctx.quadraticCurveTo(-2.45, 1.4, -1.9, 1.42);
  ctx.lineTo(1.15, 1.38);
  ctx.quadraticCurveTo(2.35, 1.25, 2.55, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.roundRect(-2.3, -0.34, 4.35, 0.68, 0.3); ctx.fill();
  // Mail sack behind the driver.
  ctx.fillStyle = '#8a6a42';
  ctx.strokeStyle = 'rgba(40,26,12,0.8)'; ctx.lineWidth = 0.16;
  ctx.beginPath(); ctx.roundRect(-2.35, -1.05, 1.15, 2.1, 0.45); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f7efdc';
  ctx.fillRect(-2.15, -0.55, 0.75, 0.5);
  ctx.fillRect(-2.1, 0.25, 0.65, 0.45);
  // Cockpit and helmet.
  ctx.fillStyle = '#17233f';
  ctx.beginPath(); ctx.ellipse(-0.35, 0, 1.05, 0.92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.strokeStyle = 'rgba(2,6,23,0.7)'; ctx.lineWidth = 0.16;
  ctx.beginPath(); ctx.arc(-0.42, 0, 0.68, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-0.42, 0, 0.68, -0.7, 0.7); ctx.lineTo(-0.42, 0); ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.ellipse(0.02, 0, 0.3, 0.5, 0, 0, Math.PI * 2); ctx.fill();
  // Nose emblem.
  ctx.fillStyle = '#fff7e0';
  ctx.strokeStyle = 'rgba(2,6,23,0.65)'; ctx.lineWidth = 0.14;
  ctx.beginPath(); ctx.arc(1.62, 0, 0.62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#b91c1c';
  ctx.font = '900 0.95px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(kart.emblem, 1.62, 0.04);
  // Headlamps.
  ctx.fillStyle = '#fde68a';
  for (const side of [-0.82, 0.82]) {
    ctx.beginPath(); ctx.arc(2.28, side, 0.24, 0, Math.PI * 2); ctx.fill();
  }
  // Drift spark glow at the rear wheels, gold then cyan.
  if (kart.drifting && kart.driftTier > 0) {
    ctx.fillStyle = kart.driftTier === 2 ? 'rgba(34,211,238,0.85)' : 'rgba(250,204,21,0.85)';
    for (const side of [-1.5, 1.5]) {
      ctx.beginPath(); ctx.arc(-1.7, side, 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // Wax Seal ring and spin stars stay upright around the kart.
  if (kart.shieldTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(167,139,250,0.95)';
    ctx.lineWidth = 0.42;
    ctx.setLineDash([1.5, 0.9]);
    ctx.lineDashOffset = -time * 6;
    ctx.beginPath(); ctx.arc(0, 0, 3.35, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath(); ctx.arc(0, -3.35, 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ede9fe';
    ctx.font = '900 0.8px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✉', 0, -3.32);
    ctx.restore();
  }
  if (kart.spinTime > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 3; i++) {
      const ang = time * 11 + i * 2.09;
      const sx = Math.cos(ang) * 2.7, sy = Math.sin(ang) * 2.7;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const r = k % 2 === 0 ? 0.55 : 0.24;
        const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The striped finish arch, drawn in screen space so its banner always reads.
function drawArch(ctx, cam) {
  const origin = pointAt(0, 0);
  const centre = project(cam, origin.x, origin.y);
  if (centre.x < -320 || centre.x > VIEW_W + 320 ||
      centre.y < -220 || centre.y > VIEW_H + 220) return;
  const angle = screenAngle(cam, origin.heading + Math.PI / 2);
  const width = (ROAD_HALF * 2 + 5) * cam.scale;
  const bannerW = Math.max(width, 378);   // wide enough for the lettering
  ctx.save();
  ctx.translate(centre.x, centre.y);
  ctx.rotate(angle);
  // Posts.
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-width / 2 - 7, -6, 14, 92);
  ctx.fillRect(width / 2 - 7, -6, 14, 92);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-width / 2 - 7, 18, 14, 13);
  ctx.fillRect(width / 2 - 7, 18, 14, 13);
  ctx.fillRect(-width / 2 - 7, 48, 14, 13);
  ctx.fillRect(width / 2 - 7, 48, 14, 13);
  // Banner with checker trim.
  ctx.fillStyle = '#101a33';
  ctx.strokeStyle = '#f7efdc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-bannerW / 2, -34, bannerW, 58, 10); ctx.fill(); ctx.stroke();
  const cells = 16, cw = bannerW / cells;
  for (let i = 0; i < cells; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f8fafc' : '#0f172a';
    ctx.fillRect(-bannerW / 2 + i * cw, -34, cw, 9);
    ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#f8fafc';
    ctx.fillRect(-bannerW / 2 + i * cw, 15, cw, 9);
  }
  ctx.fillStyle = '#f7efdc';
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✉ LAST POST GRAND PRIX ✉', 0, -5);
  ctx.restore();
}

function drawNameTags(ctx, state, cam) {
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const kart of state.karts) {
    const p = project(cam, kart.x, kart.y);
    if (p.x < -60 || p.x > VIEW_W + 60 || p.y < -40 || p.y > VIEW_H + 40) continue;
    const label = kart.isPlayer ? 'YOU' : kart.name;
    const w = ctx.measureText(label).width + 16;
    const y = p.y - 34;
    ctx.fillStyle = 'rgba(8,13,28,0.72)';
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, y - 9, w, 18, 9); ctx.fill();
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(p.x - w / 2 + 9, y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(label, p.x + 5, y + 0.5);
  }
}

// Full world render for one frame.
export function drawWorld(ctx, state, cam) {
  const time = state.time;
  ctx.save();
  ctx.fillStyle = '#0d1528';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  applyCamera(ctx, cam, time);
  drawFloor(ctx, cam);
  for (const prop of PROPS) {
    if (Math.hypot(prop.x - cam.x, prop.y - cam.y) < 130) drawProp(ctx, prop, time);
  }
  drawLandmarks(ctx, time);
  drawChute(ctx, time);
  drawRoad(ctx);
  drawStartStripeAndGrid(ctx);
  for (const glue of state.world.glues) drawGlue(ctx, glue, time);
  for (const pickup of state.pickups) drawPickup(ctx, pickup, time);
  for (const kart of state.karts) drawRollerTelegraph(ctx, kart, time);
  const ordered = [...state.karts].sort((a, b) =>
    (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const kart of ordered) drawKart(ctx, kart, time);
  for (const roller of state.world.rollers) drawRoller(ctx, roller);
  drawParticles(ctx, state.particles);
  ctx.restore();
  drawArch(ctx, cam);
  drawNameTags(ctx, state, cam);
}
