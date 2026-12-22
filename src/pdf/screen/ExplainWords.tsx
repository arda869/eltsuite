import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ask, askChoice, tell } from '../../lib/ask';
import { openPdf, type PageSize } from '../pdfData';
import type { PageOp } from '../pagePlan';
import { toStack, useSpread } from '../PdfStack';
import { learnersCopy, type CopyOf } from './copies';
import { fitsOnPage, footRoom, notPlaced, placeAt, wordStamps, type Place, type Word, type Words } from './explain';
import { StampSvg } from './HeaderTool';
import { maskOf } from './larger';
import type { Gaps } from './MakeGaps';
import { Ic, Panel, Seg, apart, useStack } from './ui';

// Explain words: click a word, write what it means, then put them all on the page.
type How = 'foot' | 'end';
const pagesOf = (l: Word[]) => [...new Set(l.map((x) => x.page))].sort((a, b) => a - b);
const say = (l: number[]) => (l.length === 1 ? `page ${l[0] + 1}` : `pages ${l.slice(0, -1).map((n) => n + 1).join(', ')} and ${l[l.length - 1] + 1}`);
export function useExplain({ of, words, put, pageOp, empty, active }: { of: CopyOf | null; words?: Words; put: (w: Words | undefined) => void; pageOp: (op: PageOp, busy: string, done?: string) => Promise<boolean>; empty: (page: number) => boolean; active: boolean }) {
  const [list, setList] = useState<Word[]>(words?.list ?? []), [how, setHow] = useState<How>(words && words.end !== null ? 'end' : 'foot'), [busy, setBusy] = useState(false), [fresh, setFresh] = useState('');
  // What is on the page, or was changed by someone else or by Undo, is what the list starts from.
  const sig = JSON.stringify(words ?? null);
  // Words still being written stay in the list.
  const saved = useRef(new Set((words?.list ?? []).map((x) => x.id)));
  useEffect(() => { const now = words?.list ?? [], ids = new Set(now.map((x) => x.id)), had = saved.current; setList((l) => [...now, ...l.filter((x) => !ids.has(x.id) && !had.has(x.id))]); saved.current = ids; setHow(words && words.end !== null ? 'end' : 'foot'); }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = list.filter((x) => x.word.trim() && x.meaning.trim()).map((x) => ({ ...x, word: x.word.trim(), meaning: x.meaning.trim() })), changed = JSON.stringify(ready) !== JSON.stringify(words?.list ?? []) || how !== (words && words.end !== null ? 'end' : 'foot') || notPlaced(words).length > 0;
  const add = (page: number, word: string, at?: { x: number; y: number }) => {
    const had = word && list.find((x) => x.page === page && x.word.toLowerCase() === word.toLowerCase()), id = had ? had.id : Math.random().toString(36).slice(2, 8);
    if (!had) setList((l) => [...l, { id, page, word, meaning: '', ...at }]);
    setFresh(id);
  };
  const atFoot = async (l: Word[]): Promise<{ foot: Record<number, Place>; none: number[] }> => {
    const want = pagesOf(l), foot: Record<number, Place> = {}, none: number[] = [], pdf = await openPdf(await learnersCopy({ ...of!, header: undefined, words: undefined }, want));
    try { for (const [i, n] of want.entries()) { const p = placeAt(l.filter((x) => x.page === n), footRoom(await maskOf(pdf, i), of!.pages[n]), of!.pages[n]); if (p) foot[n] = p; else none.push(n); } }
    finally { void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy(); }
    return { foot, none };
  };
  const onEnd = async (l: Word[]) => {
    const n = of!.pages.length, last = of!.pages[n - 1];
    if (!fitsOnPage(l, words?.end != null ? of!.pages[words.end] : last)) return void tell('These words are too many for one page. Take some out, or make their meanings shorter.');
    if (words?.end != null) return put({ list: l, end: words.end, foot: {} });
    await pageOp({ kind: 'blank', after: n - 1, words: { list: l, end: n, foot: {} } }, 'Making the page…', 'The words are on a new page at the end.');
  };
  // The page made for them goes with them, unless something else is on it.
  const leave = async (next: Words | undefined, done: string) => {
    if (words?.end != null && empty(words.end)) await pageOp({ kind: 'delete', pages: [words.end], words: next ?? null }, 'Changing the pages…', done);
    else put(next);
  };
  const save = async () => {
    if (!of || busy || !ready.length) return;
    setBusy(true);
    try {
      if (how === 'end') await onEnd(ready);
      else {
        const { foot, none } = await atFoot(ready);
        if (!none.length) await leave({ list: ready, end: null, foot }, 'The words are at the foot of their pages.');
        else if ((await askChoice(`There’s no room for the words at the foot of ${say(none)}. Put all the words on a new page at the end?`, { ok: 'Make a new page' })) === 'ok') await onEnd(ready);
      }
      // They are at the foot, often off the screen: show them.
      for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 100)); const at = document.querySelector('.wds-layer > [data-words]'); if (at) { at.scrollIntoView({ block: how === 'end' ? 'start' : 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); break; } }
    } catch (e) { console.error('explain', e); void tell('We couldn’t put the words on the page just now. Try again. Your words are still here.'); } finally { setBusy(false); }
  };
  const clear = async () => { if (await ask(`Remove the words and their meanings from the ${words?.end != null ? 'page at the end' : 'foot of the page'}?`)) await leave(undefined, 'The words are off the page.'); };
  return { list, setList, how, setHow, ready, changed, add, save, clear, busy, fresh, setFresh, active, on: !!words };
}
export type Explain = ReturnType<typeof useExplain>;

