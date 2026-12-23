import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { AppLogo, SUITE_APPS } from '../components/AppGrid';
import { useSignUpOpen } from '../lib/signup';
import { homeCards, type PublicHubCard } from '../resourceHub/hubPublicShelf';
import { Clip } from './Clip';
import { DeviceFrame } from './DeviceFrame';
import { Closing } from './HomeClosing';
import { HOME_SHOTS as S, type Part, type Picture } from './homeShots';
import { HubPagePreview, cardMeta } from './PublicHub';
import { MainButton, PublicLayout } from './PublicSite';
import './home-page.css';

// The public home page. Every picture is a screenshot of the app (homeShots.ts), never a drawing of it.

const vars = (p: Picture, [x, y, w, h]: Part, k: string) => ({
  [`--${k}r`]: `${w} / ${h}`, [`--${k}w`]: `${(p.w / w) * 100}%`, [`--${k}x`]: `${(-x / w) * 100}%`, [`--${k}y`]: `${(-y / h) * 100}%`,
});
/** A picture, or the part of it that matters. A phone can show a smaller part, so it stays readable. */
function Pic({ of, part, phone, eager, className = '' }: { of: Picture; part?: Part; phone?: Part; eager?: boolean; className?: string }) {
  const all: Part = [0, 0, of.w, of.h];
  const style = { ...vars(of, part ?? all, 'c'), ...vars(of, phone ?? part ?? all, 'p') } as CSSProperties;
  return <span className={('hp-pic ' + className).trim()} style={style}><img src={of.src} alt={of.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />{of.clip && <Clip src={of.clip} />}</span>;
}
const Chevron = () => <svg className="hp-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;

// ------------------------------------------------------------------ the hero: five things to do

const USES: { id: string; name: string; line: string; shot: Picture; phone: Part }[] = [
  { id: 'make', name: 'Make a lesson', line: 'Build it task by task', shot: S.editor, phone: [240, 100, 640, 560] },
  { id: 'teach', name: 'Teach it live', line: 'Everyone on the same task', shot: S.live, phone: [250, 180, 640, 560] },
  { id: 'print', name: 'Print it', line: 'Clean pages, with a key', shot: S.paperView, phone: [250, 150, 620, 542] },
  { id: 'language', name: 'Speaks your language', line: 'Grammar and sound marks', shot: S.language, phone: [80, 104, 1036, 780] },
  { id: 'record', name: 'Record a listening', line: 'A voice for each speaker', shot: S.recording, phone: [0, 80, 640, 560] },
];

function Hero() {
  const open = useSignUpOpen();
  const [on, setOn] = useState(1);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const pick = (i: number) => {
    const n = (i + USES.length) % USES.length;
    setOn(n); tabs.current[n]?.focus();
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); pick(on + step); }
    else if (e.key === 'Home') { e.preventDefault(); pick(0); }
    else if (e.key === 'End') { e.preventDefault(); pick(USES.length - 1); }
  };
  // The other pictures are fetched when someone reaches for the cards, so a choice shows at once.
  const ready = useRef(false);
  const fetchAll = () => { if (!ready.current) { ready.current = true; USES.forEach((u) => { new Image().src = u.shot.src; }); } };
  const use = USES[on];
  return (
    <section className="hp-hero" aria-labelledby="hp-title">
      <div className="hp-hero-text">
        <h1 id="hp-title">The complete teaching workspace.</h1>
        <p className="hp-lede">Find an activity, adapt it for your learners, then teach it live or print it.</p>
        <div className="hp-actions"><MainButton /><Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link></div>
        {open && <p className="hp-note">Free plan. No card needed.</p>}
      </div>
      <div className="hp-wide">
        <div className="hp-uses" role="tablist" aria-label="What you can do" onKeyDown={keys} onPointerEnter={fetchAll} onFocus={fetchAll}>
          {USES.map((u, i) => (
            <button key={u.id} ref={(b) => { tabs.current[i] = b; }} type="button" role="tab" id={`hp-tab-${u.id}`} aria-controls="hp-stage" aria-selected={i === on} tabIndex={i === on ? 0 : -1} onClick={() => setOn(i)}>
              <b>{u.name}</b><span>{u.line}</span>
            </button>
          ))}
        </div>
        <div className="hp-stage" id="hp-stage" role="tabpanel" aria-labelledby={`hp-tab-${use.id}`} tabIndex={0}>
          <Pic key={use.id} of={use.shot} phone={use.phone} eager className="hp-window" />
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ the bar: where you are on the page

const PARTS: [id: string, name: string][] = [['lessons', 'Lessons'], ['activities', 'Activities'], ['language', 'Language'], ['worksheets', 'Worksheets and listening'], ['hub', 'Resource Hub'], ['apps', 'Apps'], ['questions', 'Questions']];

function PartsBar() {
  const [at, setAt] = useState('');
  useEffect(() => {
    let frame = 0;
    const look = () => { frame = 0; setAt(PARTS.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.4).pop()?.[0] ?? ''); };
    const ask = () => { if (!frame) frame = requestAnimationFrame(look); };
    look();
    addEventListener('scroll', ask, { passive: true });
    return () => { removeEventListener('scroll', ask); cancelAnimationFrame(frame); };
  }, []);
  return <nav className="hp-bar" aria-label="On this page">{PARTS.map(([id, name]) => <Link key={id} to={{ hash: id }} aria-current={at === id ? 'true' : undefined}>{name}</Link>)}</nav>;
}

