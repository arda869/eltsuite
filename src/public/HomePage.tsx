import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSignUpOpen } from '../lib/signup';
import { homeCards, type PublicHubCard } from '../resourceHub/hubPublicShelf';
import { DeviceFrame } from './DeviceFrame';
import { Closing } from './HomeClosing';
import { HOME_SHOTS as S, type Part, type Picture } from './homeShots';
import { HubPagePreview, cardMeta } from './HubPagePreview';
import { Pic, PicPanel } from './Pic';
import { SHOTS } from './shots';
import { MainButton, PublicLayout } from './PublicSite';
import './home-page.css';
import { Faq } from './Faq';

// The public home page. Every picture is a screenshot of the app (homeShots.ts), never a drawing of it.

// ------------------------------------------------------------------ the hero: one lesson, on screen, on a phone and on paper

const WAYS = [
  ['Online', 'Everyone moves to the same task when you do. You can still use Zoom or Teams for the call, if you like.'],
  ['In class, with phones', 'Learners answer on their phones or laptops. You see their answers as they work.'],
  ['On paper', 'Print the same lesson as a worksheet, with an answer key and your notes.'],
];
function Hero() {
  const open = useSignUpOpen();
  return (
    <section className="hp-hero" aria-labelledby="hp-title">
      <div className="hp-hero-text">
        <h1 id="hp-title">Your English lessons, ready to teach.</h1>
        <p className="hp-lede">Make a lesson once, or start with a ready-made one. Teach it online, on learners’ phones or on paper.</p>
        <div className="hp-actions"><MainButton /><Link className="pub-secondary" to="/resources">Look through a lesson</Link></div>
        <p className="hp-note">{open ? 'Free to start. No card needed.' : 'Free to start. Open by invitation for now: tell us where you teach, and we’ll email you when there’s a place.'}</p>
      </div>
      <div className="hp-wide">
        <div className="hp-three">
          <Pic of={S.path} part={[240, 172, 840, 660]} eager className="hp-three-screen" />
          <Pic of={S.page} eager className="hp-three-page" />
          <DeviceFrame kind="phone" className="hp-three-phone" src={S.phone.src} alt={S.phone.alt} clip={S.phone.clip} />
        </div>
        <div className="hp-ways">{WAYS.map(([h, t]) => <div key={h}><h2>{h}</h2><p>{t}</p></div>)}</div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ teaching live

const Live = () => (
  <section id="live" className="hp-wide hp-section" aria-labelledby="hp-live">
    <div className="hp-head"><h2 id="hp-live">See every answer as it arrives.</h2><p className="hp-lede">When you teach live, each learner’s right and wrong answers appear next to the task. You can see who needs help and what to go over with the class.</p></div>
    <PicPanel {...SHOTS.live} />
  </section>
);

// ------------------------------------------------------------------ activities

const Activities = () => (
  <section id="activities" className="hp-wide hp-section" aria-labelledby="hp-act">
    <div className="hp-head"><h2 id="hp-act">Get your learners talking.</h2><p className="hp-lede">Put your own words and questions into a game. Play it on screen or print it.</p></div>
    <div className="hp-games">
      <div className="hp-game hp-game-wide" data-tone="peach"><div><h3>Board games</h3><p>A winding path, a ring, or snakes and ladders. Roll the die, move and talk.</p></div><Pic of={S.ladders} part={[238, 152, 1186, 600]} phone={[246, 166, 520, 480]} /></div>
      <div className="hp-game" data-tone="rose"><h3>Taboo</h3><p>Describe the word. Don’t say it.</p><Pic of={S.taboo} part={[430, 226, 500, 375]} /></div>
      <div className="hp-game" data-tone="sage"><h3>Dominoes</h3><p>Match the halves to make a line.</p><Pic of={S.dominoes} part={[330, 236, 480, 360]} /></div>
      <div className="hp-game" data-tone="sand"><h3>Cue cards</h3><p>Everyone has a different part.</p><Pic of={S.cue} part={[0, 16, 560, 404]} /></div>
      <div className="hp-game hp-game-wide" data-tone="peach"><div><h3>Minigames</h3><p>Balloon pop, Word bridge and more, with your own words. Share a game with a link or a QR code.</p></div><Pic of={SHOTS.balloon.of} part={[0, 0, 1200, 640]} phone={[60, 0, 1080, 900]} /></div>
    </div>
  </section>
);

// ------------------------------------------------------------------ language

const LANGUAGE: { name: string; line: string; shot: Picture; part: Part }[] = [
  { name: 'Grammar and sounds', line: 'Write in Collab, then label verb forms and word classes. Mark stress, intonation and the schwa, as you would on the board.', shot: S.language, part: [0, 0, 960, 723] },
  { name: 'Timelines for tenses', line: 'Mark events, periods and repeated actions on a timeline, then write the sentence they show.', shot: S.timeline, part: [250, 122, 860, 420] },
  { name: 'Gaps, choices and matching', line: 'Mix all three in one task. Answers are checked for you on screen, and the printed lesson has a key.', shot: S.questions, part: [0, 0, 700, 482] },
  { name: 'Learner A and Learner B', line: 'Make a version for each partner. Each learner sees only their own page.', shot: S.partners, part: [0, 0, 1000, 720] },
];
function Language() {
  const [on, setOn] = useState(0);
  return (
    <section id="language" className="hp-wide hp-section hp-split" aria-labelledby="hp-lang">
      <div>
        <h2 id="hp-lang">Made for English teachers.</h2>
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
    <div className="hp-card" data-tone="sand"><h2>Worksheets you’d be happy to hand out</h2><p>Your lesson prints as clear A4 pages. Change a task, and the page changes too.</p><Pic of={S.paperView} part={[245, 98, 900, 640]} phone={[258, 168, 430, 400]} /></div>
    <div className="hp-card" data-tone="sage"><h2>Make your own listenings</h2><p>Write a script and choose a voice for each speaker, or record your own. Then add it to a lesson.</p><Pic of={S.recording} part={[0, 0, 900, 640]} phone={[0, 54, 600, 480]} /></div>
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
  // The ones anyone can look through come first.
  useEffect(() => { let live = true; homeCards().then((c) => { if (live) setCards([...c].sort((a, b) => Number(!!b.open) - Number(!!a.open)).slice(0, 3)); }, () => { /* The worksheets stay. */ }); return () => { live = false; }; }, []);
  const pageOf = (title: string) => SHEETS.find(([t]) => t === title)?.[2];
  return (
    <section id="hub" className="hp-hub" aria-labelledby="hp-hub">
      <div className="hp-wide">
        <div className="hp-row">
          <div className="hp-head"><h2 id="hp-hub">Start with a ready-made lesson.</h2><p className="hp-lede">{cards.some((c) => c.open) ? 'Open one and see what’s in it. Then change what you like.' : 'Change what you like, then teach it or print it.'}</p></div>
          <Link className="pub-secondary" to="/resources">Browse the Resource Hub</Link>
        </div>
        {/* On a phone the list scrolls sideways. Without links in it, the keyboard needs to reach the list itself. */}
        <ul aria-label="From the Resource Hub" tabIndex={cards.length ? undefined : 0}>
          {cards.length
            ? cards.map((c) => {
              const page = pageOf(c.title);
              return (
                <li key={c.id}><Link className="hp-sheet-link" to={`/resources/${c.id}`}>
                  <span className="hp-sheet"><HubPagePreview card={c} meanwhile={page && <Pic of={page} />} /></span>
                  <strong>{c.title}</strong><small>{cardMeta(c).join(' · ')}</small>
                  {cards.some((x) => x.open) && !c.open && <small>With an account</small>}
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

// ------------------------------------------------------------------ a look for each class

const LOOKS: [name: string, line: string, shot: Picture][] = [
  ['Regular', 'For teenagers and adults.', S.everyday],
  ['Exam Prep', 'Parts, numbered questions and lettered answers, set out like a test paper.', S.exam],
  ['Young learner', 'Bigger words, more room to write and a small picture by each instruction.', S.young],
];
const Looks = () => (
  <section id="classes" className="hp-wide hp-section" aria-labelledby="hp-looks">
    <div className="hp-head"><h2 id="hp-looks">For the class in front of you.</h2><p className="hp-lede">Choose a style for each class. The tasks work the same way, on screen and on paper.</p></div>
    <div className="hp-looks">{LOOKS.map(([h, t, shot]) => <div key={h}><Pic of={shot} /><h3>{h}</h3><p>{t}</p></div>)}</div>
  </section>
);

// ------------------------------------------------------------------ AI, said plainly

const Ai = () => (
  <section id="ai" className="hp-wide hp-section hp-split hp-ai" aria-labelledby="hp-ai">
    <div>
      <h2 id="hp-ai">Want a first draft? AI can help.</h2>
      <p className="hp-lede">Ask for a task and watch AI write a first draft. Change it, or throw it away.</p>
      <ul className="hp-ticks">
        <li>You choose what to add to your lesson.</li>
        <li>You can leave AI out completely.</li>
      </ul>
      <Link className="pub-secondary" to="/ai-and-your-teaching">How AI works here</Link>
    </div>
    <div className="hp-panel" data-tone="peach"><Pic of={S.ai} part={[190, 100, 1080, 660]} phone={[255, 455, 620, 300]} /></div>
  </section>
);

// ------------------------------------------------------------------ questions

function Questions() {
  const open = useSignUpOpen();
  const list = [
    ['How do I get an account?', open ? <>Choose “Sign up free” and make your account. You don’t need a card.</> : <>Teacher accounts are by invitation for now. Ask for one, and we’ll email you when there’s a place.</>],
    ['What does it cost?', <>You can start free, for as long as you like. The Teacher plan is £5 a month, VAT included, with unlimited classes and lessons and the full Resource Hub. With AI, the price is £8 a month. Paid plans aren’t open yet. <Link to="/pricing">See what’s in each plan</Link>.</>],
    ['What do my learners need?', <>A phone, tablet or computer with a browser. You add their names, and they sign in with your class code and a PIN. There’s no app to download.</>],
    ['Can I use it only for printing?', <>Yes. Make a lesson, then print it or save it as a PDF. Your learners don’t need an account.</>],
    ['What happens to my learners’ work?', <>We keep learners’ work with your class until you delete it. We don’t sell information or show adverts. <Link to="/privacy/learners">Read how we look after learners’ work</Link>.</>],
  ] as const;
  return (
    <section id="questions" className="hp-wide hp-section hp-questions" aria-labelledby="hp-q">
      <h2 id="hp-q">Questions teachers ask</h2>
      <Faq list={list} />
    </section>
  );
}

export const HomePage = () => <PublicLayout><main id="public-main" className="pub-design pub-design-home hp"><Hero /><Live /><Hub /><Activities /><Pages /><Looks /><Language /><Ai /><Questions /><Closing /></main></PublicLayout>;
