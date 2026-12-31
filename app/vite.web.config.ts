/**
 * The same interface, built for a web page: app.sevawell.com. There is no Electron there, so
 * web/bridge.js stands in for the main process and serves a sample workspace. Built into
 * renderer/dist-web, which web/Dockerfile copies beside the website.
 */
import { build as bundle, type Plugin as BundlePlugin } from 'esbuild';
import { builtinModules } from 'node:module';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const BRIDGE = 'virtual:web-bridge';
const builtins = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));

/** preload.js and the mock main process are CommonJS for Node. This makes them run in a page. */
const forBrowser: BundlePlugin = {
  name: 'for-browser',
  setup(b) {
    b.onResolve({ filter: /^electron$/ }, () => ({ path: path.resolve(__dirname, 'web/electron.js') }));
    b.onResolve({ filter: /.*/ }, ({ path: name }) => (builtins.has(name) ? { path: name, namespace: 'node-stub' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'node-stub' }, () => ({ contents: 'module.exports = new Proxy({}, { get: (_, k) => (k === "__esModule" ? false : () => "") });' }));
  },
};

const webBridge: Plugin = {
  name: 'web-bridge',
  resolveId: (id) => (id === BRIDGE ? `\0${BRIDGE}` : null),
  async load(id) {
    if (id !== `\0${BRIDGE}`) return null;
    const result = await bundle({
      entryPoints: [path.resolve(__dirname, 'web/start.js')],
      bundle: true, write: false, format: 'esm', platform: 'browser', plugins: [forBrowser], absWorkingDir: __dirname,
      define: {
        'process.env': JSON.stringify({ STENOAI_E2E: '1', STENOAI_E2E_MOCK_PARAKEET_INSTALLED: '1' }),
        'process.platform': '"linux"',
        'process.argv': '[]',
        global: 'globalThis',
      },
    });
    return result.outputFiles[0]!.text;
  },
};

export default defineConfig({
  root: 'renderer',
  base: '/',
  mode: 'web',
  publicDir: path.resolve(__dirname, 'web/public'),
  plugins: [webBridge, react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'renderer/src') } },
  build: {
    outDir: 'dist-web',
    // Not /app/…: the server sends every /app/ address to the app's own domain.
    assetsDir: 'app-assets',
    emptyOutDir: true,
    // The server's content policy blocks data: fonts.
    assetsInlineLimit: 0,
    rollupOptions: { input: path.resolve(__dirname, 'renderer/app/index.html') },
  },
});
