import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { bothLevel, LEVELS, levelOf, sayLevel } from '../../functions/cantonese/levels.js';
import { meaningsOf, pairUp, syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import type { CardProgress } from '../flash/evidence';
import type { SayProgress } from './spacing';
import { isShort, ToneMark } from './ToneMark';
import { whenLabel } from '../flash/review';
import { UiIcon } from '../components/UiIcon';

// The small things every Cantonese screen shares.

const Bars = ({ n }: { n: number }) => <i aria-hidden="true">{[1, 2, 3].map((k) => <b key={k} className={k <= n ? 'on' : ''} />)}</i>;
/** How well one side of a phrase is known: three little bars, the word, and when it comes back. */
export function LevelMark({ of, say = false, tried = false, when = false }: { of: SayProgress | undefined; /** It was recorded already, so it isn't new. */ tried?: boolean; /** Saying has a rule of its own (levels.js). */ say?: boolean; when?: boolean }) {
  const n = Math.max(tried ? 1 : 0, say ? sayLevel(of) : levelOf(of));
  return <span className={'cy-level is-' + n}><Bars n={n} /><span>{LEVELS[n]}{when && of?.seen ? <small>{of.due <= Date.now() ? 'Ready to practise' : `Comes back ${whenLabel(of.due)}`}</small> : null}</span></span>;
}
/** A whole phrase in the list: the lower of saying and hearing, and both in words for whoever points at it. */
export function PhraseMark({ say, hear, tried }: { tried: boolean; say: SayProgress | undefined; hear: CardProgress | undefined }) {
  const least = tried ? 1 : 0, n = Math.max(least, bothLevel(say, hear)), words = `Say it: ${LEVELS[Math.max(least, sayLevel(say))]}. Follow it: ${LEVELS[levelOf(hear)]}.`;
  return <span className={'cy-level is-' + n} title={words}><Bars n={n} /><span className="sr-only">{words}</span></span>;
}
/** The bar with what is pressed. On a phone it lies over the page, which leaves as much room at its end as the bar is high. */
export function useBar() {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const top = bar?.closest<HTMLElement>('.cy');
    if (!bar || !top) return;
    const eye = new ResizeObserver(() => top.style.setProperty('--cy-bar', `${bar.offsetHeight}px`)); eye.observe(bar);
    return () => { eye.disconnect(); top.style.removeProperty('--cy-bar'); };
  }, [bar]);
  return [bar, setBar] as const;
}
/** A phrase with each tone's mark above its own syllable: over the Jyutping, or over the characters. */
export function Marked({ jyutping, text, ghost }: { jyutping: string; /** Show these characters, and not the Jyutping. */ text?: string; ghost?: boolean }) {
  const pieces = text === undefined ? syllablesOf(jyutping).map((s) => ({ text: s, syllable: s })) : pairUp(text, jyutping).pieces;
  return <b className={'cy-marked' + (text === undefined ? '' : ' is-han')} lang={text === undefined ? undefined : 'yue-Hant-HK'}>{pieces.map((x, i) => <Fragment key={i}>{i > 0 && text === undefined && ' '}{x.syllable ? <span><ToneMark tone={toneOf(x.syllable)} size={18} short={isShort(x.syllable)} ghost={ghost} />{x.text}</span> : x.text}</Fragment>)}</b>;
}
/** What a phrase means: the first meaning large, the others quiet. */
export function Meaning({ english, as: As = 'p', className = '' }: { english: string; as?: 'p' | 'h1' | 'h2' | 'span'; className?: string }) {
  const { first, rest } = meaningsOf(english);
  return <As className={('cy-means ' + className).trim()}>{first}{rest.length > 0 && <small>{rest.join(' · ')}</small>}</As>;
}
/** A choice of two or three, side by side. */
export function Choice<T extends string>({ value, options, onChange, label, className = '' }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return <div className={('cy-choice ' + className).trim()} role="group" aria-label={label}>{options.map((o) => <button key={o.v} type="button" aria-pressed={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}</div>;
}
/** A phrase's tags: taken off with a press, and added by typing or from the ones in use. */
export function Tags({ tags, all, onChange }: { tags: string[]; all: string[]; onChange: (tags: string[]) => void }) {
  const [typed, setTyped] = useState<string | null>(null), left = all.filter((t) => !tags.includes(t) && (!typed || t.toLowerCase().includes(typed.toLowerCase())));
  const add = (t: string) => { const v = t.trim().replace(/\s+/g, ' ').slice(0, 30); setTyped(''); if (v && !tags.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...tags, all.find((x) => x.toLowerCase() === v.toLowerCase()) ?? v]); };
  return (
    <div className="cy-tags">
      {tags.map((t) => <button key={t} type="button" className="cy-tag on" aria-label={`Take off the tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}>{t}<UiIcon name="close" size={12} /></button>)}
      {typed === null ? <button type="button" className="cy-tag is-add" onClick={() => setTyped('')}><UiIcon name="plus" size={14} />Add a tag</button> : (
        <span className="cy-tagbox">
          <input autoFocus value={typed} aria-label="New tag" placeholder="Type a tag" maxLength={30} enterKeyHint="done" onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(typed); } if (e.key === 'Escape') { e.stopPropagation(); setTyped(null); } }} onBlur={(e) => { if (!e.relatedTarget?.closest('.cy-tagbox')) { if (typed.trim()) add(typed); setTyped(null); } }} />
          {left.slice(0, 6).map((t) => <button key={t} type="button" className="cy-tag" onClick={() => add(t)}>{t}</button>)}
        </span>
      )}
    </div>
  );
}
