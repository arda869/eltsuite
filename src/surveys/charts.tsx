import { Quote } from './Translated';
import type { ReactNode } from 'react';
import { choicesOf, type SurveyForm, type SurveyQ, type ViewResult } from '../../functions/surveys/model.js';
import { aboutOf, looksFor, type AboutType, type Block, type Look, type Reading, type View } from '../../functions/surveys/board.js';
import { mix } from './look';
import { rangeText } from '../lib/surveyScore';

// The charts of a survey's answers: on its dashboard, under Answers, on the page somebody else is shown, and on paper. Plain
// lists of numbers drawn as bars, so they read well aloud. One colour, the survey's; parts being compared are steps of it, in
// a fixed order, with a pattern on the last two (checked for colour-blind readers: neighbours are at least 24 apart).
// `fine`: on a dashboard, where the answer comes first in words and the bar it is about stands out.

/** Parts being compared: the survey's own colour, a light and a dark of it, and a warm grey. */
const partsOf = (hex: string) => [hex, mix(hex, '#ffffff', .55), mix(hex, '#000000', .5), '#8f8880'].map((c, i) => `var(--part-${i}, ${c})`);
const MOST_PARTS = 4;
export const LOOK_NAMES: Record<Look, string> = { bars: 'Bars', columns: 'Columns', whole: 'One bar, in parts', line: 'Line over time', number: 'Average', table: 'Table', order: 'In order', words: 'What people wrote', themes: 'Themes' };

type R = ViewResult & { kept?: boolean };
type Part = { key: string; name: string; n: number; r?: R };
const pc = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
const one = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const monthName = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
export const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** Yes in the full colour, No in grey: neither is more of the other. */
const YES_NO = (hex: string) => [{ back: hex, ink: '#fff' }, { back: '#a9a49d', ink: '#262420' }];
/** Steps of one colour, light to dark, for answers that have an order. */
function steps(hex: string, k: number) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Array.from({ length: k }, (_, i) => { const t = k === 1 ? 1 : .2 + (.8 * i) / (k - 1), [r, g, b] = c.map((v) => Math.round(255 - (255 - v) * t)); return { back: `rgb(${r}, ${g}, ${b})`, ink: r * .299 + g * .587 + b * .114 > 150 ? '#262420' : '#fff' }; });
}

const viewOf = (v: View | null, q: string): R | undefined => (q === 'score' ? v?.score : v?.questions[q]) as R | undefined;
/** What somebody is told in place of a chart. */
function gap(r: R | undefined): string {
  if (!r) return 'No answers yet.';
  if (r.wait && !r.counts) return 'AI is translating these answers. They show when all of them are ready.';
  if (r.few) return 'This is hidden, because it could show who said what.';
  if (r.self) return 'The answers are split by this question.';
  if (r.together) return 'This is only shown for everyone together.';
  if (r.kept) return `${people(r.n ?? 0)} wrote an answer. Written answers aren’t shown here.`;
  return r.n === 0 ? 'No answers yet.' : '';
}
/** The names of what is counted. */
function labelsOf(type: AboutType, q: SurveyQ | undefined, r: R, form: SurveyForm): string[] {
  if (type === 'score') return [...(form.score?.profiles ?? []).map((p, i) => `${p.name.trim() || `Range ${i + 1}`} (${rangeText(p)})`), ...((r.counts?.at(-1) ?? 0) ? ['Outside every range'] : [])];
  if (r.bins) return r.bins.map((b) => (b.from === b.to ? String(b.from) : `${b.from} to ${b.to}`));
  if (r.months) return r.months.map((m) => monthName(m.m));
  return choicesOf(q!);
}
const countsOf = (r: R): (number | null)[] => r.bins?.map((b) => b.n) ?? r.months?.map((m) => m.n) ?? r.counts ?? [];

