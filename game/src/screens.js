// AURORA GP — full-screen states: title, pause and the finish results.
//
// The title screen shows the game's name big, a preview of the whole circuit, the how-to-play
// panel and a Start button, over the dimmed start grid. Pause repeats the controls beside
// Resume and Restart. The finish screen is the results table: all eight drivers with total
// times and best laps, the player's row lit, and buttons to race again or return to title.
// Buttons are rectangles registered with the input module each frame.

import { COLORS, FONT_STACK, TOTAL_LAPS, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { formatRaceTime, playerCar } from './race.js';
import { drawTrackOutline } from './hud.js';

export const BUTTONS = {
  start: { id: 'start', x: VIEW_WIDTH / 2 - 150, y: 556, w: 300, h: 66 },
  resume: { id: 'resume', x: VIEW_WIDTH / 2 - 140, y: 398, w: 280, h: 58 },
  restart: { id: 'restart', x: VIEW_WIDTH / 2 - 140, y: 470, w: 280, h: 58 },
  again: { id: 'again', x: VIEW_WIDTH / 2 - 310, y: 596, w: 290, h: 60 },
  title: { id: 'title', x: VIEW_WIDTH / 2 + 20, y: 596, w: 290, h: 60 },
};

const CONTROL_LINES = [
  ['W / ↑', 'Accelerate'],
  ['S / ↓', 'Brake · reverse'],
  ['A D / ← →', 'Steer'],
  ['Space / Shift', 'Handbrake — drift!'],
  ['Mouse hold', 'Steer toward pointer'],
  ['P', 'Pause'],
  ['R', 'Restart after finish'],
  ['M', 'Mute'],
];

function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(8, 12, 22, ${alpha})`;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

function drawButton(ctx, button, label, hovered, primary) {
  ctx.fillStyle = primary ? (hovered ? '#ffe066' : COLORS.accent) : hovered ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)';
  ctx.strokeStyle = primary ? '#16233f' : COLORS.panelEdge;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(button.x, button.y, button.w, button.h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = primary ? '#16233f' : '#ffffff';
  ctx.font = `800 27px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawControlsPanel(ctx, x, y, w) {
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 300, 14);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.fillText('HOW TO PLAY', x + 20, y + 36);
  CONTROL_LINES.forEach((line, index) => {
    const rowY = y + 68 + index * 26;
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `800 16px ${FONT_STACK}`;
    ctx.fillText(line[0], x + 20, rowY);
    ctx.fillStyle = COLORS.hudMuted;
    ctx.font = `600 16px ${FONT_STACK}`;
    ctx.fillText(line[1], x + 148, rowY);
  });
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `600 15px ${FONT_STACK}`;
  ctx.fillText('3 laps · 8 cars · hit the cyan pads to boost.', x + 20, y + 282);
}

