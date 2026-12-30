import { publicPageOpen } from '../lib/viewport';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { Wordmark } from '../components/Wordmark';
import { useAuth } from '../lib/auth';
import { useSignUpOpen } from '../lib/signup';
import { inApp, whichApp } from '../lib/native';
import { useAlwaysLight } from '../lib/theme';
import { useBackCloses } from '../lib/touch';
import { AskForInvitation } from './AskInvitation';
import { EmailLink, mail } from './EmailLink';
import './public.css';
import './public-v2.css';

export const publicLaunch = { checkout: false } as const;

const TITLES: Record<string, string> = { '/': 'Everything you need to teach', '/tour': 'Tour', '/resources': 'Resource Hub', '/schools': 'For schools and teaching teams', '/pricing': 'Pricing', '/about': 'About', '/signin': 'Teacher sign in', '/contact': 'Contact', '/ai-and-your-teaching': 'AI and your teaching', '/accessibility': 'Accessibility statement', '/cookies': 'Cookie policy', '/safeguarding': 'Safeguarding', '/privacy': 'Privacy notice', '/privacy/learners': 'Privacy for learners', '/terms': 'Terms of use', '/acceptable-use': 'Acceptable use', '/security': 'Security', '/services-we-use': 'Services we use', '/data-processing': 'For schools: how we handle data', '/trust': 'Trust and privacy' };
const DESCRIPTION = 'ELT Suite is for English language teachers. Plan lessons, teach them live and see every learner’s answers. Open by invitation.';
const FOOTER: { heading: string; links: [string, string][] }[] = [
  { heading: 'Explore', links: [['/resources', 'Resource Hub'], ['/tour', 'Tour'], ['/pricing', 'Pricing']] },
  { heading: 'ELT Suite', links: [['/about', 'About'], ['/contact', 'Contact']] },
  { heading: 'Trust', links: [['/trust', 'Trust and privacy'], ['/ai-and-your-teaching', 'AI and your teaching'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/cookies', 'Cookie policy'], ['/safeguarding', 'Safeguarding'], ['/accessibility', 'Accessibility']] },
];
// The app has no pages about what ELT Suite is and costs: they are the website's.
// The learners' app has none of the teachers' pages either.
const inAppToo = ([to]: readonly [string, ...unknown[]]) => !inApp() || !['/tour', '/schools', '/pricing', '/about', ...(whichApp() === 'learner' ? ['/resources', '/ai-and-your-teaching'] : [])].includes(to);
const NAV: [string, string, string[]][] = [['/resources', 'Resource Hub', ['/resources']], ['/tour', 'Tour', ['/tour', '/explore']], ['/schools', 'For schools', ['/schools']], ['/pricing', 'Pricing', ['/pricing']]];
export const SCHOOLS = mail('ELT Suite for schools');
export const LEARN_URL = 'https://learn.eltsuite.com/';

export { AskForInvitation };
export const EmailSchools = ({ className, children, ...rest }: { className?: string; children: ReactNode; 'aria-describedby'?: string }) => (
  <EmailLink className={className} href={SCHOOLS} title="ELT Suite for schools" hint="Tell us about your teachers and learners, and what you need. We’ll suggest a plan." {...rest}>{children}</EmailLink>
);

// One setting decides every main button on the public pages: Open sign-up in Super Admin →
// Invitation codes (lib/signup.ts). While it is off the button asks for an invitation (an email to us,
// EmailLink.tsx); once it is on it says "Sign up free" and
// opens the form to make an account (/signin?new).
export function MainButton({ className = '' }: { className?: string }) {
  const cls = ('pub-button pub-main-button ' + className).trim();
  return useSignUpOpen() ? <Link className={cls} to="/signin?new">Sign up free</Link> : <AskForInvitation className={cls} />;
}

// title: what the browser tab says, when it isn't the name of a public page.
// about, found: a page whose address isn't in TITLES (a Resource Hub activity) says what it is, and may be found in a search.
export function PublicLayout({ children, title, about = DESCRIPTION, found = false }: { children: ReactNode; title?: string; about?: string; found?: boolean }) {
  const [menu, setMenu] = useState(false);
  const { user, profile } = useAuth(), inside = !!user && !!profile, learners = whichApp() === 'learner';
  const location = useLocation();
  const toggle = useRef<HTMLButtonElement>(null), header = useRef<HTMLElement>(null);
  // The menu closes with the phone's Back and with a press on the page.
  useBackCloses(menu, () => setMenu(false));
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!header.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [menu]);
  useAlwaysLight();
  useLayoutEffect(publicPageOpen, []); // a phone may zoom a public page
  // Before the page is drawn, so it never takes back a scroll someone has already made.
  useLayoutEffect(() => {
    setMenu(false);
    if (location.hash) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    else window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);
  useEffect(() => {
    document.title = (title ?? TITLES[location.pathname] ?? 'Page not found') + ' — ELT Suite';
    const url = 'https://eltsuite.com' + location.pathname;
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
    canonical.href = url;
    const tags = [['property', 'og:title', document.title], ['property', 'og:description', about], ['property', 'og:url', url], ['name', 'description', about], ['name', 'robots', found || TITLES[location.pathname] ? 'index,follow' : 'noindex,nofollow']];
    for (const [attr, key, value] of tags) {
      let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!meta) { meta = document.createElement('meta'); meta.setAttribute(attr, key); document.head.append(meta); }
      meta.content = value;
    }
    return () => { canonical?.remove(); document.head.querySelector('meta[name="robots"]')?.remove(); };
  }, [location.pathname, title, about, found]);
  return (
    <div className="pub pub-v2">
      <a className="pub-skip" href="#public-main">Skip to content</a>
      <header ref={header} className="pub-header" onKeyDown={(e) => { if (e.key === 'Escape' && menu) { setMenu(false); toggle.current?.focus(); } }}>
        <Link to="/" className="pub-home-link" aria-label="ELT Suite home"><Wordmark /></Link>
        <nav id="public-nav" className={menu ? 'is-open' : ''} aria-label="Main navigation">
          {NAV.filter(inAppToo).map(([to, label, paths]) => <Link key={to} to={to} aria-current={paths.includes(location.pathname) ? 'page' : undefined}>{label}</Link>)}
          <div className="pub-nav-phone">
            {!inside && !learners && <MainButton />}
            {!inside && !learners && <a className="pub-learner" href={LEARN_URL}>Learner? Join a class</a>}
          </div>
        </nav>
        <div className="pub-header-actions">
          {/* Someone signed in who opened a public page (Contact us, Privacy): the way back, not a second sign-in. */}
          {inside ? <Link className="pub-button pub-main-button" to="/">Go to Home</Link> : learners ? <Link className="pub-button pub-main-button" to="/">Join a class</Link> : <>
            <Link className="pub-signin" to="/signin">Sign in</Link>
            <MainButton className="pub-header-main" />
            <a className="pub-learner pub-header-learner" href={LEARN_URL}>Learner? Join a class</a>
          </>}
          {!learners && <button ref={toggle} className="pub-menu" aria-expanded={menu} aria-controls="public-nav" onClick={() => setMenu(!menu)}>{menu ? 'Close menu' : 'Menu'}</button>}
        </div>
      </header>
      {children}
      <footer className="pub-footer">
        <div className="pub-footer-brand">
          <Link to="/" aria-label="ELT Suite home"><Wordmark /></Link>
          {!learners && <p>Plan, teach and share English lessons.</p>}
        </div>
        <nav aria-label="Footer">{FOOTER.filter(({ links }) => links.some(inAppToo)).map(({ heading, links }) => (
          <div className="pub-footer-group" key={heading}><strong>{heading}</strong>
            {links.filter(inAppToo).map(([to, label]) => <Link key={to} to={to}>{label}</Link>)}
            {heading === 'ELT Suite' && !inApp() && <EmailSchools className="pub-schools" aria-describedby="pub-schools-note">For schools</EmailSchools>}
            {heading === 'ELT Suite' && !inApp() && <small id="pub-schools-note">For schools: email us and we’ll suggest a plan.</small>}
          </div>
        ))}</nav>
        <div className="pub-footer-bottom"><span>© {new Date().getFullYear()} ELT Suite</span>{!learners && <span>Learners: join your class at <a href={LEARN_URL}>learn.eltsuite.com</a></span>}</div>
      </footer>
    </div>
  );
}

// ------------------------------------------------------------------ the lesson preview in the demo

// ------------------------------------------------------------------ about and contact

const ABOUT: [string, string[]][] = [
  [
    "Good teaching begins with teachers.",
    [
      "No two classrooms are exactly alike.",
      "Teachers bring their knowledge, judgment, creativity and understanding of their learners to every lesson.",
      "We believe technology should support that expertise, not replace it."
    ]
  ],
  [
    "We believe teachers grow together.",
    [
      "A useful teaching idea often begins with a conversation.",
      "A colleague shares an activity. Someone asks a question. Another teacher offers a different perspective.",
      "We want ELT Suite to make those exchanges easier, connecting teachers' everyday work with opportunities to collaborate and grow professionally."
    ]
  ],
  [
    "Built to grow with teachers.",
    [
      "We're building ELT Suite for the long term.",
      "That means listening to teachers, making thoughtful product decisions and being transparent about the costs of running and improving the platform."
    ]
  ]
];

export function AboutPage() {
  return (
    <PublicLayout>
      <main id="public-main" className="pub-page pub-about">
        <header className="pub-page-hero">
          <span className="pub-kicker">ABOUT ELT SUITE</span>
          <h1>Created out of a love for English language teaching.</h1>
<p>ELT Suite grew from a simple belief: teachers deserve tools that understand their work, and opportunities to learn from one another.</p><p>We're bringing together lesson planning, classroom practice, assessment, materials development and professional learning.</p><p>Our aim is to make these parts of teaching more connected, practical and collaborative.</p></header>
        {ABOUT.map(([h, ps]) => (
          <section key={h} className="pub-split">
            <h2>{h}</h2>
            <div>{ps.map((p) => <p key={p}>{p}</p>)}</div>
          </section>
        ))}
        <section className="pub-mission" aria-label="Mission and vision">
          <div><span className="pub-kicker">OUR MISSION</span><h2 className="sr-only">Our mission</h2><p>To bring the tools, knowledge and collaborative opportunities English language teachers need into one connected space, helping them teach confidently and grow together.</p></div>
          <div><span className="pub-kicker">OUR VISION</span><h2 className="sr-only">Our vision</h2><p>A world where every English language teacher has access to the tools, knowledge and professional community they need to develop their practice.</p></div>
        </section>
        <section className="pub-page-end">
          <h2>Take a closer look.</h2>
          <p>See what ELT Suite does, then try it with your classes.</p>
          <div className="pub-actions"><MainButton /><Link className="pub-secondary" to="/#plan">See what it does</Link></div>
        </section>
      </main>
    </PublicLayout>
  );
}

// ------------------------------------------------------------------ errors

// Pages for people outside: someone signed in sees the same words under their own bar.
export type PublicErrorKind = 'notFound' | 'recapGone' | 'restricted' | 'loadFailed' | 'auth' | 'unavailable';
const ERRORS: Record<PublicErrorKind, { kicker: string; title: string; body: string; action: [string, string] }> = {
  notFound: { kicker: 'PAGE NOT FOUND', title: 'We couldn’t find that page.', body: 'The page may have moved, or the link may be old.', action: ['/', 'Go to the homepage'] },
  recapGone: { kicker: 'LESSON RECAP', title: 'This recap isn’t available.', body: 'The teacher may not have shared it yet, or may have turned this link off. Ask them about it.', action: ['/', 'Go to the homepage'] },
  restricted: { kicker: 'SIGN IN FIRST', title: 'Sign in to see this page.', body: 'Sign in with an account that has access.', action: ['/signin', 'Sign in'] },
  loadFailed: { kicker: 'SOMETHING WENT WRONG', title: 'We couldn’t load this page.', body: 'Check your connection and try again.', action: ['', 'Try again'] },
  auth: { kicker: 'SIGNING IN', title: 'We couldn’t sign you in.', body: 'Your link may have expired, or something went wrong on our side. Try signing in again.', action: ['/signin', 'Sign in'] },
  unavailable: { kicker: 'SORRY', title: 'ELT Suite isn’t available right now.', body: 'Something is wrong on our side. Try again in a few minutes.', action: ['', 'Try again'] },
};

export function PublicError({ restricted = false, kind }: { restricted?: boolean; kind?: PublicErrorKind }) {
  const e = ERRORS[kind ?? (restricted ? 'restricted' : 'notFound')];
  const [to, label] = e.action;
  const { user, profile } = useAuth(), missing = !kind || kind === 'notFound';
  const inside = !!user && !!profile && missing, name = restricted ? 'Not for this account' : 'Page not found';
  useEffect(() => { if (inside) document.title = `${name} · ELT Suite`; }, [inside, name]);
  if (inside) return (
    <div className="shell">
      <TopBar app="home" path={[]} title={name} />
      <main className="dp-msg">
        <h1>{restricted ? 'You can’t open this page' : 'We couldn’t find that page'}</h1>
        <p>{restricted ? 'This page is for teachers.' : e.body}</p>
        <Link className="btn primary" to="/">Go to Home</Link>
      </main>
    </div>
  );
  return (
    <PublicLayout title={kind === 'restricted' || restricted ? 'Sign in' : undefined}>
      <main id="public-main" className="pub-page pub-error">
        <header className="pub-page-hero">
          <span className="pub-kicker">{e.kicker}</span>
          <h1>{e.title}</h1>
          <p>{e.body}</p>
          <div className="pub-actions">
            {to ? <Link className="pub-button" to={to}>{label}</Link> : <button className="pub-button" onClick={() => window.location.reload()}>{label}</button>}
            {to !== '/' && <Link className="pub-secondary" to="/">Go to the homepage</Link>}
          </div>
        </header>
      </main>
    </PublicLayout>
  );
}
