import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../../components/TaskRenderer';
import { AiMark } from '../../components/AiMark';
import { UiIcon } from '../../components/UiIcon';
import { splitKey } from '../../lib/questions';
import { useAiUses } from '../week';
import { usePhone } from '../../lib/useMedia';
import { quietFocus } from '../../lib/quietFocus';
import { untouchedTitle } from '../../lib/taskName';
import { compareContent, compareText, withArrivals, type Runs } from '../live/compare';
import { useReducedMotion } from '../live/motion';
import type { LiveStage } from '../live/run';
import { fullContent, newAnswers, shownAnswers, withNewAnswers, withoutTail, type TaskPage } from './pages';
import { changed, type Proposal } from './proposal';
import '../live/live.css';
import './inPlace.css';

// The task while AI works on it: the same page in the same place, read line by line, written as it comes, then with every
// change marked. Under it, where the line of buttons was, the teacher keeps it, asks for something else or puts it back.

const EVERY = Object.assign(new Set<string>(), { has: () => true }) as ReadonlySet<string>;
const WORDS: Record<LiveStage, string> = { read: 'Reading your task', plan: 'Thinking it through', write: 'Writing', check: 'Reading it through', change: 'Making a change', again: 'Reading it once more', pictures: 'Adding pictures', done: 'Almost ready' };

export function InPlace({ proposal, classId, n }: { proposal: Proposal; classId?: string; /** The task's number, for a screen reader. */ n?: number }) {
  const { work, live } = proposal, still = useReducedMotion(), phone = usePhone();
  const s = useSyncExternalStore(proposal.subscribe, proposal.get), run = useSyncExternalStore(live.subscribe, live.getSnapshot);
  const root = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  const working = s.phase === 'work', part = working ? run.page?.parts[0] : undefined;
  const page: TaskPage = part?.content || part?.title || part?.instructions ? { title: part.title || (work.whole ? '' : s.to.title), instructions: part.instructions ?? '', content: part.content ?? { type: 'doc', content: [] }, key: part.key ?? s.to.key } : s.to;
  const writing = working && !!part && !['read', 'plan', 'check', 'again'].includes(run.stage ?? 'read'), reading = working && !writing;
  // What the teacher had is not new: only what is added to it arrives.
  const known = work.whole ? undefined : s.to, marked = !working && !work.whole && !!s.proposed, same = !!s.proposed && !changed(s);
  useScan(root, sheet, reading && !still && s.round < 2 && !work.whole);
  useFollow(root, writing && !still);
  // The first change is on the screen when the work is done, and the keyboard is where the choice is.
  const ready = s.phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    const first = sheet.current?.querySelector<HTMLElement>('.ai-live-fresh, .ai-live-old');
    if (first && !work.whole) first.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    if (!document.activeElement || document.activeElement === document.body || root.current?.contains(document.activeElement)) quietFocus(bar.current?.querySelector<HTMLElement>('[data-first]'));
  }, [ready, s.round]); // eslint-disable-line react-hooks/exhaustive-deps

  const stage = run.stage ?? 'read', now = work.words?.[stage] ?? WORDS[stage], note = run.notes.at(-1)?.text;
  const title = page.title && !(working && untouchedTitle(page.title)) ? page.title : '';
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && working) { e.preventDefault(); live.stop(); } };
  return <div className="in-place" ref={root} role="region" aria-label={n ? `Task ${n}: ${work.doing.replace('…', '')}` : work.doing.replace('…', '')} data-phase={s.phase} data-writing={writing || undefined} onKeyDown={onKey}>
    <div className="in-place__scroll">
      <div className="in-place__page ai-live" ref={sheet} {...(working ? { inert: '' } : {})} aria-busy={working}>
        {work.tag && <p className="in-place__tag">{work.tag}</p>}
        {(title || page.instructions || marked) && <div className="in-place__head">
        {(title || marked && s.from.title) && <h2 className="task-title in-place__title"><Line from={marked ? s.from.title : undefined} text={title} known={known?.title} arrive={writing && !still} blank={untouchedTitle(s.from.title)} /></h2>}
        {(page.instructions || marked && s.from.instructions) && <p className="task-instr in-place__instr"><Line from={marked ? s.from.instructions : undefined} text={page.instructions} known={known?.instructions} arrive={writing && !still} pen={writing && !page.content?.content?.length} /></p>}
        </div>}
        <Body from={marked ? s.from : undefined} page={page} known={known} arrive={writing && !still} classId={classId} answers={!(working && work.whole && !part?.key)} />
        {working && !part && work.whole && <p className="in-place__waiting"><span className="ai-live-new has-pen" aria-hidden="true" /></p>}
        <span className="ai-live-scan" aria-hidden="true" />
      </div>
      {ready && (!!s.proposed?.fixes?.length || !!s.proposed?.remarks?.length || !!s.proposed?.says?.length) && <Found proposal={proposal} phone={phone} />}
    </div>
    <div className="in-place__bar" ref={bar}>
      {working ? <>
        <p className="in-place__now" role="status"><AiMark active size={18} /><span key={now}>{run.stage ? now + '…' : work.doing}</span>{note && !phone && <small key={note}>{note}</small>}</p>
        <button type="button" className="btn small-btn" onClick={live.canStop ? live.stop : proposal.close} data-first>Stop</button>
      </> : s.phase === 'failed' ? <>
        <p className="in-place__said" role="alert">{s.error}</p>
        <button type="button" className="btn small-btn" onClick={proposal.close}>Back to the task</button>
        <button type="button" className="btn small-btn primary" onClick={() => void proposal.again()} data-first>Try again</button>
      </> : <Decide proposal={proposal} same={same} busy={s.phase === 'putting'} />}
    </div>
  </div>;
}

