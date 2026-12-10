// Keyboard input for a turn-based roguelike. Movement keys are held (one step per press,
// never auto-repeat: each keydown is one turn); one-shot presses (confirm, pause, get,
// herb, encounter choices) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GET = 4;
export const ACTION_HERB = 8;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
};
const CONFIRM = new Set(['Space', 'Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const WAIT = new Set(['Period', 'NumpadDecimal']);

export function createInput() {
  let queuedMove = null;
  let actions = 0;
  let choice = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) { event.preventDefault(); return; }
    if (MOVES[event.code]) {
      queuedMove = MOVES[event.code];
    } else if (CONFIRM.has(event.code)) {
      actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyG') {
      actions |= ACTION_GET;
    } else if (event.code === 'KeyE') {
      actions |= ACTION_HERB;
    } else if (WAIT.has(event.code)) {
      queuedMove = [0, 0];
    } else if (/^Digit[1-5]$/.test(event.code)) {
      choice = Number(event.code.slice(5));
    } else if (/^Numpad[1-5]$/.test(event.code)) {
      choice = Number(event.code.slice(6));
    } else return;
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    queuedMove = null;
  });

  return {
    /** The next queued step, or null. One keydown is exactly one turn. */
    takeMove() {
      const move = queuedMove;
      queuedMove = null;
      return move;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last encounter choice key (1-5) pressed, or 0. */
    takeChoice() {
      const c = choice;
      choice = 0;
      return c;
    },
  };
}
