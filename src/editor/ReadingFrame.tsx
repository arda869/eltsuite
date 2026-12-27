import { besidePhoto } from '../lib/pictureCredits';
import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { colsOf, headType, isBlank, isReading, lineOff, moreOf, plainWords, pricePrefix, ratingOf, READING, type BoxMore, type LineAs, type ReadingStyle } from './readingLooks';
import type { BoxAttrs } from './TextBox';
import { useImageSrc } from '../lib/imageSrc';
import './reading-styles.css';

// How the ten reading looks (readingLooks.ts) are drawn: the same frame while editing, for learners and on
// paper. The text comes in as children; the headline and the other single lines are typed in the frame.

/** Where a box's pictures come from: the class they are kept in, or, on paper, the ones already read. */
export type BoxPictures = { classId?: string; resolve?: (src: string) => string };
export const BoxMedia = createContext<BoxPictures>({});

function Live({ src, alt, classId }: { src: string; alt: string; classId: string }) {
  const url = useImageSrc(classId, src);
  return url ? <img src={url} alt={alt} draggable={false} /> : <span className="bx-wait" />;
}
export function BoxPhoto({ src, alt = '', className = '' }: { src?: string; alt?: string; className?: string }) {
  const media = useContext(BoxMedia);
  if (!src) return null;
  const ready = media.resolve?.(src);
  if (media.resolve && !ready) return null;
  return <span className={'bx-photo ' + className}>{media.resolve ? <img src={ready} alt={alt} /> : <Live src={src} alt={alt} classId={media.classId ?? ''} />}</span>;
}

/** A line of the frame that is typed in place. It grows as it is typed, and Enter goes on to the next one. */
function Field({ value, set, placeholder, label, className, lines = false, heading = false }: { value: string; set?: (v: string) => void; placeholder: string; label: string; className: string; lines?: boolean; heading?: boolean }) {
  if (!set) return value.trim() ? <div className={className} {...(heading ? { role: 'heading', 'aria-level': 3 } : {})}>{value}</div> : null;
  return (
    <div className={className + ' bx-f' + (value ? '' : ' is-blank')} contentEditable={false} data-v={(value || placeholder) + '\u200b'}>
      <textarea
        rows={1}
        cols={1}
        className="box-input"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        onChange={(e) => set(lines ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || lines || e.nativeEvent.isComposing) return;
          e.preventDefault();
          const box = e.currentTarget.closest('.tbox');
          const all = [...(box?.querySelectorAll<HTMLElement>('textarea.box-input, .tbox-content [contenteditable]:not([contenteditable="false"]), .tbox-content') ?? [])];
          const next = all.slice(all.indexOf(e.currentTarget) + 1).find((el) => el.tagName === 'TEXTAREA' || el.classList.contains('tbox-content'));
          if (next?.tagName === 'TEXTAREA') next.focus();
          else next?.dispatchEvent(new CustomEvent('bx-enter', { bubbles: true }));
        }}
      />
    </div>
  );
}

const Star = ({ on }: { on: boolean }) => (
  <svg className={'bx-star' + (on ? ' on' : '')} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z" /></svg>
);
export const ratingWords = (m: BoxMore) => (m.scale === 'ten' ? `${ratingOf(m)} out of 10` : `${ratingOf(m)} ${ratingOf(m) === 1 ? 'star' : 'stars'} out of 5`);
function Rating({ m, set }: { m: BoxMore; set?: (p: BoxMore) => void }) {
  const r = ratingOf(m);
  if (!r && !set) return null;
  if (m.scale === 'ten') return <span className="bx-ten" contentEditable={set ? false : undefined} role="img" aria-label={ratingWords(m)}>{r || '–'}<small>/10</small></span>;
  if (!set) return <span className="bx-stars" role="img" aria-label={ratingWords(m)}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} on={i <= r} />)}</span>;
  return (
    <span className="bx-stars" contentEditable={false} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={i === r} aria-label={`${i} out of 5`} onClick={() => set({ rating: i === r ? 0 : i })}><Star on={i <= r} /></button>
      ))}
    </span>
  );
}

