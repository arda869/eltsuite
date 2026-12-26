import { inWords } from '../../functions/emoji/teaching.js';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from './firebase';
import { newId } from './tasks';
import { shownQuestions, surveyAnswers, surveyCounts } from './keptPlaces';
import { FACES, THUMBS, isScoredType, optionsOf, profileCounts, profileFor, surveyScore, type SurveyProfile } from './surveyScore';

// Class surveys and live polls. No right answers and no scores.
// Answers go to surveyResponses. An anonymous answer has no name, no learner id and a random
// document id, so it can't be traced back; a separate "done" record only says who has answered.
// When the teacher shares the results, a summary (counts and texts only) goes to surveyResults.
// A scored questionnaire (mode "scored") adds points to answers and a description to each score range
// (surveyScore.ts). Still no right answers: the total only chooses the learner's profile.

export type SurveyType = 'scale' | 'emoji' | 'thumbs' | 'single' | 'multi' | 'rank' | 'text';
/** points: scored questionnaires only, one number for each choice, in the order of the teacher's list. */
export type SurveyQ = { id: string; type: SurveyType; prompt: string; options?: string[]; max?: number; low?: string; high?: string; points?: number[] };
export type SurveyAnswer = number | number[] | string | null;
export type SurveyResponse = { id: string; surveyId: string; itemId?: string; taskId?: string; answers: Record<string, SurveyAnswer>; name?: string; learnerId?: string; uid?: string; /** The task it is in has questions too. */ more?: boolean; at?: unknown };

export const TYPE_LABELS: Record<SurveyType, string> = {
  scale: 'Rating scale',
  emoji: 'Faces',
  thumbs: 'Thumbs',
  single: 'One choice',
  multi: 'Several choices',
  rank: 'Ranking',
  text: 'Open answer',
};
export { FACES, THUMBS, optionsOf };

export const newQ = (type: SurveyType = 'scale', prompt = ''): SurveyQ => ({
  id: newId(),
  type,
  prompt,
  ...(type === 'scale' ? { max: 5, low: 'Not at all', high: 'Very much' } : {}),
  ...(type === 'single' || type === 'multi' || type === 'rank' ? { options: ['', ''] } : {}),
});

// Ready-made surveys to start from. A template with profiles is a scored questionnaire.
export const TEMPLATES: { key: string; label: string; title: string; questions: () => SurveyQ[]; profiles?: () => SurveyProfile[] }[] = [
  {
    key: 'feedback',
    label: 'End-of-lesson feedback',
    title: 'How was today’s lesson?',
    questions: () => [
      { ...newQ('emoji', 'How do you feel about today’s lesson?') },
      { ...newQ('scale', 'How useful was it for you?'), low: 'Not useful', high: 'Very useful' },
      { ...newQ('text', 'What would you like to practise more?') },
    ],
  },
  {
    key: 'confidence',
    label: 'Confidence check',
    title: 'Confidence check',
    questions: () => [{ ...newQ('scale', 'How confident are you with the present perfect?'), low: 'Not at all', high: 'Very confident' }],
  },
  {
    key: 'needs',
    label: 'Needs analysis for a new class',
    title: 'About you and your English',
    questions: () => [
      { ...newQ('single', 'Why are you learning English?'), options: ['For work', 'For study', 'For travel', 'For an exam', 'For fun'] },
      { ...newQ('multi', 'Which skills do you want to work on?'), options: ['Speaking', 'Listening', 'Reading', 'Writing', 'Grammar', 'Vocabulary', 'Pronunciation'] },
      { ...newQ('scale', 'How often do you use English outside class?'), low: 'Never', high: 'Every day' },
      { ...newQ('text', 'Is there anything else I should know?') },
    ],
  },
  {
    key: 'vote',
    label: 'Topic vote',
    title: 'Which topic next?',
    questions: () => [{ ...newQ('rank', 'Put these topics in order, your favourite first.'), options: ['Travel', 'Food', 'Work', 'Technology'] }],
  },
  {
    key: 'planner',
    label: 'Scored questionnaire: are you a planner?',
    title: 'Are you a planner?',
    questions: () => [
      { ...newQ('single', 'You have a free Saturday. What do you do?'), options: ['I wake up and see what happens.', 'I have one or two ideas.', 'I planned it on Monday.'], points: [1, 2, 3] },
      { ...newQ('single', 'You’re going on a trip next month. Your bag is…'), options: ['packed an hour before I leave.', 'packed the night before.', 'on a list already.'], points: [1, 2, 3] },
      { ...newQ('single', 'A friend changes your plans at the last minute. How do you feel?'), options: ['Great. I like surprises.', 'Fine, if the new plan is good.', 'Not happy. We had a plan.'], points: [1, 2, 3] },
      { ...newQ('single', 'How do you remember what you have to do?'), options: ['I just remember. Usually.', 'I write notes on my phone.', 'I use a diary and a list.'], points: [1, 2, 3] },
      { ...newQ('scale', 'How often do you arrive early?'), low: 'Never', high: 'Always', points: [1, 2, 3, 4, 5] },
    ],
    profiles: () => [
      { id: newId(), from: 5, to: 8, name: 'The free spirit', text: 'You decide on the day. Life is full of surprises for you, and you like it that way. A short list could save you time, though.' },
      { id: newId(), from: 9, to: 13, name: 'The balancer', text: 'You plan the important things and leave room for the rest. People can count on you, and you can still change your mind.' },
      { id: newId(), from: 14, to: 17, name: 'The planner', text: 'You like to know what’s coming. Lists, diaries and early trains are your friends. Try leaving one afternoon free this week.' },
    ],
  },
];

