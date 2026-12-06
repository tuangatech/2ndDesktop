import { defineConfig } from 'vite';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('./app/page', import.meta.url));

// The Content-Security-Policy in index.html allows the dev server's WebSocket only while developing.
const csp = {
  name: 'desktop2-csp',
  transformIndexHtml(html, ctx) {
    const connect = ctx.server ? "'self' ws://localhost:5173 http://localhost:5173" : "'self'";
    return html.replace('__CONNECT_SRC__', connect);
  },
};

export default defineConfig({
  root,
  base: './',
  plugins: [csp],
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    target: 'esnext',
    // Two pages: the scene (index.html) and the Settings window (settings.html, docs/platform/01 section 11.1).
    rollupOptions: {
      input: {
        main: join(root, 'index.html'),
        settings: join(root, 'settings.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true, fs: { allow: [project] } },
});