const Stamp = () => (
  <span className="bx-stamp"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 15c2 0 2-1.4 4.5-1.4S10 15 12 15s2.5-1.4 4.5-1.4S19 15 21 15M3 19c2 0 2-1.4 4.5-1.4S10 19 12 19s2.5-1.4 4.5-1.4S19 19 21 19M12 11V3l6 8z" /></svg><b>1st</b></span></span>
);

/** The edge of a cutting, as a shape that keeps its teeth at any width. */
const JAG = [3, 0, 5, 2, 6, 1, 4, 0, 3, 6, 2, 5, 1, 4, 6, 0, 3, 5, 2, 0, 4, 6, 1, 3, 5, 0, 2, 6, 4, 1, 3, 0, 5, 2, 6, 3, 1, 4, 0, 5, 2, 6, 3, 0, 4, 1, 5, 2, 6, 0, 3];
export function cuttingEdge(edges: BoxMore['edges']): string | undefined {
  if (edges === 'straight') return undefined;
  const N = JAG.length - 1;
  const y = (i: number) => (edges === 'scissors' ? (i % 2 ? 0 : 5) : JAG[i % JAG.length]);
  const top = JAG.map((_, i) => `${(i * 100) / N}% ${y(i)}px`);
  const foot = JAG.map((_, i) => `${((N - i) * 100) / N}% calc(100% - ${y(N - i + 7)}px)`);
  return `polygon(${[...top, ...foot].join(',')})`;
}

type Pick = { picks: Record<number, number>; pick: (q: number, o: number) => void; best: number };
const Picks = createContext<Pick | null>(null);

const cssText = (s: string) => `"${s.replace(/["\\\n\r]/g, ' ').trim()}"`;

/** The classes and settings a look puts on its box. */
export function readingClass(attrs: BoxAttrs, counts: { items: number; results: number }): { className: string; style: CSSProperties } {
  const style = attrs.style as ReadingStyle;
  const m = moreOf(attrs as never);
  const vars: Record<string, string | number> = { '--bx-cols': colsOf(style, m, attrs.numbering), '--bx-n': Math.max(1, Math.min(4, counts.items)) };
  const flags: string[] = [];
  if (style === 'interview' && m.speakers === 'names') { vars['--bx-q'] = cssText(m.asks || 'Q'); vars['--bx-a'] = cssText(m.answersName || 'A'); flags.push('names'); }
  if (style === 'profiles') flags.push('ph-' + (m.shape ?? 'round'));
  if (style === 'quiz') { if (m.answers === 'bubbles') flags.push('bubbles'); if (m.results === false) flags.push('no-results'); }
  if (style === 'guide') { flags.push('photo-' + (m.photo ?? 'right')); if (m.numbers === 'big') flags.push('big-n'); if (m.tips === false) flags.push('no-note'); }
  if (style === 'profiles' && m.abouts === false) flags.push('no-note');
  if (style === 'ads') { flags.push('board-' + (m.board ?? 'cork')); if (m.strips) flags.push('strips'); }
  if (style === 'menu' && m.descs === false) flags.push('no-desc');
  if (style === 'cutting') flags.push('edge-' + (m.edges ?? 'torn'));
  if ((style === 'cutting' || style === 'postcard') && m.tilt !== false) flags.push('tilted');
  if (counts.items < 2) flags.push('one');
  if (style === 'quiz') flags.push('r-' + Math.min(4, counts.results));
  if (attrs.src) flags.push('has-photo');
  return { className: ['tbox', 'bx', 's-' + style, 't-' + (attrs.tone ?? 'grey'), 'ty-' + headType(style, m), ...(attrs.numbering && attrs.numbering !== 'none' && READING[style].numbering ? ['num-' + attrs.numbering] : []), ...flags].join(' '), style: vars as CSSProperties };
}

