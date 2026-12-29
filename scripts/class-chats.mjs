// Older chats, from before chats followed their class (functions/messaging/class-chat.js does it from then on): those of
// classes that were archived, deleted or erased can only be read, and teachers who stopped teaching a class are out of its
// chats. Nothing is erased. Once: a mark is left when every one is done, and a run that stopped half way starts again safely.
const MARK = 'jobs/classChatsShut';
const lower = (e) => String(e ?? '').toLowerCase();
/** `follow(db, classId, stopped)` puts one class's chats right (chatsFollowClass). `owner`: the email of the one who is always a super admin. */
export async function closeOldClassChats(db, follow, owner = '') {
  if ((await db.doc(MARK).get()).exists) return null;
  const chats = (await db.collection('chats').where('classId', '>', '').select('classId', 'kind', 'createdBy', 'members', 'roles').get()).docs.map((d) => d.data());
  const classes = new Map((await db.collection('classes').select('status', 'teacherId', 'coTeachers', 'org').get()).docs.map((d) => [d.id, d.data()]));
  // Admins write to learners of classes they never taught, so not teaching one says nothing about them.
  const [accounts, orgs, supers] = await Promise.all([db.collection('accounts').select('email').get(), db.collection('orgs').select('adminEmails', 'teachers').get(), db.collection('superAdmins').get()]);
  const emails = new Map(accounts.docs.map((d) => [d.id, lower(d.get('email'))])), every = new Set([lower(owner), ...supers.docs.map((d) => lower(d.id))].filter(Boolean)), admins = new Map();
  for (const o of orgs.docs) { admins.set(o.id, new Set((o.get('adminEmails') ?? []).map(lower))); for (const [k, t] of Object.entries(o.get('teachers') ?? {})) if (t?.email) emails.set(k, lower(t.email)); }
  const looksAfter = (k, c) => every.has(emails.get(k)) || !!admins.get(c.org)?.has(emails.get(k));

  const byClass = new Map();
  for (const g of chats) byClass.set(g.classId, [...(byClass.get(g.classId) ?? []), g]);
  let closed = 0, unsure = 0;
  for (const [id, list] of byClass) {
    const c = classes.get(id), stopped = new Set(), others = new Set();
    // Only a teacher of the class could start a chat with its learner, or a group with one. A colleague somebody else
    // added to a group may never have taught it: they stay, and are counted.
    if (c) for (const g of list) {
      if (g.createdBy === 'class' || g.members?.length < 2 || !g.members?.some((k) => g.roles?.[k] === 'learner')) continue;
      for (const k of g.members) if (g.roles?.[k] === 'teacher' && k !== c.teacherId && !c.coTeachers?.[k] && !looksAfter(k, c)) (g.kind === 'dm' || g.createdBy === k ? stopped : others).add(k);
    }
    unsure += [...others].filter((k) => !stopped.has(k)).length;
    if (!c || stopped.size || ['archived', 'deleted'].includes(c.status)) closed += await follow(db, id, [...stopped]);
  }
  await db.doc(MARK).set({ at: Date.now(), closed, unsure });
  return { closed, unsure };
}
