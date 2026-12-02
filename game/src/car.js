// AURORA GP — one car: its state and its arcade physics step.
//
// A car carries a position, a heading and a velocity vector. Each step splits the velocity
// into a forward part (along the heading) and a sideways part. The engine, brakes and boost
// act on the forward part; grip scrubs the sideways part away. Holding the handbrake drops
// the grip, so the sideways part survives and the car drifts, laying smoke and skid marks.
// Off the asphalt the grass adds heavy drag and caps the top speed; the outer boundary is
// soft — it pushes the car back and bleeds speed instead of stopping it dead.

import { BOOST_ACCELERATION, BOOST_DURATION, CAR_LENGTH, CAR_WIDTH, KERB_WIDTH, PLAYER_PHYSICS, ROAD_HALF_WIDTH, RUNOFF_WIDTH } from './config.js';
import { carOnBoostPad, nearestSample } from './track.js';
import { addSkidSegment, spawnBoostFlame, spawnSmoke } from './particles.js';

export function createCar(driver, gridSlot, track) {
  const near = nearestSample(track, gridSlot.x, gridSlot.y, 0);
  // Rank the grid correctly from the first frame: cars nearer the first checkpoint lead.
  const firstGate = track.checkpoints[1];
  const forwardGap = ((firstGate.arc - near.sample.arc) % track.length + track.length) % track.length;
  return {
    driver,
    x: gridSlot.x,
    y: gridSlot.y,
    angle: gridSlot.angle,
    vx: 0,
    vy: 0,
    speed: 0,
    forwardSpeed: 0,
    sideSpeed: 0,
    steerVisual: 0,
    drifting: false,
    driftAmount: 0,
    onTrack: true,
    boostTimer: 0,
    boostCooldown: 0,
    sampleIndex: near.index,
    arc: near.sample.arc,
    lateral: near.lateral,
    trackDistance: near.distance,
    lap: 1,
    nextCheckpoint: 1,
    checkpointsPassed: 0,
    lapStartTime: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: Infinity,
    position: 8,
    progressScore: -forwardGap,
    wrongWay: false,
    skidCooldown: 0,
    lastSkidLeft: null,
    lastSkidRight: null,
  };
}

/** Rear wheel world positions, where skid marks and smoke are born. */
export function rearWheelPositions(car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const sx = -fy;
  const sy = fx;
  const backX = car.x - fx * (CAR_LENGTH * 0.32);
  const backY = car.y - fy * (CAR_LENGTH * 0.32);
  return {
    left: { x: backX + sx * (CAR_WIDTH * 0.38), y: backY + sy * (CAR_WIDTH * 0.38) },
    right: { x: backX - sx * (CAR_WIDTH * 0.38), y: backY - sy * (CAR_WIDTH * 0.38) },
  };
}

/**
 * Advances one car by dt under a control demand { throttle, brake, steer, handbrake }.
 * Returns event names raised this step ('boost' when a pad fires) for sound and HUD.
 */
