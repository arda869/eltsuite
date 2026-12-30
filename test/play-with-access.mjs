// Who may say that they play (“Play with …”) in a copy of a task: the class's teachers, for themselves, and never a learner. On a disposable emulator.
// npx firebase-tools@14 emulators:exec --only database --project demo-play-with "node test/play-with-access.mjs"
import { readFile } from 'node:fs/promises';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { ref, set, update } from 'firebase/database';
const [host, port] = process.env.FIREBASE_DATABASE_EMULATOR_HOST.split(':');
const env = await initializeTestEnvironment({ projectId: 'demo-play-with', database: { host, port: Number(port), rules: await readFile('database.rules.json', 'utf8') } });
await env.withSecurityRulesDisabled((c) => update(ref(c.database()), { 'classOwners/c1': 'tea', 'classTeachers/c1/co': true, 'copies/c1/t1/who/mia': 'g-1' }));
const as = (uid) => env.authenticatedContext(uid).database(), here = (uid, x = {}) => ({ n: uid, ...x }), at = (uid, copy) => ref(as(uid), `copies/c1/t1/c/${copy}/p/${uid}`);
for (const copy of ['g-1', 'l-mia', 'class']) { await assertSucceeds(set(at('tea', copy), here('tea', { plays: 5 }))); await assertSucceeds(set(at('co', copy), here('co', { plays: 6 }))); await assertSucceeds(update(at('tea', copy), { plays: null })); }
await assertFails(set(at('tea', 'g-1'), here('tea', { plays: 'yes' })));
for (const copy of ['g-1', 'l-mia']) { await assertSucceeds(set(at('mia', copy), here('mia'))); await assertFails(update(at('mia', copy), { plays: 1 })); await assertFails(set(at('mia', copy), here('mia', { plays: 1 }))); }
await assertFails(set(ref(as('mia'), 'copies/c1/t1/c/g-1/p/tea/plays'), 9)); await assertFails(set(ref(as('mia'), 'copies/c1/t1/c/g-1/p/tea'), null));
await assertFails(set(at('other', 'g-1'), here('other', { plays: 1 })));
await env.cleanup(); console.log('PASS only the class’s teachers can say that they play'); process.exit(0);
