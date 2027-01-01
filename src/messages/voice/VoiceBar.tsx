import './voice.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { showUndo } from '../../components/UndoToast';
import { UiIcon } from '../../components/UiIcon';
import { drafts, flagDrafts, whenKept } from '../../media/draftStore';
import { Wave } from '../../media/Player';
import type { Chat, Msg, Person } from '../../lib/chat';
import { chime } from '../../lib/chat';
import { tell } from '../../lib/ask';
import { whyRefused } from '../../lib/safety';
import { claimSound, releaseSound } from '../../lib/oneSound';
import { fmtTime, peaks } from '../../lib/sound';
import { lessMotion } from '../../lib/motion';
import { wavOf } from '../../../functions/pronunciation/measure.js';
import { SHORTEST, placeOf, useRecording, type Made, type Recorder } from './recorder';
import { askForWords, sendVoice } from './voice';

// The microphone in a chat's writing box, and the bar that stands in the box while a voice note is being made. With a
// finger it can also be held: letting go sends, left throws it away, up leaves it recording. A tap does the same as a press.
// A held note goes five seconds after the finger, so one let go of too soon can be taken back.

const TAP = 450, AWAY = 90, LOCK = 70, UNDO = 5000, AFTER_SEND = 500;
type Hold = { x: number; y: number };

export function useVoiceNote(c: Chat, me: Person, reply: () => Msg['replyTo'], after: () => void) {
  const r = useRecording(c.id, me.key, 'Voice note');
  const [held, setHeld] = useState<Hold | null>(null), handled = useRef(0);
  // A note let go of, and on its way: `go` sends it now, `undo` brings it back to the bar.
  const [leaving, setLeaving] = useState(false), way = useRef<{ go: () => Promise<void>; undo: () => void } | null>(null);
  const flush = async () => { await way.current?.go(); };
  /** Sent without a connection and refused once it was back: it is offered here again. */
  const refused = (take: string, made: Made) => (e: unknown) => {
    console.error(e);
    void drafts.keepTake({ id: take, uid: me.key, where: placeOf(c.id), at: Date.now(), name: 'Voice note', blob: made.blob, duration: made.secs }).then(() => { flagDrafts(true); window.dispatchEvent(new Event('elt:kept-voice')); }).catch(() => {});
    void tell('We couldn’t send your voice note. It’s back in the chat, above the writing box.');
  };
  const send = async () => {
    await flush();
    const done = await r.make();
    if (!done) return;
    const { made, take } = done;
    try {
      const replyTo = reply();
      await askForWords();
      await sendVoice(c, me, made, replyTo ? { replyTo } : {}, refused(take, made));
      chime('out');
      r.sent(take);
      after();
    } catch (e) {
      console.error(e);
      // One line above the bar says why, as for a written message: no window over the note, and Send works again at once.
      const other = c.kind === 'dm' ? c.members.find((k) => k !== me.key) : undefined, why = await whyRefused(e, '', other ? c.names[other].split(' ')[0] : '');
      r.failed(why?.replace('Your message', 'Your voice note'));
    }
  };
  const sendSoon = async () => {
    await flush();
    const done = await r.make();
    if (!done) return;
    await askForWords();
    const { made, take } = done, replyTo = reply(), aside = r.setAside();
    const over = () => { window.clearTimeout(timer); way.current = null; setLeaving(false); };
    const go = async () => {
      over();
      try { await sendVoice(c, me, made, replyTo ? { replyTo } : {}, refused(take, made)); aside.gone(); }
      catch (e) { console.error(e); aside.stay('We couldn’t send your voice note. Check your connection, then open it and send it again.'); }
    };
    const timer = window.setTimeout(() => void go(), UNDO);
    way.current = { go, undo: () => { over(); void aside.back(); } };
    chime('out'); setLeaving(true); after();
  };
  // Leaving the chat, or putting the phone away, sends it at once: it already said so.
  useEffect(() => {
    const away = () => { if (document.visibilityState === 'hidden') void flush(); }, now = () => void flush();
    document.addEventListener('visibilitychange', away); window.addEventListener('pagehide', now);
    return () => { document.removeEventListener('visibilitychange', away); window.removeEventListener('pagehide', now); now(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cancel = async () => { const back = await r.cancel(); if (back) showUndo('Voice note deleted.', back); };
  const now = useRef({ r, sendSoon, cancel });
  now.current = { r, sendSoon, cancel };

  // The microphone comes up where Send was: for a moment after a message goes, a second tap on Send isn't a press on it.
  const quiet = useRef(0), wait = () => { quiet.current = performance.now() + AFTER_SEND; };
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.timeStamp < quiet.current) return void (quiet.current = e.timeStamp + 700); // the click that comes with it too
    if (e.pointerType !== 'touch' || !e.isPrimary || r.state !== 'idle') return;
    const from = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
    handled.current = performance.now();
    setHeld({ x: 0, y: 0 });
    void r.start();
    const over = () => { setHeld(null); handled.current = performance.now(); for (const [k, f] of list) window.removeEventListener(k, f as EventListener); };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== from.id) return;
      const x = Math.min(0, m.clientX - from.x), y = Math.min(0, m.clientY - from.y);
      if (x < -AWAY && -x > -y) { over(); void now.current.cancel(); }
      else if (y < -LOCK && -y > -x) over(); // it goes on by itself
      else setHeld({ x, y });
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== from.id) return;
      over();
      // A tap leaves it recording. So does a finger that went to the browser's question about the microphone.
      if (u.timeStamp - from.t > TAP && now.current.r.state === 'on' && now.current.r.secs >= SHORTEST) void now.current.sendSoon();
    };
    const lost = (u: PointerEvent) => { if (u.pointerId === from.id) over(); };
    const list = [['pointermove', move], ['pointerup', up], ['pointercancel', lost]] as const;
    for (const [k, f] of list) window.addEventListener(k, f as EventListener);
  };
  const press = (e: React.MouseEvent) => { if (e.detail > 1 || e.timeStamp < quiet.current) return; if (performance.now() - handled.current < 700) return; if (r.state === 'idle') void r.start(); };
  // Send comes up where the finger was: the tap that started a note isn't a press on it.
  // (It also stops the click that follows a finger's own press, below, from sending twice or reaching the microphone.)
  const pressSend = (finger = false) => { if (performance.now() - handled.current < 700) return; if (finger) handled.current = performance.now(); void send(); };
  return { ...r, held, leaving, flush, undo: () => way.current?.undo(), send: pressSend, cancel, down, press, wait, open: r.open, busy: r.state !== 'idle' };
}
export type VoiceNoteMaker = ReturnType<typeof useVoiceNote>;

