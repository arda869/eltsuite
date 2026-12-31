// The stand-in for AI in the task itself (src/ai/inPlace): the model's reply is fixed or set by a test in
// localStorage.mockHelp, and everything after it is the real server's code. With localStorage.mockLive it is written bit by
// bit, as a real reply comes. What was sent is kept in localStorage.mockHelpAsked, in order.
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from './firestore';
import { db } from '../../src/lib/firebase';
import { mergeKey, splitKey } from '../../src/lib/questions';
import { draftOf, taskHelp } from '../../functions/ai/task-help.js';
import { applyTaskTextEdits } from '../../functions/ai/task-edit.js';
import { hasAnswer, taskQuestions } from '../../functions/ai/task-keys.js';
import { answersView, editView, savedPart, tasksView } from '../../functions/ai/live-views.js';
import { nativeTask } from '../../functions/ai/activities.js';
import { firstTask, pause, scene, write } from './live';

export const HELP = ['finish', 'check'];
/** Whether this request is for the task itself, and not for a window of the Tools menu. */
export const forHelp = (d: any) => HELP.includes(d.mode) || d.inPlace === true || d.basedOn !== undefined && d.mode !== 'next' || !!localStorage.getItem('mockHelp') && ['answers', 'edit'].includes(d.mode);
const read = (k: string, or: unknown) => JSON.parse(localStorage.getItem(k) ?? JSON.stringify(or));
const jobs = () => read('mockHelpJobs', {});
const where = (d: any): [string, ...string[]] => (d.fileId ? ['sharedDocs', d.fileId, 'tasks'] : ['classes', d.classId, 'items', d.itemId, 'tasks']);
async function saved(d: any) {
  const [a, ...rest] = where(d), t = (await getDoc(doc(db, a, ...rest, d.taskId))).data() ?? {}, side = async (n: string) => (d.fileId ? {} : (await getDoc(doc(db, a, ...rest, d.taskId, 'private', n))).data() ?? {}) as any;
  const body = t.restricted ? (await side('body')).content : t.content;
  const whole = d.fileId ? splitKey(body ?? { type: 'doc', content: [] }) : { content: body, key: await side('key') };
  return { id: d.taskId, title: t.title ?? '', instructions: t.instructions ?? '', content: whole.content, key: whole.key, notes: (await side('notes')).text ?? '' };
}
const G = (prompt: string, ...answers: string[]) => ({ kind: 'gap', instead: '', prompt, data: { answers } });
const made = { ...firstTask, title: 'What do they mean?', instructions: 'Complete each sentence with a word from the text.', blocks: [], questions: firstTask.questions.slice(0, 5).map((q) => ({ ...q })) };
const FIXED: Record<string, unknown> = {
  finish: { texts: [], add: [G('We ___ our tent next to a small lake.', 'put up', 'pitched'), G('My brother ___ a fish for dinner.', 'caught'), G('It ___ all night, so we stayed inside.', 'rained'), G('On Sunday we ___ home tired and happy.', 'drove', 'went', 'came')] },
  check: { fixes: [], remarks: [] },
};
const native = (task: any) => { const n = nativeTask(task as never, 0) as any; return { content: n.content, key: n.key, notes: n.notes }; };
/** What the model sends for this request, and what our server makes of it. */
async function answer(d: any) {
  const kept = jobs(), task = await saved(d), own = read('mockHelp', {}), before = d.basedOn ? kept[d.basedOn]?.result : null, again = d.basedOn ? own[d.mode + ':again'] ?? own[d.mode] : own[d.mode];
  const from = d.mode === 'edit' && before ? draftOf(task as never, before, d.leave) as typeof task : task;
  if (HELP.includes(d.mode)) { const help = taskHelp(d.mode, task as never, { prefix: 'h' + d.requestId.slice(-6) }), value = again ?? FIXED[d.mode]; return { value, view: help.view, from, result: help.result(value as never) as any }; }
  if (d.mode === 'answers') {
    const open = [...taskQuestions(task.content)].filter(([id]) => !hasAnswer((task.key as any)?.[id])), words = (again ?? ['went', 'took', 'bought', 'saw', 'ate', 'drove', 'slept']) as string[];
    const entries = open.map(([questionId, n]: any, i) => ({ taskId: task.id, questionId, reason: 'From the sentence.', key: n.type === 'gap' ? { kind: 'gap', answers: [words[i % words.length]] } : { kind: 'mcq', correct: 0 } }));
    return { value: { entries: entries.map((e) => ({ ...e, answerJson: JSON.stringify(e.key) })), issues: [] }, view: answersView([task] as never), from, result: { entries, issues: [] } };
  }
  if (d.mode === 'edit') {
    const value = (again ?? { summary: 'Changed.', edits: [{ path: 'instructions', before: from.instructions, after: 'Complete the sentences with the correct form of the verb.' }] }) as any, to = applyTaskTextEdits(from as never, value.edits) as any;
    return { value, view: editView(from as never), from, result: d.fileId ? { title: to.title, instructions: to.instructions, content: to.content, key: to.key, notes: to.notes } : { edited: true, activity: { title: to.title, instructions: to.instructions }, native: { content: to.content, key: to.key, notes: to.notes } } };
  }
  const t = { ...made, ...(d.mode === 'differentiate' ? { title: task.title, instructions: /easier/.test(d.direction) ? 'Choose the correct word for each sentence.' : 'Complete each sentence. Then explain your answer.' } : {}), ...(again as object ?? {}) }, n = native(t);
  return { value: { tasks: [t] }, view: tasksView(), from, result: d.fileId ? { title: t.title, instructions: t.instructions, ...n } : { activity: { title: t.title, instructions: t.instructions }, native: n } };
}
export async function mockHelp(d: any) {
  const kept = jobs();
  if (/Status$/.test(d.action)) return { data: kept[d.requestId] ? { status: 'completed', result: kept[d.requestId].result } : { status: 'missing' } };
  if (/Apply$/.test(d.action)) {
    const { result, d: was } = kept[d.requestId], id = 'tool_' + d.requestId, [a, ...rest] = where(d), main = await saved(was), ref = doc(db, a, ...rest, was.taskId), task = (await getDoc(ref)).data() ?? {}, count = (await getDocs(collection(db, a, ...rest))).size;
    if (d.fileId) await setDoc(doc(db, a, ...rest, id), { kind: 'task', order: count + 1, title: `${was.variantLabel} · ${main.title}`, instructions: result.instructions, content: mergeKey(result.content, result.key) });
    else {
      await setDoc(doc(db, a, ...rest, id), { kind: 'task', title: main.title, instructions: result.activity.instructions, content: null, order: task.order, hidden: false, locked: false, family: was.taskId, variant: was.variantLabel, restricted: true, allowed: [] });
      await setDoc(doc(db, a, ...rest, id, 'private', 'body'), { content: result.native.content }); await setDoc(doc(db, a, ...rest, id, 'private', 'key'), result.native.key);
      await updateDoc(ref, { family: was.taskId, variant: task.variant ?? 'Standard', variants: [...(task.variants ?? []), id] });
    }
    return { data: { applied: true, taskId: id } };
  }
  localStorage.setItem('mockHelpAsked', JSON.stringify([...read('mockHelpAsked', []), d]));
  if (localStorage.getItem('mockHelpFail')) return { data: { status: 'failed', error: 'We couldn’t finish this. Your task is as you left it. Try again.' } };
  const { result } = await answer(d);
  localStorage.setItem('mockHelpJobs', JSON.stringify({ ...jobs(), [d.requestId]: { result, d } }));
  return { data: { status: 'completed', result, requestId: d.requestId, media: [] } };
}
/** The same reply written out in front of the teacher, through the server's own views. */
export async function helpScene(live: any, d: any, signal?: AbortSignal) {
  if (localStorage.getItem('mockHelpFail')) return;
  const { value, view, from } = await answer(d), name = ['next', 'differentiate'].includes(d.mode) ? 'activities' : d.mode === 'answers' ? 'task_keys' : 'task_edit';
  live.stage('read'); live.view(name, view); if (name !== 'activities') live.show({ title: '', parts: [savedPart(from as never)] });
  await pause(900, signal); live.stage('write'); await write(live, name, value, signal, 9, 45);
}
export { scene };
