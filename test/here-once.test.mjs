// "Here now" on Classes: somebody moved to another class is shown once, where they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const stub = { name: 'stub', setup(b) { b.onLoad({ filter: /[\\/]src[\\/]lib[\\/]firebase\.ts$/ }, () => ({ contents: 'export const db={},app={},rtdb={},auth={},storage={};' })); } };
const out = await build({ entryPoints: ['src/lib/presence.ts'], bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', banner: { js: `import{createRequire}from'node:module';const require=createRequire(${JSON.stringify(import.meta.url)});` }, plugins: [stub] });
const { hereOnce } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
const at = (ms) => ({ toMillis: () => ms }), here = (list) => hereOnce(list).map((p) => `${p.id} in ${p.classId}`);

test('each learner once, where they were last', () => {
  assert.deepEqual(here([{ id: 'mia', classId: 'old', at: at(100) }, { id: 'mia', classId: 'new', at: at(200) }, { id: 'ana', classId: 'old', at: at(50) }]), ['mia in new', 'ana in old']);
  assert.deepEqual(here([{ id: 'mia', classId: 'new', at: null }, { id: 'mia', classId: 'old', at: at(200) }]), ['mia in new'], 'not saved yet is just now');
  assert.deepEqual(here([{ id: 'mia', classId: 'a', at: at(1) }, { id: 'mia', classId: 'b', at: at(1) }]), ['mia in a']);
});
