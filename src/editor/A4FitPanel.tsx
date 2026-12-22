import { useEffect, useMemo, useRef, useState } from 'react';
import { NSelect } from '../components/Select';
import type { SuiteScriptBundle } from '../lib/suiteScriptBundle';
import { a4ExportTasks, a4Images, applyImagePlacement, type A4Image } from '../lib/a4Fit';
import { flattenWithSections } from '../lib/worksheet';
import { worksheetHtml } from '../lib/worksheetHtml';
import { sheetPictures } from '../lib/sheetMedia';
import { paperPlacement, type PaperPlacement } from '../lib/paperPlacement';
import type { WorksheetMeasure, PaperComponentMeasure } from '../lib/worksheetMeasure';
import { resolveSuiteScriptReference } from '../lib/suiteScriptReferences';
import { audioUrl } from '../lib/media';
import { loadAnyFile } from '../lib/fileStore';
import './a4-fit.css';

const round = (number: number) => Math.round(number * 10) / 10;
const asDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });

async function imageSource(image: A4Image, classId: string): Promise<string> {
  if (image.source) return image.source;
  if (!image.reference) return '';
  const source = await resolveSuiteScriptReference(image.reference, classId ? { mode: 'class', classId } : { mode: 'private' });
  if (source.kind === 'archive' && source.home) return audioUrl(source.home.classId, source.home.mediaId);
  if (source.kind === 'sharedDoc' && source.itemType === 'file' && source.mime?.startsWith('image/')) return asDataUrl(await loadAnyFile(source.sourceId));
  throw Error('This reference is not a picture available for this preview.');
}

