// A countdown's last minute and “+1 minute” (src/lib/liveTimer.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/lib/liveTimer.ts'], bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'] });
const code = out.outputFiles[0].text.replace(/^import .*from "react";$/m, 'const useEffect = 0, useRef = 0, useState = 0;');
const T = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

test('the last minute is only for a timer longer than a minute', () => {
  assert.equal(T.lastMinute(300, 60_001), false); assert.equal(T.lastMinute(300, 60_000), true); assert.equal(T.lastMinute(300, 1), true); assert.equal(T.lastMinute(300, 0), false);
  assert.equal(T.lastMinute(60, 60_000), false); assert.equal(T.lastMinute(30, 20_000), false); assert.equal(T.lastMinute(75, 59_000), true);
});
test('a minute more: added while it runs, and a minute from now once it has ended', () => {
  assert.deepEqual(T.moreTime({ endsAt: 90_000, total: 300 }, 60, 50_000), { endsAt: 150_000, total: 360 });
  assert.deepEqual(T.moreTime({ endsAt: 40_000, total: 300 }, 60, 50_000), { endsAt: 110_000, total: 60 });
});
