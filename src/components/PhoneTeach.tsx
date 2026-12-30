import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { shortName } from '../lib/shortNames';
import type { Signal } from '../lib/session';
import { serverNow } from '../lib/serverTime';
import { useSwipe } from '../lib/touch';
import type { ClassTool } from './ClassTools';
import { usePhoneLessonChat } from '../messages/classChat/LessonChat';
import { PhoneSheet, SheetRow } from './phone';
import { usePhoneBar } from './phone/PhoneBar';
import { UiIcon } from './UiIcon';
import './phone-teach.css';

// Teaching live from a phone: the bar under the thumb, the notes over it, and the sheets they open. The page keeps what
// each one does (LessonEditor.tsx); here is only where it is on a phone.

export type TeachSheet = 'need' | 'notes' | 'tools' | 'answers' | 'timer' | 'poll' | 'more' | 'chat';
export type Answers = { shown: number; total: number; some: boolean; onShow: (n: number) => void; onHide: () => void };

const Chev = ({ d }: { d: string }) => <svg className="ui-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const since = (at?: number) => { const n = at ? Math.floor((serverNow() - at) / 60_000) : 0; return n < 1 ? 'Just now' : `For ${n} ${n === 1 ? 'minute' : 'minutes'}`; };

/** The top of the screen: is anyone waiting? */
export function NeedYou({ n, onOpen }: { n: number; onOpen: () => void }) {
  return n ? <button type="button" className="pt-need" aria-label={`${n} ${n === 1 ? 'needs' : 'need'} you. See who`} onClick={onOpen}><UiIcon name="hand" size={18} /><b>{n}</b><span className="pt-more">{n === 1 ? 'needs you' : 'need you'}</span></button> : null;
}

