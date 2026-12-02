// AURORA GP — the Solstice Circuit itself.
//
// The circuit is one closed loop described by control points for its centerline. A Catmull-Rom
// spline through those points is sampled into a few hundred evenly spaced samples; each sample
// knows its position, its distance along the lap (arc), its heading (tangent), its sideways
// direction (normal) and how sharply the road bends there (curvature). Everything else in the
// game reads from those samples: the start grid, the twelve invisible checkpoints, the boost
// pads, the AI racing line, the minimap outline and the "am I on the road?" test.
//
// Layout, clockwise from the start line on the southern straight: a fast eastern sweep, a
// northern hairpin that rewards braking early, an S-chicane in the middle, and a final corner
// that feeds back onto the start straight. The sea sits along the northern edge.

import { CHECKPOINT_COUNT, ROAD_HALF_WIDTH } from './config.js';
import { createRng, randomRange } from './rng.js';

// Centerline control points, in world units. The first point is the start/finish line.
const CONTROL_POINTS = [
  [520, 1380], // start/finish, heading east
  [980, 1380],
  [1440, 1360],
  [1800, 1220], // fast eastern sweep
  [2000, 960],
  [1950, 680],
  [1690, 520],
  [1410, 570], // hairpin approach
  [1230, 385], // hairpin apex
  [1020, 470], // hairpin exit
  [905, 705], // chicane entry
  [1090, 865], // chicane kink
  [925, 1025], // chicane exit
  [645, 1090],
  [385, 1210], // final corner
];

const SAMPLES_PER_SEGMENT = 44;
const BOOST_PAD_FRACTIONS = [0.17, 0.48, 0.79]; // of lap length: sweep exit, post-hairpin, western run
const BOOST_PAD_LENGTH = 95;
const BOOST_PAD_HALF_WIDTH = 30;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCenterline() {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + count) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

function buildSamples() {
  const raw = sampleCenterline();
  const n = raw.length;
  const samples = [];
  let arc = 0;
  for (let i = 0; i < n; i++) {
    const [x, y] = raw[i];
    const [px, py] = raw[(i - 1 + n) % n];
    if (i > 0) arc += Math.hypot(x - px, y - py);
    samples.push({ x, y, arc, tx: 1, ty: 0, nx: 0, ny: 1, curvature: 0 });
  }
  const closing = Math.hypot(raw[0][0] - raw[n - 1][0], raw[0][1] - raw[n - 1][1]);
  const length = arc + closing;
  for (let i = 0; i < n; i++) {
    const prev = samples[(i - 2 + n) % n];
    const next = samples[(i + 2) % n];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    samples[i].tx = tx;
    samples[i].ty = ty;
    samples[i].nx = -ty;
    samples[i].ny = tx;
  }
  // Curvature: heading change per unit of arc, smoothed over neighbours so AI braking is calm.
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 3 + n) % n];
    const b = samples[(i + 3) % n];
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    const turn = Math.atan2(cross, dot);
    const span = 6 * (length / n);
    samples[i].curvature = turn / span;
  }
  return { samples, length };
}

function wrapArc(track, arc) {
  const wrapped = arc % track.length;
  return wrapped < 0 ? wrapped + track.length : wrapped;
}

/** The sample nearest to a lap distance, by binary search over the sorted arc values. */
export function sampleAtArc(track, arc) {
  const target = wrapArc(track, arc);
  const samples = track.samples;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].arc < target) lo = mid + 1;
    else hi = mid;
  }
  return samples[lo];
}

/** A world position at a lap distance, shifted sideways by `lateral` (positive = left of travel). */
export function pointAtArc(track, arc, lateral) {
  const s = sampleAtArc(track, arc);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, angle: Math.atan2(s.ty, s.tx), sample: s };
}

/**
 * The centerline sample closest to a world position. Searches a window around the car's last
 * sample first (cars move continuously), and falls back to a full scan when the window misses,
 * which keeps progress honest even after a spin.
 */
/** The index of the sample nearest to a lap distance (samples are sorted by arc). */
export function indexAtArc(track, arc) {
  const target = wrapArc(track, arc);
  const samples = track.samples;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].arc < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function nearestSample(track, x, y, hintIndex) {
  const samples = track.samples;
  const n = samples.length;
  const center = hintIndex >= 0 && hintIndex < n ? hintIndex : 0;
  let bestIndex = center;
  let bestDistance = Infinity;
  const window = 90;
  for (let k = -window; k <= window; k++) {
    const i = (center + k + n * 2) % n;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDistance) {
      bestDistance = d;
      bestIndex = i;
    }
  }
  // Parts of the circuit pass near each other (the final corner runs above the start
  // straight), so a window hit that is not truly close cannot be trusted: scan everything.
  if (bestDistance > 170 * 170) {
    for (let i = 0; i < n; i++) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestDistance) {
        bestDistance = d;
        bestIndex = i;
      }
    }
  }
  const s = samples[bestIndex];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: bestIndex, sample: s, distance: Math.sqrt(bestDistance), lateral };
}