function Decide({ proposal, same, busy }: { proposal: Proposal; same: boolean; busy: boolean }) {
  const { work } = proposal, s = useSyncExternalStore(proposal.subscribe, proposal.get), id = useId();
  const [ask, setAsk] = useState(''), week = useAiUses([work.uses]);
  const fixes = s.proposed?.fixes?.length ?? 0, kept = fixes - s.left.size, notes = s.proposed?.remarks?.length ?? 0;
  const send = () => { const text = ask.trim(); if (text && !busy && !week.stop) { setAsk(''); void proposal.make(text); } };
  const says = same ? (fixes ? 'Every correction is left out.' : notes ? `${notes === 1 ? 'One note' : `${notes} notes`} for you, and nothing to correct.` : work.nothing) : fixes ? `${kept} ${kept === 1 ? 'correction' : 'corrections'}${notes ? ` and ${notes} ${notes === 1 ? 'note' : 'notes'}` : ''}.` : work.done;
  const nothing = same && !fixes && !notes;
  return <>
    <div className="in-place__ask">
      <p className={s.error ? 'in-place__said' : 'in-place__done'} role={s.error ? 'alert' : 'status'}>{s.error || says}</p>
      {!nothing && <div className="in-place__box">
        <label className="sr-only" htmlFor={id}>What should change?</label>
        <input id={id} value={ask} maxLength={1200} placeholder="What should change?" disabled={busy || !!week.stop} autoComplete="off" enterKeyHint="send" aria-describedby={week.stop ? id + 'u' : undefined} data-tip={week.stop ? week.words : undefined}
          onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
        <button type="button" className="in-place__send" aria-label="Change this draft" data-tip="Change this draft" disabled={!ask.trim() || busy} onMouseDown={(e) => e.preventDefault()} onClick={send}><UiIcon name="send" size={16} /></button>
        {week.stop && <span id={id + 'u'} hidden>{week.words}</span>}
      </div>}
    </div>
    <div className="in-place__acts">
      {same ? <button type="button" className={'btn small-btn' + (nothing ? ' primary' : '')} disabled={busy} onClick={proposal.close} data-first>Back to the task</button> : <>
        <button type="button" className="btn small-btn" disabled={busy} onClick={proposal.close}>{work.leave}</button>
        <button type="button" className="btn small-btn primary" disabled={busy} onClick={() => void proposal.keep()} data-first>{busy ? 'One moment…' : work.keep}</button>
      </>}
    </div>
  </>;
}

