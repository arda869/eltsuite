import { lessonSpace } from '../lib/media';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Chevron } from '../components/Chevron';
import { Loader } from '../components/Loader';
import { PrintChoice, PrintTick } from '../components/PrintChoices';
import { WinActions, Window } from '../components/Window';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { versionLetter } from '../lib/identity';
import { lessonStyleOf } from '../lib/lessonStyle';
import type { ExportTask } from '../lib/textformat';
import { theme } from '../lib/themes';
import { gatherLesson } from '../lib/transfer';
import { flattenWithSections, saveBlob, type WsItem } from '../lib/worksheet';
import { composeDeck, type Answers } from './compose';
import type { Deck, LeftOut } from './deck';
import { coverPic, gather, logoPic, type Gathered } from './gather';
import { lookOnScreen, type CardLook } from './look';
import { deckPptx } from './pptx';
import { SlideView } from './SlideView';
import './slides.css';

const ANSWERS: [Answers, string, string?][] = [
  ['slides', 'On a separate slide after each task', 'The same slide again, with the answers.'],
  ['notes', 'In the speaker notes', 'Learners don’t see them on the board.'],
  ['none', 'Leave out'],
];
const WHY: Record<LeftOut['why'], string> = {
  live: 'This task only works in a live lesson or on learners’ devices.',
  link: 'This task is played on a screen. To add a QR code to the slide, turn on the task’s link in the lesson.',
  cards: 'Partners have different parts, so they aren’t on the slides. Print them from the lesson’s Worksheet window.',
  print: 'Each learner needs a printed part. Print the parts from the lesson’s Worksheet window.',
};
const NO_TASKS = 'This lesson has no tasks yet. Add a task to make a slide.';
type Ready = { title: string; items: WsItem[]; parts: Gathered; cover: Awaited<ReturnType<typeof coverPic>>; logo: Awaited<ReturnType<typeof logoPic>>; cls: ClassDoc | null; look: CardLook; dense: boolean };