type FrameProps = {
  attrs: BoxAttrs;
  children: ReactNode;
  counts: { items: number; results: number };
  /** While editing: changes to the box's own fields. */
  set?: (patch: Partial<BoxAttrs>) => void;
  setMore?: (patch: BoxMore) => void;
  /** While editing: the place to add the box's photo. */
  photoPlace?: ReactNode;
  /** On paper both sides of a postcard show. */
  paper?: boolean;
  /** A small picture of the look, in the Add window: nothing in it can be pressed. */
  preview?: boolean;
};

export function ReadingFrame({ attrs, children, counts, set, setMore, photoPlace, paper, preview }: FrameProps) {
  const style = attrs.style as ReadingStyle;
  const m = moreOf(attrs as never);
  const src = attrs.src ?? '';
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [turned, setTurned] = useState(false);
  const best = useMemo(() => {
    const n: number[] = [];
    Object.values(picks).forEach((o) => { n[o] = (n[o] ?? 0) + 1; });
    return n.length ? Array.from(n, (v) => v ?? 0).indexOf(Math.max(...n.filter((v) => v))) : -1;
  }, [picks]);
  const own = (key: 'label' | 'meta', placeholder: string, className: string, more: { label?: string; heading?: boolean } = {}) => (
    <Field value={String(attrs[key] ?? '')} set={set && ((v) => set({ [key]: v }))} placeholder={placeholder} label={more.label ?? placeholder} className={className} heading={more.heading} />
  );
  const extra = (key: 'intro' | 'byline' | 'paper' | 'extra' | 'price' | 'caption' | 'verdict' | 'address', placeholder: string, className: string, more: { label?: string; lines?: boolean } = {}) => (
    <Field value={String(m[key] ?? '')} set={setMore && ((v) => setMore({ [key]: v } as BoxMore))} placeholder={placeholder} label={more.label ?? placeholder} className={className} lines={more.lines} />
  );
  const photo = (className = '') => (src ? <BoxPhoto src={src} alt={m.alt ?? ''} className={className} /> : photoPlace ?? null);
  const { className, style: vars } = readingClass(attrs, counts);
  const body = () => <div className={'tbox-body' + (set ? '' : ' bx-live')}>{children}</div>;
  // Only a credit the teacher typed stands here: one from a library is at the end of the lesson (pictureCredits.ts).
  const by = besidePhoto(m.credit), credit = src && by ? <div className="bx-credit" contentEditable={setMore ? false : undefined}>{by}</div> : null;
  // The outer element is what a look measures itself against, so it fits a phone and a narrow column on paper.
  const wrap = (inner: ReactNode) => <div className="bx-wrap"><div className={className} style={vars}>{inner}</div></div>;

  switch (style) {
    case 'feature':
      return wrap(
        <>
          <div className="bx-hero">
            {photo()}
            <div className="bx-hero-t">
              {own('meta', 'Section', 'bx-chip', { label: 'Section, for example Life' })}
              {own('label', 'Write a headline', 'bx-head', { heading: true })}
            </div>
          </div>
          {extra('intro', 'Write a short introduction…', 'bx-intro', { label: 'Introduction' })}
          {(set || m.byline?.trim() || credit) && <div className="bx-by">{extra('byline', 'Words by…', 'bx-byline', { label: 'Who wrote it' })}{credit}</div>}
          {body()}
        </>,
      );
    case 'cutting':
      return (
        <>{wrap(
          <div className="bx-cut-wrap">
            <div className="bx-cut" style={{ clipPath: paper ? undefined : cuttingEdge(m.edges) }}>
              {extra('paper', 'Name of the newspaper', 'bx-paper')}
              {(set || attrs.meta || m.extra || m.price) && <div className="bx-dateline">{own('meta', 'Date', 'bx-date')}{extra('extra', 'Section', 'bx-sec')}{extra('price', 'Price', 'bx-cost', { label: 'What the newspaper cost' })}</div>}
              {own('label', 'Write a headline', 'bx-head', { heading: true })}
              {extra('intro', 'A short line under it (you can leave this out)', 'bx-stand', { label: 'Line under the headline' })}
              {extra('byline', 'By…', 'bx-byline', { label: 'Who wrote it' })}
              {body()}
            </div>
          </div>,
        )}</>
      );
    case 'interview':
      return wrap(
        <>
          <div className="bx-top">{own('meta', 'Interview', 'bx-chip', { label: 'Section, for example Interview' })}<span className="bx-rule" aria-hidden="true" contentEditable={set ? false : undefined} /></div>
          {own('label', 'Write a headline', 'bx-head', { heading: true })}
          {(photoPlace || src || m.intro?.trim() || set) && (
            <div className="bx-who">
              {(src || photoPlace) && <div className="bx-portrait">{photo()}{(src || m.caption) && extra('caption', 'Name, age', 'bx-cap', { label: 'Words under the portrait' })}{credit}</div>}
              {extra('intro', 'Who is it, and why are we talking to them? Write a short introduction.', 'bx-intro', { label: 'Introduction' })}
            </div>
          )}
          {body()}
        </>,
      );
    case 'profiles':
      return wrap(
        <>
          {(set || attrs.meta || attrs.label) && <div className="bx-meet">{own('meta', 'Meet', 'bx-meet-a', { label: 'First word, for example Meet' })}{own('label', 'who? Write a heading', 'bx-head', { heading: true, label: 'Heading' })}</div>}
          {body()}
        </>,
      );
    case 'quiz':
      return (
        <Picks.Provider value={set || paper || preview ? null : { picks, best, pick: (q, o) => setPicks((p) => { const next = { ...p }; if (next[q] === o) delete next[q]; else next[q] = o; return next; }) }}>
          {wrap(
            <>
              <div className="bx-title2">{own('meta', 'First part', 'bx-head', { label: 'First part of the heading' })}{own('label', 'and the second part?', 'bx-head2', { heading: true, label: 'Second part of the heading' })}</div>
              {extra('intro', 'Tell learners what to do', 'bx-todo')}
              {body()}
            </>,
          )}
        </Picks.Provider>
      );
    case 'review':
      return wrap(
        <>
          {(src || photoPlace) && <div className="bx-side">{photo()}{credit}</div>}
          <div className="bx-main">
            {own('meta', 'Film, book, place…', 'bx-kick', { label: 'What kind of review' })}
            {own('label', 'What are you reviewing?', 'bx-head', { heading: true })}
            {(set || ratingOf(m) > 0 || m.extra?.trim()) && <div className="bx-rate"><Rating m={m} set={setMore} />{extra('extra', 'Type, length, age…', 'bx-facts', { label: 'Details' })}</div>}
            {body()}
            {m.verdictOn !== false && (set || m.verdict?.trim()) && <div className="bx-verdict"><span contentEditable={set ? false : undefined}>Verdict</span>{extra('verdict', 'In one sentence…', 'bx-verdict-t', { label: 'Verdict' })}</div>}
            {extra('byline', 'Reviewed by…', 'bx-byline', { label: 'Who wrote it' })}
          </div>
        </>,
      );
    case 'guide':
      return wrap(
        <>
          <div className="bx-main">
            {extra('extra', 'Travel guide', 'bx-kick', { label: 'Small line at the top' })}
            {own('meta', 'A short line', 'bx-hand', { label: 'Short line above the place' })}
            {own('label', 'Place', 'bx-head', { heading: true })}
            <span className="bx-dash" aria-hidden="true" contentEditable={set ? false : undefined} />
            {body()}
          </div>
          {(src || photoPlace) && <div className="bx-side">{photo()}{src && extra('caption', 'What the photo shows', 'bx-cap', { label: 'Words under the photo' })}{credit}</div>}
        </>,
      );
    case 'postcard': {
      const showFront = !!(src || attrs.label?.trim());
      const front = (set || showFront) && (
        <div className={'bx-front' + (src ? '' : ' no-photo')} key="front">
          {photo()}
          <div className="bx-greet">{own('meta', 'Greetings from', 'bx-hand', { label: 'Words above the place' })}{own('label', 'Place', 'bx-head', { heading: true })}</div>
          {credit}
        </div>
      );
      const back = (
        <div className="bx-back" key="back">
          {body()}
          <div className="bx-addr">
            {m.stamp !== false && <div className="bx-post" contentEditable={set ? false : undefined}>{(set || m.extra?.trim()) && <div className="bx-mark">{extra('extra', 'Town, date', 'bx-mark-t', { label: 'Postmark', lines: true })}</div>}<Stamp /></div>}
            {extra('address', 'Name\nAddress', 'bx-lines', { label: 'Name and address', lines: true })}
          </div>
        </div>
      );
      const both = !!set || !!paper;
      return (
        <div className="bx-wrap"><div className={className + (both ? ' both' : '')} style={vars}>
          {both ? <>{front}{back}</> : turned && showFront ? front : back}
          {!both && !preview && showFront && <button type="button" className="btn small-btn bx-turn" onClick={() => setTurned((v) => !v)}>Turn it over</button>}
        </div></div>
      );
    }
    case 'menu':
      return wrap(
        <div className="bx-menu">
          <div className="bx-menu-h">{own('label', 'Name of the café', 'bx-head', { heading: true })}{extra('extra', 'Opening hours', 'bx-hours')}<span className="bx-dash" aria-hidden="true" contentEditable={set ? false : undefined} /></div>
          {body()}
        </div>,
      );
    default:
      return wrap(body());
  }
}

