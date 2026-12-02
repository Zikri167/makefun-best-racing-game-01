// AURORA GP — deterministic screenshot scenes.
//
// A shot URL (?shot=start|race|lap|finish&seed=N) arranges the race into one fixed moment —
// car positions on the circuit, lap, running order and clock all set explicitly — and then
// the main loop freezes simulation so the frame is perfectly stable. The four scenes are the
// game's cover story: the grid under the gantry, a drifting corner battle, the final lap on
// boost, and the results table.

import { CHECKPOINT_COUNT, ROAD_HALF_WIDTH, TOTAL_LAPS } from './config.js';
import { indexAtArc, nearestSample, pointAtArc } from './track.js';
import { createRng } from './rng.js';
import { addSkidSegment, burstConfetti } from './particles.js';

function placeCar(car, track, arc, lateral, speed, options) {
  const opts = options || {};
  const spot = pointAtArc(track, arc, lateral);
  car.x = spot.x;
  car.y = spot.y;
  car.angle = spot.angle + (opts.angleOffset || 0);
  const fx = Math.cos(spot.angle);
  const fy = Math.sin(spot.angle);
  const sx = -fy;
  const sy = fx;
  const sideSpeed = opts.sideSpeed || 0;
  car.vx = fx * speed + sx * sideSpeed;
  car.vy = fy * speed + sy * sideSpeed;
  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = speed;
  car.sideSpeed = sideSpeed;
  car.steerVisual = opts.steerVisual || 0;
  car.drifting = Boolean(opts.drifting);
  car.driftAmount = opts.driftAmount || 0;
  car.boostTimer = opts.boostTimer || 0;
  car.lap = opts.lap || 1;
  const fraction = ((arc % track.length) + track.length) % track.length / track.length;
  const segment = Math.min(CHECKPOINT_COUNT - 1, Math.floor(fraction * CHECKPOINT_COUNT));
  car.checkpointsPassed = (car.lap - 1) * CHECKPOINT_COUNT + segment;
  car.nextCheckpoint = (segment + 1) % CHECKPOINT_COUNT;
  const near = nearestSample(track, car.x, car.y, indexAtArc(track, arc));
  car.sampleIndex = near.index;
  car.arc = near.sample.arc;
  car.lateral = near.lateral;
  car.trackDistance = near.distance;
  car.onTrack = near.distance <= ROAD_HALF_WIDTH;
  const checkpoint = track.checkpoints[car.nextCheckpoint];
  const forwardGap = ((checkpoint.arc - car.arc) % track.length + track.length) % track.length;
  car.progressScore = (car.lap - 1) * 100000 + car.checkpointsPassed * 1000 - (forwardGap + car.trackDistance * 0.25);
}

function settlePositions(race) {
  const ranked = [...race.cars].sort((a, b) => b.progressScore - a.progressScore);
  ranked.forEach((car, index) => {
    car.position = index + 1;
  });
  race.rankedCars = ranked;
}

function laySkidArc(race, track, fromArc, toArc, lateral) {
  const steps = 16;
  let previous = null;
  for (let i = 0; i <= steps; i++) {
    const arc = fromArc + ((toArc - fromArc) * i) / steps;
    const point = pointAtArc(track, arc, lateral + Math.sin(i * 0.7) * 3);
    if (previous) addSkidSegment(race.effects, previous.x, previous.y, point.x, point.y);
    previous = point;
  }
}

function puffSmoke(race, x, y, rng, count) {
  for (let i = 0; i < count; i++) {
    race.effects.smoke.push({
      x: x + (rng() - 0.5) * 26,
      y: y + (rng() - 0.5) * 26,
      vx: 0,
      vy: 0,
      radius: 8 + rng() * 13,
      life: 0.55 + rng() * 0.45,
      decay: 1.6,
      strength: 0.9,
    });
  }
}

function setupStartScene(race) {
  race.phase = 'countdown';
  race.countdownTime = 1.25; // the "2" is on screen
  race.countdownStep = 1;
  race.raceTime = 0;
  settlePositions(race);
  // South of the grid so the countdown digit sits over grass, not over the cars.
  const focus = pointAtArc(race.track, -105, 115);
  return { x: focus.x, y: focus.y };
}

function setupRaceScene(race, seed) {
  const track = race.track;
  const rng = createRng(seed * 101 + 5);
  race.phase = 'racing';
  race.raceTime = 11.4;
  const base = track.length * 0.545; // hairpin exit into the chicane
  const byName = {};
  for (const car of race.cars) byName[car.driver.name] = car;

  placeCar(byName.MARA, track, base + 118, -15, 212, { lap: 1, steerVisual: 0.5 });
  placeCar(byName.YOU, track, base, 11, 238, { lap: 1, angleOffset: 0.4, sideSpeed: 128, steerVisual: -0.85, drifting: true, driftAmount: 0.85 });
  placeCar(byName.KITO, track, base - 42, -21, 226, { lap: 1, steerVisual: 0.65, drifting: true, driftAmount: 0.4, angleOffset: 0.16, sideSpeed: 52 });
  placeCar(byName.SABLE, track, base - 78, 17, 218, { lap: 1, steerVisual: 0.4 });
  placeCar(byName.JUNO, track, base + 58, 8, 205, { lap: 1, steerVisual: 0.3 });
  placeCar(byName.VEX, track, base - 150, -8, 200, { lap: 1 });
  placeCar(byName.ORIN, track, base - 215, 14, 192, { lap: 1 });
  placeCar(byName.LUMA, track, base - 285, -16, 186, { lap: 1 });

  for (const car of race.cars) {
    car.lapStartTime = 0;
    car.bestLap = Infinity;
  }
  laySkidArc(race, track, base - 95, base - 4, 8);
  laySkidArc(race, track, base - 92, base - 2, 17);
  laySkidArc(race, track, base - 120, base - 44, -24);
  const player = byName.YOU;
  puffSmoke(race, player.x - Math.cos(player.angle) * 16, player.y - Math.sin(player.angle) * 16, rng, 9);
  puffSmoke(race, byName.KITO.x, byName.KITO.y, rng, 5);
  settlePositions(race);
  return { x: player.x + Math.cos(player.angle) * 40, y: player.y + Math.sin(player.angle) * 40 };
}

