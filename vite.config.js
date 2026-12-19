import { defineConfig } from 'vite';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pagePolicy } from './app/main/page-policy.js';

const project = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('./app/page', import.meta.url));

// The Content-Security-Policy of the scene's page (app/main/page-policy.js). The built page gets it as a response header of
// the `scene://` protocol (app/main/scene-protocol.js), so the built index.html has no meta tag for it; the dev server sends
// no header, so a development run gets the policy as a meta tag, with the dev server's socket allowed.
const csp = {
  name: 'desktop2-csp',
  transformIndexHtml(html, ctx) {
    if (!ctx.server) return html.replace('<!-- __CSP__ -->', '');
    const policy = pagePolicy({ connect: "'self' ws://localhost:5173 http://localhost:5173" });
    return html.replace(
      '<!-- __CSP__ -->',
      `<meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    );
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
