import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { strongAccent } from '../../lib/lessonStyle';
import { useStaysAwake } from '../../lib/stayAwake';
import type { SpeakingTurn } from '../types';
import type { TalkLook } from './look';
import { FaceToFace } from './FaceToFace';
import { Crossing } from './Crossing';
import { still, toward, useFrame, type Meter } from './voice';
import './talk.css';

/** Who is doing what now. yours: the learner's turn, nothing said yet. hearing: they are talking. thinking: the partner is about to answer. */
export type Phase = 'connecting' | 'yours' | 'hearing' | 'thinking' | 'speaking' | 'closing';
export type Voices = { theirs: Meter; mine: Meter };
export type SceneProps = { phase: Phase; voices: Voices; /** How much of the time has gone, 0 to 1. */ gone: () => number };
export type Bubble = { key: string; who: SpeakingTurn['role']; text: string; live: boolean };

const clock = (n: number) => `${Math.floor(Math.max(0, n) / 60)}:${String(Math.max(0, n) % 60).padStart(2, '0')}`;
const SAYS: Record<Phase, string> = { connecting: 'Your partner is coming…', yours: 'Your turn', hearing: 'Listening to you', thinking: 'Thinking…', speaking: 'Your partner is talking', closing: 'Saying goodbye' };

/** The words come as they are said: the service sends them ahead of the sound, so they wait for the voice. */
function useSaid(text: string, live: boolean, voice: Meter) {
  const [n, setN] = useState(live ? 0 : 999), ran = useRef(0), words = text.split(/\s+/).filter(Boolean);
  useFrame((_, dt) => {
    if (!live || n >= words.length) return;
    if (!voice.real || voice.level > 0.05) ran.current += dt; else ran.current += dt * 0.15;
    const need = 0.1 + words[n].length * 0.052 + (/[.,?]$/.test(words[n - 1] ?? '') ? 0.16 : 0);
    if (ran.current >= need) { ran.current = 0; setN(n + 1); }
  });
  return live ? words.slice(0, Math.max(1, n)) : words;
}
function Words({ b, voices }: { b: Bubble; voices: Voices }) {
  const words = useSaid(b.text, b.live && b.who === 'partner', voices.theirs);
  return <p>{words.map((w, i) => <span key={i} className="tk-w">{w} </span>)}</p>;
}
/** The learner's own voice, before there are words for it. */
function Strips({ voice }: { voice: Meter }) {
  const el = useRef<HTMLSpanElement>(null), now = useRef<number[]>([]);
  useFrame((t, dt) => { [...(el.current?.children ?? [])].forEach((c, i) => { const to = voice.real ? voice.bands[[4, 2, 0, 1, 3, 5, 6][i]] : 0.3 + 0.2 * Math.sin(t / 300 + i); const v = now.current[i] = (now.current[i] ?? 0) + (to - (now.current[i] ?? 0)) * Math.min(1, dt * 16); (c as HTMLElement).style.transform = `scaleY(${(0.2 + v * 0.8).toFixed(3)})`; }); });
  return <span className="tk-strips" ref={el} aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</span>;
}
export function Said({ b, voices, old = 0 }: { b: Bubble; voices: Voices; old?: number }) {
  return <li className={`tk-said is-${b.who}${b.live ? ' is-live' : ''}`} data-old={Math.min(old, 3)}><span className="tk-who">{b.who === 'learner' ? 'You' : 'Your partner'}</span>
    {b.text ? <Words b={b} voices={voices} /> : <Strips voice={voices.mine} />}
    <svg className="tk-tail" viewBox="0 0 40 28" aria-hidden="true"><path d="M4 0C8 12 6 20 0 28C20 25 34 14 38 0Z" /></svg></li>;
}

const Mic = ({ off }: { off: boolean }) => <svg viewBox="0 0 32 32" aria-hidden="true"><rect x="11" y="3" width="10" height="17" rx="5" /><path d="M5.5 14.5h3.4a7.1 7.1 0 0 0 14.2 0h3.4a10.5 10.5 0 0 1-8.8 10.3V29h-3.4v-4.2a10.5 10.5 0 0 1-8.8-10.3Z" />{off && <path className="tk-off" d="M4.6 2 30 27.4 27.4 30 2 4.6Z" />}</svg>;
const Hand = () => <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 17V8.2a2 2 0 0 1 4 0V14h.7V5a2 2 0 0 1 4 0v9h.7V6.4a2 2 0 0 1 4 0V15h.7v-4.6a2 2 0 0 1 3.9 0V20c0 5.8-3.6 9.5-8.8 9.5-4.1 0-6.5-1.700-8.500-5.200L5 17.400c-1.300-2.300 1.600-4 3.100-2.100Z" /></svg>;
const Flag = () => <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 3.500h3V29H7ZM11.500 5h14.700l-3.900 5.500 3.900 5.500H11.500Z" /></svg>;

