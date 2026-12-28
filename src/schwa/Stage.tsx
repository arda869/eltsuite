import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBackCloses } from '../lib/touch';
import { createPortal } from 'react-dom';
import { doc, updateDoc } from 'firebase/firestore';
import { PhoneSheet } from '../components/phone';
import { usePhone } from '../lib/useMedia';
import { answerOf, type Answer } from '../../functions/schwa/answers.js';
import { placeNow } from '../lib/shortcuts';
import { startersFor } from './starters';
import { WinCloseIcon } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { db } from '../lib/firebase';
import { lessMotion } from '../lib/motion';
import { Schwa, type Moving, type SchwaState } from './engine.js';
import { follow } from './gaze';
import { takePose } from './live';
import { askServer } from './ask';
import { STAYS } from './limits';
import { match } from './match';
import { useGiveWay } from './giveWay';
import { needsWide, onPhone, PHONE_SHOWS } from './phone';
import { rest, setSchwa, useSchwa, type About } from './store';
import { TIPS, type TipId } from './tips';
import { Tour } from './Tour';
import { learned, saidToday, turnDown, wantsIt } from './watch';

// Schwa awake: the line in the bar, its window and Show me. Loaded when it is first needed, gone when it rests.

/** The moving Schwa, standing at the bottom of its box. `wants`: the buttons it waits for, for its eyes. */
export function Figure({ size, state, wide = size, wants }: { size: number; state: SchwaState; wide?: number; wants?: () => Element[] }) {
  const box = useRef<HTMLSpanElement>(null), me = useRef<Moving>(), ask = useRef(wants), awake = useRef(false);
  ask.current = wants;
  useEffect(() => {
    // Woken in the bar a moment ago: it goes on from how it stood there.
    const less = lessMotion(box.current), pose = takePose();
    awake.current = !!pose && pose.lidL[0] < 0.5;
    const s = (me.current = Schwa(box.current!, { x: wide / 2 + 2, y: size * 1.04, size, state: 'dormant', less, pose: less ? undefined : pose }));
    const eyes = follow(s, () => ask.current?.() ?? [], { less });
    return () => { eyes.stop(); s.end(); };
  }, [size, wide]);
  useEffect(() => { me.current?.to(state === 'wake' && awake.current ? 'happy' : state); awake.current = false; }, [state]);
  return <span ref={box} className="sw-fig" style={{ width: wide, height: size * 1.08 }} aria-hidden="true" />;
}

export default function Stage({ uid }: { uid: string }) {
  const { now, spot } = useSchwa();
  const [says, setSays] = useState('');
  // Read out politely, once it is there to be read.
  useEffect(() => { const t = window.setTimeout(() => setSays(now.mode === 'tip' ? `Schwa: ${TIPS[now.id].say} Show me and Not now are beside Schwa in the top bar.` : ''), 60); return () => window.clearTimeout(t); }, [now]);
  return <>
    <div className="sr-only" role="status">{says}</div>
    {now.mode === 'show' && <Tour key={now.steps.join() + (now.tip ?? '')} steps={now.steps} about={now.about} title={now.title} onEnd={(whole) => { if (whole && now.tip) learned(now.tip); }} />}
    {spot && now.mode === 'tip' && createPortal(<Line key={now.id} id={now.id} about={now.about} />, spot)}
    {spot && now.mode === 'open' && createPortal(<AskWindow uid={uid} spot={spot} ask={now.ask} />, spot)}
  </>;
}

const showTip = (id: TipId, about: About) => { wantsIt(id); setSchwa({ now: id === 'ask' ? { mode: 'open' } : { mode: 'show', title: TIPS[id].say, steps: TIPS[id].show, about, tip: id } }); };