export function WordsLayer({ words, pages }: { words?: Words; pages: PageSize[] }) {
  const stack = useStack(pages.length);
  useSpread();
  if (!stack || !words) return null;
  const all = wordStamps(words, pages);
  return createPortal(<span className="hdr-layer wds-layer" {...apart}>{pages.map((p, i) => { const list = all.filter((s) => s.page === i), at = toStack(pages, i, 0, 0); return list.length ? <span key={i} data-words={i} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }}><StampSvg size={p} stamps={list} /></span> : null; })}</span>, stack);
}
// The words of the pages, to click.
export function PickLayer({ s, gaps, pages }: { s: Explain; gaps: Gaps; pages: PageSize[] }) {
  const stack = useStack(pages.length);
  useSpread();
  if (!stack) return null;
  const key = (e: React.KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('.gap-w[aria-label]')];
    all[all.indexOf(document.activeElement as HTMLElement) + d]?.focus();
  };
  return createPortal(<span className="gap-layer" {...apart}>{Object.values(gaps.words).filter((p) => gaps.near.includes(p.page) && pages[p.page]).map((p) => {
    const at = toStack(pages, p.page, 0, 0);
    let first = true;
    return <span key={p.page} className="gap-page" role="group" aria-label={`Words on page ${p.page + 1}. Use the arrow keys to move between them.`} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }} onKeyDown={key}>
      {p.blocks.flatMap((b) => b.words.filter((w) => /\p{L}/u.test(w.t) && !b.gaps.some((g) => g.from < w.to && g.to > w.from)).flatMap((w) => w.views.map((v, i) => {
        const tab = first ? 0 : -1, word = w.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), on = s.list.some((x) => x.page === p.page && Math.abs((x.x ?? -1) - w.views[0].x) < 0.002 && Math.abs((x.y ?? -1) - w.views[0].y) < 0.002);
        first = false;
        return <button key={`${b.id}-${w.from}-${i}`} type="button" tabIndex={i ? -1 : tab} className={'gap-w' + (on ? ' on' : '')} aria-hidden={i ? true : undefined} aria-pressed={i ? undefined : on} aria-label={i ? undefined : `Explain: ${word}`} style={{ left: `${v.x * 100}%`, top: `${v.y * 100}%`, width: `${v.w * 100}%`, height: `${v.h * 100}%`, ...(v.turn ? { transform: `rotate(${v.turn}deg)`, transformOrigin: '0 0' } : {}) }} onClick={() => s.add(p.page, word, { x: w.views[0].x, y: w.views[0].y })} />;
      })))}
    </span>;
  })}</span>, stack);
}

