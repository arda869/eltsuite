import { tapWords } from '../../lib/tapWords';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Editor } from '@tiptap/core';
import { yUndoPluginKey } from 'y-prosemirror';
import { tell } from '../../lib/ask';
import { showUndo } from '../../components/UndoToast';
import { liveEdits, type EditStore } from '../edit/records';
import { EditError, listWords, setGaps, type PdfRef } from '../edit/client';
import { CLASH } from '../edit/TextLayer';
import type { Gap, GapBox, PdfEdit, WordBlock } from '../edit/types';
import type { PageSize } from '../pdfData';
import { toStack, useSpread } from '../PdfStack';
import { boxWords, exercisesOf, titleOf, type Exercise } from './exercises';
import { usePageWords, type Setup } from './setup';
import { Ic, Panel, Seg, Switch, apart, useStack } from './ui';
import { toView } from '../toView';
import { onPhone } from '../../lib/useMedia';
import { PhoneSheet, SheetRow } from '../../components/phone';

// Make gaps: click a word and it is a gap. The word leaves the page itself, so a copy for learners never
// holds it, and the key is filled from what was there.
const plain = (g: Gap): Gap => ({ id: g.id, from: g.from, to: g.to, ...(g.also?.length ? { also: g.also } : {}), ...(g.first ? { first: true } : {}) });
const LOCKED = 'We can’t read these words well enough to change the text.';
export type Gaps = ReturnType<typeof useGaps>;
type BoxOf = { ex: string; order: 'mixed' | 'az' };

