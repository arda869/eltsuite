import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AiMark } from '../../components/AiMark';
import { AiSteps } from '../../components/AiSteps';
import { TaskRenderer } from '../../components/TaskRenderer';
import { useReducedMotion } from './motion';
import { compareContent, compareText, withArrivals, type CompareStep, type Compared, type Runs } from './compare';
import type { LiveAi, LivePage, LivePart, LiveStage } from './run';
import './live.css';

// What a teacher watches while the AI works: its real draft on a sheet of paper as it is written, the check
// moving down it, and each real change crossed out and written again with the reason beside it. Steps and short
// notes stand at the side. A job with nothing to show on a page has the steps and notes only, in the same card.

const ORDER: LiveStage[] = ['read', 'plan', 'write', 'check', 'change', 'again', 'pictures'];
const WORDS: Record<LiveStage, string> = { read: 'Reading your lesson', plan: 'Planning it', write: 'Writing it', check: 'Reading it through', change: 'Making changes', again: 'Reading it once more', pictures: 'Adding pictures and sound', done: 'Ready for you to check' };
const NONE: ReadonlySet<string> = new Set();
type Step = CompareStep & { id: string; place: string };

export function AiLive({ live, title, doneTitle = 'Your draft is ready', detail = 'Nothing changes until you use the result.', expected = ['read', 'write'], words, paged = true, draftWord = 'First draft', waiting = 'The draft appears here as it’s written.', classId, onStop, stoppable = true, slowAfter, children, className = '' }: {
  live: LiveAi; title: ReactNode; doneTitle?: ReactNode; detail?: ReactNode;
  /** The steps this job always takes, in order. One that only sometimes happens is added when it does. */
  expected?: LiveStage[]; words?: Partial<Record<LiveStage, string>>;
  /** Whether this job’s own words can be shown on a page. */
  paged?: boolean; draftWord?: string; waiting?: string; classId?: string;
  onStop?: () => void; stoppable?: boolean; slowAfter?: number; children?: ReactNode; className?: string;
}) {
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const narrow = useNarrow(box);
  const { shown, target, steps, played, active, changing } = useChanges(live, still);
  const stage = live.stage;
  const list = ORDER.filter(s => expected.includes(s) || live.seen.includes(s));
  // While a change is being shown, that is what is happening, though the job may already be reading again.
  const doing = changing && live.seen.includes('change') && stage !== 'write' ? 'change' : stage;
  const now = doing && doing !== 'done' ? list.indexOf(doing) : -1;
  const label = (s: LiveStage) => (words?.[s] ?? WORDS[s]) + (s === stage && live.of ? ` · ${Math.min(live.at ?? 1, live.of)} of ${live.of}` : '');
  const finished = live.state === 'done';
  const onPage = paged && (!!live.page || live.seen.length > 0);
  const reading = !changing && !finished && (stage === 'check' || stage === 'again') && !!live.page;
  useScan(scroller, sheet, reading && !still);
  const follow = useFollow(scroller, sheet, still, changing ? active?.id ?? '' : stage === 'write' ? 'pen' : '');
  const note = noteFor(active, live.changes.at(-1)?.notes ?? []);
  const callout = useCallout(box, scroller, active?.id ?? '', !!note.length && !still);
  const state = finished ? 'Checked' : reading ? 'Being read through' : changing ? 'Being changed' : draftWord;
  const checked = live.seen.includes('check');
  return <div ref={box} className={'ai-live ' + className} data-page={onPage ? '' : undefined} data-narrow={narrow ? '' : undefined} data-stage={finished ? 'done' : stage ?? 'start'}>
    {onPage && <div className="ai-live-desk">
      <div ref={scroller} className="ai-live-scroll" tabIndex={0} role="region" aria-label={draftWord + '. You can use it when it’s ready.'} aria-live="off" {...follow.bind}>
        <div ref={sheet} className="ai-live-sheet" data-look={live.page?.look}>
          <p className="ai-live-tag" data-state={finished && checked ? 'checked' : reading ? 'check' : changing ? 'change' : 'draft'}><span key={state}>{finished && !checked ? draftWord : state}</span></p>
          {live.page ? <Sheet page={shown ?? live.page} to={target} steps={steps} played={still && target ? 'all' : played} active={active?.id ?? ''} pen={stage === 'write' && !changing && !finished && !still} arrive={!still} classId={classId} />
            : <p className="ai-live-empty">{waiting}<span className="ai-live-new has-pen" aria-hidden="true" /></p>}
          <span className="ai-live-scan" aria-hidden="true" />
        </div>
      </div>
      {follow.away && <button type="button" className="btn small-btn ai-live-follow" onClick={follow.back}>{changing ? 'Follow the changes' : reading ? 'Follow the check' : 'Follow the writing'}</button>}
    </div>}
    <div className="ai-live-side">
      <AiSteps title={finished ? doneTitle : title} detail={finished ? undefined : detail} steps={[...list.map(label)]} step={now >= 0 ? now : Math.min(1, list.length - 1)} doneSteps={list.map(s => live.seen.includes(s) && s !== doing && !(doing === 'change' && s === 'again'))} state={finished ? 'done' : 'working'}
        notes={live.notes} slowAfter={slowAfter} onStop={stoppable && live.live.canStop ? onStop ?? live.stop : undefined}>
        {finished && onPage && <div className="ai-live-ready"><button type="button" className="btn small-btn primary" onClick={live.settle}>Show me the result</button></div>}
        {!!note.length && <p className="ai-live-why" key={note[0]}>{note[0]}</p>}
        {children}
      </AiSteps>
    </div>
    {callout && <>
      <svg className="ai-live-thread" key={'t' + active?.id} aria-hidden="true" width="100%" height="100%"><path pathLength={1} d={callout.path} /></svg>
      <div className="ai-live-callout" key={active?.id} style={{ top: callout.top }} aria-hidden="true">{note.map(line => <p key={line}>{line}</p>)}</div>
    </>}
  </div>;
}

