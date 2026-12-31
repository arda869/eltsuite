import { FieldValue } from 'firebase-admin/firestore';
import { pairOf } from '../safety/pairs.js';
import { hasWords, wordsIn } from '../safety/words.js';
import { isClassChat, kindsIn, messageRules, whyNot } from './class-rules.js';
import { saidIn } from './preview.js';
import { inChatNow } from '../learning/cover-rules.js';

// Send later. A message that waits is kept apart from its chat, in laterMessages/{id}, where only the person who wrote it
// can read it (firestore.rules). `at` is the moment it goes, and `due` is the same while it still waits. Here it is looked
// at again as if it were written now, then becomes an ordinary message: the chat, its notification and its search follow
// by themselves. What can't go keeps its words, with the reason in `why`.

export const WHY = {
  gone: 'You’re no longer in this chat, so your message wasn’t sent.',
  shut: 'You can only read this chat now, so your message wasn’t sent.',
  off: 'Messages were off at that time, so your message wasn’t sent.',
  teachers: 'Only teachers could write here at that time, so your message wasn’t sent.',
  hours: 'It was outside the times for messages in your class, so your message wasn’t sent.',
  who: 'Your class doesn’t allow messages to these people, so your message wasn’t sent.',
  reach: 'You couldn’t write to this person at that time, so your message wasn’t sent.',
  stopped: 'You couldn’t write to people at that time, so your message wasn’t sent.',
  words: 'Your message has words we don’t allow, so it wasn’t sent. Change it to send it.',
  kinds: 'Your message has something your class doesn’t allow, so it wasn’t sent. Change it to send it.',
};

/** The class a learner is in today, with its rules for messages and the lesson being taught now. */
async function learnerNow(db, key, chat, now) {
  const user = (await db.collection('users').where('learnerId', '==', key).limit(1).get()).docs[0], id = user?.get('classId');
  if (typeof id !== 'string' || !id || id.includes('/')) return null;
  const c = (await db.doc(`classes/${id}`).get()).data();
  if (!c) return null;
  const org = typeof c.org === 'string' && c.org ? (await db.doc(`orgs/${c.org}`).get()).data()?.policy : null;
  let live = '';
  if (isClassChat(chat) && chat.classId) {
    const s = (await db.doc(`classes/${chat.classId}/live/state`).get()).data();
    if (s?.teaching === true && typeof s.chat === 'string' && now - (s.updatedAt?.toMillis?.() ?? 0) < 10 * 60e3) live = s.chat;
  }
  return { active: (c.status ?? 'active') === 'active', rules: messageRules(c, org), live };
}

/** Sends one that is due, once: the message has the id of the one that waited, and both writes are one. */
export async function sendOne(db, ref, now = Date.now()) {
  const first = (await ref.get()).data();
  if (!first?.due) return null;
  const about = (await db.doc(`chats/${first.chat}`).get()).data(), learner = about?.roles?.[first.by] === 'learner';
  const mine = learner ? await learnerNow(db, first.by, about, now) : null;
  return db.runTransaction(async (tx) => {
    const chatRef = db.doc(`chats/${first.chat}`), [w, chat] = await Promise.all([tx.get(ref), tx.get(chatRef)]), m = w.data(), c = chat.data();
    // Sent, deleted or put off by its writer a moment ago.
    if (!m?.due || m.due > now) return null;
    const no = (why) => { tx.update(ref, { due: FieldValue.delete(), why: WHY[why] }); return { by: m.by, chat: m.chat, why: WHY[why] }; };
    if (!c || !inChatNow(c, m.by, now)) return no('gone');
    if (c.shut) return no('shut');
    if (c.off) return no('off');
    const alone = c.members.length === 1, two = c.members.length === 2;
    const [stop, words, pair, account] = await Promise.all([`writingStops/${m.by}`, 'filters/words', `blockedPairs/${two ? pairOf(...c.members) : '-'}`, `accounts/${m.by}`].map((x) => tx.get(db.doc(x))));
    if (two && pair.exists) return no('reach');
    if (Number(stop.get('until') ?? 0) > now || (!learner && account.get('suspended') === true)) return no('stopped');
    const bad = words.get('plain') ?? '';
    if (!alone && Object.values(c.roles ?? {}).includes('learner') && (hasWords(bad, m.text) || hasWords(bad, wordsIn(m.content)))) return no('words');
    if (learner && !alone) {
      if (!mine?.active) return no('shut');
      const why = whyNot(mine.rules, c, { now, live: mine.live });
      if (why) return no(why === 'lesson' ? 'off' : why);
    }
    if (learner && mine && kindsIn(m).some((k) => mine.rules.no.includes(k))) return no('kinds');
    const name = c.names?.[m.by] || m.name, mentions = (m.mentions ?? []).filter((k) => c.members.includes(k));
    tx.create(chatRef.collection('msgs').doc(ref.id), {
      by: m.by, name, role: learner ? 'learner' : 'teacher', at: now, text: m.text, content: m.content ?? null, key: {}, blocks: 0, mentions, replyTo: m.replyTo ?? null,
      ...(learner ? { has: kindsIn(m) } : {}),
    });
    tx.update(chatRef, { lastAt: now, last: { id: ref.id, text: saidIn(m).slice(0, 140), name, by: m.by, mentions } });
    tx.delete(ref);
    return { sent: true };
  });
}

/** Everything whose time has come. One that fails is tried again the next time. `tell` hears of each that couldn't go. */
export async function sendDue(db, tell = async () => {}, now = Date.now()) {
  const due = (await db.collection('laterMessages').where('due', '<=', now).orderBy('due').limit(300).get()).docs;
  let sent = 0;
  for (const d of due) {
    try {
      const r = await sendOne(db, d.ref, now);
      if (r?.sent) sent += 1;
      else if (r?.why) await tell(r, d.id);
    } catch (e) { console.error('A message to send later', d.id, e); }
  }
  return sent;
}
