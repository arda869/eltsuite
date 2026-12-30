import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error a plain script
import { emojiWords } from '../scripts/emoji-vite.mjs';
// @ts-expect-error a plain script
import { deviceLayer } from '../scripts/device-layer.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// The app with stand-ins for Firebase (test/mock), for the smoke tests and for screenshots.
// Data lives in the browser's localStorage; ?seed makes a demo class, ?as=teacher signs in.
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const m = (f: string) => path.join(here, 'mock', f);
const FONTS = fs.readdirSync(path.join(here, 'fonts')).filter((f) => f.endsWith('.woff2'));
const harness = (): Plugin => ({
  name: 'harness',
  configureServer(s) {
    // Journeys that open many pages one after another can exhaust the browser’s request limit, and a page
    // then fails to load. Nothing changes during a CI run, so a module checked once is reused.
    if (process.env.CI && [5184, 5201, 5342].includes(s.config.server.port ?? 0)) {
      s.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/src/') && req.headers['if-none-match']) {
          res.setHeader('Cache-Control', 'private, max-age=300');
        }
        next();
      });
    }
    s.middlewares.use('/_fonts', (req, res) => {
      const f = path.join(here, 'fonts', path.basename(req.url ?? ''));
      if (fs.existsSync(f)) {
        res.setHeader('content-type', 'font/woff2');
        res.end(fs.readFileSync(f));
      } else {
        res.statusCode = 404;
        res.end();
      }
    });
  },
  transformIndexHtml: {
    order: 'pre',
    handler(html: string) {
      const faces = FONTS.map((f) => {
        const [fam, , w] = f.replace('.woff2', '').split('-');
        const name = fam === 'noto' ? 'Noto Sans' : fam[0].toUpperCase() + fam.slice(1);
        return `@font-face{font-family:"${name}";font-weight:${/^\d+$/.test(w) ? w : 400};src:url(/_fonts/${f})}`;
      }).join('');
      return html
        .replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/, `<style>${faces}</style>`)
        .replace('<script type="module" src="/src/main.tsx"></script>', `<script type="module">await import("/@fs${m('seed.ts')}"); await window.__mockReady; await import("/src/main.tsx");</script>`);
    },
  },
});
// With discovery off, Vite still prepares its packages a second time after the first page has loaded, finds
// nothing new and reloads every open page, sometimes in the middle of a test. Nothing is waiting for that run.
const noSecondRun = (): Plugin => ({ name: 'no-second-run', configureServer(server) { (server as unknown as { _onCrawlEnd(f: () => void): void })._onCrawlEnd = () => {}; } });
// Each run keeps its own cache, named after its process. Those of runs that ended are cleared away here: they filled the disk.
const caches = path.join(os.tmpdir(), 'eltsuite-vite-tests');
const running = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; } };
if (!process.env.ELT_TEST_CACHE_DIR && fs.existsSync(caches)) for (const name of fs.readdirSync(caches)) {
  const at = path.join(caches, name);
  try { if (/^\d+$/.test(name) && !running(Number(name)) && Date.now() - fs.statSync(at).mtimeMs > 300_000) fs.rmSync(at, { recursive: true, force: true }); } catch { /* another run is clearing it */ }
}
export default defineConfig({
  cacheDir: process.env.ELT_TEST_CACHE_DIR || path.join(caches, String(process.pid)),
  root,
  plugins: [deviceLayer({ real: { 'firebase/functions': m('functions.ts'), 'firebase/app': m('app.ts'), 'firebase/auth': m('auth.ts'), 'firebase/database': m('database.ts'), 'firebase/firestore': m('firestore.ts') }, server: '' }), emojiWords(), react(), harness(), noSecondRun()],
  define: { __BUILD__: '"dev"', 'import.meta.env.VITE_ELT_AI_PILOT': '"true"' },
  resolve: { dedupe: ['yjs'], alias: { 'firebase-functions/v2/https': m('server-shims.ts'), 'firebase-functions/v2/firestore': m('server-shims.ts'), 'firebase-admin/firestore': m('server-shims.ts'), 'firebase-admin/database': m('server-shims.ts'), 'firebase-admin/auth': m('server-shims.ts') } },
  // Freeze dependency optimisation before browser navigation. Late discoveries otherwise reload
  // lazy routes during the suite-wide audit, aborting their module requests.
  optimizeDeps: { noDiscovery: true, include: ['@tiptap/core','@tiptap/extension-document','@tiptap/extension-list-item','@tiptap/extension-ordered-list','@tiptap/pm/model','@tiptap/pm/state','@tiptap/pm/tables','@tiptap/pm/view','y-protocols/awareness','react-dom/client','react-dom/server','react/jsx-runtime','react/jsx-dev-runtime',...Object.keys(JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).dependencies).filter(name=>!['firebase','@tiptap/pm','y-protocols'].includes(name)&&!name.startsWith('dictionary-'))] },
  server: { hmr: false, port: 5184, strictPort: true, fs: { allow: [root] }, watch: { ignored: [path.join(root, '.claude/**')] } }, // other checkouts of the project aren't watched
});
