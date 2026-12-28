// What a page fetches before a teacher sees it. The large editors (tasks, documents, recordings, the printed sheet) come
// when they are needed (src/components/later.tsx), never with Home, a class, a list of files or the Resource Hub.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..'), { transformSync } = createRequire(root + '/package.json')('esbuild');
const names = new Map(), known = new Map();
/** The exact name: some files differ only in their capitals. */
const there = (f) => { const d = path.dirname(f); if (!names.has(d)) names.set(d, new Set(existsSync(d) ? readdirSync(d) : [])); return names.get(d).has(path.basename(f)) && statSync(f).isFile(); };
const needs = (file) => {
  if (known.has(file)) return known.get(file);
  const loader = /\.tsx$/.test(file) ? 'tsx' : /\.ts$/.test(file) ? 'ts' : /\.m?js$/.test(file) ? 'js' : '';
  const code = loader ? transformSync(readFileSync(path.join(root, file), 'utf8'), { loader, jsx: 'automatic', minifyWhitespace: true }).code : '';
  const out = [...code.matchAll(/(?:^|;|\})(?:import|export)(?:[\w*{}\s,$]*?from)?\s*"(\.[^"?]+)[^"]*"/g)].flatMap((m) => {
    const at = path.resolve(root, path.dirname(file), m[1]), found = ['', '.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.tsx'].find((x) => there(at + x));
    return found === undefined ? [] : [path.relative(root, at + found)];
  });
  known.set(file, out);
  return out;
};
/** The way from a page to a part it needs before it can show, or ''. */
const way = (page, part) => {
  const from = new Map([[page, '']]), queue = [page];
  for (let at; (at = queue.shift());) { if (at === part) { const line = []; for (let x = at; x; x = from.get(x)) line.unshift(x); return line.join(' > '); } for (const n of needs(at)) if (!from.has(n)) { from.set(n, at); queue.push(n); } }
  return '';
};
const PAGES = ['src/main.tsx', 'src/pages/HomePage.tsx', 'src/pages/TeacherHome.tsx', 'src/pages/ClassPage.tsx', 'src/pages/MediaArchive.tsx', 'src/pages/AppFiles.tsx', 'src/pages/TimetablePage.tsx', 'src/pages/people/PeoplePage.tsx', 'src/components/ChatDock.tsx', 'src/resourceHub/ResourceHubPage.tsx'];
const LARGE = ['src/editor/TaskEditor.tsx', 'src/components/TaskRenderer.tsx', 'src/collab/CollabDoc.tsx', 'src/pages/DocPage.tsx', 'src/media/SoundEditor.tsx', 'src/lib/worksheetHtml.ts'];

test('the way is found where there is one', () => assert.match(way('src/pages/LessonEditor.tsx', 'src/editor/TaskEditor.tsx'), /TaskEditor/));
for (const page of PAGES) test(`${path.basename(page, '.tsx')} opens without the large editors`, () => assert.deepEqual(LARGE.map((part) => way(page, part)).filter(Boolean), []));
// What a lesson and a document leave for the moment it is wanted. Each of these brings a lot with it.
const WINDOWS = ['src/media/SoundEditor.tsx', 'src/materials/MaterialImport.tsx', 'src/editor/InsertGallery.tsx', 'src/editor/PictureDialog.tsx', 'src/editor/OwnAiWindow.tsx', 'src/media/MediaDialog.tsx', 'src/lib/worksheetHtml.ts', 'src/collab/export.ts',
  'src/figures/MapEditor.tsx', 'src/figures/ChartEditor.tsx', 'src/minigames/MiniFields.tsx', 'src/communicative/ActivityPanel.tsx', 'src/lib/suiteScript.ts', 'src/pdf/PdfFile.tsx', 'src/flash/FlashSet.tsx'];
const missing = (list) => list.filter((f) => !existsSync(path.join(root, f)));
test('the parts named here are still files', () => assert.deepEqual(missing([...PAGES, ...LARGE, ...WINDOWS]), []));
for (const page of ['LessonEditor', 'DocPage']) test(`${page} opens without its windows and seldom used editors`, () => assert.deepEqual(WINDOWS.map((part) => way(`src/pages/${page}.tsx`, part)).filter(Boolean), []));
test('a lesson opens without the document editor, the call screen and the teaching panel', () => assert.deepEqual(['src/collab/CollabDoc.tsx', 'src/components/rooms/LessonCall.tsx', 'src/components/LivePanel.tsx', 'src/components/WorksheetDialog.tsx', 'src/components/ShareDialog.tsx'].map((part) => way('src/pages/LessonEditor.tsx', part)).filter(Boolean), []));
