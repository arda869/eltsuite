// A lesson's menu has one list of names, icons and order (src/lib/lessonMenu.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('each place leaves rows out, and never changes a name or the order', async () => {
  const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
  try {
    const { ALL_ROWS, lessonRows, dateRow, asHow } = await vite.ssrLoadModule('/src/lib/lessonMenu.ts'), go = () => {};
    assert.equal(new Set(ALL_ROWS.filter((x) => x !== 'Copy link')).size, ALL_ROWS.length - 1, 'two rows have one name');
    const rows = lessonRows({ remove: go, share: { run: go, swipe: 'Share' }, rename: false, open: go, print: null });
    assert.deepEqual(rows.map((r) => (r === 'sep' ? '-' : r.label)), ['Open', '-', 'Share…', '-', 'Delete']);
    assert.equal(rows[2].swipe, 'Share'); assert.equal(rows[4].danger, true); assert.equal(rows[2].danger, undefined);
    // The classes that have the file's lesson stand under its own ways to open.
    assert.deepEqual(lessonRows({ remove: go, open: go }, [{ label: 'Open in B1 Evening', onClick: go }]).map((r) => (r === 'sep' ? '-' : r.label)), ['Open', 'Open in B1 Evening', '-', 'Delete']);
    assert.deepEqual([dateRow({ type: 'lesson' }), dateRow({ type: 'lesson', schedule: { at: 5 } }), dateRow({ type: 'practice' }), dateRow({ type: 'practice', due: 5 })], ['setDate', 'changeDate', 'setDue', 'changeDue']);
    assert.equal(asHow(undefined), undefined); assert.equal(asHow({ onClick: go, disabled: true, hint: 'It’s hidden' }).disabled, true);
  } finally { await vite.close(); }
});
