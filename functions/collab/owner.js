// Whose a shared document's words are. They are in the Realtime Database under a key (`docKey`), and they belong to
// the one record they were made for: a file (sharedDocs/{id}) or a class (its collabs/{docKey}). Any other record
// that names the key is not asked who may open the words, and deleting it leaves them alone.
// The answer is kept in collabAccessIndex/{key}, which only the server writes: `owner` is the record and whose it
// was, `links` the classes the same document is used in too. For a document from before this was kept, it is the
// record that was made first, by the time Firestore itself put on it.
const HOUR = 3600_000;
const scans = new WeakMap();
const ms = time => time?.toMillis?.() ?? Infinity;

/** The key of a document. A key with a "~" is one copy of a class's document (a group's, a learner's), never a record's own. */
export const documentKey = key => typeof key === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(key);
export const teachersOf = c => [c?.teacherId, ...Object.entries(c?.coTeachers ?? {}).filter(([, t]) => t?.role === 'co').map(([uid]) => uid)].filter(Boolean);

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

/** Before a file's words are deleted with it: are they its own? */
export async function ownsWords(db, realtime, key, file) {
  const kept = await ownerOf(db, realtime, key, { record: `sharedDocs/${file.id}`, by: file.owner, made: ms(file.createTime) });
  return kept?.owner.record === `sharedDocs/${file.id}` && kept.owner.by === file.owner;
}