// Speaking first: one line in the bar. It goes after twenty seconds, or when the teacher carries on. It never takes the focus.
function Line({ id, about }: { id: TipId; about: About }) {
  const box = useRef<HTMLDivElement>(null);
  useGiveWay(box, id);
  useEffect(() => {
    let t = window.setTimeout(rest, STAYS), over = false; // over: the line leaving the page also takes the focus and the pointer from it
    const mine = (e: Event) => !!box.current?.closest('.sw-spot')?.contains(e.target as Node);
    const hold = () => window.clearTimeout(t), go = () => { window.clearTimeout(t); if (!over) t = window.setTimeout(rest, STAYS / 4); };
    const press = (e: Event) => { if (!mine(e)) rest(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && mine(e)) { e.stopPropagation(); rest(); } else if (!mine(e) && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) rest(); };
    const el = box.current!;
    el.addEventListener('pointerenter', hold); el.addEventListener('focusin', hold); el.addEventListener('pointerleave', go); el.addEventListener('focusout', go);
    document.addEventListener('pointerdown', press, true); document.addEventListener('keydown', key, true);
    return () => { over = true; window.clearTimeout(t); document.removeEventListener('pointerdown', press, true); document.removeEventListener('keydown', key, true); };
  }, []);
  return <>
    <span className="sw-awake"><Figure size={34} state="wake" wants={() => [...(box.current?.querySelectorAll('.btn') ?? [])]} /></span>
    <div className="sw-line" ref={box} role="group" aria-label="A tip from Schwa">
      <span className="sw-says">{TIPS[id].say}</span>
      <button type="button" className="btn small-btn" onClick={() => showTip(id, about)}>Show me</button>
      <button type="button" className="sw-no" onClick={() => { turnDown(id); rest(); }}>Not now</button>
    </div>
  </>;
}

type Said = { q: string; kind: 'answer' | 'near' | 'off' | 'waiting'; answer?: Answer; near?: Answer[]; note?: string };
const OFF = 'I only know ELT Suite, so I can’t help with that question. Ask me where to find things here.';
const HERE = () => (document.querySelector('.document-menu-trigger') && !location.pathname.startsWith('/doc/') ? { path: location.pathname, cls: location.pathname.match(/^\/class\/([^/]+)/)?.[1] } : { cls: location.pathname.match(/^\/class\/([^/]+)/)?.[1] });