/** Under the task: each correction with its box, and what a colleague would say, with a way to have it put right. */
function Found({ proposal, phone }: { proposal: Proposal; phone: boolean }) {
  const s = useSyncExternalStore(proposal.subscribe, proposal.get), { fixes = [], remarks = [], says = [] } = s.proposed ?? {};
  return <div className="in-place__found" data-phone={phone || undefined}>
    {fixes.length > 0 && <section aria-label="Corrections"><h3>Corrections</h3>
      <ul className="in-place__fixes">{fixes.map((f, i) => <li key={i}><label><input type="checkbox" checked={!s.left.has(i)} onChange={() => proposal.toggle(i)} /><span><del>{f.find}</del> {f.put ? <ins>{f.put}</ins> : <i>taken out</i>}<small>{f.why}</small></span></label></li>)}</ul></section>}
    {remarks.length > 0 && <section aria-label="Notes from the check"><h3>Worth another look</h3>
      <ul className="in-place__notes">{remarks.map((r, i) => <li key={r.note}><p>{r.note}</p>{r.change && <button type="button" className="btn small-btn" onClick={() => void proposal.make(r.change, i)}>Put this right</button>}</li>)}</ul></section>}
    {says.length > 0 && <ul className="in-place__notes">{says.map((x) => <li key={x}><p>{x}</p></li>)}</ul>}
  </div>;
}

function Body({ from, known, page, arrive, classId, answers }: { from?: TaskPage; known?: TaskPage; page: TaskPage; arrive: boolean; classId?: string; answers: boolean }) {
  const runs = useRef<Runs>(new Map()), seen = useRef(false);
  const apart = useMemo(() => splitKey(fullContent(page), true), [page.content, page.key, page.activities]); // eslint-disable-line react-hooks/exhaustive-deps
  const compared = useMemo(() => {
    if (!from) return null;
    const c = compareContent(withoutTail(splitKey(fullContent(from), true).content), withoutTail(apart.content), EVERY);
    return c.steps.length ? c : { ...c, content: withNewAnswers(apart.content, newAnswers(from, { ...page, key: apart.key })) };
  }, [from, apart, page]);
  if (arrive && !seen.current) { seen.current = true; if (known) withArrivals(splitKey(fullContent(known), true).content, runs.current, -1e6, false); }
  if (!arrive) { seen.current = false; runs.current = new Map(); }
  const content = compared?.content ?? (arrive ? withArrivals(apart.content, runs.current, performance.now(), true) : apart.content);
  if (!content?.content?.length) return null;
  return <div className="ai-live-body"><TaskRenderer content={content} responses={{}} disabled teacher={answers} revealed={answers ? shownAnswers(apart.key) : undefined} reviewAllParts numberAs={compared && Object.keys(compared.numberAs).length ? compared.numberAs : undefined} classId={classId} /></div>;
}