/** One piece of a look: a person, a question, a place, an ad, a section of the menu, a quiz result. */
export function ReadingPiece({ kind, src, alt, n, children, photo, editing, contact, best, noTitle, style }: { kind: string; src?: string; alt?: string; n: number; children: ReactNode; photo?: ReactNode; editing?: boolean; contact?: string; best?: boolean; noTitle?: boolean; style: string }) {
  const picture = style === 'profiles' ? (src ? <BoxPhoto src={src} alt={alt} /> : photo ?? null) : null;
  return (
    <div className={`bx-part bx-${kind}` + (editing ? '' : ` k${((n - 1) % 4) + 1}`) + (best ? ' is-best' : '') + (noTitle ? ' no-title' : '')} style={editing ? undefined : ({ '--bx-i': n } as CSSProperties)}>
      {picture && <div className="bx-frame">{picture}</div>}
      <div className={editing ? 'bx-part-edit' : 'bx-part-body'}>{children}</div>
      {contact && <div className="bx-strips" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i}>{contact}</span>)}</div>}
    </div>
  );
}

/** One line of a piece, on the screen or on paper. */
export function ReadingLine({ as, prefix, children }: { as: string; prefix?: string; children: ReactNode }) {
  return <p className={'bx-l bx-' + as}><span>{prefix}{children}</span></p>;
}

