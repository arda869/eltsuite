// Two teachers can mark the same work, and one can lose the connection while marking. A mark goes in only over what
// that teacher saw when they started; what the other wrote since stays, or the teacher chooses. Until a mark is in,
// it is kept on this device. Only type imports here, so the rules can be tested in Node.
import type { Mark } from './tasks';

type Kept = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
/** A mark on its way: `was` is what the teacher saw before changing it, `about` whose work it is. */
export type MarkGiven = { classId: string; itemId?: string; taskId: string; learnerUid: string; qid: string; mark: Mark; was: Mark | null; about: string; /** Which version of the work the teacher read (versionOf in versions.ts). */ version?: number };

const points = (m: Mark | null | undefined) => JSON.stringify([m?.score ?? null, Object.entries(m?.crit ?? {}).filter(([, v]) => v !== null).sort(([a], [b]) => (a < b ? -1 : 1))]);
const words = (m: Mark | null | undefined) => (m?.comment ?? '').trim();

/** One teacher's mark over what is there now. The points and the comment are two things: one teacher can give the
 *  mark and the other the comment. `clash`: both changed the same one, differently; `mark` has mine there, `other` theirs. */
export function mergeMark(was: Mark | null | undefined, mine: Mark, theirs: Mark | null | undefined): { mark: Mark; other: Mark; clash: boolean } {
  const pick = (of: typeof points) => { const now = of(theirs), before = of(was), me = of(mine); return me === before || me === now ? 'theirs' : now === before ? 'mine' : 'clash'; };
  const p = pick(points), c = pick(words), max = mine.max ?? theirs?.max;
  // The trainer's part of a form: each box is one thing, so two trainers can fill in different ones.
  const boxes = [...new Set([mine, theirs, was].flatMap((m) => Object.keys(m?.fields ?? {})))].map((k) => [k, pick((m) => m?.fields?.[k] ?? '')] as const);
  const filled = (clashMine: boolean) => boxes.map(([k, w]) => [k, (!theirs || w === 'mine' || (w === 'clash' && clashMine) ? mine : theirs)?.fields?.[k] ?? ''] as const).filter(([, v]) => v);
  const put = (pointsMine: boolean, wordsMine: boolean, clashMine: boolean): Mark => {
    const from = pointsMine || !theirs ? mine : theirs;
    const said = wordsMine || !theirs ? mine : theirs;
    // Who it is from: this teacher, if anything of theirs is in it.
    const by = (pointsMine || wordsMine || !theirs || boxes.some(([, w]) => w === 'mine' || (w === 'clash' && clashMine)) ? mine : theirs).by;
    return { ...(by ? { by } : {}), score: from.score, ...(max ? { max } : {}), comment: said.comment ?? '', ...(from.crit ? { crit: from.crit } : {}), ...(said.given || (boxes.length && (mine.given || theirs?.given)) ? { given: true } : {}), ...(boxes.length ? { fields: Object.fromEntries(filled(clashMine)) } : {}) };
  };
  return { mark: put(p !== 'theirs', c !== 'theirs', true), other: put(p === 'mine', c === 'mine', false), clash: p === 'clash' || c === 'clash' || boxes.some(([, w]) => w === 'clash') };
}
/** “8 out of 10, “Good work.””, for asking which mark stays. */
export const markSaid = (m: Mark) => [m.score === null ? (m.given ? 'feedback' : 'no mark') : m.max ? `${m.score} out of ${m.max}` : String(m.score), ...(words(m) ? [`“${words(m)}”`] : []), ...Object.values(m.fields ?? {}).filter((v) => /\s/.test(v)).slice(0, 3).map((v) => `“${v}”`)].join(', ');

const PRE = 'marks:';
const keyOf = (uid: string, g: Pick<MarkGiven, 'classId' | 'taskId' | 'learnerUid' | 'qid'>) => `${PRE}${uid}:${g.classId}:${g.taskId}:${g.learnerUid}:${g.qid}`;
/** Marking it again before the first has gone keeps what the teacher saw at the very start. */
export function keepMark(box: Kept, uid: string, g: MarkGiven): MarkGiven {
  const first = marksKept(box, uid).find((x) => keyOf(uid, x) === keyOf(uid, g)), next = { ...g, was: first ? first.was : g.was };
  try { box.setItem(keyOf(uid, g), JSON.stringify(next)); } catch { /* no storage: it still goes now */ }
  return next;
}
export function forgetMark(box: Kept, uid: string, g: MarkGiven) {
  try { const now = box.getItem(keyOf(uid, g)); if (now && JSON.stringify((JSON.parse(now) as MarkGiven).mark) === JSON.stringify(g.mark)) box.removeItem(keyOf(uid, g)); } catch { /* nothing kept */ }
}
/** This teacher's marks that aren't in yet. */
export function marksKept(box: Kept, uid: string): MarkGiven[] {
  const out: MarkGiven[] = [];
  try {
    for (let i = 0; i < box.length; i++) {
      const k = box.key(i);
      if (k?.startsWith(`${PRE}${uid}:`)) out.push(JSON.parse(box.getItem(k) ?? '') as MarkGiven);
    }
  } catch { /* what can't be read isn't sent */ }
  return out;
}
