import './pausePoints.css';
import { useEffect, useRef, useState } from 'react';
import type { PausePoint } from '../lib/archive';
import type { Responses } from '../lib/questions';
import { tr } from '../lib/terms';
import type { Engine } from './Player';

// Pause points in a lesson: the player stops at each one, once, and a card asks the question. Only the player in a
// task does this; the page a printed QR code opens plays straight through.

/** What the task gives its players: the answers so far, and how to keep one. Without onAnswer, none can be written. */
export type PauseUse = { answers?: Responses; onAnswer?: (id: string, text: string) => void; locked?: (id: string) => boolean };
export const pauseAnswerId = (mediaId: string, p: PausePoint) => `pause_${mediaId}_${p.id}`;

export function usePausePoints(e: Engine, mediaId: string, on: boolean, follows: boolean) {
  const points = on ? e.m?.pauses ?? NONE : NONE;
  const [open, setOpen] = useState<PausePoint | null>(null);
  const passed = useRef(new Set<string>());
  const last = useRef<{ t: number; at: number } | null>(null); // where it was at the last look, and when
  useEffect(() => { passed.current = new Set(); last.current = null; setOpen(null); }, [mediaId, on]);
  useEffect(() => {
    last.current = null;
    if (e.playing) setOpen(null);
  }, [e.playing]);
  useEffect(() => {
    if (!e.playing || !points.length) return;
    const now = performance.now(), was = last.current ?? { t: e.time - 0.001, at: now };
    last.current = { t: e.time, at: now };
    // Moved by hand: what was jumped over doesn’t stop it.
    if (e.time < was.t || e.time - was.t > ((now - was.at) / 1000) * e.rate + 0.4) return;
    const hit = points.find((p) => p.t > was.t && p.t <= e.time && !passed.current.has(p.id));
    if (!hit) return;
    passed.current.add(hit.id);
    e.pause();
    e.seek(hit.t);
    setOpen(hit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.time, e.playing, points]);
  // The teacher plays it for everyone: a learner’s player that was a moment behind shows the same card.
  useEffect(() => {
    if (!follows || !points.length) return;
    const h = (ev: Event) => {
      const v = (ev as CustomEvent).detail as { k: string; media?: string; t?: number; playing?: boolean };
      if (v.k !== 'media' || v.media !== mediaId || v.playing) return;
      const p = points.find((x) => Math.abs(x.t - (v.t ?? -9)) < 0.05);
      if (p) passed.current.add(p.id), setOpen(p);
    };
    window.addEventListener('ll:live-play', h);
    return () => window.removeEventListener('ll:live-play', h);
  }, [follows, points, mediaId]);
  const playOn = () => {
    setOpen(null);
    if (!e.playing && !(e.duration && e.time >= e.duration - 0.05)) e.play(); // one at the very end has nothing after it
  };
  return { points, open, show: (p: PausePoint) => { passed.current.add(p.id); if (e.playing) e.pause(); setOpen(p); }, playOn };
}
const NONE: PausePoint[] = [];

export function PauseTicks({ points, duration, open, onShow }: { points: PausePoint[]; duration: number; open: PausePoint | null; onShow: (p: PausePoint) => void }) {
  if (!duration) return null;
  return <>{points.map((p, i) => <button key={p.id} type="button" className={'pp-tick' + (open?.id === p.id ? ' on' : '')} style={{ left: `${Math.min(100, (p.t / duration) * 100)}%` }} aria-label={`Question ${i + 1}`} data-tip={`Question ${i + 1}`} onClick={() => onShow(p)} />)}</>;
}

// Only phrasing elements, so it can sit in a line of text with an inline player.
export function PauseCard({ points, open, mediaId, use, teacher, waiting, blocked, onPlayOn }: { points: PausePoint[]; open: PausePoint | null; mediaId: string; use: PauseUse; teacher: boolean; waiting: boolean; blocked: boolean; onPlayOn: () => void }) {
  const [left, setLeft] = useState(0);
  const go = useRef(onPlayOn);
  go.current = onPlayOn;
  const id = open ? pauseAnswerId(mediaId, open) : '', wrote = open ? String(use.answers?.[id] ?? '') : '';
  const canWrite = !!open?.answer && !teacher && !!use.onAnswer && !use.locked?.(id);
  const [writing, setWriting] = useState(false);
  const held = waiting || blocked || writing;
  useEffect(() => { setLeft(open?.wait ?? 0); setWriting(false); }, [open]);
  useEffect(() => {
    if (!open || !left || held) return;
    const t = window.setTimeout(() => (left > 1 ? setLeft(left - 1) : go.current()), 1000);
    return () => window.clearTimeout(t);
  }, [open, left, held]);
  // It opens under the player, which on a phone can be below the screen: bring all of it, with its button, into view.
  const card = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (open) card.current?.scrollIntoView({ block: 'nearest' }); }, [open]);
  const answers = points.filter((p) => p.id !== open?.id && String(use.answers?.[pauseAnswerId(mediaId, p)] ?? '').trim());
  const n = open ? points.indexOf(open) + 1 : 0;
  return (
    <>
      {open && (
        <span ref={card} className="pp-card" role="group" aria-label={`Stop and think, question ${n}`}>
          <span role="status" className="pp-ask">
            <b>Stop and think · Question {n}</b>
            {open.ask && <span className="pp-q">{open.ask}</span>}
          </span>
          {canWrite ? (
            <label className="pp-write"><span>Write your answer, then press Play on.</span>
              <input type="text" value={wrote} maxLength={300} autoComplete="off" onFocus={() => setWriting(true)} onChange={(e) => use.onAnswer!(id, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !waiting && !blocked) e.preventDefault(), onPlayOn(); }} />
            </label>
          ) : wrote && !teacher ? <span className="pp-wrote">{wrote}</span> : null}
          <span className="pp-acts">
            {waiting ? <span className="mp-note">{tr('Your teacher will continue the recording.')}</span> : <button type="button" className="btn primary" disabled={blocked} onClick={onPlayOn}>Play on</button>}
            {left > 0 && !held && <span className="mp-note" aria-hidden="true">Playing in {left}…</span>}
          </span>
        </span>
      )}
      {answers.length > 0 && (
        <span className="pp-answers">
          {answers.map((p) => <span key={p.id}><b>Question {points.indexOf(p) + 1}{p.ask ? ` · ${p.ask}` : ''}</b><span>{String(use.answers![pauseAnswerId(mediaId, p)])}</span></span>)}
        </span>
      )}
    </>
  );
}
