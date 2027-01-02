import { useMemo, useState } from 'react';
import { openMenuAt } from '../../components/ContextMenu';
import { savePdf } from '../pdfExport';
import { joinPdfs } from '../pageTools';
import { newId } from '../../lib/tasks';
import { answerIn } from '../answerBox';
import { gapBoxes } from '../gapBoxes';
import { PageCanvas } from './ArrangePages';
import { learnersCopy, printMade, teachersCopy, type CopyOf } from './copiesCore';
import { made, useMade, type Made } from './made';
import { noRoom, type Edges } from './header';
import { whyNot } from './HeaderTool';
import { isTeachersPage } from './exercises';
import { Ic, Panel, Switch } from './ui';

// Copies for learners: both copies side by side, made again whenever the PDF changes.
export function useCopies(of: CopyOf | null, titles: Record<number, string>, ready: boolean, sig: string, edges: Edges | null, /** false: each copy only when it is asked for (Print or download). */ both = true) {
  const [name, setName] = useState<boolean | null>(null), [cls, setCls] = useState(true), [left, setLeft] = useState<number[] | null>(null);
  const count = of?.pages.length ?? 0, notes = useMemo(() => Array.from({ length: count }, (_, i) => i).filter((i) => isTeachersPage(titles[i] ?? '')), [titles, count]);
  const gone = left ?? notes, h = of?.header ?? {}, header = { ...h, name: name ?? !!h.name, ...(cls ? {} : { cls: '', unit: '', number: false }) };
  const m = useMade(of && ready && both ? async () => { const keep = of.pages.map((_, i) => i).filter((i) => !gone.includes(i)); return { learner: await made(await learnersCopy({ ...of, header }, keep.length ? keep : [0])), teacher: await made(await teachersCopy(of)) }; } : null, JSON.stringify([gone, header, sig]));
  // Why a part of the header or footer isn’t on every page.
  const why = of && !header.over ? whyNot(noRoom({ ...header, pages: of.pages.map((_, i) => i).filter((i) => !gone.includes(i) && (!header.pages || header.pages.includes(i))) }, of.pages, edges), count - gone.length) : [];
  // In a lesson learners write on the page: each gap is an answer box, with the word that was there as its right answer.
  const kept = () => { const keep = of?.pages.map((_, i) => i).filter((i) => !gone.includes(i)) ?? []; return keep.length ? keep : [0]; };
  const one = async (who: 'learner' | 'teacher') => { if (!of) throw new Error('no PDF'); return who === 'learner' ? learnersCopy({ ...of, header }, kept()) : teachersCopy(of); };
  const boxes = async () => {
    if (!of) return [];
    const pages = kept(), here = (of.editor.getJSON().content?.[0]?.content ?? []).filter((b) => answerIn(b) && pages.includes(Number(b.attrs?.page) || 0));
    return [...await gapBoxes(of.file, of.edits, pages, of.pages, newId), ...here.map((b) => ({ ...b, attrs: { ...b.attrs, page: pages.indexOf(Number(b.attrs?.page) || 0) } }))];
  };
  return { ...m, one, can: !!of && ready, boxes, kept, why, name: name ?? !!h.name, setName, cls, setCls, hasCls: !!(h.cls || h.unit || h.number), gone, setGone: setLeft, notes };
}
export type CopiesState = ReturnType<typeof useCopies>;

const TWO = [['learner', 'Learner’s copy', 'Gaps are empty. Notes are left out.'], ['teacher', 'Teacher’s copy', 'Answers in red, with your notes.']] as const;
export function CopiesView<K extends string>({ c, show }: { c: { out: Record<K, Made> | null; busy: boolean; error: boolean; retry: () => void }; show?: readonly (readonly [K, string, string])[] }) {
  return (
    <div className="cps" aria-busy={c.busy}>
      {(show ?? (TWO as unknown as readonly (readonly [K, string, string])[])).map(([k, t, about]) => (
        <section key={k} className={'cps-' + k} aria-label={t}>
          <header><h2>{t}</h2><span>{c.out ? `${c.out[k].sizes.length} ${c.out[k].sizes.length === 1 ? 'page' : 'pages'}${about ? ' · ' : ''}` : ''}{about}</span></header>
          <div className="cps-pages">{c.out ? c.out[k].sizes.map((s, i) => <span key={i} className="cps-p"><PageCanvas pdf={c.out![k].pdf} n={i} size={s} wide={414} /></span>) : c.error ? null : <span className="cps-p sk-page" />}</div>
        </section>
      ))}
      {(c.busy || c.error) && <p className="cps-say" role="status">{c.error ? <>We couldn’t make the copies. Your PDF is safe. <button type="button" className="btn small-btn" onClick={c.retry}>Try again</button></> : 'Making the copies…'}</p>}
    </div>
  );
}
export function CopiesPanel({ c, title, count, titles, onAdd, onClose }: { c: CopiesState; title: string; count: number; titles: Record<number, string>; onAdd?: () => void; onClose: () => void }) {
  const off = !c.out || c.busy;
  const print = () => printMade(() => joinPdfs([c.out!.learner.bytes, c.out!.teacher.bytes]));
  return (
    <Panel icon="copies" title="Copies for learners" onClose={onClose} foot={<>
      <button type="button" className="btn primary pds-big" disabled={off} onClick={print}><Ic n="print" /> Print both</button>
      <span className="pds-two"><button type="button" className="btn" disabled={off} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [
        { label: 'Download the learner’s copy', icon: 'download', onClick: () => savePdf(c.out!.learner.bytes, `${title} (learner’s copy)`) }, { label: 'Download the teacher’s copy', icon: 'download', onClick: () => savePdf(c.out!.teacher.bytes, `${title} (teacher’s copy)`) }, 'sep',
        { label: 'Print the learner’s copy', icon: 'print', onClick: () => printMade(() => c.out!.learner.bytes) }, { label: 'Print the teacher’s copy', icon: 'print', onClick: () => printMade(() => c.out!.teacher.bytes) },
      ])}><Ic n="download" size={16} /> Download</button>{onAdd && <button type="button" className="btn" disabled={off} onClick={onAdd}><Ic n="task" size={16} /> Add to a class</button>}</span>
    </>}>
      <p className="pds-lead">Both copies are made from this PDF as it is now. If you change the PDF later, copies you’ve printed, downloaded or added to a lesson stay the same.</p>
      <h3>On the learner’s copy</h3>
      <Switch label="A line for the name" on={c.name} set={c.setName} />
      {c.hasCls && <Switch label="Class, unit and page number" on={c.cls} set={c.setCls} />}
      {c.why.map((t) => <p key={t} className="pte-warn" role="status">{t}</p>)}
      <h3>Pages in the learner’s copy</h3>
      {Array.from({ length: count }, (_, i) => <Switch key={i} label={`Page ${i + 1}`} hint={c.notes.includes(i) ? `${titles[i]} · for teachers` : titles[i]} on={!c.gone.includes(i)} disabled={!c.gone.includes(i) && c.gone.length >= count - 1} set={(v) => c.setGone(v ? c.gone.filter((x) => x !== i) : [...c.gone, i])} />)}
      <p className="hint">The learner’s copy is a separate file, without the answers or your notes.</p>
    </Panel>
  );
}