// ------------------------------------------------------------------ one lesson, three ways

const WAYS = [
  ['Online', 'Teach by video, with the lesson beside you. Everyone moves to the same task when you do.'],
  ['In class, with devices', 'Learners answer on their phones, tablets or laptops. You see their answers as they work.'],
  ['In class, with printouts', 'Print the lesson as a worksheet, with an answer key and your notes.'],
];
const Ways = () => (
  <section id="lessons" className="hp-wide hp-section" aria-labelledby="hp-ways">
    <div className="hp-head hp-centre"><h2 id="hp-ways">Make it once. Teach it your way.</h2><p className="hp-lede">The same lesson works in an online class, on learners’ phones and on paper.</p></div>
    <div className="hp-three">
      <Pic of={S.path} className="hp-three-screen" />
      <Pic of={S.page} className="hp-three-page" />
      <DeviceFrame kind="phone" className="hp-three-phone" src={S.phone.src} alt={S.phone.alt} clip={S.phone.clip} />
    </div>
    <div className="hp-ways">{WAYS.map(([h, t]) => <div key={h}><h3>{h}</h3><p>{t}</p></div>)}</div>
  </section>
);

// ------------------------------------------------------------------ activities

const Activities = () => (
  <section id="activities" className="hp-wide hp-section" aria-labelledby="hp-act">
    <div className="hp-head"><h2 id="hp-act">Activities that get learners talking.</h2><p className="hp-lede">Add your own words and questions. Play them on screen or print them.</p></div>
    <div className="hp-games">
      <div className="hp-game hp-game-wide" data-tone="peach"><div><h3>Board games</h3><p>A winding path, a ring, or snakes and ladders. Roll the die, move and talk.</p></div><Pic of={S.ladders} part={[238, 152, 1186, 600]} phone={[250, 232, 520, 420]} /></div>
      <div className="hp-game" data-tone="rose"><h3>Taboo</h3><p>Describe the word. Don’t say it.</p><Pic of={S.taboo} part={[430, 226, 500, 375]} /></div>
      <div className="hp-game" data-tone="sage"><h3>Dominoes</h3><p>Match the halves to make a line.</p><Pic of={S.dominoes} part={[330, 236, 480, 360]} /></div>
      <div className="hp-game" data-tone="sand"><h3>Cue cards</h3><p>Everyone has a different part.</p><Pic of={S.cue} /></div>
    </div>
  </section>
);

// ------------------------------------------------------------------ language

