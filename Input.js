const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

/** Keyboard state: held keys, plus one-shot presses that consume() reads once. */
export class Input {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.kd = e => {
      if (e.target?.tagName === 'INPUT') return;   // typing in chat
      if (BLOCK.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressed.add(e.code);
      this.down.add(e.code);
    };
    this.ku = e => this.down.delete(e.code);
    this.mouse = { left: false, right: false, dx: 0, dy: 0 };
    this.blur = () => { this.down.clear(); this.mouse.left = this.mouse.right = false; };
    this.pd = e => { if (e.target.closest?.('button, input')) return; if (e.button === 0) this.mouse.left = true; if (e.button === 2) this.mouse.right = true; };
    this.pu = e => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; };
    this.pm = e => { if (this.mouse.left || this.mouse.right) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; } };
    this.cm = e => e.preventDefault();
  }
  attach() {
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
    window.addEventListener('pointerdown', this.pd);
    window.addEventListener('pointerup', this.pu);
    window.addEventListener('pointermove', this.pm);
    window.addEventListener('contextmenu', this.cm);
  }
  detach() {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
    window.removeEventListener('pointerdown', this.pd);
    window.removeEventListener('pointerup', this.pu);
    window.removeEventListener('pointermove', this.pm);
    window.removeEventListener('contextmenu', this.cm);
    this.down.clear(); this.pressed.clear();
  }
  /** Mouse movement since the last call. */
  takeMouse() { const d = { dx: this.mouse.dx, dy: this.mouse.dy }; this.mouse.dx = this.mouse.dy = 0; return d; }
  held(...codes) { return codes.some(c => this.down.has(c)); }
  consume(code) { return this.pressed.delete(code); }
  endFrame() { this.pressed.clear(); }
}
