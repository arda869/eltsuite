import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLogo, SUITE_APPS } from '../components/AppGrid';
import { homeCards, type PublicHubCard } from '../resourceHub/hubPublicShelf';
import { MainButton } from './PublicSite';
import { HubPagePreview, cardMeta, PLACEHOLDER_CARDS } from './PublicHub';
import { DAY_CROP, SHOTS, type Shot } from './shots';
import { Cropped } from './DeviceFrame';
import './home-rest.css';

const still = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// 2.08 One connected teaching day. Five steps on a bee's flight path. A pointer travels the path as
// the page scrolls (never on its own); each step's picture changes on hover, focus or tap.
const DAY: { n: string; id: string; name: string; line: string; before: Shot; after: Shot; flip?: boolean }[] = [
  { n: '01', id: 'd1', name: 'Find', line: 'Search the Hub for something close.', before: SHOTS.d1Before, after: SHOTS.d1After },
  { n: '02', id: 'd2', name: 'Adapt', line: 'Make it fit your learners.', before: SHOTS.d2Before, after: SHOTS.d2After },
  { n: '03', id: 'd3', name: 'Teach or print', line: 'On screen, or on paper.', before: SHOTS.d3Screen, after: SHOTS.d3Paper, flip: true },
  { n: '04', id: 'd4', name: 'Reflect', line: 'Think back on what worked.', before: SHOTS.d4Before, after: SHOTS.d4After },
  { n: '05', id: 'd5', name: 'Track', line: 'See your learners grow.', before: SHOTS.d5Before, after: SHOTS.d5After },
];

type Dot = { x: number; y: number };
// A gentle bee's flight between the steps' dots: soft S-curves, and a small loop on two of the legs.
function beePath(dots: Dot[]): { d: string; at: number[] } {
  if (dots.length < 2) return { d: '', at: [] };
  const parts: string[] = [`M ${dots[0].x} ${dots[0].y}`];
  const probe = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  const at = [0];
  for (let i = 1; i < dots.length; i++) {
    const a = dots[i - 1], b = dots[i], dy = b.y - a.y, sway = (i % 2 ? 1 : -1) * Math.min(160, Math.abs(b.x - a.x) * 0.35 + 60);
    if (i === 2 || i === 4) {
      // Halfway, a small loop, as a bee turns back on itself before going on.
      const m = { x: (a.x + b.x) / 2 + sway * 0.4, y: a.y + dy / 2 };
      parts.push(`C ${a.x + sway} ${a.y + dy * 0.2} ${m.x - sway * 0.3} ${m.y - dy * 0.25} ${m.x} ${m.y}`);
      parts.push(`c 56 -64 104 -8 46 30 c -40 26 -70 -6 -46 -30`);
      parts.push(`C ${m.x + sway * 0.4} ${m.y + dy * 0.2} ${b.x - sway} ${b.y - dy * 0.2} ${b.x} ${b.y}`);
    } else {
      parts.push(`C ${a.x + sway} ${a.y + dy * 0.35} ${b.x - sway} ${b.y - dy * 0.35} ${b.x} ${b.y}`);
    }
    probe.setAttribute('d', parts.join(' '));
    at.push(probe.getTotalLength());
  }
  return { d: parts.join(' '), at };
}

// Both pictures of a step share one crop (in the 1440 × 900 window), zoomed in on what changes.
function DayShot({ step, on, toggle }: { step: typeof DAY[number]; on: boolean; toggle: (v?: boolean) => void }) {
  const [x, y, w, h] = DAY_CROP[step.id];
  const crop = [x * 2, y * 2, w * 2, h * 2] as const, size = [2880, 1800] as const;
  return (
    <button type="button" style={{ aspectRatio: `${w} / ${h}` }} className={'hd-shot' + (step.flip ? ' hd-flip' : '') + (on ? ' on' : '')} aria-pressed={on} aria-label={`${step.name}: see what happens`}
      onMouseEnter={() => toggle(true)} onMouseLeave={() => toggle(false)} onFocus={() => toggle(true)} onBlur={() => toggle(false)}
      onClick={(e) => { if (e.detail === 0 || matchMedia('(hover: none)').matches) toggle(); }}>
      <span className="hd-face hd-before"><Cropped {...step.before} crop={crop} size={size} /></span>
      <span className="hd-face hd-after">{step.flip
        ? <img src={step.after.src} alt={step.after.alt} loading="lazy" decoding="async" draggable={false} />
        : <Cropped {...step.after} crop={crop} size={size} />}</span>
    </button>
  );
}