export function A4FitPanel({ bundle, classId = '', onApply, onSelectComponent }: { bundle: SuiteScriptBundle | null; classId?: string; onApply?: (bundle: SuiteScriptBundle) => void; onSelectComponent?: (id: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const reportId = useRef('');
  const completedId = useRef('');
  const [html, setHtml] = useState('');
  const [report, setReport] = useState<WorksheetMeasure | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [selected, setSelected] = useState('');
  const [placement, setPlacement] = useState<PaperPlacement | null>(null);
  const [pageLimit, setPageLimit] = useState(1);
  const [mono, setMono] = useState(false);
  const [retry, setRetry] = useState(0);
  const [revisions, setRevisions] = useState<{ bundle: SuiteScriptBundle; label: string }[]>([]);
  const [notice, setNotice] = useState('');
  const images = useMemo(() => bundle ? a4Images(bundle) : [], [bundle]);
  const image = images.find(entry => entry.id === selected);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const data = event.data as WorksheetMeasure;
      if (event.source !== frame.current?.contentWindow || data?.type !== 'eltsuite-worksheet-measure' || data.id !== reportId.current || !Array.isArray(data.pages)) return;
      completedId.current = data.id; setReport(data); setLoading(false); setError('');
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    if (!bundle) { setHtml(''); setReport(null); return; }
    let alive = true;
    setLoading(true); setReport(null); setError('');
    const id = crypto.randomUUID(); reportId.current = id;
    const timer = window.setTimeout(async () => {
      try {
        const missing: string[] = [];
        const sources = Object.fromEntries(await Promise.all(images.map(async entry => {
          if (entry.pending) return [entry.id, ''];
          try { const source = await imageSource(entry, classId); if (!source) missing.push(entry.id); return [entry.id, source]; }
          catch { missing.push(entry.id); return [entry.id, '']; }
        })));
        const rows = flattenWithSections(a4ExportTasks(bundle, sources));
        const media = await sheetPictures(classId, rows);
        if (!alive) return;
        setUnavailable(missing);
        const title = bundle.kind === 'task' ? bundle.task.title : bundle.activity.title;
        const level = bundle.kind === 'activity' ? bundle.activity.level : '';
        let source = worksheetHtml(title, rows, { header: true, key: true, notes: true, qr: false, paper: 'A4', columns: 1, size: 'standard', media, level, className: 'A4 fit preview', mono, fitReportId: id, origin: location.origin });
        const preview = `<style>.toolbar{display:none!important}body{padding:12px 0}.page{outline:1px solid #c9c5be}.fit-selected{outline:2px solid #3567a2!important;outline-offset:3px}</style><script>(function(){function resize(){document.documentElement.style.zoom=Math.min(1,innerWidth/(document.querySelector('.page.land')?1152:824))}(function wait(){resize();if(!window.__laidOut)setTimeout(wait,120)})();addEventListener('resize',resize);addEventListener('message',function(e){if(e.source!==parent||!e.data||e.data.id!==${JSON.stringify(id)}||e.data.type!=='eltsuite-worksheet-select')return;document.querySelectorAll('.fit-selected').forEach(function(x){x.classList.remove('fit-selected')});var nodes=document.querySelectorAll('[data-component-id]');for(var i=0;i<nodes.length;i++)if(nodes[i].dataset.componentId===e.data.componentId){nodes[i].classList.add('fit-selected');nodes[i].scrollIntoView({block:'center'});break;}})})();<\/script>`;
        source = source.replace('</body>', preview + '</body>');
        setHtml(source);
      } catch (cause) { if (alive) { setError((cause as Error).message || 'The worksheet could not be measured.'); setLoading(false); } }
    }, 450);
    const timeout = window.setTimeout(() => { if (alive && completedId.current !== id) { setLoading(false); setError(current => current || 'The worksheet has not finished loading. Check the images and try measuring again.'); } }, 30000);
    return () => { alive = false; window.clearTimeout(timer); window.clearTimeout(timeout); };
  }, [bundle, classId, images, mono, retry]);

  useEffect(() => { const measured = report?.pages.flatMap(page => page.components).find(component => component.kind === 'image' && component.id === image?.id); setPlacement(image ? { ...image.placement, ...(!image.explicit && !image.pending && measured ? { widthMm: round(measured.width), heightMm: round(measured.height) } : {}) } : null); }, [image, report]);
  const components = report?.pages.flatMap(page => page.components) ?? [];
  const overflow = components.filter(component => component.overflowMm > .5);
  const overlaps = components.filter(component => component.overlap);
  const small = components.filter(component => component.fontPt !== undefined && component.fontPt < 10.1);
  const missingImages = components.filter(component => component.missingImage);
  const pending = images.filter(entry => entry.pending);
  const learnerPages = report?.pages.filter(page => page.audience === 'learner') ?? [];
  const tooMany = learnerPages.length > pageLimit;
  const ready = !!report && !loading && !error && !tooMany && !overflow.length && !overlaps.length && !small.length && !pending.length && !unavailable.length && !missingImages.length && report.fontsReady;
  const highlight = (id: string) => {
    onSelectComponent?.(id);
    frame.current?.contentWindow?.postMessage({ type: 'eltsuite-worksheet-select', id: reportId.current, componentId: id }, location.origin);
    if (images.some(entry => entry.id === id)) setSelected(id);
  };
  const change = (key: keyof PaperPlacement, value: number | string | boolean) => setPlacement(current => {
    if (!current) return current;
    const next = { ...current, [key]: value };
    if (current.lockAspect && key === 'widthMm') next.heightMm = round(Number(value) * current.heightMm / current.widthMm);
    if (current.lockAspect && key === 'heightMm') next.widthMm = round(Number(value) * current.widthMm / current.heightMm);
    return next;
  });
  const apply = (value: PaperPlacement) => {
    if (!bundle || !image || !onApply) return;
    try {
      const checked = paperPlacement(value)!;
      const detail = image.placement.minDetailMm;
      if (detail && detail * checked.widthMm / image.placement.widthMm < 3) throw Error('That reduction would make the marked essential detail smaller than 3 mm. Enlarge it or redesign the page.');
      setRevisions(current => [...current.slice(-11), { bundle: structuredClone(bundle), label: `${image.title}: ${image.placement.widthMm} × ${image.placement.heightMm} mm` }]);
      onApply(applyImagePlacement(bundle, image, checked)); setNotice('Placement applied. Measuring the changed worksheet…');
    } catch (cause) { setNotice((cause as Error).message); }
  };
  const problem = (component: PaperComponentMeasure, reason: string) => <li key={`${component.page}-${component.id}-${reason}`}><button type="button" onClick={() => highlight(component.id)}><code>{component.id}</code> · page {component.page}</button><span>{reason}</span></li>;

  return <section className="a4-fit-panel" aria-label="A4 fit">
    <div className="a4-fit-tools"><strong>A4 · 210 × 297 mm</strong><label>Page budget<input aria-label="Learner page budget" type="number" min={1} max={50} value={pageLimit} onChange={event => setPageLimit(Math.max(1, Math.min(50, Number(event.target.value) || 1)))} /></label><label><input type="checkbox" checked={mono} onChange={event => setMono(event.target.checked)} />Black and white</label><button type="button" className="btn ghost small" onClick={() => setRetry(value => value + 1)} disabled={!bundle || loading}>Measure again</button></div>
    {!bundle ? <p className="hint">Fix the SuiteScript errors to measure its worksheet.</p> : <div className="a4-fit-layout">
      <div className="a4-fit-pages">{loading && <p role="status">Loading images and measuring the actual worksheet…</p>}{html && <iframe ref={frame} title="Measured A4 worksheet and private teacher key" srcDoc={html} sandbox="allow-scripts allow-same-origin" />}</div>
      <aside className="a4-fit-inspector">
        <h3>{loading ? 'Measuring…' : ready ? 'Fits the page budget' : 'Check the worksheet'}</h3>
        {error && <p className="error" role="alert">{error}</p>}
        {report && <p className="a4-fit-count">{learnerPages.length} learner page{learnerPages.length === 1 ? '' : 's'} · {report.pages.filter(page => page.audience === 'teacher').length} teacher · {report.pages.filter(page => page.audience === 'worksheet').length} worksheet · {report.pages.filter(page => page.audience === 'cutout').length} to cut out</p>}
        {report && !report.fontsReady && <p className="error">Worksheet fonts have not loaded. Fit is not confirmed.</p>}
        {tooMany && <p className="a4-fit-warning">The learner worksheet uses {learnerPages.length} pages; the budget is {pageLimit}. Adjust a picture, allow more pages or revise the layout. Learning content has not been removed.</p>}
        <ul className="a4-fit-problems">{overflow.map(component => problem(component, `${round(component.overflowMm)} mm outside the printable area`))}{overlaps.map(component => problem(component, `Overlaps ${component.overlap}`))}{small.map(component => problem(component, `Body text is ${round(component.fontPt!)} pt; minimum 10.2 pt`))}{missingImages.map(component => problem(component, 'Image did not load; fit is not confirmed'))}{pending.map(entry => <li key={entry.id}><button type="button" onClick={() => highlight(entry.id)}><code>{entry.id}</code></button><span>Picture to make{entry.variant ? ` · ${entry.variant}` : ''}. Generate or upload it from its brief before printing.</span></li>)}{unavailable.map(id => <li key={id}><code>{id}</code><span>Picture unavailable. Reselect the source file to confirm its fit.</span></li>)}</ul>
        {report && <details><summary>Measured pages</summary><ul className="a4-fit-page-list">{report.pages.map(page => <li key={page.page}><b>{page.page}. {page.label}</b><span>{round(page.freeMm)} mm free at the bottom</span></li>)}</ul></details>}
        {images.length > 0 && <div className="a4-image-inspector"><h4>Picture placement</h4><label>Picture<NSelect value={selected} onChange={event => { setSelected(event.target.value); highlight(event.target.value); }}><option value="">Choose a picture</option>{images.map(entry => <option key={entry.id} value={entry.id}>{entry.title}{entry.variant ? ` · ${entry.variant}` : ''}</option>)}</NSelect></label>
          {image && placement && <><code>{image.id}</code><div className="a4-mm-fields">{(['widthMm', 'heightMm'] as const).map(key => <label key={key}>{key === 'widthMm' ? 'Width' : 'Height'}<span><input type="number" min={key === 'widthMm' ? 9.2 : 5} max={key === 'widthMm' ? 210 : 297} step={.1} value={placement[key]} onChange={event => change(key, Number(event.target.value))} />mm</span></label>)}</div><label className="a4-check"><input type="checkbox" checked={placement.lockAspect} onChange={event => change('lockAspect', event.target.checked)} />Lock proportions</label><label>Fit<NSelect value={placement.fit} onChange={event => change('fit', event.target.value)}><option value="contain">Show the whole picture</option><option value="cover">Crop to fill the frame</option></NSelect></label>
            <label className="a4-check"><input type="checkbox" checked={placement.xMm !== undefined} onChange={event => setPlacement(current => current && (event.target.checked ? { ...current, xMm: 13, yMm: 40, page: 1 } : { widthMm: current.widthMm, heightMm: current.heightMm, fit: current.fit, lockAspect: current.lockAspect, clearanceMm: current.clearanceMm, ...(current.minDetailMm ? { minDetailMm: current.minDetailMm } : {}) }))} />Place at exact coordinates</label>
            {placement.xMm !== undefined && <div className="a4-mm-fields">{(['page', 'xMm', 'yMm', 'clearanceMm'] as const).map(key => <label key={key}>{({ page: 'Page', xMm: 'X', yMm: 'Y', clearanceMm: 'Clearance' })[key]}<span><input type="number" min={key === 'page' ? 1 : 0} max={key === 'page' ? 50 : key === 'xMm' ? 210 : key === 'yMm' ? 297 : 20} step={key === 'page' ? 1 : .1} value={placement[key] ?? 1} onChange={event => change(key, Number(event.target.value))} />{key !== 'page' && 'mm'}</span></label>)}</div>}
            <button type="button" className="btn primary small" disabled={!onApply} onClick={() => apply(placement)}>Apply placement and measure</button>{placement.widthMm > 184 && <button type="button" className="btn ghost small" disabled={!onApply} onClick={() => apply({ ...placement, widthMm: 184, heightMm: round(placement.heightMm * 184 / placement.widthMm) })}>Fit within the page width</button>}
          </>}
        </div>}
        {notice && <p role="status" className="hint">{notice}</p>}
        {revisions.length > 0 && <details><summary>Placement revisions ({revisions.length})</summary><ol>{revisions.map((revision, index) => <li key={index}><span>{revision.label}</span><button type="button" className="btn ghost small" disabled={!onApply} onClick={() => { onApply?.(structuredClone(revision.bundle)); setRevisions(current => current.slice(0, index)); setNotice('Previous placement restored.'); }}>Restore</button></li>)}</ol></details>}
        <p className="a4-fit-rule">Measured with the PDF renderer. Body text stays at least 10.2 pt. Corrections preserve learning content; a layout that cannot fit needs a redesign.</p>
      </aside>
    </div>}
  </section>;
}
