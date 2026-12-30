import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { forAnswerer, questionsOf, readySurvey, type SurveyForm } from '../../functions/surveys/model.js';
import { auth, db } from '../lib/firebase';
import { newId } from '../lib/tasks';
import type { SharedDoc } from '../lib/sharedDocs';
import { paperNumbers } from '../lib/surveyPaper';
import { condWords, surveyOf } from './making';

// A survey from the Surveys app inside a lesson. The lesson holds only which survey it is, with its questions as they were
// for paper and for trying it out. Who can answer, the answers and the results stay with the survey, under its own rules
// (functions/surveys/core.js): the lesson never sees them.

export type LessonSurvey = {
  id: string; /** The survey's file, and whose it is. */ survey: string; owner: string; title: string; by: string; anonymous: boolean;
  /** What an answerer sees: no points. */ form: SurveyForm | null; /** For paper: when a question is asked, in words, by its id. */ when: Record<string, string>;
};
export const noSurvey = (): LessonSurvey => ({ id: 'v' + newId(), survey: '', owner: '', title: '', by: '', anonymous: false, form: null, when: {} });

/** What a lesson keeps of a survey. */
export function forLesson(d: Pick<SharedDoc, 'id' | 'title' | 'owner' | 'ownerName'> & { survey?: unknown }): Omit<LessonSurvey, 'id'> {
  const s = readySurvey(surveyOf(d.survey)), when: Record<string, string> = {}, form = forAnswerer(s) as SurveyForm;
  // In the numbers paper has. Section names aren't printed, so “go to” names the question it starts with.
  const at = paperNumbers(form), no = (id: string) => at[id] ?? 0;
  const start = (id: string) => { const i = s.sections.findIndex((x) => x.id === id), q = i < 0 ? undefined : s.sections.slice(i).flatMap((x) => x.questions)[0]; return q ? `question ${no(q.id)}` : 'the end'; };
  for (const x of s.sections) {
    for (const q of x.questions) if (q.showIf?.rules.length) when[q.id] = `Only if ${condWords(s, q.showIf, no)}.`;
    const last = x.questions.at(-1), on = (x.next ?? []).map((j) => `If ${condWords(s, j.when, no)}, go to ${start(j.to)}.`).join(' ');
    if (last && on) when[last.id] = [when[last.id], on].filter(Boolean).join(' ');
  }
  return { survey: d.id, owner: d.owner, title: d.title, by: d.ownerName ?? '', anonymous: s.anonymous, form, when };
}
export async function takeSurvey(id: string) {
  const s = await getDoc(doc(db, 'sharedDocs', id));
  if (!s.exists() || s.data().deletedAt) throw Object.assign(new Error('gone'), { said: 'This survey isn’t in Surveys any more. Choose another one.' });
  const got = forLesson({ ...(s.data() as SharedDoc), id });
  if (!questionsOf(got.form!).length) throw Object.assign(new Error('empty'), { said: 'This survey has no finished questions yet. Open it in Surveys and write one first.' });
  return got;
}
export type SurveyChoice = { id: string; title: string; n: number; at: number };
/** The teacher's own surveys, newest first: only its owner can ask a class. */
export async function mySurveys(): Promise<SurveyChoice[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const all = await getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', uid), where('kind', '==', 'survey')));
  return all.docs.flatMap((d) => { const v = d.data() as SharedDoc & { deletedAt?: number; updatedAt?: number | { toMillis?: () => number } }; return v.deletedAt ? [] : [{ id: d.id, title: v.title || 'Untitled survey', n: questionsOf(readySurvey(surveyOf(v.survey))).length, at: typeof v.updatedAt === 'number' ? v.updatedAt : v.updatedAt?.toMillis?.() ?? 0 }]; }).sort((a, b) => b.at - a.at);
}
/** The same beside the lessons of a class: which survey, and no questions. */
export type ClassSurvey = Omit<LessonSurvey, 'id' | 'form' | 'when'> & { n: number };
/** A class can have an anonymous survey only when five or more can answer it. The server says so too (functions/surveys/core.js). */
export const TOO_FEW = 'This class has fewer than five learners, so the survey has to be with names.';
export const surveyNode = (a: Omit<LessonSurvey, 'id'>) => ({ type: 'askSurvey', attrs: { ...a, id: 'v' + newId() } });
