import './ui/styles.css';
import { Engine } from './core/Engine.js';
import { MenuScene } from './core/MenuScene.js';
import { Game } from './core/Game.js';
import { Menu } from './ui/Menu.js';
import { AircraftSelect } from './ui/AircraftSelect.js';
import { MultiplayerPanel } from './ui/MultiplayerPanel.js';
import { AudioSystem } from './audio/AudioSystem.js';
import { Network } from './multiplayer/Network.js';

const ui = document.getElementById('ui');
const engine = new Engine(document.getElementById('scene'));
const scene = new MenuScene(engine);
const audio = new AudioSystem();
const net = new Network();
engine.start();
requestAnimationFrame(() => document.getElementById('loader')?.classList.add('done'));

let pilot = '';
let mode = 'solo';    // 'solo' or 'mp'
let aircraft = '';
let silent = false;   // no sounds while the aircraft screen opens

// Browsers only allow sound after a user gesture.
window.addEventListener('keydown', () => audio.init(), { once: true });
const live = 'button:not([aria-disabled="true"]):not(:disabled)';
ui.addEventListener('click', e => { audio.init(); if (e.target.closest(live)) audio.click(); });
ui.addEventListener('pointerover', e => { const b = e.target.closest(live); if (b && !b.contains(e.relatedTarget)) audio.hover(); });

const game = new Game(engine, scene, ui, {
  audio,
  onExit() {
    game.stop();
    scene.setShowcase(false);
    scene.setGear(false);
    menu.setVisible(true);
    menu.show('main');
  },
});
engine.add((dt, t) => (game.active ? game.update(dt, t) : scene.update(dt, t)));

function leaveSelect() {
  select.close();
  scene.setShowcase(false);
  scene.setGear(false);
}

const menu = new Menu(ui, {
  onStart(name, m) {
    pilot = name;
    mode = m;
    menu.setVisible(false);
    scene.setShowcase(true);
    silent = true;
    select.open();
    silent = false;
  },
});

const select = new AircraftSelect(ui, {
  onPreview: id => { scene.showAircraft(id); if (!silent) audio.switchAircraft(); },
  onGear: down => { scene.setGear(down); if (!silent) audio.gear(); },
  onBack() { leaveSelect(); menu.setVisible(true); menu.show('name'); },
  onSelect(id) {
    audio.launch();
    leaveSelect();
    aircraft = id;
    if (mode === 'mp') mp.open(pilot, id);
    else game.start({ aircraftId: id, name: pilot });
  },
});

const mp = new MultiplayerPanel(ui, {
  net,
  onBack() { menu.setVisible(true); menu.show('main'); },
  onJoin(session) { game.start({ aircraftId: aircraft, name: pilot, net, session }); },
});
