import { TWO_FINGERS } from './PdfNodes';
import { Window } from '../components/Window';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { JSONContent } from '@tiptap/react';
import { useAuth } from '../lib/auth';
import { addTask } from '../lib/tasks';
import { mayAddTask } from '../lib/testChoice';
import { uploadPicture } from '../lib/uploadPicture';
import { fromStack, getPdf } from './PdfStack';
import { ocrWordsOf } from './ocr';
import type { PageSize } from './pdfData';
import type { Exercise } from './screen/exercises';
import { LessonChoice, nextOrder, useLessonChoice } from './screen/LessonChoice';
import { toStack } from './PdfStack';

// Part of a page as a task: drag a box round it, then choose a class and a lesson. The part goes in
// as a sharp picture, and its words (the PDF's own, or OCR's on a scan) can go under it as text to
// edit or turn into gaps.

type Region = { page: number; x: number; y: number; w: number; h: number };

// An exercise as the words of a task: its lines, with every gap a gap to fill in and its answers in the key.
export function exerciseContent(ex: Exercise): JSONContent[] {
  const clean = (t: string) => t.replace(/[\u00ad\ufffc]/g, '').replace(/[ \t\n]+/g, ' ');
  return ex.blocks.slice(ex.n ? 1 : 0).map((b) => {
    const content: JSONContent[] = [], say = (t: string) => { const c = clean(t); if (c) content.push({ type: 'text', text: c }); };
    let at = 0;
    const number = b.marker.trim();
    if (number) say(number + ' ');
    for (const g of [...b.gaps].sort((x, y) => x.from - y.from)) {
      say(b.text.slice(at, g.from));
      content.push({ type: 'gap', attrs: { id: 'g' + Math.random().toString(36).slice(2, 10), answers: [g.answer, ...(g.also ?? [])], hint: g.first ? `It starts with “${g.answer[0]}”.` : '' } });
      at = g.to;
    }
    say(b.text.slice(at));
    return { type: 'paragraph', ...(content.length ? { content } : {}) };
  });
}

