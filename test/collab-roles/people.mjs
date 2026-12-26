// People in one Collab document, each in a browser of their own: signed in for real, with the real rules, and a line to
// the services that can be cut for one person at a time. What each page says and holds is noted as it changes.
import { createRequire } from 'node:module';
import { createServer, connect } from 'node:net';
import { readFile } from 'node:fs/promises';
import * as Y from 'yjs';
import { PORTS, PROJECT } from './emulators.mjs';

Object.assign(process.env, { FIRESTORE_EMULATOR_HOST: `127.0.0.1:${PORTS.firestore}`, FIREBASE_DATABASE_EMULATOR_HOST: `127.0.0.1:${PORTS.database}`, FIREBASE_AUTH_EMULATOR_HOST: `127.0.0.1:${PORTS.auth}`, GCLOUD_PROJECT: PROJECT });
const LIVE = 'https://demo-collab-roles.firebaseio.com';
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const { initializeApp } = require('firebase-admin/app'), { getFirestore, FieldValue } = require('firebase-admin/firestore'), { getDatabaseWithUrl } = require('firebase-admin/database'), { getAuth } = require('firebase-admin/auth');
initializeApp({ projectId: PROJECT });
export const db = getFirestore(), rt = getDatabaseWithUrl(LIVE), gone = FieldValue.delete();
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(what, look, ms = 20000) { const end = Date.now() + ms; for (;;) { const v = await look(); if (v) return v; if (Date.now() > end) throw Error(`Waited too long for ${what}`); await wait(60); } }

export const NAMES = { arda: 'Arda Kaya', lena: 'Lena Park', omar: 'Omar Haddad', priya: 'Priya Shah', mia: 'Mia Reed' };
export async function seed() {
  const rules = await fetch(`http://127.0.0.1:${PORTS.database}/.settings/rules.json?ns=demo-collab-roles`, { method: 'PUT', headers: { authorization: 'Bearer owner' }, body: await readFile(new URL('../../database.rules.json', import.meta.url), 'utf8') });
  if (!rules.ok) throw Error('The database rules were not taken: ' + await rules.text());
  for (const [uid, name] of Object.entries(NAMES)) {
    const learner = uid === 'mia', email = learner ? 'mia@learners.lesson-lit.firebaseapp.com' : `${uid}@example.test`;
    await getAuth().createUser({ uid, email, password: 'not-a-real-one', displayName: name, emailVerified: true }).catch((e) => { if (e.code !== 'auth/uid-already-exists') throw e; });
    await db.doc(`users/${uid}`).set(learner ? { role: 'learner', classId: 'c1', learnerId: 'mia', displayName: name } : { role: 'teacher', displayName: name, email, onboarding: 'done', teacherGoal: '' });
    if (!learner) await db.doc(`accounts/${uid}`).set({ email, name });
  }
  await db.doc('classes/c1').set({ name: 'B1 Evening', teacherId: 'arda', teacherIds: ['arda'], status: 'active', coTeachers: {} });
  await db.doc('classes/c1/members/mia').set({ learnerId: 'mia', name: 'Mia Reed' });
  await rt.ref('classOwners/c1').set('arda');
}

