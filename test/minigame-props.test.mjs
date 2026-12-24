// The things the grown-up looks are laid with have a real shape: nothing sinks through the table it lies on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/minigames/three/adult.ts'], bundle: true, write: false, format: 'esm', platform: 'node' }), { cutlery } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const points = (kind) => { const g = cutlery(kind), p = g.attributes.position, n = g.attributes.normal; return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), n: Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) })); };

test('a fork, a knife and a spoon lie on the table, not in it, and are long and narrow', () => {
  for (const kind of ['fork', 'knife', 'spoon']) {
    const all = points(kind), y = all.map((p) => p.y), x = all.map((p) => p.x), z = all.map((p) => p.z), long = Math.max(...z) - Math.min(...z), wide = Math.max(...x) - Math.min(...x);
    assert.ok(Math.min(...y) >= -0.002, `${kind} sinks to ${Math.min(...y)}`); assert.ok(Math.max(...y) < 0.13, `${kind} rises to ${Math.max(...y)}`);
    assert.ok(long > 1.15 && long < 1.35 && long / wide > 4, `${kind} is ${long} by ${wide}`); assert.ok(all.every((p) => Math.abs(p.n - 1) < 0.01), `${kind} is smooth all round`);
  }
});
test('a spoon is hollow, and a fork has four tines with gaps between them', () => {
  const bowl = points('spoon').filter((p) => Math.abs(p.z + 0.41) < 0.02), rim = Math.max(...bowl.map((p) => p.y)), middle = Math.max(...bowl.filter((p) => Math.abs(p.x) < 0.03).map((p) => p.y));
  assert.ok(rim - middle > 0.03, `${rim} ${middle}`);
  const xs = points('fork').filter((p) => Math.abs(p.z + 0.5) < 0.02).map((p) => p.x).sort((a, b) => a - b); assert.equal(xs.slice(1).filter((x, i) => x - xs[i] > 0.02).length, 3);
});