export function RegionPicker({ pages, active, onPick, exercises = [], onExercise, what = 'Make a task from', catchLabel = 'Drag round the part of the page for the task' }: { what?: string; catchLabel?: string; pages: PageSize[]; active: boolean; onPick: (r: Region) => void; exercises?: Exercise[]; onExercise?: (e: Exercise) => void }) {
  const [stack, setStack] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  useEffect(() => { setStack(document.querySelector<HTMLElement>('.pdff .pdf-stack')); }, [active, pages.length]);
  if (!active || !stack) return null;
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    const x0 = (e.clientX - r.left) / r.width, y0 = (e.clientY - r.top) / r.height;
    let last = { x: x0, y: y0 };
    const move = (ev: PointerEvent) => {
      last = { x: Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height)) };
      setBox({ l: Math.min(x0, last.x), t: Math.min(y0, last.y), w: Math.abs(last.x - x0), h: Math.abs(last.y - y0) });
    };
    let off = false; // two fingers move the pages: nothing is drawn
    const second = () => { off = true; up(); };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', second);
      window.removeEventListener(TWO_FINGERS, second);
      setBox(null);
      if (off) return;
      if (Math.abs(last.x - x0) < 0.03 || Math.abs(last.y - y0) < 0.005) return;
      const a = fromStack(pages, Math.min(x0, last.x), Math.min(y0, last.y));
      const b = fromStack(pages, Math.max(x0, last.x), Math.max(y0, last.y));
      onPick({ page: a.page, x: a.x, y: a.y, w: b.x - a.x, h: (b.page === a.page ? b.y : 1) - a.y });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', second);
    window.addEventListener(TWO_FINGERS, second);
  };
  return createPortal(
    <span className="rtt-layer" contentEditable={false} suppressContentEditableWarning onMouseDown={(e) => e.stopPropagation()}>
      <div className="rtt-catch" role="group" onPointerDown={down} aria-label={catchLabel} />
      {!box && exercises.map((ex) => { const at = toStack(pages, ex.page, ex.view.x, ex.view.y); return <button key={ex.key} type="button" className="rtt-ex" style={{ left: `${at.left}%`, top: `${at.top}%`, width: `${ex.view.w * at.pageW}%`, height: `${ex.view.h * at.pageH}%` }} aria-label={`${what} ${ex.name}${ex.title ? `: ${ex.title}` : ''}`} onPointerDown={(e) => { const x = e.clientX, y = e.clientY, host = e.currentTarget.parentElement!.querySelector('.rtt-catch') as HTMLElement; const mv = (ev: PointerEvent) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) { stop(); host.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: ev.pointerId })); } }, stop = () => { window.removeEventListener('pointermove', mv); for (const k of ['pointerup', 'pointercancel', TWO_FINGERS]) window.removeEventListener(k, stop); }; window.addEventListener('pointermove', mv); for (const k of ['pointerup', 'pointercancel', TWO_FINGERS]) window.addEventListener(k, stop); }} onClick={() => onExercise?.(ex)}><span>{ex.name}</span></button>; })}
      {box && <span className="rtt-box" style={{ left: `${box.l * 100}%`, top: `${box.t * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
    </span>,
    stack,
  );
}

// The part of the page as a picture, about 1,600 pixels wide, and its words in reading order.
async function cut(src: string, rev: number, first: number, r: Region): Promise<{ blob: Blob; text: string[] }> {
  const pdf = await getPdf(src, '', rev);
  const pg = await pdf.getPage(first + r.page + 1);
  const base = pg.getViewport({ scale: 1 });
  const scale = Math.min(6, Math.max(1.5, 1600 / (base.width * r.w)));
  const vp = pg.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.round(vp.width * r.w);
  c.height = Math.round(vp.height * r.h);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(-vp.width * r.x, -vp.height * r.y);
  await pg.render({ canvasContext: ctx, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/png'));
  // Words: the page's own, else OCR's.
  type W = { t: string; x: number; y: number; h: number };
  let words: W[] = [];
  const tc = await pg.getTextContent();
  for (const it of tc.items as { str?: string; transform?: number[]; height?: number }[]) {
    if (!it.str?.trim() || !it.transform) continue;
    const [x, y] = base.convertToViewportPoint(it.transform[4], it.transform[5]);
    const h = (it.height || 10) / base.height;
    words.push({ t: it.str, x: x / base.width, y: y / base.height - h, h });
  }
  const read = ocrWordsOf(src, first + r.page, { w: base.width, h: base.height });
  if (read.length) words = read.map((w) => ({ t: w.t, x: w.x, y: w.y, h: w.h }));
  const inside = words.filter((w) => w.x >= r.x - 0.005 && w.x <= r.x + r.w && w.y + w.h / 2 >= r.y && w.y + w.h / 2 <= r.y + r.h).sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: W[][] = [];
  for (const w of inside) {
    const line = lines.find((l) => Math.abs(l[0].y - w.y) < Math.max(w.h, l[0].h) * 0.6);
    if (line) line.push(w); else lines.push([w]);
  }
  return { blob, text: lines.map((l) => l.sort((a, b) => a.x - b.x).map((w) => w.t).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean) };
}

export function RegionToTaskDialog({ region, src, rev, first, title, exercise, onClose }: { region: Region; src: string; rev: number; first: number; title: string; exercise?: Exercise; onClose: () => void }) {
  const { user } = useAuth();
  const choice = useLessonChoice(user?.uid), { classId, itemId } = choice;
  const [name, setName] = useState(exercise?.title || `${title} · page ${region.page + 1}`);
  const [withText, setWithText] = useState(true), [withPic, setWithPic] = useState(!exercise);
  const words = exercise ? exerciseContent(exercise) : null, gapCount = exercise?.gaps.length ?? 0;
  const [preview, setPreview] = useState<{ url: string; blob: Blob; text: string[] } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ classId: string; itemId: string; taskId: string } | null>(null);
  useEffect(() => {
    let url = '';
    void cut(src, rev, first, region).then((p) => { url = URL.createObjectURL(p.blob); setPreview({ ...p, url }); if (!p.text.length && !exercise) setWithText(false); }).catch(() => setError('We couldn’t copy that part of the page. Try again.'));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [src, rev, first, region]);
  const make = async () => {
    if (!preview || !classId || !itemId || !(await mayAddTask(classId, itemId))) return;
    setBusy('Adding the task…');
    setError('');
    try {
      const pic = withPic ? await uploadPicture(classId, preview.blob, 'high', name) : '';
      const content: JSONContent = { type: 'doc', content: [
        ...(pic ? [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: pic, alt: preview.text.join(' ').slice(0, 300) || name, size: 'l' } }] }] : []),
        ...(withText ? words ?? preview.text.map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) : [{ type: 'paragraph' }]),
      ] };
      const taskId = await addTask(classId, itemId, await nextOrder(classId, itemId), 'task', { title: name.trim() || 'Task', instructions: '', content });
      setDone({ classId, itemId, taskId });
    } catch (e) {
      console.error(e);
      setError('We couldn’t add the task. Check your connection and try again. Your PDF is safe.');
    } finally {
      setBusy('');
    }
  };
  return (
    <Window steady className="rtt-dialog" size="lg" title={done ? 'The task is in your lesson' : exercise?.n ? `Make a task from ${exercise.name}` : 'Make a task from this part'} onClose={onClose}
      actions={
        <>
          {done ? (
            <>
              <button type="button" className="btn" onClick={onClose}>Done</button>
              <a className="btn primary" href={`/class/${done.classId}/lesson/${done.itemId}?task=${done.taskId}`} target="_blank" rel="noopener noreferrer">Open the task</a>
            </>
          ) : (
            <>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={!preview || !classId || !itemId || !!busy} onClick={() => void make()}>{busy || 'Add the task'}</button>
            </>
          )}
        </>
      }>
        <div className="rtt-body">
          <figure className="rtt-pic">{preview ? <img src={preview.url} alt="The part of the page" /> : <span className="hint">One moment…</span>}</figure>
          {done ? (
            <div className="rtt-form">
              <p className="rtt-done">{gapCount && withText ? 'The task is at the end of the lesson, with the gaps and the answers.' : 'The task is at the end of the lesson. Add questions to the task there, for example gaps in the text.'}</p>
            </div>
          ) : (
            <div className="rtt-form">
              <label className="field"><span>Task title</span><input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></label>
              <LessonChoice c={choice} />
              {exercise && <label className="rtt-check"><input type="checkbox" checked={withPic} onChange={(e) => setWithPic(e.target.checked)} disabled={withPic && !withText} /><span>A picture, as the part looks on the page</span></label>}
              {!!(words ?? preview?.text)?.length && <label className="rtt-check"><input type="checkbox" checked={withText} disabled={withText && !withPic} onChange={(e) => setWithText(e.target.checked)} /><span>{exercise ? <>The words{gapCount > 0 && <> and {gapCount} {gapCount === 1 ? 'gap' : 'gaps'}</>} <small>{gapCount ? 'The answers go to the lesson’s key' : 'To edit or make into gaps'}</small></> : <>Add the text under the picture, to edit or turn into gaps <small>{preview!.text.length} {preview!.text.length === 1 ? 'line' : 'lines'} found</small></>}</span></label>}
              {(error || choice.error) && <p className="error" role="alert">{error || choice.error}</p>}
            </div>
          )}
        </div>
    </Window>
  );
}
