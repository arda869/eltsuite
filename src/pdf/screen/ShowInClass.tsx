import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { LiveState } from '../../lib/live';
import { INK_COLORS, HIGHLIGHTS, InkBar, PresentInk, type InkMode } from '../../components/PresentInk';
import { moreTime } from '../../lib/liveTimer';
import { TimerChip, TimerMenu } from '../../components/LiveExtras';
import { openPdf } from '../pdfData';
import { learnersCopy, type CopyOf } from './copiesCore';
import type { Exercise } from './exercises';
import { pressed, useShortcutPlace } from '../../lib/shortcuts';
import { Ic } from './ui';

// Show in class: one exercise, large, on this screen only. The page is the learner's copy, so the
// answers aren't on it: each is written over its own gap when the teacher asks for it. Nothing here is
// sent to learners.
export function ShowInClass({ of, list, start, title, onClose }: { of: CopyOf; list: Exercise[]; start: number; title: string; onClose: () => void }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null), [error, setError] = useState(false);
  const [at, setAt] = useState(Math.max(0, start)), [open, setOpen] = useState<Record<string, number>>({}), [some, setSome] = useState<Record<string, string[]>>({});
  const [ink, setInk] = useState<InkMode>('off'), [colour, setColour] = useState(INK_COLORS[0]), [mark, setMark] = useState(HIGHLIGHTS[0]), [clear, setClear] = useState(0);
  const [timer, setTimer] = useState<LiveState['timer']>(), [menu, setMenu] = useState(false);
  const root = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), was = useRef<Element | null>(null);
  const ex = list[at], shown = useMemo(() => new Set(ex ? [...ex.gaps.slice(0, open[ex.key] ?? 0).map((g) => g.id), ...(some[ex.key] ?? [])] : []), [ex, open, some]);
  const next = ex?.gaps.findIndex((g) => !shown.has(g.id)) ?? -1;
  useEffect(() => { let live = true; learnersCopy({ ...of, header: undefined }, of.pages.map((_, i) => i)).then((b) => openPdf(b)).then((p) => live && setPdf(p)).catch((e) => { console.error('show', e); if (live) setError(true); }); return () => { live = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (n: number) => { const g = ex?.gaps[n]; if (g) setSome((s) => ({ ...s, [ex.key]: [...(s[ex.key] ?? []), g.id] })); };
  const cover = () => { setOpen((s) => ({ ...s, [ex.key]: 0 })); setSome((s) => ({ ...s, [ex.key]: [] })); };
  const go = (d: number) => setAt((i) => Math.max(0, Math.min(list.length - 1, i + d)));
  // → or a clicker's next button: the next exercise. An answer shows only with Shift+R or its button.
  useShortcutPlace(['pdfShow']);
  const act = useRef<(e: KeyboardEvent) => boolean>(() => false);
  act.current = (e) => {
    if (e.key === 'Escape') { if (menu) setMenu(false); else if (ink !== 'off') setInk('off'); else onClose(); return true; }
    if (pressed(e, 'next')) { go(1); return true; }
    if (pressed(e, 'previous')) { go(-1); return true; }
    if (pressed(e, 'nextAnswer', root.current)) { if (!e.repeat && next >= 0) show(next); return true; }
    if (pressed(e, 'hideAnswers', root.current)) { if (ex) cover(); return true; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { root.current?.querySelector('.sic-stage')?.scrollBy({ top: (e.key === 'ArrowDown' ? 1 : -1) * window.innerHeight * 0.4 }); return true; }
    return false;
  };
  useEffect(() => {
    was.current = document.activeElement;
    root.current?.focus();
    void root.current?.requestFullscreen?.().catch(() => { /* it fills the window instead */ });
    const key = (e: KeyboardEvent) => { if (document.querySelector('.timer-fill[open]') || (e.target as HTMLElement).closest('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key === ' ' && (e.target as HTMLElement).closest('button')) return; if (act.current(e)) { e.preventDefault(); e.stopPropagation(); } };
    const left = () => { if (!document.fullscreenElement && full) onClose(); };
    let full = false;
    const on = () => { if (document.fullscreenElement) full = true; else left(); };
    window.addEventListener('keydown', key, true); document.addEventListener('fullscreenchange', on);
    return () => { window.removeEventListener('keydown', key, true); document.removeEventListener('fullscreenchange', on); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); (was.current as HTMLElement | null)?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const count = ex?.gaps.length ?? 0;
  return createPortal(
    <div ref={root} className="sic" role="dialog" aria-modal="true" aria-label="Show in class" tabIndex={-1}>
      <header><span className="sic-t"><b>{title}</b><span>{ex ? (ex.n ? `${ex.name}${ex.title ? ` · ${ex.title}` : ''}` : ex.name) : ''}</span></span><TimerChip timer={timer} onStop={() => setTimer(undefined)} onAdd={timer?.up ? undefined : () => setTimer((t) => t && moreTime(t, 60, Date.now()))} /></header>
      <main ref={board} className="sic-stage">
        {error ? <p className="sic-say">We couldn’t open this exercise. Close it and try again. Your PDF is safe.</p> : !ex ? <p className="sic-say">There’s nothing to show yet. This PDF has no words we can read.</p> : <Board pdf={pdf} ex={ex} size={of.pages[ex.page]} shown={shown} next={next >= 0 ? ex.gaps[next].id : ''} show={(id) => setSome((s) => ({ ...s, [ex.key]: (s[ex.key] ?? []).includes(id) ? (s[ex.key] ?? []).filter((x) => x !== id) : [...(s[ex.key] ?? []), id] }))} ink={<PresentInk container={board} mode={ink} color={colour} highlight={mark} clearKey={`${ex.key}:${clear}`} />} />}
      </main>
      <InkBar mode={ink} setMode={setInk} color={colour} setColor={setColour} highlight={mark} setHighlight={setMark} onClear={() => setClear((n) => n + 1)} />
      <footer className="sic-bar" role="toolbar" aria-label="Show in class">
        <button type="button" aria-label="Previous exercise" disabled={at <= 0} onClick={() => go(-1)}><Ic n="prev" /></button>
        <span aria-live="polite">{list.length ? `${ex?.n ? 'Exercise ' : ''}${ex?.n || at + 1} of ${ex?.n ? list[list.length - 1].n || list.length : list.length}` : ''}</span>
        <button type="button" aria-label="Next exercise" disabled={at >= list.length - 1} onClick={() => go(1)}><Ic n="next" /></button>
        {count > 0 && <><i /><button type="button" className="main" disabled={next < 0} onClick={() => show(next)}><span>{next < 0 ? 'All shown' : `Show answer ${next + 1}`}</span></button><button type="button" disabled={next < 0} onClick={() => setOpen((s) => ({ ...s, [ex.key]: count }))}><span>Show all</span></button><button type="button" disabled={!shown.size} onClick={cover}><span>Cover again</span></button></>}
        <i />
        <button type="button" aria-pressed={ink !== 'off'} className={ink !== 'off' ? 'on' : ''} onClick={() => setInk(ink === 'off' ? 'pen' : 'off')}><Ic n="draw" /> <span>Draw</span></button>
        <span className="sic-timer"><button type="button" aria-expanded={menu} className={menu || timer ? 'on' : ''} onClick={() => setMenu(!menu)}><Ic n="clock" /> <span>Timer</span></button>{menu && <TimerMenu timer={timer} running={!!timer} up={!!timer?.up} onStart={(s) => { setTimer({ endsAt: Date.now() + s * 1000, total: s } as LiveState['timer']); setMenu(false); }} onCountUp={() => { setTimer({ endsAt: 0, up: true, startedAt: Date.now() } as LiveState['timer']); setMenu(false); }} onAdd={() => setTimer((t) => t && moreTime(t, 60, Date.now()))} onStop={() => { setTimer(undefined); setMenu(false); }} />}</span>
        <i />
        <button type="button" onClick={onClose}><span>Stop showing</span></button>
      </footer>
    </div>,
    document.body,
  );
}
function Board({ pdf, ex, size, shown, next, show, ink }: { next: string; pdf: PDFDocumentProxy | null; ex: Exercise; size: { w: number; h: number }; shown: Set<string>; show: (id: string) => void; ink: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [room, setRoom] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { const el = box.current?.parentElement; if (!el) return; const f = () => setRoom({ w: el.clientWidth, h: el.clientHeight }), ro = new ResizeObserver(f); f(); ro.observe(el); return () => ro.disconnect(); }, []);
  // As large as the screen allows, and never so large that fewer than a few lines fit.
  const pw = ex.view.w * size.w, ph = ex.view.h * size.h, k = Math.min((Math.min(room.w - 48, 1280) - 64) / pw, Math.max((room.h - 24 - 64) / ph, ex.whole ? 0 : 1.9)), w = Math.max(0, pw * k), h = ph * k;
  useEffect(() => {
    if (!pdf || !w || !canvas.current) return;
    let live = true, task: { cancel: () => void } | null = null;
    void pdf.getPage(ex.page + 1).then((pg) => {
      if (!live) return;
      const d = Math.min(2, window.devicePixelRatio || 1), vp = pg.getViewport({ scale: (size.w * k * d) / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas'), g = c.getContext('2d')!;
      c.width = Math.round(w * d); c.height = Math.round(h * d);
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(-ex.view.x * vp.width, -ex.view.y * vp.height);
      const t = pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]);
      task = t;
      return t.promise.then(() => { const to = canvas.current; if (!live || !to) return; to.width = c.width; to.height = c.height; to.getContext('2d')!.drawImage(c, 0, 0); to.dataset.drawn = ex.key; });
    }).catch(() => {});
    return () => { live = false; task?.cancel(); };
  }, [pdf, ex, w, h]); // eslint-disable-line react-hooks/exhaustive-deps
  // The answer just shown and the next one stay in sight.
  useEffect(() => { const el = box.current, on = el?.querySelectorAll('.sic-gap.on'), to = el?.querySelector('.sic-gap.next') ?? on?.[on.length - 1]; if (shown.size && to) to.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); else el?.parentElement?.scrollTo(0, 0); }, [shown, next, ex.key]);
  return (
    <div ref={box} className="sic-board">
      <div className="sic-page" style={{ width: w, height: h }}>
        <canvas ref={canvas} aria-label={`${ex.name}. ${ex.title}`} role="img" />
        {!pdf && <span className="sic-say">One moment…</span>}
        {pdf && ex.gaps.map((g, i) => { const b = ex.blocks.find((x) => x.id === g.block), fs = Math.min((b?.size ?? 12) * k, (g.view.w * size.w * k) / Math.max(1, g.answer.length * 0.54)); return <button key={g.id} type="button" data-gap={g.id} className={'sic-gap' + (shown.has(g.id) ? ' on' : g.id === next ? ' next' : '')} aria-label={shown.has(g.id) ? `Answer ${i + 1}: ${g.answer}` : `Show answer ${i + 1}`} style={{ left: `${((g.view.x - ex.view.x) / ex.view.w) * 100}%`, top: `${((g.view.y - ex.view.y) / ex.view.h) * 100}%`, width: `${(g.view.w / ex.view.w) * 100}%`, height: `${(g.view.h / ex.view.h) * 100}%`, fontSize: fs, ...(g.view.turn ? { transform: `rotate(${g.view.turn}deg)`, transformOrigin: '0 0' } : {}) }} onClick={() => show(g.id)}>{shown.has(g.id) ? g.answer : ''}</button>; })}
      </div>
      {ink}
    </div>
  );
}
