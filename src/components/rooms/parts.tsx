import { tipOf } from '../../lib/shortcuts';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { Avatar } from '../avatars';
import { I, MoreMenu, useSeen, Video } from '../CallScreen';
import { answerLabel, nodesById } from '../LivePanel';
import { Chevron } from '../Chevron';
import { useDismiss } from '../../lib/useDismiss';
import type { MoreRow } from '../callPhone';
import { usePhone } from '../../lib/useMedia';
import { isOwnClass, makeLarger, toggleCam, toggleMic, toggleShare, type EngineState, type Tile } from '../../lib/callEngine';
import type { OpenCall } from '../../lib/calls';
import { isAnswered, questionIds, scoreQuestion, type AnswerKey, type Responses } from '../../lib/questions';
import { keyWithSame, shownAnswers, shownContent, standing } from '../../lib/keptPlaces';
import { letterOf, type Work } from '../../lib/roomPlan';
import './rooms.css';

// The pieces of a call inside a lesson, for the teacher's pane and the learner's strip.

const MORE: Record<string, ReactNode> = {
  ear: <path d="M7 9a5 5 0 0 1 10 0c0 4-4 4.500-4 8a3 3 0 0 1-5 2.200M10 9.500a2 2 0 0 1 4 0c0 1.500-1.500 2-1.500 3.500" />,
  door: <path d="M6 20V5a1 1 0 0 1 1-1h7v16M4 20h16M14 6h3v14M11 12v.01" />,
  back: <path d="M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 5 5V18" />,
  clock: <><circle cx="12" cy="12" r="8" /><path d="M12 7.500V12l3 2" /></>,
  warn: <path d="M12 5 3.500 19h17zM12 10.500v4M12 16.700v.01" />,
  chat: <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.500V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  mix: <path d="M4 7h3l9 10h4M4 17h3l2.500-2.800M13.500 9.800 16 7h4M18 5l2 2-2 2M18 15l2 2-2 2" />,
  phone: <path d="M6 4h3l1.500 4-2 1.500a11 11 0 0 0 5 5l1.500-2 4 1.500v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z" />,
  eye: <><path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.500" /></>,
  talk: <path d="M4 10v4h3l4 3.500v-11L7 10zM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10" />,
  plug: <path d="M4 9a12 12 0 0 1 16 0M7 12.500a7.500 7.500 0 0 1 10 0M10 16a3 3 0 0 1 4 0M5 20 19 5" />,
  groups: <><circle cx="8" cy="9" r="2.500" /><circle cx="16.500" cy="9" r="2.500" /><path d="M3.500 18a4.500 4.500 0 0 1 9 0M14 14.200a4.300 4.300 0 0 1 6.500 3.800" /></>,
  doc: <><rect x="5" y="4" width="14" height="16" rx="2" /><path d="M8.500 9h7M8.500 12.500h7M8.500 16h4" /></>,
  grid: <><rect x="4" y="5" width="7" height="6" rx="1.500" /><rect x="13" y="5" width="7" height="6" rx="1.500" /><rect x="4" y="13" width="7" height="6" rx="1.500" /><rect x="13" y="13" width="7" height="6" rx="1.500" /></>,
};
export const Ic = ({ n, s = 17 }: { n: string; s?: number }) =>
  MORE[n] ? <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{MORE[n]}</svg> : <I n={n} s={s} />;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; primary?: boolean; size?: 'sm' | 'md' | 'bar' | 'big' };
export const Btn = ({ icon, primary, size = 'md', className = '', children, ...rest }: BtnProps) => (
  <button type="button" className={`rm-b rm-${size}${primary ? ' primary' : ''} ${className}`} {...rest}>
    {icon && <Ic n={icon} s={size === 'sm' ? 14 : 16} />}
    {children}
  </button>
);
export const Sheet = ({ n }: { n: number | null | undefined }) => (typeof n === 'number' ? <b className={'rm-sheet s' + letterOf(n)} role="img" aria-label={`Sheet ${letterOf(n)}`}>{letterOf(n)}</b> : null);