/** Where Send is, while there is nothing to send. */
export const MicButton = ({ v }: { v: VoiceNoteMaker }) => (
  <button type="button" className="chat-send vn-mic" onPointerDown={v.down} onClick={v.press} onContextMenu={(e) => e.preventDefault()} aria-label="Record a voice note" data-tip="Record a voice note"><UiIcon name="mic" size={17} /></button>
);

/** Said above the writing box: what went wrong, and a note that was made here and never sent. */
export function VoiceAbove({ v }: { v: VoiceNoteMaker }) {
  const t = v.kept[0];
  return (
    <>
      {v.error && <span className="error" role="alert">{v.error}</span>}
      {v.leaving && !v.busy && (
        <span className="chat-replying vn-kept" role="status">
          <span><b><UiIcon name="mic" size={13} /> Voice note sent.</b></span>
          <button type="button" className="btn link small" onClick={v.undo}>Undo</button>
        </span>
      )}
      {t && !v.busy && (
        <span className="chat-replying vn-kept is-old">
          <span><b><UiIcon name="mic" size={13} /> You have a voice note you haven’t sent</b><span className="hint"> {whenKept(t.at)}</span></span>
          <button type="button" className="btn link small" onClick={() => void v.open(t)}>Open</button>
          <button type="button" className="btn link small" onClick={() => v.discard(t)}>Delete</button>
        </span>
      )}
    </>
  );
}

/** The levels as they come, newest at the right. */
function LiveLine({ ears }: { ears: Recorder['ears'] }) {
  const at = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const list: number[] = [];
    let n = 0, top = 0;
    const hear = (level: number) => {
      top = Math.max(top, level);
      if (++n % (lessMotion() ? 5 : 2)) return;
      list.push(top); top = 0;
      const c = at.current, w = c?.clientWidth ?? 0, h = c?.clientHeight ?? 0;
      if (!c || !w) return;
      const dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!, many = Math.ceil(w / 4);
      if (list.length > many) list.splice(0, list.length - many);
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      g.scale(dpr, dpr);
      g.fillStyle = getComputedStyle(c).color;
      list.forEach((v, i) => { const x = w - (list.length - i) * 4, tall = Math.max(2, v * h); g.beginPath(); g.roundRect(x, (h - tall) / 2, 2.5, tall, 1.25); g.fill(); });
    };
    ears.add(hear);
    return () => void ears.delete(hear);
  }, [ears]);
  return <canvas ref={at} className="vn-live" aria-hidden="true" />;
}

