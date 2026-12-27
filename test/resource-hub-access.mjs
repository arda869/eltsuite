import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-resource-hub',
  firestore: { host: '127.0.0.1', port: 8080, rules: await readFile('firestore.rules', 'utf8') },
});
const owner = env.authenticatedContext('owner', { email: 'ardanurioglu@gmail.com', email_verified: true }).firestore();
const teacher = env.authenticatedContext('teacher', { email: 'teacher@example.com', email_verified: true }).firestore();
const other = env.authenticatedContext('other', { email: 'other@example.com', email_verified: true }).firestore();
const learner = env.authenticatedContext('learner', { email: 'learner@learners.lesson-lit.firebaseapp.com', email_verified: true }).firestore();
const visitor = env.unauthenticatedContext().firestore();
let checks = 0;
async function yes(label, promise) { await assertSucceeds(promise); checks++; console.log('PASS', label); }
async function no(label, promise) { await assertFails(promise); checks++; console.log('PASS', label); }
try {
  await env.withSecurityRulesDisabled(async admin => {
    const db = admin.firestore();
    for (const uid of ['teacher', 'other']) {
      await setDoc(doc(db, 'users', uid), { role: 'teacher' });
      await setDoc(doc(db, 'accounts', uid), { suspended: false });
    }
    await setDoc(doc(db, 'users', 'learner'), { role: 'learner' });
    await setDoc(doc(db, 'accounts', 'learner'), { suspended: false });
    await setDoc(doc(db, 'resourceHubMetrics', 'edition'), { views: 2, uniqueViews: 1 });
    await setDoc(doc(db, 'resourceHubMetrics', 'edition', 'actors', 'teacher'), { views: 2 });
  });
  await yes('Owner creates private resource draft', setDoc(doc(owner, 'resourceHubDrafts', 'draft'), { title: 'Draft' }));
  await no('Teacher cannot read private resource draft', getDoc(doc(teacher, 'resourceHubDrafts', 'draft')));
  await no('Learner cannot read private resource draft', getDoc(doc(learner, 'resourceHubDrafts', 'draft')));
  await yes('Owner publishes resource edition', setDoc(doc(owner, 'resourceHubPublished', 'edition'), { title: 'Published' }));
  await yes('Teacher reads published resource', getDoc(doc(teacher, 'resourceHubPublished', 'edition')));
  await no('Learner cannot read published resource', getDoc(doc(learner, 'resourceHubPublished', 'edition')));
  await no('Visitor cannot read published resource', getDoc(doc(visitor, 'resourceHubPublished', 'edition')));
  await no('Teacher cannot change published resource', updateDoc(doc(teacher, 'resourceHubPublished', 'edition'), { title: 'Forged' }));
  // Pick of the week: a super admin chooses it in Publishing; teachers read it.
  const pick = { activityId: 'upr-001', note: 'It works because the questions are about them.', chosenAt: 1, chosenBy: 'owner' };
  await yes('Owner sets Pick of the week', setDoc(doc(owner, 'resourceHubSettings', 'pick'), pick));
  await yes('Teacher reads Pick of the week', getDoc(doc(teacher, 'resourceHubSettings', 'pick')));
  await no('Learner cannot read Pick of the week', getDoc(doc(learner, 'resourceHubSettings', 'pick')));
  await no('Visitor cannot read Pick of the week', getDoc(doc(visitor, 'resourceHubSettings', 'pick')));
  await no('Teacher cannot set Pick of the week', setDoc(doc(teacher, 'resourceHubSettings', 'pick'), { ...pick, note: 'Forged' }));
  await no('Owner cannot add other Hub settings', setDoc(doc(owner, 'resourceHubSettings', 'other'), pick));
  await no('Pick of the week holds only its four fields', setDoc(doc(owner, 'resourceHubSettings', 'pick'), { ...pick, extra: true }));
  // Pictures of a published activity's first pages: the super admin saves them, teachers read them.
  const pages = { pages: ['data:image/jpeg;base64,AAAA'], count: 2, edition: 3, madeAt: 1 };
  await yes('Owner saves page pictures', setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), pages));
  await yes('Teacher reads page pictures', getDoc(doc(teacher, 'resourceHubPreviews', 'upr-001')));
  await no('Learner cannot read page pictures', getDoc(doc(learner, 'resourceHubPreviews', 'upr-001')));
  await no('Visitor cannot read page pictures', getDoc(doc(visitor, 'resourceHubPreviews', 'upr-001')));
  await no('Teacher cannot save page pictures', setDoc(doc(teacher, 'resourceHubPreviews', 'upr-001'), pages));
  await no('Page pictures hold nothing more', setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), { ...pages, extra: true }));
  await no('Page pictures hold at most two pages', setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), { ...pages, pages: ['a', 'b', 'c'] }));
  await yes('Page pictures say which look and page they are of', setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), { ...pages, look: '1-a', print: '2-b' }));
  await yes('Page pictures say where a card starts', setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), { ...pages, start: 0.23 }));
  for (const start of ['0.2', -0.1, 1.2]) await no(`A card cannot start at ${start}`, setDoc(doc(owner, 'resourceHubPreviews', 'upr-001'), { ...pages, start }));
  // The first of them, for visitors: anyone opens one, only the super admin saves it.
  const first = { page: 'data:image/jpeg;base64,AAAA', publishedAt: 1, madeAt: 1, look: '1-a', print: '2-b' };
  await yes('Owner saves a first page for visitors', setDoc(doc(owner, 'resourceHubPublicPreviews', 'upr-001'), first));
  await yes('Visitor opens a first page', getDoc(doc(visitor, 'resourceHubPublicPreviews', 'upr-001')));
  await no('Visitor cannot list the first pages', getDocs(collection(visitor, 'resourceHubPublicPreviews')));
  await no('Visitor cannot save a first page', setDoc(doc(visitor, 'resourceHubPublicPreviews', 'upr-001'), first));
  await no('Teacher cannot save a first page', setDoc(doc(teacher, 'resourceHubPublicPreviews', 'upr-001'), first));
  await no('A first page for visitors holds nothing more', setDoc(doc(owner, 'resourceHubPublicPreviews', 'upr-001'), { ...first, notes: 'x' }));
  // Daily totals of use, for Most used this month: teachers read, nobody writes from a browser.
  await yes('Teacher reads daily use totals', getDoc(doc(teacher, 'resourceHubUsage', 'upr-001')));
  await no('Learner cannot read daily use totals', getDoc(doc(learner, 'resourceHubUsage', 'upr-001')));
  await no('Teacher cannot forge daily use totals', setDoc(doc(teacher, 'resourceHubUsage', 'upr-001'), { days: { '2026-12-01': 99 } }));
  await no('Owner cannot forge daily use totals', setDoc(doc(owner, 'resourceHubUsage', 'upr-001'), { days: { '2026-12-01': 99 } }));
  await yes('Owner saves immutable edition', setDoc(doc(owner, 'resourceHubPublished', 'edition', 'editions', '1'), { title: 'Published' }));
  await no('Owner cannot edit history', updateDoc(doc(owner, 'resourceHubPublished', 'edition', 'editions', '1'), { title: 'Changed' }));
  await yes('Owner creates private collection draft', setDoc(doc(owner, 'resourceHubCollectionsDrafts', 'upr'), { title: 'Uncontrolled Practice' }));
  await no('Teacher cannot read collection draft', getDoc(doc(teacher, 'resourceHubCollectionsDrafts', 'upr')));
  await yes('Owner publishes collection edition', setDoc(doc(owner, 'resourceHubCollectionsPublished', 'upr'), { title: 'Uncontrolled Practice' }));
  await yes('Teacher reads published collection', getDoc(doc(teacher, 'resourceHubCollectionsPublished', 'upr')));
  await no('Learner cannot read published collection', getDoc(doc(learner, 'resourceHubCollectionsPublished', 'upr')));
  await yes('Teacher saves own shelves', setDoc(doc(teacher, 'resourceHubUserState', 'teacher'), { savedIds: ['upr-001'] }));
  await yes('Teacher reads own shelves', getDoc(doc(teacher, 'resourceHubUserState', 'teacher')));
  await no('Other teacher cannot read shelves', getDoc(doc(other, 'resourceHubUserState', 'teacher')));
  await no('Learner cannot create shelves', setDoc(doc(learner, 'resourceHubUserState', 'learner'), { savedIds: [] }));
  await yes('Owner reads aggregate activity usage', getDoc(doc(owner, 'resourceHubMetrics', 'edition')));
  await no('Teacher cannot read aggregate activity usage', getDoc(doc(teacher, 'resourceHubMetrics', 'edition')));
  await no('Visitor cannot read aggregate activity usage', getDoc(doc(visitor, 'resourceHubMetrics', 'edition')));
  await no('Owner cannot forge aggregate activity usage', setDoc(doc(owner, 'resourceHubMetrics', 'edition'), { views: 1000 }));
  await no('Teacher cannot forge aggregate activity usage', setDoc(doc(teacher, 'resourceHubMetrics', 'edition'), { views: 1000 }));
  await no('Owner cannot read individual usage records', getDoc(doc(owner, 'resourceHubMetrics', 'edition', 'actors', 'teacher')));
  assert.equal(checks, 54);
  console.log(`${checks} Resource Hub access checks passed`);
} finally { await env.cleanup(); }
