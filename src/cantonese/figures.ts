import { syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import { didWords } from '../../functions/cantonese/levels.js';
import type { Hard, LogEvent } from './data';
import { localDay } from '../lib/days';
import { SIGN_WORDS } from './words';

// The figures on the Progress page, all of them counted from the log: nothing is estimated. Free of React, so
// test/cantonese/plan.test.mjs can check them.

/** A finished practice's own line has the same seconds as the lines in it. */
const counted = (e: LogEvent) => e.did !== 'session';
export const lastDays = (n: number, now = Date.now()) => Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (n - 1 - i)); return localDay(d.getTime()); });
export function daysOf(events: LogEvent[], days: string[]) {
  const by = new Map(days.map((d) => [d, { day: d, seconds: 0, phrases: new Set<string>(), events: [] as LogEvent[] }]));
  for (const e of events) { const d = by.get(localDay(e.at)); if (!d) continue; d.events.push(e); if (counted(e)) d.seconds += e.seconds || 0; if (e.phrase) d.phrases.add(e.phrase); }
  return days.map((d) => by.get(d)!);
}
/** How many of each tone came through, of the ones we could tell. */
export function tonesOf(events: LogEvent[]) {
  const out = new Map<number, { told: number; clear: number; signs: Record<string, number> }>([1, 2, 3, 4, 5, 6].map((t) => [t, { told: 0, clear: 0, signs: {} }]));
  for (const e of events) {
    if (e.did !== 'said' || !Array.isArray(e.unsure)) continue;
    syllablesOf(e.jyutping).forEach((s, i) => { const t = out.get(toneOf(s)); if (!t || e.unsure!.includes(i) || e.hard?.some((h) => h.i === i && h.what === 'missing')) return; const off = e.hard?.find((h) => h.i === i && h.what === 'tone'); t.told++; if (off) { const w = off.sign ?? 'level'; t.signs[w] = (t.signs[w] ?? 0) + 1; } else t.clear++; });
  }
  return out;
}
const BAD = ['again', 'wrong', 'some parts unclear'], GOOD = ['got it', 'right', 'clear'];
/** The phrases that went wrong most, unless they have come right twice since. */
export function troubleOf(events: LogEvent[], most = 5) {
  const by = new Map<string, { id: string; bad: number; of: number; since: number; hard: Hard[] }>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    if (!e.phrase || (!BAD.includes(e.result) && !GOOD.includes(e.result))) continue;
    const p = by.get(e.phrase) ?? { id: e.phrase, bad: 0, of: 0, since: 0, hard: [] };
    p.of++; if (BAD.includes(e.result)) { p.bad++; p.since = 0; } else p.since++;
    if (e.hard?.length) p.hard = e.hard;
    by.set(e.phrase, p);
  }
  return [...by.values()].filter((p) => p.bad >= 2 && p.since < 2).sort((a, b) => b.bad - a.bad || b.bad / b.of - a.bad / a.of).slice(0, most);
}
/** What was hard, in a few words: “bui1 too low”, “the end of sik6”. */
export const hardWords = (h: Hard) => (h.what === 'tone' ? `${h.syllable} ${SIGN_WORDS[h.sign ?? 'level'].toLowerCase()}` : h.what === 'missing' ? `${h.syllable} not heard` : h.what === 'stop' ? `a pause after ${h.syllable}` : h.part && h.part !== 'all' ? `the ${h.part} of ${h.syllable}` : `the sound of ${h.syllable}`);
export const lineWords = (e: LogEvent) => didWords(e) + (e.times && e.times > 1 ? `, ${e.times} times` : '') + (e.from === 'list' ? ', from the list' : '');
export const spent = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
