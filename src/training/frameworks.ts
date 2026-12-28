import { tr } from '../lib/terms';

// Lesson frameworks: the stages each starts with.
export const FRAMEWORKS: { k: string; label: string; stages: [string, string][] }[] = [
  { k: 'ppp', label: 'PPP', stages: [['Lead-in', tr('To engage learners and set the context')], ['Presentation', 'To clarify the meaning, form and pronunciation of the target language'], ['Controlled practice', 'To give accurate practice of the form'], ['Freer practice', 'To use the language in a communicative task'], ['Feedback', 'To praise good use and correct errors']] },
  { k: 'ttt', label: 'Test-teach-test', stages: [['Lead-in', tr('To engage learners and set the context')], ['Test 1', tr('To see what learners already know')], ['Teach', tr('To clarify the language learners needed')], ['Test 2', 'To give further practice and check progress'], ['Feedback', 'To review and correct']] },
  { k: 'tbl', label: 'Task-based (TBL)', stages: [['Pre-task', 'To introduce the topic and the task'], ['Task', 'To do a task with a real purpose'], ['Planning', 'To prepare a report on the task'], ['Report', 'To present to the class'], ['Language focus', 'To analyse and practise language from the task']] },
  { k: 'esa', label: 'ESA', stages: [['Engage', tr('To arouse interest and get learners talking')], ['Study', 'To focus on language and how it works'], ['Activate', 'To use the language freely']] },
  { k: 'receptive', label: 'Reading or listening', stages: [['Lead-in', tr('To engage learners and activate what they know')], ['Pre-teach vocabulary', 'To remove blocking vocabulary'], ['Gist task', 'To understand the main idea'], ['Detail task', 'To understand specific information'], ['Follow-up', 'To respond to the text in speaking or writing']] },
];

type Data = Record<string, string>;
const PARTS = ['stage', 'aim', 'proc', 'int', 'time'];
/** What changes in a plan (n, s0.stage, s0.aim…) when it starts from a framework. Stages somebody has written stay
 *  as they are: only empty ones, and ones another framework filled and nobody touched, take the framework's words. */
export function withStages(v: Data, stages: [string, string][]): Data {
  const at = (i: number, k: string) => (v[`s${i}.${k}`] ?? '').trim();
  const isEmpty = (i: number) => PARTS.every((k) => !at(i, k));
  const untouched = (i: number) => !['proc', 'int', 'time'].some((k) => at(i, k)) && FRAMEWORKS.some((f) => f.stages.some(([s, a]) => s === at(i, 'stage') && a === at(i, 'aim')));
  const now = Math.max(1, Number(v.n ?? 0) || 0), p: Data = {};
  let n = stages.length;
  for (let i = 0; i < Math.max(now, stages.length); i++) {
    const [stage, aim] = stages[i] ?? ['', ''];
    if (isEmpty(i) || untouched(i)) { if (at(i, 'stage') !== stage) p[`s${i}.stage`] = stage; if (at(i, 'aim') !== aim) p[`s${i}.aim`] = aim; continue; }
    if (i < now) n = Math.max(n, i + 1);
    // Written in, but with no name yet.
    if (!at(i, 'stage') && stage) { p[`s${i}.stage`] = stage; if (!at(i, 'aim')) p[`s${i}.aim`] = aim; }
  }
  return { ...p, n: String(n) };
}
