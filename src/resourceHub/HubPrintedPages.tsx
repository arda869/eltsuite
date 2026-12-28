import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EnlargeButton } from '../components/Enlarge';
import { PictureViewer } from '../components/PictureViewer';
import { PrintedSheet } from '../components/PrintedSheet';
import { usePhone } from '../lib/useMedia';
import type { Density } from '../lib/worksheet';
import type { HubActivity, HubCollection } from './catalog';
import { allPages, type PagePictures } from './hubPages';
import { teacherSheetHtml } from './ResourceLessonPdf';
import './hubPreview.css';

// An activity's printed pages, in the Hub's Preview window and on its public page: the learner pages, and
// the teacher's notes and answers. All of them are the print itself.

export type Zoom = 'width' | 'page' | '50' | '75' | '100';
const PAGE_RATIO = 297 / 210;
const PAGE_PX = 794; // an A4 page at 100%

/** The learner pages, side by side, at the chosen zoom. */
export function Pages({ activity, collection, density = 'cozy', zoom = 'width', onCount }: { activity: HubActivity; collection?: HubCollection; density?: Density; zoom?: Zoom; onCount?: (count: number) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [pictures, setPictures] = useState<PagePictures | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 900, h: 700 });
  const phone = usePhone(), [open, setOpen] = useState(-1);
  const all = pictures?.pages ?? [], page = (index: number) => `Page ${index + 1} of ${pictures?.count ?? 0}`, to = (index: number) => (all[index] ? () => setOpen(index) : undefined);
  useEffect(() => {
    let live = true;
    setPictures(undefined); setFailed(false);
    allPages(activity, collection, density).then(found => { if (live) { setPictures(found); onCount?.(found?.count ?? 0); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [activity.id, activity.publishedAt, density]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Fit width: two pages fill the width. Fit page: a whole page fits the height. Or a share of A4 at 100%.
  const width = zoom === 'width' ? (size.w < 560 ? size.w - 24 : Math.max(160, (size.w - 48 - 24) / 2)) : zoom === 'page' ? Math.max(160, (size.h - 48 - 28) / PAGE_RATIO) : PAGE_PX * Number(zoom) / 100;
  return <div ref={stage} className="hb-pv-stage" tabIndex={0} aria-label="The learner pages, as they’ll print">
    {failed ? <p className="hb-muted hb-pv-msg" role="alert">We couldn’t draw the pages. Try again, or use Download PDF.</p>
      : pictures === undefined ? <div className="hb-pv-pages" role="status" aria-label="Drawing the pages…">{[0, 1].map(n => <figure key={n} style={{ width }}><span className="hb-pv-page is-loading" style={{ height: width * PAGE_RATIO }} /></figure>)}</div>
      : !pictures ? <p className="hb-muted hb-pv-msg">This activity has no learner pages yet.</p>
      : <div className="hb-pv-pages">{pictures.pages.map((src, index) => <figure key={index} style={{ width }}>{phone ? <EnlargeButton name={page(index)} onClick={() => setOpen(index)}><img className="hb-pv-page" src={src} alt="" /></EnlargeButton> : <img className="hb-pv-page" src={src} alt={page(index)} />}<figcaption>{index + 1}</figcaption></figure>)}</div>}
    {phone && all[open] && createPortal(<PictureViewer name={page(open)} label={`${page(open)}, larger`} start={2} onClose={() => setOpen(-1)} others={all.length > 1 ? { place: `${open + 1} of ${all.length}`, onPrev: to(open - 1), onNext: to(open + 1) } : undefined}><img src={all[open]} alt={page(open)} /></PictureViewer>, document.body)}
  </div>;
}

/** The teacher's notes or the answers, as they print: the same document Download PDF prints. */
export function TeacherPages({ activity, collection, only, zoom = 'width' }: { activity: HubActivity; collection?: HubCollection; only: 'notes' | 'answers'; zoom?: Zoom }) {
  const stage = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 700 });
  useEffect(() => {
    let live = true;
    setHtml(undefined); setFailed(false);
    teacherSheetHtml(activity, collection, { notes: only === 'notes' }).then(made => { if (live) setHtml(made); }, cause => { console.error('We couldn’t lay out the teacher’s notes', cause); if (live) setFailed(true); });
    return () => { live = false; };
  }, [activity.id, activity.publishedAt, only]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => { const style = getComputedStyle(el); setSize({ w: el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), h: el.clientHeight - 48 }); };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const width = Math.round(size.w < 560 || zoom === 'width' ? Math.min(size.w, 960) : zoom === 'page' ? Math.min(size.w, Math.max(560, size.h / PAGE_RATIO)) : PAGE_PX * Number(zoom) / 100);
  const name = only === 'notes' ? 'Teacher’s notes' : 'Answers';
  return <div ref={stage} className="hb-pv-stage is-sheet" tabIndex={0} aria-label={`${name}, as they print`}>
    {failed ? <p className="hb-muted hb-pv-msg" role="alert">We couldn’t draw the pages. Try again, or use Download PDF.</p>
      : html === null ? <p className="hb-muted hb-pv-msg">There’s nothing here yet.</p>
      : html && width > 0 ? <PrintedSheet html={html} width={width} title={name} />
      : <p className="hb-muted hb-pv-msg" role="status">One moment…</p>}
  </div>;
}
