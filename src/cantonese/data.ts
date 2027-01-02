import { useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { bareText, hasHan, meaningsOf, syllablesOf, tidyJyutping } from '../../functions/cantonese/jyutping.js';
import type { HeardSyllable } from '../../functions/cantonese/heard.js';
import type { Part } from '../../functions/cantonese/sounds.js';
import { sayingFrom, sayingsIn, sayingsOf, type Did } from '../../functions/cantonese/levels.js';
import { aiCallable } from '../lib/aiYes';
import { db } from '../lib/firebase';
import type { Range, Sign, Span } from './melody';
import type { NumberForm, NumberKind } from '../../functions/cantonese/numbers.js';
import type { Progress } from '../flash/evidence';
import { localDay } from '../lib/days';
import type { SayProgress, Side } from './spacing';

// What the Cantonese app keeps, all of it under cantonese/{uid}, which only the owner can read (firestore.rules), and the
// jobs the server does for it (functions/cantonese).

export type Try = { at: number; clear: boolean; tones: { i: number; syllable: string; tone: number; as?: number; sign?: Sign }[]; sounds?: { i: number; syllable: string; as?: string; part?: Part; missing?: boolean }[]; missed: number[]; stops: number[] };
export type Better = { text: string; jyutping: string; english: string; why: string };
/** What the learner could then say: a phrase of their own, or a short turn. */
export type Back = { phrase: string } | { text: string; jyutping: string; english: string };
/** What somebody would say back to a phrase. by: who wrote it, or changed it last. */
export type Reply = { id: string; text: string; jyutping: string; english: string; when: string; by: 'ai' | 'hand'; /** Meanings it doesn't have, to choose from. */ not?: string[]; back: Back | null };
export type Phrase = {
  id: string; text: string; jyutping: string; english: string; /** How it is used: the AI's, until it is changed by hand. */ note: string; /** The owner's own note. */ mine?: string; typed: string; better: Better | null;
  tags: string[]; tagsAt?: number; /** “Recognise the characters”. */ learn: boolean; learnAt?: number;
  own: Partial<Record<'text' | 'jyutping' | 'english' | 'note', 'hand' | 'sheet'>>; state: 'waiting' | 'ready' | 'failed'; problem: string;
  row: { n: number; gone?: boolean; added?: boolean } | null; /** Deleted here, and kept only so that its row in the sheet doesn't bring it back. */ hidden?: boolean; /** Syllables whose reading isn't in our list. */ unsure?: number[]; made: number; changed: number; tries?: Try[];
  replies?: Reply[]; /** The words AI was asked about: with other words it is asked again. */ repliesFor?: string; /** Replies the owner deleted, which AI doesn't bring back. */ repliesGone?: string[];
  /** When the owner said it to somebody, and a line on how it went. */ used?: { at: number; note: string }[];
};
export type SheetLink = { id: string; tab: number; title: string; tabTitle: string; columns: Record<string, number>; editor: boolean; progress: boolean; readAt?: number; wroteAt?: number; problem?: string };
export type Settings = { voice?: string; /** The voice that answers. */ voice2?: string; learn?: boolean; range?: Range; sheet?: SheetLink | null };
export type SoundDoc = { phrase: string; voice: string; text: string; jyutping: string; audio: string; seconds: number; /** When each syllable is said, from the service or from listening to it. */ spans: Span[] | null; /** Syllables that begin inside a word that was heard as one: where isn't known. */ joined?: number[]; /** It was listened to for its syllables, so it isn't asked again. */ timed?: number; made: number };
export type TakeDoc = { phrase: string; at: number; audio: string; seconds: number; jyutping: string; heard: HeardSyllable[] | null; text: string; /** Only these syllables of the phrase were said. */ part?: [number, number] };
export type Hard = { i: number; syllable: string; what: 'tone' | 'sound' | 'missing' | 'stop'; tone?: number; /** The tone it was nearer to, or for a sound the syllable that was heard. */ as?: number | string; sign?: Sign; part?: Part; missing?: boolean };
export type LogEvent = { id: string; at: number; zone: string; session: string; phrase: string; /** It was about a reply to that phrase. */ reply?: string; text: string; jyutping: string; english: string; did: Did; result: string; hard: Hard[]; seconds: number; /** How well the phrase is known afterwards. None for a line without a phrase. */ level?: number; /** What that is about: saying it, following it by ear, or reading it. Older lines have none, or read. */ side?: Side; read?: boolean; times?: number; from?: 'list'; /** A number followed by ear: what it was, how it was said, and the wrong answer. */ number?: { kind: NumberKind; form: NumberForm; given?: string }; /** Syllables whose tone we couldn't tell. */ unsure?: number[]; logged?: string };

const top = (uid: string) => doc(db, 'cantonese', uid);
const part = (uid: string, kind: string, id: string) => doc(db, 'cantonese', uid, kind, id);
const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export type Book = { settings: Settings; phrases: Phrase[]; ready: boolean; failed: boolean };
/** The phrases, the newest first, and the settings. They follow every change, from here or from the sheet. */
export function useBook(uid: string): Book {
  const [settings, setSettings] = useState<Settings | null>(null), [phrases, setPhrases] = useState<Phrase[] | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    const lost = (e: unknown) => { console.error(e); setFailed(true); };
    const a = onSnapshot(top(uid), (s) => setSettings((s.data() as Settings | undefined) ?? {}), lost);
    const b = onSnapshot(collection(db, 'cantonese', uid, 'phrases'), (s) => { setFailed(false); setPhrases(s.docs.map((d) => ({ ...EMPTY, ...d.data(), id: d.id }) as Phrase).filter((p) => !p.hidden).sort((x, y) => y.made - x.made || (x.id < y.id ? -1 : 1))); }, lost);
    return () => { a(); b(); };
  }, [uid]);
  return useMemo(() => ({ settings: settings ?? {}, phrases: phrases ?? [], ready: !!settings && !!phrases, failed }), [settings, phrases, failed]);
}
const EMPTY: Omit<Phrase, 'id'> = { text: '', jyutping: '', english: '', note: '', typed: '', better: null, tags: [], learn: false, own: {}, state: 'ready', problem: '', row: null, made: 0, changed: 0 };

