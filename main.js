import './ui/styles.css';
import { Engine } from './core/Engine.js';
import { MenuScene } from './core/MenuScene.js';
import { Game } from './core/Game.js';
import { Settings } from './core/Settings.js';
import { Menu } from './ui/Menu.js';
import { AircraftSelect } from './ui/AircraftSelect.js';
import { MultiplayerPanel } from './ui/MultiplayerPanel.js';
import { SettingsPanel } from './ui/SettingsPanel.js';
import { PausePanel } from './ui/PausePanel.js';
import { AudioSystem } from './audio/AudioSystem.js';
import { Network } from './multiplayer/Network.js';

const ui = document.getElementById('ui');
const engine = new Engine(document.getElementById('scene'));
const scene = new MenuScene(engine);
const audio = new AudioSystem();
const net = new Network();
const settings = new Settings();
engine.start();
requestAnimationFrame(() => document.getElementById('loader')?.classList.add('done'));

let pilot = '';
let mode = 'solo';       // 'solo' or 'mp'
let aircraft = '';
let silent = false;      // no sounds while the aircraft screen opens
let returnTo = () => {}; // where Settings goes back to (main menu or pause menu)

// Browsers only allow sound after a user gesture.
window.addEventListener('keydown', () => audio.init(), { once: true });
const live = 'button:not([aria-disabled="true"]):not(:disabled)';
ui.addEventListener('click', e => { audio.init(); if (e.target.closest(live)) audio.click(); });
ui.addEventListener('pointerover', e => { const b = e.target.closest(live); if (b && !b.contains(e.relatedTarget)) audio.hover(); });

const game = new Game(engine, scene, ui, { audio, onPause: () => pause() });
engine.add((dt, t) => (game.active ? game.update(dt, t) : scene.update(dt, t)));

// Settings: graphics preset, render distance, volume and sensitivities all apply live.
settings.onChange((v, key) => {
  if (key === null || key === 'quality') engine.setQuality(v.quality);
  audio.setVolume(v.volume);
  game.applySettings(v, engine.quality);
});

function pause() {
  if (game.paused) return;
  game.paused = true;
  if (!game.net) audio.setPaused(true);
  audio.blip(440, 0.08, 'sine', 0.1);
  pausePanel.open(!!game.net);
}
function resume() {
  pausePanel.close();
  game.paused = false;
  audio.setPaused(false);
}
function exitToMenu() {
  pausePanel.close();
  game.paused = false;
  audio.setPaused(false);
  game.stop();
  scene.setShowcase(false);
  scene.setGear(false);
  menu.setVisible(true);
  menu.show('main');
}
window.addEventListener('blur', () => { if (game.active && !game.net) pause(); });   // alt-tab pauses offline flights

function leaveSelect() {
  select.close();
  scene.setShowcase(false);
  scene.setGear(false);
}

const settingsPanel = new SettingsPanel(ui, settings, { onBack() { settingsPanel.close(); returnTo(); } });

const pausePanel = new PausePanel(ui, {
  onResume: resume,
  onSettings() { pausePanel.close(); returnTo = () => pausePanel.open(!!game.net); settingsPanel.open(); },
  onExit: exitToMenu,
});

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
  onSettings() {
    menu.setVisible(false);
    returnTo = () => { menu.setVisible(true); menu.show('main'); };
    settingsPanel.open();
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
