import './caught.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { JSONContent } from '@tiptap/react';
import { missedParts, partAt, recordingsIn, type Missed } from '../lib/caughtParts';
import { inside, within, type Span } from '../lib/recordingPart';
import { tr } from '../lib/terms';
import { fmtTime } from '../lib/sound';
import type { Sentence } from '../lib/sentenceTimes';
import { momentsOf, nowTold, useCaughtBy, useClassCaught, useSentences, wasTold, type Caught, type Moment } from './caught';
import type { Engine } from './engine';
import { nameHere, useHere } from './soundReady';
import { PlayIcon, SLOWER } from './SlimRow';
import { playFrom, soundsOf } from './sounds';

// “I didn’t catch that”, on the page: the learner’s button and its dots on the wave, what they hear again when their
// answers are in, and what the teacher sees in class and beside the answers.

const CatchIcon = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7.5 9a4.8 4.8 0 1 1 8.2 3.4c-1.5 1.5-1.9 2.3-1.9 3.6a2.9 2.9 0 0 1-5.4 1.5" /><path d="M10 9.2a2.3 2.3 0 0 1 4.1-1.4" /><path d="m3.5 3.5 17 17" /></svg>;
export type Catch = { marks: Caught; now: () => number };
/** In place of “Say that again” where the recording can’t go back. The sound goes on. */
export function CatchButton({ marks, now }: Catch) {
  const [done, setDone] = useState(0);
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => setDone(0), 1600); return () => window.clearTimeout(t); }, [done]);
  return (<>
    <button type="button" className="mp-catch" data-done={done ? '' : undefined} data-tip={tr('Your teacher will see what you mark')} onClick={() => { marks.mark(now()); nowTold(); setDone((n) => n + 1); }}>
      {done ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg> : <CatchIcon />}
      <span className="mp-catch-t">{done ? 'Marked' : 'I didn’t catch that'}</span>
    </button>
    <span className="sr-only" role="status">{done ? 'Marked' : ''}</span>
  </>);
}
/** Said until the first mark. */
export function CatchNote({ marks }: { marks: Caught }) {
  useSyncExternalStore(marks.subscribe, marks.state);
  return wasTold() || marks.list.length ? null : <span className="mp-note mp-catch-note">{tr('Press “I didn’t catch that” when you miss something. Your teacher will see what you mark.')}</span>;
}
export function CaughtDots({ marks, part, from, duration }: { marks: Caught; part?: Span; from: number; duration: number }) {
  const list = useSyncExternalStore(marks.subscribe, marks.state);
  return duration ? <>{list.filter((x) => within(x.t, part)).map((x) => <i key={x.key} className="mp-dot" style={{ left: `${Math.min(100, Math.max(0, (x.t - from) / duration) * 100)}%` }} />)}</> : null;
}

/** The learner’s answers are in: each moment again, slower, then with the words. */
export function CaughtReview({ marks, e, part, sentences }: { marks: Caught; e: Engine; part?: Span; sentences: Sentence[] }) {
  const list = useSyncExternalStore(marks.subscribe, marks.state).filter((x) => within(x.t, part));
  if (!list.length || !e.sound) return null;
  return (
    <div className="cau" role="group" aria-label="What you marked">
      <p className="cau-head">You marked {list.length} {list.length === 1 ? 'moment' : 'moments'}</p>
      {list.map((x) => <Again key={x.key} x={x} e={e} sentences={sentences} onGot={() => { if (e.sound!.apart) e.pause(); marks.clear(x.key); }} />)}
    </div>
  );
}
function Again({ x, e, sentences, onGot }: { x: Moment; e: Engine; sentences: Sentence[]; onGot: () => void }) {
  const long = e.duration || e.m?.duration || Infinity, heard0 = partAt(sentences, x.t, long), part = { ...heard0, ...inside(heard0, e.to ? { a: e.from, b: e.to } : null) }, [on, setOn] = useState(0), [heard, setHeard] = useState(false), [words, setWords] = useState(false);
  const apart = !!e.sound?.apart && (e.playing || !!e.starting);
  useEffect(() => { if (!apart) setOn(0); }, [apart]);
  const go = (rate: number) => { if (on === rate && apart) return e.pause(); e.sound!.playApart(part.a, part.b, rate); setOn(rate); setHeard(true); };
  const at = fmtTime(part.a);
  return (
    <div className="cau-row">
      <button type="button" className="mp-play" onClick={() => go(1)} aria-label={`${on === 1 ? 'Stop' : 'Play'} the part at ${at}`}><i><PlayIcon playing={on === 1} size={16} /></i></button>
      <span className="cau-at">{at}</span>
      <button type="button" className="cau-b" aria-pressed={on === SLOWER} onClick={() => go(SLOWER)}>Slower</button>
      {part.text && <button type="button" className="cau-b" aria-expanded={words} disabled={!heard} data-tip={heard ? undefined : 'Listen first'} onClick={() => setWords(!words)}>Words</button>}
      <button type="button" className="cau-b cau-got" onClick={onGot}>Got it</button>
      {words && <span className="cau-words">{part.text}</span>}
    </div>
  );
}