/** The sound of a phrase in one voice, as soon as it is there. Undefined while we don't know, null when there is none yet. */
export function useSoundDoc(uid: string, phrase: Phrase | undefined, voice: string | undefined): SoundDoc | null | undefined {
  const [all, setAll] = useState<{ id: string; list: SoundDoc[] } | null>(null), id = phrase?.id;
  useEffect(() => {
    if (!id) return;
    return onSnapshot(query(collection(db, 'cantonese', uid, 'sounds'), where('phrase', '==', id)), (s) => setAll({ id, list: s.docs.map((d) => d.data() as SoundDoc) }), (e) => console.error(e));
  }, [uid, id]);
  if (!phrase || all?.id !== id) return undefined;
  const good = all!.list.filter((s) => s.text === phrase.text && s.jyutping === phrase.jyutping).sort((a, b) => b.made - a.made);
  return (voice ? good.find((s) => s.voice === voice) : good[0]) ?? null;
}

const goodOf = (list: SoundDoc[], p: Phrase, voice?: string) => list.filter((s) => s.text === p.text && s.jyutping === p.jyutping && (!voice || s.voice === voice)).sort((a, b) => b.made - a.made)[0];
/** The same once, for a phrase that isn't open: its sound is made when there is none. */
export async function keptSound(uid: string, p: Words, voice?: string): Promise<SoundDoc | undefined> {
  return goodOf((await getDocs(query(collection(db, 'cantonese', uid, 'sounds'), ...(p.number ? [where('phrase', '==', ''), where('text', '==', p.text)] : [where('phrase', '==', p.id)])))).docs.map((d) => d.data() as SoundDoc), p, voice);
}
/** Words beside a phrase, in a note or a better way to say it: kept with the phrase, and not its own sound. */
export type Words = Phrase & { other?: true; /** Somebody else says it: the voice that answers. */ second?: true; /** A number, which belongs to no phrase. */ number?: true };
export const numberWords = (q: { text: string; jyutping: string }, second: boolean): Words => ({ ...EMPTY, id: '', text: q.text, jyutping: q.jyutping, number: true, ...(second ? { second } : {}) }) as Words;
export const replyWords = (p: Phrase, r: { text: string; jyutping: string; english: string }): Words => ({ ...p, text: r.text, jyutping: r.jyutping, english: r.english, other: true, second: true });
/** The voice that answers, once there is one that isn't the phrases' own. */
export const secondOf = (s: Settings) => (s.voice2 && s.voice2 !== s.voice ? s.voice2 : undefined);
export async function soundDocOf(uid: string, p: Words, voice?: string): Promise<SoundDoc> {
  const was = p.second && !voice ? undefined : await keptSound(uid, p, voice);
  if (was) return was;
  const { data } = await speak({ ...(p.number ? { number: { text: p.text, jyutping: p.jyutping } } : { phrase: p.id }), ...(voice ? { voice } : {}), ...(p.other ? { other: { text: p.text, jyutping: p.jyutping } } : {}), ...(p.second ? { second: true as const } : {}) });
  const made = await keptSound(uid, p, data.voice ?? voice);
  if (!made) throw Error('We couldn’t find this sound. Try again.');
  return made;
}