const respCol = (classId: string) => collection(db, 'classes', classId, 'surveyResponses');
const doneRef = (classId: string, surveyId: string, uid: string) => doc(db, 'classes', classId, 'surveyDone', `${surveyId}_${uid}`);

// score: a scored questionnaire's total. For an anonymous answer it is kept on the learner's own receipt
// (surveyDone), which only that learner can read, so they can see their profile again later. The teacher
// never gets a learner's score from an anonymous questionnaire, only the answers without names.
export async function submitSurvey(classId: string, s: { surveyId: string; itemId?: string; taskId?: string; anonymous: boolean; uid: string; learnerId: string; name: string; answers: Record<string, SurveyAnswer>; score?: number; more?: boolean }) {
  const base = { surveyId: s.surveyId, itemId: s.itemId ?? '', taskId: s.taskId ?? '', answers: s.answers };
  if (s.anonymous) {
    await httpsCallable(getFunctions(app, 'us-central1'), 'submitAnonymousSurvey')({ classId, ...base });
    // The answer is saved. If this note of the score can't be written, the profile is still shown now.
    if (typeof s.score === 'number' && Number.isFinite(s.score)) await setDoc(doneRef(classId, s.surveyId, s.uid), { surveyId: s.surveyId, uid: s.uid, score: s.score }, { merge: true }).catch(() => {});
    return;
  }
  else await setDoc(doc(respCol(classId), `${s.surveyId}_${s.uid}`), { ...base, uid: s.uid, learnerId: s.learnerId, name: s.name, more: !!s.more, at: serverTimestamp() });
  await setDoc(doneRef(classId, s.surveyId, s.uid), { surveyId: s.surveyId, uid: s.uid, learnerId: s.learnerId });
}

// Learner: have I answered? (and my named answers, to change them)
export function useMySurvey(classId: string, surveyId: string, uid?: string, anonymous?: boolean) {
  const [done, setDone] = useState<boolean | null>(null);
  const [mine, setMine] = useState<Record<string, SurveyAnswer> | null>(null);
  const [score, setScore] = useState<number | null>(null); // an anonymous scored questionnaire: the learner's own total
  useEffect(() => {
    if (!classId || !surveyId || !uid) return;
    const u1 = onSnapshot(doneRef(classId, surveyId, uid), (s) => { setDone(s.exists()); const v = s.data()?.score; setScore(typeof v === 'number' && Number.isFinite(v) ? v : null); }, () => setDone(false));
    if (!anonymous) getDoc(doc(respCol(classId), `${surveyId}_${uid}`)).then((s) => s.exists() && setMine(s.data().answers)).catch(() => {});
    return u1;
  }, [classId, surveyId, uid, anonymous]);
  return { done, mine, score };
}

// Teacher: every answer to a survey or poll, live.
export function useResponses(classId: string, surveyId?: string) {
  const [list, setList] = useState<SurveyResponse[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !surveyId) return;
    return onSnapshot(query(respCol(classId), where('surveyId', '==', surveyId)), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SurveyResponse, 'id'>) }))), () => {});
  }, [classId, surveyId]);
  return list;
}

/** Everyone's answers with names to the surveys of a class, or one learner's own: they count as work done (surveyWork.ts). */
export function useSurveyWork(classId: string, on: boolean, uid?: string) {
  const [list, setList] = useState<SurveyResponse[]>([]);
  useEffect(() => {
    setList([]);
    if (!classId || !on) return;
    return onSnapshot(uid ? query(respCol(classId), where('uid', '==', uid)) : respCol(classId), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SurveyResponse, 'id'>) }))), () => {});
  }, [classId, on, uid]);
  return list;
}

/** Teacher: every answer to the surveys in one lesson, live. */
export function useLessonResponses(classId: string, itemId: string) {
  const [list, setList] = useState<SurveyResponse[]>([]);
  useEffect(() => {
    setList([]);
    return onSnapshot(query(respCol(classId), where('itemId', '==', itemId)), (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SurveyResponse, 'id'>) }))), () => {});
  }, [classId, itemId]);
  return list;
}

