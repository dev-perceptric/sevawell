import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { sitemap, writeBlog } from './posts/build.mjs';

export default defineConfig({
  plugins: [
    react(), tailwindcss(),
    { name: 'sitemap', generateBundle() { this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap() }); } },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The server's content policy blocks inline scripts and data: fonts.
  build: {
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: { input: ['index.html', 'studio/index.html', 'design/index.html', 'book/index.html', 'privacy/index.html', 'terms/index.html', '404.html', ...writeBlog()] },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:8000' }, fs: { allow: ['..'] } },
});
