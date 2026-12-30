import { useEffect, useState } from 'react';
import { MARGINS, PAGE_COLOURS, PX_PER_CM, SIZES, marginsOf, type Layout, type PageMargins } from './documentLayout';
import { NSelect } from '../components/Select';
import { PAGE_FONTS } from './pageFonts';
import { linesAbout, LinesPart, marksAbout, MarksPart, useSheetSvg } from './word/PageExtras';
import { SteadyDialog, type WinSection } from '../components/Window';
import { PhoneSheet, SheetRow, usePhone } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import { useBackCloses } from '../lib/touch';
import './document-windows.css';

const DEFAULT_KEY = 'cd.pageDefault';
type Unit = 'cm' | 'in';
const SIDES: (keyof PageMargins)[] = ['top', 'bottom', 'left', 'right'];
const SIDE_LABEL: Record<keyof PageMargins, string> = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' };

// Your default page setup on this device, used for documents that have none yet.
export function savedPageDefault(): Partial<Layout> | null {
  try { const v = JSON.parse(localStorage.getItem(DEFAULT_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

// Page setup, as in Google Docs, on the shared steady dialog (board 08, row 51): Paper (Pages or
// Pageless, orientation, paper size), Margins (exact margins on each side, in centimetres or
// inches), Page colour, and Text, header and footer. The window keeps one height whichever part is
// open. Nothing changes until Apply page setup.
type Part = 'paper' | 'margins' | 'colour' | 'marks' | 'lines' | 'text';
export function PageSetupDialog({ layout, onApply, onClose, onRunning }: { layout: Layout; onApply: (p: Partial<Layout>) => void; onClose: () => void; onRunning?: () => void }) {
  const [d, setD] = useState<Layout>(() => ({ ...layout, margin: marginsOf(layout) }));
  const [unit, setUnit] = useState<Unit>(() => { try { return localStorage.getItem('cd.marginUnit') === 'in' ? 'in' : 'cm'; } catch { return 'cm'; } });
  const [saved, setSaved] = useState(false);
  const [part, setPart] = useState<Part>('paper'), [inside, setInside] = useState<Part | ''>(''), phone = usePhone();
  useBackCloses(phone && !!inside, () => setInside(''));
  const set = (p: Partial<Layout>) => (setD((x) => ({ ...x, ...p })), setSaved(false));
  // Margins, a page colour, a border and columns need pages: changing one on a page without them turns Pages on.
  const onPages = (p: Partial<Layout>) => set({ ...p, paged: true });
  const per = unit === 'cm' ? PX_PER_CM : 96;
  const show = (px: number) => String(Math.round((px / per) * 100) / 100);
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(SIDES.map((k) => [k, show(marginsOf(layout)[k])])));
  useEffect(() => { setTexts(Object.fromEntries(SIDES.map((k) => [k, show(d.margin![k])]))); }, [unit]); // eslint-disable-line react-hooks/exhaustive-deps
  const page = SIZES.a4;
  const width = d.orientation === 'landscape' ? page.h : page.w, height = d.orientation === 'landscape' ? page.w : page.h;
  const setSide = (k: keyof PageMargins, v: string) => {
    setTexts((t) => ({ ...t, [k]: v }));
    const n = Number(v.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0) return;
    onPages({ margin: { ...d.margin!, [k]: Math.min(n * per, (k === 'top' || k === 'bottom' ? height : width) / 2 - 24) } });
  };
  const preset = (k: keyof typeof MARGINS) => { const px = MARGINS[k].px; onPages({ margins: k, margin: { top: px, bottom: px, left: px, right: px } }); setTexts(Object.fromEntries(SIDES.map((s) => [s, show(px)]))); };
  const tooBig = d.margin!.left + d.margin!.right > width - 96 || d.margin!.top + d.margin!.bottom > height - 96;
  const ok = () => {
    if (tooBig) { setPart('margins'); setInside('margins'); return; }
    try { localStorage.setItem('cd.marginUnit', unit); } catch { /* fine */ }
    const changes = Object.fromEntries(Object.entries(d).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((layout as Record<string, unknown>)[k]))) as Partial<Layout>;
    if (Object.keys(changes).length) onApply(changes);
    onClose();
  };
  const saveDefault = () => {
    // Headers and footers are this document's own words, so they stay out of the default.
    const { header: _h, footer: _f, headerFirst: _hf, footerFirst: _ff, hfRich: _r, running: _t, runLogo: _l, watermark: _w, ...rest } = d;
    void _h; void _f; void _hf; void _ff; void _r; void _t; void _l; void _w;
    try { localStorage.setItem(DEFAULT_KEY, JSON.stringify(rest)); setSaved(true); } catch { /* fine */ }
  };
  // The little page shows the orientation, margins and colour as you change them.
  const scale = 96 / Math.max(width, height);
  const drawn = useSheetSvg(d, { w: width, h: height }, d.margin!);
  const mini = (
    <div className="ps-mini" aria-hidden="true" style={{ width: width * scale, height: height * scale, background: d.pageColour || '#fff' }}>
      {drawn && <span className="ps-drawn" dangerouslySetInnerHTML={{ __html: drawn }} />}
      <i style={{ top: d.margin!.top * scale, bottom: d.margin!.bottom * scale, left: d.margin!.left * scale, right: d.margin!.right * scale }} />
    </div>
  );
  const pageless = !d.paged;
  // Said for as long as the window is open, so nothing moves when it turns true.
  const needsPages = !layout.paged && <p className="ps-note ps-turns" role="status">{pageless ? 'This document has no pages yet. Change something here to turn pages on.' : 'Pages turn on when you choose Apply.'}</p>;
  const colour = PAGE_COLOURS.find((c) => (d.pageColour || '') === c.v)?.label ?? 'White';
  const sections: WinSection<Part>[] = [
    {
      k: 'paper', label: 'Paper', icon: 'task', about: pageless ? 'Pageless' : `${SIZES.a4.label}, ${d.orientation === 'landscape' ? 'landscape' : 'portrait'}`,
      body: <>
        <div className="ps-row ps-top">
          <fieldset className="ps-field">
            <legend>Layout</legend>
            <label className="ps-radio"><input type="radio" name="ps-layout" checked={d.paged} onChange={() => set({ paged: true })} />Pages</label>
            <label className="ps-radio"><input type="radio" name="ps-layout" checked={!d.paged} onChange={() => set({ paged: false })} />Pageless</label>
          </fieldset>
          {!pageless && mini}
        </div>
        {pageless ? (
          <div className="ps-pageless">
            <p>One long page that fits your screen, with no page breaks. Pictures and tables can be as wide as the window.</p>
            <p className="ps-note">Margins, a page colour, headers and footers need pages. Pages turn on when you change any of these settings. Printed copies and PDFs always have pages.</p>
          </div>
        ) : <>
          <fieldset className="ps-field">
            <legend>Orientation</legend>
            <span className="ps-inline">
              <label className="ps-radio"><input type="radio" name="ps-orient" checked={d.orientation === 'portrait'} onChange={() => set({ orientation: 'portrait' })} />Portrait</label>
              <label className="ps-radio"><input type="radio" name="ps-orient" checked={d.orientation === 'landscape'} onChange={() => set({ orientation: 'landscape' })} />Landscape</label>
            </span>
          </fieldset>
          <div className="ps-field"><span>Paper size</span><b className="ps-fixed">{SIZES.a4.label}</b></div>
        </>}
      </>,
    },
    {
      k: 'margins', label: 'Margins', icon: 'fitPage', about: `${show(d.margin!.top)} ${unit} at the top`,
      body: <>
        {needsPages}
        <div className="ps-row ps-top">
          <div className="ps-field"><span id="ps-units-l">Units</span>
            <span className="ps-units" role="radiogroup" aria-labelledby="ps-units-l">{(['cm', 'in'] as Unit[]).map((u) => <button key={u} type="button" role="radio" aria-checked={unit === u} className={unit === u ? 'on' : ''} onClick={() => setUnit(u)}>{u === 'cm' ? 'Centimetres' : 'Inches'}</button>)}</span>
          </div>
          {mini}
        </div>
        <div className="ps-sides">
          {SIDES.map((k) => (
            <label key={k} className="ps-side"><span>{SIDE_LABEL[k]}</span><span className="ps-unit-in"><input className="ps-num" inputMode="decimal" value={texts[k] ?? ''} aria-label={`${SIDE_LABEL[k]} margin in ${unit === 'cm' ? 'centimetres' : 'inches'}`} onChange={(e) => setSide(k, e.target.value)} /><small aria-hidden="true">{unit}</small></span></label>
          ))}
        </div>
        <div className="ps-field"><span>Quick margins</span>
          <div className="ps-presets">{(Object.keys(MARGINS) as (keyof typeof MARGINS)[]).map((k) => <button key={k} type="button" className="ps-chip" onClick={() => preset(k)}>{MARGINS[k].label}</button>)}</div>
        </div>
      </>,
    },
    {
      k: 'colour', label: 'Page colour', icon: 'design', about: colour,
      body: <>
        {needsPages}
        <div className="ps-row ps-top">
          <div className="ps-field"><span id="ps-colour">Page colour</span>
            <div className="ps-colours" role="radiogroup" aria-labelledby="ps-colour">
              {PAGE_COLOURS.map((c) => <button key={c.label} type="button" role="radio" aria-checked={(d.pageColour || '') === c.v} aria-label={c.label} title={c.label} className={'ps-swatch' + ((d.pageColour || '') === c.v ? ' on' : '')} style={{ background: c.v || '#fff' }} onClick={() => onPages({ pageColour: c.v })} />)}
            </div>
          </div>
          {mini}
        </div>
        <p className="ps-note">You’ll see the colour on screen and in print. Text is easier to read on a light colour.</p>
      </>,
    },
    { k: 'marks', label: 'Watermark and border', icon: 'watermark', about: marksAbout(d), body: <>{needsPages}<MarksPart d={d} set={onPages} mini={mini} /></> },
    { k: 'lines', label: 'Lines and language', icon: 'lineSpacing', about: linesAbout(d), body: <LinesPart d={d} set={set} /> },
    {
      k: 'text', label: 'Text, header and footer', icon: 'headerFooter', about: `${d.font}, ${d.pt} pt${d.pageNumbers ? ', page numbers' : ''}`,
      body: <>{needsPages}<div className="ps-grid">
        <label className="ps-field"><span>Font</span><NSelect className="ps-sel" aria-label="Default font" value={d.font} onChange={(e) => set({ font: e.target.value })}>{PAGE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}</NSelect></label>
        <label className="ps-field"><span>Size</span><NSelect className="ps-sel" aria-label="Default font size" value={d.pt} onChange={(e) => set({ pt: Number(e.target.value) })}>{[...new Set([9, 10, 10.5, 11, 12, 14, 16, 18, d.pt])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} pt</option>)}</NSelect></label>
        <label className="ps-field"><span>Line spacing</span><NSelect className="ps-sel" aria-label="Line spacing" value={d.lineSpacing} onChange={(e) => set({ lineSpacing: Number(e.target.value) })}>{[1, 1.15, 1.5, 2, 2.5, 3].map((n) => <option key={n} value={n}>{n === 1 ? 'Single' : n === 2 ? 'Double' : String(n)}</option>)}</NSelect></label>
        <label className="ps-field"><span>Columns</span><NSelect className="ps-sel" aria-label="Document columns" value={d.columns} onChange={(e) => onPages({ columns: Number(e.target.value) })}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</NSelect></label>
        {/* Headers and footers are written on the page itself (Insert → Header and footer).
            Only someone editing can write them. */}
        <div className="ps-field ps-wide ps-running"><span>Header and footer</span>{onRunning ? <button type="button" className="btn" onClick={() => { if (!tooBig) { ok(); onRunning(); } }}>{phone ? 'Write them' : 'Write them on the page'}</button> : <p className="ps-note">Switch to Editing to write the header and footer.</p>}</div>
        <label className="ps-check"><input type="checkbox" checked={d.pageNumbers} onChange={(e) => onPages({ pageNumbers: e.target.checked })} />Page numbers</label>
        {d.pageNumbers && <label className="ps-field"><span>First page number</span><input className="ps-num" type="number" min={1} max={9999} value={d.pageNumberStart} onChange={(e) => set({ pageNumberStart: Math.max(1, Math.min(9999, Number(e.target.value) || 1)) })} /></label>}
      </div></>,
    },
  ];
  const applies = <div className="ps-foot">{tooBig && <span className="ps-error" role="alert">These margins don’t leave enough room for text. Make them smaller.</span>}<button type="button" className="btn primary" disabled={tooBig} onClick={ok}>Apply page setup</button></div>;
  const shown = sections.find((s) => s.k === inside);
  if (phone) return (
    <PhoneSheet title={shown?.label ?? 'Page setup'} className="ps-win ps-sheet" onClose={onClose}>
      {shown ? <><SheetRow icon="back" label="All page settings" onClick={() => setInside('')} /><div className="ps-part">{shown.body}</div></>
        : <>{sections.map((s) => <SheetRow key={s.k} icon={s.icon} label={s.label} hint={s.about} end={<UiIcon name="next" size={18} />} onClick={() => setInside(s.k)} />)}<SheetRow icon="star" label={saved ? 'Saved as default' : 'Set as default'} hint="New documents start this way on this phone" disabled={tooBig} onClick={saveDefault} /></>}
      {applies}
    </PhoneSheet>
  );
  return (
    <SteadyDialog<Part>
      title="Page setup"
      label="Page setup"
      className="ps-win"
      onClose={onClose}
      outsideCloses={false}
      onSubmit={ok}
      railLabel="Page setup"
      section={part}
      onSection={setPart}
      note={tooBig ? <span className="ps-error" role="alert">These margins don’t leave enough room for text. Make them smaller.</span> : saved ? 'Saved as your default on this device' : 'Nothing changes until you choose Apply'}
      actions={<>
        <button type="button" className="btn ps-default" onClick={saveDefault} disabled={tooBig}>{saved ? 'Saved as default' : 'Set as default'}</button>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={tooBig}>Apply page setup</button>
      </>}
      sections={sections}
    />
  );
}
