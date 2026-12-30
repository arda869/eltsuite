// The whole app in one quick build, with src/lib/firebase.ts changed for the emulators' one (firebase.ts here). esbuild
// rather than Vite's own build, which needs several times the memory.
import { build } from 'esbuild';
import { withoutDesk } from '../../scripts/device-layer.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emojiWords } from '../../scripts/emoji-vite.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..'), emoji = emojiWords();
export async function buildApp(out) {
  await build({
    entryPoints: { main: path.join(root, 'src/main.tsx') }, outdir: path.join(out, 'assets'), bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', logLevel: 'error', publicPath: '/assets',
    loader: { '.woff2': 'file', '.svg': 'file', '.png': 'file', '.webp': 'file', '.jpg': 'file', '.mp3': 'file' }, external: ['/fonts/*', '/*.svg', '/*.png'],
    define: { __BUILD__: '"dev"', 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true', 'import.meta.env.MODE': '"test"', 'import.meta.env.BASE_URL': '"/"', 'import.meta.env': '{}' },
    plugins: [withoutDesk(), { name: 'as-vite', setup(b) {
      b.onResolve({ filter: /(^|\/)firebase$/ }, (a) => (path.resolve(a.resolveDir, a.path) === path.join(root, 'src/lib/firebase') ? { path: path.join(here, 'firebase.ts') } : null));
      b.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, (a) => { const to = emoji.resolveId(a.path, a.importer); return to ? { path: to } : null; });
      // Two files here can differ only in capitals (elementTab.ts, ElementTab.tsx): the one written is the one meant.
      b.onResolve({ filter: /^\.\.?\// }, (a) => { if (!a.importer.startsWith(root + '/src/') || /\?/.test(a.path)) return null; const f = path.resolve(a.resolveDir, a.path), to = ['.ts', '.tsx'].map((x) => f + x).find(existsSync); return to ? { path: to } : null; });
      b.onResolve({ filter: /\?(raw|inline|url)$/ }, async (a) => { const [file, how] = a.path.split('?'), r = await b.resolve(file, { resolveDir: a.resolveDir, kind: a.kind }); return { path: r.path, namespace: how === 'url' ? 'as-file' : 'as-text' }; });
      b.onLoad({ filter: /.*/, namespace: 'as-text' }, (a) => ({ contents: readFileSync(a.path), loader: 'text' }));
      b.onLoad({ filter: /.*/, namespace: 'as-file' }, (a) => ({ contents: readFileSync(a.path), loader: 'file' }));
    } }],
  });
  const html = readFileSync(path.join(root, 'index.html'), 'utf8').replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/, '').replace('<script type="module" src="/src/main.tsx"></script>', '<link rel="stylesheet" href="/assets/main.css"><script type="module" src="/assets/main.js"></script>');
  writeFileSync(path.join(out, 'index.html'), html);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await buildApp(path.resolve(process.argv[2]));
