// AURORA GP — visual effects state: tyre smoke, boost flames, skid marks and finish confetti.
//
// Effects are plain arrays stepped once per simulation tick and drawn by the renderer. Skid
// marks are short dark segments laid by the rear tyres while a car slides; they fade over a
// few seconds so a drift through the hairpin stays readable after the car has gone. Smoke
// puffs grow and thin out; boost flames are short-lived sparks behind a boosted car.

const MAX_SKID_SEGMENTS = 1100;
const SKID_LIFETIME_SECONDS = 9;

export function createEffects() {
  return {
    smoke: [],
    flames: [],
    skids: [],
    confetti: [],
  };
}

export function spawnSmoke(effects, x, y, strength) {
  effects.smoke.push({
    x: x + (Math.random() - 0.5) * 8,
    y: y + (Math.random() - 0.5) * 8,
    vx: (Math.random() - 0.5) * 22,
    vy: (Math.random() - 0.5) * 22,
    radius: 5 + Math.random() * 6,
    life: 1,
    decay: 1.5 + Math.random() * 0.9,
    strength: Math.min(1, strength),
  });
  if (effects.smoke.length > 260) effects.smoke.splice(0, effects.smoke.length - 260);
}

export function spawnBoostFlame(effects, x, y, angle) {
  const back = angle + Math.PI;
  effects.flames.push({
    x,
    y,
    vx: Math.cos(back) * (60 + Math.random() * 90),
    vy: Math.sin(back) * (60 + Math.random() * 90),
    radius: 4 + Math.random() * 5,
    life: 1,
    decay: 3.4 + Math.random() * 2,
    cyan: Math.random() > 0.35,
  });
  if (effects.flames.length > 200) effects.flames.splice(0, effects.flames.length - 200);
}

export function addSkidSegment(effects, x1, y1, x2, y2) {
  effects.skids.push({ x1, y1, x2, y2, life: 1 });
  if (effects.skids.length > MAX_SKID_SEGMENTS) {
    effects.skids.splice(0, effects.skids.length - MAX_SKID_SEGMENTS);
  }
}

export function burstConfetti(effects, x, y, rng) {
  const colours = ['#ffd23f', '#e63946', '#37e0ff', '#7bf1a8', '#f15bb5', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const angle = rng() * Math.PI * 2;
    const speed = 60 + rng() * 260;
    effects.confetti.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: 3 + rng() * 5,
      rotation: rng() * Math.PI,
      spin: (rng() - 0.5) * 9,
      colour: colours[Math.floor(rng() * colours.length)],
      life: 1,
      decay: 0.32 + rng() * 0.25,
    });
  }
}

export function stepEffects(effects, dt) {
  for (const puff of effects.smoke) {
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.radius += 16 * dt;
    puff.life -= puff.decay * dt;
  }
  effects.smoke = effects.smoke.filter((puff) => puff.life > 0);

  for (const flame of effects.flames) {
    flame.x += flame.vx * dt;
    flame.y += flame.vy * dt;
    flame.life -= flame.decay * dt;
  }
  effects.flames = effects.flames.filter((flame) => flame.life > 0);

  for (const skid of effects.skids) {
    skid.life -= dt / SKID_LIFETIME_SECONDS;
  }
  effects.skids = effects.skids.filter((skid) => skid.life > 0);

  for (const piece of effects.confetti) {
    piece.vy += 190 * dt;
    piece.vx *= 1 - 0.7 * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.rotation += piece.spin * dt;
    piece.life -= piece.decay * dt;
  }
  effects.confetti = effects.confetti.filter((piece) => piece.life > 0);
}
