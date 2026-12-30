// A lesson's slides made in plain Node, for test/lesson-slides.test.mjs: the app's own code, with drawings and
// sounds stood in for (in the browser they are drawn from the page).
import { build } from 'esbuild';
import { withoutDesk } from '../scripts/device-layer.mjs';
import { unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const built = await build({
  stdin: { resolveDir: root, loader: 'ts', contents: `
    export { flattenWithSections, mediaNumbers } from './src/lib/worksheet.ts';
    export { composeDeck, chosen } from './src/slides/compose.ts';
    export { deckPptx } from './src/slides/pptx.ts';
    export { themeOf, contrast, SLIDE, LEAST } from './src/slides/deck.ts';
    export { heightOf, linesOf, widthTR, plainOf } from './src/slides/text.ts';
    export { ADD_CARDS } from './src/editor/addCatalogue.ts';
    export { taskNumbers } from './src/lib/worksheetHtml.ts';
    export { mergeKey } from './src/lib/questions.ts';
    export { communicativeFixture, ACTIVITY_KINDS } from './test/communicative-fixtures.ts';
    export { richLesson } from './test/lesson-slides-lesson.ts';
    export { extraElements } from './test/element-look-extra.mjs';` },
  bundle: true, platform: 'node', format: 'esm', packages: 'external', write: false, logLevel: 'error', resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'], loader: { '.css': 'empty', '.svg': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'empty' }, jsx: 'automatic',
  // The fixtures name the app's files as the page does, and nothing here signs in.
  plugins: [withoutDesk(), { name: 'app', setup(b) {
    // What the app loads only when it's needed is its editors and pages, and none of them is needed here.
    b.onResolve({ filter: /^\./ }, (a) => (a.kind === 'dynamic-import' ? { path: a.path, external: true } : undefined));
    // The three makers of new elements live beside their editors, which need a page: their plain shapes are enough.
    b.onResolve({ filter: /^\/src\/editor\/(Diagram|SubTask|MediaNode)\.tsx$/ }, () => ({ path: 'makers', namespace: 'made' }));
    b.onLoad({ filter: /.*/, namespace: 'made' }, () => ({ contents: `
      const p = (t) => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] });
      export const newDiagram = (kind) => ({ type: 'diagram', attrs: { id: 'dg', kind, title: '', labels: [] }, content: ['Travel', 'By train', 'By bus', 'On foot', 'By bike'].map((t) => ({ type: 'diagramCell', attrs: { label: '' }, content: [p(t)] })) });
      export const newSubTask = (instr = '') => ({ type: 'subTask', attrs: { id: 'st1', instr }, content: [p('')] });
      export const newMedia = () => ({ type: 'media', attrs: { media: '', archiveId: '', kind: 'audio', title: '', scriptMode: 'karaoke', plays: 0 } });`, loader: 'js' }));
    b.onResolve({ filter: /^\/(src|test|functions)\// }, (a) => ({ path: path.join(root, a.path) }));
    b.onLoad({ filter: /src\/lib\/firebase\.ts$/ }, () => ({ contents: 'import { initializeApp } from "firebase/app"; export const app = initializeApp({ projectId: "demo-slides", apiKey: "none", appId: "none" }), auth = { currentUser: null }, db = {}, rtdb = {}, storage = {};', loader: 'ts' }));
  } }],
});
const target = path.join(root, 'test', `.lesson-slides-${process.pid}.mjs`);
await writeFile(target, built.outputFiles[0].text);
let made;
try { made = await import(target); } finally { await unlink(target); }
export const S = made;

/** A picture and a sound that are really there: a few squares of colour and a moment of noise. */
export const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAFCAIAAADzBuo/AAAAFklEQVR4nGO8efMmA27AhEdu5EoDAOPeAkUAyYFBAAAAAElFTkSuQmCC';
export const SOUND = 'data:audio/mp3;base64,' + Buffer.alloc(800, 7).toString('base64');
/** A different file for a different drawing. */
const stamped = (text) => 'data:image/png;base64,' + Buffer.concat([Buffer.from(PIXEL.split(',')[1], 'base64'), Buffer.from(text)]).toString('base64');
export const parts = { pics: new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? { data: PIXEL, w: 640, h: 420 } : undefined), has: () => true }), sounds: {}, games: {}, draw: async (what) => ({ data: stamped(JSON.stringify(what)), w: 900, h: 560 }) };
export const task = (id, content, more = {}) => ({ id, title: '', instructions: '', kind: 'task', keyed: true, content: { type: 'doc', content }, ...more });
export const deckOf = (tasks, o = {}) => S.composeDeck(S.flattenWithSections(tasks, undefined, o.style ?? 'adult'), { title: 'A lesson', className: 'B1 Evening', level: 'B1', accent: '#d98f63', style: 'adult', answers: 'slides', notes: true, ...parts, ...o });

/** One of everything a teacher can add, each in a task of its own: the same fixtures the other element tests use. */
export async function everything() {
  const { importElements } = await import('./ai/import-types-fixture.mjs'), { nativeImportedElements } = await import('../functions/ai/import-elements.js');
  const made = [];
  for (const [kind, el] of Object.entries(importElements)) {
    if (kind.startsWith('ca-')) continue; // the activities come from their own fixtures
    try {
      const out = nativeImportedElements([structuredClone(el)], 'sl_' + kind.replace(/\W/g, ''), { addBank: false }), content = Array.isArray(out) ? out : out.content;
      made.push({ kind, content: Array.isArray(out) ? content : S.mergeKey({ type: 'doc', content }, out.key ?? {}).content });
    } catch (e) { made.push({ kind, failed: String(e.message ?? e) }); }
  }
  for (const kind of S.ACTIVITY_KINDS) made.push({ kind: 'activity ' + kind, content: [S.communicativeFixture(kind)] });
  for (const x of await S.extraElements()) if (x.only !== 'collab' && x.content) made.push(x);
  return made;
}