/** A line to one service that can be cut: open connections drop and new ones are refused. */
async function line(port) {
  const open = new Set(); let on = true;
  const server = createServer((a) => {
    if (!on) return a.destroy();
    const b = connect(port, '127.0.0.1'), end = () => { a.destroy(); b.destroy(); open.delete(end); };
    open.add(end); a.pipe(b); b.pipe(a);
    for (const s of [a, b]) { s.on('error', end); s.on('close', end); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { port: server.address().port, cut() { on = false; [...open].forEach((f) => f()); }, mend() { on = true; }, close() { on = false; [...open].forEach((f) => f()); server.close(); } };
}

export async function person(browser, base, uid) {
  const lines = Object.fromEntries(await Promise.all(Object.entries(PORTS).map(async ([k, p]) => [k, await line(p)])));
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] }), errors = [];
  await ctx.addInitScript((ports) => { window.__emulators = ports; }, Object.fromEntries(Object.entries(lines).map(([k, l]) => [k, l.port])));
  // Everything on the page that says what is going on, each time it changes.
  await ctx.addInitScript(() => {
    const notes = window.__notes = []; let last = '';
    const words = (s) => [...document.querySelectorAll(s)].map((e) => e.innerText?.trim()).filter(Boolean).join(' | ');
    const look = () => {
      const ed = document.querySelector('.cd-host .ProseMirror');
      const now = { page: !ed ? (words('.cant-open, .dp-msg, .inv-card, .empty-page, main') || '').slice(0, 260) : 'document', mode: words('.cd-mode, .cd-locked'), typing: ed?.getAttribute('contenteditable') ?? '', saved: document.querySelector('.cd-saved')?.getAttribute('data-state') ?? '', says: words('.cd-save-status, .conn-banner, .toast, [role=alert], .older-banner, .cd-lock-note'), has: ed?.innerText.length ? 1 : 0, focus: !!document.activeElement?.closest?.('.ProseMirror') };
      const j = JSON.stringify(now); if (j !== last) { last = j; notes.push({ at: Date.now(), ...now }); }
    };
    setInterval(look, 50);
  });
  const me = { uid, ctx, lines, errors, name: NAMES[uid], pages: [] };
  me.newPage = async () => { const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.setDefaultNavigationTimeout(120000); p.on('pageerror', (e) => errors.push(e.message.slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); }); me.pages.push(p); return p; };
  me.p = await me.newPage();
  await me.p.goto(base + '/404', { waitUntil: 'commit' });
  await me.p.waitForFunction(() => !!window.__signIn, null, { timeout: 120000 });
  for (let i = 0, ok = false; !ok; i++) ok = await me.p.evaluate((email) => window.__signIn(email), uid === 'mia' ? 'mia@learners.lesson-lit.firebaseapp.com' : `${uid}@example.test`).catch(async (e) => { if (i > 5) throw e; await wait(2000); return false; });
  me.off = async () => { Object.values(lines).forEach((l) => l.cut()); await ctx.setOffline(true); };
  me.on = async () => { Object.values(lines).forEach((l) => l.mend()); await ctx.setOffline(false); };
  // As pressing a link in the app: the page isn't loaded again.
  me.go = async (path, p = me.p) => { if (!p.url().startsWith(base) || !(await p.evaluate(() => !!window.__signIn).catch(() => false))) return void await p.goto(base + path, { waitUntil: 'commit' }); await p.evaluate((x) => { history.pushState({ idx: Date.now(), key: String(Math.random()) }, '', x); window.dispatchEvent(new PopStateEvent('popstate', { state: history.state })); }, path); await wait(150); };
  // The browser's own store can break as a file opens (FirestoreRecovery): counted, then “Try again” is pressed, as they would.
  me.broke = 0;
  me.mend = async (p = me.p) => { const again = p.locator('.firestore-recovery').getByRole('button', { name: 'Try again' }); if (!(await again.count().catch(() => 0))) return false; me.broke++; await again.click(); await p.waitForTimeout(1500); return true; };
  me.open = async (path, p = me.p) => { await me.go(path, p); for (let i = 0; ; i++) { try { return await ready(p, 15000); } catch (e) { if (i > 3) throw e; if (!(await me.mend(p))) await p.reload(); } } };
  me.close = async () => { await ctx.close(); Object.values(lines).forEach((l) => l.close()); };
  /** What this browser keeps for later: the document's unsaved words, read back as text. */
  me.kept = async (p = me.p) => (await p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('ll.collabDraft:')))).map(([k, v]) => ({ key: k, text: added(v) }));
  return me;
}
// The words in one unsaved change, which on its own may lean on text that isn't in it.
const added = (s) => { try { return Y.decodeUpdate(Uint8Array.from(Buffer.from(s, 'base64'))).structs.map((x) => x.content?.str ?? '').join(''); } catch { return '?'; } };

