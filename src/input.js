/**
 * @fileoverview The player's controls, from the keyboard, a gamepad or the
 * screen. Touch play accelerates on its own, since a thumb can't hold gas
 * and steer and drift at once, and steers with a pad a thumb slides across.
 */

const held = new Set();
const pressed = new Set();
/** Whether the screen is the controller, which starts as a guess and follows whatever was used last. */
let touchMode = false;

const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'drift', KeyF: 'hype', KeyQ: 'hype', ShiftLeft: 'item', ShiftRight: 'item', KeyE: 'item', KeyX: 'item',
  Escape: 'pause', KeyP: 'pause', Enter: 'confirm', KeyR: 'reset', KeyM: 'mute',
};

/** Keys that change the song instead of what they usually do, while the soundtrack is what's playing. */
const SONG_KEYS = {KeyQ: 'lastsong', KeyE: 'nextsong'};
/**
 * What keys do in a Mudd Ball match, laid out as players of car soccer expect,
 * with X and C for anyone whose trackpad makes two mouse buttons awkward.
 */
const PLAY_KEYS = {...SONG_KEYS, Space: 'camera', KeyF: 'camera', ShiftLeft: 'slide', ShiftRight: 'slide', KeyX: 'boost',
  KeyC: 'jump'};
/** And the mouse's buttons there, by number: left and right. */
const PLAY_CLICKS = {0: 'boost', 2: 'jump'};
/** The keys above in force now, over the usual ones. */
let layout = {};

/**
 * Sets which keys are in force.
 * @param {boolean} match Whether a Mudd Ball match is being played.
 * @param {boolean} songs Whether the soundtrack is what's playing.
 */
export function setLayout(match, songs) {
  layout = match ? PLAY_KEYS : songs ? SONG_KEYS : {};
}

/**
 * The steering pad: how far from its middle, in pixels, a thumb must be to
 * steer at all and to steer fully, the least it steers once it does, and
 * how far up or down a slide must go to count as pressing that way in the air.
 */
const PAD = {dead: 5, full: 44, least: 0.45, lift: 34};
/** The thumb on the steering pad: its pointer, and where it is relative to the pad's middle and where it landed. */
let thumb = null;

/** Gamepad buttons, in the standard layout, and the actions they do; A is both gas and confirm. */
const BUTTONS = {0: ['up', 'confirm', 'jump'], 1: ['item'], 2: ['down', 'slide'], 3: ['hype'], 4: ['drift'], 5: ['drift'],
  6: ['down', 'brake'], 7: ['up', 'gas'], 8: ['reset'], 9: ['pause'], 11: ['nextsong'], 12: ['up'], 13: ['down'], 14: ['left'], 15: ['right']};
/** How far a stick must be pushed to count. */
const STICK = 0.25;
/** What the gamepad holds down, and how far it steers, 1 for left. */
const pad = {held: new Set(), steer: 0};

/**
 * Switches between touch and other controls.
 * @param {boolean} on
 */
function setTouch(on) {
  touchMode = on;
  document.body.classList.toggle('touch', on);
}

/** Notes an action going down. */
function press(action) {
  if (!held.has(action)) pressed.add(action);
  held.add(action);
}

/**
 * Keeps quick taps and two thumbs from zooming the page. Safari on iPhones
 * ignores the viewport tag's user-scalable and doesn't always honor
 * touch-action, so the touches themselves are canceled; pointer events still
 * fire. A page that's zoomed anyway can still be pinched back out.
 */
function stopZoom() {
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
  const cancel = (e) => e.cancelable && e.preventDefault();
  const listen = (type, listener) => document.addEventListener(type, listener, {passive: false});
  listen('gesturestart', (e) => zoomed() || cancel(e));
  listen('touchstart', (e) => {
    if (e.target.closest('.touch-controls') || (e.target.id === 'scene' && !zoomed())) cancel(e);
  });
  listen('touchmove', (e) => {
    if (e.touches.length > 1 && !zoomed()) cancel(e);
  });
  listen('touchend', (e) => {
    if (!e.target.closest('.title-screen') || e.touches.length || zoomed()) return;
    // Canceling the tap cancels its click too, which is what the title screen listens for.
    cancel(e);
    if (e.defaultPrevented) e.target.click();
  });
}

/** Starts listening to the keyboard and the touch controls in the page. */
export function initInput() {
  setTouch(prefersTouch());
  stopZoom();
  window.addEventListener('keydown', (e) => {
    const action = layout[e.code] || KEYS[e.code];
    // Browser shortcuts, such as reload, aren't for the game.
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (touchMode) setTouch(false);
    press(action);
  });
  window.addEventListener('keyup', (e) => {
    held.delete(KEYS[e.code]);
    // Whichever it meant when it went down.
    held.delete(PLAY_KEYS[e.code]);
  });
  // Mouse events rather than pointer events, which report only the first of two buttons held.
  window.addEventListener('mousedown', (e) => {
    const action = PLAY_CLICKS[e.button];
    if (layout !== PLAY_KEYS || touchMode || !action || e.target.closest('button, a')) return;
    e.preventDefault();
    press(action);
  });
  window.addEventListener('mouseup', (e) => held.delete(PLAY_CLICKS[e.button]));
  window.addEventListener('blur', releaseAll);
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !touchMode) setTouch(true);
  }, {capture: true});
  // A long press on a control, or a right click to jump, must not open the browser's menu.
  window.addEventListener('contextmenu', (e) => (layout === PLAY_KEYS || e.target.closest('.touch-controls')) && e.preventDefault());

  for (const button of document.querySelectorAll('[data-touch]')) {
    const action = button.dataset.touch;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      press(action);
      button.classList.add('down');
    });
    const up = (e) => {
      e.preventDefault();
      held.delete(action);
      button.classList.remove('down');
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, up);
  }

  const steering = document.querySelector('[data-steer]');
  const follow = (e) => {
    const box = steering.getBoundingClientRect();
    thumb.x = e.clientX - (box.left + box.width / 2);
    thumb.y = e.clientY - thumb.top;
    steering.dataset.steer = Math.abs(thumb.x) < PAD.dead ? '' : thumb.x < 0 ? 'left' : 'right';
  };
  steering.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // Held even as the thumb slides off the pad's edge.
    steering.setPointerCapture(e.pointerId);
    thumb = {id: e.pointerId, top: e.clientY, x: 0, y: 0};
    follow(e);
  });
  steering.addEventListener('pointermove', (e) => thumb?.id === e.pointerId && follow(e));
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    steering.addEventListener(type, (e) => {
      if (thumb?.id !== e.pointerId) return;
      thumb = null;
      steering.dataset.steer = '';
    });
  }
}

