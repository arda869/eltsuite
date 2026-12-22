import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { openMenuAt } from '../../components/ContextMenu';
import { tell } from '../../lib/ask';
import { openPdf, pageSizes, type PageSize } from '../pdfData';
import { printPdf, savePdf } from '../pdfExport';
import { joinPdfs } from '../pageTools';
import { PageCanvas } from './ArrangePages';
import { AddToLesson } from './AddToLesson';
import { learnersCopy, teachersCopy, type CopyOf } from './copies';
import { hasHeader, noRoom, type Edges } from './header';
import { whyNot } from './HeaderTool';
import { isTeachersPage } from './exercises';
import { Ic, Panel, Switch } from './ui';

// Copies for learners: both copies side by side, made again whenever the PDF changes.
type Made = { bytes: Uint8Array; pdf: PDFDocumentProxy; sizes: PageSize[] };
export function useCopies(of: CopyOf | null, titles: Record<number, string>, ready: boolean, sig: string, edges: Edges | null) {
  const [out, setOut] = useState<{ learner: Made; teacher: Made } | null>(null), [error, setError] = useState(false), [again, setAgain] = useState(0), [busy, setBusy] = useState(true);
  const [name, setName] = useState<boolean | null>(null), [cls, setCls] = useState(true), [left, setLeft] = useState<number[] | null>(null);
  const count = of?.pages.length ?? 0, notes = useMemo(() => Array.from({ length: count }, (_, i) => i).filter((i) => isTeachersPage(titles[i] ?? '')), [titles, count]);
  const gone = left ?? notes, h = of?.header ?? {}, header = { ...h, name: name ?? !!h.name, ...(cls ? {} : { cls: '', unit: '', number: false }) };
  const key = JSON.stringify([gone, header, sig]), now = useRef(of);
  now.current = of;
  useEffect(() => {
    if (!now.current || !ready) return;
    let live = true;
    setBusy(true); setError(false);
    const t = window.setTimeout(() => void (async () => {
      const c = now.current!, keep = c.pages.map((_, i) => i).filter((i) => !gone.includes(i));
      const made = async (bytes: Uint8Array): Promise<Made> => { const pdf = await openPdf(bytes.slice()); return { bytes, pdf, sizes: await pageSizes(pdf) }; };
      const learner = await made(await learnersCopy({ ...c, header }, keep.length ? keep : [0])), teacher = await made(await teachersCopy(c));
      if (live) { setOut({ learner, teacher }); setBusy(false); }
    })().catch((e) => { console.error('copies', e); if (live) { setError(true); setBusy(false); } }), 250);
    return () => { live = false; window.clearTimeout(t); };
  }, [!!of, ready, key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  // Why a part of the header or footer isn’t on every page.
  const why = of && !header.over ? whyNot(noRoom({ ...header, pages: of.pages.map((_, i) => i).filter((i) => !gone.includes(i) && (!header.pages || header.pages.includes(i))) }, of.pages, edges), count - gone.length) : [];
  return { out, error, busy, why, retry: () => setAgain((n) => n + 1), name: name ?? !!h.name, setName, cls, setCls, hasCls: !!(h.cls || h.unit || h.number), gone, setGone: setLeft, notes, set: hasHeader(h) };
}
export type CopiesState = ReturnType<typeof useCopies>;

export function CopiesView({ c }: { c: CopiesState }) {
  return (
    <div className="cps" aria-busy={c.busy}>
      {([['learner', 'Learner’s copy', 'Gaps are empty. Notes are left out.'], ['teacher', 'Teacher’s copy', 'Answers in red. Notes included.']] as const).map(([k, t, about]) => (
        <section key={k} className={'cps-' + k} aria-label={t}>
          <header><h2>{t}</h2><span>{c.out ? `${c.out[k].sizes.length} ${c.out[k].sizes.length === 1 ? 'page' : 'pages'} · ` : ''}{about}</span></header>
          <div className="cps-pages">{c.out ? c.out[k].sizes.map((s, i) => <span key={i} className="cps-p"><PageCanvas pdf={c.out![k].pdf} n={i} size={s} wide={414} /></span>) : c.error ? null : <span className="cps-p sk-page" />}</div>
        </section>
      ))}
      {(c.busy || c.error) && <p className="cps-say" role="status">{c.error ? <>We couldn’t make the copies just now. Your PDF is safe. <button type="button" className="btn small-btn" onClick={c.retry}>Try again</button></> : 'Making the copies…'}</p>}
    </div>
  );
}
export function CopiesPanel({ c, title, count, titles, me, onClose }: { c: CopiesState; title: string; count: number; titles: Record<number, string>; me: string; onClose: () => void }) {
  const [adding, setAdding] = useState(false), off = !c.out || c.busy;
  const print = () => void joinPdfs([c.out!.learner.bytes, c.out!.teacher.bytes]).then(printPdf).catch((e) => tell(e instanceof Error && /pop-ups/.test(e.message) ? e.message : 'We couldn’t prepare the copies to print. Try again.'));
  const guard = (f: () => void) => () => { try { f(); } catch (e) { void tell(e instanceof Error && /pop-ups/.test(e.message) ? e.message : 'We couldn’t open the print window. Try again.'); } };
  return (
    <Panel icon="copies" title="Copies for learners" onClose={onClose} foot={<>
      <button type="button" className="btn primary pds-big" disabled={off} onClick={print}><Ic n="print" /> Print both</button>
      <span className="pds-two"><button type="button" className="btn" disabled={off} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [
        { label: 'Download the learner’s copy', icon: 'download', onClick: () => savePdf(c.out!.learner.bytes, `${title} (learner’s copy)`) }, { label: 'Download the teacher’s copy', icon: 'download', onClick: () => savePdf(c.out!.teacher.bytes, `${title} (teacher’s copy)`) }, 'sep',
        { label: 'Print the learner’s copy', icon: 'print', onClick: guard(() => printPdf(c.out!.learner.bytes)) }, { label: 'Print the teacher’s copy', icon: 'print', onClick: guard(() => printPdf(c.out!.teacher.bytes)) },
      ])}><Ic n="download" size={16} /> Download</button><button type="button" className="btn" disabled={off} onClick={() => setAdding(true)}><Ic n="task" size={16} /> Add to a lesson</button></span>
    </>}>
      <p className="pds-lead">Both copies come from this one PDF. Change it, and both change.</p>
      <h3>On the learner’s copy</h3>
      <Switch label="A line for the name" on={c.name} set={c.setName} />
      {c.hasCls && <Switch label="Class, unit and page number" on={c.cls} set={c.setCls} />}
      {c.why.map((t) => <p key={t} className="pte-warn" role="status">{t}</p>)}
      <h3>Pages in the learner’s copy</h3>
      {Array.from({ length: count }, (_, i) => <Switch key={i} label={`Page ${i + 1}`} hint={c.notes.includes(i) ? `${titles[i]} · for teachers` : titles[i]} on={!c.gone.includes(i)} disabled={!c.gone.includes(i) && c.gone.length >= count - 1} set={(v) => c.setGone(v ? c.gone.filter((x) => x !== i) : [...c.gone, i])} />)}
      <p className="hint">The learner’s copy is a file of its own. The answers and your notes aren’t anywhere in it.</p>
      {adding && c.out && <AddToLesson me={me} bytes={c.out.learner.bytes} sizes={c.out.learner.sizes} title={title} onClose={() => setAdding(false)} />}
    </Panel>
  );
}