/** How a block is really drawn, when what was chosen can't show what is being compared. */
export function lookNow(type: AboutType, show: Look, reading: Reading, parts = reading.groups.length): Look {
  const can = looksFor(type), pick = can.includes(show) ? show : can[0];
  if (pick === 'line' && (parts < 2 || !(reading.compare === 'rounds'))) return can.includes('number') ? 'number' : can[0];
  if (parts > MOST_PARTS && (pick === 'bars' || pick === 'columns')) return can.includes('whole') ? 'whole' : 'table';
  if (parts && type === 'number' && pick === 'columns') return 'number';
  return pick;
}
/** The looks offered for a block now. */
export const looksNow = (type: AboutType, reading: Reading | null) => looksFor(type).filter((l) => l !== 'line' || (reading?.compare === 'rounds' && reading.groups.length > 1));

function Row({ label, n, of, max, share, colour, part, name, rest }: { /** Not the answer most people gave. */ rest?: boolean; label: ReactNode; n: number | null; of: number; max: number; share: boolean; colour?: string; part?: number; name?: string }) {
  return (
    <li className="svd-row" data-rest={rest || undefined} data-tip={n === null ? undefined : `${name ? `${name}: ` : ''}${people(n)}, ${pc(n, of)}%`}>
      {label !== null && <span className="svd-label">{label}</span>}
      {n === null ? <span className="svd-hush">Kept hidden</span> : <><span className="svd-track" aria-hidden="true"><i data-part={part} style={{ width: `${max ? (n / max) * 100 : 0}%`, minWidth: n ? undefined : 0, background: colour }} /></span><b className="svd-n">{share ? `${pc(n, of)}%` : n}{name && <span className="sr-only"> {name}</span>}</b></>}
    </li>
  );
}
const Key = ({ parts, colour }: { parts: Part[]; colour: string }) => <ul className="svd-key">{parts.map((p, i) => <li key={p.key}><i data-part={i} style={{ background: partsOf(colour)[i] }} aria-hidden="true" />{p.name}</li>)}</ul>;

function Bars({ labels, parts, share, colour, lead }: { labels: string[]; parts: Part[]; share: boolean; colour: string; lead?: number[] }) {
  const alone = parts.length === 1, max = Math.max(1, ...parts.flatMap((p) => countsOf(p.r!).map((n) => (share ? ((n ?? 0) / Math.max(1, p.r!.n ?? p.n)) * 100 : n ?? 0))));
  if (alone) return <ul className="svd-bars">{labels.map((l, i) => { const n = countsOf(parts[0].r!)[i] ?? null; return <Row key={i} rest={!!lead && !lead.includes(i)} label={l} n={n} of={parts[0].r!.n ?? parts[0].n} max={share ? (max * (parts[0].r!.n ?? parts[0].n)) / 100 : max} share={share} />; })}</ul>;
  return <><Key parts={parts} colour={colour} /><ul className="svd-bars svd-many">{labels.map((l, i) => <li key={i}><span className="svd-label">{l}</span><ul>{parts.map((p, k) => { const of = p.r!.n ?? p.n; return <Row key={p.key} label={null} name={p.name} n={countsOf(p.r!)[i] ?? null} of={of} max={share ? (max * of) / 100 : max} share={share} colour={partsOf(colour)[k]} part={k} />; })}</ul></li>)}</ul></>;
}
function Columns({ labels, parts, share, ends, colour, lead }: { colour: string; lead?: number[]; labels: string[]; parts: Part[]; share: boolean; ends?: [string, string] }) {
  const alone = parts.length === 1, val = (p: Part, i: number) => { const n = countsOf(p.r!)[i] ?? null; return n === null ? null : share ? pc(n, p.r!.n ?? p.n) : n; }, max = Math.max(1, ...parts.flatMap((p) => labels.map((_, i) => val(p, i) ?? 0)));
  // Many narrow columns: the sign is said once, under them, and nothing stands over a column that isn't there.
  const dense = labels.length * parts.length > 12;
  return (
    <>{!alone && <Key parts={parts} colour={colour} />}
      <ul className="svd-cols" data-dense={dense || undefined}>{labels.map((l, i) => (
        <li key={i} data-rest={(!!lead && !lead.includes(i)) || undefined}><span className="svd-stand">{parts.map((p, k) => { const v = val(p, i); return <span key={p.key} className="svd-col" data-tip={v === null ? undefined : `${alone ? l : `${p.name}, ${l}`}: ${people(countsOf(p.r!)[i] ?? 0)}, ${pc(countsOf(p.r!)[i] ?? 0, p.r!.n ?? p.n)}%`}><b data-none={(dense && v === 0) || undefined}>{v === null ? '?' : v}{share && v !== null ? dense ? <span className="sr-only">%</span> : <small>%</small> : ''}{!alone && <span className="sr-only"> {p.name}</span>}</b><i data-part={alone ? undefined : k} style={{ height: `calc((100% - 24px) * ${(v ?? 0) / max})`, background: alone ? undefined : partsOf(colour)[k] }} aria-hidden="true" /></span>; })}</span><span className="svd-foot">{l}</span></li>
      ))}</ul>
      {ends && (ends[0] || ends[1]) && <p className="svd-ends"><span>{ends[0]}</span><span>{ends[1]}</span></p>}{dense && share && <p className="svd-note">The numbers are percentages.</p>}</>
  );
}
const SMALL = 12, said = (n: number, of: number) => (pc(n, of) ? `${pc(n, of)}%` : 'under 1%');
/** Each line is all the answers, in parts, light to dark in the order of the choices. A part too narrow for its number has
 *  it under the line, with its name. */
