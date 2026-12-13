/** Chat log (messages fade after 15 s) and a message box that opens with Enter. Text is inserted as plain text, never HTML. */
export class Chat {
  constructor(root, onSend) {
    this.onSend = onSend;
    this.el = document.createElement('div');
    this.el.className = 'chat';
    this.log = document.createElement('div');
    this.log.className = 'chat-log';
    this.input = document.createElement('input');
    this.input.maxLength = 120;
    this.input.placeholder = 'Message. Enter to send, Esc to cancel';
    this.el.append(this.log, this.input);
    root.appendChild(this.el);
    this.input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { const t = this.input.value.trim(); if (t) this.onSend(t); this.close(); }
      else if (e.key === 'Escape') this.close();
      e.stopPropagation();   // typing must not fly the aircraft
    });
  }

  open() { this.el.classList.add('typing'); this.input.focus(); }
  close() { this.input.value = ''; this.input.blur(); this.el.classList.remove('typing'); }

  add(name, text) {
    const row = document.createElement('div'), b = document.createElement('b');
    b.textContent = `${name}: `;
    row.append(b, document.createTextNode(text));
    this.log.append(row);
    while (this.log.children.length > 8) this.log.firstChild.remove();
    setTimeout(() => row.remove(), 15000);
  }

  dispose() { this.el.remove(); }
}
