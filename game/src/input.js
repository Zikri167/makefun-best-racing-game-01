// AURORA GP — player input: keyboard driving, mouse steering, and clickable buttons.
//
// Driving keys: W / ArrowUp throttle, S / ArrowDown brake and reverse, A D / ArrowLeft
// ArrowRight steer, Space or Shift handbrake. Flow keys: Enter start, P pause, R restart,
// M mute. Holding the mouse steers the car toward the pointer (and feeds gentle throttle),
// so the whole race can be driven with the mouse alone. Buttons are plain rectangles the
// screens register each frame; a click inside one reports its id back to the main loop.

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight',
  'Enter', 'KeyP', 'KeyR', 'KeyM', 'Escape',
]);

export function createInput(canvas) {
  const held = new Set();
  const tapped = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false };
  let buttons = [];

  function toCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) tapped.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
    mouse.down = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const point = toCanvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = toCanvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  return {
    held,
    mouse,
    /** True once per physical press; the tap is consumed by reading it. */
    wasTapped(code) {
      if (!tapped.has(code)) return false;
      tapped.delete(code);
      return true;
    },
    clearTaps() {
      tapped.clear();
      mouse.clicked = false;
    },
    /** Screens call this every frame with the buttons currently on show. */
    setButtons(next) {
      buttons = next;
    },
    /** The id of the button clicked this frame, or null. Consumes the click. */
    clickedButton() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      for (const button of buttons) {
        if (mouse.x >= button.x && mouse.x <= button.x + button.w && mouse.y >= button.y && mouse.y <= button.y + button.h) {
          return button.id;
        }
      }
      return null;
    },
    hoveredButton() {
      for (const button of buttons) {
        if (mouse.x >= button.x && mouse.x <= button.x + button.w && mouse.y >= button.y && mouse.y <= button.y + button.h) {
          return button.id;
        }
      }
      return null;
    },
    /** Raw keyboard driving demand, before mouse steering is blended in. */
    keyboardControl() {
      const throttle = held.has('KeyW') || held.has('ArrowUp') ? 1 : 0;
      const brake = held.has('KeyS') || held.has('ArrowDown') ? 1 : 0;
      let steer = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) steer -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) steer += 1;
      const handbrake = held.has('Space') || held.has('ShiftLeft') || held.has('ShiftRight');
      return { throttle, brake, steer, handbrake };
    },
  };
}
