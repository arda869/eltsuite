import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getFirestore } from 'firebase-admin/firestore';
import { getDatabase } from 'firebase-admin/database';
import { isDeepStrictEqual } from 'node:util';
import { syncNotebookAccess } from './notebook.js';
import { coveringNow } from '../learning/cover-rules.js';
import { documentKey, linkCounts, ownerOf, stillTheirs, teachersOf } from './owner.js';

const RTDB = 'https://lesson-lit-default-rtdb.asia-southeast1.firebasedatabase.app';
const safeKey = key => typeof key === 'string' && /^[A-Za-z0-9_~-]{1,150}$/.test(key);
// `until`: a cover teacher's last moment, in the place of `true`. Whoever has the document in another way too keeps `true`.
const add = (map, uid, until) => { if (uid && safeKey(uid)) map[uid] = until && map[uid] !== true ? Math.max(until, map[uid] ?? 0) : true; };
// `edit` writes the shared text directly. `suggest` doesn't: those changes go through saveSuggestions (suggest.js), which
// checks them first. `peerSuggest` is the same for a group mate, while the learner shares the document with the group.
const empty = () => ({ read: {}, edit: {}, suggest: {}, comment: {}, peer: {}, peerSuggest: {}, flags: {} });

function grant(access, uid, role, until) {
  add(access.read, uid, until);
  if (role === 'edit') add(access.edit, uid, until);
  if (role === 'suggest') add(access.suggest, uid, until);
  if (role !== 'view') add(access.comment, uid, until);
}

export async function sharedDocumentAccess(db, data) {
  const access = empty();
  if (!data || data.deletedAt || data.purgingAt || data.purgeRequestedAt) return access;
  grant(access, data.owner, 'edit');
  add(access.flags, data.owner);
  for (const [uid, member] of Object.entries(data.members ?? {})) {
    if (['edit', 'suggest', 'comment', 'view'].includes(member?.role)) grant(access, uid, member.role);
  }
  for (const [classId, classGrant] of Object.entries(data.classes ?? {})) {
    if (!safeKey(classId) || !['edit', 'suggest', 'comment', 'view'].includes(classGrant?.role)) continue;
    const cls = await db.doc(`classes/${classId}`).get();
    if (!cls.exists) continue;
    const c = cls.data();
    grant(access, c.teacherId, 'edit');
    for (const [uid, teacher] of Object.entries(c.coTeachers ?? {})) {
      if (teacher?.role === 'co') grant(access, uid, 'edit');
      else if (teacher?.role === 'viewer') grant(access, uid, 'view');
    }
    for (const [uid, t] of coveringNow(c)) grant(access, uid, 'edit', t.until);
    const members = await cls.ref.collection('members').get();
    for (const member of members.docs) grant(access, member.id, classGrant.role);
  }
  return access;
}

// Claim the document revision in the index first. A newer event can then see every key
// claimed by an older event and revoke keys that no longer belong to the document.
async function writeAccess(realtime, baseKey, entries, revision) {
  const version = revision || Date.now();
  const indexRef = realtime.ref(`collabAccessIndex/${baseKey}`);
  let previous = {};
  const claimed = await indexRef.transaction(current => {
    if (current?.version > version) return undefined;
    previous = current?.keys ?? {};
    return { ...(current?.owner ? { owner: current.owner, links: current.links ?? null, kept: current.kept ?? null } : {}), keys: Object.fromEntries(Object.keys(entries).map(key => [key, true])), version };
  });
  if (claimed?.committed === false) return { skipped: true };
  const keys = new Set([...Object.keys(previous), ...Object.keys(entries)]);
  for (const key of keys) {
    const access = entries[key] ?? empty();
    await realtime.ref(`collabAccess/${key}`).transaction(current =>
      current?.version > version ? undefined : { ...access, version });
  }
  return { keys: Object.keys(entries).length };
}

const fileRecord = file => ({ record: `sharedDocs/${file.id}`, by: file.get('owner'), made: file.createTime?.toMillis?.() });
const isOwner = (kept, record, by) => !!kept?.owner && kept.owner.record === record && kept.owner.by === by;
function addGrants(entries, more) {
  for (const [key, grants] of Object.entries(more)) {
    if (!entries[key]) entries[key] = grants;
    else for (const capability of Object.keys(grants)) for (const [uid, until] of Object.entries(grants[capability])) add(entries[key][capability], uid, until === true ? undefined : until);
  }
}