/** The same for a job of a few seconds: one line, where the teacher is looking. */
export function AiLiveLine({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={'ai-live-line ' + className} role="status"><AiMark active size={18} /><span key={typeof children === 'string' ? children : undefined}>{children}</span></p>;
}
/** Whether there is room for the page and the steps side by side. */
function useNarrow(box: React.RefObject<HTMLDivElement | null>) {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => { if (el.clientWidth) setNarrow(el.clientWidth < 760); };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [box]);
  return narrow;
}

// ------------------------------------------------------------------ the sheet

function Sheet({ page, to, steps, played, active, pen, arrive, classId }: { page: LivePage; to: LivePage | null; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; pen: boolean; arrive: boolean; classId?: string }) {
  const count = Math.max(page.parts.length, to?.parts.length ?? 0), many = count > 1;
  return <>
    {(page.title || to?.title) && <h3 className="ai-live-title"><Line text={page.title} to={to?.title} place="title" steps={steps} played={played} active={active} arrive={arrive} pen={pen && !page.parts.length} /></h3>}
    {Array.from({ length: count }, (_, i) => {
      const own = `${i}:`, mine = steps.some(s => s.place.startsWith(own));
      return <Part key={i} index={i} many={many} part={page.parts[i] ?? EMPTY_PART} to={to ? to.parts[i] ?? EMPTY_PART : null} steps={mine ? steps : NO_STEPS} played={mine ? played : NONE} active={active.startsWith(own) ? active : ''} pen={pen && i === page.parts.length - 1} arrive={arrive} classId={classId} />;
    })}
  </>;
}
const EMPTY_PART: LivePart = { title: '' }, NO_STEPS: Step[] = [];