/** Saying and hearing had one record at first (study/speak). Each has its own now: hearing goes on from there, and saying starts
 *  from what was really said. Done once; the old record stays as it was. */
export async function splitStudy(uid: string) {
  const [say, old] = await Promise.all([getDoc(part(uid, 'study', 'say')), getDoc(part(uid, 'study', 'speak'))]), cards = (old.data()?.cards ?? {}) as Progress;
  if (say.data()?.from || !Object.keys(cards).length) return;
  const [phrases, events, hear] = await Promise.all([getDocs(collection(db, 'cantonese', uid, 'phrases')), getDocs(collection(db, 'cantonese', uid, 'events')), getDoc(part(uid, 'study', 'hear'))]), by = new Map<string, LogEvent[]>();
  for (const d of events.docs) { const e = d.data() as LogEvent; if (e.phrase) by.set(e.phrase, [...(by.get(e.phrase) ?? []), e]); }
  const said: Record<string, SayProgress> = {};
  for (const d of phrases.docs) { const list = sayingsIn(by.get(d.id) ?? []), x = sayingFrom(cards[d.id], list.length ? list : sayingsOf(d.data() as Phrase), localDay); if (x) said[d.id] = x; }
  const b = writeBatch(db);
  b.set(part(uid, 'study', 'hear'), clean({ from: 'speak', cards: { ...cards, ...(hear.data()?.cards ?? {}) } }), { merge: true });
  b.set(part(uid, 'study', 'say'), clean({ from: 'speak', cards: { ...said, ...(say.data()?.cards ?? {}) } }), { merge: true });
  await b.commit();
}

// ------------------------------------------------------------------ what the server does

type Voices = { voices: { id: string; name: string; service: string; about?: string }[]; problems: string[] };
export const fill = aiCallable<{ phrases: string[] }, { done: string[]; failed: string[] }>('cantoneseFill', { timeout: 120000 });
/** Asks AI what people would say back. again: also for a phrase it was asked about before. */
export const suggest = aiCallable<{ phrases: string[]; again?: true }, { done: string[]; failed: string[] }>('cantoneseReplies', { timeout: 120000 });
export const wantsReplies = (p: Phrase) => p.state === 'ready' && !!p.text && !!p.jyutping && !!p.english && p.repliesFor !== bareText(p.text);
export const speak = aiCallable<{ phrase?: string; number?: { text: string; jyutping: string }; phrases?: string[]; voice?: string; again?: true; timing?: true; second?: true; other?: { text: string; jyutping: string } }, { sound?: string; timed?: boolean; voice?: string; sounds?: Record<string, string>; failed?: string[] }>('cantoneseSpeak', { timeout: 90000 });
export const voicesNow = aiCallable<object, Voices>('cantoneseVoices');
export const hear = aiCallable<{ phrase: string; audio: string; other?: { text: string; jyutping: string } }, { text: string; heard: HeardSyllable[]; second?: unknown }>('cantoneseHear', { timeout: 60000 });
export const sheetWork = aiCallable<Record<string, unknown>, Record<string, unknown>>('cantoneseSheet', { timeout: 90000 });
/** What to tell the owner when a job didn't work: the server's own words, when it has some. */
export const sorry = (e: unknown, otherwise: string) => { const m = (e as { message?: string })?.message ?? ''; return / /.test(m) && !/internal|deadline|INTERNAL/.test(m) ? m : otherwise; };

// ------------------------------------------------------------------ changes

const plainly = (t: string) => t.normalize('NFKC').toLowerCase().replace(/’/g, "'").replace(/[.!?。！？]+$/, '').trim();
/** Each line is a phrase. The ones that are there already are left out: `have` says which they are, by their Cantonese, by what
 *  was typed, or by what they mean. */
