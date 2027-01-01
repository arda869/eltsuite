import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { tell } from '../../lib/ask';
import { useMyDocs } from '../../lib/sharedDocs';
import { NSelect } from '../../components/Select';
import { PdfThumb } from '../PdfStack';
import { MAX_PDF, loadPdf, openPdf, pageSizes, type PageSize } from '../pdfData';
import { photosToPdf, type PageOp } from '../pageTools';
import type { Unit } from '../pagePlan';
import { Ic, Panel } from './ui';
import { hintOf, pressed } from '../../lib/shortcuts';
import { openMenuAt } from '../../components/ContextMenu';
import { PhoneMain, PhotoRows, usePhotos } from '../../components/phone';
import { SelectionBar } from '../../components/FileTile';
import { UiIcon } from '../../components/UiIcon';

// Arrange pages: every page as a small picture. Drag to move, choose several, and add pages from anywhere.
export type Arrange = { src: string; rev: number; first: number; pages: PageSize[]; titles: Record<number, string>; units: Unit[]; setUnits: (u: Unit[]) => void; run: (op: PageOp, busy: string, done?: string) => Promise<boolean>; save: (pages: number[]) => void; busy: string; onClose: () => void; pick: number[]; setPick: (p: number[]) => void };

export function ArrangeGrid({ src, rev, first, pages, titles, units, setUnits, run, save, busy, onClose, pick, setPick, addPages }: Arrange & { /** A phone: pages are added from a sheet. */ addPages?: () => void }) {
  const grid = useRef<HTMLOListElement>(null);
  const [drop, setDrop] = useState<number | null>(null), [drag, setDrag] = useState<{ x: number; y: number; n: number } | null>(null);
  const [naming, setNaming] = useState<{ at: number; name: string } | null>(null);
  const last = useRef(0), key = useRef<number | null>(null);
  useEffect(() => { if (key.current !== null) { grid.current?.querySelectorAll<HTMLElement>('.arr-p')[key.current]?.focus(); key.current = null; } }, [rev]);
  const say = (n: number[]) => (n.length === 1 ? `page ${n[0] + 1}` : `${n.length} pages`), S = pick.length ? pick : [];
  const choose = (i: number, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    if (e.shiftKey) { const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)]; setPick(Array.from({ length: b - a + 1 }, (_, k) => a + k)); return; }
    last.current = i;
    setPick(e.ctrlKey || e.metaKey || addPages ? (pick.includes(i) ? pick.filter((p) => p !== i) : [...pick, i].sort((x, y) => x - y)) : pick.length === 1 && pick[0] === i ? [] : [i]);
  };
  const move = async (from: number[], to: number) => {
    const same = from.every((p, k) => p === from[0] + k) && to >= from[0] && to <= from[from.length - 1] + 1;
    if (same || !from.length) return;
    if (await run({ kind: 'move', pages: from, to }, 'Moving…')) { const at = to - from.filter((p) => p < to).length; setPick(from.map((_, k) => at + k)); }
  };
  const turn = (dir: 1 | -1) => void run({ kind: 'rotate', pages: S, dir }, 'Turning…');
  const copy = () => void run({ kind: 'copy', pages: S }, 'Copying…').then((ok) => ok && setPick(S.map((_, k) => Math.max(...S) + 1 + k)));
  const del = () => { if (S.length >= pages.length) return void tell('A PDF needs at least one page.'); void run({ kind: 'delete', pages: S }, 'Deleting…', S.length === 1 ? `Page ${S[0] + 1} deleted.` : `${S.length} pages deleted.`).then((ok) => ok && setPick([])); };
  // Dragging works the same with a mouse, a finger or a pen: hold a picture and move.
  const down = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || busy) return;
    const x0 = e.clientX, y0 = e.clientY, id = e.pointerId, touch = e.pointerType === 'touch', from = pick.includes(i) ? pick : [i];
    let going = false, to = i, held = !touch;
    const wait = touch ? window.setTimeout(() => { held = true; begin(x0, y0); }, 280) : 0;
    const begin = (x: number, y: number) => { going = true; setPick(from); setDrag({ x, y, n: from.length }); };
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (!going) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; if (!held) { window.clearTimeout(wait); return end(ev, true); } begin(ev.clientX, ev.clientY); }
      ev.preventDefault();
      const cells = [...(grid.current?.querySelectorAll<HTMLElement>('.arr-p') ?? [])].map((c) => c.getBoundingClientRect());
      let best = 0, d = Infinity;
      cells.forEach((r, k) => { const k2 = Math.hypot(ev.clientX - (r.left + r.width / 2), (ev.clientY - (r.top + r.height / 2)) * 1.4); if (k2 < d) { d = k2; best = ev.clientX > r.left + r.width / 2 ? k + 1 : k; } });
      to = best;
      setDrop(best); setDrag({ x: ev.clientX, y: ev.clientY, n: from.length });
      const box = grid.current?.closest('.arr')?.getBoundingClientRect();
      if (box) { const el = grid.current!.parentElement!; if (ev.clientY > box.bottom - 48) el.scrollBy(0, 14); else if (ev.clientY < box.top + 96) el.scrollBy(0, -14); }
    };
    const noTouch = (ev: TouchEvent) => { if (going) ev.preventDefault(); };
    const end = (ev: PointerEvent, stop = false) => {
      if (ev.pointerId !== id) return;
      window.clearTimeout(wait);
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', off); window.removeEventListener('touchmove', noTouch);
      if (going && !stop) { swallow.current = true; window.setTimeout(() => (swallow.current = false), 60); void move(from, to); }
      setDrop(null); setDrag(null);
    };
    const up = (ev: PointerEvent) => end(ev), off = (ev: PointerEvent) => end(ev, true);
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', off); window.addEventListener('touchmove', noTouch, { passive: false });
  };
  const swallow = useRef(false);
  const keys = (i: number) => (e: React.KeyboardEvent) => {
    const cells = [...(grid.current?.querySelectorAll<HTMLElement>('.arr-p') ?? [])], cols = cells.filter((c) => Math.abs(c.getBoundingClientRect().top - cells[0].getBoundingClientRect().top) < 40).length || 1;
    const shift = pressed(e.nativeEvent, 'moveUp') ? -1 : pressed(e.nativeEvent, 'moveDown') ? 1 : 0;
    const by = shift || { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (by) {
      e.preventDefault();
      if (shift) { const from = pick.includes(i) ? pick : [i], a = Math.min(...from), z = Math.max(...from), to = by > 0 ? Math.min(pages.length, z + 1 + by) : Math.max(0, a + by); key.current = Math.max(0, Math.min(pages.length - 1, i + by)); void move(from, to); }
      else cells[Math.max(0, Math.min(cells.length - 1, i + by))]?.focus();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && S.length) { e.preventDefault(); del(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setPick(pages.map((_, k) => k)); }
  };
  const name = () => { if (!S.length) return; setNaming({ at: S[0], name: units.find((u) => S[0] + 1 >= u.from && S[0] + 1 <= u.to)?.name ?? '' }); };
  const keepName = () => {
    if (!naming) return;
    const at = naming.at, from = (S.length ? Math.min(...S) : at) + 1, to = (S.length ? Math.max(...S) : at) + 1, n = naming.name.trim();
    // These pages leave any unit they were in.
    const rest = units.flatMap((u) => (u.to < from || u.from > to ? [u] : [...(u.from < from ? [{ ...u, to: from - 1 }] : []), ...(u.to > to ? [{ ...u, from: to + 1 }] : [])]));
    setUnits(n ? [...rest, { name: n, from, to }] : rest);
    setNaming(null);
  };
  const hand = !!addPages, one = (by: -1 | 1) => { if (S.length) void move(S, by < 0 ? Math.max(0, S[0] - 1) : Math.min(pages.length, S[S.length - 1] + 2)); };
  return (
    <div className="arr" role="region" aria-label="Arrange pages">
      <div className="arr-bar" role="toolbar" aria-label="Actions for the chosen pages">
        <span className="arr-say"><b>{S.length && !hand ? `${S.length} of ${pages.length} chosen` : `${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`}</b><span>{busy || (hand ? S.length ? 'Hold a page to move it' : 'Tap a page to choose. Hold a page to move.' : S.length ? 'Drag to move, or choose an action' : 'Drag a page to another place, or click a page to choose it')}</span></span>
        {!hand && ([['left', 'Turn left', () => turn(-1)], ['right', 'Turn right', () => turn(1)], ['copy', 'Copy', copy], ['save', 'Save as a new PDF', () => save(S)], ['unit', 'Unit name', name], ['bin', 'Delete', del]] as const).map(([n, l, f]) => <button key={n} type="button" className="btn small-btn" disabled={!S.length || !!busy} aria-label={`${l}${S.length ? `: ${say(S)}` : ''}`} data-tip={l} onClick={f}><Ic n={n} size={16} /><span>{l}</span></button>)}
        <button type="button" className="btn small-btn primary" onClick={onClose}>Done</button>
      </div>
      {hand && !S.length && <PhoneMain icon="plus" label="Add pages" onClick={addPages!} />}
      {hand && S.length > 0 && !naming && <SelectionBar label="Actions for the chosen pages" picks={{ sel: new Set(S.map(String)), clear: () => setPick([]), all: () => setPick(pages.map((_, k) => k)) }}>
        <button type="button" className="btn" disabled={!!busy || S[0] < 1} onClick={() => one(-1)}><UiIcon name="prev" size={22} />Earlier</button>
        <button type="button" className="btn" disabled={!!busy || S[S.length - 1] > pages.length - 2} onClick={() => one(1)}><UiIcon name="next" size={22} />Later</button>
        <button type="button" className="btn" disabled={!!busy} onClick={() => turn(1)}><Ic n="right" size={22} />Turn</button>
        <button type="button" className="btn" disabled={!!busy} onClick={del}><UiIcon name="trash" size={22} />Delete</button>
        <button type="button" className="btn" disabled={!!busy} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [{ label: 'Turn left', drawn: <Ic n="left" size={18} />, onClick: () => turn(-1) }, { label: 'Copy', icon: 'copyall', onClick: copy }, { label: 'Save as a new PDF', drawn: <Ic n="save" size={18} />, onClick: () => save(S) }, { label: 'Name this unit…', drawn: <Ic n="unit" size={18} />, onClick: name }, { label: 'Add pages after…', icon: 'plus', onClick: addPages! }])}><UiIcon name="more" size={22} />More</button>
      </SelectionBar>}
      {naming && <form className="arr-name" onSubmit={(e) => { e.preventDefault(); keepName(); }}><label><span>Name for {say(S.length ? S : [naming.at])}</span><input autoFocus value={naming.name} maxLength={80} placeholder="Unit 3 · Travel" onChange={(e) => setNaming({ ...naming, name: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setNaming(null))} /></label><button type="submit" className="btn small-btn primary">Save</button><button type="button" className="btn small-btn" onClick={() => setNaming(null)}>Cancel</button></form>}
      <div className="arr-scroll">
        <ol ref={grid} className={'arr-grid' + (drag ? ' dragging' : '')}>
          {pages.map((p, i) => {
            const u = units.find((x) => x.from === i + 1);
            return (
              <li key={i} className={(drop === i ? 'before ' : '') + (drop === pages.length && i === pages.length - 1 ? 'after ' : '') + (u ? 'unit' : '')}>
                {u && <span className="arr-unit" title={u.name}>{u.name}</span>}
                <button type="button" className={'arr-p' + (pick.includes(i) ? ' on' : '')} aria-pressed={pick.includes(i)} aria-label={`Page ${i + 1}${titles[i] ? `, ${titles[i]}` : ''}`} aria-describedby="arr-help" onPointerDown={down(i)} onKeyDown={keys(i)} onClick={(e) => { if (!swallow.current) choose(i, e); }}>
                  <PdfThumb src={src} n={i + first} size={p} rev={rev} wide={176} over={i} />
                  <span className="arr-n"><i>{i + 1}</i><span>{titles[i]}</span></span>
                </button>
              </li>
            );
          })}
        </ol>
        <p id="arr-help" className="sr-only">Press Space to choose the page. Press {hintOf('moveUp') ?? 'Alt+↑'} or {hintOf('moveDown') ?? 'Alt+↓'} to move it earlier or later.</p>
      </div>
      {drag && <span className="arr-drag" style={{ left: drag.x + 12, top: drag.y + 12 }}>{drag.n === 1 ? 'Move 1 page' : `Move ${drag.n} pages`}</span>}
    </div>
  );
}

