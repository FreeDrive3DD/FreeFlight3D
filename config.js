export const GAME_NAME = 'FreeFlight3D';
export const TAGLINE = 'The sky is yours.';

export const NAME_RULES = { min: 2, max: 16, pattern: /^[A-Za-z0-9 _-]+$/ };
export const STORAGE_KEYS = { pilotName: 'ff3d.pilotName' };

// Applied by core/Engine.js. Stage 9 will expose these in Settings.
export const QUALITY_PRESETS = {
  low:    { pixelRatio: 1,    bloom: false },
  medium: { pixelRatio: 1.25, bloom: true },
  high:   { pixelRatio: 1.5,  bloom: true },
  ultra:  { pixelRatio: 2,    bloom: true },
};
export const DEFAULT_QUALITY = 'high';

// Stage 4 replaces this with five airports spread across the world.
export const AIRPORTS = [{ name: 'Home Airfield', x: 0, z: 0 }];
