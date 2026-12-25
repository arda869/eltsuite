// What learners wrote together while a task was taught live (src/lib/copyStore.ts) becomes each one's own answers:
// when the way of working changes, when the lesson ends, and once for lessons that ended before this was kept.
// It runs on the server, so it never waits for a learner's browser, or for the teacher's laptop to stay open.
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { isAnswered, questionIds, scoreQuestion, toMarkIds } from './question-core.js';
import { agreedPairResponses } from './calendar-pair-answers.js';
import { waitingFor } from './assessment.js';

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const plain = v => (Array.isArray(v) ? v.map(plain) : isObject(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, plain(v[k])])) : v);
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
/** A short print of a set of answers, to see later whether the learner has changed them. */
export const printOf = responses => { const s = JSON.stringify(plain(responses ?? {})); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { a = (a * 33) ^ s.charCodeAt(i); b = (b * 31) ^ s.charCodeAt(i); } return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };
const some = responses => Object.values(responses ?? {}).some(isAnswered);

/** The answers in a copy, as they are saved for a learner (readAnswers in src/lib/copies.ts). */
export function answersIn(saved) {
  const out = {};
  for (const [k, record] of Object.entries(saved ?? {})) {
    try { const v = JSON.parse(record.v); if (v !== null) out[decodeURIComponent(k)] = v; } catch { /* left out */ }
  }
  return out;
}

/** What to write for one learner, or null. Their own work is never changed: only an empty answer is filled, or one
 *  that came from a copy (`shared`) and is still as it came. */
export function nextAnswer(mine, copy, theirs, done) {
  if (!some(theirs)) return null;
  const from = mine?.shared, own = mine?.responses ?? {};
  if (!from) {
    if (mine?.checked || mine?.checkedParts?.length || (some(own) && !same(own, theirs))) return null;
    return { responses: theirs, check: !!done };
  }
  if (Object.keys(mine.marks ?? {}).length || Object.keys(mine.corrections ?? {}).length) return null;
  if (mine.checked) {
    // Checked together, and since then opened again and checked again.
    if (from.copy !== copy || !done || !(done.at > (from.done ?? Infinity))) return null;
    return { responses: theirs, check: true };
  }
  // Parts of it checked alone, or opened again alone after it was checked together: theirs from then on.
  if (mine.checkedParts?.length || (from.done && !(done?.at > from.done))) return null;
  const untouched = printOf(own) === from.print;
  // Another copy of the task adds to what they had. Changed since by the learner: only what is missing.
  const responses = !untouched ? { ...theirs, ...own } : (from.seen ?? [from.copy]).every(c => c === copy) ? theirs : { ...own, ...theirs };
  const check = !!done && untouched;
  return same(responses, own) && !check ? null : { responses, check };
}

async function paperOf(root, taskRef, t) {
  const secret = taskRef.collection('private');
  const [body, key] = await Promise.all([t.restricted ? secret.doc('body').get() : null, secret.doc('key').get()]);
  const content = body ? body.get('content') : t.content, picks = {}, ids = [];
  const visit = node => { if (node?.type === 'randomPick' && node.attrs?.play === 'class' && node.attrs?.id) ids.push(String(node.attrs.id)); node?.content?.forEach(visit); };
  visit(content);
  await Promise.all(ids.map(async id => { const p = await root.collection('picks').doc(`${taskRef.id}_${id}`).get(); if (p.exists) picks[id] = { h: p.get('h') ?? [], b: p.get('b') ?? [] }; }));
  return { content, key: key.data() ?? {}, picks };
}

/** The same fields as when a learner checks alone (assessTaskForLearner). */
function checkedTogether({ content, key, picks }, responses, agreed, at, due) {
  const questions = questionIds(content, { ...responses, ...picks }), scored = { ...responses, ...agreed };
  const sum = questions.reduce((n, q) => { const s = scoreQuestion(key[q.id], scored[q.id]) ?? { got: 0, max: 0 }; return { score: n.score + s.got, total: n.total + s.max }; }, { score: 0, total: 0 });
  const toMark = toMarkIds(questions, key, responses);
  return { ...sum, ungradedIds: Object.keys(key).filter(id => key[id]?.ungraded), toMark, waiting: waitingFor(toMark, null, null), checked: true, submittedAt: at, late: !!due && at > due };
}

