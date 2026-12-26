// What a Collab document can hold (its elements, their settings and the looks of words), read from the editor itself and
// kept for the check of suggestions on the server (functions/collab/suggest-check.js).
// Run after changing an element of documents: node scripts/sync-collab-shape.mjs (--check only says whether it is up to date).
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..'), out = join(root, 'functions/collab/shape.json'), made = join(mkdtempSync(join(tmpdir(), 'collab-shape-')), 'schema.mjs');
const isFile = (f) => { try { return readdirSync(dirname(f)).includes(basename(f)) && statSync(f).isFile(); } catch { return false; } };
// ElementTab.tsx and elementTab.ts are two files: names are matched with their capitals.
const exact = { name: 'exact', setup: (b) => { // Nor is anything asked of Firebase, and what is loaded later, or is a page of the app, holds no element.
  b.onResolve({ filter: /^(@firebase|firebase)\// }, () => ({ path: 'nothing', namespace: 'nothing' })); b.onLoad({ filter: /.*/, namespace: 'nothing' }, () => ({ contents: 'module.exports = Object.create(globalThis.document);', loader: 'js' }));
  b.onResolve({ filter: /^\.\.?\// }, (a) => { const f = resolve(a.resolveDir, a.path), hit = [f, ...['.ts', '.tsx', '.js', '.mjs', '.json', '/index.ts', '/index.tsx'].map((e) => f + e)].find(isFile); return !hit ? undefined : a.kind === 'dynamic-import' || hit.includes('/src/pages/') ? { path: 'nothing', namespace: 'nothing' } : { path: hit }; }); } };
await build({
  stdin: { resolveDir: root, loader: 'ts', contents: `
    import { getSchema } from '@tiptap/core';
    import { DOC_NODES } from './src/collab/docKit';
    import { CommentMark, SuggestDel, SuggestIns } from './src/collab/suggest';
    import { FontStyle } from './src/collab/fontStyle';
    import { DocTab, DocumentIndent, DocumentSection, PageBreak } from './src/collab/DocumentStructure';
    export const schema = getSchema([...DOC_NODES, SuggestIns, SuggestDel, CommentMark, FontStyle, PageBreak, DocumentSection, DocumentIndent, DocTab]);` },
  bundle: true, format: 'esm', platform: 'node', outfile: made, logLevel: 'error', jsx: 'automatic', plugins: [exact], define: { 'import.meta.env': '{}', __BUILD__: '0' },
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.webp': 'empty', '.woff2': 'empty', '.mp3': 'empty', '.wasm': 'empty' },
});
// Some of the editor's files look at the page as they load. Nothing is drawn here: anything answers with nothing.
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : k === 'then' ? undefined : nothing), apply: () => nothing, construct: () => nothing, set: () => true, has: () => true, deleteProperty: () => true });
for (const k of ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'matchMedia', 'addEventListener', 'removeEventListener', 'HTMLElement', 'Element', 'Node', 'Image', 'Audio', 'Worker', 'MutationObserver', 'ResizeObserver', 'customElements', 'requestAnimationFrame', 'getComputedStyle', 'DOMParser', 'XMLSerializer', 'indexedDB']) if (!(k in globalThis) || k.endsWith('Storage')) Object.defineProperty(globalThis, k, { value: nothing, configurable: true, writable: true });
const { schema } = await import(made);
// Some ids are made new each time.
const attrsOf = (spec) => Object.fromEntries(Object.entries(spec.attrs ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, a]) => [k, k === 'id' ? '' : a.default ?? null]));
const BLOCKS = ['paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'taskList'].map((n) => schema.nodes[n]);
// Whether any number of paragraphs, headings and lists can stand in it.
const holds = (type) => {
  const seen = new Set(), next = [type.contentMatch];
  for (let m; (m = next.pop());) { if (seen.has(m)) continue; seen.add(m); if (BLOCKS.every((b) => m.matchType(b))) return true; for (let i = 0; i < m.edgeCount; i++) next.push(m.edge(i).next); }
  return false;
};
const byName = (o, f) => Object.fromEntries(Object.values(o).sort((a, b) => (a.name < b.name ? -1 : 1)).map((t) => [t.name, f(t)]));
const shape = {
  about: 'Made by scripts/sync-collab-shape.mjs from the document editor. Do not edit.',
  nodes: byName(schema.nodes, (t) => ({ ...(holds(t) ? { holds: true } : {}), ...(t.inlineContent ? { words: true } : {}), attrs: attrsOf(t.spec) })),
  marks: byName(schema.marks, (t) => { const need = Object.entries(t.spec.attrs ?? {}).filter(([, a]) => !('default' in a)).map(([k]) => k); return { ...(need.length ? { need } : {}), attrs: attrsOf(t.spec) }; }),
};
const text = JSON.stringify(shape, null, 1) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== text) { console.error('functions/collab/shape.json is not up to date. Run node scripts/sync-collab-shape.mjs.'); process.exit(1); }
  console.log('functions/collab/shape.json is up to date.');
} else { writeFileSync(out, text); console.log('Wrote functions/collab/shape.json.'); }
process.exit(0);
