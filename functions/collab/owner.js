// Whose a shared document's words are. They are in the Realtime Database under a key (`docKey`), and they belong to
// the one record they were made for: a file (sharedDocs/{id}) or a class (its collabs/{docKey}). Any other record
// that names the key is not asked who may open the words, and deleting it leaves them alone.
// The answer is kept in collabAccessIndex/{key}, which only the server writes: `owner` is the record and whose it
// was, `links` the classes the same document is used in too. For a document from before this was kept, it is the
// record that was made first, by the time Firestore itself put on it.
import { hasTeacher } from '../orgs/no-teacher.js';

const HOUR = 3600_000;
const scans = new WeakMap();
const ms = time => time?.toMillis?.() ?? Infinity;

/** The key of a document. A key with a "~" is one copy of a class's document (a group's, a learner's), never a record's own. */
export const documentKey = key => typeof key === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(key);
export const teachersOf = c => [hasTeacher(c) && c.teacherId, ...Object.entries(c?.coTeachers ?? {}).filter(([, t]) => t?.role === 'co').map(([uid]) => uid)].filter(Boolean);

/** Every class that lists each document. Read at most once an hour, and only for a document whose owner isn't kept yet. */
async function classLists(db) {
  const kept = scans.get(db);
  if (kept && kept.at > Date.now() - HOUR) return kept.rows;
  const rows = new Map();
  for (const d of (await db.collectionGroup('collabs').select().get()).docs) {
    const classId = d.ref.path.match(/^classes\/([^/]+)\/collabs\/[^/]+$/)?.[1];
    if (classId) rows.set(d.id, [...(rows.get(d.id) ?? []), { record: `classes/${classId}`, made: ms(d.createTime) }]);
  }
  scans.set(db, { at: Date.now(), rows });
  return rows;
}

/** What is kept about a document: { owner: { record, by }, links, keys, version }, or null when no record has it.
    `me` is the record that asks: { record, by, made }. */
export async function ownerOf(db, realtime, key, me) {
  const ref = realtime.ref(`collabAccessIndex/${key}`);
  const kept = (await ref.get()).val();
  if (kept?.owner) return kept;
  const files = (await db.collection('sharedDocs').where('docKey', '==', key).get()).docs.map(d => ({ record: `sharedDocs/${d.id}`, by: d.get('owner'), made: ms(d.createTime) }));
  const all = new Map([...files, ...((await classLists(db)).get(key) ?? []), ...(me?.made ? [me] : [])].map(c => [c.record, c]));
  const found = [], classes = new Map();
  for (const c of [...all.values()].sort((a, b) => a.made - b.made)) {
    if (c.record.startsWith('classes/')) classes.set(c.record, (await db.doc(c.record).get()).data());
    const by = c.by ?? classes.get(c.record)?.teacherId;
    if (by) found.push({ record: c.record, by });
  }
  if (!found.length) return null;
  const [owner, ...others] = found;
  const teachers = teachersOf(classes.get(owner.record));
  const links = Object.fromEntries(others.filter(o => o.record.startsWith('classes/') && teachers.includes(o.by)).map(o => [o.record.slice(8), o.by]));
  await ref.transaction(now => (now?.owner ? undefined : { ...now, owner, links }));
  return (await ref.get()).val();
}

/** A class is about to get another teacher (functions/orgs/leave-core.js). Its shared documents go with it, in this class
    and in the others they are used in, so nobody in them loses their work: `owner.heirs` and `kept` say who may have
    each class besides the teacher it had. Only the server hands a class over. Safe to run again. */
export async function handOverDocuments(db, realtime, classId, from, to) {
  if (!realtime || !from || !to || from === to) return;
  const cls = db.doc(`classes/${classId}`), teacher = (await cls.get()).data()?.teacherId;
  for (const entry of (await cls.collection('collabs').get()).docs) {
    if (!documentKey(entry.id)) continue;
    const known = await ownerOf(db, realtime, entry.id, { record: `classes/${classId}`, by: teacher, made: entry.createTime?.toMillis?.() ?? Date.now() });
    if (!known?.owner?.record?.startsWith('classes/')) continue; // a file's words follow the file
    const home = known.owner.record.slice(8), owner = (await db.doc(`classes/${home}`).get()).data(), links = {};
    for (const [id, by] of Object.entries(known.links ?? {})) if (id === classId || home === classId) if (linkCounts(known, owner, id, by)) links[id] = by;
    await realtime.ref(`collabAccessIndex/${entry.id}`).transaction(now => {
      if (!now) return now; // not read yet: the database asks again with what it has
      if (!now.owner) return undefined;
      const kept = { ...now.kept };
      for (const [id, by] of Object.entries(links)) kept[id] = { ...kept[id], [by]: true, ...(id === classId ? { [to]: true } : {}) };
      return { ...now, ...(home === classId ? { owner: { ...now.owner, heirs: { ...now.owner.heirs, [to]: true } } } : {}), ...(Object.keys(kept).length ? { kept } : {}) };
    });
  }
}
/** Whether the class a document belongs to still has a teacher it was made or handed over for. */
export const stillTheirs = (kept, owner) => !!owner && (owner.teacherId === kept.owner.by || kept.owner.heirs?.[owner.teacherId] === true);
/** Whether another class the document is used in counts: `uid` teaches it, and teaches the document's own class, or had the class handed over. */
export const linkCounts = (kept, owner, id, uid) => (stillTheirs(kept, owner) ? teachersOf(owner).includes(uid) || kept.kept?.[id]?.[uid] === true : kept.links?.[id] === uid);

/** Before a file's words are deleted with it: are they its own? */
export async function ownsWords(db, realtime, key, file) {
  const kept = await ownerOf(db, realtime, key, { record: `sharedDocs/${file.id}`, by: file.owner, made: ms(file.createTime) });
  return kept?.owner.record === `sharedDocs/${file.id}` && kept.owner.by === file.owner;
}
