import { defineConfig } from 'vite';

// base './' lets the built site run from a GitHub Pages sub-path (user.github.io/FreeFlight3D/).
export default defineConfig({ base: './', build: { target: 'es2020', chunkSizeWarningLimit: 900 } });
