export const GAME_NAME = 'FreeFlight3D';
export const TAGLINE = 'The sky is yours.';

export const NAME_RULES = { min: 2, max: 16, pattern: /^[A-Za-z0-9 _-]+$/ };
export const STORAGE_KEYS = { pilotName: 'ff3d.pilotName', volume: 'ff3d.volume', server: 'ff3d.server', settings: 'ff3d.settings' };

// Applied by core/Engine.js. Stage 9 will expose these in Settings.
export const QUALITY_PRESETS = {
  // pixelRatio: sharpness, bloom: glow, water: sea reflections, detail: terrain resolution,
  // decorRing: how far out trees and buildings appear (in chunks), radius: default render distance, density: rain and snow, cloudScale: cloud count
  low:    { shadow: 0, clouds: 'sprites', steps: 0, pixelRatio: 1,    bloom: false, water: false, detail: 0.5,  decorRing: 1, radius: 2, density: 0.4, cloudScale: 0.5 },
  medium: { shadow: 1024, clouds: 'sprites', steps: 0, pixelRatio: 1.25, bloom: true,  water: true,  detail: 0.75, decorRing: 2, radius: 3, density: 0.7, cloudScale: 0.75 },
  high:   { shadow: 2048, clouds: 'volume', steps: 14, pixelRatio: 1.5,  bloom: true,  water: true,  detail: 1,    decorRing: 3, radius: 4, density: 1,   cloudScale: 1 },
  ultra:  { shadow: 4096, clouds: 'volume', steps: 22, pixelRatio: 2,    bloom: true,  water: true,  detail: 1.5,  decorRing: 4, radius: 6, density: 1,   cloudScale: 1.25 },
};
export const DEFAULT_QUALITY = 'high';

// Five airports, one per land biome. elev = runway height in metres, rot = runway heading offset in radians.
export const AIRPORTS = [
  { name: 'Home Airfield', x: 0, z: 0, elev: 40, rot: 0 },
  { name: 'Redrock Strip', x: 15500, z: -5000, elev: 70, rot: 0.6 },
  { name: 'Northgate Alpine', x: 2000, z: -22000, elev: 260, rot: 1.2 },
  { name: 'Pinewood Field', x: -14000, z: -9000, elev: 110, rot: 2.1 },
  { name: 'Metro International', x: 12000, z: 12000, elev: 24, rot: 0.3 },
];

// Optional default multiplayer server (set VITE_SERVER_URL when building). Players can also type an address in the game.
export const SERVER_URL = import.meta.env?.VITE_SERVER_URL ?? '';