const LANGUAGE: { name: string; line: string; shot: Picture; part: Part }[] = [
  { name: 'Grammar and sounds', line: 'Label verb forms and word classes. Mark stress, intonation and the schwa. It works on any text, the way you would do it on the board.', shot: S.language, part: [80, 104, 1036, 780] },
  { name: 'Timelines for tenses', line: 'Mark events, periods and repeated actions on a line, then write the sentence they show.', shot: S.timeline, part: [394, 130, 870, 677] },
  { name: 'Gaps, choices and matching', line: 'Put them together in one task. Answers are checked for you, on screen and in the printed key.', shot: S.questions, part: [250, 122, 620, 482] },
  { name: 'Learner A and Learner B', line: 'Make a version for each partner. Everyone sees only their own page.', shot: S.partners, part: [250, 122, 640, 498] },
];
function Language() {
  const [on, setOn] = useState(0);
  return (
    <section id="language" className="hp-wide hp-section hp-split" aria-labelledby="hp-lang">
      <div>
        <h2 id="hp-lang">It speaks your language.</h2>
        <div className="hp-choices">
          {LANGUAGE.map((l, i) => (
            <div key={l.name} className={i === on ? 'on' : undefined}>
              <h3><button type="button" aria-expanded={i === on} aria-controls={`hp-lang-${i}`} onClick={() => setOn(i)}>{l.name}</button></h3>
              <p id={`hp-lang-${i}`} hidden={i !== on}>{l.line}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="hp-panel"><Pic key={on} of={LANGUAGE[on].shot} part={LANGUAGE[on].part} /></div>
    </section>
  );
}

const Pages = () => (
  <section id="worksheets" className="hp-wide hp-section hp-two" aria-label="Worksheets and listening">
    <div className="hp-card" data-tone="sand"><h2>Worksheets that look right</h2><p>Your lesson becomes professionally designed A4 pages. Change a task, and the page changes with it.</p><Pic of={S.paperView} part={[245, 98, 900, 640]} phone={[250, 150, 600, 480]} /></div>
    <div className="hp-card" data-tone="sage"><h2>Listenings you make yourself</h2><p>Write the script and give each speaker a voice, or record your own. Then add it to a lesson.</p><Pic of={S.recording} part={[0, 0, 900, 640]} phone={[0, 80, 600, 480]} /></div>
  </section>
);

// ------------------------------------------------------------------ the Resource Hub

// The newest activities a super admin has ticked “Show on the homepage”. Until there are some, three of our worksheets.
const SHEETS: [title: string, line: string, page: Picture][] = [
  ['Have you ever? Snakes and ladders', 'Guess, ask and find out', S.sheet2],
  ['When can we meet?', 'Compare calendars with a partner', S.sheet3],
  ['What would you do?', 'A story with choices to make', S.sheet1],
];
function Hub() {
  const [cards, setCards] = useState<PublicHubCard[]>([]);
  useEffect(() => { let live = true; homeCards().then((c) => { if (live) setCards(c.slice(0, 3)); }, () => { /* The worksheets stay. */ }); return () => { live = false; }; }, []);
  const pageOf = (title: string) => SHEETS.find(([t]) => t === title)?.[2];
  return (
    <section id="hub" className="hp-hub" aria-labelledby="hp-hub">
      <div className="hp-wide">
        <div className="hp-row">
          <div className="hp-head"><h2 id="hp-hub">Start with something ready.</h2><p className="hp-lede">Open an activity from the Resource Hub and change what you like. Then teach it or print it.</p></div>
          <Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link>
        </div>
        {/* On a phone the list scrolls sideways. Without links in it, the keyboard needs to reach the list itself. */}
        <ul aria-label="From the Resource Hub" tabIndex={cards.length ? undefined : 0}>
          {cards.length
            ? cards.map((c) => {
              const page = pageOf(c.title);
              return (
                <li key={c.id}><Link className="hp-sheet-link" to={`/resources/${c.id}`}>
                  <span className="hp-sheet">{page ? <Pic of={page} /> : <HubPagePreview card={c} />}</span>
                  <strong>{c.title}</strong><small>{cardMeta(c).join(' · ')}</small>
                  {!!c.homeAt && <small>Added {new Date(c.homeAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</small>}
                </Link></li>
              );
            })
            : SHEETS.map(([t, line, page]) => <li key={t}><span className="hp-sheet"><Pic of={page} /></span><strong>{t}</strong><small>{line}</small></li>)}
        </ul>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ the apps, each with its part of the Tour

const APPS: [k: string, tour: string][] = [['classes', 'classes'], ['lessons', 'lesson-editor'], ['timetable', 'timetable'], ['files', 'my-files'], ['collab', 'collab'], ['pdf', 'pdf'], ['media', 'media-editor'], ['resourcehub', 'resource-hub'], ['people', 'messages']];
const Apps = () => (
  <section id="apps" className="hp-wide hp-section" aria-labelledby="hp-apps">
    <div className="hp-head"><h2 id="hp-apps">Everything in one place.</h2><p className="hp-lede">Nine apps that work together, with one account.</p></div>
    <ul className="hp-apps">
      {APPS.map(([k, tour]) => {
        const a = SUITE_APPS.find((x) => x.k === k)!;
        return <li key={k}><Link to={`/tour#${tour}`}><AppLogo k={k} size={56} /><span><strong>{a.name}</strong><small>{a.about}</small></span></Link></li>;
      })}
    </ul>
  </section>
);

// ------------------------------------------------------------------ questions

function Questions() {
  const open = useSignUpOpen();
  const [on, setOn] = useState(0);
  const list = [
    ['How do I get an account?', open ? <>Choose “Sign up free” and make your account. You don’t need a card.</> : <>Teacher accounts are by invitation for now. Ask for one, and we’ll email you when there’s a place.</>],
    ['What does it cost?', <>You can start free, for as long as you like. ELT Suite is £10 a month, VAT included, with the full Resource Hub and AI credits every month. <Link to="/pricing">See what’s in each plan</Link>.</>],
    ['What do my learners need?', <>A phone, tablet or computer with a browser. You add their names, and they sign in with your class code and a PIN. There’s no app to download.</>],
    ['Can I use it only for printing?', <>Yes. Make a lesson, then print it or save it as a PDF. Your learners don’t need to sign in.</>],
    ['What happens to my learners’ work?', <>It stays in your class until you delete it. We don’t sell information or show adverts. <Link to="/privacy/learners">Read how we look after learners’ work</Link>.</>],
  ] as const;
  return (
    <section id="questions" className="hp-wide hp-section hp-questions" aria-labelledby="hp-q">
      <h2 id="hp-q">Questions teachers ask</h2>
      <div>
        {list.map(([q, a], i) => (
          <div key={q} className="hp-q">
            <h3><button type="button" aria-expanded={i === on} aria-controls={`hp-q-${i}`} onClick={() => setOn(i === on ? -1 : i)}>{q}<Chevron /></button></h3>
            <p id={`hp-q-${i}`} hidden={i !== on}>{a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export const HomePage = () => <PublicLayout><main id="public-main" className="pub-design pub-design-home hp"><Hero /><PartsBar /><Ways /><Activities /><Language /><Pages /><Hub /><Apps /><Questions /><Closing /></main></PublicLayout>;
