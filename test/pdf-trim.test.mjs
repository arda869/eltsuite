// Where the words of a PDF page are, so a phone can open it with the white at its sides past the edges and hide nothing.
// node --test test/pdf-trim.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
const built = await build({ entryPoints: ['src/pdf/trimMarks.ts'], bundle: true, write: false, format: 'esm' });
const { emptyTop, marksOn, shownFor, both, WHOLE } = await import(`data:text/javascript;base64,${Buffer.from(built.outputFiles[0].text).toString('base64')}`);

const W = 400, H = 560;
/** A white page with boxes of colour on it: [x, y, width, height, grey or [r, g, b]]. */
function page(...boxes) {
  const data = new Uint8Array(W * H * 4).fill(255);
  for (const [x, y, w, h, c] of boxes) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set(Array.isArray(c) ? c : [c, c, c], (j * W + i) * 4);
  return { data, width: W, height: H };
}
const near = (a, b) => assert.ok(a && Math.abs(a.l - b.l) < .006 && Math.abs(a.r - b.r) < .006, `${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const words = [60, 80, 280, 8, 40];

test('The words, pictures and the smallest marks set the two sides', () => {
  near(marksOn(page(words)), { l: .15, r: .85 });
  near(marksOn(page(words, [370, 300, 1, 1, 180])), { l: .15, r: .9275 });
  near(marksOn(page(words, [20, 300, 40, 40, [250, 235, 200]])), { l: .05, r: .85 });
  assert.equal(marksOn(page()), null, 'an empty page says nothing');
});
test('A band of colour that runs off the page is paper, and its words still count', () => {
  near(marksOn(page([0, 0, W, 50, 236], words)), { l: .15, r: .85 });
  near(marksOn(page([0, 0, W, 50, 236], [30, 20, 100, 8, 20], words)), { l: .075, r: .85 });
  near(marksOn(page([0, 0, W, H, [245, 238, 220]], words)), { l: .15, r: .85 });
});
test('A line that touches the edge, a picture there and the dark edge of a scan keep the whole page', () => {
  near(marksOn(page(words, [0, 200, W, 1, 150])), { l: 0, r: 1 });
  near(marksOn(page(words, ...Array.from({ length: 12 }, (_, i) => [0, 200 + i * 20, W, 1, [170, 195, 225]]))), { l: 0, r: 1 });
  const photo = marksOn(page(words, ...Array.from({ length: 40 }, (_, i) => [i * 10, 300, 10, 60, i % 2 ? 90 : 160]))); assert.ok(photo.l < .04 && photo.r > .96, JSON.stringify(photo));
  assert.ok(marksOn(page(words, [0, 0, 8, H, 30])).l < .03);
});
test('What is shown has air round the words, shows the whole page when little would be gained, and never less than most of it', () => {
  const s = shownFor({ l: .15, r: .85 }, 390); assert.ok(s.l < .15 && s.l > .1 && s.r > .85 && s.r < .9);
  assert.deepEqual(shownFor({ l: .03, r: .97 }, 390), WHOLE); assert.deepEqual(shownFor(null, 390), WHOLE);
  for (const m of [{ l: .1, r: .3 }, { l: .8, r: .98 }, { l: 0, r: .02 }]) { const t = shownFor(m, 390); assert.ok(t.r - t.l > .599 && t.l >= 0 && t.r <= 1 && t.l <= m.l && t.r >= m.r, JSON.stringify(t)); }
});
test('The widest of the pages decides for the whole PDF', () => {
  assert.deepEqual(both({ l: .1, r: .8 }, { l: .2, r: .95 }), { l: .1, r: .95 }); assert.deepEqual(both(null, { l: .2, r: .9 }), { l: .2, r: .9 }); assert.equal(both(null, null), null);
});
test('The empty top of a page goes down to its first mark, and a page that begins with a colour has none', () => {
  assert.equal(emptyTop(page(words)), 80 / W); assert.equal(emptyTop(page([200, 12, 1, 1, 180], words)), 12 / W); assert.equal(emptyTop(page([0, 0, W, 50, 236], words)), 0); assert.equal(emptyTop(page()), 0);
  assert.ok(Math.abs(shownFor({ l: .15, r: .85, t: .2 }, 390).t - (.2 - (12 / 390) * (.7 + 24 / 390))) < .001, 'with a little air above it'); assert.equal(shownFor({ l: .15, r: .85, t: .01 }, 390).t, 0);
  assert.equal(both({ l: 0, r: 1, t: .2 }, { l: 0, r: 1, t: .1 }).t, .1); assert.equal(both({ l: 0, r: 1 }, { l: 0, r: 1, t: .1 }).t, .1); assert.equal('t' in both({ l: 0, r: 1 }, { l: 0, r: 1 }), false);
});
