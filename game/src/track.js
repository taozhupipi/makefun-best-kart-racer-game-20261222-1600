// The Lantern GP circuit: a closed Catmull-Rom spline through the night market, sampled
// once into points with tangents, arc lengths and curvature. Everything spatial lives
// here — the racing surface, the cobbled shortcut alley, gift-box rows, boost pads,
// the starting grid and deterministic decor placement for the renderer.
import { createRandom, seedFromString } from './random.js';

/** Control points of the circuit, clockwise from the south-west straight. */
const CONTROL_POINTS = [
  [350, 1280], [950, 1310], [1550, 1240], [1980, 1060], [2130, 760],
  [1920, 520], [2060, 300], [1720, 160], [1280, 300], [980, 150],
  [620, 270], [400, 540], [650, 780], [430, 1010],
];
const SAMPLES_PER_SEGMENT = 50;
export const TRACK_WIDTH = 168;
export const WORLD = { minX: 90, minY: -70, maxX: 2360, maxY: 1540 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Build the sampled circuit. Each sample: {x, y, tx, ty (unit tangent), nx, ny (unit
 * normal), s (arc length from sample 0), curve (heading change over the next stretch)}.
 * The start/finish line sits on the southern straight; `startIndex` is that sample.
 */
export function buildTrack() {
  const n = CONTROL_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = raw[i];
    const [px, py] = raw[(i - 1 + count) % count];
    const [qx, qy] = raw[(i + 1) % count];
    if (i > 0) length += Math.hypot(x - px, y - py);
    let tx = qx - px;
    let ty = qy - py;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    samples.push({ x, y, tx, ty, nx: -ty, ny: tx, s: length, curve: 0 });
  }
  const totalLength = length + Math.hypot(raw[0][0] - raw[count - 1][0], raw[0][1] - raw[count - 1][1]);
  for (let i = 0; i < count; i += 1) {
    const a = Math.atan2(samples[i].ty, samples[i].tx);
    const ahead = samples[(i + 14) % count];
    samples[i].curve = Math.abs(angleDelta(Math.atan2(ahead.ty, ahead.tx), a));
  }
  // Start/finish on the southern straight, heading east, with room for the grid behind.
  const startIndex = 42;
  const track = {
    samples,
    count,
    length: totalLength,
    width: TRACK_WIDTH,
    startIndex,
    startS: samples[startIndex].s,
  };
  track.shortcut = buildShortcut(track);
  track.itemRows = buildItemRows(track);
  track.boostPads = buildBoostPads(track);
  track.grid = buildGrid(track);
  track.decor = buildDecor(track);
  return track;
}

/** Sample at an index, wrapped around the loop. */
export function sampleAt(track, index) {
  return track.samples[((index % track.count) + track.count) % track.count];
}

