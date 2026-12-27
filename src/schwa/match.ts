import { ANSWERS, type Answer } from '../../functions/schwa/answers.js';

// Matches a question to one of our written answers, on the teacher's own device. Nothing is sent.
// A question that shares no word with ELT Suite is not about ELT Suite, and is told so.

const STOP = new Set('a an the is are was be been am i you he she it we they me my your our their this that these those do does did can could will would should may might must to of in on at for from with by as if and or but not no yes so what where when why how who which there here have has had get got put please help want need like some any all just about into out up down over then than us its ive im id dont cant isnt doesnt didnt wont tell show know way thing things something someone one use using used make makes making made go going does'.split(' '));
// Other words teachers use for ours.
const SAME: Record<string, string> = {
  student: 'learner', students: 'learner', pupil: 'learner', pupils: 'learner', kid: 'learner', kids: 'learner', child: 'learner', children: 'learner',
  teacher: 'colleague', teachers: 'colleague', photo: 'picture', photos: 'picture', image: 'picture', images: 'picture', pic: 'picture',
  audio: 'sound', listening: 'sound', mp3: 'sound', timetable: 'calendar', schedule: 'calendar', remove: 'delete', erase: 'delete', trash: 'bin',
  duplicate: 'copy', homework: 'self', register: 'attendance', marks: 'result', scores: 'result', grades: 'result', score: 'result', grade: 'result',
  vocab: 'word', vocabulary: 'word', exercise: 'task', question: 'task', activity: 'task', doc: 'document', docs: 'document', docx: 'document',
  slides: 'powerpoint', ppt: 'powerpoint', pptx: 'powerpoint', team: 'group', teams: 'group', pair: 'group', pairs: 'group', simpler: 'easier', simplify: 'easier', easy: 'easier',
  wifi: 'offline', internet: 'offline', phonetic: 'phonemic', ipa: 'phonemic', mic: 'microphone', send: 'share', handout: 'print', photocopy: 'print', paper: 'print', card: 'flashcard', flashcard: 'flashcard',
  assignment: 'self', roll: 'attendance', notice: 'announcement', dark: 'dark', night: 'dark', password: 'password',
};
const stem = (w: string) => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/e$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);
const word = (w: string) => { const s = SAME[w] ?? SAME[w.replace(/s$/, '')]; return stem(s ?? w); };
export const wordsOf = (t: string) => t.toLowerCase().replace(/\bby (mistake|accident)\b/g, ' ').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’'‘]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map(word);

type Row = { a: Answer; own: Set<string>; keys: Set<string>; text: Set<string> };
const ROWS: Row[] = ANSWERS.map((a) => ({ a, own: new Set(wordsOf(a.q)), keys: new Set(wordsOf(a.keys)), text: new Set(wordsOf(a.a)) }));
const inHow = new Map<string, number>();
for (const r of ROWS) for (const w of new Set([...r.own, ...r.keys])) inHow.set(w, (inHow.get(w) ?? 0) + 1);
// Words that are about ELT Suite: those in our questions, not every word we happen to write.
const OURS = new Set([...inHow.keys(), ...wordsOf('elt suite app website screen page file button menu window settings browser account subscription plan price free login save saved publish')]);
const COMMON = new Set(wordsOf('add new day night long good best write read talk see find time work open start change people words'));
const rare = (w: string) => Math.log(1 + ROWS.length / (inHow.get(w) ?? ROWS.length)) * (COMMON.has(w) ? 0.4 : 1);

export type Found = { kind: 'answer'; answer: Answer } | { kind: 'near'; near: Answer[] } | { kind: 'off' };

/** The written answer for a question; the nearest few when none is sure; or that it isn't about ELT Suite. */
export function match(question: string): Found {
  const said = question.trim().toLowerCase().replace(/[?!.\s]+$/, '');
  const exact = ANSWERS.find((a) => a.q.toLowerCase().replace(/[?.\s]+$/, '') === said || a.id === said);
  if (exact) return { kind: 'answer', answer: exact };
  const ws = [...new Set(wordsOf(question))];
  const whole = ws.reduce((n, w) => n + (OURS.has(w) ? rare(w) : 2.2), 0);
  if (!ws.length || !ws.some((w) => OURS.has(w) && (!COMMON.has(w) || ws.length === 1))) return { kind: 'off' };
  const rows = ROWS.map((r) => {
    const hit = ws.reduce((n, w) => n + rare(w) * (r.own.has(w) ? 1.25 : r.keys.has(w) ? 1 : r.text.has(w) && OURS.has(w) ? 0.45 : 0), 0);
    const mine = [...r.own].reduce((n, w) => n + rare(w), 0) || 1, met = ws.reduce((n, w) => n + (r.own.has(w) ? rare(w) : 0), 0);
    // Sure only when the answer is about everything of ours in the question, not just some of it.
    const all = ws.every((w) => !OURS.has(w) || COMMON.has(w) || r.own.has(w) || r.keys.has(w) || r.text.has(w));
    return { a: r.a, all, share: hit / (whole || 1), score: hit / (whole || 1) + 0.35 * (met / mine) };
  }).sort((x, y) => y.score - x.score);
  const [first, second] = rows;
  if (first.all && first.share >= 0.62 && first.score - second.score >= 0.08) return { kind: 'answer', answer: first.a };
  if (first.all && first.share >= 0.85 && first.score > second.score) return { kind: 'answer', answer: first.a };
  const near = rows.filter((r) => r.share >= 0.3).slice(0, 3).map((r) => r.a);
  return near.length ? { kind: 'near', near } : { kind: 'off' };
}
