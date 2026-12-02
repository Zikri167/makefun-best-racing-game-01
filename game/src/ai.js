// AURORA GP — rival drivers.
//
// Each rival steers toward a target point a little way ahead on the racing line: the
// centerline shifted toward the inside of the bend ahead, plus a slow personal wander so
// no two laps trace the same path. Speed comes from the sharpest bend in the braking zone
// ahead — braver drivers carry more speed in — and a rival with a car close ahead shifts
// its line to pass or lifts off. A whisper of rubber-banding (a few percent, only when the
// gap to the player is large) keeps the whole field in the fight for three laps.

import { PLAYER_PHYSICS } from './config.js';
import { angleDifference, pointAtArc, sampleAtArc } from './track.js';
import { createRng } from './rng.js';

export function createAiDriver(driver, seed) {
  const rng = createRng(seed * 31 + driver.number * 101);
  return {
    driver,
    wanderPhase: rng() * Math.PI * 2,
    wanderRate: 0.25 + rng() * 0.3,
    lineBias: (rng() - 0.5) * 14,
    time: 0,
  };
}

/** The sharpest bend (largest absolute curvature) between two lap distances. */
function sharpestBendAhead(track, fromArc, toArc) {
  let sharpest = 0;
  const step = 22;
  for (let arc = fromArc; arc <= toArc; arc += step) {
    const sample = sampleAtArc(track, arc);
    sharpest = Math.max(sharpest, Math.abs(sample.curvature));
  }
  return sharpest;
}

/** Racing-line offset at a lap distance: lean to the inside of the bend that is coming. */
function racingLineOffset(track, arc) {
  const here = sampleAtArc(track, arc);
  const ahead = sampleAtArc(track, arc + 120);
  const bend = here.curvature * 0.4 + ahead.curvature * 0.6;
  const offset = -bend * 1500;
  return Math.max(-27, Math.min(27, offset));
}

export function computeAiControl(ai, car, race, track, dt) {
  ai.time += dt;
  const driver = ai.driver;

  // Mild rubber-banding against the player's progress keeps the race close.
  const player = race.cars[0];
  const gap = player.progressScore - car.progressScore;
  let skill = driver.skill;
  if (gap > 900) skill += 0.022;
  else if (gap < -900) skill -= 0.016;

  const lookahead = 70 + car.speed * 0.5;
  const wander = Math.sin(ai.time * ai.wanderRate + ai.wanderPhase) * 9 * driver.wander;
  let lateralTarget = racingLineOffset(track, car.arc + lookahead) + ai.lineBias + wander;

  // Simple traffic sense: a car close ahead pushes the target line sideways, or lifts off.
  let liftOff = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const other of race.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fx + dy * fy;
    if (ahead <= 0 || ahead > 85) continue;
    const side = dx * -fy + dy * fx;
    if (Math.abs(side) > 30) continue;
    lateralTarget += side >= 0 ? -30 : 30;
    if (ahead < 46) liftOff = 1;
  }
  lateralTarget = Math.max(-34, Math.min(34, lateralTarget));

  const target = pointAtArc(track, car.arc + lookahead, lateralTarget);
  const desiredAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(car.angle, desiredAngle) * 2.4));

  // Speed for the road ahead: the sharpest bend in the braking zone sets the pace.
  const brakingZone = 90 + car.speed * 0.75;
  const bend = sharpestBendAhead(track, car.arc + 30, car.arc + brakingZone);
  const lateralGrip = 540 * driver.bravery;
  const cornerSpeed = bend > 0.0004 ? Math.sqrt(lateralGrip / bend) : PLAYER_PHYSICS.maxSpeed;
  let targetSpeed = Math.min(PLAYER_PHYSICS.maxSpeed * skill, Math.max(95, cornerSpeed));
  if (!car.onTrack) targetSpeed = Math.min(targetSpeed, 150);

  let throttle = 0;
  let brake = 0;
  if (liftOff) {
    throttle = 0.15;
  } else if (car.forwardSpeed < targetSpeed - 10) {
    throttle = 1;
  } else if (car.forwardSpeed > targetSpeed + 22) {
    brake = Math.min(1, (car.forwardSpeed - targetSpeed) / 130);
  } else {
    throttle = 0.45;
  }

  // A rival caught sliding uses a dab of handbrake to rotate, like a player would.
  const handbrake = Math.abs(steer) > 0.92 && car.speed > 240 && bend > 0.004;

  return { throttle, brake, steer, handbrake };
}