/** How many people, questions… and results a box shows. */
export const countPieces = (content: JSONContent[] | undefined) => {
  const parts = (content ?? []).filter((n) => n.type === 'textBoxPart' && !isBlank(n));
  return { items: parts.filter((n) => n.attrs?.kind !== 'result').length, results: parts.filter((n) => n.attrs?.kind === 'result').length };
};
/** What a tear-off strip says: the last line of the ad. */
export const contactOf = (part: JSONContent) => plainWords([...(part.content ?? [])].reverse().find((n) => n.type === 'boxLine' && n.attrs?.as === 'note'));

function Options({ q, name, options, render }: { q: number; name: string; options: { node: JSONContent; k: string }[]; render: (n: JSONContent, k: string) => ReactNode }) {
  const ctx = useContext(Picks);
  // Words with a question or a link in them can't also be a button.
  const plain = options.every(({ node }) => (node.content ?? []).every((c) => c.type === 'hardBreak' || (c.type === 'text' && !(c.marks ?? []).some((mk) => ['definition', 'link', 'lessonLink'].includes(mk.type)))));
  if (!ctx || !plain) return <>{options.map(({ node, k }) => <ReadingLine key={k} as="option">{(node.content ?? []).map((c, i) => render(c, `${k}.${i}`))}</ReadingLine>)}</>;
  return (
    <div className="bx-options" role="group" aria-label={name || `Question ${q}`}>
      {options.map(({ node, k }, i) => (
        <button key={k} type="button" className="bx-l bx-option" aria-pressed={ctx.picks[q] === i} onClick={() => ctx.pick(q, i)}><span>{(node.content ?? []).map((c, j) => render(c, `${k}.${j}`))}</span></button>
      ))}
    </div>
  );
}

