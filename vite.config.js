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
    // Three pages: the scene (index.html), the Settings window (settings.html, docs/platform/01 section 11.1) and the
    // dialog "Use live weather" (live-weather.html), which shares the styles of Settings.
    rollupOptions: {
      input: {
        main: join(root, 'index.html'),
        settings: join(root, 'settings.html'),
        liveWeather: join(root, 'live-weather.html'),
      },
    },
  },
  server: { port: 5173, strictPort: true, fs: { allow: [project] } },
});
