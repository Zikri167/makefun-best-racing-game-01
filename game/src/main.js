// AURORA GP — Solstice Circuit: boot, the fixed-timestep loop and the app state machine.
//
// The simulation always advances in exact 1/60-second ticks from an accumulator, so the race
// behaves identically on any display refresh rate. App states are title, playing and paused;
// inside playing, the race module runs its own countdown / racing / finished phases. Player
// control blends keyboard and mouse: held keys win, otherwise a held mouse steers the car
// toward the pointer. Race events (beeps, lap chimes, boost, fanfare) are drained here into
// the audio module, and the accessible status line mirrors lap and position.

import { COLORS, FONT_STACK, PLAYER_PHYSICS, TOTAL_LAPS } from './config.js';
import { buildTrack, angleDifference, pointAtArc } from './track.js';
import { createRace, playerCar, stepRace } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createCamera, drawWorld, screenToWorld, snapCamera, updateCamera } from './render.js';
import { drawHud } from './hud.js';
import { BUTTONS, drawFinishScreen, drawPauseScreen, drawTitleScreen } from './screens.js';
import { seedFromUrl, setupShotScene, shotNameFromUrl } from './shots.js';
import { burstConfetti, stepEffects } from './particles.js';
import { createRng } from './rng.js';

const FIXED_DT = 1 / 60;
const DRIVING_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const seed = seedFromUrl(7);
const shotName = shotNameFromUrl();
const track = buildTrack(seed);
const input = createInput(canvas);
const audio = createAudio();
const camera = createCamera();
const confettiRng = createRng(seed * 977 + 41);

let race = createRace(track, seed);
let appState = 'title'; // title | playing | paused
let frozenShot = false;
let renderTime = 0;
let lastStatusText = '';

function parkCameraOnGrid() {
  const focus = pointAtArc(track, -130, 0);
  snapCamera(camera, focus.x, focus.y);
}

function startRace() {
  race = createRace(track, seed);
  appState = 'playing';
  const player = playerCar(race);
  snapCamera(camera, player.x, player.y);
}

if (shotName) {
  const focus = setupShotScene(race, shotName, seed);
  snapCamera(camera, focus.x, focus.y);
  appState = 'playing';
  frozenShot = true;
  renderTime = 2;
} else {
  parkCameraOnGrid();
}

function playerControl() {
  const keyboard = input.keyboardControl();
  const keyboardActive = DRIVING_CODES.some((code) => input.held.has(code));
  if (keyboardActive || !input.mouse.down || race.phase !== 'racing') return keyboard;
  // Mouse driving: steer toward the pointer, throttle while it is held ahead of the car.
  const player = playerCar(race);
  const target = screenToWorld(camera, input.mouse.x, input.mouse.y);
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  const diff = angleDifference(player.angle, Math.atan2(dy, dx));
  const steer = Math.max(-1, Math.min(1, diff * 2.1));
  const behind = Math.abs(diff) > 2.3;
  return {
    throttle: behind ? 0 : distance > 60 ? 1 : 0.3,
    brake: behind ? 0.7 : 0,
    steer,
    handbrake: false,
  };
}

function drainRaceEvents() {
  for (const event of race.events) {
    if (event === 'beep') audio.countdownBeep(false);
    else if (event === 'go') audio.countdownBeep(true);
    else if (event === 'lap' || event === 'finalLap') audio.lapChime();
    else if (event === 'boost') audio.boostWhoosh();
    else if (event === 'finish') {
      audio.finishFanfare();
      const player = playerCar(race);
      burstConfetti(race.effects, player.x, player.y, confettiRng);
    }
  }
  race.events.length = 0;
}

function handleFlowInput() {
  if (input.wasTapped('KeyM')) audio.toggleMute();
  const clicked = input.clickedButton();

  if (appState === 'title') {
    input.setButtons([BUTTONS.start]);
    if (clicked === 'start' || input.wasTapped('Enter')) {
      audio.unlock();
      startRace();
    }
    return;
  }

  if (appState === 'paused') {
    input.setButtons([BUTTONS.resume, BUTTONS.restart]);
    if (clicked === 'resume' || input.wasTapped('KeyP') || input.wasTapped('Escape') || input.wasTapped('Enter')) {
      appState = 'playing';
    } else if (clicked === 'restart' || input.wasTapped('KeyR')) {
      startRace();
    }
    return;
  }

  // playing
  if (race.phase === 'finished') {
    input.setButtons([BUTTONS.again, BUTTONS.title]);
    if (clicked === 'again' || input.wasTapped('KeyR') || input.wasTapped('Enter')) {
      startRace();
    } else if (clicked === 'title') {
      race = createRace(track, seed);
      appState = 'title';
      parkCameraOnGrid();
    }
    return;
  }
  input.setButtons([]);
  if (input.wasTapped('KeyP') || input.wasTapped('Escape')) appState = 'paused';
}

function updateStatusLine() {
  const player = playerCar(race);
  const text = appState === 'title'
    ? 'AURORA GP title screen. Press Enter to start the race.'
    : `Lap ${Math.min(player.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${player.position} of 8.`;
  if (text !== lastStatusText) {
    lastStatusText = text;
    statusLine.textContent = text;
  }
}

function drawMutedTag() {
  if (!audio.isMuted()) return;
  ctx.fillStyle = COLORS.panel;
  ctx.beginPath();
  ctx.roundRect(18, 134, 92, 30, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = `700 15px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('MUTED', 64, 155);
}

function render() {
  drawWorld(ctx, race, camera, renderTime);
  if (appState === 'title') {
    drawTitleScreen(ctx, race, input.hoveredButton(), renderTime);
  } else if (race.phase === 'finished') {
    drawFinishScreen(ctx, race, input.hoveredButton());
  } else {
    drawHud(ctx, race, renderTime);
    if (appState === 'paused') drawPauseScreen(ctx, input.hoveredButton());
  }
  drawMutedTag();
}

let lastTimestamp = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const frameSeconds = Math.min(0.1, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (frozenShot) {
    render();
    return;
  }

  renderTime += frameSeconds;
  handleFlowInput();

  if (appState === 'playing') {
    accumulator += frameSeconds;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 5) {
      stepRace(race, playerControl(), FIXED_DT);
      stepEffects(race.effects, FIXED_DT);
      accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
    drainRaceEvents();
    updateCamera(camera, race, frameSeconds);
  }

  const player = playerCar(race);
  audio.setEngine(
    Math.abs(player.forwardSpeed) / PLAYER_PHYSICS.maxSpeed,
    player.driftAmount,
    appState === 'playing' && race.phase === 'racing',
  );

  updateStatusLine();
  input.clearTaps();
  render();
}

window.addEventListener('pointerdown', () => audio.unlock());
window.addEventListener('keydown', () => audio.unlock());
requestAnimationFrame(frame);