/** Signed smallest angle from `from` to `to`, in radians. */
export function angleDifference(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildCheckpoints(track) {
  const checkpoints = [];
  for (let i = 0; i < CHECKPOINT_COUNT; i++) {
    const arc = (i / CHECKPOINT_COUNT) * track.length;
    const s = sampleAtArc(track, arc);
    checkpoints.push({ index: i, arc, x: s.x, y: s.y });
  }
  return checkpoints;
}

function buildBoostPads(track) {
  return BOOST_PAD_FRACTIONS.map((fraction) => {
    const arc = fraction * track.length;
    const s = sampleAtArc(track, arc);
    return {
      arc,
      x: s.x,
      y: s.y,
      angle: Math.atan2(s.ty, s.tx),
      tx: s.tx,
      ty: s.ty,
      nx: s.nx,
      ny: s.ny,
      halfLength: BOOST_PAD_LENGTH / 2,
      halfWidth: BOOST_PAD_HALF_WIDTH,
    };
  });
}

/** True when a car center sits on a boost pad. */
export function carOnBoostPad(track, x, y) {
  for (const pad of track.boostPads) {
    const dx = x - pad.x;
    const dy = y - pad.y;
    const along = dx * pad.tx + dy * pad.ty;
    const across = dx * pad.nx + dy * pad.ny;
    if (Math.abs(along) <= pad.halfLength && Math.abs(across) <= pad.halfWidth) return pad;
  }
  return null;
}

/** Eight grid slots behind the start line: two columns, four rows, fastest at the front. */
function buildGridSlots(track) {
  const slots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const column = i % 2 === 0 ? -24 : 24;
    const arc = -46 - row * 58;
    const spot = pointAtArc(track, arc, column);
    slots.push({ x: spot.x, y: spot.y, angle: spot.angle, arc: wrapArc(track, arc), lateral: column });
  }
  return slots;
}

/**
 * Decoration placed once from the seed: trees and grass patches away from the road, floodlight
 * poles around the lap, and the grandstand beside the start straight. Placement checks distance
 * to the centerline so nothing ever grows on the asphalt.
 */
/** True distance to the centerline by full scan; used once at build time for decoration. */
function distanceToCenterline(track, x, y) {
  let best = Infinity;
  for (const s of track.samples) {
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function buildProps(track, seed) {
  const rng = createRng(seed * 7919 + 13);
  const trees = [];
  const patches = [];
  let guard = 0;
  while (trees.length < 130 && guard < 4000) {
    guard += 1;
    const x = randomRange(rng, track.bounds.minX, track.bounds.maxX);
    const y = randomRange(rng, track.bounds.minY + 90, track.bounds.maxY);
    if (distanceToCenterline(track, x, y) < ROAD_HALF_WIDTH + 46) continue;
    trees.push({ x, y, radius: randomRange(rng, 13, 30), shade: rng() });
  }
  guard = 0;
  while (patches.length < 90 && guard < 3000) {
    guard += 1;
    const x = randomRange(rng, track.bounds.minX, track.bounds.maxX);
    const y = randomRange(rng, track.bounds.minY, track.bounds.maxY);
    if (distanceToCenterline(track, x, y) < ROAD_HALF_WIDTH + 16) continue;
    patches.push({ x, y, radius: randomRange(rng, 26, 80), light: rng() > 0.5 });
  }
  const floodlights = [];
  for (let i = 0; i < 10; i++) {
    const arc = (i / 10 + 0.03) * track.length;
    const side = i % 2 === 0 ? 1 : -1;
    const spot = pointAtArc(track, arc, side * (ROAD_HALF_WIDTH + 52));
    floodlights.push({ x: spot.x, y: spot.y, roadX: spot.x - spot.sample.nx * side * 52, roadY: spot.y - spot.sample.ny * side * 52 });
  }
  // South of the start straight (positive lateral there), clear of the final corner's sweep.
  const standSpot = pointAtArc(track, 210, ROAD_HALF_WIDTH + 112);
  const grandstand = { x: standSpot.x, y: standSpot.y, angle: standSpot.angle };
  const crowd = [];
  for (let i = 0; i < 260; i++) {
    crowd.push({ dx: randomRange(rng, -105, 105), dy: randomRange(rng, -26, 26), hue: Math.floor(randomRange(rng, 0, 360)) });
  }
  return { trees, patches, floodlights, grandstand, crowd };
}

export function buildTrack(seed) {
  const { samples, length } = buildSamples();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  const margin = 300;
  const track = {
    samples,
    length,
    bounds: { minX: minX - margin, minY: minY - margin, maxX: maxX + margin, maxY: maxY + margin },
    seaY: minY - 150, // the shoreline runs along the northern edge
    checkpoints: [],
    boostPads: [],
    gridSlots: [],
    props: null,
    startSample: samples[0],
  };
  track.checkpoints = buildCheckpoints(track);
  track.boostPads = buildBoostPads(track);
  track.gridSlots = buildGridSlots(track);
  track.props = buildProps(track, seed);
  return track;
}