/** One task and its versions. `family`: its tasks, the main one first or not. Returns how many answers were written. */
async function keepTask(db, realtime, classId, item, familyId, family, now) {
  const root = db.doc(`classes/${classId}`), at = realtime.ref(`copies/${classId}/${familyId}`);
  const [who, was] = await Promise.all(['who', 'was'].map(async k => (await at.child(k).get()).val() ?? {}));
  const people = [...new Set([...Object.keys(who), ...Object.keys(was)])];
  if (!people.length) return 0;
  const shared = place => typeof place === 'string' && (place === 'class' || place.startsWith('g-')) ? place : null;
  const copies = {}, papers = {};
  // A group's name, so its work can be marked once, as the group's (src/lib/markWork.ts).
  let sets; const nameOf = async place => {
    sets ??= root.collection('groupSets').get();
    const group = (await sets).docs.flatMap(d => d.get('groups') ?? []).find(g => `g-${g.id}` === place), size = Object.values(who).filter(w => w === place).length;
    return group?.name ? String(group.name).replace(/^Pair (\d+)$/, size > 2 ? 'Group $1' : '$&') : 'Group';
  };
  const copyOf = id => copies[id] ??= (async () => { const c = at.child(`c/${id}`); const [r, done] = await Promise.all([c.child('r').get(), c.child('done').get()]); return { r: r.val() ?? {}, done: done.val() ?? {} }; })();
  let written = 0;
  await Promise.all(people.map(async uid => {
    const places = [...new Set([shared(was[uid]), shared(who[uid])].filter(Boolean))];
    if (!places.length) return;
    const member = await root.collection('members').doc(uid).get();
    if (!member.exists) return;
    const learnerId = member.get('learnerId');
    // The whole class has a place in a copy: only those who came to the lesson, or wrote in it, did the work.
    const came = (await root.collection('attendance').doc(`${item.id}_${uid}`).get()).exists;
    for (const place of places) for (const task of family) {
      const t = task.data();
      if (t.kind === 'section' || t.exam || (t.restricted && !(t.allowed ?? []).includes(learnerId))) continue;
      const copy = await copyOf(place), theirs = answersIn(copy.r[task.id]), done = copy.done[task.id];
      if (!some(theirs) || !(came || Object.values(copy.r[task.id]).some(x => x?.b === uid))) continue;
      const name = done ? await nameOf(place) : '';
      const taskRef = root.collection('items').doc(item.id).collection('tasks').doc(task.id);
      const paper = done ? await (papers[task.id] ??= paperOf(root, taskRef, t)) : null;
      const agreed = done ? await agreedPairResponses(root, task.id, uid, paper.key) : {};
      const ref = root.collection('answers').doc(`${task.id}_${uid}`);
      await db.runTransaction(async tx => {
        const snap = await tx.get(ref), mine = snap.exists ? snap.data() : null;
        if (mine?.itemId && mine.itemId !== item.id) return;
        // The copy they were in before this one is taken once, so it never goes over what came later.
        const seen = mine?.shared?.seen ?? [];
        if (place !== places.at(-1) && seen.includes(place)) return;
        const next = nextAnswer(mine, place, theirs, done);
        if (!next) return;
        const fields = {
          responses: next.responses, shared: { copy: place, seen: [...new Set([...seen, place])], print: printOf(next.responses), ...(next.check ? { done: done.at, name } : {}) }, updatedAt: FieldValue.serverTimestamp(),
          ...(next.check ? { ...checkedTogether(paper, next.responses, agreed, done.at ?? now, item.get('due')), attempts: (mine?.attempts ?? 0) + 1 } : {}),
        };
        if (snap.exists) tx.update(ref, { learnerUid: uid, learnerId, itemId: item.id, taskId: task.id, ...fields });
        else tx.set(ref, { learnerUid: uid, learnerId, itemId: item.id, taskId: task.id, checked: false, ...fields });
        written++;
      });
    }
  }));
  return written;
}

const familiesOf = docs => {
  const out = new Map();
  for (const d of docs) { const f = d.get('family') ?? d.id; out.set(f, [...(out.get(f) ?? []), d]); }
  return out;
};

/** Everything a lesson's learners wrote together, or only `taskIds` (main tasks). */
export async function keepSharedAnswers(db, realtime, classId, itemId, taskIds = null, now = Date.now()) {
  const itemRef = db.doc(`classes/${classId}`).collection('items').doc(itemId), item = await itemRef.get();
  if (!item.exists || item.get('type') === 'exam') return 0;
  const families = [...familiesOf((await itemRef.collection('tasks').get()).docs)].filter(([f]) => !taskIds || taskIds.includes(f));
  let written = 0;
  for (let n = 0; n < families.length; n += 5)
    written += (await Promise.all(families.slice(n, n + 5).map(([f, docs]) => keepTask(db, realtime, classId, item, f, docs, now)))).reduce((a, b) => a + b, 0);
  return written;
}

/** Lessons that ended before this was kept: once for each class, when a teacher opens Reports. */
export async function keepOldShared(db, realtime, classId, now = Date.now()) {
  const root = db.doc(`classes/${classId}`), mark = root.collection('serverState').doc('sharedAnswers');
  if ((await mark.get()).exists) return 0;
  const all = (await realtime.ref(`copies/${classId}`).get()).val() ?? {};
  const left = new Set(Object.keys(all).filter(f => all[f]?.who || all[f]?.was));
  const live = (await root.collection('live').doc('state').get()).data();
  let written = 0;
  if (left.size) for (const item of (await root.collection('items').get()).docs) {
    if (!left.size) break;
    if (item.get('type') === 'exam') continue;
    const here = [...familiesOf((await item.ref.collection('tasks').get()).docs)].filter(([f]) => left.has(f));
    here.forEach(([f]) => left.delete(f));
    if (live?.teaching && live.itemId === item.id) continue; // still being taught: the end of the lesson keeps it
    for (const [f, docs] of here) written += await keepTask(db, realtime, classId, item, f, docs, now);
  }
  await mark.set({ at: now });
  return written;
}

const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !/[/.#$[\]]/.test(v);
/** For the class's teachers. */
export async function keepForTeacher(db, realtime, auth, data) {
  const uid = auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  const { classId, itemId, taskIds } = data ?? {};
  if (!validId(classId) || (itemId != null && !validId(itemId)) || (taskIds != null && !(Array.isArray(taskIds) && taskIds.length <= 300 && taskIds.every(validId))))
    throw new HttpsError('invalid-argument', 'Choose a lesson.');
  const cls = await db.doc(`classes/${classId}`).get();
  if (!cls.exists || (cls.get('teacherId') !== uid && cls.get('coTeachers')?.[uid]?.role !== 'co')) throw new HttpsError('permission-denied', 'This class is not available to you.');
  return { kept: itemId ? await keepSharedAnswers(db, realtime, classId, itemId, taskIds ?? null) : await keepOldShared(db, realtime, classId) };
}
