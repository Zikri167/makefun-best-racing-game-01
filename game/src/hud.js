// AURORA GP — the heads-up display: lap, position, speed, times, standings and minimap.
//
// The HUD is built to survive being shrunk: big bold numbers on dark panels, the lap counter
// and speed readout readable at a glance, and a minimap that always shows the whole circuit
// shape with every car on it. Center-screen messages carry the countdown, lap calls and the
// wrong-way warning. Panels hug the corners so the interface stays off the road.

import { COLORS, FONT_STACK, PLAYER_PHYSICS, SPEED_TO_KMH, TOTAL_LAPS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { countdownDigit, formatRaceTime, playerCar } from './race.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function drawLapAndPosition(ctx, race) {
  const player = playerCar(race);
  panel(ctx, 18, 16, 218, 108);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.fillText('LAP', 36, 46);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `800 44px ${FONT_STACK}`;
  const lapShown = Math.min(player.lap, TOTAL_LAPS);
  ctx.fillText(`${lapShown} / ${TOTAL_LAPS}`, 36, 90);
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 17px ${FONT_STACK}`;
  ctx.fillText('POSITION', 150, 46);
  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 44px ${FONT_STACK}`;
  ctx.fillText(`P${player.position}`, 150, 90);
}

function drawTimes(ctx, race) {
  const player = playerCar(race);
  panel(ctx, VIEW_WIDTH / 2 - 190, 16, 380, 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.fillText('RACE TIME', VIEW_WIDTH / 2 - 120, 40);
  ctx.fillText('LAP TIME', VIEW_WIDTH / 2, 40);
  ctx.fillText('BEST LAP', VIEW_WIDTH / 2 + 120, 40);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `800 27px ${FONT_STACK}`;
  const currentLap = race.phase === 'racing' ? race.raceTime - player.lapStartTime : 0;
  ctx.fillText(formatRaceTime(race.raceTime), VIEW_WIDTH / 2 - 120, 74);
  ctx.fillText(formatRaceTime(currentLap), VIEW_WIDTH / 2, 74);
  ctx.fillStyle = COLORS.good;
  ctx.fillText(formatRaceTime(player.bestLap), VIEW_WIDTH / 2 + 120, 74);
}

function drawStandings(ctx, race) {
  const x = VIEW_WIDTH - 196;
  const y = 16;
  panel(ctx, x, y, 178, 218);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.fillText('STANDINGS', x + 14, y + 26);
  const ranked = race.rankedCars || race.cars;
  ranked.forEach((car, index) => {
    const rowY = y + 40 + index * 22;
    if (car.driver.isPlayer) {
      ctx.fillStyle = 'rgba(255, 210, 63, 0.22)';
      ctx.fillRect(x + 6, rowY - 15, 166, 20);
    }
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `800 16px ${FONT_STACK}`;
    ctx.fillText(`${index + 1}`, x + 14, rowY);
    ctx.fillStyle = car.driver.body;
    ctx.fillRect(x + 38, rowY - 11, 14, 11);
    ctx.fillStyle = car.driver.isPlayer ? COLORS.accent : COLORS.hudText;
    ctx.font = `700 16px ${FONT_STACK}`;
    ctx.fillText(car.driver.isPlayer ? 'YOU' : car.driver.code, x + 60, rowY);
    ctx.fillStyle = COLORS.hudMuted;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.fillText(`L${Math.min(car.lap, TOTAL_LAPS)}`, x + 140, rowY);
  });
}

function drawSpeed(ctx, race) {
  const player = playerCar(race);
  const kmh = Math.round(Math.abs(player.forwardSpeed) * SPEED_TO_KMH);
  const ratio = Math.min(1, Math.abs(player.forwardSpeed) / PLAYER_PHYSICS.boostMaxSpeed);
  const x = VIEW_WIDTH - 252;
  const y = VIEW_HEIGHT - 138;
  panel(ctx, x, y, 234, 120);
  if (player.boostTimer > 0) {
    ctx.strokeStyle = COLORS.boost;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, y, 234, 120, 12);
    ctx.stroke();
    ctx.fillStyle = COLORS.boost;
    ctx.font = `800 17px ${FONT_STACK}`;
    ctx.textAlign = 'right';
    ctx.fillText('BOOST!', x + 216, y + 28);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `800 64px ${FONT_STACK}`;
  ctx.fillText(String(kmh), x + 168, y + 78);
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 19px ${FONT_STACK}`;
  ctx.fillText('km/h', x + 218, y + 78);
  // Speed bar with a red zone at the top end.
  const barX = x + 18;
  const barY = y + 92;
  const barW = 198;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(barX, barY, barW, 12);
  const gradient = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  gradient.addColorStop(0, '#37e0ff');
  gradient.addColorStop(0.65, '#ffd23f');
  gradient.addColorStop(1, '#ff5964');
  ctx.fillStyle = gradient;
  ctx.fillRect(barX, barY, barW * ratio, 12);
}

/** Maps world coordinates into a minimap rectangle, preserving the circuit's shape. */
export function minimapTransform(track, rect) {
  const spanX = track.bounds.maxX - track.bounds.minX;
  const spanY = track.bounds.maxY - track.bounds.minY;
  const scale = Math.min(rect.w / spanX, rect.h / spanY);
  const offsetX = rect.x + (rect.w - spanX * scale) / 2;
  const offsetY = rect.y + (rect.h - spanY * scale) / 2;
  return {
    scale,
    toMap(x, y) {
      return { x: offsetX + (x - track.bounds.minX) * scale, y: offsetY + (y - track.bounds.minY) * scale };
    },
  };
}

export function drawTrackOutline(ctx, track, rect, roadWidth, roadStyle) {
  const map = minimapTransform(track, rect);
  ctx.strokeStyle = roadStyle;
  ctx.lineWidth = roadWidth;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const samples = track.samples;
  for (let i = 0; i <= samples.length; i += 2) {
    const point = map.toMap(samples[i % samples.length].x, samples[i % samples.length].y);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.stroke();
  return map;
}

function drawMinimap(ctx, race) {
  const rect = { x: 18, y: VIEW_HEIGHT - 196, w: 252, h: 178 };
  panel(ctx, rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('SOLSTICE CIRCUIT', rect.x + 12, rect.y + 20);
  const map = drawTrackOutline(ctx, race.track, { x: rect.x + 8, y: rect.y + 26, w: rect.w - 16, h: rect.h - 34 }, 8.5, '#e8edf2');
  // Start line tick.
  const start = map.toMap(race.track.startSample.x, race.track.startSample.y);
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(start.x - 5, start.y);
  ctx.lineTo(start.x + 5, start.y);
  ctx.stroke();
  for (const car of race.cars) {
    const point = map.toMap(car.x, car.y);
    ctx.fillStyle = car.driver.body;
    ctx.beginPath();
    ctx.arc(point.x, point.y, car.driver.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.driver.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
}

function drawCenterMessages(ctx, race, time) {
  ctx.textAlign = 'center';
  const digit = countdownDigit(race);
  if (digit !== null && digit > 0) {
    ctx.font = `800 190px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.fillText(String(digit), VIEW_WIDTH / 2 + 5, VIEW_HEIGHT / 2 + 72);
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(String(digit), VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 66);
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText('GET READY…', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 112);
    return;
  }
  const message = race.centerMessage;
  if (message && race.raceTime < message.until) {
    const isGo = message.title === 'GO!';
    ctx.font = `800 ${isGo ? 130 : 76}px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(10,16,28,0.55)';
    ctx.fillText(message.title, VIEW_WIDTH / 2 + 4, VIEW_HEIGHT / 2 - 116);
    ctx.fillStyle = isGo ? COLORS.good : COLORS.accent;
    ctx.fillText(message.title, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 120);
    if (message.sub) {
      ctx.font = `700 27px ${FONT_STACK}`;
      ctx.fillStyle = COLORS.hudText;
      ctx.fillText(message.sub, VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 78);
    }
  }
  const player = playerCar(race);
  if (race.phase === 'racing' && player.wrongWay && Math.sin(time * 10) > -0.2) {
    ctx.font = `800 54px ${FONT_STACK}`;
    ctx.fillStyle = COLORS.danger;
    ctx.fillText('WRONG WAY!', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 150);
  }
}

function drawControlHint(ctx) {
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `600 15px ${FONT_STACK}`;
  ctx.fillText('W drive · A D steer · Space drift · P pause · M mute', VIEW_WIDTH / 2, VIEW_HEIGHT - 14);
}

export function drawHud(ctx, race, time) {
  drawLapAndPosition(ctx, race);
  drawTimes(ctx, race);
  drawStandings(ctx, race);
  drawSpeed(ctx, race);
  drawMinimap(ctx, race);
  drawCenterMessages(ctx, race, time);
  if (race.phase === 'racing') drawControlHint(ctx);
}
