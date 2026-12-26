// Putting finished pictures into the worksheets that wait for them (scripts/hub-put-pictures.mjs).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { PNG } from 'pngjs';
import { MAX_TASK, finish, placesIn, problemWith, readDrawing } from '../scripts/hub-put-pictures.mjs';

/** A black square in the middle of a page of one colour. */
const drawing = (size, paper = 255, ink = size / 2) => { const png = new PNG({ width: size, height: size }); for (let i = 0; i < size * size; i++) { const x = i % size, y = (i / size) | 0, on = Math.abs(x - size / 2) < ink / 2 && Math.abs(y - size / 2) < ink / 2; png.data.set([on ? 0 : paper, on ? 0 : paper, on ? 0 : paper, 255], i * 4); } return PNG.sync.write(png); };
const { pictures } = JSON.parse(readFileSync('resource-hub/pictures/list.json', 'utf8'));
const sheets = readdirSync('resource-hub/redo').filter((f) => f.endsWith('.json')).map((f) => [f.match(/-(\d{3})-/)[1], JSON.parse(readFileSync(`resource-hub/redo/${f}`, 'utf8'))]);

test('every empty place in a waiting worksheet has a picture in the list, and every one in the list has its place', () => {
  for (const [number, sheet] of sheets) {
    const places = [...placesIn(sheet.lesson.tasks)].filter(([, n]) => !n.attrs.src && (n.type === 'picture' || n.attrs.id.startsWith('u'))).map(([id]) => id).sort();
    assert.deepEqual(pictures.filter((p) => p.worksheet === number).flatMap((p) => p.ids).sort(), places, number);
  }
  assert.equal(new Set(pictures.map((p) => p.file)).size, pictures.length);
  for (const p of pictures) assert.match(p.file, new RegExp(`^${p.worksheet}/[a-z0-9-]+\\.png$`));
});

test('a picture that is empty, too small or not on white is turned back', () => {
  const place = { widthMm: 18, heightMm: 16 };
  assert.equal(problemWith(place, drawing(800)), '');
  assert.match(problemWith(place, drawing(800, 255, 0)), /empty/); assert.match(problemWith(place, drawing(120)), /too small/);
  assert.match(problemWith(place, drawing(800, 240)), /not white/); assert.match(problemWith(place, Buffer.from('no')), /not a PNG/);
});

test('a finished worksheet has every picture, keeps every word and stays small enough to publish', () => {
  const one = readDrawing(drawing(900));
  for (const [number, sheet] of sheets) {
    const done = finish(sheet, pictures.filter((p) => p.worksheet === number), () => one), text = JSON.parse(done);
    assert.ok(done.length < 1_200_000);
    for (const n of placesIn(text.lesson.tasks).values()) if (n.type === 'picture') { assert.match(n.attrs.src, /^data:image\/png;base64,/); n.attrs.src = ''; }
    for (const n of placesIn(text.lesson.tasks).values()) if (n.type !== 'picture' && n.attrs.id.startsWith('u')) n.attrs.src = '';
    assert.deepEqual(text, sheet);
  }
  assert.throws(() => finish(sheets.find(([n]) => n === '016')[1], [], () => one), /no picture in the list/);
});

test('no task in a finished worksheet is larger than the Hub takes', () => {
  assert.ok(MAX_TASK < Number(readFileSync('src/resourceHub/hubEditorData.ts', 'utf8').match(/textLength\(section\.content\) > ([\d_]+)/)[1].replaceAll('_', '')));
  for (const f of readdirSync('resource-hub/prepared').filter((f) => f.endsWith('.json')))
    for (const t of JSON.parse(readFileSync(`resource-hub/prepared/${f}`, 'utf8')).lesson.tasks) assert.ok(JSON.stringify(t.content).length <= MAX_TASK, `${f}: ${t.title}`);
});
