import { tapWords } from '../../lib/tapWords';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { openMenuAt } from '../../components/ContextMenu';
import type { PageSize } from '../pdfData';
import { savePdf } from '../pdfExport';
import { RegionPicker } from '../RegionToTask';
import { toStack, useSpread } from '../PdfStack';
import type { PageWords } from '../edit/types';
import { abCopy } from './ab';
import { anyAb, learnerName, pageFor, shareOf, type Ab, type AbPart, type Who } from './abPlan';
import { printMade, type CopyOf } from './copiesCore';
import { made, useMade } from './made';
import type { Exercise } from './exercises';
import { Ic, Panel, Seg, useStack } from './ui';
import { toView } from '../toView';

// Learner A and Learner B copies: mark what only one of them gets, see both, print each.
const WHO = [{ k: 'a' as const, label: 'Learner A' }, { k: 'b' as const, label: 'Learner B' }];
export function useAb({ of, ab, put, titles, gone, ready, sig, words }: { of: CopyOf | null; ab: Ab | undefined; put: (ab: Ab | undefined) => void; titles: Record<number, string>; gone: number[]; ready: boolean; sig: string; words: Record<number, PageWords> }) {
  const [who, setWho] = useState<Who>('a'), [see, setSee] = useState(false), count = of?.pages.length ?? 0;
  const all = Array.from({ length: count }, (_, i) => i).filter((i) => !gone.includes(i)), some = anyAb(ab, titles, count), empty = (['a', 'b'] as const).filter((w) => !shareOf(w, ab, titles, all).keep.length);
  const save = (next: Ab) => put(next.parts.length || Object.keys(next.pages ?? {}).length ? next : undefined);
  const now: Ab = ab ?? { parts: [] };
  const copies = useMade(of && see && ready && !empty.length ? async () => ({ a: await made(await abCopy(of, 'a', ab, titles, all)), b: await made(await abCopy(of, 'b', ab, titles, all)) }) : null, JSON.stringify([sig, ab, all, of?.header, all.map((n) => pageFor(n, ab, titles))]));
  // A part never cuts a word in two: words more than half inside come with it.
  const add = (r: { page: number; x: number; y: number; w: number; h: number }) => {
    let { x, y, w, h } = r;
    for (const v of (words[r.page]?.blocks ?? []).flatMap((b) => b.words.flatMap((o) => o.views)).filter((v) => { const mx = v.x + v.w / 2, my = v.y + v.h / 2; return !v.turn && mx > r.x && mx < r.x + r.w && my > r.y && my < r.y + r.h; })) { const x2 = Math.max(x + w, v.x + v.w + 0.002), y2 = Math.max(y + h, v.y + v.h); x = Math.min(x, v.x - 0.002); y = Math.min(y, v.y); w = x2 - x; h = y2 - y; }
    save({ ...now, parts: [...now.parts, { id: Math.random().toString(36).slice(2, 8), page: r.page, who, x, y, w, h }] });
  };
  return {
    ab: now, who, setWho, see: see && some, setSee, some, empty, copies, add, titles,
    change: (id: string, w: Who) => save({ ...now, parts: now.parts.map((p) => (p.id === id ? { ...p, who: w } : p)) }),
    remove: (id: string) => save({ ...now, parts: now.parts.filter((p) => p.id !== id) }),
    page: (n: number) => pageFor(n, ab, titles), setPage: (n: number, w: Who | 'both') => save({ ...now, pages: { ...now.pages, [n]: w } }),
  };
}
export type AbState = ReturnType<typeof useAb>;

