import { FieldValue } from 'firebase-admin/firestore';
import { kindsIn, messageRules, young } from './class-rules.js';
import { keepBefore } from './kept.js';

// What the rules can't see: firestore.rules reads what a page says is in a message, and this looks inside. A learner's
// message with something their class doesn't allow is taken back, as if they had deleted it themselves.

/** The messages settings of a learner's class, with their organisation's limits; null for a learner in no class. */
export async function rulesOfLearner(db, learnerId, classId) {
  const id = classId ?? (await db.collection('users').where('learnerId', '==', learnerId).limit(1).get()).docs[0]?.get('classId');
  if (typeof id !== 'string' || !id || id.includes('/')) return null;
  const c = (await db.doc(`classes/${id}`).get()).data();
  if (!c) return null;
  const org = typeof c.org === 'string' && c.org ? (await db.doc(`orgs/${c.org}`).get()).data()?.policy : null;
  return messageRules(c, org);
}

/** Whether anybody a call in this chat would bring together is in a class of under 13s: the class the chat belongs to, and
 *  the class each of its learners is in today. A chat can have learners of several classes, and a learner can move. */
export async function youngInChat(db, chat) {
  const keys = (chat.members ?? []).filter((k) => chat.roles?.[k] !== 'teacher'), classes = new Set([chat.classId]);
  for (let i = 0; i < keys.length; i += 30) for (const u of (await db.collection('users').where('learnerId', 'in', keys.slice(i, i + 30)).get()).docs) classes.add(u.get('classId'));
  return (await Promise.all([...classes].filter((id) => typeof id === 'string' && id && !id.includes('/')).map((id) => db.doc(`classes/${id}`).get()))).some((c) => young(c.data()));
}

export async function checkMessage(db, chatId, msgId, m) {
  if (m?.role !== 'learner' || m.deleted) return false;
  const kinds = kindsIn(m).filter((k) => k !== 'voice'); // a voice note can't be hidden from the rules
  if (!kinds.length) return false;
  const r = await rulesOfLearner(db, m.by);
  if (!r || !kinds.some((k) => r.no.includes(k))) return false;
  const chat = db.doc(`chats/${chatId}`), ref = chat.collection('msgs').doc(msgId);
  return db.runTransaction(async (tx) => {
    const [c, now] = await Promise.all([tx.get(chat), tx.get(ref)]);
    if (!now.exists || now.get('deleted') || !kindsIn(now.data()).some((k) => r.no.includes(k))) return false;
    tx.update(ref, { ...keepBefore(tx, c, now), deleted: true, content: null, text: '', key: {}, share: null, blocks: 0, ...(now.get('att') ? { att: null } : {}) });
    if (c.exists) tx.update(chat, { searchRev: FieldValue.increment(1), ...(c.get('last')?.id === msgId ? { last: { ...c.get('last'), text: 'Message deleted', mentions: [], deleted: true } } : {}) });
    return true;
  });
}
