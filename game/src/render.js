// AURORA GP — drawing the world: dusk coastline, asphalt, kerbs, cars and effects.
//
// Everything is vector shapes on a 2D canvas. The road is stroked from the same centerline
// samples the physics uses, so what the player sees is exactly what the car drives on: kerb
// strips alternate red and white along both edges, the start line is a checker strip under a
// named gantry, boost pads glow cyan, and each car has its own silhouette (spoiler or not,
// stripe, roof number). A warm dusk wash and floodlight pools finish the coastal-evening look.

import { CAR_LENGTH, CAR_WIDTH, COLORS, FONT_STACK, KERB_WIDTH, ROAD_HALF_WIDTH, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';

export function createCamera() {
  return { x: 0, y: 0, zoom: 1.15 };
}

export function updateCamera(camera, race, dt) {
  const player = race.cars[0];
  const targetX = player.x + player.vx * 0.32;
  const targetY = player.y + player.vy * 0.32;
  const blend = Math.min(1, dt * 5);
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;
}

export function snapCamera(camera, x, y) {
  camera.x = x;
  camera.y = y;
}

export function screenToWorld(camera, screenX, screenY) {
  return {
    x: camera.x + (screenX - VIEW_WIDTH / 2) / camera.zoom,
    y: camera.y + (screenY - VIEW_HEIGHT / 2) / camera.zoom,
  };
}

function applyCamera(ctx, camera) {
  ctx.setTransform(
    camera.zoom, 0, 0, camera.zoom,
    VIEW_WIDTH / 2 - camera.x * camera.zoom,
    VIEW_HEIGHT / 2 - camera.y * camera.zoom,
  );
}

function visibleWorldRect(camera) {
  const halfW = VIEW_WIDTH / 2 / camera.zoom + 80;
  const halfH = VIEW_HEIGHT / 2 / camera.zoom + 80;
  return { minX: camera.x - halfW, minY: camera.y - halfH, maxX: camera.x + halfW, maxY: camera.y + halfH };
}

function drawGround(ctx, track, camera) {
  const view = visibleWorldRect(camera);
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(view.minX, view.minY, view.maxX - view.minX, view.maxY - view.minY);

  // The sea along the northern edge, with a sand shoreline.
  const seaY = track.seaY;
  if (view.minY < seaY + 40) {
    const gradient = ctx.createLinearGradient(0, seaY - 400, 0, seaY);
    gradient.addColorStop(0, COLORS.seaDeep);
    gradient.addColorStop(1, COLORS.seaLight);
    ctx.fillStyle = gradient;
    ctx.fillRect(view.minX, view.minY, view.maxX - view.minX, seaY - view.minY);
    ctx.fillStyle = COLORS.sand;
    ctx.fillRect(view.minX, seaY, view.maxX - view.minX, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(view.minX, seaY - 4, view.maxX - view.minX, 4);
  }

  for (const patch of track.props.patches) {
    if (patch.x < view.minX - 90 || patch.x > view.maxX + 90 || patch.y < view.minY - 90 || patch.y > view.maxY + 90) continue;
    ctx.fillStyle = patch.light ? COLORS.grassLight : COLORS.grassDark;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.arc(patch.x, patch.y, patch.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function offsetPoint(sample, lateral) {
  return { x: sample.x + sample.nx * lateral, y: sample.y + sample.ny * lateral };
}

function drawKerbStrip(ctx, track, side) {
  const samples = track.samples;
  const n = samples.length;
  const inner = side * ROAD_HALF_WIDTH;
  const outer = side * (ROAD_HALF_WIDTH + KERB_WIDTH);
  const stride = 3;
  for (let i = 0; i < n; i += stride) {
    const a = samples[i];
    const b = samples[(i + stride) % n];
    const segmentIndex = Math.floor(i / stride);
    ctx.fillStyle = segmentIndex % 2 === 0 ? COLORS.kerbRed : COLORS.kerbWhite;
    const aIn = offsetPoint(a, inner);
    const aOut = offsetPoint(a, outer);
    const bIn = offsetPoint(b, inner);
    const bOut = offsetPoint(b, outer);
    ctx.beginPath();
    ctx.moveTo(aIn.x, aIn.y);
    ctx.lineTo(aOut.x, aOut.y);
    ctx.lineTo(bOut.x, bOut.y);
    ctx.lineTo(bIn.x, bIn.y);
    ctx.closePath();
    ctx.fill();
  }
}

function strokeCenterline(ctx, track, width, style, lateralOffset) {
  const samples = track.samples;
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= samples.length; i++) {
    const point = offsetPoint(samples[i % samples.length], lateralOffset || 0);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
}

function drawRoad(ctx, track) {
  drawKerbStrip(ctx, track, 1);
  drawKerbStrip(ctx, track, -1);
  strokeCenterline(ctx, track, ROAD_HALF_WIDTH * 2, COLORS.asphalt, 0);
  ctx.globalAlpha = 0.55;
  strokeCenterline(ctx, track, ROAD_HALF_WIDTH * 1.15, COLORS.asphaltWear, 0);
  ctx.globalAlpha = 1;
  strokeCenterline(ctx, track, 3.5, COLORS.edgeLine, ROAD_HALF_WIDTH - 3);
  strokeCenterline(ctx, track, 3.5, COLORS.edgeLine, -(ROAD_HALF_WIDTH - 3));

  // Dashed center line.
  const samples = track.samples;
  ctx.strokeStyle = COLORS.centerLine;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  for (let i = 0; i < samples.length; i += 9) {
    const a = samples[i];
    const b = samples[(i + 4) % samples.length];
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawBoostPads(ctx, track, time) {
  const pulse = 0.65 + Math.sin(time * 5) * 0.25;
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = 'rgba(55, 224, 255, 0.22)';
    ctx.strokeStyle = COLORS.boost;
    ctx.lineWidth = 3;
    const w = pad.halfLength * 2;
    const h = pad.halfWidth * 2;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = Math.min(1, pulse + 0.3);
    ctx.strokeStyle = '#dffaff';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath();
      ctx.moveTo(c * 26 - 9, -13);
      ctx.lineTo(c * 26 + 8, 0);
      ctx.lineTo(c * 26 - 9, 13);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawStartLineAndGantry(ctx, track) {
  const s = track.startSample;
  const angle = Math.atan2(s.ty, s.tx);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);

  // Checker strip across the full road width, long enough to read at a glance.
  const squaresAcross = 6;
  const rows = 3;
  const cell = (ROAD_HALF_WIDTH * 2) / squaresAcross;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < squaresAcross; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111318' : '#f4f6f8';
      ctx.fillRect(-cell * 1.5 + r * cell, -ROAD_HALF_WIDTH + c * cell, cell, cell);
    }
  }

  // Gantry: two posts, a banner with the circuit name, and start lights.
  const postY = ROAD_HALF_WIDTH + 26;
  ctx.fillStyle = '#232a36';
  ctx.fillRect(-6, -postY - 8, 12, 16);
  ctx.fillRect(-6, postY - 8, 12, 16);
  ctx.fillStyle = '#16233f';
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-16, -postY, 32, postY * 2, 6);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SOLSTICE CIRCUIT', 0, 1);
  ctx.restore();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#ff5964';
    ctx.beginPath();
    ctx.arc(0, -26 + i * 26, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSkidMarks(ctx, effects) {
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  for (const skid of effects.skids) {
    ctx.strokeStyle = `rgba(12, 12, 16, ${0.5 * skid.life})`;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
}

function drawGrandstand(ctx, track) {
  const stand = track.props.grandstand;
  ctx.save();
  ctx.translate(stand.x, stand.y);
  ctx.rotate(stand.angle);
  ctx.fillStyle = '#2b3444';
  ctx.fillRect(-120, -38, 240, 76);
  ctx.fillStyle = '#3a465c';
  ctx.fillRect(-120, -38, 240, 14);
  for (const fan of track.props.crowd) {
    ctx.fillStyle = `hsl(${fan.hue}, 65%, 62%)`;
    ctx.fillRect(fan.dx, fan.dy - 6, 5, 5);
  }
  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 17px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AURORA GP', 0, -31);
  ctx.restore();
}

function drawFloodlights(ctx, track) {
  for (const light of track.props.floodlights) {
    const pool = ctx.createRadialGradient(light.roadX, light.roadY, 6, light.roadX, light.roadY, 150);
    pool.addColorStop(0, 'rgba(255, 236, 180, 0.20)');
    pool.addColorStop(1, 'rgba(255, 236, 180, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(light.roadX, light.roadY, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2431';
    ctx.beginPath();
    ctx.arc(light.x, light.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(light.x, light.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx, track, camera) {
  const view = visibleWorldRect(camera);
  for (const tree of track.props.trees) {
    if (tree.x < view.minX - 40 || tree.x > view.maxX + 40 || tree.y < view.minY - 40 || tree.y > view.maxY + 40) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(tree.x + 7, tree.y + 9, tree.radius * 0.95, tree.radius * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = tree.shade > 0.5 ? COLORS.treeLight : COLORS.treeDark;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.arc(tree.x - tree.radius * 0.3, tree.y - tree.radius * 0.3, tree.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCarBody(ctx, car, time) {
  const driver = car.driver;
  const length = CAR_LENGTH;
  const width = CAR_WIDTH;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 5, length * 0.55, width * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#101216';
  const wheelW = 11;
  const wheelH = 6;
  const positions = [
    { x: length * 0.3, y: -width * 0.52, front: true },
    { x: length * 0.3, y: width * 0.52, front: true },
    { x: -length * 0.32, y: -width * 0.52, front: false },
    { x: -length * 0.32, y: width * 0.52, front: false },
  ];
  for (const wheel of positions) {
    ctx.save();
    ctx.translate(wheel.x, wheel.y);
    if (wheel.front) ctx.rotate(car.steerVisual * 0.4);
    ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
    ctx.restore();
  }

  // Body with a tapered nose.
  ctx.fillStyle = driver.body;
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(length * 0.5, 0);
  ctx.lineTo(length * 0.32, -width * 0.5);
  ctx.lineTo(-length * 0.42, -width * 0.5);
  ctx.quadraticCurveTo(-length * 0.52, 0, -length * 0.42, width * 0.5);
  ctx.lineTo(length * 0.32, width * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Racing stripe.
  ctx.fillStyle = driver.accent;
  ctx.fillRect(-length * 0.4, -3.2, length * 0.78, 6.4);

  // Cabin and roof number.
  ctx.fillStyle = '#141c2a';
  ctx.beginPath();
  ctx.roundRect(-length * 0.16, -width * 0.3, length * 0.34, width * 0.6, 5);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 11px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(driver.number), -length * 0.02, 0.5);

  // Headlights.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(length * 0.44, -width * 0.3, 2.6, 0, Math.PI * 2);
  ctx.arc(length * 0.44, width * 0.3, 2.6, 0, Math.PI * 2);
  ctx.fill();

  if (driver.spoiler) {
    ctx.fillStyle = driver.accent;
    ctx.fillRect(-length * 0.52, -width * 0.58, 6, width * 1.16);
  }
  ctx.restore();

  // The player gets a bobbing marker so they are never lost in the pack.
  if (driver.isPlayer) {
    const bob = Math.sin(time * 6) * 3;
    ctx.fillStyle = COLORS.accent;
    ctx.strokeStyle = '#16233f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34 + bob);
    ctx.lineTo(car.x - 10, car.y - 48 + bob);
    ctx.lineTo(car.x + 10, car.y - 48 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawEffects(ctx, effects) {
  for (const flame of effects.flames) {
    ctx.globalAlpha = Math.max(0, flame.life) * 0.85;
    ctx.fillStyle = flame.cyan ? '#37e0ff' : '#ffb703';
    ctx.beginPath();
    ctx.arc(flame.x, flame.y, flame.radius * flame.life * 1.15 + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const puff of effects.smoke) {
    ctx.globalAlpha = Math.max(0, puff.life) * 0.34 * puff.strength;
    ctx.fillStyle = '#d7dde6';
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const piece of effects.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    ctx.globalAlpha = Math.max(0, piece.life);
    ctx.fillStyle = piece.colour;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawDuskWash(ctx) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
  gradient.addColorStop(0, 'rgba(255, 138, 76, 0.10)');
  gradient.addColorStop(0.5, 'rgba(255, 138, 76, 0)');
  gradient.addColorStop(1, 'rgba(10, 16, 40, 0.16)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

/** Draws the whole world for one frame. `time` drives pulses and the player marker. */
export function drawWorld(ctx, race, camera, time) {
  const track = race.track;
  applyCamera(ctx, camera);
  drawGround(ctx, track, camera);
  drawRoad(ctx, track);
  drawBoostPads(ctx, track, time);
  drawStartLineAndGantry(ctx, track);
  drawSkidMarks(ctx, race.effects);
  drawGrandstand(ctx, track);
  drawFloodlights(ctx, track);
  drawTrees(ctx, track, camera);
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCarBody(ctx, car, time);
  drawEffects(ctx, race.effects);
  drawDuskWash(ctx);
}