function setupLapScene(race, seed) {
  const track = race.track;
  const rng = createRng(seed * 57 + 9);
  race.phase = 'racing';
  race.raceTime = 37.32;
  const pad = track.boostPads[2];
  const base = pad.arc;
  const byName = {};
  for (const car of race.cars) byName[car.driver.name] = car;

  placeCar(byName.MARA, track, base + 185, -10, 330, { lap: 3 });
  placeCar(byName.YOU, track, base, 2, 392, { lap: 3, boostTimer: 0.85 });
  placeCar(byName.KITO, track, base - 88, -18, 315, { lap: 3 });
  placeCar(byName.SABLE, track, base - 165, 15, 305, { lap: 3 });
  placeCar(byName.JUNO, track, base - 240, -6, 298, { lap: 3 });
  placeCar(byName.VEX, track, base - 330, 12, 290, { lap: 3 });
  placeCar(byName.ORIN, track, base - 430, -14, 284, { lap: 2 });
  placeCar(byName.LUMA, track, base - 520, 6, 278, { lap: 2 });

  const player = byName.YOU;
  player.lapTimes = [16.9, 16.42];
  player.bestLap = 16.42;
  player.lapStartTime = race.raceTime - 4.0;
  byName.MARA.bestLap = 16.38;
  byName.MARA.lapStartTime = race.raceTime - 3.4;
  race.centerMessage = { title: 'FINAL LAP', sub: 'Best 0:16.42', until: race.raceTime + 30 };

  // Boost flames streaming behind the player.
  for (let i = 0; i < 22; i++) {
    const back = i * 8 + rng() * 6;
    race.effects.flames.push({
      x: player.x - Math.cos(player.angle) * (26 + back) + (rng() - 0.5) * 12,
      y: player.y - Math.sin(player.angle) * (26 + back) + (rng() - 0.5) * 12,
      vx: 0,
      vy: 0,
      radius: 4 + rng() * 4.5,
      life: 1 - i * 0.035,
      decay: 3.5,
      cyan: rng() > 0.3,
    });
  }
  settlePositions(race);
  return { x: player.x + Math.cos(player.angle) * 235, y: player.y + Math.sin(player.angle) * 235 };
}

function setupFinishScene(race, seed) {
  const track = race.track;
  const rng = createRng(seed * 23 + 3);
  race.phase = 'finished';
  race.raceTime = 51.24;
  race.playerFinishedAt = 51.24;
  const totals = {
    MARA: [49.87, 16.38],
    YOU: [51.24, 16.42],
    KITO: [52.05, 16.61],
    SABLE: [52.88, 16.74],
    JUNO: [53.61, 16.95],
    VEX: [54.3, 17.08],
    ORIN: [55.12, 17.21],
    LUMA: [56.47, 17.44],
  };
  let slot = 0;
  for (const car of race.cars) {
    const [total, best] = totals[car.driver.name];
    car.finished = true;
    car.finishTime = total;
    car.bestLap = best;
    car.lap = TOTAL_LAPS;
    placeCar(car, track, 26 + slot * 34, slot % 2 === 0 ? -16 : 16, 120, { lap: TOTAL_LAPS });
    car.finished = true;
    car.finishTime = total;
    car.bestLap = best;
    slot += 1;
  }
  race.results = [...race.cars]
    .sort((a, b) => a.finishTime - b.finishTime)
    .map((car, index) => ({
      position: index + 1,
      driver: car.driver,
      totalTime: car.finishTime,
      bestLap: car.bestLap,
      isPlayer: car.driver.isPlayer,
    }));
  settlePositions(race);
  const start = track.startSample;
  burstConfetti(race.effects, start.x, start.y, rng);
  for (const piece of race.effects.confetti) {
    piece.x += (rng() - 0.5) * 160;
    piece.y += (rng() - 0.5) * 90;
  }
  return { x: start.x + 60, y: start.y };
}

/** Arranges the named scene and returns where the camera should sit. */
export function setupShotScene(race, shotName, seed) {
  if (shotName === 'start') return setupStartScene(race);
  if (shotName === 'race') return setupRaceScene(race, seed);
  if (shotName === 'lap') return setupLapScene(race, seed);
  if (shotName === 'finish') return setupFinishScene(race, seed);
  return setupStartScene(race);
}

export function shotNameFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

export function seedFromUrl(fallback) {
  const params = new URLSearchParams(window.location.search);
  const parsed = Number(params.get('seed'));
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}
