import { splitOf, syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import { didWords } from '../../functions/cantonese/levels.js';
import type { Hard, LogEvent } from './data';
import { localDay } from '../lib/days';
import { WAS_WORDS } from './words';

// The figures on the Progress page, all of them counted from the log: nothing is estimated. Free of React, so
// test/cantonese/plan.test.mjs can check them.

/** What was said into the microphone. */
const SPOKEN = ['said', 'said-back'];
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
    if (!SPOKEN.includes(e.did) || !Array.isArray(e.unsure)) continue;
    syllablesOf(e.jyutping).forEach((s, i) => { const t = out.get(toneOf(s)); if (!t || e.unsure!.includes(i) || e.hard?.some((h) => h.i === i && h.what === 'missing')) return; const off = e.hard?.find((h) => h.i === i && h.what === 'tone'); t.told++; if (off) { const w = off.sign ?? 'level'; t.signs[w] = (t.signs[w] ?? 0) + 1; } else t.clear++; });
  }
  return out;
}
const BAD = ['again', 'wrong', 'some parts unclear'], GOOD = ['got it', 'right', 'clear'];
/** The phrases whose last recording had something in it, and the ones that went wrong most, until they have come right twice since. */
export function troubleOf(events: LogEvent[], most = 5) {
  const by = new Map<string, { id: string; bad: number; of: number; since: number; hard: Hard[]; off: boolean }>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    // A reply that wasn't followed is no trouble with the phrase itself.
    // Nor does a try at a part say how the phrase goes.
    if (!e.phrase || e.reply || e.did === 'said-part' || (!BAD.includes(e.result) && !GOOD.includes(e.result))) continue;
    const p = by.get(e.phrase) ?? { id: e.phrase, bad: 0, of: 0, since: 0, hard: [], off: false };
    p.of++; if (BAD.includes(e.result)) { p.bad++; p.since = 0; } else p.since++;
    if (SPOKEN.includes(e.did)) { p.off = (e.hard ?? []).some((h) => h.what !== 'stop'); p.hard = e.hard ?? []; }
    by.set(e.phrase, p);
  }
  return [...by.values()].filter((p) => p.off || (p.bad >= 2 && p.since < 2)).sort((a, b) => Number(b.off) - Number(a.off) || b.bad - a.bad || b.bad / b.of - a.bad / a.of).slice(0, most);
}
/** The sound a syllable went wrong in, by its letters: “the end -k”, “the vowel aa”. */
const soundName = (h: Hard) => { const w = splitOf(h.syllable), part = h.part; return w && part === 'end' ? (w.end ? `the end -${w.end}` : `the end of ${h.syllable}`) : w && part === 'start' && w.start ? `the start ${w.start}-` : w && part === 'vowel' ? `the vowel ${w.vowel}` : `the sound of ${h.syllable}`; };
/** The sounds that went wrong, the most frequent first. */
export function soundsOf(events: LogEvent[], most = 4) {
  const by = new Map<string, { name: string; n: number; like: Set<string> }>();
  for (const h of events.flatMap((e) => (SPOKEN.includes(e.did) ? e.hard ?? [] : []))) { if (h.what !== 'sound') continue; const name = soundName(h), x = by.get(name) ?? { name, n: 0, like: new Set<string>() }; x.n++; x.like.add(h.syllable); by.set(name, x); }
  return [...by.values()].sort((a, b) => b.n - a.n).slice(0, most);
}
const WAS: Record<string, string> = { high: 'too high', low: 'too low', rise: 'not rising enough', fall: 'not falling enough', level: 'not level' };
/** One thing to listen for next: the tone or the sound that went wrong most. Empty when nothing did. */
export function listenNext(hard: Hard[]): string {
  const by = new Map<string, Hard[]>();
  for (const h of hard) { if (h.what !== 'tone' && h.what !== 'sound') continue; const k = h.what === 'tone' ? `t${h.tone ?? h.syllable.slice(-1)}${h.sign}` : soundName(h); by.set(k, [...(by.get(k) ?? []), h]); }
  const [top] = [...by.values()].sort((a, b) => b.length - a.length), h = top?.[0];
  if (!h) return '';
  if (h.what === 'tone') return `Listen for tone ${h.tone ?? h.syllable.slice(-1)} next time. It was ${top.length > 1 ? `often ${WAS[h.sign ?? 'level']}` : `${WAS[h.sign ?? 'level']} in ${h.syllable}`}.`;
  return `Listen for ${soundName(h)} next time${h.part === 'end' || h.part === 'start' || h.part === 'vowel' ? `, as in ${h.syllable}` : ''}.${h.part === 'end' && /[ptk][1-6]$/.test(h.syllable) ? ' Stop the sound short.' : ''}`;
}
/** What was hard, in a few words: “bui1 too low”, “the end of sik6”. */
export const hardWords = (h: Hard) => (h.what === 'tone' ? `${h.syllable} ${WAS_WORDS[h.sign ?? 'level']}` : h.what === 'missing' ? `${h.syllable} not heard` : h.what === 'stop' ? `a pause after ${h.syllable}` : h.part && h.part !== 'all' ? `the ${h.part} of ${h.syllable}` : `the sound of ${h.syllable}`);
export const lineWords = (e: LogEvent) => didWords(e) + (e.times && e.times > 1 ? `, ${e.times} times` : '') + (e.from === 'list' ? ', from the list' : '');
export const spent = (s: number) => (s < 60 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
