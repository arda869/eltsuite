import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AppLogo } from '../components/AppGrid';
import { UiIcon } from '../components/UiIcon';
import { Closing } from './HomeClosing';
import { PublicLayout } from './PublicSite';
import { PicPanel, type Panel } from './Pic';
import { SHOTS } from './shots';
import './home-top.css';
import './home-rest.css';
import './tour.css';

// 2.16 The Tour: the apps by what a teacher does. Every part and every app has its own anchor
// (/tour#recordings), so a post can link straight to it.
// app: the app’s own icon. icon: a part of an app, drawn as it is in the app.
type Entry = { id: string; name: string; app?: string; icon?: string; lines: string[] };
type Part = { id: string; menu: string; heading: string; shots: Panel[]; entries: Entry[] };

const PARTS: Part[] = [
  { id: 'plan', menu: 'Plan', heading: 'Plan with a clear purpose.', shots: [SHOTS.classes, SHOTS.hub], entries: [
    { id: 'classes', app: 'classes', name: 'Classes', lines: ['Keep each class with its lessons, learners and work.', 'Add your learners’ names. They sign in with the class code and a PIN.'] },
    { id: 'lessons', app: 'lessons', name: 'Lessons', lines: ['Every lesson you make, in your classes and on its own.'] },
    { id: 'lesson-editor', icon: 'edit', name: 'Lesson editor', lines: ['Bring text, questions, pictures and recordings together, with your notes beside each activity.', 'Mark stress and phonemic symbols as you would on the board.', 'See it on Screen and on Paper as you write.'] },
    { id: 'resource-hub', app: 'resourcehub', name: 'Resource Hub', lines: ['Find a ready activity and look through every page.', 'Adapt it for your class, or copy it straight into a lesson.'] },
    { id: 'timetable', app: 'timetable', name: 'Calendar', lines: ['Your classes and meetings, week by week.'] },
    { id: 'home', app: 'home', name: 'Home', lines: ['Your day at a glance, and the work you last opened.'] },
  ] },
  { id: 'make', menu: 'Make materials', heading: 'Make materials that fit your lesson.', shots: [SHOTS.recording, SHOTS.board, SHOTS.balloon], entries: [
    { id: 'media-editor', app: 'media', name: 'Media Editor', lines: ['Record and edit the listening for your lesson, with its script.', 'Each speaker can have their own track and voice.', 'Edit classroom clips and add captions.'] },
    { id: 'pdf', app: 'pdf', name: 'PDF', lines: ['Write on PDFs, alone or with colleagues.', 'Scanned pages become searchable, on your own computer.'] },
    { id: 'communicative-activities', icon: 'board', name: 'Communicative activities', lines: ['Board games, bingo, cards and dominoes, ready to fill with your language.', 'Play them on screen or print them to cut out.'] },
    { id: 'minigames', app: 'minigames', name: 'Minigames', lines: ['Short games for words, sounds and sentences.', 'Put one in a lesson, or share it with a link or a QR code.'] },
    { id: 'my-files', app: 'files', name: 'My Files', lines: ['Your lessons, documents, flashcards and recordings, in folders you choose.'] },
  ] },
  { id: 'teach', menu: 'Teach', heading: 'Teach from the lesson you prepared.', shots: [SHOTS.live, SHOTS.calendar, SHOTS.print], entries: [
    { id: 'teach-live', icon: 'followMe', name: 'Teach live', lines: ['Open your lesson and teach it live.', 'Reveal each step and see learners’ answers as they arrive.'] },
    { id: 'rooms', app: 'timetable', name: 'Video rooms and calls', lines: ['A video room for each class, and calls with a colleague or learner, from your Calendar.'] },
    { id: 'print', icon: 'print', name: 'Print', lines: ['Every lesson becomes professionally designed A4 pages.', 'The answer key and cut-out cards come with it.'] },
  ] },
  { id: 'follow-up', menu: 'Follow up', heading: 'Let learner work inform what comes next.', shots: [SHOTS.results], entries: [
    { id: 'answers', icon: 'answers', name: 'Answers and feedback', lines: ['Look at each answer, add a mark or a comment.', 'Keep good work in a learner’s portfolio.'] },
    { id: 'progress', icon: 'poll', name: 'Class progress', lines: ['Class and learner reports bring results together across lessons, so you can see what to go back to.'] },
    { id: 'people', app: 'people', name: 'People', lines: ['Chat with learners and colleagues, next to the work you’re talking about.', 'See the teachers you work with, and what you share with them.'] },
  ] },
  { id: 'grow', menu: 'Grow', heading: 'Keep your own learning close.', shots: [SHOTS.plan], entries: [
    { id: 'reading-journal', icon: 'notebook', name: 'Reading Journal', lines: ['Keep notes on what you read about teaching.'] },
    { id: 'collab', app: 'collab', name: 'Collab', lines: ['Write documents together, live, with comments and suggestions.', 'Pronunciation marks work there too.'] },
  ] },
];

// Parts of the tour that were two apps before Media Editor and People: links to them still land there.
const MOVED: Record<string, string> = { '#recordings': '#media-editor', '#video-editor': '#media-editor', '#messages': '#people', '#colleagues': '#people' };

export function TourPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { if (MOVED[hash]) navigate('/tour' + MOVED[hash], { replace: true }); }, [hash]); // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState('plan');
  useEffect(() => {
    const io = new IntersectionObserver((rows) => rows.forEach((r) => { if (r.isIntersecting) setAt(r.target.id); }), { rootMargin: '-30% 0px -60% 0px' });
    PARTS.forEach((p) => { const el = document.getElementById(p.id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page tour">
        <header className="tour-intro">
          <h1>Take a look around.</h1>
          <p className="ht-lede">ELT Suite is organised around what you do as a teacher. Jump to the part you’re most curious about.</p>
        </header>
        <nav className="tour-menu" aria-label="Parts of the tour">
          {PARTS.map((p) => <Link key={p.id} to={`/tour#${p.id}`} aria-current={at === p.id ? 'true' : undefined}>{p.menu}</Link>)}
        </nav>
        {PARTS.map((p) => (
          <section key={p.id} id={p.id} className="tour-part" aria-labelledby={p.id + '-title'}>
            <span className="ht-label">{p.menu}</span>
            <h2 id={p.id + '-title'}>{p.heading}</h2>
            <div className="tour-body">
              <ul className="tour-apps">
                {p.entries.map((e) => (
                  <li key={e.id} id={e.id}>
                    {e.app ? <AppLogo k={e.app} size={36} /> : <span className="tour-dot" aria-hidden="true"><UiIcon name={e.icon!} size={20} /></span>}
                    <div><h3>{e.name}</h3>{e.lines.map((l) => <p key={l}>{l}</p>)}</div>
                  </li>
                ))}
              </ul>
              <div className="tour-shots">{p.shots.map((s) => <PicPanel key={s.of.src} {...s} />)}</div>
            </div>
          </section>
        ))}
        <Closing />
      </main>
    </PublicLayout>
  );
}
