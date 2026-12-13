// input.js — keyboard (arrows / WASD), mouse click-to-walk, touch swipe
// and the on-screen pad, all funnelled into the same few callbacks.

const KEY_DIRS = {
  ArrowUp: 'north', KeyW: 'north',
  ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south',
  ArrowLeft: 'west', KeyA: 'west',
};

export class Input {
  constructor({ canvas, pad, onDirection, onCellClick, onAction }) {
    this.held = [];
    this.onDirection = onDirection;
    this.onAction = onAction;

    window.addEventListener('keydown', (event) => {
      const dir = KEY_DIRS[event.code];
      if (dir) {
        event.preventDefault();
        if (!this.held.includes(dir)) this.held.push(dir);
        onDirection(dir);
        return;
      }
      const actions = {
        Enter: 'confirm', Space: 'confirm', KeyH: 'hint', KeyR: 'restart',
        KeyM: 'mute', KeyP: 'pause', Escape: 'pause', KeyN: 'next',
      };
      if (actions[event.code]) {
        if (event.code === 'Space') event.preventDefault();
        onAction(actions[event.code]);
      }
    });
    window.addEventListener('keyup', (event) => {
      const dir = KEY_DIRS[event.code];
      if (dir) this.held = this.held.filter((d) => d !== dir);
    });
    window.addEventListener('blur', () => { this.held = []; });

    // Click (or tap) a cell and the lantern-keeper pathfinds to it.
    let downAt = null;
    canvas.addEventListener('pointerdown', (event) => {
      downAt = { x: event.clientX, y: event.clientY, time: performance.now() };
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!downAt) return;
      const dx = event.clientX - downAt.x;
      const dy = event.clientY - downAt.y;
      const dist = Math.hypot(dx, dy);
      downAt = null;
      if (dist > 36) {
        // A swipe is a step in that direction.
        const dir = Math.abs(dx) > Math.abs(dy)
          ? (dx > 0 ? 'east' : 'west')
          : (dy > 0 ? 'south' : 'north');
        onDirection(dir);
        return;
      }
      const rect = canvas.getBoundingClientRect();
      onCellClick((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    });

    if (pad) {
      pad.querySelectorAll('[data-dir]').forEach((button) => {
        const dir = button.dataset.dir;
        const press = (event) => {
          event.preventDefault();
          if (!this.held.includes(dir)) this.held.push(dir);
          onDirection(dir);
        };
        const release = () => { this.held = this.held.filter((d) => d !== dir); };
        button.addEventListener('pointerdown', press);
        button.addEventListener('pointerup', release);
        button.addEventListener('pointerleave', release);
        button.addEventListener('pointercancel', release);
      });
    }
  }

  // The most recently pressed direction still held, for smooth corridor runs.
  currentDirection() {
    return this.held.length ? this.held[this.held.length - 1] : null;
  }
}
