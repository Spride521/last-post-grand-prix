// hud.js — screen-space overlays: position + lap top-left, circuit map
// top-right, held item bottom-left, speed + drift pips bottom-right, plus
// countdown, banners, the title card and the results sheet.

import { SAMPLES, CHUTE, TOTAL_LAPS } from './track.js';
import { ITEM_INFO } from './items.js';
import { VIEW_W, VIEW_H } from './camera.js';

const ORDINALS = ['1ST', '2ND', '3RD', '4TH', '5TH', '6TH', '7TH', '8TH'];

export function ordinal(n) { return ORDINALS[n - 1] || `${n}TH`; }

export function formatTime(seconds) {
  if (!seconds || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.fillStyle = 'rgba(8,13,28,0.78)';
  ctx.strokeStyle = 'rgba(247,239,220,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, radius); ctx.fill(); ctx.stroke();
}

function drawPositionLap(ctx, state) {
  const player = state.player;
  panel(ctx, 18, 16, 216, 104);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#facc15';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(ordinal(player.position), 34, 70);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 17px system-ui, sans-serif';
  const lapLabel = player.lap >= TOTAL_LAPS
    ? `FINAL LAP ${player.lap}/${TOTAL_LAPS}` : `LAP ${player.lap}/${TOTAL_LAPS}`;
  ctx.fillText(lapLabel, 36, 102);
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(formatTime(state.raceTime), 220, 42);
  if (player.bestLap > 0) {
    ctx.font = '700 12.5px system-ui, sans-serif';
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 220, 64);
  }
}

// Circuit map with eight coloured dots, the chute and the finish tick.
const MAP_BOUNDS = (() => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const sm of SAMPLES) {
    minX = Math.min(minX, sm.x); maxX = Math.max(maxX, sm.x);
    minY = Math.min(minY, sm.y); maxY = Math.max(maxY, sm.y);
  }
  return { minX, maxX, minY, maxY };
})();