/** Before it is sent: hear it, and go to any place in it. */
function Listen({ sound, rate }: { sound: Float32Array; rate: number }) {
  const [on, setOn] = useState(false), [time, setTime] = useState(0), el = useRef<HTMLAudioElement | null>(null);
  const wave = useMemo(() => { const p = peaks(sound, 160), top = Math.max(0.05, ...p); return p.map((x) => x / top); }, [sound]), secs = sound.length / rate;
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([wavOf(sound, rate)], { type: 'audio/wav' })), a = new Audio(url);
    let frame = 0;
    const tick = () => { setTime(a.currentTime); frame = requestAnimationFrame(tick); };
    a.onplay = () => { claimSound(a, () => a.pause()); setOn(true); frame = requestAnimationFrame(tick); };
    a.onpause = () => { releaseSound(a); cancelAnimationFrame(frame); setOn(false); };
    a.onended = () => { a.currentTime = 0; setTime(0); };
    el.current = a; setTime(0);
    return () => { a.pause(); cancelAnimationFrame(frame); releaseSound(a); URL.revokeObjectURL(url); };
  }, [sound, rate]);
  return (
    <>
      <button type="button" className="icon-btn" onClick={() => (on ? el.current?.pause() : void el.current?.play().catch(() => {}))} aria-label={on ? 'Pause' : 'Listen'} data-tip={on ? 'Pause' : 'Listen'}><UiIcon name={on ? 'pause' : 'play'} size={18} /></button>
      <span className="vn-wave"><Wave wave={wave} duration={secs} time={time} height={26} onSeek={(t) => { if (el.current) el.current.currentTime = t; setTime(t); }} /></span>
      <span className="vn-time">{fmtTime(on || time ? time : secs)}</span>
    </>
  );
}

export function VoiceBar({ v }: { v: VoiceNoteMaker }) {
  const bar = useRef<HTMLDivElement>(null), held = !!v.held, off = v.held?.x ?? 0;
  // The keyboard is here now, not in the writing box behind it. Not on Send: a key still held would press it.
  useEffect(() => { bar.current?.focus({ preventScroll: true }); }, []);
  const on = v.state === 'on', paused = v.state === 'paused';
  return (
    <div ref={bar} className={'vn-bar' + (held ? ' held' : '')} tabIndex={-1} role="group" aria-label="Your voice note" onKeyDown={(e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); void v.cancel(); }}>
      {held ? <span className={'vn-drop' + (off < -AWAY / 2 ? ' near' : '')} aria-hidden="true"><UiIcon name="trash" size={18} /></span>
        : <button type="button" className="icon-btn vn-bin" onClick={() => void v.cancel()} disabled={v.state === 'working'} aria-label="Delete this voice note" data-tip="Delete (Esc)"><UiIcon name="trash" size={18} /></button>}
      {paused && v.sound ? <Listen sound={v.sound} rate={v.rate} /> : (
        <>
          <i className={'vn-dot' + (on ? ' on' : '')} aria-hidden="true" />
          <span className="vn-time">{fmtTime(v.secs)}</span>
          {held ? <span className="vn-slide" style={{ transform: `translateX(${off / 2}px)`, opacity: 1 + off / (AWAY * 1.4) }}><UiIcon name="prev" size={14} /> Slide to cancel</span>
            : v.state === 'asking' ? <span className="vn-say">Allow the microphone…</span> : v.state === 'working' ? <span className="vn-say">One moment…</span> : <LiveLine ears={v.ears} />}
          {v.left > 0 && !held && <span className="vn-left">{v.left} seconds left</span>}
        </>
      )}
      {on && !held && <button type="button" className="icon-btn" onClick={() => void v.pause()} aria-label="Pause" data-tip="Pause"><UiIcon name="pause" size={18} /></button>}
      {paused && !v.full && <button type="button" className="icon-btn vn-more" onClick={() => { bar.current?.focus(); void v.start(); }} aria-label="Carry on recording" data-tip="Carry on recording"><UiIcon name="mic" size={18} /></button>}
      {held ? (
        <>
          <span className="vn-lock" style={{ transform: `translateY(${(v.held?.y ?? 0) / 3}px)` }} aria-hidden="true"><UiIcon name="lock" size={16} /><UiIcon name="prev" size={14} /></span>
          <span className="vn-thumb" style={{ transform: `translate(${off}px, ${v.held?.y ?? 0}px)` }} aria-hidden="true"><UiIcon name="mic" size={22} /></span>
        </>
      ) : <button type="button" className="chat-send" disabled={!on && !paused} /* Right after a finger was held, the browser now and then makes no click of a tap: the finger itself counts. */ onPointerUp={(e) => { if (e.pointerType === 'touch') v.send(true); }} onClick={() => v.send()} aria-label="Send" data-tip="Send"><UiIcon name="send" size={17} /></button>}
      {/* The time isn't read out as it runs, only what changes. */}
      <span className="vn-sr" role="status">{on ? 'Recording' : paused ? 'Paused' : ''}{v.left > 0 && v.left % 10 === 0 ? `. ${v.left} seconds left` : ''}</span>
      {v.note && <span className="vn-note">{v.note}</span>}
    </div>
  );
}