export function drawTitleScreen(ctx, race, hoveredId, time) {
  dimScreen(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,16,28,0.6)';
  ctx.font = `800 104px ${FONT_STACK}`;
  ctx.fillText('AURORA GP', VIEW_WIDTH / 2 + 4, 142);
  const gradient = ctx.createLinearGradient(0, 60, 0, 150);
  gradient.addColorStop(0, '#ffe9a8');
  gradient.addColorStop(1, '#ff9e5e');
  ctx.fillStyle = gradient;
  ctx.fillText('AURORA GP', VIEW_WIDTH / 2, 138);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `700 30px ${FONT_STACK}`;
  ctx.fillText('S O L S T I C E   C I R C U I T', VIEW_WIDTH / 2, 184);
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `600 19px ${FONT_STACK}`;
  ctx.fillText('Three laps at dusk against seven rivals. Brake late, drift the hairpin, take the win.', VIEW_WIDTH / 2, 218);

  drawControlsPanel(ctx, 92, 248, 372);

  // Circuit preview with the grid marked.
  const preview = { x: 640, y: 248, w: 548, h: 296 };
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(preview.x, preview.y, preview.w, preview.h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 21px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('THE CIRCUIT', preview.x + 20, preview.y + 36);
  const map = drawTrackOutline(ctx, race.track, { x: preview.x + 16, y: preview.y + 48, w: preview.w - 32, h: preview.h - 64 }, 13, '#e8edf2');
  const start = map.toMap(race.track.startSample.x, race.track.startSample.y);
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(start.x - 8, start.y);
  ctx.lineTo(start.x + 8, start.y);
  ctx.stroke();
  for (const car of race.cars) {
    const point = map.toMap(car.x, car.y);
    ctx.fillStyle = car.driver.body;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `600 15px ${FONT_STACK}`;
  ctx.fillText('Fast sweep · hairpin · chicane · boost pads', preview.x + 20, preview.y + preview.h - 14);

  drawButton(ctx, BUTTONS.start, 'START RACE', hoveredId === 'start', true);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 16px ${FONT_STACK}`;
  ctx.fillText('or press Enter', VIEW_WIDTH / 2, 652);
}

export function drawPauseScreen(ctx, hoveredId) {
  dimScreen(ctx, 0.66);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `800 72px ${FONT_STACK}`;
  ctx.fillText('PAUSED', VIEW_WIDTH / 2, 170);
  drawControlsPanel(ctx, VIEW_WIDTH / 2 - 186, 196, 372);
  drawButton(ctx, BUTTONS.resume, 'RESUME', hoveredId === 'resume', true);
  drawButton(ctx, BUTTONS.restart, 'RESTART RACE', hoveredId === 'restart', false);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `600 16px ${FONT_STACK}`;
  ctx.fillText('P or Esc to resume', VIEW_WIDTH / 2, 566);
}

export function drawFinishScreen(ctx, race, hoveredId) {
  dimScreen(ctx, 0.58);
  const player = playerCar(race);
  const playerResult = race.results.find((result) => result.isPlayer);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 76px ${FONT_STACK}`;
  ctx.fillText(playerResult.position === 1 ? 'YOU WIN!' : `FINISH — P${playerResult.position}`, VIEW_WIDTH / 2, 104);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `700 24px ${FONT_STACK}`;
  ctx.fillText(`Your best lap ${formatRaceTime(player.bestLap)} · Total ${formatRaceTime(playerResult.totalTime)}`, VIEW_WIDTH / 2, 142);

  const tableX = VIEW_WIDTH / 2 - 330;
  const tableY = 168;
  const tableW = 660;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(tableX, tableY, tableW, 404, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.hudMuted;
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText('POS', tableX + 26, tableY + 38);
  ctx.fillText('DRIVER', tableX + 96, tableY + 38);
  ctx.fillText('TOTAL TIME', tableX + 330, tableY + 38);
  ctx.fillText('BEST LAP', tableX + 500, tableY + 38);

  race.results.forEach((result, index) => {
    const rowY = tableY + 64 + index * 42;
    if (result.isPlayer) {
      ctx.fillStyle = 'rgba(255, 210, 63, 0.22)';
      ctx.fillRect(tableX + 10, rowY - 26, tableW - 20, 38);
    }
    ctx.fillStyle = index === 0 ? COLORS.accent : COLORS.hudText;
    ctx.font = `800 24px ${FONT_STACK}`;
    ctx.fillText(`${result.position}`, tableX + 30, rowY);
    ctx.fillStyle = result.driver.body;
    ctx.fillRect(tableX + 76, rowY - 17, 22, 15);
    ctx.fillStyle = result.isPlayer ? COLORS.accent : COLORS.hudText;
    ctx.font = `800 23px ${FONT_STACK}`;
    ctx.fillText(result.driver.name, tableX + 110, rowY);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = `700 23px ${FONT_STACK}`;
    ctx.fillText(formatRaceTime(result.totalTime), tableX + 330, rowY);
    ctx.fillStyle = COLORS.good;
    ctx.fillText(formatRaceTime(result.bestLap), tableX + 500, rowY);
  });

  drawButton(ctx, BUTTONS.again, 'RACE AGAIN', hoveredId === 'again', true);
  drawButton(ctx, BUTTONS.title, 'TITLE SCREEN', hoveredId === 'title', false);
}
