// What was dictated, on its way into the text (src/collab/dictation/words.ts), without a browser.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ entryPoints: ['src/collab/dictation/words.ts'], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
const { piecesOf, joined, shouldSend } = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64'));
assert.deepEqual(piecesOf('Open your books. New paragraph. Turn to page ten.'), ['Open your books.', { break: 'paragraph' }, 'Turn to page ten.']);
assert.deepEqual(piecesOf('New line.'), [{ break: 'line' }]);
assert.deepEqual(piecesOf('They opened a new line of shops.'), ['They opened a new line of shops.'], 'only when it is said on its own');
assert.deepEqual(piecesOf('  '), []);
assert.equal(joined('We went', 'And then left.'), ' and then left.'); assert.equal(joined('We went.', 'And then left.'), ' And then left.');
assert.equal(joined('We met', 'Anna there.'), ' Anna there.', 'a name keeps its capital'); assert.equal(joined('(', 'See'), 'See'); assert.equal(joined('', 'See'), 'See');
assert.equal(shouldSend({ length: 20, spoken: 5, quiet: 0.1 }), false); assert.equal(shouldSend({ length: 20, spoken: 5, quiet: 0.8 }), true); assert.equal(shouldSend({ length: 41, spoken: 5, quiet: 0 }), true); assert.equal(shouldSend({ length: 30, spoken: 0, quiet: 30 }), false, 'silence is never sent');
console.log('collab dictation: OK');
