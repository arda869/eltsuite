// The model of things that stand free on a document's page (src/collab/objects/place.ts), without a browser.
// Run: node test/collab-objects.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (file) => { const r = await build({ entryPoints: [file], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')); };
const { readPlace, newPlace, turned, layerOf, spotOf, zoneOf, stripsOf, orderFor } = await load('src/collab/objects/place.ts');
const { SHAPES, SHAPE_DEFAULT, shapeHtml, shapeSvg } = await load('src/collab/objects/shapeDraw.ts');

// What is stored is read back, and anything else is no place at all.
assert.equal(readPlace(null), null); assert.equal(readPlace('nonsense'), null); assert.equal(readPlace({ wrap: 'sideways' }), null);
const p = newPlace('square', { x: 100, y: 20 });
assert.deepEqual(readPlace(JSON.stringify(p)), p);
assert.equal(readPlace({ ...p, x: 'NaN', gap: -5 }).gap >= 0, true, 'a broken number does no harm');

// Behind the words, beside them, in front of them: always in that order.
assert.ok(layerOf(newPlace('behind', { z: 400 })) < 0 && layerOf(newPlace('square')) > 0 && layerOf(newPlace('front', { z: -400 })) > layerOf(newPlace('square', { z: 400 })));
// A turned thing needs more room.
const t = turned(100, 50, 90); assert.ok(Math.abs(t.w - 50) < 0.01 && Math.abs(t.h - 100) < 0.01);

// Two pages: a thing by its paragraph on page 2, and one fixed to the page.
const sheets = [{ from: 0, top: 96, room: 900 }, { from: 880, top: 96, room: 900 }], env = { paged: true, w: 794, h: 1123, left: 96, width: 602 };
const by = spotOf(p, { w: 200, h: 100 }, 1000, sheets, env);
assert.deepEqual([by.page, by.x, by.y], [1, 196, 96 + 120 + 20]);
const fixed = spotOf(newPlace('front', { from: 'page', x: 300, y: 500 }), { w: 50, h: 50 }, 1000, sheets, env);
assert.deepEqual([fixed.page, fixed.x, fixed.y], [1, 300, 500]);
// The room left beside it, less its distance from the words; none that is too narrow to read.
const zone = zoneOf(p, by, sheets, env, 1000), sides = stripsOf([zone], 0, 602);
assert.ok(sides.length === 2 && sides[0][1] <= 100 && sides[1][0] >= 300, JSON.stringify(sides));
// To the front and to the back, one step.
const a = newPlace('front', { z: 0 }), b = newPlace('front', { z: 3 });
assert.ok(orderFor([{ p: a, own: true }, { p: b, own: false }], 'front') > 3); assert.ok(orderFor([{ p: b, own: true }, { p: a, own: false }], 'back') < 0);

// Every shape draws, and a shape's words can't become markup.
for (const s of SHAPES) assert.match(shapeSvg({ ...SHAPE_DEFAULT, kind: s.value }), /<svg[\s\S]*<\/svg>/);
assert.ok(!shapeHtml({ ...SHAPE_DEFAULT, text: '<img src=x onerror=1>' }).includes('<img'));
console.log('collab objects: OK');