/** Point at arc-length `s` from sample 0, offset sideways by `lateral` (normal units). */
export function pointAtS(track, s, lateral = 0) {
  const wrapped = ((s % track.length) + track.length) % track.length;
  // Binary search the sample whose arc length brackets `wrapped`.
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = sampleAt(track, lo + 1);
  const segLen = ((b.s - a.s) + track.length) % track.length || 1;
  const f = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  const x = a.x + (b.x - a.x) * f;
  const y = a.y + (b.y - a.y) * f;
  let tx = a.tx + (b.tx - a.tx) * f;
  let ty = a.ty + (b.ty - a.ty) * f;
  const m = Math.hypot(tx, ty) || 1;
  tx /= m; ty /= m;
  return { x: x - ty * lateral, y: y + tx * lateral, tx, ty, nx: -ty, ny: tx, index: lo };
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint` so a kart on the
 * shortcut cannot teleport its progress to a far-away part of the circuit.
 * Returns {index, dist, lateral} where lateral is signed distance from the centreline.
 */
export function nearestSample(track, x, y, hint) {
  let best = hint;
  let bestDist = Infinity;
  for (let k = -46; k <= 46; k += 1) {
    const i = (((hint + k) % track.count) + track.count) % track.count;
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const p = track.samples[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, dist: Math.sqrt(bestDist), lateral };
}

/** Global nearest sample (decor placement and tests; never used for race progress). */
export function nearestSampleGlobal(track, x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const p = track.samples[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestDist) };
}

/**
 * The shortcut: a narrow cobbled alley west of the infield kink. It is shorter than the
 * kink but its surface caps speed, so it rewards a clean line and punishes a scrape.
 * `fromS`/`toS` are the arc lengths where it leaves and rejoins the circuit.
 */
function buildShortcut(track) {
  const a = { x: 468, y: 612 };
  const b = { x: 478, y: 948 };
  const from = nearestSampleGlobal(track, a.x, a.y);
  const to = nearestSampleGlobal(track, b.x, b.y);
  return {
    a, b, width: 74,
    fromIndex: from.index, toIndex: to.index,
    fromS: track.samples[from.index].s,
    toS: track.samples[to.index].s,
  };
}

/** Distance from a point to the shortcut alley segment, and where along it (0..1). */
export function shortcutDistance(track, x, y) {
  const { a, b } = track.shortcut;
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const t = Math.min(1, Math.max(0, ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby)));
  const px = a.x + abx * t;
  const py = a.y + aby * t;
  return { dist: Math.hypot(x - px, y - py), t, x: px, y: py };
}

/** Rows of gift boxes across the track at five places; the middle box is the greedy line. */
function buildItemRows(track) {
  const spots = [0.10, 0.30, 0.50, 0.68, 0.86];
  const rows = [];
  for (const frac of spots) {
    const s = track.startS + frac * track.length;
    for (const lateral of [-52, 0, 52]) {
      const p = pointAtS(track, s, lateral);
      rows.push({ x: p.x, y: p.y, s, lateral, taken: 0 });
    }
  }
  return rows;
}

/** Glowing boost pads: two on the racing line, one risky pad inside the shortcut alley. */
function buildBoostPads(track) {
  const pads = [];
  for (const [frac, lateral] of [[0.205, -18], [0.575, 16], [0.93, -10]]) {
    const s = track.startS + frac * track.length;
    const p = pointAtS(track, s, lateral);
    pads.push({ x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), r: 34 });
  }
  const sc = track.shortcut;
  pads.push({
    x: (sc.a.x + sc.b.x) / 2, y: (sc.a.y + sc.b.y) / 2,
    angle: Math.atan2(sc.b.y - sc.a.y, sc.b.x - sc.a.x), r: 30, alley: true,
  });
  return pads;
}

/** Eight grid slots in two staggered columns behind the start line; slot 0 is pole. */
function buildGrid(track) {
  const slots = [];
  for (let i = 0; i < 8; i += 1) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const s = track.startS - 56 - row * 62 - col * 26;
    const lateral = col === 0 ? -42 : 42;
    const p = pointAtS(track, s, lateral);
    slots.push({ x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), s });
  }
  return slots;
}

/**
 * Deterministic decor: market stalls, lantern poles, trees and houses scattered off the
 * racing surface, plus the canal pond in the infield. The renderer paints these once.
 */
function buildDecor(track) {
  const rng = createRandom(seedFromString('lantern-gp-decor'));
  const pond = { x: 1252, y: 728, rx: 438, ry: 244 };
  const clearOfTrack = (x, y, margin) => nearestSampleGlobal(track, x, y).dist > track.width / 2 + margin
    && shortcutDistance(track, x, y).dist > track.shortcut.width / 2 + margin * 0.6;
  const inPond = (x, y, pad = 0) => {
    const dx = (x - pond.x) / (pond.rx + pad);
    const dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy < 1;
  };

  const stalls = [];
  for (let tries = 0; tries < 900 && stalls.length < 64; tries += 1) {
    // Bias stalls toward the track edge, like a market lining the circuit.
    const base = track.samples[rng.int(0, track.count - 1)];
    const side = rng.chance(0.5) ? 1 : -1;
    const out = track.width / 2 + rng.range(52, 150);
    const x = base.x + base.nx * side * out + rng.range(-30, 30);
    const y = base.y + base.ny * side * out + rng.range(-30, 30);
    if (x < WORLD.minX + 40 || x > WORLD.maxX - 40 || y < WORLD.minY + 40 || y > WORLD.maxY - 40) continue;
    if (!clearOfTrack(x, y, 58) || inPond(x, y, 26)) continue;
    if (stalls.some((s) => Math.hypot(s.x - x, s.y - y) < 92)) continue;
    stalls.push({
      x, y, angle: Math.atan2(base.ty, base.tx) + (side > 0 ? Math.PI : 0),
      hue: rng.pick(['#e33e5a', '#ff8a3d', '#37c8a3', '#4da3ff', '#b07dff', '#ffcf3f']),
      w: rng.range(64, 92), d: rng.range(44, 58),
    });
  }

  const trees = [];
  for (let tries = 0; tries < 700 && trees.length < 90; tries += 1) {
    const x = rng.range(WORLD.minX + 30, WORLD.maxX - 30);
    const y = rng.range(WORLD.minY + 30, WORLD.maxY - 30);
    if (!clearOfTrack(x, y, 26) || inPond(x, y, 8)) continue;
    if (stalls.some((s) => Math.hypot(s.x - x, s.y - y) < 66)) continue;
    trees.push({ x, y, r: rng.range(20, 38), tone: rng.next() });
  }

  // Lantern poles in pairs flanking the track; strings of bulbs are strung between them.
  const lanternPairs = [];
  for (let i = 0; i < track.count; i += 34) {
    const p = track.samples[i];
    const off = track.width / 2 + 26;
    lanternPairs.push({
      ax: p.x + p.nx * off, ay: p.y + p.ny * off,
      bx: p.x - p.nx * off, by: p.y - p.ny * off,
      phase: rng.next() * Math.PI * 2,
    });
  }

  const houses = [];
  for (let tries = 0; tries < 500 && houses.length < 26; tries += 1) {
    const edge = rng.int(0, 3);
    const x = edge === 0 ? rng.range(WORLD.minX + 60, WORLD.maxX - 60)
      : edge === 1 ? rng.range(WORLD.minX + 60, WORLD.maxX - 60)
        : edge === 2 ? WORLD.minX + rng.range(50, 130) : WORLD.maxX - rng.range(50, 130);
    const y = edge === 0 ? WORLD.minY + rng.range(50, 120)
      : edge === 1 ? WORLD.maxY - rng.range(50, 120)
        : rng.range(WORLD.minY + 80, WORLD.maxY - 80);
    if (!clearOfTrack(x, y, 60) || inPond(x, y, 40)) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.y - y) < 150)) continue;
    houses.push({ x, y, w: rng.range(96, 140), d: rng.range(76, 104), angle: rng.range(-0.25, 0.25), tone: rng.next() });
  }

  return { pond, stalls, trees, lanternPairs, houses };
}