export async function syncSharedDocumentAccess(db, realtime, docId, changedAt = 0) {
  const snapshot = await db.doc(`sharedDocs/${docId}`).get();
  if (!snapshot.exists) return { skipped: true };
  const data = snapshot.data();
  if (!documentKey(data.docKey)) return { skipped: true };
  // Only the file the words were made for says who may open them.
  const kept = await ownerOf(db, realtime, data.docKey, fileRecord(snapshot));
  if (!isOwner(kept, `sharedDocs/${docId}`, data.owner)) return { skipped: true };
  const access = await sharedDocumentAccess(db, data);
  const entries = { [data.docKey]: access };
  if (!data.deletedAt && !data.purgingAt && !data.purgeRequestedAt) {
    for (const classId of Object.keys(data.classes ?? {})) {
      if (!safeKey(classId)) continue;
      const registry = await db.doc(`classes/${classId}/collabs/${data.docKey}`).get();
      if (!registry.exists) continue;
      const inline = await inlineDocumentAccess(db, classId, { ...registry.data(), docKey: data.docKey });
      addGrants(entries, inline);
    }
  }
  return writeAccess(realtime, data.docKey, entries, Math.max(changedAt, snapshot.updateTime?.toMillis?.() ?? 0));
}

const withTeachers = (access, teachers) => { for (const [uid, until] of teachers) { grant(access, uid, 'edit', until); add(access.flags, uid, until); } return access; };
const memberId = member => member.get('learnerId') || member.id;

export async function inlineDocumentAccess(db, classId, registry) {
  const cls = await db.doc(`classes/${classId}`).get();
  if (!cls.exists || !registry) return {};
  const c = cls.data();
  const teachers = [...teachersOf(c).map(uid => [uid]), ...coveringNow(c).map(([uid, t]) => [uid, t.until])];
  const members = (await cls.ref.collection('members').get()).docs;
  const sets = (await cls.ref.collection('groupSets').orderBy('createdAt').get()).docs;
  const set = sets.find(s => s.id === registry.groupSet) ?? sets[0];
  const groups = set?.get('groups') ?? [];
  const base = registry.docKey;
  if (!documentKey(base)) return {};
  const modes = Array.isArray(registry.modes) ? registry.modes : ['edit'];
  const learnerRole = modes.includes('edit') ? 'edit' : modes.includes('suggest') ? 'suggest' : modes.includes('comment') ? 'comment' : 'view';
  const access = withTeachers(empty(), teachers);
  const entries = { [base]: access };
  const template = withTeachers(empty(), teachers);
  entries[`${base}~t`] = template;
  for (const [uid, until] of teachers) entries[`${base}~p${uid}`] = withTeachers(empty(), [[uid, until]]);
  if (registry.scope === 'class') {
    for (const member of members) grant(access, member.id, learnerRole);
  } else if (registry.scope === 'group') {
    const assigned = new Set();
    for (const group of groups) {
      if (!safeKey(group.id)) continue;
      const groupAccess = withTeachers(empty(), teachers);
      for (const member of members) if ((group.members ?? []).includes(memberId(member))) {
        grant(groupAccess, member.id, learnerRole);
        assigned.add(member.id);
      }
      entries[`${base}~g${group.id}`] = groupAccess;
    }
    for (const member of members) if (!assigned.has(member.id)) {
      const key = `${base}~l${memberId(member)}`;
      if (safeKey(key)) entries[key] = withTeachers(empty(), teachers);
      if (entries[key]) grant(entries[key], member.id, learnerRole);
    }
  } else if (registry.scope === 'solo') {
    for (const member of members) {
      const id = memberId(member);
      const key = `${base}~l${id}`;
      if (!safeKey(key)) continue;
      const own = withTeachers(empty(), teachers);
      grant(own, member.id, learnerRole);
      add(own.flags, member.id);
      const group = groups.find(g => (g.members ?? []).includes(id));
      for (const peer of members) {
        if (peer.id !== member.id && (group?.members ?? []).includes(memberId(peer))) {
          add(own.peer, peer.id);
          if (modes.includes('suggest')) add(own.peerSuggest, peer.id);
        }
      }
      entries[key] = own;
    }
  }
  return entries;
}

