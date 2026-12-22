import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { DeviceFrame } from './DeviceFrame';
import { MainButton } from './PublicSite';
import { useSignUpOpen } from '../lib/signup';
import { HOME, type Shot } from './shots';
import './home-top.css';

// 2.06 The hero: what ELT Suite is, the main button, and one activity three ways (shot H1): the lesson
// editor large enough to read, with the same task on paper and on a learner's phone in front of it.
export function HomeHero() {
  const open = useSignUpOpen();
  return (
    <section className="ht-hero" aria-labelledby="ht-hero-title">
      <div className="ht-hero-text">
        <span className="ht-label">ELT Suite</span>
        <h1 id="ht-hero-title">The complete teaching workspace.</h1>
        <p className="ht-lede">Find an activity, adapt it for your learners, then teach it live or print it.</p>
        <div className="ht-actions">
          <MainButton />
          <Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link>
        </div>
        {open && <p className="ht-note">Free plan. No card needed.</p>}
      </div>
      <div className="ht-hero-visual">
        <DeviceFrame kind="laptop" className="ht-laptop" eager {...HOME.hero} />
        <DeviceFrame kind="paper" className="ht-paper" eager {...HOME.paper} />
        <DeviceFrame kind="phone" className="ht-phone" eager {...HOME.phone} />
      </div>
    </section>
  );
}

const TOOLS = [
  { id: 'pron', name: 'Sounds and stress', caption: 'Mark stress, the schwa, linking and phonemic symbols on any text, the way you would on the board.', shot: HOME.t1, tone: 'peach' },
  { id: 'comm', name: 'Communicative activities', caption: 'Board games, bingo, cards and dominoes, ready to fill with your language.', shot: HOME.t2, tone: 'sage' },
  { id: 'partner', name: 'Partner sheets', caption: 'Make Learner A and Learner B versions of an information gap in one place.', shot: HOME.t3, tone: 'sky' },
  { id: 'paper', name: 'Worksheet view', caption: 'Your lesson becomes A4 pages laid out like a coursebook, in colour or black and white.', shot: HOME.t4, tone: 'sand' },
  { id: 'rec', name: 'Media Editor', caption: 'Make the listening for your lesson, with different voices for each speaker.', shot: HOME.t5, tone: 'lilac' },
  { id: 'assist', name: 'Lesson assistant', caption: 'Ask for a simpler version or a pre-teach stage, and see every change before you keep it.', shot: HOME.t6, tone: 'rose' },
];

// A soft coloured stage with the picture centred on it, as large as fits, at its true proportions.
export function Stage({ shot, tone, className = '' }: { shot: Shot; tone: string; className?: string }) {
  const r = shot.crop ? shot.crop[2] / shot.crop[3] : 1.6;
  return (
    <div className={`ht-stage ${className}`.trim()} data-tone={tone} style={{ '--r': r } as CSSProperties}>
      <div className="ht-stage-in"><DeviceFrame kind="laptop" {...shot} /></div>
    </div>
  );
}

// 2.07 Tools that speak ELT. On a computer, real tabs: the list on the left, the picture on the right
// with its caption, by click or keyboard, no auto-play. On a phone, the same six to swipe through.
export function ToolsThatSpeakElt() {
  const [on, setOn] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const strip = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(0);
  const pick = (i: number) => { const n = (i + TOOLS.length) % TOOLS.length; setOn(n); tabs.current[n]?.focus(); };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); pick(on + step); }
    else if (e.key === 'Home') { e.preventDefault(); pick(0); }
    else if (e.key === 'End') { e.preventDefault(); pick(TOOLS.length - 1); }
  };
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const at = () => setSeen(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener('scroll', at, { passive: true });
    return () => el.removeEventListener('scroll', at);
  }, []);
  const go = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <section className="ht-tools" aria-labelledby="ht-tools-title">
      <span className="ht-label">Made for English teaching</span>
      <h2 id="ht-tools-title">Tools that speak ELT.</h2>
      <p className="ht-lede">Made by an English teacher, for the way English teachers work.</p>
      <div className="ht-tabs">
        <div className="ht-tablist" role="tablist" aria-label="Tools" aria-orientation="vertical" onKeyDown={keys}>
          {TOOLS.map((t, i) => (
            <button key={t.id} ref={(b) => { tabs.current[i] = b; }} type="button" role="tab" id={`ht-tab-${t.id}`} aria-controls={`ht-panel-${t.id}`} aria-selected={i === on} tabIndex={i === on ? 0 : -1} className={i === on ? 'on' : ''} onClick={() => setOn(i)}>
              {t.name}
            </button>
          ))}
        </div>
        <div className="ht-panels">
          {TOOLS.map((t, i) => (
            <div key={t.id} role="tabpanel" id={`ht-panel-${t.id}`} aria-labelledby={`ht-tab-${t.id}`} className={'ht-panel' + (i === on ? ' on' : '')} tabIndex={i === on ? 0 : -1}>
              <Stage shot={t.shot} tone={t.tone} />
              <p>{t.caption}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="ht-swipe">
        <div className="ht-strip" ref={strip} role="group" tabIndex={0} aria-label="Tools, swipe to see more">
          {TOOLS.map((t) => (
            <figure key={t.id} className="ht-card">
              <h3>{t.name}</h3>
              <Stage shot={t.shot} tone={t.tone} />
              <figcaption>{t.caption}</figcaption>
            </figure>
          ))}
        </div>
        <div className="ht-dots">
          {TOOLS.map((t, i) => <button key={t.id} type="button" aria-label={`Show ${t.name}`} aria-current={i === seen ? 'true' : undefined} onClick={() => go(i)} />)}
        </div>
      </div>
    </section>
  );
}