function AskWindow({ uid, spot, ask }: { uid: string; spot: HTMLElement; ask?: string }) {
  const [q, setQ] = useState('');
  const [said, setSaid] = useState<Said | null>(null);
  const [away, setAway] = useState(false);
  const [side, setSide] = useState<number>(0);
  const box = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null), turn = useRef(0);
  const phone = usePhone(), today = phone ? null : saidToday(), first = startersFor(location.pathname, placeNow()).map((id) => answerOf(id)!);
  const close = (back = true) => { rest(); if (back) window.setTimeout(() => spot.querySelector<HTMLElement>('.sw-btn')?.focus({ preventScroll: true })); };
  useLayoutEffect(() => {
    if (phone) return;
    const put = () => { const r = spot.getBoundingClientRect(); setSide(Math.max(8 - r.left, Math.min(0, innerWidth - 8 - 320 - r.left))); };
    put();
    window.addEventListener('resize', put);
    return () => window.removeEventListener('resize', put);
  }, [spot, phone]);
  // On a phone it is a sheet, which has its own ways to close, and the keyboard waits until the box is pressed.
  useEffect(() => {
    if (phone) return;
    field.current?.focus({ preventScroll: true });
    window.dispatchEvent(new CustomEvent('top-menu', { detail: 'schwa' }));
    const other = (e: Event) => { if ((e as CustomEvent).detail !== 'schwa') close(false); };
    const press = (e: MouseEvent) => { if (!spot.contains(e.target as Node)) close(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    window.addEventListener('top-menu', other); document.addEventListener('mousedown', press); document.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('top-menu', other); document.removeEventListener('mousedown', press); document.removeEventListener('keydown', key, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useBackCloses(!phone, () => close());
  // Put away when the window goes, however it is closed: the bar's picture leaves with it.
  const gone = useRef(false);
  gone.current = away;
  useEffect(() => () => { if (gone.current) void updateDoc(doc(db, 'users', uid), { 'schwa.bar': false }).catch(() => {}); }, [uid]);
  // The button that was pressed may be gone with its question: the keyboard goes on from the box to ask in.
  useEffect(() => { if (!phone && (!document.activeElement || document.activeElement === document.body)) (field.current ?? box.current?.querySelector<HTMLElement>('.sw-only'))?.focus({ preventScroll: true }); }, [said, away]);
  const put = async (text: string) => {
    const question = text.trim();
    if (!question) return;
    setQ('');
    if (phone) field.current?.blur(); // the keyboard goes, and the answer has the room
    const mine = ++turn.current, found = match(question);
    if (found.kind === 'answer') return setSaid({ q: question, kind: 'answer', answer: found.answer });
    if (found.kind === 'off') return setSaid({ q: question, kind: 'off' });
    // No written answer is sure: ours are looked through again by the server, which can only choose one of them.
    setSaid({ q: question, kind: 'waiting' });
    const back = await askServer(question);
    if (mine !== turn.current) return;
    const answer = back.id ? answerOf(back.id) : null;
    setSaid(answer ? { q: question, kind: 'answer', answer } : back.off ? { q: question, kind: 'off' } : { q: question, kind: 'near', near: found.near, note: back.note });
  };
  useEffect(() => { if (ask) void put(ask); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const say = (a: Answer) => (phone ? onPhone(a) : a);
  const show = (a: Answer) => setSchwa({ now: { mode: 'show', title: a.q, steps: say(a).show, about: HERE() } });
  const state: SchwaState = !said ? 'wake' : said.kind === 'answer' ? 'found' : said.kind === 'waiting' ? 'think' : said.kind === 'near' ? 'unsure' : 'rest';
  // What it waits for: an answer's button, one of the questions, or the box to write in.
  const wants = () => { const w = box.current ?? document.querySelector('.sw-sheet'), all = [...(w?.querySelectorAll('.sw-list button, .sw-a .btn, .sw-near, .sw-only') ?? [])]; return all.length ? all : field.current ? [field.current] : []; };
  const form = (
    <form className="sw-ask" onSubmit={(e) => { e.preventDefault(); void put(q); }}>
      <input ref={field} value={q} maxLength={200} onChange={(e) => setQ(e.target.value)} aria-label="Ask about ELT Suite" placeholder="Ask about ELT Suite" autoComplete="off" enterKeyHint="send" />
      <button type="submit" aria-label="Ask" disabled={!q.trim()}><UiIcon name="send" size={16} /></button>
    </form>
  );
  const top = (state: SchwaState, words: string) => phone ? <span className="sw-top"><Figure size={48} state={state} wide={44} wants={wants} />{words}</span> : <div className="sw-top"><Figure size={60} state={state} wide={52} wants={wants} /><h2>{words}</h2></div>;
  const inside = (
    <>
      {away ? <>
        {!phone && top('sleep', 'Schwa is away')}
        <p className="sw-p">To bring Schwa back, open Settings, then Notifications and tips.</p>
        <span className="sw-gap" />
        <button type="button" className="btn primary sw-only" onClick={() => close(false)}>Close</button>
      </> : !said ? <>
        {!phone && top(state, 'Don’t stress. Ask me.')}
        {form}
        <ul className="sw-list">
          {today && today.id !== 'ask' && <li><button type="button" onClick={() => showTip(today.id, today.about)}><span>{TIPS[today.id].say}</span><b>Show me</b></button></li>}
          {first.slice(0, today && today.id !== 'ask' ? 2 : 3).map((a) => <li key={a.id}><button type="button" onClick={() => setSaid({ q: a.q, kind: 'answer', answer: a })}>{a.q}</button></li>)}
        </ul>
        <button type="button" className="sw-away" onClick={() => setAway(true)}>Put Schwa away</button>
      </> : <>
        {!phone && <p className="sw-q">{said.q}</p>}
        <div className="sw-reply" tabIndex={-1}>
          <Figure size={60} state={state} wide={48} wants={wants} />
          <div className="sw-a" aria-live="polite" aria-busy={said.kind === 'waiting'}>
            {said.kind === 'waiting' && <p>One moment…</p>}
            {said.kind === 'off' && <p>{OFF}</p>}
            {said.kind === 'answer' && <><p>{say(said.answer!).a}</p>
              {phone && needsWide(said.answer!) && <p className="hint">These steps need a computer or a tablet.</p>}
              {(!phone || PHONE_SHOWS.has(said.answer!.id)) && <button type="button" className="btn primary" onClick={() => show(said.answer!)}>Show me</button>}</>}
            {said.kind === 'near' && <><p>{said.note ?? 'I don’t know the answer.'}{said.near?.length ? ' These answers are the closest:' : ''}</p>
              {said.near!.map((a) => <button key={a.id} type="button" className="sw-near" onClick={() => setSaid({ q: a.q, kind: 'answer', answer: a })}>{a.q}</button>)}</>}
          </div>
        </div>
        <span className="sw-gap" />
        {form}
      </>}
    </>
  );
  if (phone) return <PhoneSheet className="sw-sheet" title={away ? top('sleep', 'Schwa is away') : said ? said.q : top(state, 'Don’t stress. Ask me.')} onClose={() => close(false)}>{inside}</PhoneSheet>;
  return (
    <div ref={box} className="sw-win" role="dialog" aria-label="Schwa" style={{ left: side }}>
      <button type="button" className="icon-btn sw-x" aria-label="Close" onClick={() => close()}><WinCloseIcon /></button>
      {inside}
    </div>
  );
}
