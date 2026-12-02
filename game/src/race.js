// AURORA GP — race structure: countdown, checkpoints, laps, positions and results.
//
// A lap only counts when its twelve invisible checkpoints are passed in order and the car
// then crosses the start/finish line, so the finish line means something and cutting across
// the infield gains nothing. Positions rank by lap, then by checkpoints passed, then by
// distance to the next checkpoint. When the player finishes, the rivals still running are
// simulated forward at full speed to their own finishes so the results table shows real
// total times for all eight drivers.

import { CHECKPOINT_COUNT, COUNTDOWN_STEP_SECONDS, DRIVERS, GRID_ORDER, ROAD_HALF_WIDTH, TOTAL_LAPS } from './config.js';
import { createCar, resolveCarContacts, stepCar } from './car.js';
import { computeAiControl, createAiDriver } from './ai.js';
import { createEffects } from './particles.js';

export function formatRaceTime(seconds) {
  if (!isFinite(seconds)) return '--:--.--';
  const totalHundredths = Math.round(Math.max(0, seconds) * 100);
  const minutes = Math.floor(totalHundredths / 6000);
  const whole = Math.floor((totalHundredths % 6000) / 100);
  const hundredths = totalHundredths % 100;
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function createRace(track, seed) {
  const cars = DRIVERS.map((driver) => {
    const slotIndex = GRID_ORDER.indexOf(DRIVERS.indexOf(driver));
    return createCar(driver, track.gridSlots[slotIndex], track);
  });
  const aiDrivers = DRIVERS.map((driver) => (driver.isPlayer ? null : createAiDriver(driver, seed)));
  const race = {
    track,
    seed,
    cars,
    aiDrivers,
    effects: createEffects(),
    phase: 'countdown', // countdown -> racing -> finished
    countdownTime: 0,
    countdownStep: -1,
    raceTime: 0,
    events: [],
    centerMessage: null, // { title, sub, until }
    results: null,
    playerFinishedAt: null,
  };
  updatePositions(race);
  return race;
}

function signedArcGap(track, fromArc, toArc) {
  let gap = (toArc - fromArc) % track.length;
  if (gap > track.length / 2) gap -= track.length;
  if (gap < -track.length / 2) gap += track.length;
  return gap;
}

function showCenterMessage(race, title, sub, seconds) {
  race.centerMessage = { title, sub: sub || '', until: race.raceTime + seconds };
}

function updateCarProgress(race, car) {
  const track = race.track;
  if (car.finished) {
    car.progressScore = TOTAL_LAPS * 1000000 - car.finishTime;
    return;
  }
  const checkpoint = track.checkpoints[car.nextCheckpoint];
  const gapToCheckpoint = Math.abs(signedArcGap(track, car.arc, checkpoint.arc));
  // Rank by distance along the road to the next gate, not straight-line distance: on a bend
  // the car behind can be geometrically closer to the gate while still trailing on the road.
  const forwardGap = ((checkpoint.arc - car.arc) % track.length + track.length) % track.length;
  const reach = forwardGap + car.trackDistance * 0.25;

  const nearCheckpoint = gapToCheckpoint < 78 && car.trackDistance < ROAD_HALF_WIDTH + 62;
  if (nearCheckpoint) {
    car.checkpointsPassed += 1;
    if (car.nextCheckpoint === 0) {
      // Crossing the line with a full set of checkpoints: the lap is complete.
      const lapTime = race.raceTime - car.lapStartTime;
      car.lapTimes.push(lapTime);
      if (lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStartTime = race.raceTime;
      if (car.lap >= TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = race.raceTime;
        if (car.driver.isPlayer) onPlayerFinished(race);
      } else {
        car.lap += 1;
        if (car.driver.isPlayer) {
          if (car.lap === TOTAL_LAPS) {
            showCenterMessage(race, 'FINAL LAP', `Best ${formatRaceTime(car.bestLap)}`, 2.6);
            race.events.push('finalLap');
          } else {
            showCenterMessage(race, `LAP ${car.lap}`, `Last ${formatRaceTime(lapTime)} · Best ${formatRaceTime(car.bestLap)}`, 2.6);
            race.events.push('lap');
          }
        }
      }
    }
    car.nextCheckpoint = (car.nextCheckpoint + 1) % CHECKPOINT_COUNT;
  }

  car.progressScore = (car.lap - 1) * 100000 + car.checkpointsPassed * 1000 - reach;
}

function updatePositions(race) {
  const ranked = [...race.cars].sort((a, b) => b.progressScore - a.progressScore);
  ranked.forEach((car, index) => {
    car.position = index + 1;
  });
  race.rankedCars = ranked;
}

function onPlayerFinished(race) {
  race.phase = 'finished';
  race.playerFinishedAt = race.raceTime;
  showCenterMessage(race, 'FINISH', '', 3);
  race.events.push('finish');
  finalizeResults(race);
}

/**
 * Runs the remaining rivals forward (AI only, no rendering) until each finishes, so the
 * results table carries honest total times. Capped so a stuck car can never hang the game:
 * anyone still running at the cap is classified by progress with a projected time.
 */
function finalizeResults(race) {
  const dt = 1 / 60;
  let steps = 0;
  const maxSteps = 60 * 150;
  while (race.cars.some((car) => !car.finished) && steps < maxSteps) {
    race.raceTime += dt;
    for (let i = 0; i < race.cars.length; i++) {
      const car = race.cars[i];
      if (car.finished) continue;
      const control = car.driver.isPlayer
        ? computeAiControl(race.aiDrivers[1], car, race, race.track, dt)
        : computeAiControl(race.aiDrivers[i], car, race, race.track, dt);
      stepCar(car, control, dt, race.track, race.effects);
    }
    resolveCarContacts(race.cars);
    for (const car of race.cars) updateCarProgress(race, car);
    steps += 1;
  }
  for (const car of race.cars) {
    if (!car.finished) {
      car.finished = true;
      car.finishTime = race.raceTime + Math.max(0, (TOTAL_LAPS * 100000 - car.progressScore) / 4000);
    }
  }
  race.raceTime = race.playerFinishedAt;
  race.results = [...race.cars]
    .sort((a, b) => a.finishTime - b.finishTime)
    .map((car, index) => ({
      position: index + 1,
      driver: car.driver,
      totalTime: car.finishTime,
      bestLap: car.bestLap,
      isPlayer: car.driver.isPlayer,
    }));
  updatePositions(race);
}

/** One fixed simulation tick. playerControl drives cars[0]; rivals drive themselves. */
export function stepRace(race, playerControl, dt) {
  if (race.phase === 'countdown') {
    race.countdownTime += dt;
    const step = Math.floor(race.countdownTime / COUNTDOWN_STEP_SECONDS);
    if (step !== race.countdownStep) {
      race.countdownStep = step;
      if (step < 3) race.events.push('beep');
      else if (step === 3) {
        race.events.push('go');
        race.phase = 'racing';
        for (const car of race.cars) car.lapStartTime = 0;
        showCenterMessage(race, 'GO!', '', 1.1);
      }
    }
    return;
  }
  if (race.phase !== 'racing') return;

  race.raceTime += dt;
  for (let i = 0; i < race.cars.length; i++) {
    const car = race.cars[i];
    if (car.finished) continue;
    const control = car.driver.isPlayer
      ? playerControl
      : computeAiControl(race.aiDrivers[i], car, race, race.track, dt);
    const carEvents = stepCar(car, control, dt, race.track, race.effects);
    if (car.driver.isPlayer) race.events.push(...carEvents);
  }
  resolveCarContacts(race.cars);
  for (const car of race.cars) updateCarProgress(race, car);
  updatePositions(race);
}

/** The countdown digit to show right now: 3, 2, 1, then 0 for GO, or null outside countdown. */
export function countdownDigit(race) {
  if (race.phase !== 'countdown') return null;
  const step = Math.floor(race.countdownTime / COUNTDOWN_STEP_SECONDS);
  return 3 - step;
}

export function playerCar(race) {
  return race.cars[0];
}