/** A lesson as PowerPoint slides: what goes on them on the left, the slides themselves on the right. Made here, in the browser. */
export function SlidesDialog({ classId, itemId, onClose }: { classId: string; itemId: string; onClose: () => void }) {
  const [ready, setReady] = useState<Ready | null>(null), [empty, setEmpty] = useState(''), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Answers>('slides'), [notes, setNotes] = useState(true), [version, setVersion] = useState('');
  const [deck, setDeck] = useState<Deck | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState('');

  useEffect(() => {
    let off = false;
    setFailed(false); setEmpty('');
    void (async () => {
      const lesson = await gatherLesson(classId, itemId), file = classId.startsWith('file:');
      const where = await getDoc(file ? doc(db, 'sharedDocs', classId.slice(5)) : doc(db, 'classes', classId));
      const cls = where.exists() ? (file ? ({ id: classId, lessonStyle: where.get('lessonStyle') } as unknown as ClassDoc) : { id: where.id, ...(where.data() as Omit<ClassDoc, 'id'>) }) : null;
      const space = file ? lessonSpace(where.id, String(where.get('owner') ?? '')) : classId;
      const tasks: ExportTask[] = lesson.tasks.map((t) => ({ ...t, keyed: true })), shown = new Set(tasks.flatMap((t, i) => (t.kind !== 'section' && !t.hidden && t.print?.show !== 'paper' ? [i] : [])));
      if (!shown.size) { if (!off) setEmpty(tasks.some((t) => t.kind !== 'section') ? 'Every task here is hidden from learners, so there’s nothing to put on slides. Show a task first.' : NO_TASKS); return; }
      const style = lessonStyleOf(cls), items = flattenWithSections(tasks, shown, style), look = await lookOnScreen(theme(cls?.themeColor).accent, style);
      const [parts, cover, logo] = await Promise.all([gather({ space, classId, itemId }, items, look, style), coverPic(cls?.cover, space, theme(cls?.themeColor).accent), logoPic()]);
      if (!off) setReady({ title: lesson.title, items, parts, cover, logo, cls, look, dense: lesson.density === 'dense' });
    })().catch((e) => { console.error(e); if (!off) setFailed(true); });
    return () => { off = true; };
  }, [classId, itemId, attempt]);

  useEffect(() => {
    if (!ready) return;
    let off = false;
    composeDeck(ready.items, { title: ready.title, className: ready.cls?.name, level: ready.cls?.level, accent: theme(ready.cls?.themeColor).accent, style: lessonStyleOf(ready.cls), look: ready.look, dense: ready.dense, answers, notes, version: version || undefined, cover: ready.cover, logo: ready.logo, ...ready.parts })
      .then((d) => {
        if (off) return;
        if (d.slides.some((s) => s.kind === 'task')) setDeck(d);
        else setEmpty(d.left.length ? 'These tasks only work on a screen, so there’s nothing to put on slides. Add a task with a text or questions.' : NO_TASKS);
      }).catch((e) => { console.error(e); if (!off) setFailed(true); });
    return () => { off = true; };
  }, [ready, answers, notes, version]);

  const letters = useMemo(() => { const tasks = (ready?.items ?? []).flatMap((i) => (i.kind === 'task' && i.task.family ? [i.task] : [])); const all = [...new Set(tasks.map((t) => versionLetter(t.variant) || 'A'))].sort(); return all.length > 1 ? all : []; }, [ready]);
  const download = async () => {
    if (!deck) return;
    setError(''); setBusy('Making the slides…');
    try {
      const bytes = await deckPptx(deck);
      saveBlob((deck.title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Lesson') + '.pptx', new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }));
    } catch (e) {
      console.error(e);
      setError('We couldn’t make the PowerPoint file. Try again. If it still doesn’t work, reload the page. Your lesson is safe.');
    }
    setBusy('');
  };
  const split = !!deck && !failed && !empty;
  const linked = split && Object.values(ready!.parts.sounds).filter((s) => !s.data).length;
  return (
    <Window steady title="PowerPoint" className="ws-dialog" bodyClassName={split ? 'wn-split' : ''} contained onClose={onClose}>
      {failed ? (
        <>
          <span className="load-error">We couldn’t make the slides. Check your connection and try again.</span>
          <WinActions><button type="button" className="btn primary" onClick={() => { setReady(null); setDeck(null); setAttempt((n) => n + 1); }}>Try again</button></WinActions>
        </>
      ) : empty ? <span className="load-error">{empty}</span> : !deck ? <Loader label="Getting the slides ready" /> : (
        <>
          <div className="ws-set">
            <fieldset className="ws-group">
              <legend>Answers</legend>
              {ANSWERS.map(([v, label, about]) => <label key={v} className="ws-tick"><input type="radio" name="slide-answers" checked={answers === v} onChange={() => setAnswers(v)} /><span>{label}{about && <small>{about}</small>}</span></label>)}
            </fieldset>
            <fieldset className="ws-group">
              <legend>Include</legend>
              <PrintTick label="Teacher’s notes in the speaker notes" about="With the scripts, and how to play each activity." on={notes} onChange={() => setNotes((v) => !v)} />
              {letters.length > 0 && <PrintChoice name="Versions" said="Which versions" value={version} set={setVersion} all={[['', 'All'], ...letters.map((l): [string, string] => [l, l])]} />}
            </fieldset>
            {(deck.left.length > 0 || !!linked) && (
              <fieldset className="ws-group">
                <legend>Good to know</legend>
                <ul className="sld-left">
                  {deck.left.map((l, i) => <li key={i}><b>{l.task && !l.what.includes(l.task) ? `${l.what}, in “${l.task}”` : l.what}</b><small>{WHY[l.why]}</small></li>)}
                  {!!linked && <li><b>{linked === 1 ? 'One sound or video' : `${linked} sounds and videos`}</b><small>Too large for the file, or a type that PowerPoint can’t play. {Object.values(ready!.parts.sounds).some((s) => !s.data && s.url) ? 'Its slide has a link and a QR code.' : 'Its slide only has its name.'}</small></li>}
                </ul>
              </fieldset>
            )}
            {error && <span className="load-error" role="alert">{error}</span>}
          </div>
          <SlidesPreview deck={deck} />
          <WinActions note={busy}><button type="button" className="btn primary" disabled={!!busy} onClick={() => void download()}>Download</button></WinActions>
        </>
      )}
    </Window>
  );
}

function SlidesPreview({ deck }: { deck: Deck }) {
  const desk = useRef<HTMLDivElement>(null), [at, setAt] = useState(1), [wide, setWide] = useState(0), n = deck.slides.length;
  useEffect(() => {
    const box = desk.current;
    if (!box) return;
    const fit = () => setWide(Math.max(240, Math.min(box.clientWidth - 48, ((box.clientHeight - 48) * 16) / 9)));
    const seen = new ResizeObserver(fit);
    seen.observe(box); fit();
    return () => seen.disconnect();
  }, []);
  const tops = () => [...(desk.current?.querySelectorAll<HTMLElement>('.sld-list > li') ?? [])].map((x) => x.offsetTop);
  const go = (k: number) => desk.current?.scrollTo({ top: Math.max(0, (tops()[k - 1] ?? 0) - 24), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const scrolled = useCallback(() => { const box = desk.current; if (box) setAt(Math.max(1, tops().filter((t) => t <= box.scrollTop + box.clientHeight / 2).length)); }, []);
  useEffect(scrolled, [deck, wide, scrolled]);
  return (
    <section className="prv" aria-label="Preview">
      <div className="prv-desk" ref={desk} tabIndex={0} role="group" aria-label={`The slides, ${n} in all`} onScroll={scrolled}>
        <ol className="sld-list" style={{ '--sld-w': wide ? `${wide}px` : undefined } as React.CSSProperties}>{deck.slides.map((s, i) => <li key={i}><SlideView slide={s} n={i + 1} soft={deck.theme.soft} /></li>)}</ol>
      </div>
      <div className="prv-bar">
        <button type="button" className="icon-btn" aria-label="Previous slide" data-tip="Previous slide" disabled={at <= 1} onClick={() => go(at - 1)}><Chevron side size={14} className="prv-back" /></button>
        <span className="prv-at">Slide {Math.min(at, n)} of {n}</span>
        <button type="button" className="icon-btn" aria-label="Next slide" data-tip="Next slide" disabled={at >= n} onClick={() => go(at + 1)}><Chevron side size={14} /></button>
      </div>
    </section>
  );
}