/** Lets go of everything, as when the page loses focus and won't hear the release. */
export function releaseAll() {
  held.clear();
  pad.held.clear();
  thumb = null;
  for (const el of document.querySelectorAll('[data-touch].down')) el.classList.remove('down');
}

/** @return {boolean} Whether a touch screen is the likely controller. */
export function prefersTouch() {
  return window.matchMedia('(pointer: coarse)').matches;
}

/** @return {boolean} Whether the player is on the touch controls. */
export function onTouch() {
  return touchMode;
}

/** Reads the first gamepad connected; call once a frame. */
export function pollGamepad() {
  const gamepad = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
  if (!gamepad) return;
  const now = new Set();
  gamepad.buttons.forEach((b, i) => {
    if (b.pressed) for (const action of BUTTONS[i] || []) now.add(action);
  });
  const [x, y] = gamepad.axes;
  pad.steer = Math.abs(x) > STICK ? -x : 0;
  if (x < -0.5) now.add('left');
  if (x > 0.5) now.add('right');
  if (y < -0.6) now.add('stickup');
  if (y > 0.6) now.add('stickdown');
  for (const action of now) {
    if (pad.held.has(action)) continue;
    if (touchMode) setTouch(false);
    // On the menus the stick moves the highlight; driving, it only steers and picks tricks.
    pressed.add(action.replace('stick', ''));
  }
  pad.held = now;
}

/** @return {number} How far the thumb on the pad steers, 1 for left. */
function thumbSteer() {
  if (!thumb || Math.abs(thumb.x) < PAD.dead) return 0;
  const far = Math.min(1, (Math.abs(thumb.x) - PAD.dead) / (PAD.full - PAD.dead));
  return -Math.sign(thumb.x) * (PAD.least + (1 - PAD.least) * far);
}

/**
 * The driving controls this frame.
 * @param {boolean=} airborne Whether the kart is up off a jump, where sliding a thumb up or down picks tricks.
 * @return {{throttle: number, steer: number, drift: boolean, hype: boolean, freestyle: boolean,
 *     dirs: !Array<string>}}
 */
export function readControls(airborne = false) {
  const on = (action) => held.has(action) || pad.held.has(action);
  const up = on('up') || (airborne && (pad.held.has('stickup') || thumb?.y < -PAD.lift));
  const down = on('down') || (airborne && (pad.held.has('stickdown') || thumb?.y > PAD.lift));
  const steer = (on('left') && !pad.steer ? 1 : 0) - (on('right') && !pad.steer ? 1 : 0) + pad.steer + thumbSteer();
  return {
    throttle: down ? (on('up') ? 0 : -1) : up || touchMode ? 1 : 0,
    steer: Math.max(-1, Math.min(1, steer)),
    // Enter, the menus' confirm key, is the drift and trick button too.
    drift: on('drift') || held.has('confirm'),
    hype: on('hype'),
    // Thumbs can't tap out combos reliably, so any trick press in hype mode makes a signature trick.
    freestyle: touchMode,
    // The directions themselves, for combos: up and down cancel out in the throttle.
    dirs: [up && 'U', down && 'D', steer > 0.3 && 'L', steer < -0.3 && 'R'].filter(Boolean),
  };
}

/**
 * The controls this frame in Mudd Ball. The stick is as it's pushed: up is
 * the gas on the ground, and turns the nose down in the air.
 * @return {{throttle: number, steer: number, stick: number, roll: number, jump: boolean, boost: boolean, drift: boolean}}
 *     Stick is 1 pushed up and -1 pulled down; roll is 1 to roll right.
 */
export function readPlay() {
  const on = (action) => held.has(action) || pad.held.has(action);
  const {steer} = readControls();
  const gas = held.has('up') || pad.held.has('gas');
  const brake = held.has('down') || pad.held.has('brake');
  const lifted = (held.has('up') || pad.held.has('stickup') || thumb?.y < -PAD.lift ? 1 : 0) -
      (held.has('down') || pad.held.has('stickdown') || thumb?.y > PAD.lift ? 1 : 0);
  return {
    throttle: brake ? -1 : gas || touchMode ? 1 : 0,
    steer,
    stick: lifted,
    jump: on('jump'),
    roll: (held.has('nextsong') ? 1 : 0) - (held.has('lastsong') ? 1 : 0),
    boost: held.has('boost') || on('item'),
    drift: on('slide') || pad.held.has('drift'),
  };
}

/** @return {boolean} Whether the player is on the gas for a rocket start; on touch, which has no gas, on Drift. */
export function onGas() {
  return touchMode ? held.has('drift') : held.has('up') || pad.held.has('up');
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