export async function syncInlineDocumentAccess(db, realtime, classId, baseKey, changedAt = 0) {
  if (!safeKey(classId) || !documentKey(baseKey)) return { skipped: true };
  const snap = await db.doc(`classes/${classId}/collabs/${baseKey}`).get();
  const registry = snap.exists ? { ...snap.data(), docKey: baseKey } : null;
  const teacher = registry && (await db.doc(`classes/${classId}`).get()).data()?.teacherId;
  const kept = await ownerOf(db, realtime, baseKey, teacher ? { record: `classes/${classId}`, by: teacher, made: snap.createTime?.toMillis?.() ?? Date.now() } : null);
  if (kept?.owner.record.startsWith('sharedDocs/')) return syncSharedDocumentAccess(db, realtime, kept.owner.record.slice(11), changedAt);
  const entries = kept ? await classDocumentAccess(db, realtime, baseKey, kept, classId) : {};
  return writeAccess(realtime, baseKey, entries, Math.max(changedAt, snap.updateTime?.toMillis?.() ?? 0));
}

/** A class's own document, in that class and in the others it is used in too (“The same one”, when a task is copied).
    Another class counts while its teacher teaches the class the document belongs to; once that class has gone, when
    it still counted then. */
async function classDocumentAccess(db, realtime, baseKey, kept, classId) {
  const home = kept.owner.record.slice(8), links = kept.links ?? {}, entries = {};
  const owner = (await db.doc(`classes/${home}`).get()).data();
  const there = stillTheirs(kept, owner);
  for (const id of new Set([home, ...Object.keys(links), classId])) {
    const uid = (await db.doc(`classes/${id}`).get()).data()?.teacherId ?? null;
    const counts = !!uid && (id === home ? there : linkCounts(kept, owner, id, uid));
    if (id !== home && there && (links[id] ?? null) !== (counts ? uid : null)) await realtime.ref(`collabAccessIndex/${baseKey}/links/${id}`).set(counts ? uid : null);
    const registry = counts && await db.doc(`classes/${id}/collabs/${baseKey}`).get();
    if (registry && registry.exists) addGrants(entries, await inlineDocumentAccess(db, id, { ...registry.data(), docKey: baseKey }));
  }
  return entries;
}

export async function refreshClassDocumentAccess(db, realtime, classId, changedAt = 0) {
  const cls = await db.doc(`classes/${classId}`).get();
  const registry = await cls.ref.collection('collabs').get();
  for (const entry of registry.docs) await syncInlineDocumentAccess(db, realtime, classId, entry.id, changedAt);
  const shared = await db.collection('sharedDocs').where(`classes.${classId}.role`, 'in', ['edit', 'suggest', 'comment', 'view']).get();
  for (const file of shared.docs) await syncSharedDocumentAccess(db, realtime, file.id, changedAt);
}

export const sharedDocumentAccessChanged = onDocumentWritten({ document: 'sharedDocs/{docId}', region: 'us-central1', maxInstances: 10, retry: true }, async event => {
  const before = event.data?.before.data(), after = event.data?.after.data();
  if (before && after && ['docKey','owner','members','classes','deletedAt','purgingAt','purgeRequestedAt'].every(key => isDeepStrictEqual(before[key], after[key]))) return;
  const beforeKey = event.data?.before.get('docKey');
  const afterKey = event.data?.after.get('docKey');
  const db = getFirestore(), realtime = getDatabase(undefined, RTDB);
  const changedAt = Date.parse(event.time ?? '') || Date.now();
  if (documentKey(beforeKey) && beforeKey !== afterKey) {
    const kept = await ownerOf(db, realtime, beforeKey, fileRecord(event.data.before));
    if (isOwner(kept, `sharedDocs/${event.params.docId}`, before.owner)) await writeAccess(realtime, beforeKey, {}, changedAt);
  }
  if (event.data?.after.exists) await syncSharedDocumentAccess(db, realtime, event.params.docId, changedAt);
});

export const inlineDocumentAccessChanged = onDocumentWritten({ document: 'classes/{classId}/collabs/{baseKey}', region: 'us-central1', maxInstances: 10, retry: true }, event =>
  syncInlineDocumentAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, event.params.baseKey, Date.parse(event.time ?? '') || Date.now()));

export const sharedClassMemberAccessChanged = onDocumentWritten({ document: 'classes/{classId}/members/{uid}', region: 'us-central1', maxInstances: 10, retry: true }, async event => {
  await syncNotebookAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, Date.parse(event.time ?? '') || Date.now());
  await refreshClassDocumentAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, Date.parse(event.time ?? '') || Date.now());
});

export const sharedClassGroupsChanged = onDocumentWritten({ document: 'classes/{classId}/groupSets/{setId}', region: 'us-central1', maxInstances: 10, retry: true }, event =>
  refreshClassDocumentAccess(getFirestore(), getDatabase(undefined, RTDB), event.params.classId, Date.parse(event.time ?? '') || Date.now()));
