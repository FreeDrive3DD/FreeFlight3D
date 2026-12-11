import './ui/styles.css';
import { Engine } from './core/Engine.js';
import { MenuScene } from './core/MenuScene.js';
import { Game } from './core/Game.js';
import { Menu } from './ui/Menu.js';
import { AircraftSelect } from './ui/AircraftSelect.js';

const ui = document.getElementById('ui');
const engine = new Engine(document.getElementById('scene'));
const scene = new MenuScene(engine);
engine.start();
requestAnimationFrame(() => document.getElementById('loader')?.classList.add('done'));

let pilot = '';

const game = new Game(engine, scene, ui, {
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
  onStart(name) {
    pilot = name;
    menu.setVisible(false);
    scene.setShowcase(true);
    select.open();
  },
});

const select = new AircraftSelect(ui, {
  onPreview: id => scene.showAircraft(id),
  onGear: down => scene.setGear(down),
  onBack() { leaveSelect(); menu.setVisible(true); menu.show('name'); },
  onSelect(id) {
    leaveSelect();
    game.start({ aircraftId: id, name: pilot });
  },
});
