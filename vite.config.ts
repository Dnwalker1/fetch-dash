import { build, defineConfig, type Plugin } from 'vite';

// The phone app (mobile/) opens the game from files on the device (file://).
// Browsers won't run module scripts from file://, so `vite build --mode app`
// makes one classic script and loads it with `defer` instead.
const classicScript = (): Plugin => ({
  name: 'fetch-dash-classic-script',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => html.replace(/<script type="module" crossorigin/g, '<script defer'),
  },
});

// The 3D runner as a second classic script for the phone app, loaded only when a 3D run starts
// (src/three3d/load.ts). Inside the main script it would run, and download the 3D models, at every launch.
const runner3d = (): Plugin => ({
  name: 'fetch-dash-3d-script',
  apply: 'build',
  closeBundle: async () => {
    await build({
      configFile: false,
      mode: 'app',
      base: './',
      build: {
        outDir: 'dist-app',
        emptyOutDir: false,
        copyPublicDir: false,
        chunkSizeWarningLimit: 1800,
        lib: { entry: 'src/three3d/runner.ts', formats: ['iife'], name: 'FetchDash3D', fileName: () => 'assets/three3d.js' },
      },
    });
  },
});

// Relative base so the built game works from any page path,
// e.g. a Fetch Dash page on goodwookie.com.
export default defineConfig(({ mode }) => ({
  base: './',
  // Phaser itself is ~1.5 MB minified, and the game's code adds the rest;
  // that's expected for a game engine.
  build:
    mode === 'app'
      ? {
          chunkSizeWarningLimit: 1800,
          outDir: 'dist-app',
          modulePreload: false,
          rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
        }
      : {
          chunkSizeWarningLimit: 1800,
          // 3d.html: the 3D test slice (src/three3d/), web build only
          rollupOptions: { input: { main: 'index.html', three3d: '3d.html' } },
        },
  plugins: mode === 'app' ? [classicScript(), runner3d()] : [],
}));
