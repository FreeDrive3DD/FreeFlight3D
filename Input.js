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
    this.blur = () => this.down.clear();
  }
  attach() {
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
  }
  detach() {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
    this.down.clear(); this.pressed.clear();
  }
  held(...codes) { return codes.some(c => this.down.has(c)); }
  consume(code) { return this.pressed.delete(code); }
  endFrame() { this.pressed.clear(); }
}
