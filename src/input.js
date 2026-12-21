/**
 * @fileoverview The player's controls, from the keyboard or on-screen touch
 * buttons. Touch play accelerates on its own, since a thumb can't hold gas
 * and steer and drift at once.
 */

const held = new Set();
const pressed = new Set();
let touchMode = false;

const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'drift', KeyF: 'hype', KeyQ: 'hype', ShiftLeft: 'item', ShiftRight: 'item', KeyE: 'item', KeyX: 'item',
  KeyR: 'respawn', Escape: 'pause', KeyP: 'pause', Enter: 'confirm',
};

/** Starts listening to the keyboard and the touch buttons in the page. */
export function initInput() {
  window.addEventListener('keydown', (e) => {
    const action = KEYS[e.code];
    if (!action) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (!held.has(action)) pressed.add(action);
    held.add(action);
  });
  window.addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  window.addEventListener('blur', () => held.clear());

  for (const button of document.querySelectorAll('[data-touch]')) {
    const action = button.dataset.touch;
    const down = (e) => {
      e.preventDefault();
      touchMode = true;
      if (!held.has(action)) pressed.add(action);
      held.add(action);
      button.classList.add('down');
    };
    const up = (e) => {
      e.preventDefault();
      held.delete(action);
      button.classList.remove('down');
    };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('pointerleave', up);
  }
}

/** @return {boolean} Whether a touch screen is the likely controller. */
export function prefersTouch() {
  return window.matchMedia('(pointer: coarse)').matches;
}

/**
 * The driving controls this frame.
 * @return {{throttle: number, steer: number, drift: boolean, hype: boolean, freestyle: boolean,
 *     dirs: !Array<string>}}
 */
export function readControls() {
  let throttle = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
  if (touchMode && !held.has('down')) throttle = 1;
  return {
    throttle,
    steer: (held.has('left') ? 1 : 0) - (held.has('right') ? 1 : 0),
    // Enter, the menus' confirm key, is the drift and trick button too.
    drift: held.has('drift') || held.has('confirm'),
    hype: held.has('hype'),
    // Touch steering can't tap out combos, so any trick press in hype mode makes a signature trick.
    freestyle: touchMode,
    // The arrow keys themselves, for combos: up and down cancel out in the throttle.
    dirs: ['up', 'down', 'left', 'right'].filter((d) => held.has(d)).map((d) => d[0].toUpperCase()),
  };
}

/**
 * Whether an action was pressed since the last call for it.
 * @param {string} action
 * @return {boolean}
 */
export function consume(action) {
  const was = pressed.has(action);
  pressed.delete(action);
  return was;
}

/** Forgets presses made while they couldn't be acted on. */
export function clearPresses() {
  pressed.clear();
}