export function useGaps({ file, pages, cur, active, all, edits, store, editor, setup }: { file: PdfRef; pages: PageSize[]; cur: number; active: boolean; all: boolean; edits: PdfEdit[]; store: EditStore | null; editor: Editor | null; setup: Setup }) {
  const near = [cur, cur - 1, cur + 1].filter((n) => n >= 0 && n < pages.length);
  const used = edits.flatMap((e) => (e.k === 'text' && e.gaps?.length ? [e.page] : []));
  const want = !active && !all ? [] : [...new Set(all ? [...near, ...pages.map((_, i) => i)] : [...near, ...used])];
  const words = usePageWords(file, edits, want);
  const list = useMemo(() => Object.values(words).sort((a, b) => a.page - b.page).flatMap((p) => exercisesOf(p)), [words]);
  const titles = useMemo(() => Object.fromEntries(Object.values(words).map((p) => [p.page, titleOf(p)])), [words]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [last, setLast] = useState('');
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const same = setup.sameLength !== false;
  const step = () => { if (editor && !editor.isDestroyed) yUndoPluginKey.getState(editor.state)?.undoManager?.stopCapturing(); };
  // One change after another, each from the words as they are then: ten quick clicks are ten gaps.
  const change = (page: number, block: string, f: (gaps: Gap[]) => Gap[], sameNow = same) => {
    const run = line.current.then(async () => {
      if (!store) return;
      const had = liveEdits(file.src).filter((e) => e.page === page), page0 = await listWords(file, page, had), b = page0.blocks.find((x) => x.id === block);
      if (!b) return;
      const next = f(b.gaps.map(plain)), out = new Map<string, PdfEdit | null>();
      let now = had;
      const set = async (x: WordBlock, gaps: Gap[], length: number | 'same') => {
        const { edit } = await setGaps(file, page, x.id, gaps, length, now);
        out.set(x.id, edit); now = [...now.filter((e) => e.id !== x.id), ...(edit ? [edit] : [])];
        return edit?.gl ?? Infinity;
      };
      if (!sameNow) await set(b, next, 'same');
      else {
        // The gaps of one exercise are all as long as its fullest paragraph allows.
        const ex = exercisesOf(page0).find((e) => e.blocks.some((x) => x.id === block)), mates = [b, ...(ex?.blocks ?? []).filter((x) => x.id !== block && x.gaps.length)], of = (x: WordBlock) => (x === b ? next : x.gaps.map(plain));
        let long = Math.round(5 * b.size);
        for (let k = 0; k < 4; k++) {
          const got: number[] = [];
          for (const x of mates) got.push(await set(x, of(x), long));
          const least = Math.min(long, ...got);
          if (least === long || got.every((g) => g === Infinity || Math.abs(g - least) < 0.1)) break;
          long = least;
        }
      }
      // Only what is different is saved.
      store.saveAll([...out].filter(([id, e]) => id === block || JSON.stringify({ ...e, at: 0, by: 0 }) !== JSON.stringify({ ...had.find((x) => x.id === id), at: 0, by: 0 })));
    }).catch((e) => { console.error('gaps', e); void tell(e instanceof EditError && e.why === 'locked' ? LOCKED : 'We couldn’t make that gap. Try again. Your PDF is safe.'); });
    line.current = run;
    return run;
  };
  const exOf = (block: string) => list.find((e) => e.blocks.some((b) => b.id === block));
  const add = (page: number, b: WordBlock, from: number, to: number) => { if (b.locked) return void tell(LOCKED); step(); setChosen(null); setLast(exOf(b.id)?.key ?? ''); void change(page, b.id, (g) => (g.some((x) => x.from < to && x.to > from) ? g : [...g, { id: Math.random().toString(36).slice(2, 8), from, to }])); };
  const remove = (page: number, g: GapBox) => { step(); setChosen(null); void change(page, g.block, (l) => l.filter((x) => x.id !== g.id)).then(() => showUndo(`“${g.answer}” is back on the page.`, () => { editor?.commands.undo(); })); };
  const patch = (page: number, g: GapBox, more: Partial<Gap>) => { step(); void change(page, g.block, (l) => l.map((x) => (x.id === g.id ? { ...x, ...more } : x))); };
  const relength = (v: boolean) => { step(); const at = edits.flatMap((e) => (e.k === 'text' && e.gaps?.length ? [[e.page, e.id] as const] : [])); at.forEach(([p, id]) => void change(p, id, (g) => g, v)); };

  // Word boxes: a note like any other, so it can be moved and dressed. Its words follow the gaps.
  const boxes = () => { const out: { pos: number; of: BoxOf; text: string }[] = []; editor?.state.doc.firstChild?.forEach((n, off) => { if (n.type.name === 'pdfBox' && n.attrs.box) out.push({ pos: off + 1, of: n.attrs.box as BoxOf, text: n.textContent }); }); return out; };
  const boxOf = (ex: string) => boxes().find((b) => b.of.ex === ex);
  const lineOf = (ex: Exercise, order: BoxOf['order']) => boxWords(ex.gaps, order).join('     ');
  const setBox = (ex: Exercise, order: BoxOf['order'] | 'none') => {
    if (!editor) return;
    const had = boxOf(ex.key), { state } = editor, tr = state.tr;
    step();
    if (order === 'none') { if (had) editor.view.dispatch(tr.delete(had.pos, had.pos + state.doc.nodeAt(had.pos)!.nodeSize)); return; }
    const para = state.schema.nodes.paragraph.create({ textAlign: 'center' }, state.schema.text(lineOf(ex, order) || ' '));
    if (had) { const n = state.doc.nodeAt(had.pos)!; editor.view.dispatch(tr.replaceWith(had.pos, had.pos + n.nodeSize, n.type.create({ ...n.attrs, box: { ex: ex.key, order } }, para))); return; }
    const size = ex.blocks[ex.blocks.length - 1].size, p = pages[ex.page], h = (size * 3.4) / p.h, w = Math.max(0.3, Math.min(0.9, ex.view.w - 0.03)), end = 1 + state.doc.firstChild!.content.size;
    // The nearest empty place to the exercise, and at its foot when the page is full: the teacher can move it.
    const taken = (words[ex.page]?.blocks ?? []).map((b) => b.view), x0 = Math.min(1 - w, ex.view.x + 0.03), foot = ex.view.y + ex.view.h, free = (x: number, y: number) => !taken.some((v) => v.x < x + w + 0.005 && v.x + v.w > x - 0.005 && v.y < y + h + 0.006 && v.y + v.h > y - 0.006);
    const spots = [x0, ...new Set(taken.map((v) => Math.min(1 - w, v.x)))].flatMap((x) => Array.from({ length: 90 }, (_, k) => ({ x, y: 0.05 + k * 0.01 }))).filter((s) => s.y + h < 0.93 && (s.y >= foot - 0.005 || s.x > ex.view.x + ex.view.w || s.x + w < ex.view.x) && free(s.x, s.y)).sort((a, b) => Math.hypot(a.x - x0, a.y - foot) - Math.hypot(b.x - x0, b.y - foot));
    const { x, y } = spots[0] ?? { x: x0, y: Math.min(0.97 - h, foot) };
    editor.view.dispatch(tr.insert(end, state.schema.nodes.pdfBox.create({ page: ex.page, x, y, w, tone: 'paper', fs: size, box: { ex: ex.key, order } }, para)));
  };
  useEffect(() => {
    if (!editor?.isEditable || !active) return;
    for (const b of boxes()) {
      const ex = list.find((e) => e.key === b.of.ex);
      if (!ex || !ex.gaps.length || b.text === lineOf(ex, b.of.order)) continue;
      const n = editor.state.doc.nodeAt(b.pos)!, { tr, schema } = editor.state;
      editor.view.dispatch(tr.replaceWith(b.pos + 1, b.pos + n.nodeSize - 1, schema.nodes.paragraph.create({ textAlign: 'center' }, schema.text(lineOf(ex, b.of.order)))));
    }
  }, [list, active]); // eslint-disable-line react-hooks/exhaustive-deps
  // What the teacher should look at: paragraphs that no longer fit, also after a reload.
  const notes = list.flatMap((e) => e.blocks.filter((b) => b.gaps.length && (b.clash || b.long)).map((b) => ({ id: b.id, gap: b.gaps[0].id, text: `${e.name}${b.clash && !b.long ? ': ' : ' is '}${b.clash && !b.long ? CLASH[b.clash].replace('This', 'a paragraph with gaps') : 'too full. The gaps don’t fit in the space.'}` })));
  return { words, list, titles, near, chosen, setChosen, last, notes, same, add, remove, patch, relength, boxOf, setBox, ready: want.every((n) => words[n]) };
}

const isWordBox = (ex: Exercise) => ex.blocks.some((b, i) => i > 0 && !b.gaps.length && !b.marker && b.words.length >= 3 && b.words.length <= 20 && !/[.?!:]/.test(b.text) && (/ {2,}|\s[/•·|]\s|,/.test(b.text) || (b.view.w > 0.15 && b.words.every((w) => /^[a-z’'-]+$/.test(w.t)))));

export function GapsPanel({ gaps, cur, show, setShow, setup, put, onClose, copies, addGap }: { gaps: Gaps; cur: number; show: boolean; setShow: (v: boolean) => void; setup: Setup; put: (p: Setup) => void; onClose: () => void; copies: () => void; /** A gap box on the page, for a page whose words can’t be read. */ addGap?: () => void }) {
  const mine = gaps.list.filter((e) => e.gaps.length), ex = mine.find((e) => e.key === gaps.last) ?? mine.find((e) => e.page === cur) ?? mine[0], order = (ex && gaps.boxOf(ex.key)?.of.order) ?? 'none';
  const many = new Set(mine.map((e) => e.page)).size > 1, here = gaps.words[cur], scan = here?.kind === 'scan';
  return (
    <Panel icon="gap" title="Make gaps" onClose={onClose} foot={mine.length > 0 && <button type="button" className="btn primary pds-big" onClick={copies}><Ic n="copies" /> Make the two copies</button>}>
      <p className="pds-lead">{scan ? 'This page is a picture, so you can’t make gaps in its words. You can still add a gap box.' : here && !here.blocks.length ? 'There are no words on this page.' : tapWords('Click a word to make a gap. Click a gap to change or remove it.')}</p>
      {gaps.notes.map((n) => <p key={n.id} className="pte-warn" role="status">{n.text} Remove a gap, or shorten it with Edit text.</p>)}
      {scan && addGap && <button type="button" className="btn pds-big" onClick={addGap}><Ic n="gap" /> Add a gap box</button>}
      {(!scan || mine.length > 0) && <><Switch label="Show the answers" hint="Turn this setting off to see the page as a learner" on={show} set={setShow} />
      <Switch label="All gaps the same length" hint="Learners can’t see how long the answer is." on={setup.sameLength !== false} set={(v) => { put({ sameLength: v }); gaps.relength(v); }} /></>}
      {ex && <div className="pds-f"><span>Word box{mine.length > 1 ? ` for ${ex.name}${many && ex.n ? `, page ${ex.page + 1}` : ''}` : ''}</span><Seg label="Word box" value={order} set={(o) => gaps.setBox(ex, o)} options={[{ k: 'none', label: 'None' }, { k: 'mixed', label: 'In a random order' }, { k: 'az', label: 'A to Z' }]} /><small>{order !== 'none' ? 'Drag the word box to any place on the page.' : isWordBox(ex) ? 'This exercise already has a word box.' : 'Learners choose the answers from this box.'}</small>{order !== 'none' && <button type="button" className="btn small-btn" onClick={() => toView(`.pdf-box[data-ex="${ex.key}"]`)}>Show the word box on the page</button>}</div>}
      {(!scan || mine.length > 0) && <h3>Answer key</h3>}
      {!scan && !mine.length && <p className="hint">No gaps yet. The answer key fills as you make gaps.</p>}
      {mine.map((e) => (
        <div key={e.key} className="pds-key">
          <b>{e.name}{many && e.n ? ` · page ${e.page + 1}` : ''}</b>
          <ol>{e.gaps.map((g, i) => <li key={g.id}><button type="button" className={gaps.chosen === g.id ? 'on' : ''} onClick={() => { gaps.setChosen(g.id); toView(`[data-gap="${g.id}"]`); }}><i>{i + 1}</i><span>{[g.answer, ...(g.also ?? [])].join(' / ')}</span><Ic n="draw" size={14} /></button></li>)}</ol>
        </div>
      ))}
      {mine.length > 0 && <p className="hint">Give learners the learner’s copy, not this file. Anyone who can open this file may find the answers.</p>}
    </Panel>
  );
}

export function GapLayer({ gaps, pages, show, focus }: { gaps: Gaps; pages: PageSize[]; show: boolean; focus: () => void }) {
  const stack = useStack(pages.length);
  useSpread();
  if (!stack) return null;
  return createPortal(
    <span className="gap-layer" {...apart}>
      {Object.values(gaps.words).filter((p) => gaps.near.includes(p.page) || p.blocks.some((b) => b.gaps.length)).map((p) => {
        const at = toStack(pages, p.page, 0, 0), size = pages[p.page], ex = gaps.list.filter((e) => e.page === p.page);
        let first = true;
        const key = (e: React.KeyboardEvent) => {
          const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!d) return;
          e.preventDefault();
          const all = [...e.currentTarget.querySelectorAll<HTMLElement>('.gap-w, .pds-gap-chip')], n = all[all.indexOf(document.activeElement as HTMLElement) + d];
          n?.focus();
        };
        return (
          <span key={p.page} className="gap-page" role="group" aria-label={`Words on page ${p.page + 1}. Use the arrow keys to move between the words.`} style={{ left: `${at.pageLeft}%`, top: `${at.top}%`, width: `${at.pageW}%`, height: `${at.pageH}%` }} onKeyDown={key}>
            {p.blocks.flatMap((b) => [
              ...b.words.filter((w) => /[\p{L}\p{N}]/u.test(w.t) && !b.gaps.some((g) => g.from < w.to && g.to > w.from)).flatMap((w) => w.views.map((v, i) => {
                const tab = first ? 0 : -1;
                first = false;
                return <button key={`${b.id}-${w.from}-${i}`} type="button" tabIndex={i ? -1 : tab} className="gap-w" aria-hidden={i ? true : undefined} aria-label={i ? undefined : `Make a gap: ${w.t}`} style={{ left: `${v.x * 100}%`, top: `${v.y * 100}%`, width: `${v.w * 100}%`, height: `${v.h * 100}%`, ...(v.turn ? { transform: `rotate(${v.turn}deg)`, transformOrigin: '0 0' } : {}) }} onClick={() => gaps.add(p.page, b, w.from, w.to)} />;
              })),
            ])}
            {ex.flatMap((e) => e.gaps.map((g, i) => {
              const b = e.blocks.find((x) => x.id === g.block)!, wide = g.view.w * size.w, fs = Math.min(b.size, wide / Math.max(1, g.answer.length * 0.56));
              return (
                <span key={g.id} data-gap={g.id} className={'gap-at' + (gaps.chosen === g.id ? ' on' : '')} style={{ left: `${g.view.x * 100}%`, top: `${g.view.y * 100}%`, width: `${g.view.w * 100}%`, height: `${g.view.h * 100}%`, ...(g.view.turn ? { transform: `rotate(${g.view.turn}deg)`, transformOrigin: '0 0' } : {}) }}>
                  <button type="button" className="pds-gap-chip" tabIndex={-1} aria-label={`Gap ${i + 1}: ${g.answer}`} aria-expanded={gaps.chosen === g.id} style={{ fontSize: `${(fs / size.w) * 100}cqw` }} onClick={() => gaps.setChosen(gaps.chosen === g.id ? null : g.id)}>{show || gaps.chosen === g.id ? g.answer : ''}</button>
                  {gaps.chosen === g.id && <GapPop n={i + 1} g={g} right={g.view.x + g.view.w > 0.55} close={() => (gaps.setChosen(null), focus())} save={(m) => gaps.patch(p.page, g, m)} remove={() => gaps.remove(p.page, g)} />}
                </span>
              );
            }))}
          </span>
        );
      })}
    </span>,
    stack,
  );
}
function GapPop(p: Parameters<typeof GapCard>[0]) { return onPhone() ? <GapSheet {...p} /> : <GapCard {...p} />; }
/** On a phone, a sheet under the page: the first letter, another right answer, and the way back. */
function GapSheet({ n, g, close, save, remove }: Parameters<typeof GapCard>[0]) {
  const [also, setAlso] = useState((g.also ?? []).join(', '));
  const keep = () => { const list = [...new Set(also.split(/[,/]/).map((x) => x.trim()).filter((x) => x && x !== g.answer))]; if (list.join() !== (g.also ?? []).join()) save({ also: list }); };
  return <PhoneSheet title={`Gap ${n}`} sub={`Answer: ${g.answer}`} clear className="gap-sheet" onClose={() => { keep(); close(); }}>
    <label className="pds-f"><span>Also right</span><input value={also} placeholder="Add another answer" enterKeyHint="done" onChange={(e) => setAlso(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { keep(); close(); } }} /></label>
    <SheetRow label="Show the first letter" checked={!!g.first} onClick={() => save({ first: !g.first })} />
    <SheetRow icon="trash" label="Remove the gap" hint="The word goes back on the page" danger onClick={remove} />
  </PhoneSheet>;
}
function GapCard({ n, g, right, close, save, remove }: { n: number; g: GapBox; right: boolean; close: () => void; save: (m: Partial<Gap>) => void; remove: () => void }) {
  const [also, setAlso] = useState((g.also ?? []).join(', ')), box = useRef<HTMLInputElement>(null), ref = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0), [low, setLow] = useState(false);
  // Inside the window, whatever size the page is.
  useEffect(() => { box.current?.focus({ preventScroll: true }); const r = ref.current?.getBoundingClientRect(), s = ref.current?.closest('.pdff-page')?.getBoundingClientRect(); if (r && s) { setLow(r.bottom > s.bottom - 8 && r.top - r.height - 48 > s.top); setShift(r.right > s.right - 8 ? s.right - 8 - r.right : r.left < s.left + 8 ? s.left + 8 - r.left : 0); } }, []);
  const keep = () => { const list = [...new Set(also.split(/[,/]/).map((x) => x.trim()).filter((x) => x && x !== g.answer))]; if (list.join() !== (g.also ?? []).join()) save({ also: list }); };
  return (
    <span ref={ref} className={'pds-gap-pop' + (right ? ' right' : '') + (low ? ' low' : '')} style={{ marginLeft: shift }} role="dialog" aria-label={`Gap ${n}`} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <span className="pds-gap-pop-h"><Ic n="gap" /><b>Gap {n}</b><button type="button" className="pds-ib" aria-label="Remove the gap" data-tip="Remove the gap" onClick={remove}><Ic n="bin" size={17} /></button><button type="button" className="pds-ib" aria-label="Close" onClick={() => { keep(); close(); }}><Ic n="close" size={16} /></button></span>
      <span className="pds-gap-pop-r"><span>Answer</span><b className="gap-ans">{g.answer}</b></span>
      <label className="pds-gap-pop-r"><span>Also right</span><input ref={box} value={also} placeholder="Add another answer" onChange={(e) => setAlso(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') { keep(); close(); } }} /></label>
      <Switch label="Show the first letter" on={!!g.first} set={(first) => save({ first })} />
    </span>
  );
}
