// Opens a browser page with the app's own print code on it and nothing else: no sign-in, no database, no
// network beyond this computer. scripts/hub-pictures.mjs and its test draw with it.
import { build } from 'esbuild';
import { withoutDesk } from '../device-layer.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { basename, dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css' };

const folders = new Map();
const namesIn = folder => { if (!folders.has(folder)) folders.set(folder, new Set(existsSync(folder) ? readdirSync(folder) : [])); return folders.get(folder); };

export async function bundle() {
  const { outputFiles } = await build({
    entryPoints: [join(root, 'scripts/hub-publish/pictures-app.ts')], bundle: true, write: false, format: 'iife', platform: 'browser', target: 'es2022', logLevel: 'error', jsx: 'automatic', absWorkingDir: root,
    define: { 'import.meta.env': '{"DEV":false,"PROD":true,"BASE_URL":"/"}', 'import.meta.url': '"http://127.0.0.1/"', 'process.env.NODE_ENV': '"production"' },
    loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.woff2': 'empty', '.ttf': 'empty', '.mp3': 'empty' },
    plugins: [withoutDesk(), {
      name: 'only-the-print',
      setup(b) {
        // Two files whose names differ only in their capitals (elementTab.ts, ElementTab.tsx) are told apart.
        b.onResolve({ filter: /^\.{1,2}\/[^?]*$/ }, args => {
          const path = join(args.resolveDir, args.path), names = namesIn(dirname(path));
          const name = ['.ts', '.tsx'].map(end => basename(path) + end).find(file => names.has(file));
          if (name === 'firebase.ts' && /[\\/]src[\\/]lib$/.test(dirname(path))) return { path: join(root, 'scripts/hub-publish/firebase.ts') };
          return name && !args.resolveDir.includes('node_modules') ? { path: join(dirname(path), name) } : undefined;
        });
        // “?raw” is the file's words, as Vite gives them; “?url” and workers have no part in this.
        b.onResolve({ filter: /\?raw$/ }, args => ({ path: join(args.resolveDir, args.path.slice(0, -4)), namespace: 'raw' }));
        b.onLoad({ filter: /.*/, namespace: 'raw' }, async args => ({ contents: await readFile(args.path, 'utf8'), loader: 'text' }));
        b.onResolve({ filter: /\?(url|worker.*)$/ }, args => ({ path: args.path, namespace: 'left-out' }));
        b.onLoad({ filter: /.*/, namespace: 'left-out' }, () => ({ contents: 'export default ""', loader: 'js' }));
        // Firebase: starting it is harmless, asking it for anything marks the picture as one we can't make here.
        b.onResolve({ filter: /^firebase\// }, args => ({ path: args.path, namespace: 'no-database' }));
        b.onLoad({ filter: /.*/, namespace: 'no-database' }, args => ({ loader: 'js', contents: `
          const start = /^(initialize|get(Auth|Firestore|Database|Functions|Storage|App|Apps|Analytics)$|connect|enable|persistent|memory|indexedDB|browser|in[A-Z]|on[A-Z]|set[LP]|use[A-Z])/;
          const refuse = name => () => { window.hubPicturesOutside = String(name); throw new Error('No database here: ' + String(name)); };
          module.exports = Object.create(new Proxy({}, { get: (_, name) => name === '__esModule' ? undefined : typeof name === 'string' && start.test(name)
            ? function () { return name === 'getApps' ? [] : name.startsWith('on') ? () => {} : {}; }
            : typeof name === 'string' && /^[A-Z]/.test(name) ? class { static now() { return {}; } }
            : name === 'httpsCallable' ? () => refuse(name) : refuse(name) }));` }));
      },
    }],
  });
  return outputFiles.find(file => file.path.endsWith('.js') || file.path === '<stdout>').text;
}

/** @returns {Promise<{ page: import('playwright').Page, close: () => Promise<void> }>} */
export async function openPrintPage() {
  const [{ chromium }, code] = await Promise.all([import('playwright'), bundle()]);
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
    if (path === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><meta charset="utf-8"><body></body>');
    try { const body = await readFile(join(root, 'public', path)); response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body); }
    catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const close = async () => { await browser.close(); await new Promise(done => server.close(done)); };
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1300 } });
    // Nothing leaves this computer, whatever a page asks for.
    await page.route('**/*', route => new URL(route.request().url()).origin === origin || /^(data|blob|about):/.test(route.request().url()) ? route.continue() : route.abort());
    const wrong = [];
    page.on('pageerror', error => wrong.push(error.message));
    await page.goto(origin);
    await page.addScriptTag({ content: code });
    await page.waitForFunction(() => window.hubPictures, null, { timeout: 15000 }).catch(() => { throw new Error(`The print code did not start. ${wrong[0] ?? ''}`); });
    return { page, origin, close };
  } catch (error) { await close(); throw error; }
}
