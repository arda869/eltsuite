// Writing and files a learner changes after handing them in. What they handed in stays with the teacher (`handedIn`)
// until a new version comes, and a mark stays with the version it was given for (`earlier`). Exams have their own way
// (reopenExam in assessment.js). src/lib/versions.ts reads what is kept here.
import { isAnswered, isHandedIn, isMarkedByHand } from './question-core.js';

const MOST = 5;
const plain = v => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, plain(v[k])])) : v ?? null);
const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const without = (o, id) => { const next = { ...o }; delete next[id]; return next; };

/** What to keep when a learner opens work again, or null when there is nothing in it for a teacher to read. */
export const keptVersion = (answer, questions) => (questions.some(q => isHandedIn(q) && isAnswered(answer.responses?.[q.id]))
  ? { responses: answer.responses, score: answer.score ?? 0, total: answer.total ?? 0 } : null);

/** Work handed in again: the marks and corrections that still hold, and the earlier versions with theirs. A question
 *  whose answer is the same keeps its mark. `emptied`: it was opened again before versions were kept, so its words have
 *  gone and only what the teacher gave is left. `forms`: training forms the trainer fills in too. Their answers stay on
 *  the form, and the earlier version keeps a copy; the form waits for the trainer again (no `given`). */
export function versionsAfter(answer, questions, responses, at, emptied = false, forms = []) {
  const first = answer?.handedIn;
  if (!first && !(emptied && answer?.attempts)) return null;
  let marks = { ...(answer.marks ?? {}) }, corrections = { ...(answer.corrections ?? {}) };
  const earlier = { ...(answer.earlier ?? {}) };
  for (const q of questions) {
    const was = first?.responses?.[q.id], mark = marks[q.id], correction = corrections[q.id];
    const form = forms.includes(q.id);
    if ((!form && !isMarkedByHand(q)) || (first && same(was, responses[q.id])) || (!isAnswered(was) && !mark && !correction)) continue;
    // The end of a lesson took it in (taken-in.js). With nothing from the teacher on it, it was only on its way to this.
    if (answer.takenIn && !mark && !correction) continue;
    // Every recording stays in its answer, with its own feedback. A new one is listened to like one the teacher asked for.
    if (q.type === 'pronunciation') {
      if (mark) corrections[q.id] = { ...correction, status: 'resubmitted', at };
      continue;
    }
    earlier[q.id] = [...(earlier[q.id] ?? []), { response: first ? was ?? '' : null, ...(mark ? { mark } : {}), ...(correction ? { correction } : {}), submittedAt: answer.submittedAt ?? null, at }].slice(-MOST);
    if (form) {
      if (mark) { const { given: _, ...stays } = mark; marks[q.id] = stays; }
      continue;
    }
    marks = without(marks, q.id);
    corrections = without(corrections, q.id);
  }
  return { marks, corrections, earlier };
}