export function AbPanel({ s, cur, title, onClose }: { s: AbState; cur: number; title: string; onClose: () => void }) {
  const { out, busy } = s.copies, off = !out || busy, parts = [...s.ab.parts].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  return (
    <Panel icon="ab" title="Learner A and B" onClose={onClose} foot={s.see ? <>
      <span className="pds-two">{WHO.map((w) => <button key={w.k} type="button" className="btn primary" disabled={off} onClick={() => printMade(() => out![w.k].bytes)}><Ic n="print" size={16} /> Print {w.k.toUpperCase()}</button>)}</span>
      <span className="pds-two"><button type="button" className="btn" disabled={off} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, WHO.map((w) => ({ label: `Download ${w.label}’s copy`, icon: 'download', onClick: () => savePdf(out![w.k].bytes, `${title} (${w.label})`) })))}><Ic n="download" size={16} /> Download</button><button type="button" className="btn" onClick={() => s.setSee(false)}><Ic n="left" size={16} /> Back to marking</button></span>
    </> : <button type="button" className="btn primary pds-big" disabled={!s.some || !!s.empty.length} onClick={() => s.setSee(true)}><Ic n="copies" /> See both copies</button>}>
      <p className="pds-lead">Mark the parts only one learner gets. Everything else goes to both.</p>
      {s.see ? <p className="hint">Print each copy by itself. Neither copy has the other learner’s part. Where a part is removed, the page becomes a picture, so nothing is hidden underneath.</p> : <>
        <div className="pds-f"><span>The next part is for</span><Seg label="The next part is for" value={s.who} set={s.setWho} options={WHO} /><small>{tapWords('Click an exercise, or drag round a part of the page.')}</small></div>
        <div className="pds-f"><span>All of page {cur + 1}</span><Seg label={`All of page ${cur + 1}`} value={s.page(cur)} set={(w) => s.setPage(cur, w)} options={[{ k: 'both', label: 'Both' }, ...WHO]} /></div>
      </>}
      {s.empty.map((w) => <p key={w} className="pte-warn" role="status">{learnerName(w)} has no pages. Choose Both or {learnerName(w)} for a page.</p>)}
      <h3>Marked parts</h3>
      {!parts.length && <p className="hint">{tapWords('No parts yet. Drag round a part of the page to mark it.')}</p>}
      <ul className="ab-list">{parts.map((p, i) => <li key={p.id}><button type="button" className="ab-go" onClick={() => { s.setSee(false); window.setTimeout(() => toView(`[data-ab="${p.id}"]`), 60); }}><i className={'ab-' + p.who} aria-hidden="true">{p.who.toUpperCase()}</i><span>Part {i + 1}<small>{learnerName(p.who)} · page {p.page + 1}</small></span></button><button type="button" className="pds-ib" aria-label={`Give part ${i + 1} to ${learnerName(p.who === 'a' ? 'b' : 'a')}`} data-tip={`Give the copy to ${learnerName(p.who === 'a' ? 'b' : 'a')}`} onClick={() => s.change(p.id, p.who === 'a' ? 'b' : 'a')}><Ic n="swap" size={17} /></button><button type="button" className="pds-ib" aria-label={`Remove the mark on part ${i + 1}`} data-tip="Remove the mark" onClick={() => s.remove(p.id)}><Ic n="bin" size={17} /></button></li>)}</ul>
    </Panel>
  );
}

export function AbLayer({ s, pages, exercises }: { s: AbState; pages: PageSize[]; exercises: Exercise[] }) {
  const stack = useStack(pages.length);
  useSpread();
  const covered = (e: Exercise) => s.ab.parts.some((p) => p.page === e.page && p.x <= e.view.x + 0.02 && p.y <= e.view.y + 0.02 && p.x + p.w >= e.view.x + e.view.w - 0.04 && p.y + p.h >= e.view.y + e.view.h - 0.04);
  return (
    <>
      <RegionPicker pages={pages} active exercises={exercises.filter((e) => !covered(e))} what={`Give to ${learnerName(s.who)}:`} catchLabel={`Drag round the part for ${learnerName(s.who)}`} onExercise={(e) => s.add({ page: e.page, ...e.view })} onPick={s.add} />
      {stack && createPortal(
        <span className="ab-layer" contentEditable={false} suppressContentEditableWarning aria-hidden="true">
          {pages.map((_, n) => { const w = s.page(n), at = toStack(pages, n, 0, 0); return w === 'both' ? null : <span key={n} className={'ab-mark whole ab-' + w} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }}><b>All for {learnerName(w)}</b></span>; })}
          {s.ab.parts.map((p: AbPart) => { const at = toStack(pages, p.page, p.x, p.y); return <span key={p.id} data-ab={p.id} className={'ab-mark ab-' + p.who} style={{ left: `${at.left}%`, top: `${at.top}%`, width: `${p.w * at.pageW}%`, height: `${p.h * at.pageH}%` }}><b>{learnerName(p.who)}</b></span>; })}
        </span>, stack)}
    </>
  );
}
