import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { SurveyAnswers, SurveyForm } from '../../functions/surveys/model.js';
import type { Board, Reading } from '../../functions/surveys/board.js';
import { app, db } from '../lib/firebase';
import { learnOrigin } from '../lib/site';

// A survey away from its file: whether it is open, who can answer and how many have (surveys/{id}, read by its maker only),
// and the two callables everything else goes through: the maker's desk and the door people answer at (functions/surveys).

export type Round = { n: number; at: number; open: boolean; closedAt?: number; closesAt: number | null; most: number | null; count: number; by: Record<string, number>; waiting: { in: number; link: number }; splits: string[]; final: boolean; form: number; /** People were told that AI may sort what they write. */ ai?: boolean };
export type SurveyState = { owner: string; anonymous: boolean; /** Somebody has answered: with names or anonymous is decided. */ locked: boolean; rounds: Round[]; to: { classes: Record<string, { name: string; at: number; /** Asked through these things in the class, not from Share: it can answer while one of them is open. */ via?: string[] }>; org: string | null; people: Record<string, string> }; classIds: string[]; /** Rounds, their written questions, and how far their themes are. */ themed?: Record<string, Record<string, 'draft' | 'checked'>>; themeV?: number; link: { token: string } | null; /** Who sees its dashboard, to read only. */ board?: { link: { token: string } | null; people: Record<string, string>; /** Written answers show there. */ words: boolean } };

/** undefined while it is read; null when it was never opened. */
export function useSurveyState(id: string, mine: boolean): SurveyState | null | undefined {
  const [state, setState] = useState<SurveyState | null | undefined>(undefined);
  useEffect(() => {
    setState(undefined);
    if (!mine) return;
    return onSnapshot(doc(db, 'surveys', id), (s) => setState(s.exists() ? (s.data() as SurveyState) : null), () => setState(null));
  }, [id, mine]);
  return state;
}
export const roundNow = (s?: SurveyState | null) => s?.rounds.at(-1);
export const openNow = (r?: Round, now = Date.now()) => !!r?.open && !(r.closesAt && now >= r.closesAt) && !(r.most && r.count >= r.most);

const call = <R,>(name: string, data: object) => httpsCallable<object, R>(getFunctions(app, 'us-central1'), name)(data).then((r) => r.data);
export type DeskJob = 'start' | 'stop' | 'again' | 'when' | 'link' | 'to' | 'results' | 'splits' | 'table' | 'words' | 'sheet' | 'form' | 'drop' | 'board' | 'answered' | 'themes' | 'sort';
export const desk = <R = SurveyState,>(id: string, what: DeskJob, more: object = {}) => call<R>('surveyDesk', { do: what, id, ...more });

/** How a person came to it: a link, or signed in (and from which class). */
export type Door = { token: string } | { id: string; classId?: string; /** What they opened it from in the class. */ itemId?: string };
export type About = { title: string; by: string; org: string; logo: string; colour: string; young: boolean; anonymous: boolean; round: number; /** AI may sort what people write. */ ai?: boolean };
export type Shut = 'gone' | 'yours' | 'done' | 'closed' | 'date' | 'full' | /** The class can’t answer just now: what it was asked through is hidden, locked or deleted. */ 'paused';
export type Look = { open: true; about: About; form: number; survey: SurveyForm; asksName: boolean; mine?: SurveyAnswers } | { open: false; why: Shut; about?: About };
export type Sent = { saved: true; already?: boolean; changed?: boolean; result: { score: number; name: string; text: string } | null };
export const lookIn = (door: Door) => call<Look>('surveyDoor', { do: 'look', ...door });
export const send = (door: Door, what: { answers: SurveyAnswers; anonymous: boolean; round: number; form: number; once: string; name?: string }) => call<Sent>('surveyDoor', { do: 'send', ...door, ...what });
export type SharedBoard = { open: true; about: Omit<About, 'young' | 'round' | 'ai'>; board: Board; filtered: boolean; reading: Reading } | { open: false; why: Shut };
export const boardAt = (door: Door) => call<SharedBoard>('surveyDoor', { do: 'board', ...door });
export const doorPicture = (door: Door) => (media: string) => call<{ data: string | null }>('surveyDoor', { do: 'picture', ...door, media }).then((r) => r.data ?? '');

/** The server's own words when it said no, or ours. */
export const whyNot = (e: unknown, plain: string) => (/(permission-denied|failed-precondition|invalid-argument|resource-exhausted)/.test(String((e as { code?: string })?.code)) ? (e as Error).message : plain);
export const reasonOf = (e: unknown) => String((e as { details?: { reason?: string } })?.details?.reason ?? '');

/** Sends what somebody wrote on the page they opened (`look`). `once`: a number of this page's own, so sending twice counts once. */
export const sendTo = (door: Door, look: Look & { open: true }, once: string) => (answers: SurveyAnswers, name: string) => send(door, { answers, anonymous: look.about.anonymous, round: look.about.round, form: look.form, once, ...(name ? { name } : {}) })
  .catch((e): never => { throw new Error(whyNot(e, 'We couldn’t send your answers. Check your connection and try again. Your answers are still here.'), { cause: reasonOf(e) }); });

export const linkTo = (token: string) => `${learnOrigin()}/survey/${token}`;
export const dashboardLink = (token: string) => `${learnOrigin()}/dashboard/${token}`;
export const answerPath = (id: string, classId?: string) => `/surveys/${id}/answer${classId ? `?c=${encodeURIComponent(classId)}` : ''}`;
