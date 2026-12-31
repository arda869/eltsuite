// Giving a PDF to a class. The learner's copy is made here, never by the browser that opens it: the answers are taken
// out of the boxes and kept where only teachers read them, and the file is looked through, its words that can be chosen
// and copied included, before a learner can open it. If one answer is still in it, nothing is given.
//
// The teacher's browser makes the file (the words cut out of its page, nothing else of the first file in it) and leaves
// it in the PDF's own private place. From there it goes to the class only when it has passed.
import { splitKey } from '../ai/import-question-core.js';

export class GiveError extends Error {
  constructor(code, message, reason) { super(message); this.code = code; this.reason = reason; }
}
const validId = v => typeof v === 'string' && v.length > 0 && v.length < 150 && !v.includes('/');
export const teaches = (cls, uid) => !!cls && (cls.teacherId === uid || cls.coTeachers?.[uid]?.role === 'co');

const plain = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** How wide a letter is beside the others, near enough to say which word stands where in a line. */
const wideAs = c => (/[ijlt.,;:'’|!()\[\] fr]/.test(c) ? 0.5 : /[mwMW@]/.test(c) ? 1.5 : /[A-Z]/.test(c) ? 1.2 : 1);

/** Each word of a page with its place, from pieces of text that may hold a whole line. */
export function wordsOf(items) {
  const out = [];
  for (const it of items) {
    const s = String(it.s ?? ''), all = [...s].reduce((n, c) => n + wideAs(c), 0) || 1;
    let at = 0, word = '', from = 0;
    const end = () => { if (word) out.push({ t: plain(word), x: it.x + (it.w * from) / all, w: (it.w * (at - from)) / all, y: it.y, h: it.h }); word = ''; };
    for (const c of s) { if (/\s/.test(c)) end(); else { if (!word) from = at; word += c; } at += wideAs(c); }
    end();
  }
  return out.filter(w => w.t);
}
const has = (text, answer) => !!answer && ` ${text} `.includes(` ${answer} `);
const bare = s => plain(s).replace(/ /g, ''), times = (s, v) => s.split(v).length - 1;
const inside = (w, b) => { const x = w.x + w.w / 2, y = w.y + w.h / 2; return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; };

/** What is wrong with a learner's copy, or '' when it holds no answers. `read`: { pages: [{ items, all }], more: other words
 *  in the file (its details, notes, links and attachments), files: how many files are inside it, scripts }.
 *  `boxes`: the answer boxes with their answers. `hidden`: the boxes only teachers see: { page, x, y, w, h, text }. */
export function answerLeft(read, boxes, hidden = []) {
  if (read.files) return 'files';
  const answers = [];
  const look = (n, at) => { const a = n?.attrs ?? {}; for (const v of [...(Array.isArray(a.answers) ? a.answers : []), a.answer, a.model]) if (typeof v === 'string' && plain(v)) answers.push({ v: plain(v), at }); n?.content?.forEach(c => look(c, at)); };
  for (const b of boxes) look(b, b.attrs ?? {});
  // What a page draws and doesn't show: the letters it has more of than can be read on it.
  const seen = read.pages.map(p => bare(p.items.map(i => i.s).join(''))), drawn = read.pages.map(p => bare(p.all ?? ''));
  const pages = read.pages.map(p => wordsOf(p.items)), more = plain((read.more ?? []).join(' '));
  for (const { v, at } of answers) {
    const words = pages[at.page] ?? [], place = { x: Number(at.x), y: Number(at.y), w: Number(at.w), h: Number(at.h) };
    if (has(words.filter(w => inside(w, place)).map(w => w.t).join(' '), v)) return 'answer';
    // Beside the page, where nobody would see it. A word of one or two letters is in too many others to tell.
    const one = v.replace(/ /g, '');
    if (one.length > 2 && drawn.some((d, k) => times(d, one) > times(seen[k], one))) return 'beside';
    if (v.length > 2 && has(more, v)) return 'details';
  }
  for (const b of hidden) {
    const text = plain(b.text);
    if (!text) continue;
    if (has((pages[b.page] ?? []).filter(w => inside(w, b)).map(w => w.t).join(' '), text) || (text.length > 2 && has(more, text))) return 'teacher';
  }
  return '';
}

/** Whether anything a learner shouldn't have is still in the boxes. */
export function boxesHoldAnswers(content) {
  let yes = false;
  const go = n => {
    const a = n?.attrs ?? {};
    if (!a.example && ((Array.isArray(a.answers) && a.answers.some(x => String(x).trim())) || (typeof a.answer === 'string' && a.answer.trim()) || (typeof a.model === 'string' && a.model.trim())
      || a.feedback || a.hint || (typeof a.correct === 'number' && a.correct >= 0) || (Array.isArray(a.correct) && a.correct.length))) yes = true;
    if (n?.type === 'pdfBox' && a.key) yes = true;
    n?.content?.forEach(go);
  };
  go(content);
  return yes;
}

const MAX_PARTS = 80, SAY = {
  files: 'This PDF has other files inside it, so we can’t be sure the answers aren’t in them. Nothing was given to the class.',
  answer: 'An answer is still on the learners’ page, so nothing was given to the class. Open Make gaps, look at your gaps and try again.',
  beside: 'An answer is on a part of this PDF that doesn’t show, such as beyond the edge of a page, so nothing was given to the class. Save the PDF again without that part, or take that gap out.',
  details: 'An answer is in the details of this PDF, such as the notes or the title, so nothing was given to the class.',
  teacher: 'Something only you should see is still on the learners’ page, so nothing was given to the class. Look at your boxes for teachers and try again.',
};
const box = b => ({ type: 'pdfBox', attrs: { page: b.attrs.page | 0, ...Object.fromEntries(['x', 'y', 'w', 'h', 'fs'].map(k => [k, Number(b.attrs[k]) || 0])) }, content: b.content });
/** The boxes in the order they are read, whatever order the teacher made them in: page by page, row by row, left to right.
 *  The keyboard and a screen reader go from box to box in this order. */
export function readingOrder(boxes) {
  const n = (b, k) => Number(b.attrs[k]) || 0, rows = [];
  for (const b of [...boxes].sort((a, c) => (n(a, 'page') | 0) - (n(c, 'page') | 0) || n(a, 'y') - n(c, 'y'))) {
    const row = rows.at(-1), first = row?.[0];
    if (first && (n(first, 'page') | 0) === (n(b, 'page') | 0) && n(b, 'y') - n(first, 'y') < Math.min(n(first, 'h'), n(b, 'h')) / 2) row.push(b); else rows.push([b]);
  }
  return rows.flatMap(row => row.sort((a, c) => n(a, 'x') - n(c, 'x')));
}
const num = (v, to) => typeof v === 'number' && v > 0 && v < to;

async function fileFor(db, uid, id) {
  const f = validId(id) ? (await db.doc(`sharedDocs/${id}`).get()).data() : null;
  if (!f || f.deletedAt || f.kind !== 'pdf' || (f.owner !== uid && f.members?.[uid]?.role !== 'edit')) throw new GiveError('permission-denied', 'You can’t give this PDF to a class. Ask the PDF’s owner, or make your own copy of the PDF.');
  return f;
}
async function classOf(db, uid, id) {
  const [cls, user, account] = await Promise.all([validId(id) ? db.doc(`classes/${id}`).get() : null, db.doc(`users/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (user.get('role') !== 'teacher' || account.get('suspended') === true || !teaches(cls?.data(), uid)) throw new GiveError('permission-denied', 'Only the teachers of this class can do this.');
  return cls.data();
}

/** Gives a PDF to a class, or puts it in a lesson there as a task (`lesson`: the lesson's id, '' for a new one, hidden until
 *  the teacher shows it). Both are looked through in the same way. `readPdf(bytes)` gives the words in the file (give-pdf.js). */
export async function givePdf({ db, uid, token, data, readPdf, now = Date.now(), stamp = now }) {
  if (!uid) throw new GiveError('unauthenticated', 'Sign in first.');
  if (token?.proxyBy) throw new GiveError('permission-denied', 'You can’t give a PDF to a class in this view.');
  const { classId, fileId, copy, parts, pages, boxes = [], hidden = [], due = null, lesson = null } = data ?? {}, inLesson = lesson !== null, toRead = !inLesson && data?.read === true, topicId = validId(data?.topicId) ? data.topicId : null;
  const title = String(data?.title ?? '').trim().slice(0, 120) || 'PDF', say = String(data?.say ?? '').trim().slice(0, 600);
  if (!validId(copy) || !Number.isInteger(parts) || parts < 1 || parts > MAX_PARTS || !Array.isArray(pages) || !pages.length || pages.length > 300 || !pages.every(p => num(p?.w, 20000) && num(p?.h, 20000))
    || !Array.isArray(boxes) || boxes.length > 500 || !boxes.every(b => b?.type === 'pdfBox' && b.attrs && !b.attrs.key && b.attrs.page >= 0 && b.attrs.page < pages.length) || !Array.isArray(hidden) || hidden.length > 500
    || (inLesson && lesson !== '' && !validId(lesson)) || (due !== null && !(typeof due === 'number' && due > 0)) || JSON.stringify(boxes).length > 600_000)
    throw new GiveError('invalid-argument', 'We couldn’t read this PDF’s copy. Try again.');
  await classOf(db, uid, classId);
  await fileFor(db, uid, fileId);
  const root = db.doc(`classes/${classId}`), file = db.doc(`sharedDocs/${fileId}`);
  // The same press sent twice gives one copy.
  const itemRef = root.collection('items').doc(lesson || `pdf-${copy}`), taskRef = itemRef.collection('tasks').doc(`pdf-${copy}`);
  if ((await taskRef.get()).exists) return { itemId: itemRef.id, taskId: taskRef.id };
  const there = lesson ? (await itemRef.get()).data() : null;
  if (lesson && (!there || there.givenPdf || there.type === 'flashcards')) throw new GiveError('failed-precondition', 'This lesson isn’t in the class any more. Choose another lesson.');
  const left = Array.from({ length: parts }, (_, k) => file.collection('private').doc(`give-${copy}-${k}`));
  const chunks = (await Promise.all(left.map(r => r.get()))).map(s => s.get('data'));
  if (chunks.some(c => typeof c !== 'string' || c.length > 990_000)) throw new GiveError('failed-precondition', 'We didn’t get the whole copy. Check your connection and try again.');
  let read;
  try { read = await readPdf(chunks); } catch (e) { console.error('give pdf', String(e?.message ?? e)); throw new GiveError('failed-precondition', 'We couldn’t check the learners’ copy, so nothing was given to the class. Try again.'); }
  if (read.pages.length !== pages.length) throw new GiveError('failed-precondition', 'We couldn’t check the learners’ copy, so nothing was given to the class. Try again.');
  const wrong = answerLeft(read, boxes, hidden);
  if (wrong) throw new GiveError('failed-precondition', SAY[wrong], wrong);
  const src = `media:pdf-${copy}`;
  const { content, key } = splitKey({ type: 'doc', content: [{ type: 'pdfBlock', attrs: { src, pages: pages.map(p => ({ w: p.w, h: p.h })), title, inLesson: true }, ...(boxes.length && !toRead ? { content: readingOrder(boxes).map(box) } : {}) }, { type: 'paragraph' }] });
  if (boxesHoldAnswers(content)) throw new GiveError('failed-precondition', SAY.answer, 'answer');
  const order = (await (lesson ? itemRef.collection('tasks') : root.collection('items')).get()).docs.reduce((n, d) => Math.max(n, Number(d.get('order')) || 0), -1) + 1;
  await Promise.all(chunks.map((c, k) => root.collection('media').doc(`pdf-${copy}_p${k}`).set({ part: k, data: c, size: Math.round(c.length * 0.75) })));
  const batch = db.batch(), who = (await db.doc(`users/${uid}`).get()).get('displayName') ?? '';
  batch.set(root.collection('media').doc(`pdf-${copy}`), { kind: 'pdf', title, size: 0, parts, bytes: Math.round(chunks.reduce((n, c) => n + c.length * 0.75, 0)), pages });
  if (inLesson) {
    if (!lesson) batch.set(itemRef, { type: 'lesson', topicId: null, title, order, hidden: true, locked: false, taskCount: 1, createdAt: stamp });
    batch.set(taskRef, { kind: 'task', title, instructions: say, content, order: lesson ? order : 0, hidden: false, locked: false, interactionBy: 'open', createdAt: stamp });
  } else if (toRead) {
    // To read only: one PDF for everybody, with nothing to write on, hand in or mark (src/lib/itemKind.ts).
    batch.set(itemRef, { type: 'material', tool: 'pdf', topicId, title, order, hidden: false, locked: false, taskCount: 1, createdAt: stamp });
    batch.set(taskRef, { kind: 'task', title, instructions: say, content, order: 0, hidden: false, locked: false, afterCheck: 'none', createdAt: stamp });
  } else {
    batch.set(itemRef, { type: 'practice', topicId, title, order, hidden: false, locked: false, taskCount: 1, givenPdf: { file: fileId, task: taskRef.id, say, by: uid, at: now }, ...(due ? { due } : {}), createdAt: stamp });
    batch.set(taskRef, { kind: 'task', title, instructions: say, content, order: 0, hidden: false, locked: false, afterCheck: 'none', givenPdf: true, createdAt: stamp });
  }
  batch.set(taskRef.collection('private').doc('key'), key);
  batch.set(taskRef.collection('private').doc('activities'), { nodes: {} });
  if (!inLesson && !toRead) batch.set(db.doc(`sharedDocs/${fileId}/private/given-${itemRef.id}`), { classId, itemId: itemRef.id, taskId: taskRef.id, by: uid, name: who, title, due, at: now });
  for (const r of left) batch.delete(r);
  await batch.commit();
  return { itemId: itemRef.id, taskId: taskRef.id };
}