export function ExplainPanel({ s, words, gaps, cur, many, onClose }: { s: Explain; words?: Words; gaps: Gaps; cur: number; many: boolean; onClose: () => void }) {
  const box = useRef<HTMLUListElement>(null), missing = s.list.length - s.ready.length, lost = notPlaced(words);
  useEffect(() => { if (!s.fresh) return; const li = box.current?.querySelector(`[data-word="${s.fresh}"]`), i = li?.querySelectorAll('input'); li?.scrollIntoView({ block: 'nearest' }); (i?.[0].value ? i[1] : i?.[0])?.focus({ preventScroll: true }); s.setFresh(''); }, [s.fresh]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (id: string, more: Partial<Word>) => s.setList((l) => l.map((x) => (x.id === id ? { ...x, ...more } : x)));
  const keys = new Set(gaps.list.flatMap((e) => e.gaps.map((g) => g.answer.toLowerCase()))), told = s.ready.filter((x) => keys.has(x.word.toLowerCase()));
  const sorted = pagesOf(s.list);
  return (
    <Panel icon="words" title="Explain words" onClose={onClose} foot={<>
      {missing > 0 && s.ready.length > 0 && <p className="sv-n">{missing === 1 ? 'One word has no meaning yet, so it stays' : `${missing} words have no meaning yet, so they stay`} off the page.</p>}
      <button type="button" className="btn primary" disabled={!s.ready.length || !s.changed || s.busy} onClick={() => void s.save()}>{s.busy ? 'Finding the room…' : s.on ? 'Save the changes' : 'Put them on the page'}</button>
    </>}>
      <p className="pds-lead">Click a word on the page and write a short meaning. Your learners see it in every copy.</p>
      <div className="pds-f"><span>Where they go</span><Seg label="Where they go" value={s.how} set={s.setHow} options={[{ k: 'foot', label: 'Foot of the page' }, { k: 'end', label: 'A page at the end' }]} /></div>
      {lost.length > 0 && <p className="pte-warn" role="status">The words on {say(lost)} aren’t on the paper now, because the page was turned. Save them again and we’ll find the room.</p>}
      <ul className="wds-list" ref={box}>
        {sorted.map((n) => s.list.filter((x) => x.page === n).map((x, i) => (
          <li key={x.id} data-word={x.id}>
            {many && i === 0 && <span className="wds-page">Page {n + 1}</span>}
            <span className="pds-row"><input value={x.word} maxLength={60} aria-label="Word" placeholder="Word" onChange={(e) => set(x.id, { word: e.target.value })} /><button type="button" className="pds-ib" title="Remove" aria-label={`Remove ${x.word || 'this word'}`} onClick={() => s.setList((l) => l.filter((y) => y.id !== x.id))}><Ic n="close" size={16} /></button></span>
            <input value={x.meaning} maxLength={160} aria-label={`Meaning of ${x.word || 'this word'}`} placeholder="What it means" onChange={(e) => set(x.id, { meaning: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur(); }} />
          </li>
        )))}
      </ul>
      <button type="button" className="btn sm" onClick={() => s.add(cur, '')}><Ic n="plus" size={16} /> Add a word</button>
      {told.length > 0 && <p className="pte-warn" role="status">{told.map((x) => `“${x.word}”`).join(', ')} {told.length === 1 ? 'is' : 'are'} also the answer to a gap, so learners would see {told.length === 1 ? 'it' : 'them'} here.</p>}
      {s.on && <button type="button" className="btn link" disabled={s.busy} onClick={() => void s.clear()}>Remove them all from the page</button>}
    </Panel>
  );
}