function Piece({ node, k, n, attrs, render }: { node: JSONContent; k: string; n: number; attrs: BoxAttrs; render: (n: JSONContent, k: string) => ReactNode }) {
  const picks = useContext(Picks);
  const m = moreOf(attrs as never);
  const kids: ReactNode[] = [];
  const content = node.content ?? [];
  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    const key = `${k}.${i}`;
    if (c.type !== 'boxLine') { if (!isBlank(c)) kids.push(render(c, key)); continue; }
    const as = String(c.attrs?.as ?? 'title') as LineAs;
    if (as === 'option') {
      const run: { node: JSONContent; k: string }[] = [];
      for (; content[i]?.type === 'boxLine' && content[i].attrs?.as === 'option'; i++) if (!isBlank(content[i])) run.push({ node: content[i], k: `${k}.${i}` });
      i--;
      if (run.length) kids.push(<Options key={key} q={n} name={plainWords(content[0])} options={run} render={render} />);
      continue;
    }
    if (isBlank(c) || lineOff(attrs.style, as, m)) continue;
    kids.push(<ReadingLine key={key} as={as} prefix={as === 'price' ? pricePrefix(plainWords(c), m) : ''}>{(c.content ?? []).map((x, j) => render(x, `${key}.${j}`))}</ReadingLine>);
  }
  const contact = attrs.style === 'ads' && m.strips ? contactOf(node).trim() : '';
  const noTitle = !content.some((c) => c.type === 'boxLine' && c.attrs?.as === 'title' && !isBlank(c));
  return <ReadingPiece kind={String(node.attrs?.kind ?? 'item')} src={node.attrs?.src} alt={node.attrs?.alt} n={n} style={attrs.style} contact={contact} noTitle={noTitle} best={node.attrs?.kind === 'result' && picks?.best === n - 1}>{kids}</ReadingPiece>;
}

/** The inside of a box for learners: its pieces, without the ones still empty. */
export function ReadingContent({ node, k, render }: { node: JSONContent; k: string; render: (n: JSONContent, k: string) => ReactNode }) {
  const attrs = node.attrs as BoxAttrs;
  const m = moreOf(attrs as never);
  let items = 0, results = 0;
  return (
    <>
      {(node.content ?? []).map((c, i) => {
        const key = `${k}.${i}`;
        if (c.type !== 'textBoxPart') return !isReading(attrs.style) || !isBlank(c) ? render(c, key) : null;
        const result = c.attrs?.kind === 'result';
        // A result keeps its letter even when one before it is still empty.
        const n = result ? ++results : isBlank(c) ? 0 : ++items;
        if (isBlank(c) || (result && (attrs.style !== 'quiz' || m.results === false))) return null;
        return <Piece key={key} node={c} k={key} n={n} attrs={attrs} render={render} />;
      })}
    </>
  );
}
