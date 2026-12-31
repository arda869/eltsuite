import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { dirOf, hasPage, ownName, pairOf } from '../../functions/surveys/languages.js';
import { fill, KEPT_ENGLISH, PAGE_EN } from '../../functions/surveys/page-words.js';
import type { SurveyQ } from '../../functions/surveys/model.js';

// The words a survey's page has of its own (Start, Next, who sees the answers…) in the language somebody answers in, and two
// languages together: the first large, the second smaller under it. English is in functions/surveys/page-words.js, 20 more
// languages are in src/surveys/words, and the rest come with the survey's own translation.

type Lines = Record<string, string>;
const FILES = import.meta.glob<Lines>('./words/*.json', { import: 'default' }), got = new Map<string, Lines>([['en', PAGE_EN]]);
const fetched = async (code: string) => { if (!hasPage(code) || got.has(code)) return; const l = await FILES[`./words/${code}.json`]?.().catch(() => null); if (l) got.set(code, l); };

export type More = Record<string, string | number | undefined>;
export type Say = {
  /** The first language, and the second under it. */ codes: string[];
  /** A line of the page as plain words, in the first language: for labels and empty fields. */ t: (key: string, more?: More) => string;
  /** The same to read, with the second language under it. */ two: (key: string, more?: More) => ReactNode;
  /** Its longest word in either language, in letters. */ longest: (key: string) => number;
  /** The survey's own words in both. */ own: (first: string | undefined, second: string | undefined) => ReactNode;
};
const Second = ({ code, children }: { code: string; children: ReactNode }) => <span className="svy-two" lang={code} dir={dirOf(code)}>{children}</span>;
/** `words`: each language's lines as they came with the survey. */
export function sayIn(view: string, words?: Record<string, Lines>): Say {
  const [a, b] = pairOf(view), codes = [a, ...(b ? [b] : [])], raw = (code: string, key: string) => got.get(code)?.[key] ?? words?.[code]?.[`w.${key}`];
  const t = (key: string, more?: More) => fill(raw(a, key) ?? PAGE_EN[key], more);
  return {
    codes, t, longest: (key) => Math.max(...codes.flatMap((c) => (raw(c, key) ?? PAGE_EN[key]).split(/\s/).map((w) => [...w].length))),
    two: (key, more) => {
      const second = b && fill(raw(b, key) ?? PAGE_EN[key], more), first = t(key, more);
      // Where the page's words came with the survey, its promises stay in English underneath too.
      const english = KEPT_ENGLISH.includes(key) && !codes.includes('en') && codes.some((c) => !hasPage(c)) && fill(PAGE_EN[key], more);
      return <>{raw(a, key) ? first : <span lang="en" dir="ltr">{first}</span>}{second && second !== first && <Second code={raw(b, key) ? b : 'en'}>{second}</Second>}{english && english !== first && <Second code="en">{english}</Second>}</>;
    },
    own: (first, second) => <>{first}{b && second && second !== first && <Second code={b}>{second}</Second>}</>,
  };
}
/** Null for the moment its words take to come. */
export function useSay(view: string, words?: Record<string, Lines>): Say | null {
  const codes = pairOf(view).filter((c): c is string => !!c), ready = codes.every((c) => got.has(c) || !hasPage(c)), [, draw] = useState(0);
  useEffect(() => { if (ready) return; let on = true; void Promise.all(codes.map(fetched)).then(() => { for (const c of codes) if (hasPage(c) && !got.has(c)) got.set(c, PAGE_EN); if (on) draw((n) => n + 1); }); return () => void (on = false); }, [view, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return ready ? sayIn(view, words) : null;
}
export const SayIn = createContext<Say>(sayIn('en'));
export const usePage = () => useContext(SayIn);

/** What the choices of a question with our own words are called in this language, or null for its maker's. */
const OURS: Partial<Record<SurveyQ['type'], string[]>> = { yesno: ['yes', 'no'], emoji: ['face1', 'face2', 'face3', 'face4', 'face5'], thumbs: ['thumb1', 'thumb2', 'thumb3'] };
export const oursOf = (q: SurveyQ) => OURS[q.type] ?? null;
/** Whether letters need more room between the lines than ours do. */
export const isTall = (code: string) => /[^\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]/u.test(ownName(code));
