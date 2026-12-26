// Names of who used an invitation code are moved off the code, once, with nothing lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepNamesApart } from '../notifications/code-uses.js';

function fakeDb(store) {
  const ref = (path) => ({ path, id: path.split('/').pop() });
  const collection = (name) => ({
    doc: (id) => ref(`${name}/${id}`),
    get: async () => ({ docs: Object.keys(store).filter((k) => k.startsWith(name + '/')).map((k) => ({ ref: ref(k), id: ref(k).id, data: () => structuredClone(store[k]) })) }),
  });
  return { collection, runTransaction: (fn) => fn({
    get: async (r) => ({ data: () => structuredClone(store[r.path]) }),
    set: (r, d) => { store[r.path] = d; },
    update: (r, d) => { for (const [k, v] of Object.entries(d)) { const [a, b] = k.split('.'); store[r.path][a][b] = v; } },
  }) };
}
test('names move to the admins’ list, and the code keeps only which accounts used it', async () => {
  const store = {
    'inviteCodes/AAAA-2222': { org: 'school', uses: 2, maxUses: 5, usedBy: { u1: { name: 'Tia', email: 'Tia@example.com', at: 5 }, u2: { at: 6 } } },
    'inviteCodes/BBBB-2222': { uses: 1, maxUses: 1, usedBy: { u3: { name: 'Uma', email: 'uma@example.com', at: 7 } } },
    'inviteCodes/CCCC-2222': { uses: 0, maxUses: 1 },
  };
  assert.equal(await keepNamesApart(fakeDb(store)), 2);
  assert.deepEqual(store['inviteCodes/AAAA-2222'], { org: 'school', uses: 2, maxUses: 5, usedBy: { u1: { at: 5 }, u2: { at: 6 } } });
  assert.deepEqual(store['inviteCodeUses/AAAA-2222_u1'], { code: 'AAAA-2222', org: 'school', uid: 'u1', name: 'Tia', email: 'tia@example.com', at: 5 });
  assert.deepEqual(store['inviteCodeUses/BBBB-2222_u3'], { code: 'BBBB-2222', org: null, uid: 'u3', name: 'Uma', email: 'uma@example.com', at: 7 });
  assert.equal(await keepNamesApart(fakeDb(store)), 0, 'nothing left to move');
});
