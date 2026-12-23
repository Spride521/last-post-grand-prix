// track.js — the midnight sorting-office circuit: a closed spline ribbon,
// eight ordered checkpoint gates, the mailbag shortcut chute and pickup rows.
// Everything is in metres; the finish stripe sits at s = 0 and s grows in
// the racing direction (north up the dispatch straight, then clockwise).

export const ROAD_HALF = 7;          // 14 m wide ribbon
export const TOTAL_LAPS = 3;

// Hand-placed control points. The dispatch straight runs north on the west
// side, a broad right sweeps around the parcel scales along the top, a
// left-right sorter chicane drops down the east side, a tight U-turn wraps
// the stamp drum in the south-east, and a long banked sweeper brings the
// karts home along the south.
const CONTROL = [
  [0, 55], [1, -8], [14, -66], [52, -114], [112, -134], [160, -110],
  [190, -60], [150, -5], [185, 50], [240, 62], [286, 82], [298, 122],
  [258, 146], [172, 154], [84, 144], [28, 128], [0, 104],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const blend = (a, b, c, d) =>
    0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 +
           (-a + 3 * b - 3 * c + d) * t3);
  return [blend(p0[0], p1[0], p2[0], p3[0]), blend(p0[1], p1[1], p2[1], p3[1])];
}

// Sample the spline roughly every metre and precompute tangents + curvature.
function buildSamples() {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    const span = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.round(span));
    for (let j = 0; j < steps; j++) raw.push(catmullRom(p0, p1, p2, p3, j / steps));
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    const seg = Math.hypot(nx - x, ny - y);
    samples.push({ x, y, s: length, seg });
    length += seg;
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / m; samples[i].ty = dy / m;      // unit tangent
    samples[i].nx = -dy / m; samples[i].ny = dx / m;     // left normal
    samples[i].heading = Math.atan2(dy, dx);
  }
  // Curvature: heading change over the next 14 m, used for AI braking,
  // chevron signs and drift-friendly corner detection.
  for (let i = 0; i < samples.length; i++) {
    const ahead = samples[(i + 14) % samples.length];
    let turn = ahead.heading - samples[i].heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[i].turn = turn;
  }
  return { samples, length };
}

const built = buildSamples();
export const SAMPLES = built.samples;
export const TRACK_LENGTH = built.length;

export function wrapS(s) {
  return ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
}

// Signed shortest difference a - b along the loop, in (-L/2, L/2].
export function sDelta(a, b) {
  let d = wrapS(a) - wrapS(b);
  if (d > TRACK_LENGTH / 2) d -= TRACK_LENGTH;
  if (d < -TRACK_LENGTH / 2) d += TRACK_LENGTH;
  return d;
}

// Point on the centreline at arc length s, shifted sideways by `lateral`
// metres (positive = left of travel). Returns position + heading.
export function pointAt(s, lateral = 0) {
  const target = wrapS(s);
  let lo = 0, hi = SAMPLES.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (SAMPLES[mid].s + SAMPLES[mid].seg < target) lo = mid + 1; else hi = mid;
  }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % SAMPLES.length];
  const f = a.seg > 0 ? Math.min(1, Math.max(0, (target - a.s) / a.seg)) : 0;
  const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
  return {
    x: x + a.nx * lateral, y: y + a.ny * lateral,
    heading: a.heading, tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    turn: a.turn, index: lo,
  };
}

// Nearest centreline sample to (x, y), searching a window around a hint
// index so a kart can never teleport its progress across the infield.
export function nearestOnTrack(x, y, hintIndex = -1) {
  const n = SAMPLES.length;
  let best = 0, bestD2 = Infinity;
  const consider = (i) => {
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  };
  if (hintIndex < 0) {
    for (let i = 0; i < n; i++) consider(i);
  } else {
    for (let k = -70; k <= 70; k++) consider(((hintIndex + k) % n + n) % n);
  }
  const sm = SAMPLES[best];
  const lateral = (x - sm.x) * sm.nx + (y - sm.y) * sm.ny;
  // Project onto the tangent so arc length moves smoothly between the
  // roughly one-metre samples instead of jumping sample to sample.
  const along = Math.max(-sm.seg / 2, Math.min(sm.seg / 2,
    (x - sm.x) * sm.tx + (y - sm.y) * sm.ty));
  return {
    index: best, s: wrapS(sm.s + along), dist: Math.sqrt(bestD2),
    lateral, heading: sm.heading,
  };
}

function sNear(x, y) { return nearestOnTrack(x, y).s; }

// Eight ordered gates. One sits before the chicane fork, one just after the
// chute rejoins, so the shortcut is legal but cutting the infield is not.
export const CHECKPOINTS = [
  sNear(10, -58),    // dispatch straight exit
  sNear(96, -132),   // parcel scales sweeper
  sNear(188, -52),   // before the sorter fork
  sNear(205, 58),    // after the chute merge
  sNear(282, 128),   // stamp-drum U-turn exit
  sNear(150, 152),   // south sweeper
  sNear(52, 136),    // home bend
  sNear(8, 112),     // last gate before the grid
].sort((a, b) => a - b);

// The mailbag chute: a narrow canvas slide that cuts the sorter chicane.
// Rough floor caps speed unless the kart is boosting.
export const CHUTE = [
  { x: 184, y: -40 }, { x: 189, y: -2 }, { x: 190, y: 34 }, { x: 196, y: 52 },
];
export const CHUTE_HALF = 3.1;
export const CHUTE_ENTRY_S = sNear(188, -44);
export const CHUTE_EXIT_S = sNear(205, 58);

function distToSegment(px, py, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = Math.min(1, Math.max(0,
    ((px - a.x) * abx + (py - a.y) * aby) / (abx * abx + aby * aby || 1)));
  return Math.hypot(px - (a.x + abx * t), py - (a.y + aby * t));
}

export function chuteDistance(x, y) {
  let d = Infinity;
  for (let i = 0; i < CHUTE.length - 1; i++) {
    d = Math.min(d, distToSegment(x, y, CHUTE[i], CHUTE[i + 1]));
  }
  return d;
}

// Rows of floating envelopes. Four across, respawning after a few seconds.
export const PICKUP_ROWS = [
  sNear(0, 36),       // just past the finish arch, in the cover frame
  sNear(118, -132),   // top sweeper
  sNear(212, 60),     // chicane exit
  sNear(150, 152),    // south sweeper
];
export const PICKUP_LANES = [-4.6, -1.55, 1.55, 4.6];

// Named scenery anchors the painter dresses: scales, stamp drum, sorter.
export const LANDMARKS = {
  scales: { x: 96, y: -104 },
  stampDrum: { x: 258, y: 100 },
  sorter: { x: 128, y: 2 },
  mailbag: { x: 186, y: -44 },
};

// Staggered grid slots behind the finish stripe; slot 0 is pole position.
export function gridSlot(slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -3.1 : 3.1;
  const s = TRACK_LENGTH - 9 - row * 7.6 - (slot % 2) * 2.6;
  const p = pointAt(s, side);
  return { x: p.x, y: p.y, heading: p.heading, s };
}
