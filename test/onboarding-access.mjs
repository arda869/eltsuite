// Actual new-account/profile writes under the production Firestore rules, in an emulator only.
import { readFileSync, unlinkSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const deps = process.env.ONBOARDING_TEST_DEPS ? createRequire(process.env.ONBOARDING_TEST_DEPS + '/package.json') : require;
const { build } = deps('esbuild');
const { initializeTestEnvironment, assertFails } = deps('@firebase/rules-unit-testing');
const { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } = deps('firebase/firestore');
if (!process.env.FIRESTORE_EMULATOR_HOST) throw Error('Disposable Firestore emulator required.');
const env = await initializeTestEnvironment({ projectId: process.env.ONBOARDING_TEST_PROJECT || 'demo-ai-access', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
const output = 'test/.onboarding-built.mjs';
const storage = new Map();
globalThis.sessionStorage = { getItem: k => storage.get(k) || null, setItem: (k,v) => storage.set(k,String(v)), removeItem: k => storage.delete(k) };
try {
  await build({ stdin: { contents: "export * from './src/lib/teacherProfile'; export { joinWithCode, readCode } from './src/lib/codes';", resolveDir: process.cwd(), loader: 'ts' }, outfile: output, bundle: true, format: 'esm', platform: 'node', external: ['firebase/firestore', 'react'], plugins: [{ name: 'session', setup(b) {
    b.onResolve({filter: /^firebase\/firestore$/}, () => ({path: deps.resolve('firebase/firestore'), external: true}));
    b.onResolve({filter: /^\.\/firebase$/}, () => ({path: 'firebase', namespace: 'session'}));
    b.onResolve({filter: /^\.\/learners$/}, () => ({path: 'learners', namespace: 'session'}));
    b.onLoad({filter: /.*/, namespace: 'session'}, a => ({contents: a.path === 'firebase' ? 'export const db=globalThis.onboardingDb;export const auth={get currentUser(){return globalThis.onboardingUser}};' : 'export const isLearnerEmail=(email)=>String(email||"").endsWith("@learners.lesson-lit.firebaseapp.com");', loader: 'js'}));
  }}] });
  const admin = async fn => env.withSecurityRulesDisabled(c => fn(c.firestore()));
  const as = async (uid, email, code = '') => {
    storage.clear(); if (code) storage.set('ll.inviteCode', code); storage.set('ll.newName', 'New Teacher');
    globalThis.onboardingDb = env.authenticatedContext(uid, { email, email_verified: true }).firestore();
    globalThis.onboardingUser = { uid, email, displayName: '' };
    const api = await import('./.onboarding-built.mjs?user=' + uid);
    return { api, user: globalThis.onboardingUser, db: globalThis.onboardingDb };
  };
  await admin(async db => {
    await setDoc(doc(db, 'inviteCodes', 'ABCD-EF23'), { maxUses: 1, uses: 0, usedBy: {}, expires: 0, by: 'admin' });
    await setDoc(doc(db, 'inviteCodes', 'ORGX-AB23'), { org: 'school', maxUses: 1, uses: 0, usedBy: {}, expires: 0, by: 'admin' });
    await setDoc(doc(db, 'orgs', 'school'), { name: 'School', adminEmails: ['admin@example.com'], teachers: {}, limits: { teachers: 5 } });
    await setDoc(doc(db, 'inviteCodes', 'GONE-AB23'), { org: 'closed', orgName: 'Old School', maxUses: 5, uses: 0, usedBy: {}, expires: 0, by: 'admin' });
    await setDoc(doc(db, 'inviteCodes', 'MANY-AB23'), { org: 'school', orgName: 'School', maxUses: 2, uses: 0, usedBy: {}, expires: 0, by: 'admin' });
    await setDoc(doc(db, 'orgInvites', 'invite'), { org: 'school', email: 'invited@example.com', status: 'pending' });
  });
  const one = await as('fresh-teacher', 'fresh@example.com', 'ABCD-EF23');
  const results = await Promise.all([one.api.ensureProfile(one.user), one.api.ensureProfile(one.user), one.api.ensureProfile(one.user)]);
  assert(results.every(p => p.role === 'teacher'));
  assert.equal((await getDoc(doc(one.db, 'inviteCodes', 'ABCD-EF23'))).data().uses, 1, 'one invitation use despite repeated auth events');
  assert.deepEqual(Object.keys((await getDoc(doc(one.db, 'inviteCodes', 'ABCD-EF23'))).data().usedBy['fresh-teacher']), ['at'], 'the code has no names on it');
  await admin(async db => assert.equal((await getDoc(doc(db, 'inviteCodeUses', 'ABCD-EF23_fresh-teacher'))).data().email, 'fresh@example.com', 'its admins still know who used it'));
  for (const goal of ['lesson','materials','live','audio','study','team','']) {
    await one.api.saveTeacherGoal(one.user, goal);
    assert.equal((await getDoc(doc(one.db, 'users', one.user.uid))).data().teacherGoal, goal);
  }
  await one.api.ensureProfile(one.user);
  assert.equal((await getDoc(doc(one.db, 'users', one.user.uid))).data().onboarding, 'done', 'loading the profile never resets onboarding');
  assert.equal((await getDoc(doc(one.db, 'users', one.user.uid))).data().displayName, 'New Teacher');
  await assert.rejects(one.api.saveTeacherGoal(one.user, 'unknown'));
  const org = await as('org-teacher', 'org@example.com', 'ORGX-AB23');
  await org.api.ensureProfile(org.user); await org.api.saveTeacherGoal(org.user, 'audio');
  assert.equal((await getDoc(doc(org.db, 'accounts', org.user.uid))).data().org, 'school');
  assert((await getDoc(doc(org.db, 'orgs', 'school'))).data().teachers[org.user.uid]);
  const invited = await as('invited-teacher', 'invited@example.com');
  storage.set('ll.afterSignIn', '/invite/invite');
  await invited.api.ensureProfile(invited.user); await invited.api.saveTeacherGoal(invited.user, 'team');
  // The code of an organisation that has been removed: said plainly, and no account is made.
  const late = await as('late', 'late@example.com', 'GONE-AB23');
  await assert.rejects(late.api.ensureProfile(late.user), e => e instanceof late.api.NotInvited && e.say && e.message.includes('Old School'));
  assert.equal((await getDoc(doc(late.db, 'users', late.user.uid))).exists(), false);
  // A teacher who already has an account joins with the organisation's code, and it takes one use.
  const joining = await as('fresh-teacher', 'fresh@example.com');
  await joining.api.joinWithCode(await joining.api.readCode('many ab23'), { uid: 'fresh-teacher', name: 'Fresh', email: 'Fresh@example.com' });
  assert.equal((await getDoc(doc(joining.db, 'accounts', 'fresh-teacher'))).data().org, 'school');
  assert.equal((await getDoc(doc(joining.db, 'orgs', 'school'))).data().teachers['fresh-teacher'].email, 'fresh@example.com');
  assert.equal((await getDoc(doc(joining.db, 'inviteCodes', 'MANY-AB23'))).data().uses, 1);
  // An organisation's admins send an invitation again; who it is for, where and as what stay as they were.
  await admin(db => setDoc(doc(db, 'orgInvites', 'again'), { org: 'school', email: 'later@example.com', status: 'pending', mailed: 1 }));
  const orgAdmin = env.authenticatedContext('org-admin', { email: 'admin@example.com', email_verified: true }).firestore();
  await updateDoc(doc(orgAdmin, 'orgInvites', 'again'), { mailed: deleteField() });
  for (const change of [{ admin: true }, { org: 'another' }, { email: 'other@example.com' }, { status: 'accepted' }, { mailed: 1, admin: true }])
    await assertFails(updateDoc(doc(orgAdmin, 'orgInvites', 'again'), change));
  const denied = await as('uninvited', 'unknown@example.com');
  await assert.rejects(denied.api.ensureProfile(denied.user), e => e instanceof denied.api.NotInvited);
  assert.equal((await getDoc(doc(denied.db, 'users', denied.user.uid))).exists(), false);
  const exhausted = await as('exhausted', 'exhausted@example.com', 'ABCD-EF23');
  await assert.rejects(exhausted.api.ensureProfile(exhausted.user), e => e instanceof exhausted.api.NotInvited);
  await assertFails(updateDoc(doc(exhausted.db, 'users', one.user.uid), { onboarding: 'done' }));
  await assert.rejects(one.api.withSetupTimeout(new Promise(() => {}), 5), e => e.code === 'deadline-exceeded');
  // Open sign-up (2.19): off, an account needs an invitation; on, anyone may make a teacher account.
  // Everyone can read the switch; only a super admin can change it.
  const adminEmail = 'signup-admin@example.com';
  await admin(db => setDoc(doc(db, 'superAdmins', adminEmail), {}));
  const signupAdmin = env.authenticatedContext('signup-admin', { email: adminEmail, email_verified: true }).firestore();
  const signupSetting = doc(signupAdmin, 'publicSettings', 'signup');
  const publicSetting = doc(env.unauthenticatedContext().firestore(), 'publicSettings', 'signup');
  await assertFails(setDoc(doc(denied.db, 'publicSettings', 'signup'), { open: true, at: serverTimestamp() }));
  assert.equal((await getDoc(publicSetting)).exists(), false);
  await assertFails(setDoc(signupSetting, { open: true, at: serverTimestamp(), by: adminEmail }));
  await setDoc(signupSetting, { open: false, at: serverTimestamp() });
  const stillClosed = await as('closed-signup', 'closed@example.com');
  await assert.rejects(stillClosed.api.ensureProfile(stillClosed.user), e => e instanceof stillClosed.api.NotInvited);
  await setDoc(signupSetting, { open: true, at: serverTimestamp() });
  assert.equal((await getDoc(publicSetting)).data().open, true);
  const open = await as('open-signup', 'open@example.com');
  assert.equal((await open.api.ensureProfile(open.user))?.role, 'teacher');
  const learnerTry = await as('open-learner', 'open-learner@example.com');
  await assertFails(setDoc(doc(learnerTry.db, 'users', 'open-learner'), { role: 'learner', displayName: 'X', email: 'open-learner@example.com' }));
  await setDoc(signupSetting, { open: false, at: serverTimestamp() });
  console.log('Onboarding rules passed: fresh invitation/code/org accounts, one-time setup, all goals and skip, persistent completion, unauthorised access denied, and Open sign-up off and on.');
} finally {
  try { unlinkSync(output); } catch {}
  delete globalThis.onboardingDb; delete globalThis.onboardingUser; delete globalThis.sessionStorage;
  await env.cleanup();
}
