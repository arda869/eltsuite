import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { strongAccent } from '../../lib/lessonStyle';
import { useStaysAwake } from '../../lib/stayAwake';
import { E, T } from '../../lib/motion';
import { useBackCloses } from '../../lib/touch';
import type { SpeakingConfig } from '../types';
import { FaceToFace } from './FaceToFace';
import { petals } from './people';
import { starters } from './stuck';
import type { Phase, Talk } from './useTalk';
import { still, toward, useFrame, type Meter } from './voice';
import { wordTime, type Said } from './words';
import './talk.css';

const clock = (n: number) => `${Math.floor(Math.max(0, n) / 60)}:${String(Math.max(0, n) % 60).padStart(2, '0')}`;
const NOW: Record<Phase | 'after', string> = { connecting: 'Your partner is coming…', yours: 'Your turn', hearing: 'Listening to you', thinking: 'Thinking…', speaking: 'Your partner is talking', closing: 'Saying goodbye', lost: 'We lost the connection. Trying again…', after: '' };

/** The words come as they are said: the service sends them ahead of the sound, so they wait for the voice. */
function useSaid(text: string, live: boolean, voice: Meter) {
  const [n, setN] = useState(live ? 0 : 999), ran = useRef(0), words = text.split(/\s+/).filter(Boolean);
  useFrame((_, dt) => {
    if (!live || n >= words.length) return;
    ran.current += !voice.real || voice.level > 0.05 ? dt : dt * 0.15;
    if (ran.current >= wordTime(words[n], words[n - 1])) { ran.current = 0; setN(n + 1); }
  });
  return live ? words.slice(0, Math.max(1, n)) : words;
}
function Words({ s, voice }: { s: Said; voice: Meter }) {
  const words = useSaid(s.text, s.open && s.role === 'partner', voice);
  return <p>{words.map((w, i) => <span key={i} className="tk-w">{w} </span>)}</p>;
}
/** The learner's own voice, before there are words for it. */
function Strips({ voice }: { voice: Meter }) {
  const el = useRef<HTMLSpanElement>(null), now = useRef<number[]>([]);
  useFrame((t, dt) => { [...(el.current?.children ?? [])].forEach((c, i) => { const to = voice.real ? voice.bands[[4, 2, 0, 1, 3, 5, 6][i]] : 0.3 + 0.2 * Math.sin(t / 300 + i), v = now.current[i] = (now.current[i] ?? 0) + (to - (now.current[i] ?? 0)) * Math.min(1, dt * 16); (c as HTMLElement).style.transform = `scaleY(${(0.2 + v * 0.8).toFixed(2)})`; }); });
  return <span className="tk-strips" ref={el} aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>;
}
function Bubble({ s, talk, old }: { s: Said; talk: Talk; old: number }) {
  return <li className={`tk-said is-${s.role}`} data-old={Math.min(old, 3)}><span className="tk-who">{s.role === 'learner' ? 'You' : 'Your partner'}</span>
    {s.text ? <Words s={s} voice={talk.voices.current.theirs} /> : <Strips voice={talk.voices.current.mine} />}
    <svg className="tk-tail" viewBox="0 0 40 28" aria-hidden="true"><path d="M4 0C8 12 6 20 0 28C20 25 34 14 38 0Z" /></svg></li>;
}
const Mic = ({ off }: { off: boolean }) => <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="11" y="3" width="10" height="17" rx="5" /><path d="M5.5 14.5h3.4a7.1 7.1 0 0 0 14.2 0h3.4a10.5 10.5 0 0 1-8.8 10.3V29h-3.4v-4.2a10.5 10.5 0 0 1-8.800-10.300Z" />{off && <path className="tk-off" d="M4.600 2 30 27.400 27.400 30 2 4.600Z" />}</svg>;
const Hand = () => <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 17V8.200a2 2 0 0 1 4 0V14h.7V5a2 2 0 0 1 4 0v9h.7V6.400a2 2 0 0 1 4 0V15h.7v-4.600a2 2 0 0 1 3.900 0V20c0 5.800-3.600 9.500-8.800 9.500-4.100 0-6.500-1.700-8.500-5.200L5 17.400c-1.300-2.300 1.600-4 3.100-2.100Z" /></svg>;
const Flag = () => <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 3.500h3V29H7ZM11.500 5h14.700l-3.900 5.500 3.900 5.500H11.500Z" /></svg>;
const PETALS = petals(12, 49, 41);