type Props = {
  look: TalkLook; title: string; phase: Phase; bubbles: Bubble[]; voices: RefObject<Voices>; remaining: number; seconds: number; deadline: RefObject<number>;
  muted: boolean; help: boolean; canMute: boolean; ready: boolean; error: string; onMute: () => void; onHelp: () => void; onFinish: () => void; children?: ReactNode;
};
/** The conversation itself. It has the whole window, in the top layer, and stays in its place in the page so the class's colour and style reach it. */
export function TalkStage(p: Props) {
  const box = useRef<HTMLDialogElement>(null), ring = useRef<HTMLSpanElement>(null), [ask, setAsk] = useState(false), [deep, setDeep] = useState('#975f40');
  const v = p.voices.current!, lv = useRef(0), turn = useRef(0);
  useStaysAwake(true);
  useLayoutEffect(() => { const d = box.current!; if (!d.open) d.showModal(); setDeep(rich(getComputedStyle(d).getPropertyValue('--accent'))); return () => d.close(); }, []);
  useEffect(() => { const st = document.documentElement.style, was = [st.overflow, st.scrollbarGutter]; st.overflow = 'hidden'; st.scrollbarGutter = 'auto'; return () => { [st.overflow, st.scrollbarGutter] = was; }; }, []);
  useFrame((_, dt) => { v.theirs.read(); v.mine.read(); const on = !p.muted && p.phase !== 'connecting' ? v.mine.level : 0; lv.current += (on - lv.current) * Math.min(1, dt * 14); const yours = !p.muted && (p.phase === 'yours' || p.phase === 'hearing') ? 1 : 0; turn.current = still() ? yours : toward(turn.current, yours, dt, 0.5);
    [...(ring.current?.children ?? [])].forEach((e, i) => { (e as HTMLElement).style.transform = `scale(${((i ? 0.84 : 0.8) + turn.current * (i ? 0.16 : 0.36) + lv.current * (i ? 0.2 : 0.42)).toFixed(3)}) rotate(${((i ? 1 : -1) * (lv.current * 10 + turn.current * 15)).toFixed(2)}deg)`; }); });
  const gone = () => (p.deadline.current ? Math.min(1, Math.max(0, 1 - (p.deadline.current - Date.now()) / (p.seconds * 1000))) : 0);
  const Scene = p.look === 'a' ? FaceToFace : Crossing;
  const theirs = p.bubbles.filter((b) => b.who === 'partner').slice(-1), mine = p.bubbles.filter((b) => b.who === 'learner').slice(-1);
  return <dialog ref={box} className="tk" data-look={p.look} data-phase={p.phase} aria-label={p.title} style={{ '--deep': deep } as CSSProperties} onCancel={(e) => { e.preventDefault(); setAsk(true); }}>
    <Scene phase={p.phase} voices={v} gone={gone} />
    <header className="tk-top"><strong>{p.title}</strong><output aria-label="Time remaining">{p.remaining > 0 ? clock(p.remaining) : 'Closing…'}</output></header>
    {p.look === 'a' ? <ol className="tk-talk">{p.bubbles.slice(-4).map((b, i, all) => <Said key={b.key} b={b} voices={v} old={all.length - 1 - i} />)}</ol>
      : <><ol className="tk-sky">{theirs.map((b) => <Said key={b.key} b={b} voices={v} />)}</ol><ol className="tk-sea">{mine.map((b) => <Said key={b.key} b={b} voices={v} />)}</ol></>}
    <footer className="tk-foot">
      <p className="tk-now" role="status">{p.error || (p.muted && p.phase !== 'closing' ? 'Your microphone is off' : SAYS[p.phase])}</p>
      {p.children}
      <div className="tk-keys">
        <button type="button" className={'tk-key' + (p.help ? ' on' : '')} aria-pressed={p.help} aria-label="Ask teacher for help" disabled={!p.ready} onClick={p.onHelp}><span><Hand /></span><small>{p.help ? 'Asked' : 'Help'}</small></button>
        {p.canMute && <button type="button" className={'tk-key tk-mic' + (p.muted ? ' off' : '')} aria-label={p.muted ? 'Unmute microphone' : 'Mute microphone'} disabled={!p.ready || p.phase === 'closing'} onClick={p.onMute}><span className="tk-ring" ref={ring} aria-hidden="true"><svg viewBox="-50 -50 100 100"><path d={petals(12, 49, 41)} /></svg><svg viewBox="-50 -50 100 100"><path d={petals(12, 49, 41)} /></svg></span><span><Mic off={p.muted} /></span><small>{p.muted ? 'Unmute' : 'Mute'}</small></button>}
        <button type="button" className="tk-key" aria-label="Finish" disabled={!p.ready} onClick={() => setAsk(true)}><span><Flag /></span><small>Finish</small></button>
      </div>
    </footer>
    {ask && <div className="tk-ask" role="alertdialog" aria-label="Finish the conversation?"><div><h3>Finish now?</h3><p>Your teacher gets what you have said so far.</p><button type="button" className="tk-go" autoFocus onClick={() => { setAsk(false); p.onFinish(); }}>Finish the conversation</button><button type="button" className="tk-stay" onClick={() => setAsk(false)}>Keep talking</button></div></div>}
  </dialog>;
}
/** The class's colour, deep enough for white words but still a colour, not a brown. */
function rich(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return strongAccent(null);
  const rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)), grey = (rgb[0] + rgb[1] + rgb[2]) / 3;
  return strongAccent('#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, grey + (v - grey) * 1.5))).toString(16).padStart(2, '0')).join(''));
}
/** A round of paper cut in petals. */
export function petals(n: number, out: number, dip: number) {
  let d = ''; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI, m = (a + b) / 2, k = out * 1.12, f = (r: number, x: number) => `${(r * Math.cos(x)).toFixed(1)} ${(r * Math.sin(x)).toFixed(1)}`; d += (i ? '' : `M${f(dip, a)}`) + `Q${f(k, m)} ${f(dip, b)}`; } return d + 'Z';
}