function Whole({ labels, lines, colour, two }: { /** Yes and No. */ two?: boolean; labels: string[]; lines: { key: string; name: string; r?: R }[]; colour: string }) {
  const shades = two ? YES_NO(colour) : steps(colour, labels.length);
  return (
    <><ul className="svd-key">{labels.map((l, i) => <li key={i}><i style={{ background: shades[i].back }} aria-hidden="true" />{l}</li>)}</ul>
      <ul className="svd-wholes">{lines.map((x) => {
        const why = gap(x.r), counts = x.r ? countsOf(x.r) : [], of = x.r?.n ?? counts.reduce<number>((a, b) => a + (b ?? 0), 0);
        return <li key={x.key}>{x.name && <span className="svd-label">{x.name}</span>}{why ? <span className="svd-hush">{why}</span> : counts.some((n) => n === null) ? <span className="svd-hush">Some of these are too few to show.</span>
          : <><span className="svd-whole">{counts.map((n, i) => (n ? <span key={i} style={{ flexGrow: n, background: shades[i].back, color: shades[i].ink }} data-tip={`${labels[i]}: ${people(n)}, ${said(n, of)}`}><b data-small={pc(n, of) < SMALL || undefined}>{said(n, of)}</b><span className="sr-only"> {labels[i]}. </span></span> : null))}</span>
            {counts.some((n) => n && pc(n, of) < SMALL) && <span className="svd-rest" aria-hidden="true">{counts.map((n, i) => (n && pc(n, of) < SMALL ? <span key={i}><i style={{ background: shades[i].back }} />{labels[i]} {said(n, of)}</span> : null))}</span>}</>}</li>;
      })}</ul></>
  );
}
function Line({ parts, low, high, colour }: { parts: Part[]; low: number; high: number; colour: string }) {
  const W = 600, H = 200, L = 44, R = 44, T = 28, B = 16, got = parts.map((p, i) => ({ ...p, i, v: p.r?.mean })).filter((p): p is Part & { i: number; v: number } => p.v !== undefined);
  const x = (i: number) => L + (parts.length === 1 ? 0 : (i / (parts.length - 1)) * (W - L - R)), y = (v: number) => T + (1 - (v - low) / (high - low || 1)) * (H - T - B);
  return (
    <figure className="svd-line"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={got.map((p) => `${p.name}: ${p.v.toFixed(1)}, ${people(p.r!.n ?? p.n)}`).join('. ')}>
      {[low, (low + high) / 2, high].map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e3e0da" /><text x={L - 12} y={y(t) + 4} textAnchor="end" className="svd-tick">{one(t)}</text></g>)}
      <polyline points={got.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {got.map((p) => <g key={p.key}><circle cx={x(p.i)} cy={y(p.v)} r="5" fill={colour} stroke="#fff" strokeWidth="2" /><text x={x(p.i)} y={y(p.v) - 12} textAnchor="middle" className="svd-val">{p.v.toFixed(1)}</text></g>)}
    </svg><figcaption aria-hidden="true">{parts.map((p) => <span key={p.key}>{p.name}{p.r?.mean !== undefined && <small>{people(p.r.n ?? p.n)}</small>}</span>)}</figcaption></figure>
  );
}
function Numbers({ parts, unit, alone }: { parts: Part[]; unit: string; alone: boolean }) {
  const now = parts.map((p) => ({ ...p, said: p.r?.mean === undefined ? gap(p.r) || 'Too few to show' : '' }));
  if (alone) return now[0].said ? <p className="svd-hush">{now[0].said}</p> : <p className="svd-big"><b>{now[0].r!.mean!.toFixed(1)}</b> <span>{unit}</span></p>;
  return <ul className="svd-means">{now.map((p) => <li key={p.key}><span className="svd-label">{p.name}</span>{p.said ? <span className="svd-hush">{p.said}</span> : <span className="svd-mean"><small>{people(p.r!.n ?? p.n)}</small><b>{p.r!.mean!.toFixed(1)}</b></span>}</li>)}</ul>;
}
function Table({ labels, parts, share, first, type }: { labels: string[]; parts: Part[]; share: boolean; first: string; type: AboutType }) {
  const cell = (p: Part, i: number) => { if (!p.r || gap(p.r)) return '–'; if (type === 'rank') return p.r.avgRank ? one(p.r.avgRank[i]) : '–'; const n = countsOf(p.r)[i] ?? null; return n === null ? 'Hidden' : share ? `${pc(n, p.r.n ?? p.n)}%` : n; };
  return (
    <div className="svd-scroll" tabIndex={0} role="group" aria-label={first}><table className="svd-table"><thead><tr><th scope="col">{first}</th>{parts.length === 1 ? <th scope="col">{type === 'rank' ? 'Average place' : share ? 'Share' : 'People'}</th> : parts.map((p) => <th key={p.key} scope="col">{p.name}</th>)}</tr></thead>
      <tbody>{labels.map((l, i) => <tr key={i}><th scope="row">{l}</th>{parts.map((p) => <td key={p.key}>{cell(p, i)}</td>)}</tr>)}</tbody>
      {type !== 'rank' && <tfoot><tr><th scope="row">Answered by</th>{parts.map((p) => <td key={p.key}>{p.r?.n ?? '–'}</td>)}</tr></tfoot>}</table></div>
  );
}
function GridTable({ q, r, share }: { q: SurveyQ; r: R; share: boolean }) {
  const cols = choicesOf(q);
  return (
    <div className="svd-scroll" tabIndex={0} role="group" aria-label={q.prompt}><table className="svd-table"><thead><tr><th scope="col">Statement</th>{cols.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
      <tbody>{(q.rows ?? []).map((l, i) => { const x = r.rows?.[i]; return <tr key={i}><th scope="row">{l}</th>{!x || x.few || x.self ? <td colSpan={cols.length}>{gap(x)}</td> : cols.map((_, k) => { const n = x.counts?.[k] ?? null; return <td key={k}>{n === null ? 'Hidden' : share ? `${pc(n, x.n ?? 0)}%` : n}</td>; })}</tr>; })}</tbody></table></div>
  );
}

/** Written answers in their themes: how many are in each, some of them, and the others when somebody asks. */
function Themes({ t, share, quotes = 2 }: { t: NonNullable<R['themes']>; share: boolean; quotes?: number }) {
  const of = t.list.reduce((a, x) => a + x.n, t.rest), max = Math.max(1, t.rest, ...t.list.map((x) => x.n));
  return (
    <ul className="svd-bars svd-themes">{t.list.map((x) => { const all = x.texts ?? [], said = [...new Set(all)], left = said.slice(quotes), quote = (s: string) => { const k = all.filter((y) => y === s).length; return <li key={s}>{s}{k > 1 && <small> ({k} people)</small>}</li>; }; return (
      <li key={x.id}><ul><Row label={x.name} n={x.n} of={of} max={max} share={share} /></ul>
        {said.length > 0 && <ul className="svd-said">{said.slice(0, quotes).map(quote)}</ul>}
        {left.length > 0 && <details><summary><span>Show {left.length} more</span><span>Show fewer</span></summary><ul className="svd-said">{left.map(quote)}</ul>{x.n > all.length && <p className="svd-note">These are {all.length} of {x.n} answers.</p>}</details>}</li>
    ); })}{t.rest > 0 && <li className="is-rest"><ul><Row label="Not sure" n={t.rest} of={of} max={max} share={share} /></ul></li>}</ul>
  );
}

/** What a block is called when the maker hasn't given it a name. */
export function nameOfBlock(form: SurveyForm, b: Block): string {
  if (b.kind === 'text') return '';
  if (b.title?.trim()) return b.title.trim();
  return b.q === 'count' ? 'People who answered' : b.q === 'score' ? 'Score' : aboutOf(form, b)?.q?.prompt ?? 'A question that has gone';
}

/** What a chart draws: the parts being compared, or everyone together. Said once, for the chart and the number beside its name. */
function drawn(reading: Reading, id: string, type: AboutType): { split: boolean; got: Part[]; compared: boolean; parts: Part[] } {
  const split = type !== 'short' && type !== 'text' && type !== 'date' && reading.groups.length > 0, got: Part[] = split ? reading.groups.map((g) => ({ key: g.key, name: g.name, n: g.n, r: viewOf(g.view, id) })) : [];
  const usable = got.filter((p) => p.r), compared = usable.length > 1 && !usable.every((p) => p.r!.self || p.r!.together || p.r!.few);
  return { split, got, compared, parts: compared ? usable : [{ key: 'all', name: '', n: reading.n, r: viewOf(reading.all, id) }] };
}

/** The answer more people gave than any other, or the two that lead together. None when more are level, when that is every
 *  answer, or when a number is kept hidden. */
function leadOf(counts: (number | null)[]) {
  if (counts.some((n) => n === null)) return undefined;
  const most = Math.max(...(counts as number[])), at = counts.flatMap((n, i) => (n === most ? [i] : []));
  return most > 0 && at.length <= 2 && at.length < counts.length ? at : undefined;
}
/** The first rating on a dashboard stands on the survey's colour. */
export const starOf = (blocks: Block[], form: SurveyForm, reading: Reading | null) => (reading?.all && !reading.groups.length ? blocks.find((b) => b.kind === 'chart' && ['scale', 'nps', 'number', 'score'].includes(aboutOf(form, b)?.type ?? '') && ['columns', 'bars', 'number'].includes(b.show))?.id : undefined);

/** What people wrote. The same words from several people are one line that says how many, once every answer is here to count.
 *  Answers AI translated are the same only when what was written is too, so “Show the original” is true for all of them. */
export function wordsOf(r: { texts?: string[]; from?: (string | number | null)[] | null; more?: number }) {
  const all = (r.texts ?? []).map((t, i) => ({ t, from: r.from?.[i] ?? null, n: 1 }));
  if (r.more) return all;
  const plain = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.!]+$/, ''), out = new Map<string, (typeof all)[number]>();
  for (const x of all) { const k = JSON.stringify([plain(x.t), typeof x.from === 'string' ? plain(x.from) : x.from]), was = out.get(k); if (was) was.n++; else out.set(k, x); }
  // What most people wrote comes first; the rest stay in the order they had.
  return [...out.values()].sort((a, b) => b.n - a.n);
}
/** One block's chart. `most`: how many written answers show. */
export function Chart({ block, reading, colour, most = 6, more, fine }: { fine?: boolean; block: Block & { kind: 'chart' }; reading: Reading; colour: string; most?: number; /** Under written answers, where there are more. */ more?: ReactNode }) {
  const about = aboutOf(reading.form, block);
  if (!about) return <p className="svd-hush">This question isn’t in the round you are looking at.</p>;
  const { type, q } = about, id = block.q, all = viewOf(reading.all, id), changed = reading.changed[id];
  if (type === 'count' && (reading.why === 'open' || reading.why === 'few')) return <p className="svd-hush">{reading.why === 'few' ? 'Fewer than five people answered.' : reading.least ? `${reading.least} people or more. The exact number shows when the survey closes.` : 'This shows when the survey closes.'}</p>;
  if (type === 'count') return reading.groups.length && !reading.changed.count ? <ul className="svd-means">{reading.groups.map((g) => <li key={g.key}><span className="svd-label">{g.name}</span><b>{g.n}</b></li>)}</ul> : <p className="svd-big"><b>{reading.n}</b> <span>{reading.n === 1 ? 'person' : 'people'}</span></p>;
  if (!reading.all) return <p className="svd-hush">{reading.why === 'open' ? 'This shows when the survey closes.' : reading.why === 'none' ? 'No answers yet.' : 'Fewer than five people answered.'}</p>;
  const { split, got, compared, parts } = drawn(reading, id, type), inThemes = block.show === 'themes' && (type === 'short' || type === 'text'), themes = inThemes && !all?.few ? all?.themes : undefined, said = compared || (themes && all?.kept) ? '' : gap(all), look = lookNow(type, block.show, reading, compared ? parts.length : 0), share = block.share ?? compared, r = all!;
  const note = <>{type === 'date' && reading.compare === 'rounds' && !changed?.length ? <p className="svd-note">Dates aren’t compared. These are from {reading.groups.at(-1)!.name}.</p> : null}{changed?.length ? <p className="svd-note">This question was different in {list(changed.map((n) => `round ${n}`))}, so {compared ? `${changed.length === 1 ? 'that round isn’t' : 'those rounds aren’t'} compared` : 'the rounds aren’t compared'}.</p> : null}{split && !compared && !changed?.length && got[0]?.r?.few ? <p className="svd-note">Some parts are too small to compare here. This is everyone together.</p> : null}{split && !compared && got[0]?.r?.self ? <p className="svd-note">The answers are split by this question. This is everyone together.</p> : null}</>;
  if (said) return <><p className="svd-hush">{said}</p>{note}</>;
  // A part too small to show stays named, and says so.
  const quiet = compared ? parts.filter((p) => gap(p.r)) : [], seen = parts.filter((p) => !quiet.includes(p)), tell = quiet.length ? <p className="svd-note">{list(quiet.map((p) => p.name))}: {gap(quiet[0].r)}</p> : null;
  const labels = type === 'grid' || type === 'short' || type === 'text' ? [] : labelsOf(type, q, r, reading.form);
  const lead = fine && !compared && labels.length ? leadOf(countsOf(r)) : undefined, unit = type === 'scale' ? `out of ${q!.max ?? 5}` : type === 'nps' ? 'out of 10' : q?.unit ?? '';
  // The answer first, in words: the average, or what most people chose.
  const first = !fine || compared || !['columns', 'bars', 'whole'].includes(look) ? null : r.mean !== undefined ? <p className="svd-lead"><b>{r.mean.toFixed(1)}</b><span>{unit || 'on average'}</span></p>
    : lead && type !== 'date' && type !== 'grid' ? <p className="svd-lead is-words"><b>{lead.map((i) => labels[i]).join(' and ')}</b><span>{countsOf(r)[lead[0]]} of {people(r.n ?? reading.n)}{lead.length > 1 ? ' each' : ''}</span></p> : null;
  const others = r.other?.length ? <div className="svd-other"><p>Other answers</p><ul>{r.other.slice(0, most).map((t, i) => <li key={i}><Quote t={t} from={r.otherFrom?.[i]} /></li>)}</ul></div> : r.wait ? <p className="svd-note">AI is translating what people wrote for “Other”. It shows when all of it is ready.</p> : null;
  let body: ReactNode;
  if (inThemes) body = themes?.list.length ? <Themes t={themes} share={share} /> : <p className="svd-hush">{themes ? 'The themes are too small to show.' : 'No themes yet. They show here when they have been checked.'}</p>;
  else if (type === 'short' || type === 'text') body = <><ul className="svd-words">{wordsOf(r).slice(0, most).map((t, i) => <li key={i}><Quote t={t.t} from={t.from} />{t.n > 1 && <small>{people(t.n)}</small>}</li>)}</ul>{more}</>;
  else if (type === 'grid') body = look === 'table' && !compared ? <GridTable q={q!} r={r} share={share} /> : <div className="svd-grid">{(q!.rows ?? []).map((name, i) => (compared
    ? <section key={i}><h4>{name}</h4><Whole labels={i ? choicesOf(q!) : choicesOf(q!)} colour={colour} lines={seen.map((p) => ({ key: p.key, name: p.name, r: p.r!.rows?.[i] }))} /></section>
    : null))}{!compared && <Whole labels={choicesOf(q!)} colour={colour} lines={(q!.rows ?? []).map((name, i) => ({ key: String(i), name, r: r.rows?.[i] }))} />}</div>;
  else if (type === 'rank' && look === 'order' && !compared) body = <ol className="svd-order">{labels.map((l, i) => ({ l, a: r.avgRank?.[i] ?? 0 })).sort((a, b) => a.a - b.a).map((x, i) => <li key={x.l}><b>{i + 1}</b><span>{x.l}</span><small>Average place {one(x.a)}</small></li>)}</ol>;
  else if (type === 'rank' || look === 'table') body = <Table type={type} labels={labels} parts={compared ? parts : seen} share={share} first={type === 'rank' ? 'Average place, 1 is first' : 'Answer'} />;
  else if (look === 'number') body = <Numbers alone={!compared} parts={compared ? parts : seen} unit={unit} />;
  else if (look === 'line') { const v = seen.flatMap((p) => (p.r!.mean === undefined ? [] : [p.r!.mean])), low = type === 'scale' ? 1 : type === 'nps' ? 0 : Math.floor(Math.min(...v)), high = type === 'scale' ? q!.max ?? 5 : type === 'nps' ? 10 : Math.max(low + 1, Math.ceil(Math.max(...v))); body = <Line parts={parts} low={low} high={high} colour={colour} />; }
  else if (look === 'whole') body = <Whole two={type === 'yesno'} labels={labels} colour={colour} lines={seen.map((p) => ({ key: p.key, name: p.name, r: p.r }))} />;
  else if (look === 'columns') body = <Columns colour={colour} lead={lead} labels={labels} parts={seen} share={share} ends={type === 'scale' || type === 'nps' ? [q!.low ?? '', q!.high ?? ''] : undefined} />;
  else body = <Bars colour={colour} lead={lead} labels={labels} parts={seen} share={share} />;
  return <>{first}{body}{tell}{!compared && others}{note}</>;
}
/** How many people a chart is about, in words, where that isn't everybody who answered. Only those who are drawn are counted. */
export function answeredBy(reading: Reading, b: Block & { kind: 'chart' }) {
  const type = aboutOf(reading.form, b)?.type;
  if (!type || type === 'count' || !reading.all) return '';
  const { compared, parts } = drawn(reading, b.q, type), seen = parts.filter((p) => !gap(p.r) || p.r?.n === 0), sum = (of: (p: Part) => number | undefined) => seen.reduce((n, p) => n + (of(p) ?? 0), 0), n = sum((p) => p.r?.n);
  if (!n) return '';
  if (reading.compare === 'rounds' && reading.groups.length) return compared ? `${n} answers` : `${reading.groups.at(-1)!.name}: ${people(n)} answered`;
  const of = sum((p) => p.n), asked = seen.every((p) => p.r?.asked !== undefined) ? sum((p) => p.r!.asked) : reading.anonymous || type === 'score' ? undefined : of;
  if (n === of) return compared && of < reading.n ? `${people(n)} answered` : '';
  return asked === undefined ? `${people(n)} answered` : n === asked ? `${n === 1 ? '1 person was' : `${n} people were`} asked this` : `${n} of ${asked} answered`;
}