type PartProps = { index: number; many: boolean; part: LivePart; to: LivePart | null; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; pen: boolean; arrive: boolean; classId?: string };
const Part = memo(function Part({ index, many, part, to, steps, played, active, pen, arrive, classId }: PartProps) {
  const runs = useRef<Runs>(new Map());
  const place = (name: string) => `${index}:${name}`;
  const compared = useMemo(() => to ? compareContent(part.content, to.content, ...playing(place('body'), steps, played, active)) : null, [part, to, steps, played, active]); // eslint-disable-line react-hooks/exhaustive-deps
  const written = useMemo(() => compared || !arrive ? part.content : withArrivals(part.content, runs.current, performance.now(), pen), [part.content, compared, arrive, pen]);
  const content = compared?.content ?? written;
  const numberAs = useMemo(() => compared && Object.keys(compared.numberAs).length ? compared.numberAs : undefined, [compared]);
  const line = (name: 'title' | 'instructions') => <Line text={part[name] ?? ''} to={to ? to[name] ?? '' : undefined} place={place(name)} steps={steps} played={played} active={active} arrive={arrive} pen={pen && !part.content?.content?.length && (name === 'instructions' || !part.instructions)} />;
  const has = !!content?.content?.length;
  const headed = many || !!part.title || !!to?.title || !!part.meta;
  return <section className="ai-live-part" data-part={index} data-many={many || undefined}>
    {headed && <header className="ai-live-parthead">
      {many && <span className="ai-live-n" aria-hidden="true">{index + 1}</span>}
      <h4 className="task-title">{line('title')}</h4>
      {(to?.meta ?? part.meta) && <span className="ai-live-meta">{to?.meta ?? part.meta}</span>}
    </header>}
    {(part.instructions || to?.instructions) && <p className="task-instr">{line('instructions')}</p>}
    {has && <div className="ai-live-body" {...{ inert: '' }}><TaskRenderer content={content} responses={{}} disabled teacher={!!part.key} revealed={part.key} reviewAllParts numberAs={numberAs} classId={classId} /></div>}
  </section>;
});

/** The steps of one place, as compare.ts knows them. */
function playing(place: string, steps: Step[], played: ReadonlySet<string> | 'all', active: string): [ReadonlySet<string>, string] {
  const mine = steps.filter(s => s.place === place);
  return [new Set(mine.filter(s => played === 'all' || played.has(s.id)).map(s => s.key)), mine.find(s => s.id === active)?.key ?? ''];
}
function Line({ text, to, place, steps, played, active, arrive, pen }: { text: string; to?: string; place: string; steps: Step[]; played: ReadonlySet<string> | 'all'; active: string; arrive: boolean; pen: boolean }) {
  const runs = useRef<Runs>(new Map());
  const nodes = to !== undefined && to !== text ? compareText(text, to, ...playing(place, steps, played, active)).content.content?.[0]?.content
    : arrive ? withArrivals({ type: 'doc', content: text ? [{ type: 'text', text }] : [] }, runs.current, performance.now(), pen)?.content : text ? [{ type: 'text', text }] : [];
  const draw = (n: JSONContent, i: number): ReactNode => {
    if (n.type === 'aiLive') return <span key={i} className={'ai-live-' + n.attrs?.k}>{n.content?.map(draw)}</span>;
    const a = n.marks?.find(m => m.type === 'aiLive')?.attrs;
    const Tag = a?.k === 'old' ? 'del' : a?.k === 'fresh' ? 'ins' : 'span';
    return <Tag key={i} className={a ? 'ai-live-' + a.k + (a.pen ? ' has-pen' : '') + (a.gap ? ' is-gap' : '') : undefined} data-step={a?.i} data-s={a?.s}>{n.text}</Tag>;
  };
  return <span data-place={place}>{nodes?.map(draw)}</span>;
}

// ------------------------------------------------------------------ the changes, one after another