/** The class's colour, deep enough for white words but still a colour, not a brown. */
export function rich(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return strongAccent(null);
  const rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)), grey = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return strongAccent('#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, grey + (v - grey) * 1.5))).toString(16).padStart(2, '0')).join(''));
}

/** The conversation itself. It has the whole window, in the top layer, and stays in its place in the page so the class's colour and
 *  style reach it. With speech bubbles off (the start) the partner has the room to themselves; the words are for afterwards. */
export function TalkStage({ talk, config, who, preview, after, onClose, children }: { talk: Talk; config: SpeakingConfig; who: string; preview: boolean; /** What there is to read when it is over. */ after?: ReactNode; onClose: () => void; children?: ReactNode }) {
  const phase = after ? 'after' as const : talk.phase, end = useRef<HTMLElement>(null);
  const { said, muted, help } = talk, bubbles = config.bubbles === true, v = talk.voices.current, ready = talk.status !== 'connecting';
  const box = useRef<HTMLDialogElement>(null), ring = useRef<HTMLSpanElement>(null), [ask, setAsk] = useState(false), [open, setOpen] = useState(false), [look, setLook] = useState({ wall: '#d98f63', deep: '#975f40' });
  const lv = useRef(0), turn = useRef(0), quiet = useRef(0), [silent, setSilent] = useState(false);
  useStaysAwake(!after); useBackCloses(true, () => (after ? onClose() : setAsk(true)), 400);
  useLayoutEffect(() => { const d = box.current!; if (!d.open) d.showModal(); if (!still()) d.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: T.pane, easing: E.out }); const wall = getComputedStyle(d).getPropertyValue('--accent').trim() || '#d98f63'; setLook({ wall, deep: rich(wall) }); return () => d.close(); }, []);
  useEffect(() => { const st = document.documentElement.style, was = [st.overflow, st.scrollbarGutter]; st.overflow = 'hidden'; st.scrollbarGutter = 'auto'; return () => { [st.overflow, st.scrollbarGutter] = was; }; }, []);
  // The end is something new to read: a screen reader and the keyboard go there.
  useEffect(() => { if (after) { setAsk(false); setOpen(false); end.current?.focus({ preventScroll: true }); } }, [!!after]); // eslint-disable-line react-hooks/exhaustive-deps
  // A pause is time to think, and is shown as that. After a longer one there is something small to help.
  useEffect(() => { quiet.current = 0; setSilent(false); }, [phase]);
  useFrame((_, dt) => {
    v.theirs.read(); v.mine.read(); const on = !muted && ready ? v.mine.level : 0, yours = !muted && (phase === 'yours' || phase === 'hearing') ? 1 : 0;
    lv.current += (on - lv.current) * Math.min(1, dt * 14); turn.current = still() ? yours : toward(turn.current, yours, dt, 0.5);
    [...(ring.current?.children ?? [])].forEach((e, i) => { (e as HTMLElement).style.transform = `scale(${((i ? 0.84 : 0.8) + turn.current * (i ? 0.16 : 0.36) + lv.current * (i ? 0.2 : 0.42)).toFixed(2)}) rotate(${((i ? 1 : -1) * (lv.current * 10 + turn.current * 15)).toFixed(1)}deg)`; });
    if (yours) { quiet.current = on > 0.12 ? 0 : quiet.current + dt; const s = quiet.current > (phase === 'hearing' ? 1.5 : 7); if (s !== silent) setSilent(s); }
  });
  const gone = () => (talk.deadline.current ? Math.min(1, Math.max(0, 1 - (talk.deadline.current - Date.now()) / (config.seconds * 1000))) : 0);
  const stuck = silent && phase === 'yours' && !muted && !preview, last = said.filter((s) => s.role === 'partner').at(-1)?.text ?? '';
  const now = talk.tapToHear ? '' : talk.error || (muted && !['closing', 'lost', 'connecting'].includes(phase) ? 'Your microphone is off' : silent && phase === 'hearing' ? 'Take your time…' : NOW[phase]);
  const ways = <div key="help" className="tk-help"><h3>Not sure what to say?</h3><ul>{starters(last).map((x) => <li key={x}>{x}</li>)}</ul></div>, side = stuck && !bubbles;
  return <dialog ref={box} className="tk" data-phase={phase} data-bubbles={bubbles ? '' : undefined} aria-label={config.title} style={{ '--deep': look.deep } as CSSProperties} onCancel={(e) => { e.preventDefault(); if (after) onClose(); else if (ask) setAsk(false); else if (open) setOpen(false); else setAsk(true); }}>
    <FaceToFace phase={phase} theirs={v.theirs} mine={v.mine} gone={gone} who={who} wall={look.wall} muted={muted} />
    {after ? <section className="tk-end" ref={end} tabIndex={-1} aria-label="After the conversation"><button type="button" className="tk-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18" /></svg></button>{after}</section> : <>
    <header className="tk-top"><button type="button" className="tk-task" aria-expanded={open} onClick={() => setOpen(!open)}><strong>{config.title}</strong><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6.500 8 10.500 12 6.500" /></svg></button><output aria-label="Time remaining">{talk.remaining > 0 ? clock(talk.remaining) : 'Closing…'}</output></header>
    {bubbles && <ol className="tk-talk">{said.slice(-4).map((s, i, all) => <Bubble key={s.id} s={s} talk={talk} old={all.length - 1 - i + (stuck ? 1 : 0)} />)}{stuck && <li className="tk-ways">{ways}</li>}</ol>}
    <aside className="tk-card" data-open={open ? '' : undefined} data-stuck={side ? '' : undefined} aria-label={side ? 'Some help' : 'The situation'}>{side ? ways
      : <div key="task"><h3>The situation</h3><p>{config.scenario}</p><p className="tk-you"><b>You are</b> {config.learnerRole.replace(/^(An?|The) /, (w) => w.toLowerCase())}</p></div>}</aside>
    <footer className="tk-foot">
      <p className="tk-now" role="status">{now}</p>
      {talk.tapToHear && <button type="button" className="tk-hear" onClick={talk.hear}>Play partner audio</button>}
      {children}
      <div className="tk-keys">
        <button type="button" className={'tk-key' + (help ? ' on' : '')} aria-pressed={help} aria-label="Ask teacher for help" disabled={!ready} onClick={talk.askHelp}><span><Hand /></span><small>{help ? 'Asked' : 'Help'}</small></button>
        {!preview && <button type="button" className={'tk-key tk-mic' + (muted ? ' off' : '')} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'} disabled={!ready || phase === 'closing'} onClick={talk.mute}><span className="tk-ring" ref={ring} aria-hidden="true"><svg viewBox="-50 -50 100 100"><path d={PETALS} /></svg><svg viewBox="-50 -50 100 100"><path d={PETALS} /></svg></span><span><Mic off={muted} /></span><small>{muted ? 'Unmute' : 'Mute'}</small></button>}
        <button type="button" className="tk-key" aria-label="Finish" disabled={!ready} onClick={() => setAsk(true)}><span><Flag /></span><small>Finish</small></button>
      </div>
    </footer>
    </>}
    {ask && !after && <div className="tk-ask" role="alertdialog" aria-label="Finish the conversation?"><div><h3>Finish now?</h3><p>{preview ? 'You can try it again.' : 'Your teacher gets what you have said so far.'}</p><button type="button" className="tk-go" autoFocus onClick={() => { setAsk(false); void talk.finish(); }}>Finish the conversation</button><button type="button" className="tk-stay" onClick={() => setAsk(false)}>Keep talking</button></div></div>}
  </dialog>;
}