export function PhoneTeach({ sheet, setSheet, look, onPrev, onNext, onClass, classOpen, answers, tools, toolsNote, follow, onFollow, who, video, more, timer, poll, taskName, notes, waiting, onLower, onSee, where }: {
  sheet: TeachSheet | null; setSheet: (s: TeachSheet | null) => void;
  /** The class's colours: a sheet is drawn outside the page. */ look: CSSProperties;
  onPrev?: () => void; onNext?: () => void; onClass: () => void; classOpen: boolean;
  answers: Answers | null; tools: ClassTool[]; toolsNote?: ReactNode;
  follow: boolean; onFollow: () => void; who?: ReactNode; video?: ReactNode; more: ReactNode; timer: ReactNode; poll: ReactNode;
  taskName: string; notes: { first: string; view: ReactNode; edit: ReactNode } | null;
  waiting: (Signal & { id: string })[]; onLower: (id: string) => void; onSee?: (id: string) => void; where: (id: string) => string;
}) {
  usePhoneBar(true);
  const chat = usePhoneLessonChat();
  useLayoutEffect(() => { document.documentElement.setAttribute('data-phone-teach', ''); return () => document.documentElement.removeAttribute('data-phone-teach'); }, []);
  const [one, setOne] = useState(false), [writing, setWriting] = useState(false);
  const strip = useRef<HTMLButtonElement>(null), close = () => setSheet(null), toTools = () => setSheet('tools');
  useEffect(() => { setWriting(sheet === 'notes' && !notes?.first); }, [sheet, taskName]); // eslint-disable-line react-hooks/exhaustive-deps -- nothing written yet: straight to writing
  // The last one was helped: nobody is waiting.
  useEffect(() => { if (sheet === 'need' && !waiting.length) setSheet(null); }, [sheet, waiting.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // The strip comes up with the finger, as a press on it does.
  useSwipe(strip, !!notes, { axis: 'y', can: (way) => way < 0, move: (d) => { if (strip.current) strip.current.style.translate = `0 ${Math.max(-40, Math.min(0, d / 2))}px`; }, end: (way) => { if (strip.current) strip.current.style.translate = ''; if (way < 0) setSheet('notes'); } });
  const a = answers, all = !!a && (a.shown < 0 || a.shown >= a.total), step = one && !!a && !all, hides = !!a && a.some && !step;
  const answer = () => { if (!a) return; if (step) a.onShow(Math.min(a.total, Math.max(0, a.shown) + 1)); else if (a.some) a.onHide(); else a.onShow(-1); };
  const press = (t: ClassTool) => () => { if (t.id === 'timer' || t.id === 'poll') return setSheet(t.id); close(); t.onClick(); };
  const names = waiting.map((w) => w.name);
  return <>
    {notes && <button ref={strip} type="button" className="pt-strip" aria-label={`Your notes. ${notes.first || 'No notes yet'}`} aria-haspopup="dialog" data-swiped onClick={() => setSheet('notes')}><b>Notes</b><span>{notes.first || 'Add notes'}</span></button>}
    {createPortal(
      <div className="pt-bar" role="group" aria-label="Teaching" style={look}>
        <button type="button" disabled={!onPrev} onClick={onPrev}><Chev d="m15 5-7 7 7 7" />Previous</button>
        <button type="button" aria-expanded={classOpen} onClick={onClass}><UiIcon name="groups" size={22} />Your class</button>
        <button type="button" className={hides ? 'is-on' : ''} disabled={!a} onClick={answer}><UiIcon name={hides ? 'hideAnswers' : 'eye'} size={22} />{hides ? 'Hide answers' : step && a!.shown > 0 ? 'Next answer' : 'Show answers'}</button>
        <button type="button" className="is-notes" disabled={!notes} aria-haspopup="dialog" onClick={() => setSheet('notes')}><UiIcon name="notebook" size={22} />Notes{notes?.first && <i className="pt-dot" aria-hidden="true" />}</button>
        <button type="button" aria-label={toolsNote || chat?.count ? ['Tools', toolsNote && 'A timer is on', chat?.count && `${chat.count} new in the class chat`].filter(Boolean).join('. ') : undefined} aria-haspopup="dialog" onClick={() => setSheet('tools')}><UiIcon name="viewGrid" size={22} />{toolsNote ?? 'Tools'}{!!chat?.count && <i className="pt-dot" aria-hidden="true" />}</button>
        <button type="button" className="is-next" disabled={!onNext} onClick={onNext}><Chev d="m9 5 7 7-7 7" />Next</button>
      </div>, document.body)}
    {sheet === 'need' && waiting.length > 0 && (
      <PhoneSheet title={waiting.length === 1 ? `${shortName(waiting[0].name, names)} needs you` : 'Learners who need you'} onClose={close} style={look} className="pt-sheet">
        {waiting.map((w) => {
          const name = shortName(w.name, names), at = where(w.id), time = since(w.hand ? w.handAt : w.stuckAt);
          return <div key={w.id} className="pt-wait"><UiIcon name={w.hand ? 'hand' : 'stuck'} size={22} /><span>{name} {w.hand ? 'has a hand up' : 'asks for help'}<small>{at ? `${at} · ${time[0].toLowerCase()}${time.slice(1)}` : time}</small></span>
            {w.hand || !onSee ? <button type="button" className="btn" aria-label={w.hand ? `Lower ${name}’s hand` : `Seen, ${name}`} onClick={() => onLower(w.id)}>{w.hand ? 'Lower' : 'Seen'}</button> : <button type="button" className="btn" aria-label={`See ${name}’s work`} onClick={() => { close(); onSee(w.id); }}>See work</button>}</div>;
        })}
      </PhoneSheet>
    )}
    {sheet === 'notes' && notes && (
      <PhoneSheet title="Your notes" sub={`${taskName}${/[.!?…]$/.test(taskName) ? '' : '.'} Only you see your notes.`} onClose={close} style={look} className="pt-sheet">
        <div className="pt-notes">
          {writing ? notes.edit : notes.view}
          {writing ? <button type="button" className="btn primary" onClick={() => (notes.first ? setWriting(false) : close())}>Done</button> : <button type="button" className="btn" onClick={() => setWriting(true)}>Edit the notes</button>}
        </div>
      </PhoneSheet>
    )}
    {sheet === 'tools' && (
      <PhoneSheet title="Tools" onClose={close} style={look} className="pt-sheet">
        {video}
        <SheetRow icon="followMe" label="Follow me" hint="Everyone moves to your task" checked={follow} onClick={onFollow} />
        {who}
        {chat && <SheetRow icon="message" label="Class chat" hint={chat.count ? `${chat.count} new` : 'With everybody in this lesson'} end={<Chev d="m9 6 6 6-6 6" />} onClick={() => setSheet('chat')} />}
        {a && a.total > 1 && <SheetRow icon="eye" label="How to show answers" hint={one ? 'One at a time' : 'All at once'} end={<Chev d="m9 6 6 6-6 6" />} onClick={() => setSheet('answers')} />}
        <div className="pt-tiles">
          {tools.map((t) => <button key={t.id} type="button" className={t.on ? 'is-on' : ''} aria-label={t.name ?? t.label} onClick={press(t)}><UiIcon name={t.icon} size={22} /><span>{(t.id === 'timer' && toolsNote) || t.label}</span></button>)}
        </div>
        <SheetRow icon="more" label="More" hint="Groups, the lesson plan, a PDF" end={<Chev d="m9 6 6 6-6 6" />} onClick={() => setSheet('more')} />
      </PhoneSheet>
    )}
    {sheet === 'chat' && chat && <PhoneSheet title="Class chat" onClose={close} back={toTools} style={look} className="lc-sheet">{chat.node}</PhoneSheet>}
    {sheet === 'answers' && a && (
      <PhoneSheet title="How to show answers" onClose={close} back={toTools} style={look} className="pt-sheet">
        <div role="radiogroup" aria-label="How to show answers">
          {([[false, 'All at once', ''], [true, 'One at a time', 'Starts with the first answer']] as const).map(([v, words, hint]) => (
            <button key={words} type="button" role="radio" aria-checked={one === v} className="pho-row" onClick={() => { setOne(v); close(); }}><i className="pt-radio" aria-hidden="true" /><span>{words}{hint && <small>{hint}</small>}</span></button>
          ))}
        </div>
        {step && a.some && <SheetRow icon="hideAnswers" label="Hide answers" hint={`${a.shown} of ${a.total} shown`} onClick={() => { a.onHide(); close(); }} />}
      </PhoneSheet>
    )}
    {sheet === 'timer' && <PhoneSheet title="Timer" onClose={close} back={toTools} style={look} className="pt-sheet">{timer}</PhoneSheet>}
    {sheet === 'poll' && <PhoneSheet title="Poll" onClose={close} back={toTools} style={look} className="pt-sheet">{poll}</PhoneSheet>}
    {sheet === 'more' && <PhoneSheet title="More" onClose={close} back={toTools} style={look} className="pt-sheet"><div className="pt-more-list" onClick={(e) => { if ((e.target as Element).closest('button')) close(); }}>{more}</div></PhoneSheet>}
  </>;
}