function drawMinimap(ctx, state) {
  const box = { x: VIEW_W - 218, y: 16, w: 200, h: 168 };
  panel(ctx, box.x, box.y, box.w, box.h);
  const pad = 16;
  const scale = Math.min((box.w - pad * 2) / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX),
    (box.h - pad * 2 - 14) / (MAP_BOUNDS.maxY - MAP_BOUNDS.minY));
  const ox = box.x + box.w / 2 -
    ((MAP_BOUNDS.minX + MAP_BOUNDS.maxX) / 2) * scale;
  const oy = box.y + (box.h + 12) / 2 -
    ((MAP_BOUNDS.minY + MAP_BOUNDS.maxY) / 2) * scale;
  const px = (x) => ox + x * scale, py = (y) => oy + y * scale;

  ctx.strokeStyle = '#c9a468';
  ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  SAMPLES.forEach((sm, i) => i === 0 ? ctx.moveTo(px(sm.x), py(sm.y))
    : ctx.lineTo(px(sm.x), py(sm.y)));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = 'rgba(247,239,220,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Shortcut chute in canvas brown so the route reads on the map too.
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  CHUTE.forEach((p, i) => i === 0 ? ctx.moveTo(px(p.x), py(p.y))
    : ctx.lineTo(px(p.x), py(p.y)));
  ctx.stroke();

  // Finish tick.
  const f = SAMPLES[0];
  ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px(f.x) - 6, py(f.y)); ctx.lineTo(px(f.x) + 6, py(f.y));
  ctx.stroke();

  for (const kart of state.karts) {
    if (kart.isPlayer) continue;
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(px(kart.x), py(kart.y), 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  const p = state.player;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(px(p.x), py(p.y), 6.4, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = 'rgba(226,232,240,0.9)';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SORTING OFFICE CIRCUIT', box.x + box.w / 2, box.y + 15);
}

function drawItemIcon(ctx, item, cx, cy, size) {
  const info = ITEM_INFO[item];
  ctx.save();
  ctx.translate(cx, cy);
  if (item === 'express') {
    ctx.fillStyle = info.color;
    for (const side of [-0.34, 0.34]) {
      ctx.beginPath();
      ctx.moveTo(-size * 0.55, side * size);
      ctx.lineTo(size * 0.1, side * size - size * 0.3);
      ctx.lineTo(size * 0.62, side * size);
      ctx.lineTo(size * 0.1, side * size + size * 0.3);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ecfeff';
    ctx.font = `900 ${size * 0.72}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('»', 0, 1);
  } else if (item === 'roller') {
    ctx.fillStyle = '#991b1b';
    for (let i = 0; i < 10; i++) {
      ctx.save(); ctx.rotate((i / 10) * Math.PI * 2);
      ctx.fillRect(size * 0.42, -size * 0.11, size * 0.24, size * 0.22);
      ctx.restore();
    }
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.arc(0, 0, size * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(0, 0, size * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.font = `900 ${size * 0.42}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✉', 0, 1);
  } else if (item === 'glue') {
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.roundRect(-size * 0.34, -size * 0.1, size * 0.68, size * 0.62, 5); ctx.fill();
    ctx.fillStyle = info.color;
    ctx.beginPath(); ctx.ellipse(0, -size * 0.12, size * 0.42, size * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff7e0'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -size * 0.12, size * 0.2, 0.4, Math.PI * 1.7);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(size * 0.3, size * 0.18, size * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'wax') {
    ctx.strokeStyle = info.color; ctx.lineWidth = 5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(0, 0, size * 0.52, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7c3aed';
    ctx.beginPath(); ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ede9fe';
    ctx.font = `900 ${size * 0.4}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✉', 0, 1);
  }
  ctx.restore();
}

function drawItemBox(ctx, state) {
  const player = state.player;
  const box = { x: 18, y: VIEW_H - 128, w: 196, h: 110 };
  panel(ctx, box.x, box.y, box.w, box.h);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('ITEM · SPACE / CLICK', box.x + 14, box.y + 20);
  if (player.item) {
    const info = ITEM_INFO[player.item];
    drawItemIcon(ctx, player.item, box.x + 48, box.y + 62, 52);
    ctx.fillStyle = info.color;
    ctx.font = '900 19px system-ui, sans-serif';
    const words = info.label.split(' ');
    words.forEach((word, i) => ctx.fillText(word, box.x + 88, box.y + 56 + i * 21));
    ctx.fillStyle = 'rgba(226,232,240,0.8)';
    ctx.font = '600 11.5px system-ui, sans-serif';
    ctx.fillText(info.hint, box.x + 14, box.y + 100);
  } else if (player.rollerWindup > 0) {
    drawItemIcon(ctx, 'roller', box.x + 48, box.y + 62, 52);
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText('ROLLING…', box.x + 88, box.y + 66);
  } else {
    ctx.strokeStyle = 'rgba(247,239,220,0.4)';
    ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.roundRect(box.x + 22, box.y + 34, 52, 52, 10); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(226,232,240,0.75)';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('Grab an', box.x + 88, box.y + 56);
    ctx.fillText('envelope!', box.x + 88, box.y + 76);
  }
}

function drawSpeedAndDrift(ctx, state) {
  const player = state.player;
  const box = { x: VIEW_W - 214, y: VIEW_H - 128, w: 196, h: 110 };
  panel(ctx, box.x, box.y, box.w, box.h);
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTime > 0 || player.expressTime > 0 ? '#22d3ee' : '#f8fafc';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(String(kmh), box.x + box.w - 52, box.y + 56);
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.85)';
  ctx.fillText('km/h', box.x + box.w - 14, box.y + 56);

  // Two drift-charge pips: gold at 0.65 s, cyan at 1.35 s.
  ctx.textAlign = 'left';
  ctx.font = '800 11px system-ui, sans-serif';
  ctx.fillText('DRIFT BOOST', box.x + 14, box.y + 78);
  const tiers = [
    { at: 0.65, color: '#facc15', label: 'GOLD' },
    { at: 1.35, color: '#22d3ee', label: 'CYAN' },
  ];
  tiers.forEach((tier, i) => {
    const px = box.x + 14 + i * 88, py = box.y + 86;
    const filled = player.driftTime >= tier.at;
    const partial = Math.min(1, player.driftTime / tier.at);
    ctx.fillStyle = 'rgba(148,163,184,0.3)';
    ctx.beginPath(); ctx.roundRect(px, py, 80, 12, 6); ctx.fill();
    if (partial > 0) {
      ctx.fillStyle = tier.color;
      ctx.globalAlpha = filled ? 1 : 0.55;
      ctx.beginPath(); ctx.roundRect(px, py, 80 * partial, 12, 6); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = filled ? tier.color : 'rgba(226,232,240,0.6)';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.fillText(tier.label, px + 4, py + 10);
  });
  if (player.offRoad) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('FELT FLOOR — SLOW!', box.x + box.w - 14, box.y + 78);
  } else if (player.inChute) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('MAILBAG CHUTE!', box.x + box.w - 14, box.y + 78);
  }
}

function drawCentreBanner(ctx, state) {
  const banner = state.banner;
  if (!banner || banner.time <= 0) return;
  const alpha = Math.min(1, banner.time / 0.35);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(8,13,28,0.9)';
  ctx.strokeText(banner.text, VIEW_W / 2, 168);
  ctx.fillStyle = banner.color || '#f8fafc';
  ctx.fillText(banner.text, VIEW_W / 2, 168);
  if (banner.sub) {
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(banner.sub, VIEW_W / 2, 202);
    ctx.fillStyle = '#f7efdc';
    ctx.fillText(banner.sub, VIEW_W / 2, 202);
  }
  ctx.restore();
}

function drawCountdown(ctx, state) {
  if (state.phase !== 'countdown') return;
  const n = Math.ceil(state.countdown);
  const frac = state.countdown - Math.floor(state.countdown);
  const scale = 1 + (1 - frac) * 0.25;
  ctx.save();
  ctx.translate(408, 338);   // beside the grid, never hiding the karts
  ctx.scale(scale, scale);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 128px system-ui, sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(8,13,28,0.92)';
  const label = n > 0 ? String(n) : 'GO!';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = n > 0 ? '#facc15' : '#4ade80';
  ctx.fillText(label, 0, 0);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(248,250,252,0.92)';
  ctx.fillText('W / ↑ drive · A D steer · SHIFT drift · SPACE item', VIEW_W / 2, 676);
}

function drawWrongWay(ctx, state) {
  if (!state.player.wrongWay || state.phase !== 'racing') return;
  if (Math.sin(state.time * 9) < -0.2) return;
  ctx.textAlign = 'center';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(8,13,28,0.9)';
  ctx.strokeText('⚠ WRONG WAY!', VIEW_W / 2, 250);
  ctx.fillStyle = '#ef4444';
  ctx.fillText('⚠ WRONG WAY!', VIEW_W / 2, 250);
}

// Title card over the live grid: name, the one-line pitch, controls and a
// mouse-clickable start button (its rect is exported for the input handler).
export const START_BUTTON = { x: VIEW_W / 2 - 150, y: 486, w: 300, h: 62 };

function drawTitle(ctx, state) {
  if (state.phase !== 'title') return;
  ctx.fillStyle = 'rgba(6,10,22,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 76px system-ui, sans-serif';
  ctx.lineWidth = 13;
  ctx.strokeStyle = 'rgba(8,13,28,0.95)';
  ctx.strokeText('LAST POST', VIEW_W / 2, 138);
  ctx.fillStyle = '#f7efdc';
  ctx.fillText('LAST POST', VIEW_W / 2, 138);
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.strokeText('GRAND PRIX', VIEW_W / 2, 198);
  ctx.fillStyle = '#facc15';
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 198);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('Eight clockwork mail karts. One midnight sorting office. Last dispatch wins.',
    VIEW_W / 2, 242);
  ctx.font = '600 17.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.92)';
  const lines = [
    '3 laps · 7 rivals with habits · envelope items that swing races',
    'Hold SHIFT through a bend: gold sparks, then cyan, release for boost',
    'A torn-envelope sign hides the mailbag chute through the chicane',
    'W A S D / arrows drive · SPACE item · R reset · P pause · M mute',
    'Mouse: hold left / right side to steer, click to use your item',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 292 + i * 30));

  const b = START_BUTTON;
  const hover = state.mouse.x >= b.x && state.mouse.x <= b.x + b.w &&
    state.mouse.y >= b.y && state.mouse.y <= b.y + b.h;
  ctx.fillStyle = hover ? '#dc2626' : '#b91c1c';
  ctx.strokeStyle = '#f7efdc'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 16); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('✉ START RACE', VIEW_W / 2, b.y + b.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.8)';
  ctx.fillText('or press ENTER', VIEW_W / 2, b.y + b.h + 28);
}

function drawResults(ctx, state) {
  if (state.phase !== 'results') return;
  ctx.fillStyle = 'rgba(6,10,22,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const box = { x: VIEW_W / 2 - 300, y: 92, w: 600, h: 520 };
  panel(ctx, box.x, box.y, box.w, box.h, 20);
  ctx.textAlign = 'center';
  const player = state.player;
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillStyle = player.position === 1 ? '#facc15' : '#f8fafc';
  ctx.fillText(player.position === 1 ? '🏆 LAST POST DELIVERED!'
    : `FINISHED ${ordinal(player.position)}`, VIEW_W / 2, box.y + 62);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.9)';
  ctx.fillText(`Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`,
    VIEW_W / 2, box.y + 94);

  const rows = [...state.karts].sort((a, b) => a.position - b.position);
  rows.forEach((kart, i) => {
    const y = box.y + 140 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(250,204,21,0.16)';
      ctx.beginPath(); ctx.roundRect(box.x + 26, y - 27, box.w - 52, 38, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.fillText(ordinal(kart.position), box.x + 46, y);
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = '#0b1226'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(box.x + 118, y - 7, 10, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = kart.isPlayer ? '900 20px system-ui, sans-serif'
      : '700 19px system-ui, sans-serif';
    ctx.fillText(kart.name, box.x + 140, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime)
      : `LAP ${kart.lap}/${TOTAL_LAPS}`, box.x + box.w - 46, y);
  });

  ctx.textAlign = 'center';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = '#f7efdc';
  ctx.fillText('Press ENTER or click to race again', VIEW_W / 2, box.y + box.h - 28);
}

function drawPaused(ctx, state) {
  if (!state.paused) return;
  ctx.fillStyle = 'rgba(6,10,22,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(226,232,240,0.9)';
  ctx.fillText('P / ESC resume · ENTER restart · M mute', VIEW_W / 2, VIEW_H / 2 + 32);
}

// Every overlay for one frame, in draw order.
export function drawHud(ctx, state) {
  if (state.phase !== 'title') {
    drawPositionLap(ctx, state);
    drawMinimap(ctx, state);
    drawItemBox(ctx, state);
    drawSpeedAndDrift(ctx, state);
  }
  drawCentreBanner(ctx, state);
  drawCountdown(ctx, state);
  drawWrongWay(ctx, state);
  drawTitle(ctx, state);
  drawResults(ctx, state);
  drawPaused(ctx, state);
}