// A button that opens a short list. It works in the page and in the pane's own window.
export type Choice = { k: string; label: ReactNode; on?: boolean; off?: boolean; line?: boolean; go: () => void };
export function Menu({ label, name, items, className = '', up, size = 'md', chevron = true }: { label: ReactNode; name: string; items: Choice[]; className?: string; up?: boolean; size?: 'sm' | 'md' | 'dots'; chevron?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  return (
    <span className={'rm-menu ' + className} ref={ref}>
      <button type="button" className={size === 'dots' ? 'rm-dots' : `rm-b rm-${size}`} aria-haspopup="menu" aria-expanded={open} aria-label={name} onClick={() => setOpen((o) => !o)}>
        {label}
        {chevron && <Chevron open={open} />}
      </button>
      {open && (
        <span className={'rm-list' + (up ? ' up' : '')} role="menu" aria-label={name}>
          {items.map((c) => (
            <button key={c.k} type="button" role="menuitem" disabled={c.off} className={(c.on ? 'on' : '') + (c.line ? ' line' : '')} onClick={() => (setOpen(false), c.go())}>
              {c.label}
              {c.on && <Ic n="check" s={15} />}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

// One person in the call. With the camera off, the tile keeps its size and shows their picture.
export function RTile({ t, name, s, hand, sheet, face = 36, over, children }: { t: Tile; name: string; s: EngineState; hand?: boolean; sheet?: number | null; face?: number; over?: ReactNode; children?: ReactNode }) {
  const box = useSeen<HTMLSpanElement>(t);
  const talk = s.speaker === t.id && t.audio && !t.local;
  // In a class call on our own tool the faces are small, and any one of them can be made larger.
  const can = !t.local && !!t.videoTrack && t.video && isOwnClass(s.call?.url ?? ''), large = can && s.larger === t.id;
  return (
    <span ref={box} className={'rm-tile' + (talk ? ' talk' : '') + (large ? ' large' : '')} data-person={t.key}>
      {t.video && t.videoTrack ? <Video track={t.videoTrack} mirror={t.local} /> : <span className="rm-off">{t.photo && !t.avatar ? <img src={t.photo} alt="" referrerPolicy="no-referrer" width={face} height={face} /> : <Avatar k={t.avatar} name={t.name} size={face} />}</span>}
      <span className="rm-name">
        {!t.audio && <span role="img" aria-label="Microphone off"><Ic n="micOff" s={12} /></span>}
        {name}
      </span>
      {hand && <span className="rm-hand" role="img" aria-label="Hand up"><Ic n="hand" s={14} /></span>}
      <Sheet n={sheet} />
      {can && <button type="button" className="rm-larger" aria-pressed={large} aria-label={large ? `Make ${name} smaller` : `Make ${name} larger`} data-tip={large ? 'Make smaller' : 'Make larger'} onClick={() => makeLarger(t.id)}><Ic n={large ? 'mini' : 'full'} s={14} /></button>}
      {over && <span className="rm-over"><Ic n="plug" s={13} />{over}</span>}
      {children}
    </span>
  );
}

// Microphone, camera, share, more and leave: at the foot of the teacher's pane, and small in a strip.
// `record`: the place for lesson recording's button and its notice (src/components/LessonRecording.tsx).
// `plain`: only the microphone and the camera.
export function CallControls({ s, call, small, plain, record, more, rows, canShare = true, extra, last }: { s: EngineState; call: OpenCall; small?: boolean; plain?: boolean; record?: ReactNode; more?: ReactNode; canShare?: boolean; extra?: ReactNode; /** What `more` has, for a phone's sheet. */ rows?: MoreRow[]; /** After More. */ last?: ReactNode }) {
  const [open, setOpen] = useState(false), phone = usePhone();
  const ref = useDismiss<HTMLSpanElement>(open && !phone, () => setOpen(false));
  const z = small ? 17 : 19;
  const share = canShare && !small && !!navigator.mediaDevices?.getDisplayMedia;
  return (
    <div className={'rm-ctl' + (small ? ' small' : '')} role="toolbar" aria-label="Call controls">
      <button type="button" className={s.mic ? '' : 'off'} aria-label={s.mic ? 'Turn off your microphone' : 'Turn on your microphone'} data-tip={s.mic ? tipOf('Microphone off', 'mute') : 'Microphone on'} onClick={toggleMic}><Ic n={s.mic ? 'mic' : 'micOff'} s={z} /></button>
      <button type="button" className={s.cam ? '' : small ? '' : 'off'} aria-label={s.cam ? 'Turn off your camera' : 'Turn on your camera'} data-tip={tipOf(s.cam ? 'Camera off' : 'Camera on', 'camera')} onClick={toggleCam}><Ic n={s.cam ? 'cam' : 'camOff'} s={z} /></button>
      {share && <button type="button" className={s.sharing ? 'on' : ''} aria-pressed={s.sharing} aria-label={s.sharing ? 'Stop sharing your screen' : 'Share your screen'} data-tip={s.sharing ? 'Stop sharing' : 'Share your screen'} onClick={toggleShare}><Ic n="share" s={z} /></button>}
      {extra}
      {/* Lesson recording mounts here: its button, beside the other call controls. */}
      {record}
      {!plain && <span className="rm-more ks-light" ref={ref}>
        <button type="button" className={open ? 'on' : ''} aria-haspopup="menu" aria-expanded={open} aria-label="More" data-tip="More" onClick={() => setOpen((o) => !o)}><Ic n="more" s={z} /></button>
        {open && <MoreMenu s={s} call={call} close={() => setOpen(false)} rows={rows}>{more}</MoreMenu>}
      </span>}
      {last}
    </div>
  );
}

// Answers ------------------------------------------------------------------------
type Token = string | { id: string };
// The last lines of a task that have gaps in them, so an answer reads as a sentence.
function answerLines(content: JSONContent | null | undefined): Token[][] {
  const out: Token[][] = [];
  const walk = (n: JSONContent) => {
    const kids = n.content ?? [];
    if (kids.some((k) => (k.type === 'gap' || k.type === 'dropgap') && k.attrs?.id && !k.attrs.example)) out.push(kids.flatMap((k): Token[] => (k.text ? [k.text] : (k.type === 'gap' || k.type === 'dropgap') && k.attrs?.id ? [{ id: String(k.attrs.id) }] : [])));
    else kids.forEach(walk);
  };
  if (content) walk(content);
  return out;
}
// The learners' copy (openCopy), with what is shown now (keptPlaces.ts).
const publicOf = (content: JSONContent | null | undefined) => (content ? shownContent(content) : null);
export function workOf(content: JSONContent | null | undefined, key: AnswerKey | undefined, r: Responses | undefined, at?: number): Work {
  const qs = questionIds(publicOf(content), shownAnswers(content, r ?? {})).filter((q) => q.type !== 'reflect'), marks = key && keyWithSame(content, key);
  const now = standing(content, r ?? {}), answered = qs.filter((q) => isAnswered(now[q.id])).length;
  const s = qs.map((q) => scoreQuestion(marks?.[q.id], r?.[q.id])).reduce((a, b) => ({ got: a.got + b.got, max: a.max + b.max }), { got: 0, max: 0 });
  return { answered, of: qs.length, right: qs.length && answered === qs.length && s.max > 0 ? s.got === s.max : null, at };
}
// The answer in a few words: “Thursday, 4 p.m.”
export function answerText(content: JSONContent | null | undefined, r: Responses | undefined): string {
  const c = publicOf(content);
  const nodes = nodesById(c), now = shownAnswers(content, r ?? {});
  const all = questionIds(c, now).map((q) => answerLabel(nodes[q.id], now[q.id])).filter(Boolean);
  return all.length > 4 ? `${all.slice(0, 4).join(', ')}…` : all.join(', ');
}
export function rightText(content: JSONContent | null | undefined, key: AnswerKey | undefined): string {
  if (!key) return '';
  const out = questionIds(publicOf(content)).map((q) => {
    const k = key[q.id];
    return k?.kind === 'gap' ? k.answers[0] : k?.kind === 'drop' || k?.kind === 'order' ? k.answer : '';
  });
  return out.length && out.every(Boolean) && out.length <= 4 ? out.join(', ') : '';
}
export function AnswerLine({ content, responses }: { content: JSONContent | null | undefined; responses?: Responses }) {
  const lines = answerLines(publicOf(content));
  if (lines.length && lines.length <= 3) {
    const nodes = nodesById(publicOf(content));
    // A full stop after the last gap would only wrap on its own.
    const line = lines[lines.length - 1];
    const last = line[line.length - 1];
    return <span className="rm-line">{(typeof last === 'string' && /^\s*[.!?]?\s*$/.test(last) ? line.slice(0, -1) : line).map((t, i) => (typeof t === 'string' ? <span key={i}>{t}</span> : <b key={i} className="rm-gap">{answerLabel(nodes[t.id], responses?.[t.id]) || '\u00a0'}</b>))}</span>;
  }
  const w = workOf(content, undefined, responses);
  const text = answerText(content, responses);
  return <span className="rm-line plain">{w.of ? `${w.answered} of ${w.of} answered` : 'No questions in this task'}{text && w.of <= 4 ? <span className="rm-soft">{text}</span> : null}</span>;
}
export const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return s < 5 ? 'just now' : `${s} seconds ago`;
  const m = Math.round(s / 60);
  return m === 1 ? '1 minute ago' : m < 60 ? `${m} minutes ago` : 'a while ago';
};
