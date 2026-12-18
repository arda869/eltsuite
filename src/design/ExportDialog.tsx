import { useEffect, useMemo, useRef, useState } from 'react';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { pagePrintBox, parseRange, pickPages, pixelSize, rangeText, sizeText, type Format } from './exportPlan';
import { exportFile, saveExport, type ExportJob } from './tools';
import { fontWorks } from './model';
import type { Env, View } from './render';

// Choose pages and format (D02, D03): which pages, as pictures (one, or a ZIP of several), or a PDF for
// screens or for a print shop, with bleed and crop marks. Only the pages chosen are drawn, and on them
// only what the chosen copy shows: nothing from another page can reach the file.

type Copy = 'all' | 'A' | 'B' | 'learner';
const COPY: Record<Copy, { view: View; learner: boolean; name: string }> = {
  all: { view: 'all', learner: false, name: 'Everything' },
  A: { view: 'A', learner: false, name: 'Learner A' },
  B: { view: 'B', learner: false, name: 'Learner B' },
  learner: { view: 'all', learner: true, name: 'Learners’ copy' },
};

export function ExportDialog({ cx, onClose }: { cx: Ctx; onClose: () => void }) {
  const here = Math.max(0, cx.pages.indexOf(cx.page));
  const count = cx.pages.length;
  const [which, setWhich] = useState<'all' | 'this' | 'chosen'>(count > 1 ? 'all' : 'this');
  const [range, setRange] = useState(String(here + 1));
  const [format, setFormat] = useState<Format>('pdf');
  const [scale, setScale] = useState(2);
  const [transparent, setTransparent] = useState(false);
  const [quality, setQuality] = useState(90);
  const [pdfKind, setPdfKind] = useState<'screen' | 'print'>('screen');
  const [bleedRaw, setBleedRaw] = useState('3');
  const bleed = Math.max(0, Math.min(10, Number(bleedRaw) || 0));
  const [marks, setMarks] = useState(true);
  const [copy, setCopy] = useState<Copy>('all');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [anyway, setAnyway] = useState(false);
  const [badFonts, setBadFonts] = useState<string[]>([]);
  const [fontTry, setFontTry] = useState(0);
  const [estimate, setEstimate] = useState<number | null>(null);

  // The pages chosen, counted from 0.
  let rangeError = '';
  let indices: number[] = [];
  if (which === 'all') indices = cx.pages.map((_, i) => i);
  else if (which === 'this') indices = [here];
  else
    try {
      indices = parseRange(range, count);
    } catch (e) {
      rangeError = (e as Error).message === 'Invalid page' ? `Choose pages from 1 to ${count}.` : 'Write page numbers like 1, 3 or 2–4.';
    }
  const key = indices.join(',');
  const c = COPY[copy];
  const picked = useMemo(() => pickPages(cx.pages, cx.els, indices, c.view), [cx.pages, cx.els, key, c.view]); // eslint-disable-line react-hooks/exhaustive-deps
  const env: Env = useMemo(() => ({ imgs: cx.imgs, accent: cx.accent, view: c.view, learner: c.learner }), [cx.imgs, cx.accent, c.view, c.learner]);
  const print = format === 'pdf' && pdfKind === 'print';
  const job: ExportJob = {
    format,
    pages: picked,
    env,
    name: (cx.d.title || 'Design') + (copy === 'all' ? '' : ` – ${c.name}`),
    scale,
    quality: quality / 100,
    transparent,
    pdf: pdfKind,
    bleedMm: print ? bleed : 0,
    marks: print && marks,
  };
  const has = (f: (e: (typeof cx.els)[number]) => boolean) => cx.els.some(f);
  const copies: Copy[] = ['all', ...(has((e) => e.ver === 'A') ? ['A' as const] : []), ...(has((e) => e.ver === 'B') ? ['B' as const] : []), ...(has((e) => e.t === 'label') ? ['learner' as const] : [])];

  // What would be missing from the download: pictures that haven't loaded, fonts that didn't arrive.
  const missing = useMemo(() => {
    const out = new Map<string, string>();
    for (const p of picked)
      for (const e of p.els) {
        const id = e.t === 'image' ? e.img : e.t === 'figure' && e.figure?.kind === 'map' ? e.figure.backgroundImage : undefined;
        if (id && !cx.imgs.has(id)) out.set(id, e.name?.trim() || `a picture on page ${p.n}`);
      }
    return [...out.values()];
  }, [picked, cx.imgs]);
  const fontsUsed = useMemo(() => [...new Set(picked.flatMap((p) => p.els.map((e) => e.font).filter(Boolean) as string[]))].sort().join('|'), [picked]);
  useEffect(() => {
    let on = true;
    const list = fontsUsed.split('|').filter(Boolean);
    void Promise.all(list.map(async (f) => [f, await fontWorks(f, fontTry > 0)] as const)).then((r) => on && setBadFonts(r.filter(([, ok]) => !ok).map(([f]) => f)));
    return () => void (on = false);
  }, [fontsUsed, fontTry]);
  const problems = (missing.length > 0 || badFonts.length > 0) && !anyway;
  // What stops the download is brought into view, so the button never greys out without a reason on screen.
  const problemBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (problems) problemBox.current?.scrollIntoView({ block: 'nearest' });
  }, [problems]);

  // An estimate of the file's size: the first page made as it will be, times the number of pages.
  const settings = `${key}|${format}|${scale}|${transparent}|${quality}|${pdfKind}|${bleed}|${marks}|${copy}`;
  useEffect(() => {
    setEstimate(null);
    if (!picked.length) return;
    let on = true;
    const t = window.setTimeout(() => {
      void exportFile({ ...job, pages: picked.slice(0, 1) })
        .then(({ blob }) => on && setEstimate(blob.size * picked.length))
        .catch(() => on && setEstimate(null));
    }, 450);
    return () => (on = false, window.clearTimeout(t));
  }, [settings, picked, env]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = picked[0]?.page;
  const dims = !first ? '' : format === 'pdf'
    ? (() => {
        const b = pagePrintBox(first, print ? bleed : 0, print && marks);
        const [w, h] = b.trimMm;
        return `${w} × ${h} mm${print ? (bleed ? `, ${bleed} mm bleed` : '') + (marks ? ', crop marks' : '') + ', 300 dots per inch' : ''}`;
      })()
    : (() => {
        const s = pixelSize(first, scale);
        return `${s.w} × ${s.h} px`;
      })();

  const choose = (i: number) => {
    const now = new Set(indices);
    if (now.has(i)) now.delete(i);
    else now.add(i);
    setWhich('chosen');
    setRange(now.size ? rangeText([...now]) : '');
  };
  const go = async () => {
    if (!picked.length || problems) return;
    setBusy(format === 'pdf' ? 'Making the PDF…' : picked.length > 1 ? 'Making the pictures…' : 'Making the picture…');
    setError('');
    try {
      await saveExport(job);
      onClose();
    } catch {
      setError(print ? 'We couldn’t make the PDF just now. Try fewer pages at a time, or try again. Your design is unchanged.' : 'We couldn’t make the download just now. Try again. Your design is unchanged.');
    } finally {
      setBusy('');
    }
  };
  const fileKind = format === 'pdf' ? 'PDF' : picked.length > 1 ? `ZIP of ${picked.length} pictures` : format.toUpperCase();
  return (
    <DzWindow
      id="dz-export-h"
      title="Choose pages and format"
      onClose={onClose}
      busy={!!busy}
      className="dz-export"
      status={error ? <p className="error" role="alert">{error}</p> : null}
      actions={<><button type="button" className="btn" onClick={onClose} disabled={!!busy}>Cancel</button><button type="button" className="btn primary" disabled={!picked.length || !!busy || problems || !!rangeError} onClick={() => void go()}>{busy || (format === 'pdf' ? 'Download the PDF' : picked.length > 1 ? 'Download the ZIP' : 'Download the picture')}</button></>}
    >
      <div className="dz-win-cols">
        <div className="dz-win-form">
          <fieldset className="dz-radios">
            <legend>Pages</legend>
            {count > 1 && <label><input type="radio" name="dz-which" checked={which === 'all'} onChange={() => setWhich('all')} /><span>All {count} pages</span></label>}
            <label><input type="radio" name="dz-which" checked={which === 'this'} onChange={() => setWhich('this')} /><span>This page ({here + 1}{cx.page.name ? `, ${cx.page.name}` : ''})</span></label>
            {count > 1 && (
              <label className="dz-pick-range">
                <input type="radio" name="dz-which" checked={which === 'chosen'} onChange={() => setWhich('chosen')} /><span>Pages</span>
                <input type="text" value={range} aria-label="Pages to download" placeholder="1, 3–4" aria-invalid={!!rangeError} aria-describedby="dz-range-hint" onFocus={() => setWhich('chosen')} onChange={(e) => (setWhich('chosen'), setRange(e.target.value))} />
              </label>
            )}
            {rangeError ? <p id="dz-range-hint" className="error" role="alert">{rangeError}</p> : count > 1 && <p id="dz-range-hint" className="hint">Write the numbers, like 1, 3–4, or tick the pages you want.</p>}
          </fieldset>
          <fieldset className="dz-radios dz-seg-row">
            <legend>Format</legend>
            {(['pdf', 'png', 'jpg'] as Format[]).map((f) => (
              <label key={f} className={'dz-seg-opt' + (format === f ? ' on' : '')}><input type="radio" name="dz-format" checked={format === f} onChange={() => setFormat(f)} />{f.toUpperCase()}</label>
            ))}
          </fieldset>
          {format === 'pdf' && (
            <fieldset className="dz-radios">
              <legend>PDF for</legend>
              <label><input type="radio" name="dz-pdf" checked={pdfKind === 'screen'} onChange={() => setPdfKind('screen')} /><span>Screens and classroom printing<small>A smaller file, the size of the page. No bleed or marks.</small></span></label>
              <label><input type="radio" name="dz-pdf" checked={pdfKind === 'print'} onChange={() => setPdfKind('print')} /><span>A print shop<small>300 dots per inch, trimmed to the page size.</small></span></label>
              {print && (
                <div className="dz-sub-opts">
                  <label className="dz-field dz-field-row"><span>Bleed</span><input type="number" inputMode="decimal" min={0} max={10} step={0.5} value={bleedRaw} onChange={(e) => setBleedRaw(e.target.value)} onBlur={() => setBleedRaw(String(bleed))} /><em>mm</em></label>
                  <label className="dz-check"><input type="checkbox" checked={marks} onChange={(e) => setMarks(e.target.checked)} /><span>Crop marks<small>Lines outside the page that show where to cut.</small></span></label>
                </div>
              )}
            </fieldset>
          )}
          {format !== 'pdf' && (
            <fieldset className="dz-radios">
              <legend>Picture</legend>
              <label className="dz-field dz-field-row"><span>Size</span>
                <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                  <option value={1}>1 × (as on the page)</option>
                  <option value={2}>2 × (sharp)</option>
                  <option value={3}>3 × (very sharp)</option>
                </select>
              </label>
              {format === 'png' && <label className="dz-check"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} /><span>See-through background<small>The page colour is left out. White things stay white.</small></span></label>}
              {format === 'jpg' && <label className="dz-field dz-field-row"><span>Quality</span><input type="range" min={50} max={100} step={5} value={quality} onChange={(e) => setQuality(Number(e.target.value))} aria-valuetext={`${quality}%`} /><em>{quality}%</em></label>}
            </fieldset>
          )}
          {copies.length > 1 && (
            <label className="dz-field dz-field-row"><span>Copy</span>
              <select value={copy} onChange={(e) => setCopy(e.target.value as Copy)}>
                {copies.map((k) => <option key={k} value={k}>{COPY[k].name}{k === 'learner' ? ' (labels become lines)' : ''}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="dz-win-side">
          <p className="dz-sel-sum" role="status">
            <strong>{picked.length ? `${picked.length} of ${count} ${count === 1 ? 'page' : 'pages'}` : 'No pages chosen'}</strong>
            <span>{fileKind}{dims ? ` · ${dims}` : ''}</span>
            <span>{estimate === null ? (picked.length ? 'Working out the size…' : '') : `About ${sizeText(estimate)}`}</span>
          </p>
          <ul className="dz-thumbs" aria-label="Pages in the download">
            {cx.pages.map((p, i) => {
              const on = indices.includes(i);
              return (
                <li key={p.id} className={on ? 'on' : 'off'}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => choose(i)} aria-label={`Page ${i + 1}${p.name ? `, ${p.name}` : ''}`} />
                    {on ? <PagePreview page={p} els={picked.find((x) => x.n === i + 1)?.els ?? []} env={env} max={92} label={`Page ${i + 1}, in the download`} /> : <span className="dz-thumb-out" style={{ aspectRatio: `${p.w} / ${p.h}` }}>Not in the download</span>}
                    <span className="dz-thumb-name">{i + 1}{p.name ? ` · ${p.name}` : ''}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {problems && (
        <div ref={problemBox} className="dz-problem" role="alert">
          {missing.length > 0 && <p>{missing.length === 1 ? `A picture hasn’t loaded (${missing[0]}). It would be missing from the download.` : `${missing.length} pictures haven’t loaded (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '…' : ''}). They would be missing from the download.`}</p>}
          {badFonts.length > 0 && <p>{badFonts.length === 1 ? `The font “${badFonts[0]}” couldn’t load, so its words would be in a standard font.` : `The fonts ${badFonts.map((f) => `“${f}”`).join(', ')} couldn’t load, so their words would be in a standard font.`}</p>}
          <div className="dz-problem-acts">
            <button type="button" className="btn" onClick={() => (cx.retryPictures(), setFontTry((n) => n + 1))}>Try again</button>
            <button type="button" className="btn" onClick={() => setAnyway(true)}>Download anyway</button>
          </div>
        </div>
      )}
    </DzWindow>
  );
}
