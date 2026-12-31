// What a deleted or changed message said, where a teacher and a learner are both in the chat. No browser reads any of it:
// a report carries the copies that belong to it (functions/safety/reports.js), and they go after KEPT_FOR.
//   chats/{chat}/keptMsgs/{message}_{n}   the message just as it was, with `copy`: { msg, at, gone (deleted, not changed), taken (by our
//                                         server) }. n is `kept` on the message. The sender's page writes the copy in the same write
//                                         as the change, and firestore.rules refuses a change without one, or one that isn't exact.
//   chats/{chat}/keptMedia/{id}           its sound, file and pictures, moved here once the message can't come back with Undo
// They go with the chat, and so with its class (eraseChat), and with the sender's account. A report has copies of its own by then.
import { Timestamp } from 'firebase-admin/firestore';
import { teacherAndLearner } from './class-rules.js';

export const KEPT_FOR = 30 * 86400_000;
const okId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 200 && !x.includes('/') && !/^\.\.?$/.test(x);
const time = (t) => Number(t?.toMillis?.() ?? t ?? 0) || 0;

/** The pictures in a message, in the order they stand: ours (`media:` and an id) and, with `far`, GIFs from GIPHY by address. */
export function picturesIn(node, found = [], far = false) {
  const src = node?.attrs?.src, one = typeof src !== 'string' ? '' : far ? (/^https:\/\//.test(src) ? src : '') : src.startsWith('media:') && okId(src.slice(6)) ? src.slice(6) : '';
  if (one && !found.includes(one)) found.push(one);
  for (const c of Array.isArray(node?.content) ? node.content : []) picturesIn(c, found, far);
  return found;
}
const pieces = (id, n, most) => (okId(id) ? [id, ...Array.from({ length: Math.min(most, Number(n) || 0) }, (_, k) => `${id}_p${k}`)] : []);
/** The records in chats/{chat}/media that a message needs. */
export const mediaOf = (m) => [...pieces(m?.voice?.media, m?.voice?.parts, 4), ...pieces(m?.att?.media, m?.att?.parts, 40), ...picturesIn(m?.content)];

/** For a change our server makes to a message: keeps what it said, in the same transaction, and gives what goes on the message. */
export function keepBefore(tx, chat, m, extra = {}, now = Date.now()) {
  if (!chat?.exists || !teacherAndLearner(chat.data(), m.get('role') === 'teacher') || !m.exists || m.get('deleted') === true) return {};
  const kept = Number(m.get('kept') ?? 0) + 1;
  tx.set(chat.ref.collection('keptMsgs').doc(`${m.id}_${kept}`), { ...m.data(), copy: { msg: m.id, at: Timestamp.fromMillis(now), gone: true, taken: true, ...extra } });
  return { kept };
}

/** Moves a message's sound, file or pictures to where only our server reads, when the message was deleted or changed. */
export async function moveMedia(db, chatId, msgId, ids) {
  const chat = db.doc(`chats/${chatId}`), copies = ids.length ? (await chat.collection('keptMsgs').where('copy.msg', '==', msgId).get()).docs : [];
  if (!copies.length) return false;
  const last = copies.sort((a, b) => time(b.get('copy').at) - time(a.get('copy').at))[0];
  // One at a time: a record can be close to the most the database takes.
  for (const id of ids) {
    const m = await chat.collection('media').doc(id).get();
    if (!m.exists) continue;
    const batch = db.batch();
    batch.set(chat.collection('keptMedia').doc(id), { ...m.data(), keptAt: last.get('copy').at, keptBy: last.get('by') ?? '' });
    batch.delete(m.ref);
    await batch.commit();
  }
  return true;
}

/** The pictures of `was` that no message in the chat shows any more: out of everybody's reach. Voice notes and files go with voice-notes.js. */
export async function movePictures(db, chatId, msgId, was, is, wait = 0) {
  const still = picturesIn(is?.content), chat = db.doc(`chats/${chatId}`);
  let ids = picturesIn(was?.content).filter((id) => !still.includes(id));
  if (!ids.length || !teacherAndLearner((await chat.get()).data())) return false;
  if (wait) await new Promise((r) => setTimeout(r, wait)); // Undo
  const now = await chat.collection('msgs').select('content').get();
  for (const m of now.docs) { const used = picturesIn(m.get('content')); ids = ids.filter((id) => !used.includes(id)); }
  return moveMedia(db, chatId, msgId, ids);
}

/** The copies of one message, or of one person's messages in a chat, the oldest first. One whose words
 *  came back (it was deleted, then Undo) is left out. */
export async function copiesOf(chat, { msg, by }) {
  const all = (await (msg ? chat.collection('keptMsgs').where('copy.msg', '==', msg) : chat.collection('keptMsgs').where('by', '==', by)).get()).docs.map((d) => d.data());
  const ids = [...new Set(all.map((d) => d.copy.msg))], now = new Map();
  for (const id of ids) now.set(id, (await chat.collection('msgs').doc(id).get()).data());
  const says = (d) => JSON.stringify([d?.text ?? '', d?.content ?? null, d?.voice?.media ?? null, d?.att?.media ?? null, d?.share?.id ?? null, d?.file?.id ?? null, d?.place?.to ?? null], (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  // What it said after each copy: the next copy of the same message, or the message itself.
  return all.sort((a, b) => time(a.copy.at) - time(b.copy.at)).filter((d, i, l) => {
    const next = l.slice(i + 1).find((x) => x.copy.msg === d.copy.msg) ?? now.get(d.copy.msg);
    return !next || next.deleted === true || says(next) !== says(d);
  });
}

/** Copies older than KEPT_FOR go for good. A picture, sound or file that was never moved goes too, unless a message still has it. */
export async function clearOldCopies(db, now = Date.now(), most = 200) {
  const cut = Timestamp.fromMillis(now - KEPT_FOR);
  const old = (await db.collectionGroup('keptMsgs').where('copy.at', '<', cut).limit(most).get()).docs;
  for (const d of old) {
    const chat = d.ref.parent.parent, ids = mediaOf(d.data());
    if (ids.length) {
      const there = (await db.getAll(...ids.map((id) => chat.collection('media').doc(id)))).filter((m) => m.exists);
      if (there.length) {
        const used = new Set((await chat.collection('msgs').get()).docs.flatMap((m) => mediaOf(m.data())));
        for (const m of there) if (!used.has(m.id)) await m.ref.delete();
      }
    }
    await d.ref.delete();
  }
  const media = (await db.collectionGroup('keptMedia').where('keptAt', '<', cut).limit(most).get()).docs;
  for (const d of media) await d.ref.delete();
  return { copies: old.length, media: media.length };
}

/** The copies of what one person wrote, when their account goes for good. */
export async function clearCopiesBy(db, key) {
  try {
    for (const [name, field] of [['keptMsgs', 'by'], ['keptMedia', 'keptBy']]) for (const d of (await db.collectionGroup(name).where(field, '==', key).get()).docs) await d.ref.delete();
  } catch (e) {
    // The index is still being built, just after a release: these go with their thirty days.
    if (e?.code !== 9) throw e;
    console.error('kept_copies_wait_for_index');
  }
}
