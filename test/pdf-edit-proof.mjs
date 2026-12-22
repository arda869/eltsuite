// The proof for Edit text, as pictures: each test PDF before and after a longer word, a deleted line
// and a rewritten paragraph, drawn by two engines that share no code with ours (Poppler and PDFium).
//   node test/pdf-edit-proof.mjs [out folder]      needs pdftoppm and pdftotext
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { engine, fixture, open, swap, lib } from './pdf-edit-lib.mjs';
const out = process.argv[2] || 'outputs/pdf-edit';
mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
export const CASES = {
  worksheet: [['Maria gets up', ['often late', 'often delayed by the weather']], ['Why does she read', null], ['This paragraph is justified', 'This paragraph has been written again. It is shorter now, and its lines still reach both edges of the page, just as they did before anyone touched it.'], ['Homework for Monday', ['Monday', 'Wednesday']], ['They sometimes', ['They sometimes', 'My friends never']]],
  tagged: [['Teacher:', ['Deniz Kaya, 0532 555 01 23', 'Room 4']], ['Read the text and', null], ['Maria gets up', 'Maria wakes at six and runs by the river. She eats breakfast on the train and reads the news. Her brother meets her after work and they cook together.']],
  coursebook: [['When Lena first', ['small', 'surprisingly quiet']], ['The harbour at Alova', null], ['On the second morning', 'The next day the sun came out. She rented a yellow bicycle and followed the coast road until she reached a white lighthouse, where a guide was waiting with maps, water and good stories.'], ['Think about it', ['Think about it', 'Talk about it']]],
  press: [['GRAMMAR', ['FOCUS', 'PRACTICE']], ['No, I have', null], ['We use the present', 'We use the present perfect for news, too. Someone has just arrived, or a team has won. We often add just, already or yet to these sentences.']],
  ipa: [['think', ['think /θɪŋk/', 'thinking /ˈθɪŋkɪŋ/']], ['measure', null], ['Çağla', 'Çağla and Zoë drank coffee near the Vistula, and Şule wrote to José in Łódź.'], ['The schwa', ['most common', 'most frequent']]],
  rotated: [['A page saved', ['page saved', 'handout that was saved']], ['Fold along', null], ['This page is turned', 'This page is still turned in the file. New words must follow the same direction as the old ones, on the screen and on paper.']],
  hard: [['The first flight', ['a final form', 'the last form of the week']], ['A new reading', ['open until ten', 'open for the whole evening']], ['Plain Windows', ['can still be read', 'are still safe to change']], ['At the station', ['At the station', 'By the sea']]],
  forms: [['Green Lane', ['Language School', 'School of English']], ['Page 1 has', null], ['Our summer course', 'Our winter course starts on the third of January. Lessons are in the evening, and there is a film every Friday. Please bring a dictionary.']],
};
const nice = (s) => s.replace(/\s+/g, ' ');
export async function editFor(name) {
  const bytes = await fixture(name), ed = await open(bytes), edits = [], gone = [], boxes = [], notes = [];
  const before = await ed.listBlocks(0);
  for (const [start, what] of CASES[name]) {
    const b = before.blocks.find((x) => x.text.startsWith(start));
    if (!b) throw new Error(name + ': no block starting ' + start);
    const runs = what === null ? [] : Array.isArray(what) ? swap(b.runs, ...what) : [{ ...b.runs[0], t: what }];
    const r = await ed.makeEdit(0, b.id, { runs }, 0, edits);
    if (!r.edit) throw new Error(`${name}: “${start}” was not changed ${r.noLetters ?? ''}`);
    edits.push(r.edit);
    if (r.note || r.clash) notes.push(`${start}… ${r.note ? `${r.note.from} → ${r.note.to} (${r.note.missing.join('')})` : ''} ${r.clash ?? ''}`);
    gone.push(what === null ? nice(b.text) : Array.isArray(what) ? what[0] : nice(b.text).split(' ').slice(3, 7).join(' '));
    boxes.push(b.view); if (what === null && b.markerView) boxes.push(b.markerView);
  }
  const later = await ed.listBlocks(0, edits);
  for (const e of edits) { const b = later.blocks.find((x) => x.id === e.id); if (b) boxes.push(b.view); }
  await ed.apply(edits);
  return { bytes, saved: await ed.save(), edits, gone, boxes, notes };
}
// Every place words can hide in a file: page instructions, forms, titles, bookmarks, structure.
export async function everything(bytes) {
  const d = await lib.PDFDocument.load(bytes, { updateMetadata: false }), found = [];
  for (const [, o] of d.context.enumerateIndirectObjects()) {
    if (o instanceof lib.PDFRawStream) { try { found.push(new TextDecoder('latin1').decode(lib.decodePDFRawStream(o).decode())); } catch { /* a picture */ } found.push(o.dict.toString()); } else found.push(o.toString());
  }
  return found.join('\n');
}
if (process.argv[1]?.endsWith('pdf-edit-proof.mjs')) {
  const P = require.resolve('@embedpdf/pdfium'), pd = await import(P.replace(/index\.cjs$/, 'index.js'));
  const m = await pd.init({ wasmBinary: readFileSync(P.replace(/index\.cjs$/, 'pdfium.wasm')) }); m.PDFiumExt_Init();
  const M = m.pdfium;
  const pdfium = (b, file) => { const p = M._malloc(b.length); M.HEAPU8.set(b, p); const d = m.FPDF_LoadMemDocument(p, b.length, ''), pg = m.FPDF_LoadPage(d, 0), k = 1.5, w = Math.round(m.FPDF_GetPageWidthF(pg) * k), h = Math.round(m.FPDF_GetPageHeightF(pg) * k), bm = m.FPDFBitmap_Create(w, h, 0); m.FPDFBitmap_FillRect(bm, 0, 0, w, h, 0xffffffff); m.FPDF_RenderPageBitmap(bm, pg, 0, 0, w, h, 0, 16); const px = m.FPDFBitmap_GetBuffer(bm); const o = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { o[i * 3] = M.HEAPU8[px + i * 4 + 2]; o[i * 3 + 1] = M.HEAPU8[px + i * 4 + 1]; o[i * 3 + 2] = M.HEAPU8[px + i * 4]; } writeFileSync(file, Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`), o])); };
  for (const name of process.argv[3] ? [process.argv[3]] : Object.keys(CASES)) {
    const t0 = performance.now(), r = await editFor(name), ms = Math.round(performance.now() - t0), f = (s) => join(out, s);
    writeFileSync(f(name + '-before.pdf'), r.bytes); writeFileSync(f(name + '-after.pdf'), r.saved);
    for (const w of ['before', 'after']) { execFileSync('pdftoppm', ['-r', '144', '-singlefile', '-f', '1', '-l', '1', f(`${name}-${w}.pdf`), f(`.${name}-${w}`)]); pdfium(w === 'before' ? r.bytes : r.saved, f(`.${name}-${w}-pdfium.ppm`)); }
    const py = `
import sys, json, numpy as np
from PIL import Image, ImageDraw
import math
boxes=json.loads(sys.argv[1]); base=sys.argv[2]
def cmp(a,b,save):
  A=Image.open(a).convert('RGB');B=Image.open(b).convert('RGB');W,H=A.size
  mask=Image.new('L',A.size,0);d=ImageDraw.Draw(mask)
  for v in boxes:
    t=math.radians(v['turn']);x,y,w,h=v['x']*W,v['y']*H,v['w']*W,v['h']*H
    p=[(-6,-5),(w+6,-5),(w+6,h+5),(-6,h+5)]
    d.polygon([(x+a*math.cos(t)-b*math.sin(t),y+a*math.sin(t)+b*math.cos(t)) for a,b in p],fill=255)
  D=np.abs(np.asarray(A).astype(int)-np.asarray(B)).max(2);M=np.asarray(mask)>0
  if save:
    out=Image.new('RGB',(W*2+30,H),(120,120,120));out.paste(A,(0,0));out.paste(B,(W+30,0));out.save(base+'.png')
  return int((D[~M]>0).sum()),int((D[M]>0).sum())
print(json.dumps([cmp(base.replace('@','.')+'-before.ppm',base.replace('@','.')+'-after.ppm',True),cmp(base.replace('@','.')+'-before-pdfium.ppm',base.replace('@','.')+'-after-pdfium.ppm',False)]))`;
    const res = JSON.parse(execFileSync('python3', ['-c', py, JSON.stringify(r.boxes), join(out, '@' + name)]).toString());
    const words = nice(execFileSync('pdftotext', ['-raw', '-l', '1', f(name + '-after.pdf'), '-']).toString()), was = nice(execFileSync('pdftotext', ['-raw', '-l', '1', f(name + '-before.pdf'), '-']).toString());
    const all = await everything(r.saved);
    const left = r.gone.filter((g) => words.includes(g) || all.includes(g) || all.toLowerCase().includes(Buffer.from(g, 'utf16le').swap16().toString('hex')));
    console.log(name.padEnd(11), ms + 'ms', 'pixels changed outside the edited areas: poppler', res[0][0], 'pdfium', res[1][0], '| inside', res[0][1], '| old words found before', r.gone.filter((g) => was.includes(g)).length + '/' + r.gone.length, 'after', left.length ? left : 0, r.notes.join(' ; '));
  }
}
