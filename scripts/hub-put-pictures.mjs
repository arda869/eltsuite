// Puts the finished pictures into the Resource Hub worksheets that are waiting for them.
//   node scripts/hub-put-pictures.mjs --check        says which pictures are missing or won't do, and writes nothing
//   node scripts/hub-put-pictures.mjs                makes the finished worksheets whose pictures are all there
//   node scripts/hub-put-pictures.mjs --only=052     one worksheet
//   … --from=<folder> --to=<folder>                  other pictures, or another place for the result, to try things out
// A worksheet waits in resource-hub/redo, with an empty place for each picture. resource-hub/pictures/list.json says what
// each picture is (file, size on paper in mm, what to draw) and the places it goes to. The finished worksheet is written to
// resource-hub/prepared. Nothing is made live here: that is resource-hub/publish.json.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

export const MAX_BYTES = 900_000; // A published edition must be under 1,000,000 bytes, with its Hub details.
export const MAX_TASK = 290_000; // The Hub refuses a section, which is one task, of more than 300,000 characters.
const TONES = 16, PER_MM = [10, 8, 6.5];

/** A drawing as black, white and greys, without its empty edges: { w, h, px: 0–255 }. */
export function readDrawing(bytes) {
  const png = PNG.sync.read(bytes), { width, height, data } = png, grey = new Uint8Array(width * height);
  let left = width, right = -1, top = height, bottom = -1;
  for (let i = 0; i < grey.length; i++) {
    const a = data[i * 4 + 3] / 255, v = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) * a + 255 * (1 - a);
    grey[i] = Math.round(v);
    if (v < 235) { const x = i % width, y = (i / width) | 0; if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
  }
  if (right < 0) return null;
  const w = right - left + 1, h = bottom - top + 1, px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = grey[(y + top) * width + x + left];
  return { w, h, px };
}

/** The drawing in the middle of its place on paper, as large as it fits, as a small PNG data URL. */
export function placeDrawing(drawing, widthMm, heightMm, perMm) {
  const W = Math.round(widthMm * perMm), H = Math.round(heightMm * perMm), scale = Math.min(W / drawing.w, H / drawing.h);
  const w = Math.max(1, Math.round(drawing.w * scale)), h = Math.max(1, Math.round(drawing.h * scale)), dx = (W - w) >> 1, dy = (H - h) >> 1;
  const out = new PNG({ width: W, height: H, colorType: 0, inputColorType: 0, inputHasAlpha: false });
  out.data = Buffer.alloc(W * H, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor((x / w) * drawing.w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) / w) * drawing.w)), y0 = Math.floor((y / h) * drawing.h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) / h) * drawing.h));
    let sum = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) sum += drawing.px[j * drawing.w + i];
    const v = sum / ((x1 - x0) * (y1 - y0));
    out.data[(y + dy) * W + x + dx] = Math.round(Math.round((v / 255) * (TONES - 1)) * (255 / (TONES - 1)));
  }
  return 'data:image/png;base64,' + PNG.sync.write(out, { colorType: 0, inputColorType: 0, inputHasAlpha: false, deflateLevel: 9 }).toString('base64');
}

/** What is wrong with a picture, or '' when it will do. */
export function problemWith(entry, bytes) {
  let drawing; try { drawing = readDrawing(bytes); } catch { return 'it is not a PNG'; }
  if (!drawing) return 'it is empty';
  if (Math.max(drawing.w / entry.widthMm, drawing.h / entry.heightMm) < PER_MM[0]) return `it is too small: the drawing itself needs to be at least ${Math.ceil(entry.widthMm * PER_MM[0])} × ${Math.ceil(entry.heightMm * PER_MM[0])} pixels`;
  // Pure white all round the edge, so no frame or paper colour prints with it.
  const { width, height, data } = PNG.sync.read(bytes);
  for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) { const i = (y * width + x) * 4; if (data[i + 3] > 20 && Math.min(data[i], data[i + 1], data[i + 2]) < 250) return 'its background is not white'; }
  return '';
}

/** Every place in a worksheet that a picture goes to, by its id. */
export function placesIn(node, found = new Map()) {
  if (Array.isArray(node)) node.forEach((n) => placesIn(n, found));
  else if (node && typeof node === 'object') {
    // The picture on an activity's card is part of the card.
    if (node.type === 'pickCard' && node.attrs?.picture && 'src' in node.attrs.picture) found.set(node.attrs.activityItemId, { type: 'picture', attrs: node.attrs.picture });
    if (typeof node.attrs?.id === 'string' && (node.type === 'picture' || 'src' in node.attrs)) found.set(node.attrs.id, node);
    Object.values(node).forEach((v) => placesIn(v, found));
  }
  return found;
}

export function finish(sheet, entries, drawingOf) {
  for (const perMm of PER_MM) {
    const done = structuredClone(sheet), places = placesIn(done.lesson.tasks);
    for (const entry of entries) {
      const src = placeDrawing(drawingOf(entry), entry.widthMm, entry.heightMm, perMm);
      for (const id of entry.ids) { const place = places.get(id); if (!place) throw Error(`There is no place called ${id}`); place.attrs.src = src; }
    }
    const empty = [...places].filter(([, n]) => n.type === 'picture' && !n.attrs.src);
    if (empty.length) throw Error(`These places have no picture in the list: ${empty.map(([id]) => id).join(', ')}`);
    const text = JSON.stringify(done, null, 1) + '\n';
    if (Buffer.byteLength(JSON.stringify(done)) <= MAX_BYTES && done.lesson.tasks.every((t) => JSON.stringify(t.content).length <= MAX_TASK)) return text;
  }
  throw Error('Its pictures are too large together, even at their smallest');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL('..', import.meta.url)), 'resource-hub'), check = process.argv.includes('--check');
  const said = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
  const only = said('only')?.split(','), from = said('from') ?? join(root, 'pictures'), to = said('to') ?? join(root, 'prepared');
  const { pictures } = JSON.parse(readFileSync(join(root, 'pictures/list.json'), 'utf8'));
  let waiting = 0;
  for (const file of readdirSync(join(root, 'redo')).filter((f) => f.endsWith('.json')).sort()) {
    const number = file.match(/-(\d{3})-/)?.[1]; if (only && !only.includes(number)) continue;
    const entries = pictures.filter((p) => p.worksheet === number), wrong = [];
    for (const entry of entries) {
      const path = join(from, entry.file);
      const problem = existsSync(path) ? problemWith(entry, readFileSync(path)) : 'missing';
      if (problem) wrong.push(`  ${entry.file}: ${problem}`);
    }
    if (wrong.length) { waiting++; console.log(`${number}: ${wrong.length} of ${entries.length} pictures still to do\n${wrong.join('\n')}`); continue; }
    const text = finish(JSON.parse(readFileSync(join(root, 'redo', file), 'utf8')), entries, (entry) => readDrawing(readFileSync(join(from, entry.file))));
    if (!check) writeFileSync(join(to, file), text);
    console.log(`${number}: all ${entries.length} pictures are there${check ? '' : ', and the worksheet is finished'}`);
  }
  if (waiting) process.exitCode = 1;
}