export type QResult = { counts?: number[]; avgRank?: number[]; texts?: string[]; n: number; mean?: number };
export type Summary = Record<string, QResult>;
/** In a shared summary of a scored questionnaire: how many learners fall in each score range. Counts only. */
export const PROFILE_KEY = '_profiles';

export function summarise(questions: SurveyQ[], responses: { answers: Record<string, SurveyAnswer> }[]): Summary {
  const out: Summary = {};
  for (const q of questions) {
    const vals = responses.map((r) => r.answers?.[q.id]).filter((v) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length));
    const opts = optionsOf(q);
    if (q.type === 'text') out[q.id] = { texts: vals.map((v) => String(v).trim()).filter(Boolean), n: vals.length };
    else if (q.type === 'rank') {
      const sums = opts.map(() => 0);
      vals.forEach((v) => (v as number[]).forEach((opt, pos) => (sums[opt] += pos + 1)));
      out[q.id] = { avgRank: sums.map((x) => (vals.length ? x / vals.length : 0)), n: vals.length };
    } else {
      const counts = opts.map(() => 0);
      vals.forEach((v) => (Array.isArray(v) ? v : [v]).forEach((x) => typeof x === 'number' && counts[x] !== undefined && counts[x]++));
      const mean = q.type === 'scale' && vals.length ? vals.reduce<number>((s, v) => s + (v as number) + 1, 0) / vals.length : undefined;
      out[q.id] = { counts, n: vals.length, ...(mean !== undefined ? { mean } : {}) };
    }
  }
  return out;
}

/** Answers as they are saved, turned to the questions' choices as they are shown (keptPlaces.ts). */
export const shownResponses = <R extends { answers: Record<string, SurveyAnswer> }>(questions: SurveyQ[], responses: R[]): R[] => responses.map((r) => ({ ...r, answers: surveyAnswers(questions, r.answers, 'shown') }));

/** A scored questionnaire's totals: one for each learner who answered every question with points. */
export const responseScores = (questions: SurveyQ[], responses: { answers: Record<string, SurveyAnswer> }[]) => responses.map((r) => surveyScore(questions, r.answers)).filter((t) => t.complete).map((t) => t.score);
/** The summary with how many learners fall in each score range added (counts only, never names). */
export function summariseScored(questions: SurveyQ[], responses: { answers: Record<string, SurveyAnswer> }[], profiles: SurveyProfile[]): Summary {
  const scores = responseScores(questions, responses), { counts, none, mean } = profileCounts(profiles, scores);
  return { ...summarise(questions, responses), [PROFILE_KEY]: { counts: [...counts, none], n: scores.length, ...(mean !== null ? { mean } : {}) } };
}
export { isScoredType };
export { shownQuestions, surveyAnswers, surveyCounts };
// Shared results: only counts and texts, never names.
export const shareResults = (classId: string, surveyId: string, summary: Summary | null) => setDoc(doc(db, 'classes', classId, 'surveyResults', surveyId), { summary: summary ?? {}, shared: !!summary, at: serverTimestamp() });
export function useSharedResults(classId: string, surveyId?: string) {
  const [s, setS] = useState<Summary | null>(null);
  useEffect(() => {
    setS(null);
    if (!classId || !surveyId) return;
    return onSnapshot(doc(db, 'classes', classId, 'surveyResults', surveyId), (d) => setS(d.exists() && d.data().shared ? (d.data().summary as Summary) : null), () => {});
  }, [classId, surveyId]);
  return s;
}

const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function toCsv(questions: SurveyQ[], responses: SurveyResponse[], anonymous: boolean, profiles?: SurveyProfile[]) {
  const head = [...(anonymous ? [] : ['Learner']), ...(profiles ? ['Score', 'Profile'] : []), ...questions.map((q) => q.prompt || TYPE_LABELS[q.type])];
  const scored = (r: SurveyResponse) => { const t = surveyScore(questions, r.answers); return t.complete ? [String(t.score), profileFor(profiles ?? [], t.score)?.name ?? ''] : ['', '']; };
  const rows = responses.map((r) => [
    ...(anonymous ? [] : [r.name ?? '']),
    ...(profiles ? scored(r) : []),
    ...questions.map((q) => {
      const v = r.answers?.[q.id];
      const opts = optionsOf(q);
      if (v === undefined || v === null) return '';
      if (q.type === 'text') return String(v);
      if (q.type === 'rank') return (v as number[]).map((i) => opts[i]).join(' > ');
      if (Array.isArray(v)) return v.map((i) => opts[i]).join('; ');
      return q.type === 'scale' ? String((v as number) + 1) : opts[v as number] ?? '';
    }),
  ]);
  // Anonymous answers are listed in a mixed order so their position says nothing.
  if (anonymous) rows.sort(() => Math.random() - 0.5);
  return [head, ...rows].map((r) => r.map((x) => cell(String(x))).join(',')).join('\n');
}
export function downloadCsv(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([inWords('﻿' + text)], { type: 'text/csv' }));
  a.download = name.replace(/[^\w\- ]+/g, '').trim() + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
