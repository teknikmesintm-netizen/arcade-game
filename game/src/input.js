// input.js — keyboard and mouse. WASD or the arrow keys steer, the mouse
// aims, and the ship fires on its own toward the cursor. One-shot presses
// (start / restart, pause, mute) are queued as bit flags and taken once, so a
// held key never double-fires an action. All keys release on window blur.

export const PRESS_START = 1;
export const PRESS_PAUSE = 2;
export const PRESS_MUTE = 4;

const MOVE_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = 0;
    // Aim point in logical field coordinates (updated from mouse position).
    this.aimX = 640;
    this.aimY = 360;
    // View transform, set by the main loop after every resize.
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (event.code === 'Space' || event.code === 'Enter') {
        this.pressed |= PRESS_START;
        event.preventDefault();
      } else if (event.code === 'KeyP' || event.code === 'Escape') {
        this.pressed |= PRESS_PAUSE;
      } else if (event.code === 'KeyM') {
        this.pressed |= PRESS_MUTE;
      }
      if (MOVE_KEYS.has(event.code)) {
        this.keys.add(event.code);
        event.preventDefault();
      }
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('mousemove', (event) => {
      this.updateAim(event.clientX, event.clientY);
    });
    canvas.addEventListener('mousedown', (event) => {
      this.updateAim(event.clientX, event.clientY);
      this.pressed |= PRESS_START;
    });
  }

  setView(scale, ox, oy) {
    this.scale = scale;
    this.ox = ox;
    this.oy = oy;
  }

  updateAim(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left - this.ox) / this.scale;
    const y = (clientY - rect.top - this.oy) / this.scale;
    this.aimX = Math.max(0, Math.min(1280, x));
    this.aimY = Math.max(0, Math.min(720, y));
  }

  moveX() {
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  moveY() {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    return (down ? 1 : 0) - (up ? 1 : 0);
  }

  aim() {
    return { x: this.aimX, y: this.aimY };
  }

  // Take the queued one-shot presses, clearing the queue.
  takePressed() {
    const flags = this.pressed;
    this.pressed = 0;
    return flags;
  }
}
