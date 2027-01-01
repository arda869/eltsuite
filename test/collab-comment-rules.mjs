import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { get, onValue, ref, set, update, runTransaction } from 'firebase/database';

if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw Error('A disposable Realtime Database emulator is required.');
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({
  projectId: 'demo-collab-comment-rules',
  database: { host, port: Number(port), rules: await readFile('database.rules.json', 'utf8') },
});
try {
  const owner = env.authenticatedContext('owner').database();
  const alice = env.authenticatedContext('alice').database();
  const bob = env.authenticatedContext('bob').database();
  const peer = env.authenticatedContext('peer').database();
  const viewer = env.authenticatedContext('viewer').database();
  const outsider = env.authenticatedContext('outsider').database();
  const path = 'collab/doc';
  const thread = `${path}/c/first`;
  const reply = `${thread}/r/reply1`;
  await env.withSecurityRulesDisabled(async (ctx) => {
    await set(ref(ctx.database(), 'collabAccess/doc'), {
      read: { owner: true, alice: true, bob: true, viewer: true },
      edit: { owner: true },
      comment: { owner: true, alice: true, bob: true },
      peer: { peer: true },
      flags: { owner: true },
    });
    await set(ref(ctx.database(), 'collabAccess/copy/edit/owner'), true);
  });

  // The provider can still create a document, write updates, compact, and copy it.
  await assertSucceeds(runTransaction(ref(owner, `${path}/init`), (v) => v || { at: 1 }));
  await assertSucceeds(set(ref(owner, `${path}/snap`), { s: 'snapshot', by: 'owner', at: 1 }));
  await assertSucceeds(set(ref(owner, `${path}/u/u1`), { by: 'owner', u: 'delta' }));
  await assertSucceeds(update(ref(owner, path), { snap: { s: 'compact', by: 'owner', at: 2 }, 'u/u1': null }));
  await assertSucceeds(update(ref(owner, 'collab/copy'), { snap: { s: 'copy', by: 'copy', at: 3 }, init: { at: 3 } }));

  await assertSucceeds(set(ref(alice, thread), { by: 'alice', name: 'Alice', text: 'First', quote: 'quote', at: 1 }));
  await assertFails(set(ref(bob, `${path}/c/spoof`), { by: 'alice', text: 'Spoof' }));
  await assertFails(set(ref(viewer, `${path}/c/viewer`), { by: 'viewer', text: 'Viewer' }));
  await assertFails(set(ref(outsider, `${path}/c/outsider`), { by: 'outsider', text: 'Outsider' }));
  await assertFails(set(ref(bob, thread), { by: 'bob', text: 'Replace' }));
  await assertFails(update(ref(bob, thread), { text: 'Changed', edited: 2 }));
  await assertFails(set(ref(bob, thread), null));
  // An editor must not inherit a broad parent write permission after a snapshot exists.
  await assertFails(update(ref(owner, thread), { text: 'Owner overwrite', edited: 2 }));
  await assertFails(set(ref(owner, thread), null));
  await assertFails(set(ref(alice, `${thread}/by`), 'bob'));
  await assertSucceeds(update(ref(alice, thread), { text: 'Edited', edited: 2 }));

  await assertSucceeds(set(ref(bob, reply), { by: 'bob', name: 'Bob', text: 'Reply', at: 3 }));
  await assertFails(set(ref(alice, `${thread}/r/spoof`), { by: 'bob', text: 'Spoof' }));
  await assertFails(update(ref(alice, reply), { text: 'Changed', edited: 4 }));
  await assertFails(set(ref(alice, reply), null));
  await assertSucceeds(update(ref(bob, reply), { text: 'Edited reply', edited: 4 }));
  await assertSucceeds(update(ref(bob, thread), { resolved: true, resolvedBy: 'bob', resolvedAt: 5 }));
  await assertFails(set(ref(alice, `${thread}/resolvedBy`), 'bob'));
  await assertSucceeds(update(ref(alice, thread), { resolved: false }));
  // One reaction a person, on a comment and on a reply.
  await assertSucceeds(set(ref(bob, `${thread}/re/bob`), 'heart'));
  await assertSucceeds(set(ref(owner, `${reply}/re/owner`), 'thumbsup'));
  await assertSucceeds(set(ref(bob, `${thread}/re/bob`), null));
  await assertFails(set(ref(bob, `${thread}/re/alice`), 'heart'));
  await assertFails(set(ref(viewer, `${thread}/re/viewer`), 'heart'));
  await assertFails(set(ref(outsider, `${thread}/re/outsider`), 'heart'));
  await assertFails(set(ref(peer, `${thread}/re/peer`), 'heart'));
  await assertFails(set(ref(bob, `${thread}/re/bob`), 'x'.repeat(33)));
  await assertFails(set(ref(bob, `${thread}/re/bob`), 3));
  await assertFails(set(ref(bob, `${path}/c/none/re/bob`), 'heart'));
  await assertFails(set(ref(bob, `${path}/c/preset`), { by: 'bob', text: 'With somebody’s reaction', re: { alice: 'heart' } }));
  await assertFails(set(ref(bob, `${thread}/r/preset`), { by: 'bob', text: 'With somebody’s reaction', re: { alice: 'heart' } }));
  // A comment about a whole picture or table, and a place kept for one that had none.
  const spot = { tab: 'default', a: '{}', b: '{}' };
  await assertSucceeds(set(ref(alice, `${path}/c/picture`), { by: 'alice', name: 'Alice', text: 'Is it ours?', quote: '', at: 1, about: 'picture', spot }));
  await assertFails(set(ref(alice, `${path}/c/other`), { by: 'alice', text: 'About something else', about: 'page' }));
  await assertSucceeds(update(ref(bob, thread), { resolved: true, resolvedBy: 'bob', resolvedAt: 6, spot }));
  await assertFails(set(ref(alice, `${thread}/spot`), { ...spot, a: '{"moved":1}' }));
  await assertFails(set(ref(alice, `${thread}/spot`), null));
  await assertFails(set(ref(viewer, `${reply}/spot`), spot));
  await assertSucceeds(set(ref(bob, reply), null));

  await assertSucceeds(set(ref(owner, `${path}/flags/shared`), true));
  await assertSucceeds(set(ref(peer, `${path}/c/peer`), { by: 'peer', text: 'Shared peer' }));
  await assertFails(set(ref(peer, thread), null));
  await assertSucceeds(set(ref(peer, `${thread}/re/peer`), 'heart'));
  await assertSucceeds(set(ref(alice, thread), null));
  if ((await get(ref(owner, thread))).exists()) throw Error('Own thread deletion did not remove the thread.');

  // A kept version can be given a name by anyone who can edit; nothing else in it ever changes.
  const version = `${path}/versions/v1`;
  await assertSucceeds(set(ref(owner, version), { name: 'Kept', by: 'owner', author: 'Owner', at: 1, content: '{}', layout: '{}' }));
  await assertSucceeds(set(ref(owner, `${version}/name`), 'Before the test'));
  await assertFails(set(ref(owner, `${version}/name`), null));
  await assertFails(set(ref(owner, `${version}/name`), 'x'.repeat(101)));
  await assertFails(set(ref(owner, `${version}/content`), '{"changed":true}'));
  await assertFails(set(ref(owner, version), null));
  await assertFails(set(ref(owner, `${path}/versions/none/name`), 'No such version'));
  await assertFails(set(ref(viewer, `${version}/name`), 'Viewer'));
  await assertFails(set(ref(outsider, `${version}/name`), 'Outsider'));
  // Who reads the comments: everybody who can comment, suggest or edit. Somebody who can only view reads the text and not them.
  const db = (who) => env.authenticatedContext(who).database(), at = (key, part = '') => `collab/${key}${part && '/' + part}`, now = Date.now(), all = ['u', 'snap', 'aw', 'who', 'ids', 'init', 'versions', 'flags/shared'];
  await env.withSecurityRulesDisabled(async (ctx) => {
    const one = { c: { said: { by: 'owner', text: 'For a colleague', r: { r1: { by: 'editor', text: 'I agree' } } }, done: { by: 'owner', text: 'Settled', resolved: true } }, snap: { s: 'text' }, init: { at: 1 }, u: { u1: { by: 'owner', u: 'x' } }, who: { owner: { name: 'Owner' } }, versions: { v1: { name: 'A' } } };
    await update(ref(ctx.database()), {
      'collabAccess/talk': { read: { owner: true, editor: true, suggester: true, commenter: true, viewer: true, cover: now + 60_000, late: now - 1000 }, edit: { owner: true, editor: true, cover: now + 60_000, late: now - 1000 }, suggest: { suggester: true }, comment: { owner: true, editor: true, suggester: true, commenter: true, cover: now + 60_000, late: now - 1000 }, flags: { owner: true } },
      'collabAccess/talk~llearner': { read: { owner: true, learner: true }, edit: { owner: true }, comment: { owner: true }, peer: { mate: true }, flags: { owner: true, learner: true } },
      'collabAccess/talk~gone': { read: { owner: true, learner: true }, edit: { owner: true }, comment: { owner: true } },
      'collab/talk': one, 'collab/talk~llearner': one, 'collab/talk~gone': one,
    });
  });
  for (const who of ['owner', 'editor', 'suggester', 'commenter', 'cover']) for (const part of ['c', 'c/said', 'c/said/text', 'c/done', '', ...all]) await assertSucceeds(get(ref(db(who), at('talk', part))));
  for (const part of all) await assertSucceeds(get(ref(db('viewer'), at('talk', part))));
  for (const part of ['c', 'c/said', 'c/said/text', 'c/said/r/r1', 'c/done', '']) for (const who of ['viewer', 'late', 'outsider']) await assertFails(get(ref(db(who), at('talk', part))));
  for (const part of all) for (const who of ['late', 'outsider']) await assertFails(get(ref(db(who), at('talk', part))));
  // What a teacher writes on a learner's own copy, or a group's, reaches them, also when they may only read the copy.
  for (const key of ['talk~llearner', 'talk~gone']) for (const part of ['c', 'snap']) await assertSucceeds(get(ref(db('learner'), at(key, part))));
  await assertFails(get(ref(db('mate'), at('talk~llearner', 'c'))));
  await assertFails(get(ref(db('mate'), at('talk~llearner', 'snap'))));
  await assertSucceeds(set(ref(db('learner'), at('talk~llearner', 'flags/shared')), true));
  for (const part of ['c', 'snap', 'u', 'who']) await assertSucceeds(get(ref(db('mate'), at('talk~llearner', part))));
  // The list reaches whoever listens to it, and nobody else.
  const heard = (who) => new Promise((f) => onValue(ref(db(who), at('talk', 'c')), (s) => f(Object.keys(s.val() ?? {}).length), () => f('refused'), { onlyOnce: true }));
  if (await heard('commenter') !== 2 || await heard('viewer') !== 'refused') throw Error('Listening to the comments does not follow who can read them.');
  console.log('Collab comment author permissions and provider writes passed.');
} finally {
  await env.cleanup();
}
