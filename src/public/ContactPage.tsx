import { inApp } from '../lib/native';
import { COMPANY } from './company';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AskForInvitation, LEARN_URL, PublicLayout, SCHOOLS } from './PublicSite';
import { EmailLink, MAIL, mail } from './EmailLink';
import { useSignUpOpen } from '../lib/signup';
import { Faq } from './Faq';
import './contact.css';

export function ContactPage() {
  const open = useSignUpOpen();
  const ways: [string, string, string, string][] = [
    ['Something isn’t working', 'Tell us the page you were on, what you were doing and what happened. A picture of the screen helps. Please leave out learners’ names and work.', 'Tell us about a problem', mail('Help with a problem')],
    ['You have an idea', 'What would make your next lesson easier? The best ideas in ELT Suite come from teachers.', 'Share an idea', mail('An idea for ELT Suite')],
    ['You work in a school', 'Tell us about your teachers and learners, and what you need. We’ll work out a plan with you.', 'Talk to us about your school', SCHOOLS],
    ['You’re worried about someone’s safety', 'If a child is in danger now, call 999 or your local emergency number first. Then tell us, and we’ll act on it before anything else.', 'Report a concern', mail('Safeguarding')],
  ];
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page ct">
        <header className="ct-hero">
          <h1>We’d like to hear from you</h1>
          <p>ELT Suite started with a love of English language teaching, and it gets better when teachers talk to us. Ask a question, tell us what isn’t working, or share an idea.</p>
          <p className="ct-mail"><a href={`mailto:${MAIL}`}>{MAIL}</a><span>This opens your email app.</span></p>
          <p className="ct-post">By post: {COMPANY.name}, {COMPANY.address}</p>
        </header>
        <ul className="ct-ways">
          {ways.map(([h, text, action, href]) => <li key={h}><h2>{h}</h2><p>{text}</p><EmailLink href={href} title={action} hint={text}>{action}</EmailLink></li>)}
        </ul>
        <section className="ct-questions" aria-labelledby="ct-q">
          <h2 id="ct-q">Common questions</h2>
          <Faq list={[
            ['How do I get a teacher account?', open ? <>Choose “Sign up free” at the top of the page and make your account. You don’t need a card.</> : <>Teacher accounts are by invitation for now. <AskForInvitation />, and we’ll email you when there’s a place.</>],
            ['I’m a learner and I can’t get in. What do I do?', <>Ask your teacher first. They can check your name, your class code and your PIN. Then go to <a href={LEARN_URL}>learn.eltsuite.com</a> to join your class.</>],
            ...(inApp() ? [] : [['What does ELT Suite cost?', <>You can start free, for as long as you like. The Teacher plan is £10 a month. <Link to="/pricing">See what’s in each plan</Link>.</>] as [string, ReactNode]]),
            ['Do I have to use AI?', <>No. You can plan, make and teach everything yourself. Where AI can help, you choose when to use it, and you check what it makes. <Link to="/ai-and-your-teaching">Read about AI and your teaching</Link>.</>],
            ['Can I keep using Zoom or Teams?', <>Yes. Put your meeting link in the lesson and teach the way you always do. ELT Suite’s own video is there if you want it.</>],
            ['Can I print my lessons?', <>Yes. Print a lesson or save it as a PDF, with an answer key if you want one. Your learners don’t need to sign in.</>],
            ['Who can see my learners’ work?', <>You can, and so can each learner for their own work. If you teach for a school, its admins can see its classes. <Link to="/privacy">Read how we look after information</Link>.</>],
            ['How do I delete my account?', <>Open Settings, then Delete my account. Download anything you want to keep first.</>],
          ]} />
          <p className="ct-more">Can’t find your answer? <a href={`mailto:${MAIL}`}>Email us</a>.</p>
        </section>
      </main>
    </PublicLayout>
  );
}