const range = (p: { a: number; b: number }) => `${fmtTime(p.a)}–${fmtTime(p.b)}`;
/** The teacher, in class: the part most learners marked, how many, their names at a press, and a play for everyone. */
export function MissedNow({ classId, taskId, media, part, since, title }: { part?: Span; classId: string; taskId: string; media: string; since: number; /** More than one recording in the task. */ title?: string }) {
  const docs = useClassCaught(classId, taskId, media), { sentences, long } = useSentences(classId, media), here = useHere(), [k, setK] = useState(0), [open, setOpen] = useState(false);
  const parts = useMemo(() => missedParts(sentences, docs.flatMap((d) => momentsOf(d.m).filter((x) => x.at >= since && within(x.t, part)).map((x) => ({ who: d.uid, t: x.t }))), long), [docs, sentences, long, since, part]);
  const key = useRef(''), p: Missed | undefined = parts[Math.min(k, parts.length - 1)], now = p ? `${p.a}` : '';
  // The names belong to one part: another one starts closed.
  if (key.current !== now) { key.current = now; if (open) setOpen(false); }
  if (!p) return null;
  const all = Math.max(p.who.length, new Set([...(here ?? []).map((x) => x.id ?? ''), ...p.who].filter(Boolean)).size);
  return (
    <div className="cau cau-class" role="group" aria-label={tr('What learners didn’t catch')}>
      <div className="cau-line">
        <span className="cau-said">{title && <b>{title} </b>}{p.text ? `“${p.text}”` : range(p)}</span>
        {parts.length > 1 && <span className="cau-of"><button type="button" className="cau-b" onClick={() => setK((k + 1) % parts.length)} aria-label={`Next part, ${Math.min(k, parts.length - 1) + 1} of ${parts.length}`}>{Math.min(k, parts.length - 1) + 1} of {parts.length}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button></span>}
      </div>
      <div className="cau-line">
        <button type="button" className="cau-n" aria-expanded={open} onClick={() => setOpen(!open)}><b>{p.who.length} of {all}</b> didn’t catch this {p.text ? 'sentence' : 'part'}</button>
        <button type="button" className="btn small-btn" onClick={() => { playFrom(media, p.a, p.b, taskId); }} aria-label={`Play this ${p.text ? 'sentence' : 'part'} again: ${p.text || range(p)}`}>Play again</button>
      </div>
      {open && <p className="cau-names">{p.who.map((u) => nameHere(u) || tr('A learner who has left')).sort((a, b) => a.localeCompare(b)).join(', ')}</p>}
    </div>
  );
}
/** The same in the teacher’s own window, for every recording in the task. */
export function MissedInTask({ classId, taskId, content, since }: { classId: string; taskId: string; content: JSONContent | null; since: number }) {
  const list = useMemo(() => recordingsIn(content).filter((x) => x.caught), [content]);
  return <>{list.map((x) => <MissedNow key={x.media} classId={classId} taskId={taskId} media={x.media} since={since} title={list.length > 1 ? x.title || 'Recording' : undefined} />)}</>;
}

/** Beside one learner’s answers: what they marked. */
export function MarkedBy({ classId, taskId, uid, content }: { classId: string; taskId: string; uid: string; content: JSONContent | null }) {
  const list = useMemo(() => recordingsIn(content), [content]);
  if (!uid) return null;
  return <>{list.map((x) => <One key={x.media} classId={classId} taskId={taskId} uid={uid} media={x.media} title={x.title || 'The recording'} />)}</>;
}
function One({ classId, taskId, uid, media, title }: { classId: string; taskId: string; uid: string; media: string; title: string }) {
  const moments = useCaughtBy(classId, taskId, media, uid), { sentences, long } = useSentences(classId, media);
  if (!moments.length) return null;
  const play = (a: number, b: number) => { const s = soundsOf(media, taskId).find((x) => x.owners) ?? soundsOf(media).find((x) => x.owners); s?.playFrom(a, b); };
  return (
    <div className="cau cau-given" role="group" aria-label={`Didn’t catch in ${title}`}>
      <p className="cau-head">Didn’t catch in {title}</p>
      {moments.map((x) => { const p = partAt(sentences, x.t, long); return (
        <button key={x.key} type="button" className="cau-part" onClick={() => play(p.a, p.b)} aria-label={`Play the part at ${fmtTime(p.a)}${p.text ? `: ${p.text}` : ''}`}><PlayIcon playing={false} size={14} /><span className="cau-at">{fmtTime(p.a)}</span>{p.text && <span className="cau-said">{p.text}</span>}</button>
      ); })}
    </div>
  );
}