export function ConnectedDay() {
  const box = useRef<HTMLDivElement>(null);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pathRef = useRef<SVGPathElement>(null);
  const pointer = useRef<SVGGElement>(null);
  const [geo, setGeo] = useState<{ d: string; at: number[]; w: number; h: number; ys: number[] }>({ d: '', at: [], w: 0, h: 0, ys: [] });
  const [on, setOn] = useState<boolean[]>(DAY.map(() => false));
  const [calm] = useState(still);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const dots = dotRefs.current.map((d) => { const b = d!.getBoundingClientRect(); return { x: b.left + b.width / 2 - r.left, y: b.top + b.height / 2 - r.top }; });
      // On a phone the dots line up down the left side, so the path is straight.
      const straight = dots.every((d) => Math.abs(d.x - dots[0].x) < 2);
      const built = straight ? (() => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); const d = `M ${dots[0].x} ${dots[0].y} ` + dots.slice(1).map((o) => `L ${o.x} ${o.y}`).join(' '); const at = dots.map((_, i) => { p.setAttribute('d', `M ${dots[0].x} ${dots[0].y} ` + dots.slice(1, i + 1).map((o) => `L ${o.x} ${o.y}`).join(' ')); return i ? p.getTotalLength() : 0; }); return { d, at }; })() : beePath(dots);
      setGeo({ ...built, w: r.width, h: r.height, ys: dots.map((d) => d.y) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The pointer reaches each step's dot as that step reaches 60% of the way down the window.
  useEffect(() => {
    if (calm || !geo.d) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const el = box.current, path = pathRef.current, g = pointer.current;
      if (!el || !path || !g) return;
      const y = window.innerHeight * 0.6 - el.getBoundingClientRect().top, { ys, at } = geo;
      let len = 0;
      if (y >= ys[ys.length - 1]) len = at[at.length - 1];
      else if (y > ys[0]) { const i = ys.findIndex((v) => v > y); const f = (y - ys[i - 1]) / Math.max(1, ys[i] - ys[i - 1]); len = at[i - 1] + (at[i] - at[i - 1]) * f; }
      const p = path.getPointAtLength(len);
      g.setAttribute('transform', `translate(${p.x} ${p.y})`);
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(place); };
    place();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => { window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); cancelAnimationFrame(frame); };
  }, [geo, calm]);
  return (
    <section className={'hd' + (calm ? ' hd-calm' : '')} aria-labelledby="hd-title">
      <span className="ht-label">From preparation to progress</span>
      <h2 id="hd-title">One connected teaching day.</h2>
      <div className="hd-steps" ref={box}>
        <svg className="hd-path" width={geo.w} height={geo.h} viewBox={`0 0 ${geo.w || 1} ${geo.h || 1}`} aria-hidden="true" focusable="false">
          <path ref={pathRef} d={geo.d} />
          {!calm && geo.d && (
            <g ref={pointer} className="hd-pointer">
              <path d="M0 0 L0 17 L4.6 12.6 L7.6 19.4 L10.4 18.2 L7.4 11.6 L13.4 11.6 Z" />
            </g>
          )}
        </svg>
        <ol>
          {DAY.map((s, i) => (
            <li key={s.n} className="hd-step">
              <div className="hd-text">
                <span className="hd-dot" ref={(d) => { dotRefs.current[i] = d; }} aria-hidden="true" />
                <span className="hd-n">{s.n}</span>
                <h3>{s.name}</h3>
                <p>{s.line}</p>
              </div>
              <DayShot step={s} on={calm || on[i]} toggle={(v) => { if (!calm) setOn((o) => o.map((x, j) => (j === i ? (v ?? !x) : x))); }} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// 2.09 New in the Resource Hub: the newest four ticked “Show on the homepage”. Hidden when there
// are none; in development, marked placeholder cards show where they will go.
export function NewInHub() {
  const [cards, setCards] = useState<PublicHubCard[] | null>(null);
  useEffect(() => { let live = true; homeCards().then((c) => { if (live) setCards(c); }, () => { if (live) setCards([]); }); return () => { live = false; }; }, []);
  const placeholder = cards !== null && !cards.length && import.meta.env.DEV;
  const show = placeholder ? PLACEHOLDER_CARDS : cards ?? [];
  if (!show.length) return null;
  return (
    <section className="nh" aria-labelledby="nh-title">
      <span className="ht-label">Resource Hub</span>
      <h2 id="nh-title">New in the Resource Hub.</h2>
      <p className="ht-lede">We add new activities regularly. Here are the latest.</p>
      <ul className="nh-cards">
        {show.map((c) => (
          <li key={c.id}>
            <Link className="nh-card" to={placeholder ? '/resources' : `/resources/${c.id}`}>
              {placeholder && <span className="nh-placeholder">Placeholder</span>}
              <HubPagePreview card={c} />
              <span className="nh-copy">
                <strong>{c.title}</strong>
                <span className="nh-meta">{cardMeta(c).join(' · ')}</span>
                {c.homeAt && <span className="nh-added">Added {new Date(c.homeAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link className="nh-browse" to="/resources">Browse the Resource Hub</Link>
    </section>
  );
}

// 2.10 The ELT Suite workspace: six apps, and the rest under Show all apps. Each goes to its part of the Tour.
export const TOUR_ANCHOR: Record<string, string> = {
  classes: 'classes', resourcehub: 'resource-hub', collab: 'collab', design: 'designer', recordings: 'recordings', development: 'teachers-companion',
  video: 'video-editor', pdf: 'pdf', rooms: 'rooms', timetable: 'timetable', files: 'my-files', messages: 'messages', colleagues: 'colleagues', home: 'home', guide: 'guide',
};
const FIRST = ['classes', 'resourcehub', 'collab', 'design', 'recordings', 'development'];
const MORE = ['video', 'pdf', 'rooms', 'timetable', 'files', 'messages', 'colleagues', 'home', 'guide'];
const app = (k: string) => SUITE_APPS.find((a) => a.k === k)!;

function AppTile({ k }: { k: string }) {
  const a = app(k);
  return (
    <li>
      <Link className="ws-app" to={`/tour#${TOUR_ANCHOR[k]}`}>
        <AppLogo k={k} size={48} />
        <span><strong>{a.name}</strong><small>{a.about}.</small></span>
      </Link>
    </li>
  );
}

export function Workspace() {
  const [all, setAll] = useState(false);
  return (
    <section className="ws" aria-labelledby="ws-title">
      <span className="ht-label">Made for English teaching</span>
      <h2 id="ws-title">The ELT Suite workspace.</h2>
      <p className="ht-lede">Your teaching tools, working together.</p>
      <ul className="ws-grid">{FIRST.map((k) => <AppTile key={k} k={k} />)}</ul>
      <div className={'ws-more' + (all ? ' open' : '')} id="ws-more" ref={(el) => { if (el) el.inert = !all; }}>
        <div><ul className="ws-grid">{MORE.map((k) => <AppTile key={k} k={k} />)}</ul></div>
      </div>
      <button type="button" className="pub-secondary ws-toggle" aria-expanded={all} aria-controls="ws-more" onClick={() => setAll(!all)}>
        {all ? 'Show fewer apps' : 'Show all apps'}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="ws-chev"><path d="m6 9 6 6 6-6" /></svg>
      </button>
    </section>
  );
}

// 2.11 Closing, on the homepage and the Tour.
export function Closing() {
  return (
    <section className="hc" aria-labelledby="hc-title">
      <h2 id="hc-title">Teach the way you already do, with everything in one place.</h2>
      <MainButton />
      <div className="hc-signed">
        {/* Arda’s photo goes here once supplied (spec D.05): a neutral circle until then. */}
        <span className="hc-photo" role="img" aria-label="Arda" />
        <p>I built ELT Suite for teachers like you. I’d love to hear what you think. — Arda</p>
      </div>
      <Link className="hc-story" to="/about">Read my story</Link>
    </section>
  );
}
