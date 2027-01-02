import { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { SurveyAnswers, SurveyForm } from '../../functions/surveys/model.js';
import type { Board, Reading } from '../../functions/surveys/board.js';
import { app, db } from '../lib/firebase';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { learnOrigin } from '../lib/site';

// A survey away from its file: whether it is open, who can answer and how many have (surveys/{id}, read by its maker only),
// and the two callables everything else goes through: the maker's desk and the door people answer at (functions/surveys).

export type Round = { n: number; at: number; open: boolean; closedAt?: number; closesAt: number | null; most: number | null; count: number; by: Record<string, number>; waiting: { in: number; link: number }; splits: string[]; final: boolean; form: number; /** People were told that AI may sort what they write. */ ai?: boolean; /** Anonymous, and not closed with its results: the server says nothing about how many have answered, and `count` is 0. */ hidden?: boolean; /** Anonymous and closed for good, with its results. */ done?: boolean; /** Anonymous and closed for good with fewer than five answers: nothing shows. */ few?: boolean; /** The language AI puts its written answers into. */ tr?: string };
export type SurveyState = { /** Which language people get it in: everybody, and some classes and people (u:…). */ langs?: { start: string; of: Record<string, string> }; /** What answers with names are read in now, or ‘off’. */ into?: string; /** Goes up as translations arrive. */ tv?: number; owner: string; anonymous: boolean; /** Somebody has answered: with names or anonymous is decided. */ locked: boolean; rounds: Round[]; /** How far its maker has read, under Answers. */ seen?: { n: number; count: number; over?: boolean }; to: { classes: Record<string, { name: string; at: number; /** Asked through these things in the class, not from Share: it can answer while one of them is open. */ via?: string[] }>; org: string | null; people: Record<string, string> }; classIds: string[]; /** Rounds, their written questions, and how far their themes are. */ themed?: Record<string, Record<string, 'draft' | 'checked'>>; themeV?: number; link: { token: string } | null; /** Who sees its dashboard, to read only. */ board?: { link: { token: string } | null; people: Record<string, string>; /** Written answers show there. */ words: boolean; /** The round it shows, until it is moved to another. */ round?: number | null } };

/** What was last known of a survey, so opening it again doesn’t start with nothing. */
const kept = (id: string) => `surveyState ${id}`;
/** undefined while it is read; null when it was never opened. */
export function useSurveyState(id: string, mine: boolean): SurveyState | null | undefined {
  const [state, setState] = useState<SurveyState | null | undefined>(() => (mine ? lastKnown<SurveyState | null>(kept(id)) : undefined));
  useEffect(() => {
    setState(mine ? lastKnown<SurveyState | null>(kept(id)) : undefined);
    if (!mine) return;
    return onSnapshot(doc(db, 'surveys', id), (s) => setState(keepKnown(kept(id), s.exists() ? (s.data() as SurveyState) : null)), () => setState(null));
  }, [id, mine]);
  return state;
}
/** Every survey of this teacher that has been sent, by its id: whether it is open and how many have answered. */
export function useMySurveys(uid: string | undefined): Record<string, SurveyState> {
  const [all, setAll] = useState<Record<string, SurveyState>>({});
  useEffect(() => {
    setAll({});
    if (!uid) return;
    return onSnapshot(query(collection(db, 'surveys'), where('owner', '==', uid)), (s) => setAll(Object.fromEntries(s.docs.map((d) => [d.id, keepKnown(kept(d.id), d.data() as SurveyState)]))), () => {});
  }, [uid]);
  return all;
}
/** “Open · 4 answers”, for a list. */
export function stateLine(s?: SurveyState | null) {
  const r = roundNow(s);
  return !r ? 'Not sent yet' : [openNow(r) ? 'Open' : 'Closed', countLine(r)].filter(Boolean).join(' · ');
}
/** “2 new answers”, until Answers is opened. Of an anonymous survey only that it has closed, never that somebody answered. */
export function newsOf(s?: SurveyState | null): string {
  const r = roundNow(s), seen = s?.seen;
  if (!r || !seen) return '';
  if (s!.anonymous) return openNow(r) || (seen.n === r.n && seen.over) ? '' : r.done ? 'New results' : 'Closed';
  const n = r.count - (seen.n === r.n ? seen.count : 0);
  return n > 0 ? (n === 1 ? '1 new answer' : `${n} new answers`) : '';
}
/** The surveys with something new, with their names, for Home. */
export function useSurveyNews(uid: string | undefined): { id: string; title: string; said: string }[] {
  const all = useMySurveys(uid), [names, setNames] = useState<Record<string, string>>({}), news = useMemo(() => Object.entries(all).flatMap(([id, s]) => { const said = newsOf(s); return said ? [{ id, said }] : []; }), [all]), ids = news.map((x) => x.id).join();
  useEffect(() => { let on = true; for (const id of ids ? ids.split(',').slice(0, 20) : []) void getDoc(doc(db, 'sharedDocs', id)).then((d) => on && d.exists() && !d.get('deletedAt') && setNames((x) => ({ ...x, [id]: (d.get('title') as string) || 'Untitled survey' })), () => {}); return () => void (on = false); }, [ids]);
  return useMemo(() => news.flatMap((x) => (names[x.id] ? [{ ...x, title: names[x.id] }] : [])), [news, names]);
}
/** How many have answered, where that may be said: nothing about an anonymous survey while it is open. */
export const countLine = (r: Round) => (r.few ? 'fewer than five answers' : r.hidden ? '' : answersCount(r.count));
/** What closing an anonymous survey does, said before it is closed. */
/** `known`: the page already says that enough people have answered. */
export const closeWords = (title: string, known = false) => `Close this survey? Nobody can answer “${title}” after that. ${known ? '' : 'We can’t tell you yet if five people have answered. '}If five people or more have answered, you see the results. If fewer have answered, nobody sees the answers. You can ask again later, in a new round. You can’t undo this.`;
/** A survey's name at the end of a sentence: one that ends with its own mark gets no full stop as well. */
export const atEnd = (title: string) => `“${title}”${/[.?!…]$/.test(title.trim()) ? '' : '.'}`;
/** What people are told about their names, in a message. */
const seesNames = (anonymous: boolean) => (anonymous ? 'Your answers are anonymous.' : 'I can see your name with your answers.');
/** The words over the survey in a chat: the first time, in a new round, and as a reminder, so nobody takes one for another. */
export const askWords = {
  first: (title: string, anonymous: boolean) => `Please answer this survey: ${atEnd(title)} ${seesNames(anonymous)}`,
  again: (title: string, anonymous: boolean) => `Please answer this survey again: ${atEnd(title)} ${seesNames(anonymous)}`,
  // Nobody can say who has answered an anonymous one, so its reminder goes to everybody and says so.
  reminder: (title: string, anonymous: boolean) => (anonymous ? `A reminder for everyone. If you haven’t answered this survey yet, please answer it: ${atEnd(title)} ${seesNames(true)}` : `A reminder. You haven’t answered this survey yet: ${atEnd(title)} ${seesNames(false)}`),
};
/** What asking again does, said before it is done. An open anonymous round closes for good with it. */
export const againWords = (title: string, s: SurveyState) => { const r = roundNow(s)!, next = `Round ${r.n + 1} starts with the questions as they are now`; return s.anonymous && openNow(r)
  ? `Ask “${title}” again? ${next}, and round ${r.n} closes for good. If five people or more have answered round ${r.n}, you see its results. If fewer have answered, nobody sees the answers. You can’t undo this.`
  : `Ask “${title}” again? ${next}, and round ${r.n} closes. The same people can answer, and your answers so far stay.`; };
export const answersCount = (n: number) => (n === 1 ? '1 answer' : `${n} answers`);
export const roundNow = (s?: SurveyState | null) => s?.rounds.at(-1);
export const openNow = (r?: Round, now = Date.now()) => !!r?.open && !(r.closesAt && now >= r.closesAt) && !(r.most && r.count >= r.most);

const call = <R,>(name: string, data: object) => httpsCallable<object, R>(getFunctions(app, 'us-central1'), name)(data).then((r) => r.data);
export type DeskJob = 'seen' | 'start' | 'stop' | 'again' | 'when' | 'link' | 'to' | 'results' | 'splits' | 'table' | 'words' | 'sheet' | 'form' | 'drop' | 'board' | 'answered' | 'themes' | 'sort' | 'langs' | 'into';
export const desk = <R = SurveyState,>(id: string, what: DeskJob, more: object = {}) => call<R>('surveyDesk', { do: what, id, ...more });

/** How a person came to it: a link, or signed in (and from which class). */
export type Door = { token: string } | { id: string; classId?: string; /** What they opened it from in the class. */ itemId?: string };
export type About = { title: string; by: string; org: string; logo: string; colour: string; young: boolean; anonymous: boolean; round: number; /** AI may sort what people write. */ ai?: boolean; /** AI translates what people write. */ tr?: boolean; /** The languages it is in, the main one first, and the one this person starts in (“tr”, or “en+tr” for two together). */ langs?: string[]; start?: string; /** They were asked as a learner of its maker's class. */ inClass?: boolean };
export type Shut = 'gone' | 'yours' | 'done' | 'closed' | 'date' | 'full' | /** A teacher looking at a learner's page. */ 'proxy' | /** The class can’t answer just now: what it was asked through is hidden, locked or deleted. */ 'paused';
export type Look = { open: true; about: About; form: number; survey: SurveyForm; /** Its lines in each other language (translation.js). */ words?: Record<string, Record<string, string>>; asksName: boolean; mine?: SurveyAnswers } | { open: false; why: Shut; about?: About };
export type Sent = { saved: true; already?: boolean; changed?: boolean; result: { score: number; name: string; text: string } | null };
export const lookIn = (door: Door) => call<Look>('surveyDoor', { do: 'look', ...door });
export const send = (door: Door, what: { answers: SurveyAnswers; anonymous: boolean; round: number; form: number; once: string; name?: string; lang?: string }) => call<Sent>('surveyDoor', { do: 'send', ...door, ...what });
export type SharedBoard = { open: true; about: Omit<About, 'young' | 'round' | 'ai'>; board: Board; filtered: boolean; reading: Reading; /** Which round it is of how many, and when people answered it: `till` is null while it is open. */ round: { n: number; of: number; at: number; till: number | null } } | { open: false; why: Shut };
export const boardAt = (door: Door) => call<SharedBoard>('surveyDoor', { do: 'board', ...door });
export const doorPicture = (door: Door) => (media: string) => call<{ data: string | null }>('surveyDoor', { do: 'picture', ...door, media }).then((r) => r.data ?? '');

/** The server's own words when it said no, or ours. */
export const whyNot = (e: unknown, plain: string) => (/(permission-denied|failed-precondition|invalid-argument|resource-exhausted)/.test(String((e as { code?: string })?.code)) ? (e as Error).message : plain);
export const reasonOf = (e: unknown) => String((e as { details?: { reason?: string } })?.details?.reason ?? '');

/** Sends what somebody wrote on the page they opened (`look`). `once`: a number of this page's own, so sending twice counts once. */
export const sendTo = (door: Door, look: Look & { open: true }, once: string) => (answers: SurveyAnswers, name: string, lang?: string) => send(door, { answers, ...(lang ? { lang } : {}), anonymous: look.about.anonymous, round: look.about.round, form: look.form, once, ...(name ? { name } : {}) })
  .catch((e): never => { throw new Error(whyNot(e, 'We couldn’t send your answers. Check your connection and try again. Your answers are still here.'), { cause: reasonOf(e) }); });

/** `lang`: the language this link opens in, or two together. */
export const linkTo = (token: string, lang = '') => `${learnOrigin()}/survey/${token}${lang ? `?lang=${lang.replace('+', '.')}` : ''}`;
/** One thing a learner's class is asked now, or that they have answered. `items`: what it is in, in the class; `direct`: it was sent to the class. */
export type ClassAsk = { id: string; title: string; anonymous: boolean; at: number; round: number; items: string[]; direct: boolean; done: boolean; open: boolean };
export const askedOf = (classId: string) => call<{ surveys: ClassAsk[] }>('surveyDoor', { do: 'asked', classId }).then((r) => r.surveys);
export const dashboardLink = (token: string) => `${learnOrigin()}/dashboard/${token}`;
export const answerPath = (id: string, classId?: string) => `/surveys/${id}/answer${classId ? `?c=${encodeURIComponent(classId)}` : ''}`;
