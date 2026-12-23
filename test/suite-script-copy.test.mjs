import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// Exercise the production export walker. Only Firebase and the permission
// callable are replaced, so a copied Class file cannot fall back to a raw ID.
const boundary = {
  name: 'suite-script-copy-boundary',
  setup(builder) {
    builder.onResolve({ filter: /^(firebase\/firestore|\.\/firebase|\.\/suiteScriptReferences)$/ }, args =>
      args.importer.endsWith('suiteScriptCopy.ts') ? { path: args.path, namespace: 'copy-boundary' } : undefined);
    builder.onLoad({ filter: /.*/, namespace: 'copy-boundary' }, args => ({
      contents: args.path === 'firebase/firestore'
        ? 'export function collection() { return {}; } export async function getDocs() { throw Error("Archive fallback should not run"); }'
        : args.path === './firebase'
          ? 'export const db = {};'
          : `export async function ensureSuiteScriptReference() { throw Error('A saved reference should be reused'); }
             export async function resolveSuiteScriptReference(id, destination) {
               globalThis.checkedDestinations.push(destination);
               if (id === 'denied') throw Error('permission denied');
               const records = {
                 image: {kind:'sharedDoc',sourceId:'image-source',itemType:'file',mime:'image/png'},
                 pdf: {kind:'sharedDoc',sourceId:'pdf-source',itemType:'file',mime:'application/pdf'},
                 audio: {kind:'sharedDoc',sourceId:'audio-source',itemType:'file',mime:'audio/mpeg'},
                 video: {kind:'sharedDoc',sourceId:'video-source',itemType:'file',mime:'video/mp4'},
               };
               return records[id] ?? records.image;
             }`,
      loader: 'js',
    }));
  },
};
const built = await build({ entryPoints: ['src/lib/suiteScriptCopy.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false, plugins: [boundary] });
const file = new URL('./.suite-script-copy-test-bundle.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { suiteScriptCopyNodes } = await import(file.href);
await unlink(file);

test('Class-owned copies of Organisation image, PDF, audio and video reopen as checked SuiteScript references', async () => {
  globalThis.checkedDestinations = [];
  const stored = [
    {type:'paragraph',content:[{type:'picture',attrs:{src:'media:class-image',suiteRef:'image',alt:'Front desk'}}]},
    {type:'pdfBlock',attrs:{src:'media:class-pdf',suiteRef:'pdf',pages:[{w:612,h:792}]}},
    {type:'media',attrs:{media:'class-audio',suiteRef:'audio',kind:'audio',archiveId:''}},
    {type:'inlineMedia',attrs:{media:'class-video',suiteRef:'video',kind:'video',archiveId:''}},
  ];
  const copied = await suiteScriptCopyNodes(stored, 'teacher-1', 'class-1');
  assert.equal(copied[0].content[0].attrs.suiteRef, 'image');
  assert.equal(copied[1].attrs.suiteRef, 'pdf');
  assert.equal(copied[2].attrs.suiteRef, 'audio');
  assert.equal(copied[3].attrs.suiteRef, 'video');
  assert.doesNotMatch(JSON.stringify(copied), /class-image|class-pdf|class-audio|class-video|image-source|pdf-source/);
  assert.deepEqual(globalThis.checkedDestinations, Array.from({length:4}, () => ({mode:'class',classId:'class-1',mediaCopy:true})));
});

test('reopening fails closed when source permission was revoked or the reference has the wrong type', async () => {
  globalThis.checkedDestinations = [];
  await assert.rejects(
    suiteScriptCopyNodes([{type:'picture',attrs:{src:'media:class-image',suiteRef:'denied'}}], 'teacher-1', 'class-1'),
    /permission denied/,
  );
  await assert.rejects(
    suiteScriptCopyNodes([{type:'pdfBlock',attrs:{src:'media:class-pdf',suiteRef:'image'}}], 'teacher-1', 'class-1'),
    /no longer matches/,
  );
});

test('a reading text with the teacher’s own photo is copied with a checked reference, not refused as a nested asset', async () => {
  globalThis.checkedDestinations = [];
  const text = {type:'textBox',attrs:{style:'profiles',label:'Meet the team',src:'file:my-photo',more:{alt:'The team'}},content:[
    {type:'textBoxPart',attrs:{kind:'item',src:'media:class-face',suiteRef:'image',alt:'Ana'},content:[{type:'paragraph',content:[{type:'text',text:'Ana'}]}]},
    {type:'textBoxPart',attrs:{kind:'item',src:'',suiteRef:'left-behind',alt:''},content:[{type:'paragraph',content:[{type:'text',text:'Ben'}]}]},
  ]};
  // The box's photo is a file in My Files: a reference has to be made for it, and here that is the stand-in's refusal
  // (“A saved reference should be reused”), which shows the copy reached the reference step, not the nested-asset one.
  await assert.rejects(suiteScriptCopyNodes([text], 'teacher-1', 'class-1'), /saved reference should be reused/);
  const [copied] = await suiteScriptCopyNodes([{...text, attrs:{...text.attrs, src:'media:class-photo', suiteRef:'image'}}], 'teacher-1', 'class-1');
  assert.equal(copied.attrs.suiteRef, 'image');
  assert.equal('src' in copied.attrs, false, 'the photo’s place in the class is written out');
  assert.equal(copied.attrs.label, 'Meet the team');
  assert.deepEqual(copied.attrs.more, {alt:'The team'});
  assert.equal(copied.content[0].attrs.suiteRef, 'image');
  assert.equal('src' in copied.content[0].attrs, false);
  assert.equal(copied.content[1].attrs.suiteRef, undefined, 'a reference left after its photo was removed still travels');
  assert.equal(copied.content[0].content[0].content[0].text, 'Ana');
  assert.doesNotMatch(JSON.stringify(copied), /class-photo|class-face|image-source/);
  // A photo that is in neither My Files nor a checked reference is refused in plain words.
  await assert.rejects(suiteScriptCopyNodes([{type:'textBox',attrs:{style:'feature',src:'https://elsewhere.test/a.png'}}], 'teacher-1', 'class-1'), /needs to be saved in My Files/);
});
