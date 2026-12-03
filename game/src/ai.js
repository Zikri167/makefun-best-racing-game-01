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
    rng,
    wanderPhase: rng() * Math.PI * 2,
    wanderRate: 0.25 + rng() * 0.3,
    lineBias: (rng() - 0.5) * 14,
    // A beat of human reaction time off the line, so the grid does not launch as one.
    launchDelay: rng() * 0.22,
    // Mistakes arrive on a seeded schedule: a late brake, a wide line, a lifted
    // throttle. Weaker drivers draw them more often; nobody is immune.
    nextMistakeAt: 6 + rng() * 8,
    mistakeKind: -1,
    mistakeUntil: 0,
    mistakeSide: 1,
    // A committed pass holds its side until the move is done instead of dithering.
    passSide: 0,
    passUntil: 0,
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

  // Skill is scaled by the chosen difficulty, then nudged by a smooth rubber band:
  // the further the race stretches, the harder the field leans back toward the
  // player, capped so a well-driven race is still won by driving, not by the band.
  const player = race.cars[0];
  const gap = player.progressScore - car.progressScore;
  let skill = driver.skill * (race.aiSkillMul || 1);
  skill += Math.max(-0.04, Math.min(0.04, gap / 7500)) * (race.rubberMul || 1);
  if (gap < -2600) skill -= 0.012; // a runaway leader breathes a little

  // Mistake schedule: draw a fresh one when the clock says so.
  if (ai.time >= ai.nextMistakeAt) {
    const chance = 0.22 + (1 - driver.skill) * 2.4;
    if (ai.rng() < chance) {
      ai.mistakeKind = Math.floor(ai.rng() * 3);
      ai.mistakeSide = ai.rng() > 0.5 ? 1 : -1;
      ai.mistakeUntil = ai.time + (ai.mistakeKind === 1 ? 1.0 : 0.65);
    }
    ai.nextMistakeAt = ai.time + 7 + ai.rng() * 9;
  }
  const mistaking = ai.time < ai.mistakeUntil;

  const lookahead = 70 + car.speed * 0.5;
  const wander = Math.sin(ai.time * ai.wanderRate + ai.wanderPhase) * 9 * driver.wander;
  let lateralTarget = racingLineOffset(track, car.arc + lookahead) + ai.lineBias + wander;
  if (mistaking && ai.mistakeKind === 1) lateralTarget += ai.mistakeSide * 20;

  // Boost pads are worth a small detour: lean the line toward a pad coming up.
  for (const pad of track.boostPads) {
    const padGap = ((pad.arc - car.arc) % track.length + track.length) % track.length;
    if (padGap > 12 && padGap < 230) {
      lateralTarget = lateralTarget * 0.45;
      break;
    }
  }

  // Traffic sense with intent: a slower car ahead is a pass to commit to, on the
  // side with more road, held until clear. Lifting off is the last resort, only
  // when the car ahead is close and no faster.
  let liftOff = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let nearestAhead = null;
  let nearestAheadDist = Infinity;
  let nearestAheadSide = 0;
  for (const other of race.cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * fx + dy * fy;
    if (ahead <= 0 || ahead > 95) continue;
    const side = dx * -fy + dy * fx;
    if (Math.abs(side) > 34) continue;
    if (ahead < nearestAheadDist) {
      nearestAhead = other;
      nearestAheadDist = ahead;
      nearestAheadSide = side;
    }
  }
  if (nearestAhead) {
    const closing = car.forwardSpeed - nearestAhead.forwardSpeed;
    if (ai.time >= ai.passUntil && (closing > 16 || nearestAheadDist < 42)) {
      // Pass on the side the other car is not using, unless that side is the kerb.
      const otherLateral = nearestAhead.lateral || 0;
      ai.passSide = otherLateral > 4 ? -1 : otherLateral < -4 ? 1 : (nearestAheadSide >= 0 ? -1 : 1);
      ai.passUntil = ai.time + 1.7;
    }
    if (nearestAheadDist < 27 && closing < 12 && ai.time >= ai.passUntil) liftOff = 0.65;
  }
  if (ai.time < ai.passUntil) {
    const base = nearestAhead ? (nearestAhead.lateral || 0) : car.lateral;
    lateralTarget = base + ai.passSide * 27;
  }
  lateralTarget = Math.max(-36, Math.min(36, lateralTarget));

  const target = pointAtArc(track, car.arc + lookahead, lateralTarget);
  const desiredAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = Math.max(-1, Math.min(1, angleDifference(car.angle, desiredAngle) * 2.4));

  // Speed for the road ahead: the sharpest bend in the braking zone sets the pace.
  // Corner pace now belongs to the driver too — skill and bravery together decide
  // how much speed a rival carries in, so the field strings out by talent, not
  // just by who found the straight first.
  const brakingZone = 90 + car.speed * 0.75;
  const bend = sharpestBendAhead(track, car.arc + 30, car.arc + brakingZone);
  const lateralGrip = 540 * driver.bravery * (0.9 + skill * 0.14);
  const cornerSpeed = bend > 0.0004 ? Math.sqrt(lateralGrip / bend) : PLAYER_PHYSICS.maxSpeed;
  let targetSpeed = Math.min(PLAYER_PHYSICS.maxSpeed * skill, Math.max(95, cornerSpeed));
  if (!car.onTrack) targetSpeed = Math.min(targetSpeed, 150);

  let throttle = 0;
  let brake = 0;
  if (race.raceTime < ai.launchDelay) {
    throttle = 0; // still reacting to the lights
  } else if (liftOff) {
    throttle = 0.15;
  } else if (car.forwardSpeed < targetSpeed - 10) {
    throttle = 1;
  } else if (car.forwardSpeed > targetSpeed + 22) {
    brake = Math.min(1, (car.forwardSpeed - targetSpeed) / 130);
  } else {
    throttle = 0.45;
  }
  if (mistaking && ai.mistakeKind === 0) brake *= 0.5; // braked late, carrying too much in
  if (mistaking && ai.mistakeKind === 2) throttle = Math.min(throttle, 0.3); // lifted mid-corner

  // Into the tight stuff a rival will throw the car sideways like a player would,
  // banking the same drift charge and firing the same mini-boost on the way out.
  const handbrake = bend > 0.005 && car.speed > 185 && Math.abs(steer) > 0.55 && car.forwardSpeed > cornerSpeed * 0.88;

  return { throttle, brake, steer, handbrake };
}
