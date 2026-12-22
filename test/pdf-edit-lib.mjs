// Edit text for PDFs, outside the browser: the engine bundled for Node, the test PDFs, and two ways
// to read a saved file that share no code with it (pdf.js here; pdftotext in the picture proof).
import { createRequire } from 'node:module';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve('vite'))('esbuild');
export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(join(tmpdir(), 'pdf-edit-'));
export async function bundle(entry) {
  const outfile = join(dir, entry.replace(/\W/g, '_') + '.mjs');
  await build({ entryPoints: [join(root, entry)], outfile, bundle: true, format: 'esm', platform: 'node', external: ['pdf-lib'], logLevel: 'error', plugins: [{ name: 'lib', setup(b) { b.onResolve({ filter: /^pdf-lib/ }, () => ({ path: pathToFileURL(require.resolve('pdf-lib')).href, external: true })); } }] });
  return import(pathToFileURL(outfile).href);
}
export const lib = await import('pdf-lib');
export const engine = await bundle('src/pdf/edit/engine.ts');
export const assets = { font: async (f) => new Uint8Array(await readFile(join(root, 'public/fonts', f))) };
export const fixture = async (n) => new Uint8Array(await readFile(join(root, 'test/fixtures/pdf-edit', n + '.pdf')));
export const open = (bytes) => engine.PdfEditor.open(lib, bytes, assets);
export async function saveWith(bytes, edits) { const ed = await open(bytes); await ed.apply(edits); return ed.save(); }
// Swap some words in a block's runs, as typing over them does.
export function swap(runs, from, to) {
  const text = runs.map((r) => r.t).join(''), a = text.indexOf(from);
  if (a < 0) throw new Error(`“${from}” is not in “${text}”`);
  const z = a + from.length;
  let k = 0, put = false;
  return runs.flatMap((r) => {
    const s = k, e = (k += r.t.length);
    if (e <= a || s >= z) return [r];
    const t = r.t.slice(0, Math.max(0, a - s)) + (put ? '' : ((put = true), to)) + r.t.slice(Math.min(r.t.length, Math.max(0, z - s)));
    return t ? [{ ...r, t }] : [];
  });
}
const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
export async function textOf(bytes, page = 1) {
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const t = (await (await pdf.getPage(page)).getTextContent()).items.map((i) => (i.str ?? '') + (i.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' ');
  await pdf.destroy();
  return t;
}
