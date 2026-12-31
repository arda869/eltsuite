// What our server looks up about a teacher for the owner's own emails, and who may get one at all. Only what the filters and the
// words of an email need is read (filters.js `need`), and none of it is kept.
import { PLAN_WORDS } from './filters.js';
import { wantsNews } from './news-default.js';

const ms = (t) => (typeof t === 'number' ? t : t?.toMillis?.() ?? null);
const demo = (c) => !!c.demo || c.name === 'Demo class';
/** Why a teacher can't get one of these emails, or ''. `account`, `login`: null when there is none. */
export function whyNot(profile, account, login) {
  if (profile?.role !== 'teacher') return 'gone';
  if (account?.suspended === true || account?.deleted === true || account?.deletionRequested === true) return 'paused';
  if (!login || login.disabled) return 'gone';
  if (!login.email || login.email.endsWith('@learners.lesson-lit.firebaseapp.com') || login.emailVerified !== true) return 'unconfirmed';
  return wantsNews(profile) ? '' : 'news';
}
export const WHY_WORDS = { gone: 'has no account now', paused: 'account paused or being deleted', unconfirmed: 'email address not confirmed', news: 'news and tips are off', who: 'no longer matches “Who gets it”', only: 'this email’s own filters weren’t true', words: 'something the email needs was missing' };

/** The facts the filters ask about, for one teacher. */
export async function factsOf(db, uid, needs, { profile, account, login }) {
  const facts = { joined: ms(profile.createdAt) ?? (login?.created || null), tz: typeof profile.tz === 'string' && profile.tz ? profile.tz : null, plan: Object.hasOwn(PLAN_WORDS, account?.plan ?? '') ? account.plan : account?.org ? 'school' : 'free', org: typeof account?.org === 'string' && account.org ? account.org : null };
  const [visit, classes, files] = await Promise.all([
    needs.has('visit') ? db.doc(`usage/${uid}`).get() : null,
    needs.has('classes') || needs.has('lessons') || needs.has('taught') ? db.collection('classes').where('teacherId', '==', uid).get() : null,
    needs.has('files') || needs.has('lessons') ? db.collection('sharedDocs').where('owner', '==', uid).get() : null,
  ]);
  if (visit) facts.active = ms(visit.data()?.last);
  const all = classes?.docs.filter((c) => !demo(c.data())) ?? [], own = all.filter((c) => (c.data().status ?? 'active') === 'active');
  if (classes) {
    facts.classes = own.length; facts.learners = own.reduce((n, c) => n + Math.max(0, Number(c.data().learnerCount) || 0), 0);
    facts.className = own.map((c) => c.data()).sort((a, b) => (ms(b.createdAt) ?? 0) - (ms(a.createdAt) ?? 0))[0]?.name ?? '';
  }
  const mine = files?.docs.map((d) => d.data()).filter((d) => !d.deletedAt) ?? [];
  if (files) facts.made = [...new Set(mine.map((d) => d.kind))];
  if (needs.has('lessons')) facts.lessons = mine.filter((d) => d.kind === 'lesson').length + (await Promise.all(own.map((c) => c.ref.collection('items').where('type', '==', 'lesson').get()))).reduce((n, s) => n + s.docs.length, 0);
  // A class keeps when its last live lesson started.
  if (needs.has('taught')) facts.taught = (await Promise.all(classes.docs.filter((c) => !demo(c.data())).map((c) => c.ref.collection('live').doc('state').get()))).some((s) => !!s.data()?.startedAt);
  return facts;
}
/** What the chips and the “Show this only if” of an email are filled with. They always need the classes. */
export const fillOf = (profile, facts, orgName) => ({
  values: { firstName: String(profile.displayName ?? '').trim().split(/\s+/)[0] ?? '', orgName: orgName ?? '', className: facts.className ?? '', classes: String(facts.classes ?? 0), learners: String(facts.learners ?? 0) },
  facts: { hasClass: (facts.classes ?? 0) > 0, inOrg: !!facts.org },
});
/** One teacher, read afresh. */
export async function personOf(db, auth, uid) {
  const [profile, account, login] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get(), auth.get(uid)]);
  return { profile: profile.data() ?? null, account: account.data() ?? null, login };
}
/** Every teacher: { uid, profile, account, login }. */
export async function everyTeacher(db, auth) {
  const [profiles, accounts, logins] = await Promise.all([db.collection('users').where('role', '==', 'teacher').get(), db.collection('accounts').get(), auth.list()]);
  const acc = new Map(accounts.docs.map((d) => [d.id, d.data()])), log = new Map(logins.map((u) => [u.uid, u]));
  return profiles.docs.map((d) => ({ uid: d.id, profile: d.data(), account: acc.get(d.id) ?? null, login: log.get(d.id) ?? null }));
}
/** `f` for each, twenty at a time. */
export async function eachOf(list, f, at = 20) {
  const out = [];
  for (let i = 0; i < list.length; i += at) out.push(...(await Promise.all(list.slice(i, i + at).map(f))));
  return out;
}
/** Firebase's accounts, as this file wants them. */
export const loginsOf = (admin) => {
  const one = (u) => ({ uid: u.uid, email: String(u.email ?? '').toLowerCase(), emailVerified: u.emailVerified === true, disabled: u.disabled === true, created: Date.parse(u.metadata?.creationTime ?? '') || 0 });
  return {
    get: async (uid) => { try { return one(await admin.getUser(uid)); } catch (e) { if (e?.code === 'auth/user-not-found') return null; throw e; } },
    list: async () => { const out = []; let page; do { const r = await admin.listUsers(1000, page); out.push(...r.users.map(one)); page = r.pageToken; } while (page); return out; },
  };
};