export const ready = async (p, ms = 90000) => { await p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor?.state.doc.textContent.length > 0, null, { timeout: ms }); await wait(500); };
export const ed = (p, f, arg) => p.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
/** The text in the open tab, with suggestions shown: {+name: words+} and [-name: words-]. */
export const text = (p) => p.evaluate(() => { const e = document.querySelector('.cd-host .ProseMirror')?.editor; if (!e) return null; const out = []; e.state.doc.descendants((n) => { if (!n.isTextblock) return true; let s = ''; n.forEach((c) => { const m = c.marks.find((x) => /^suggest/.test(x.type.name)); s += !m ? c.text ?? '' : m.type.name === 'suggestIns' ? `{+${m.attrs.name.split(' ')[0]}: ${c.text}+}` : `[-${m.attrs.name.split(' ')[0]}: ${c.text}-]`; }); out.push(s); return false; }); return out; });
export const plain = (lines) => (lines ?? []).join('\n').replace(/\{\+\w+: |\+\}|\[-\w+: |-\]/g, '');
export const cursorAfter = async (p, words) => { await ed(p, (e, w) => { let at = -1; e.state.doc.descendants((n, pos) => { if (at < 0 && n.isText && n.text.includes(w)) at = pos + n.text.indexOf(w) + w.length; }); e.commands.focus(); e.commands.setTextSelection(at); }, words); await wait(200); };

let n = 0;
const P = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
export const START = ['The school trip leaves from the front gate at nine.', 'Learners bring a packed lunch and a bottle of water.', 'Parents sign the form by Friday.'];
/** A new document of Arda's, shared with the others in the roles given. */
export async function newDoc(roles, more = {}) {
  const id = `trip${Date.now().toString(36)}${n++}`, members = Object.fromEntries(Object.entries(roles).map(([u, r]) => [u, typeof r === 'string' ? { role: r, name: NAMES[u], kind: u === 'mia' ? 'learner' : 'teacher' } : r]));
  await db.doc(`sharedDocs/${id}`).set({ owner: 'arda', ownerName: NAMES.arda, title: 'School trip', kind: 'doc', docKey: 'f' + id, textSize: 10.5, members, memberIds: Object.keys(members), path: '', ...more });
  await until('access to the new document', async () => (await rt.ref(`collabAccess/f${id}/edit/arda`).get()).val());
  return id;
}
export const writeStart = (p) => ed(p, (e, c) => { e.commands.setContent({ type: 'doc', content: c }); }, START.map(P));
export const setRole = async (id, uid, role) => { const r = db.doc(`sharedDocs/${id}`), m = { ...(await r.get()).get('members') }; if (role) m[uid] = { ...(m[uid] ?? { name: NAMES[uid], kind: 'teacher' }), role }; else delete m[uid]; await r.update({ members: m, memberIds: Object.keys(m) }); };
export const access = async (key, uid) => { const v = (await rt.ref(`collabAccess/${key}`).get()).val() ?? {}; return ['read', 'comment', 'edit'].filter((k) => v[k]?.[uid]).pop() ?? 'none'; };
/** What the server holds, whoever is looking. */
export async function held(key) {
  const v = (await rt.ref(`collab/${key}`).get()).val() ?? {}, doc = new Y.Doc();
  const all = [v.snap?.s, ...Object.values(v.u ?? {}).map((x) => x.u)].filter(Boolean).map((s) => Uint8Array.from(Buffer.from(s, 'base64')));
  all.forEach((u) => Y.applyUpdate(doc, u));
  const out = []; const walk = (x) => { if (x instanceof Y.XmlText) { out.push(x.toDelta().map((d) => { const m = (k) => Object.entries(d.attributes ?? {}).find(([x]) => x.startsWith(k))?.[1]?.name.split(' ')[0], i = m('suggestIns'), g = m('suggestDel'); return typeof d.insert !== 'string' ? '' : i ? `{+${i}: ${d.insert}+}` : g ? `[-${g}: ${d.insert}-]` : d.insert; }).join('')); } else x.toArray().forEach(walk); };
  const tabs = ['default', ...doc.getArray('tabList').toArray().map((t) => t?.id ?? t?.get?.('id')).filter((x) => x && x !== 'default').map((x) => 'tab-' + x)];
  for (const t of tabs) walk(doc.getXmlFragment(t));
  return { lines: out, by: Object.values(v.u ?? {}).map((x) => x.by), comments: Object.values(v.c ?? {}).map((c) => `${c.name}: ${c.text}`), shared: doc };
}