export function linesOf(typed: string, phrases: Phrase[]) {
  const by = new Map<string, Phrase>(), seen = new Set<string>(), have: Phrase[] = [];
  for (const p of phrases) { const m = meaningsOf(p.english); for (const t of [p.text, p.typed, p.english, m.first, ...m.rest]) { const k = plainly(t); if (k && !by.has(k)) by.set(k, p); } }
  const all = typed.split(/\n+/).map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, '').trim().slice(0, 160)).filter(Boolean);
  const fresh = all.filter((l) => { const k = plainly(l), was = by.get(k); if (was) { if (!have.includes(was)) have.push(was); return false; } if (seen.has(k)) return false; seen.add(k); return true; });
  return { fresh, have };
}
export async function addPhrases(uid: string, lines: string[], { tags, learn }: { tags: string[]; learn: boolean }) {
  const at = Date.now(), ids: string[] = [];
  for (let i = 0; i < lines.length; i += 400) {
    const b = writeBatch(db);
    lines.slice(i, i + 400).forEach((typed, j) => {
      const ref = doc(collection(db, 'cantonese', uid, 'phrases'));
      ids.push(ref.id);
      b.set(ref, { ...EMPTY, typed, text: hasHan(typed) ? typed : '', english: '', tags, tagsAt: at, learn, learnAt: at, state: 'waiting', made: at - i - j, changed: at });
    });
    await b.commit();
  }
  return ids;
}
/** A correction by hand: the AI and the sheet leave it alone from then on. */
export function correct(uid: string, p: Phrase, to: { text: string; jyutping: string; english: string }) {
  const next = { text: to.text.trim(), jyutping: tidyJyutping(to.jyutping), english: to.english.trim() }, own = { ...p.own };
  (['text', 'jyutping', 'english'] as const).forEach((k) => { if (next[k] !== p[k]) own[k] = 'hand'; });
  return updateDoc(part(uid, 'phrases', p.id), { ...next, own, state: 'ready', problem: '', unsure: [], changed: Date.now() });
}
export const change = (uid: string, id: string, to: Partial<Phrase>) => updateDoc(part(uid, 'phrases', id), clean({ ...to, changed: Date.now(), ...(to.tags ? { tagsAt: Date.now() } : {}), ...(to.learn !== undefined ? { learnAt: Date.now() } : {}) }));
export async function changeAll(uid: string, ids: string[], to: (id: string) => Partial<Phrase>) { await Promise.all(ids.map((id) => change(uid, id, to(id)))); }
export const setSettings = (uid: string, to: Partial<Settings>) => setDoc(top(uid), clean(to), { merge: true });
/** The phrase with its sounds and recordings. What was done with it stays in the log. */
export async function remove(uid: string, gone: Phrase[]) {
  for (const { id, row } of gone) {
    const sounds = await getDocs(query(collection(db, 'cantonese', uid, 'sounds'), where('phrase', '==', id)));
    await Promise.all([...sounds.docs.map((d) => deleteDoc(d.ref)), deleteDoc(part(uid, 'takes', `${id}~first`)), deleteDoc(part(uid, 'takes', `${id}~last`)), deleteDoc(part(uid, 'takes', `${id}~part`))]);
    // One that is in the owner's sheet only hides here: the sheet is the owner's, and would bring it back.
    await (row ? updateDoc(part(uid, 'phrases', id), { hidden: true, changed: Date.now() }) : deleteDoc(part(uid, 'phrases', id)));
  }
}

// ------------------------------------------------------------------ recordings

/** The newest recording of a phrase, and the first one ever: how it has changed since. */
export async function keepTake(uid: string, p: Phrase, take: TakeDoc) {
  const first = part(uid, 'takes', `${p.id}~first`);
  if (!(await getDoc(first)).exists()) await setDoc(first, clean(take));
  await setDoc(part(uid, 'takes', `${p.id}~last`), clean(take));
}
/** The last try at a part has a place of its own, so it never takes that of the whole phrase. */
export const keepPartTake = (uid: string, take: TakeDoc) => setDoc(part(uid, 'takes', `${take.phrase}~part`), clean(take));
export function useTakes(uid: string, id: string) {
  const [takes, setTakes] = useState<{ first: TakeDoc | null; last: TakeDoc | null; part: TakeDoc | null } | null>(null);
  useEffect(() => {
    setTakes(null);
    let on = true;
    void Promise.all(['first', 'last', 'part'].map((k) => getDoc(part(uid, 'takes', `${id}~${k}`)))).then(([a, b, c]) => { if (on) setTakes({ first: (a.data() as TakeDoc) ?? null, last: (b.data() as TakeDoc) ?? null, part: (c.data() as TakeDoc) ?? null }); }).catch((e) => { console.error(e); if (on) setTakes({ first: null, last: null, part: null }); });
    return () => { on = false; };
  }, [uid, id]);
  return [takes, setTakes] as const;
}
export const howMany = (jyutping: string) => syllablesOf(jyutping).length;
