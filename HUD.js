import { MiniMap } from './MiniMap.js';

const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Aviation HUD: speed (white from 120 kt), altitude, heading, nearest airport, gear, camera, assist, ground warning. */
export class HUD {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.hidden = true;
    this.el.innerHTML = `
      <div class="hud-tl"><div class="hud-name" data-k="name"></div><div class="hud-sub" data-k="cam"></div></div>
      <div class="hud-tr"><div data-k="apt"></div><div data-k="env"></div><div data-k="assist"></div></div>
      <div class="hud-top" data-k="hdg"></div>
      <div class="hud-bl"><span class="hud-big" data-k="spd">0</span><span class="hud-unit">KT</span><div class="hud-bar"><i data-k="thr"></i></div></div>
      <div class="hud-br"><span class="hud-big" data-k="alt">0</span><span class="hud-unit">FT</span><div data-k="gear"></div></div>
      <div class="hud-warn" data-k="warn"></div>`;
    root.appendChild(this.el);
    this.map = new MiniMap(this.el);
    this.q = {};
    this.el.querySelectorAll('[data-k]').forEach(n => { this.q[n.dataset.k] = n; });
  }

  show(name) { this.q.name.textContent = name; this.el.hidden = false; }
  hide() { this.el.hidden = true; }

  update(fm, camName, aptName, aptDist, envText = '') {
    const q = this.q;
    this.map.update(fm.pos, fm.heading);
    q.cam.textContent = `Camera: ${camName}`;
    q.apt.textContent = `${aptName}  ${Math.round(aptDist).toLocaleString()} m`;
    q.env.textContent = envText;
    q.assist.textContent = fm.assist ? `ASSIST: ${fm.assist.toUpperCase()}` : '';
    q.hdg.textContent = `${String(Math.round(fm.heading) % 360).padStart(3, '0')}\u00b0 ${CARD[Math.round(fm.heading / 45) % 8]}`;
    q.spd.textContent = Math.round(fm.kt);
    q.spd.className = 'hud-big ' + (fm.kt >= 120 ? 'ok' : 'low');
    q.thr.style.width = `${Math.round(fm.throttle * 100)}%`;
    q.alt.textContent = Math.max(0, Math.round(fm.alt * 3.28084)).toLocaleString();
    q.gear.textContent = fm.gearDown ? 'GEAR DOWN' : 'GEAR UP';
    q.gear.className = fm.gearDown ? 'gear-down' : 'gear-up';
    q.warn.textContent = (!fm.onGround && fm.alt < 120 && fm.vs < -12) ? 'PULL UP' : '';
  }
}