function Line({ from, known, text, arrive, pen, blank }: { from?: string; known?: string; text: string; arrive: boolean; pen?: boolean; blank?: boolean }) {
  const runs = useRef<Runs>(new Map()), seen = useRef(false);
  if (!arrive) { seen.current = false; runs.current = new Map(); }
  else if (!seen.current) { seen.current = true; if (known) withArrivals({ type: 'doc', content: [{ type: 'text', text: known }] }, runs.current, -1e6, false); }
  const nodes: JSONContent[] | undefined = from !== undefined && from !== text ? compareText(blank ? '' : from, text, EVERY, '').content.content?.[0]?.content
    : arrive ? withArrivals({ type: 'doc', content: text ? [{ type: 'text', text }] : [] }, runs.current, performance.now(), !!pen)?.content : text ? [{ type: 'text', text }] : [];
  const draw = (x: JSONContent, i: number) => {
    if (x.type === 'aiLive') return <span key={i}>{x.content?.map(draw)}</span>;
    const a = x.marks?.find((m) => m.type === 'aiLive')?.attrs, Tag = a?.k === 'old' ? 'del' : a?.k === 'fresh' ? 'ins' : 'span';
    return <Tag key={i} className={a ? 'ai-live-' + a.k + (a.pen ? ' has-pen' : '') + (a.gap ? ' is-gap' : '') : undefined} data-s={a?.s}>{x.text}</Tag>;
  };
  return <>{nodes?.map(draw)}</>;
}

/** A soft light that rests on each line in turn while the task is read. */
function useScan(root: React.RefObject<HTMLDivElement | null>, sheet: React.RefObject<HTMLDivElement | null>, on: boolean) {
  useEffect(() => {
    const page = sheet.current, light = page?.querySelector<HTMLElement>('.ai-live-scan');
    if (!page || !light || !on) { light?.removeAttribute('data-on'); return; }
    let at = -1, timer = 0;
    const step = () => {
      const lines = [...page.querySelectorAll<HTMLElement>('.in-place__title, .in-place__instr, .ai-live-body [data-bk], .ai-live-body li')].filter((el) => el.offsetHeight > 0 && !el.querySelector('li') && !(el.matches('[data-bk]') && el.closest('li')));
      if (lines.length) {
        at = (at + 1) % lines.length;
        const box = page.getBoundingClientRect(), place = lines[at].getBoundingClientRect(), view = root.current?.querySelector('.in-place__scroll')?.getBoundingClientRect();
        // Only what is on the screen is read here: the page never moves under the teacher.
        if (view && place.top > view.bottom - 8) { at = -1; timer = window.setTimeout(step, 60); return; }
        const zoom = box.width / (page.offsetWidth || box.width);
        light.style.transform = `translateY(${(place.top - box.top) / zoom - 4}px)`; light.style.height = place.height / zoom + 8 + 'px'; light.setAttribute('data-on', '');
      }
      timer = window.setTimeout(step, Math.max(360, Math.min(1100, 260 + (lines[at]?.textContent?.length ?? 0) * 4)));
    };
    step();
    return () => { window.clearTimeout(timer); light.removeAttribute('data-on'); };
  }, [on, root, sheet]);
}
/** The words being written stay on the screen, unless the teacher has scrolled away. */
function useFollow(root: React.RefObject<HTMLDivElement | null>, on: boolean) {
  useEffect(() => {
    const view = root.current?.querySelector<HTMLElement>('.in-place__scroll');
    if (!view || !on) return;
    let frame = 0, away = false;
    const scroller = () => { let el: HTMLElement | null = view; while (el && !(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el = el.parentElement; return el ?? document.scrollingElement as HTMLElement | null; };
    const leave = () => { away = true; };
    const tick = () => {
      const pen = view.querySelector<HTMLElement>('.has-pen'), el = pen && !away ? scroller() : null;
      if (pen && el) {
        const bar = root.current!.querySelector('.in-place__bar')?.getBoundingClientRect(), off = pen.getBoundingClientRect().bottom - ((bar?.top ?? innerHeight) - 56);
        if (off > 2) el.scrollTop += Math.max(1, off * .12);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    for (const type of ['wheel', 'touchmove'] as const) view.addEventListener(type, leave, { passive: true });
    return () => { cancelAnimationFrame(frame); for (const type of ['wheel', 'touchmove'] as const) view.removeEventListener(type, leave); };
  }, [on, root]);
}