function stepsOf(from: LivePage, to: LivePage): Step[] {
  const out: Step[] = [];
  const add = (place: string, compared: Compared) => compared.steps.forEach(s => out.push({ ...s, place, id: place + '|' + s.key }));
  if (from.title !== to.title) add('title', compareText(from.title, to.title, NONE, ''));
  for (let i = 0; i < Math.max(from.parts.length, to.parts.length); i++) {
    const a = from.parts[i] ?? EMPTY_PART, b = to.parts[i] ?? EMPTY_PART;
    if (a === b) continue;
    for (const name of ['title', 'instructions'] as const) if ((a[name] ?? '') !== (b[name] ?? '')) add(`${i}:${name}`, compareText(a[name] ?? '', b[name] ?? '', NONE, ''));
    if (a.content !== b.content) add(`${i}:body`, compareContent(a.content, b.content));
  }
  return out;
}
function useChanges(live: LiveAi, still: boolean) {
  const [settledAt, setSettled] = useState(0); // the last change that has become part of the page
  const [played, setPlayed] = useState<ReadonlySet<string>>(NONE), [active, setActive] = useState('');
  const open = live.changes.filter(c => c.id > settledAt);
  const from = open[0]?.from ?? null, target = open.at(-1)?.to ?? null;
  const steps = useMemo(() => from && target ? stepsOf(from, target) : NO_STEPS, [from, target]);
  const next = steps.find(s => !played.has(s.id));
  const last = open.at(-1)?.id ?? 0, done = live.state === 'done', more = live.stage === 'write' && !done;
  useEffect(() => { if (live.started) { setSettled(0); setPlayed(NONE); setActive(''); } }, [live.started]);
  useEffect(() => {
    if (still) return;
    if (next) {
      // Each change has time to be read; many changes together take no more than about fifteen seconds.
      const time = Math.max(650, Math.min(2300, 15000 / steps.length)), wait = active || played.size ? 120 : 600;
      const begin = window.setTimeout(() => setActive(next.id), wait), end = window.setTimeout(() => { setPlayed(p => new Set(p).add(next.id)); }, wait + time);
      return () => { window.clearTimeout(begin); window.clearTimeout(end); };
    }
    if (!last || more) { setActive(''); return; }
    // Read for a moment as marked, then the page is clean again.
    const settle = window.setTimeout(() => { setSettled(last); setPlayed(NONE); setActive(''); }, 1500);
    return () => window.clearTimeout(settle);
  }, [next?.id, last, more, still, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = !!last && !still;
  // Everything has been shown: a breath on the finished page, then the result.
  useEffect(() => { if (!done || busy) return; const end = window.setTimeout(live.settle, still || !live.page ? 0 : 1100); return () => window.clearTimeout(end); }, [done, busy, still]); // eslint-disable-line react-hooks/exhaustive-deps
  return { shown: from, target, steps, played, active: steps.find(s => s.id === active) ?? null, changing: !!last };
}
/** The reasons that belong to a change: by its question’s number where a reason names one, else those that name none. */
function noteFor(step: Step | null, notes: string[]) {
  if (!step) return [];
  if (notes.length === 1) return notes;
  const about = notes.filter(n => /\binstructions?\b/i.test(n));
  if (step.place.endsWith(':instructions') && about.length) return about;
  notes = notes.filter(n => !about.includes(n));
  const numbers = (text: string) => [...text.matchAll(/\bquestions? (\d+)/gi)].map(m => Number(m[1]));
  const own = notes.filter(n => numbers(n).some(q => step.questions.includes(q)));
  return own.length ? own : notes.filter(n => !numbers(n).length).slice(0, 3);
}

// ------------------------------------------------------------------ following it on the page

const stepElement = (root: HTMLElement | null, id: string) => {
  if (!root || !id) return null;
  return root.querySelector<HTMLElement>('[data-s="now"].ai-live-fresh') ?? root.querySelector<HTMLElement>('[data-s="now"]');
};
function useFollow(scroller: React.RefObject<HTMLDivElement | null>, sheet: React.RefObject<HTMLDivElement | null>, still: boolean, what: string) {
  const [away, setAway] = useState(false), own = useRef(false);
  own.current = away;
  const leave = useCallback(() => { const el = scroller.current; if (el && el.scrollHeight > el.clientHeight + 8) setAway(true); }, [scroller]);
  useEffect(() => {
    if (!what || away) return;
    let frame = 0;
    const tick = () => {
      const el = scroller.current, at = el && (what === 'pen' ? sheet.current?.querySelector<HTMLElement>('.has-pen') : stepElement(sheet.current, what));
      if (el && at && !own.current) {
        const box = el.getBoundingClientRect(), place = at.getBoundingClientRect(), y = (what === 'pen' ? place.bottom : place.top) - box.top;
        const wanted = box.height * (what === 'pen' ? .72 : .4), off = y - wanted;
        const room = off > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
        if (Math.abs(off) > (what === 'pen' && off < 0 ? box.height * .6 : 6) && room > 1) el.scrollTop += still ? off : Math.sign(off) * Math.max(1, Math.abs(off) * .09);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [what, away, still, scroller, sheet]);
  return { away: away && !!what, back: () => setAway(false), bind: { onWheel: leave, onTouchMove: leave, onKeyDown: (e: React.KeyboardEvent) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) leave(); }, onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { const el = scroller.current; if (el && e.clientX > el.getBoundingClientRect().left + el.clientWidth) leave(); } } };
}
/** The soft light that moves down the page while it is read through. */
function useScan(scroller: React.RefObject<HTMLDivElement | null>, sheet: React.RefObject<HTMLDivElement | null>, on: boolean) {
  useEffect(() => {
    const root = sheet.current, light = root?.querySelector<HTMLElement>('.ai-live-scan');
    if (!root || !light || !on) { light?.removeAttribute('data-on'); return; }
    let at = -1, timer = 0;
    const step = () => {
      const blocks = Array.from(root.querySelectorAll<HTMLElement>('.ai-live-parthead, .task-instr, .ai-live-body [data-bk]')).filter(el => el.offsetHeight > 0 && !el.parentElement?.closest('[data-bk]'));
      if (!blocks.length) { timer = window.setTimeout(step, 400); return; }
      at = (at + 1) % blocks.length;
      const el = blocks[at], box = root.getBoundingClientRect(), place = el.getBoundingClientRect();
      light.style.transform = `translateY(${place.top - box.top - 4}px)`; light.style.height = place.height + 8 + 'px';
      light.setAttribute('data-on', '');
      const view = scroller.current;
      if (view && view.dataset.away === undefined) { const v = view.getBoundingClientRect(); if (place.bottom > v.bottom - 40 || place.top < v.top + 8) view.scrollTo({ top: view.scrollTop + place.top - v.top - v.height * .3, behavior: 'smooth' }); }
      // Longer lines take longer to read.
      timer = window.setTimeout(step, Math.max(650, Math.min(2600, 420 + (el.textContent?.length ?? 0) * 7)));
    };
    timer = window.setTimeout(step, 250);
    return () => { window.clearTimeout(timer); light.removeAttribute('data-on'); };
  }, [on, scroller, sheet]);
}
/** Where the reason stands: at the side, level with the change it belongs to. */
function useCallout(box: React.RefObject<HTMLDivElement | null>, scroller: React.RefObject<HTMLDivElement | null>, id: string, on: boolean) {
  const [place, setPlace] = useState<{ top: number; path: string } | null>(null);
  useLayoutEffect(() => {
    if (!on || !id) { setPlace(null); return; }
    let frame = 0, last = '';
    const tick = () => {
      const root = box.current, view = scroller.current, side = root?.querySelector<HTMLElement>('.ai-live-side'), el = stepElement(root, id);
      if (root && view && side && el) {
        const b = root.getBoundingClientRect(), s = side.getBoundingClientRect(), v = view.getBoundingClientRect(), rects = el.getClientRects(), r = rects[0] ?? el.getBoundingClientRect();
        const card = root.querySelector<HTMLElement>('.ai-live-callout'), height = card?.offsetHeight ?? 64, first = root.querySelector<HTMLElement>('.ai-steps-list')?.getBoundingClientRect().bottom ?? s.top;
        const y = r.top + r.height / 2 - b.top, top = Math.max(first - b.top + 16, Math.min(y - 24, b.height - height - 8));
        const line = el.closest('[data-bk], .task-instr, .ai-live-parthead')?.getBoundingClientRect() ?? r, x = Math.min(line.right, v.right - 24) - b.left + 6, end = s.left - b.left + 8, level = top + 24;
        const beside = s.left >= v.right - 2 && y > 0 && y < b.height;
        const path = beside ? `M ${x.toFixed(0)} ${y.toFixed(0)} C ${((x + end) / 2).toFixed(0)} ${y.toFixed(0)}, ${((x + end) / 2).toFixed(0)} ${level.toFixed(0)}, ${end.toFixed(0)} ${level.toFixed(0)}` : '';
        const now = `${top.toFixed(0)}|${path}`;
        if (now !== last) { last = now; setPlace(beside ? { top, path } : null); }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [on, id, box, scroller]);
  return place;
}
