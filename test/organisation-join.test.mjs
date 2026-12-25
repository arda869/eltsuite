// Joining, moving between and removing organisations, with the app's own code. The rules are in test/org-access.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { appCode } from './app-code.mjs';

const app = await appCode("export { acceptInvite, onlyAdmin, orgNow, removeOrg, setTeacherOrg, staysAdmin } from './src/lib/admin'; export { codeProblem, joinWithCode, readCode } from './src/lib/codes'; export { friendlyAuthError } from './src/lib/authErrors';");
const { put, get, faults } = app;
const tia = { uid: 'tia', name: 'Tia', email: 'Tia@example.com' };
const start = async (admins = ['tia@example.com', 'zed@example.com']) => {
  faults();
  await put('orgs/h', { name: 'Harbour School', adminEmails: admins, teachers: { tia: { name: 'Tia', email: 'tia@example.com' }, zed: { name: 'Zed', email: 'zed@example.com' } } });
  await put('orgs/r', { name: 'Riverside', adminEmails: ['rob@example.com'], teachers: {} });
  await put('accounts/tia', { org: 'h', plan: 'free' });
  await put('orgInvites/i1', { org: 'r', orgName: 'Riverside', email: 'tia@example.com', name: 'Tia', status: 'pending' });
  await put('inviteCodes/RIVR-AB23', { org: 'r', orgName: 'Riverside', maxUses: 2, uses: 0, usedBy: {}, expires: 0 });
};

test('accepting an invitation takes a teacher out of the organisation they were in, and out of its admins', async () => {
  await start();
  const from = await app.orgNow('tia');
  assert.equal(from.name, 'Harbour School');
  await app.acceptInvite({ id: 'i1', ...(await get('orgInvites/i1')) }, tia, from);
  assert.deepEqual(Object.keys((await get('orgs/h')).teachers), ['zed']);
  assert.deepEqual((await get('orgs/h')).adminEmails, ['zed@example.com']);
  assert.equal((await get('orgs/r')).teachers.tia.invite, 'i1');
  assert.deepEqual((await get('orgs/r')).adminEmails, ['rob@example.com'], 'an invitation as a teacher makes nobody an admin');
  assert.equal((await get('accounts/tia')).org, 'r');
});
test('an organisation’s only admin is known before they leave', async () => {
  await start(['tia@example.com']);
  const from = await app.orgNow('tia');
  assert.equal(app.onlyAdmin(from, tia.email), true);
  assert.equal(app.onlyAdmin(from, 'zed@example.com'), false);
  await start();
  assert.equal(app.onlyAdmin(await app.orgNow('tia'), tia.email), false);
});
test('where a teacher is now: nowhere, somewhere, or not known because the connection failed', async () => {
  await start(); await put('accounts/uma', {});
  assert.equal(await app.orgNow('uma'), null);
  faults({ op: 'get', path: 'orgs/h', count: 1, code: 'unavailable' });
  await assert.rejects(app.orgNow('tia'), (e) => e.code === 'unavailable');
  faults({ op: 'get', path: 'orgs/h', count: 1, code: 'permission-denied' });
  assert.equal(await app.orgNow('tia'), null, 'an organisation that has been removed');
});
test('a teacher with an account joins with a code, and keeps what their account had', async () => {
  await start(); await put('accounts/uma', { plan: 'teacher' });
  await app.joinWithCode(await app.readCode('rivr ab23'), { uid: 'uma', name: 'Uma', email: 'uma@example.com' });
  assert.deepEqual(await get('accounts/uma'), { plan: 'teacher', org: 'r', code: 'RIVR-AB23' });
  const used = await get('inviteCodes/RIVR-AB23');
  assert.equal(used.uses, 1);
  assert.deepEqual(Object.keys(used.usedBy.uma), ['at'], 'anyone with the code can read it, so it has no names');
  const { at, ...kept } = await get('inviteCodeUses/RIVR-AB23_uma');
  assert.ok(at > 0); assert.deepEqual(kept, { code: 'RIVR-AB23', org: 'r', uid: 'uma', name: 'Uma', email: 'uma@example.com' });
  assert.equal((await get('orgs/r')).teachers.uma.code, 'RIVR-AB23');
});
test('a code that can’t be looked up is not called wrong', async () => {
  await start();
  assert.equal(await app.readCode('ZZZZ-ZZZZ'), null);
  faults({ op: 'get', path: 'inviteCodes', count: 1, code: 'unavailable' });
  const failed = await app.readCode('RIVR-AB23').catch((e) => e);
  assert.match(app.friendlyAuthError(failed), /No connection/);
});
test('removing an organisation closes its codes and takes back the invitations still waiting', async () => {
  await start();
  await put('orgInvites/i2', { org: 'r', email: 'old@example.com', status: 'accepted' });
  await put('inviteCodes/HARB-AB23', { org: 'h', maxUses: 2, uses: 0 });
  await app.removeOrg({ id: 'r', teachers: {} });
  assert.match(app.codeProblem(await app.readCode('RIVR-AB23')), /turned off/);
  assert.equal(await get('orgInvites/i1'), undefined);
  assert.equal((await get('orgInvites/i2')).status, 'accepted');
  assert.equal((await get('inviteCodes/HARB-AB23')).off, undefined, 'another organisation’s stay');
});
test('moving an admin to another organisation is known, to say so before it happens', async () => {
  await start();
  const from = await app.orgNow('tia'), to = { id: 'r', adminEmails: [] };
  assert.equal(app.staysAdmin(tia, from, to), true);
  assert.equal(app.staysAdmin(tia, from, from), false);
  assert.equal(app.staysAdmin({ email: 'kay@example.com' }, from, to), false);
  assert.equal(app.staysAdmin(tia, null, to), false);
});
test('moving teachers together leaves the ones already there as they were', async () => {
  const kay = { name: 'Kay', email: 'kay@example.com', title: 'Senior teacher', tags: ['t1'], gb: 5, trainer: true };
  await put('orgs/k', { name: 'Kestrel', plan: 'school', limitGb: 50, adminEmails: [], teachers: { kay } });
  const org = { id: 'k', ...(await get('orgs/k')) };
  await app.setTeacherOrg({ uid: 'kay', name: 'Kay', email: 'kay@example.com' }, org, org);
  assert.deepEqual((await get('orgs/k')).teachers.kay, kay);
});