// Pages from another PDF, photos, or empty ones. They go after the chosen page, or at the end.
export function AddPages({ me, fileId, count, pick, run, busy, onClose }: { me: string; fileId: string; count: number; pick: number[]; run: Arrange['run']; busy: string; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null), [shot, setShot] = useState({ at: '', n: 0 });
  const [from, setFrom] = useState<{ name: string; bytes: Uint8Array; pdf: PDFDocumentProxy; sizes: PageSize[] } | null>(null), [some, setSome] = useState<number[]>([]), [say, setSay] = useState(''), [error, setError] = useState('');
  const { mine, withMe } = useMyDocs(me), docs = useMemo(() => [...(mine ?? []), ...(withMe ?? [])].filter((d) => d.kind === 'pdf' && d.id !== fileId), [mine, withMe, fileId]);
  const after = pick.length ? Math.max(...pick) : count - 1, where = pick.length ? `after page ${after + 1}` : 'at the end';
  const take = async (name: string, get: () => Promise<Uint8Array>) => {
    setError(''); setSay('Opening the pages…');
    try { const bytes = await get(), pdf = await openPdf(bytes.slice()); setFrom({ name, bytes, pdf, sizes: await pageSizes(pdf) }); setSome([]); }
    catch (e) { console.error(e); setError(`We couldn’t open “${name}”. The PDF may be damaged or have a password. Try another PDF.`); }
    finally { setSay(''); }
  };
  const put = async (bytes: Uint8Array, pages: number[]) => { if (await run({ kind: 'insert', after, bytes, pages }, 'Adding pages…')) setFrom(null); };
  // Each photo goes in after the one before it, so several pages can be taken one after the other.
  const at = pick.join(), shots = shot.at === at ? shot.n : 0;
  const photos = usePhotos((l) => void photosToPdf(l).then((b) => run({ kind: 'insert', after: photos.phone && pick.length ? after + shots : after, bytes: b, pages: l.map((_, i) => i) }, 'Adding pages…')).then((ok) => { if (ok) setShot({ at, n: shots + l.length }); }).catch(() => setError('We couldn’t use one of those photos. Try JPG or PNG pictures.')), { title: 'Add pages', many: true, label: 'Choose photos' });
  return (
    <Panel icon="plus" title="Add pages" onClose={onClose}>
      <p className="pds-lead">New pages go {pick.length ? where : 'at the end, or after the page you choose'}.</p>
      <button type="button" className="btn pds-big" disabled={!!busy || !!say} onClick={() => file.current?.click()}><Ic n="file" /> Choose a PDF</button>
      {say && <p className="hint" role="status">{say}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {from && (
        <>
          <b className="arr-from">{from.name}</b>
          <span className="arr-some">{from.sizes.slice(0, 60).map((s, i) => <Small key={i} pdf={from.pdf} n={i} size={s} on={some.includes(i)} toggle={() => setSome(some.includes(i) ? some.filter((x) => x !== i) : [...some, i].sort((a, b) => a - b))} />)}</span>
          <button type="button" className="btn primary pds-big" disabled={!!busy} onClick={() => void put(from.bytes, some.length ? some : from.sizes.map((_, i) => i))}>{some.length ? `Add ${some.length} ${some.length === 1 ? 'page' : 'pages'}` : from.sizes.length === 1 ? 'Add the page' : `Add all ${from.sizes.length} pages`}</button>
        </>
      )}
      <h3>Or add</h3>
      <span className="arr-or">
        <button type="button" className="btn" disabled={!!busy} onClick={() => void run({ kind: 'blank', after }, 'Adding a page…')}><Ic n="blank" size={17} /> Blank page</button>
        <button type="button" className="btn" disabled={!!busy} onClick={() => void run({ kind: 'blank', after, paper: 'lined' }, 'Adding a page…')}><Ic n="lined" size={17} /> Lined page</button>
        {!photos.phone && <button type="button" className="btn" disabled={!!busy} onClick={photos.choose}><Ic n="photo" size={17} /> Photos of pages</button>}
      </span>
      {photos.phone && <><PhotoRows photos={photos} again={shots > 0} disabled={!!busy} />{(busy || shots > 0) && <p className="hint" role="status">{busy || (shots === 1 ? '1 photo added.' : `${shots} photos added.`)}</p>}</>}
      {docs.length > 0 && <label className="pds-f"><span>Another PDF from My Files</span><NSelect aria-label="Another PDF from My Files" value="" onChange={(e) => { const d = docs.find((x) => x.id === e.target.value); if (d) void take(d.title || 'PDF', () => loadPdf('file:' + d.id, '', Date.now())); }}><option value="">Choose a PDF…</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.title || 'PDF'}</option>)}</NSelect></label>}
      <input ref={file} type="file" accept="application/pdf,.pdf" hidden aria-label="Choose a PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (f.size > MAX_PDF) return setError(`“${f.name}” is larger than 30 MB. Make it smaller first, for example by saving it with smaller pictures.`); void take(f.name.replace(/\.pdf$/i, ''), async () => new Uint8Array(await f.arrayBuffer())); }} />
      {photos.fields}
    </Panel>
  );
}
function Small({ pdf, n, size, on, toggle }: { pdf: PDFDocumentProxy; n: number; size: PageSize; on: boolean; toggle: () => void }) {
  return <button type="button" className={'arr-small' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Page ${n + 1} of the other PDF`} onClick={toggle}><PageCanvas pdf={pdf} n={n} size={size} wide={76} /><i>{n + 1}</i></button>;
}
// One page of any opened PDF, drawn when it comes into view.
export function PageCanvas({ pdf, n, size, wide }: { pdf: PDFDocumentProxy; n: number; size: PageSize; wide: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let task: { cancel: () => void } | null = null, live = true;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void pdf.getPage(n + 1).then((pg) => {
        if (!live) return;
        const vp = pg.getViewport({ scale: (wide / pg.getViewport({ scale: 1 }).width) * Math.min(2, window.devicePixelRatio || 1) }), c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const t = pg.render({ canvasContext: c.getContext('2d')!, viewport: vp } as Parameters<typeof pg.render>[0]);
        task = t;
        return t.promise.then(() => { if (!live) return; el.width = c.width; el.height = c.height; el.getContext('2d')!.drawImage(c, 0, 0); el.dataset.drawn = '1'; });
      }).catch(() => {});
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => { live = false; io.disconnect(); task?.cancel(); };
  }, [pdf, n, wide]);
  return <canvas ref={ref} className="pdf-thumb" style={{ aspectRatio: `${size.w} / ${size.h}` }} aria-hidden="true" />;
}