export function stepCar(car, control, dt, track, effects) {
  const events = [];
  const physics = PLAYER_PHYSICS;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const sx = -fy;
  const sy = fx;

  let forward = car.vx * fx + car.vy * fy;
  let side = car.vx * sx + car.vy * sy;

  // Steering: full lock fades in with speed, then eases off at very high speed.
  const speedNow = Math.hypot(car.vx, car.vy);
  const steerAuthority = Math.min(1, speedNow / 110) * (1 - Math.min(1, speedNow / physics.maxSpeed) * 0.32);
  const driftBonus = control.handbrake ? physics.driftSteerBonus : 1;
  const direction = forward < -4 ? -1 : 1;
  car.angle += control.steer * physics.steerRate * steerAuthority * driftBonus * direction * dt;
  car.steerVisual = control.steer;

  // Re-split velocity against the new heading so turning itself creates slide to be gripped.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nsx = -nfy;
  const nsy = nfx;
  forward = car.vx * nfx + car.vy * nfy;
  side = car.vx * nsx + car.vy * nsy;

  // Where are we relative to the road?
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.arc = near.sample.arc;
  car.lateral = near.lateral;
  car.trackDistance = near.distance;
  car.onTrack = near.distance <= ROAD_HALF_WIDTH + KERB_WIDTH;

  // Boost pads.
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  car.boostTimer = Math.max(0, car.boostTimer - dt);
  if (car.boostCooldown <= 0 && carOnBoostPad(track, car.x, car.y)) {
    car.boostTimer = BOOST_DURATION;
    car.boostCooldown = 2.2;
    events.push('boost');
  }
  const boosted = car.boostTimer > 0;

  let maxSpeed = boosted ? physics.boostMaxSpeed : physics.maxSpeed;
  if (!car.onTrack) maxSpeed *= physics.grassMaxSpeedFactor;

  // Engine and brakes act along the heading.
  if (control.throttle > 0) {
    const headroom = Math.max(0, 1 - forward / maxSpeed);
    forward += physics.acceleration * control.throttle * (0.25 + 0.75 * headroom) * dt;
  }
  if (boosted) forward += BOOST_ACCELERATION * dt;
  if (control.brake > 0) {
    if (forward > 12) {
      forward -= physics.brakeDeceleration * control.brake * dt;
    } else {
      forward -= physics.reverseAcceleration * control.brake * dt;
      if (forward < -physics.reverseMaxSpeed) forward = -physics.reverseMaxSpeed;
    }
  }
  if (control.handbrake) forward -= forward * 0.9 * dt;

  // Drag: gentle on asphalt, heavy on grass.
  const drag = physics.drag + (car.onTrack ? 0 : physics.grassDrag);
  forward -= forward * drag * dt * Math.min(1, Math.abs(forward) / 160);
  if (forward > maxSpeed) forward = Math.max(maxSpeed, forward - 300 * dt);

  // Grip scrubs sideways slide; the handbrake lets it live, which is the drift.
  const grip = control.handbrake ? physics.driftGrip : physics.grip;
  side -= side * Math.min(1, grip * dt);
  if (car.onTrack === false) side -= side * Math.min(1, 2.2 * dt);

  car.vx = nfx * forward + nsx * side;
  car.vy = nfy * forward + nsy * side;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Soft outer boundary: past the runoff the car is eased back and slowed, never stuck.
  const after = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = after.index;
  car.arc = after.sample.arc;
  car.lateral = after.lateral;
  car.trackDistance = after.distance;
  const boundary = ROAD_HALF_WIDTH + RUNOFF_WIDTH;
  if (after.distance > boundary) {
    const s = after.sample;
    const sign = after.lateral >= 0 ? 1 : -1;
    car.x = s.x + s.nx * sign * boundary;
    car.y = s.y + s.ny * sign * boundary;
    const outward = car.vx * s.nx * sign + car.vy * s.ny * sign;
    if (outward > 0) {
      car.vx -= s.nx * sign * outward * 1.4;
      car.vy -= s.ny * sign * outward * 1.4;
    }
    car.vx *= 0.72;
    car.vy *= 0.72;
    car.trackDistance = boundary;
  }

  car.speed = Math.hypot(car.vx, car.vy);
  car.forwardSpeed = forward;
  car.sideSpeed = side;
  car.drifting = Math.abs(side) > 55 && car.speed > 110;
  car.driftAmount = Math.min(1, Math.abs(side) / 150);

  // Drift evidence: smoke puffs and skid segments from the rear tyres.
  car.skidCooldown = Math.max(0, car.skidCooldown - dt);
  if (car.drifting) {
    const wheels = rearWheelPositions(car);
    if (car.skidCooldown <= 0) {
      spawnSmoke(effects, wheels.left.x, wheels.left.y, car.driftAmount);
      spawnSmoke(effects, wheels.right.x, wheels.right.y, car.driftAmount);
      car.skidCooldown = 0.03;
    }
    if (car.lastSkidLeft) {
      addSkidSegment(effects, car.lastSkidLeft.x, car.lastSkidLeft.y, wheels.left.x, wheels.left.y);
      addSkidSegment(effects, car.lastSkidRight.x, car.lastSkidRight.y, wheels.right.x, wheels.right.y);
    }
    car.lastSkidLeft = wheels.left;
    car.lastSkidRight = wheels.right;
  } else {
    car.lastSkidLeft = null;
    car.lastSkidRight = null;
  }

  if (boosted) {
    const fx2 = Math.cos(car.angle);
    const fy2 = Math.sin(car.angle);
    spawnBoostFlame(effects, car.x - fx2 * (CAR_LENGTH * 0.55), car.y - fy2 * (CAR_LENGTH * 0.55), car.angle);
  }

  // Wrong way: travelling against the road direction at real speed.
  const tangentDot = car.vx * after.sample.tx + car.vy * after.sample.ty;
  car.wrongWay = tangentDot < -45 && car.speed > 60;

  return events;
}

/** Gentle car-to-car contact: overlapping cars push apart and trade a little momentum. */
export function resolveCarContacts(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minimum = 30;
      if (distance >= minimum || distance === 0) continue;
      const push = (minimum - distance) / 2;
      const ux = dx / distance;
      const uy = dy / distance;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      const closing = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
      if (closing > 0) {
        a.vx -= ux * closing * 0.35;
        a.vy -= uy * closing * 0.35;
        b.vx += ux * closing * 0.35;
        b.vy += uy * closing * 0.35;
      }
    }
  }
}
