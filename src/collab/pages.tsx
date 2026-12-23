import { NSelect } from '../components/Select';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Mark, mergeAttributes, type Editor } from '@tiptap/react';
import type * as Y from 'yjs';
import { useDismiss } from '../lib/useDismiss';

// A Collab document opens pageless, or can use one long pageless canvas,
// like Word: a page size, margins, a font for the whole document, and fonts and sizes for any
// text. The setting is part of the shared document, so everyone writing in it sees the same pages.
// Switching layout preserves the document's text formatting.

import { LAYOUT_DEFAULT, SIZES, type Layout } from './documentLayout';
export { LAYOUT_DEFAULT, SIZES, MARGINS, type Layout } from './documentLayout';
import { footerSlots, marginBoxesCss, marginsOf, runningOf, RUN_FIELDS, type Align } from './documentLayout';
import { PageSetupDialog } from './PageSetup';
import { Ruler } from './Ruler';
import { paginate } from './pagination';
import { clearFlow, headerCopy, mapFlow, pushBlock, pushRow, splitAt, textLines } from './pageFlowDom';
import './word-tools.css';

type Repeat = { top: number; left: number; width: number; html: string; maskTop: number; pageEnd: number; gapEnd: number; desk: string };

export const PAGE_FONTS = ['Georgia', 'Times New Roman', 'Arial', 'Calibri', 'Verdana', 'Trebuchet MS', 'Garamond', 'Courier New', 'Comic Sans MS', 'Helvetica', 'Palatino', 'Book Antiqua', 'Tahoma', 'Cambria', 'Candara', 'Consolas', 'system-ui'];
export const PAGE_SIZES_PT = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

// Fonts and sizes on part of the text: one mark with both.
export const FontStyle = Mark.create({
  name: 'fontStyle',
  // Outside every other mark, so pronunciation marks (stress dots, the schwa, linking) on bigger text
  // are sized and placed for that text, not for the page's normal size.
  priority: 999,
  addAttributes() {
    return {
      family: { default: null, parseHTML: (el) => (el as HTMLElement).style.fontFamily?.replace(/["']/g, '') || null },
      pt: { default: null, parseHTML: (el) => parseFloat((el as HTMLElement).style.fontSize) || null },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-font]' }];
  },
  renderHTML({ HTMLAttributes }) {
    const { family, pt, ...rest } = HTMLAttributes as { family?: string | null; pt?: number | null };
    const style = [family ? `font-family:'${family}'` : '', pt ? `font-size:${pt}pt` : ''].filter(Boolean).join(';');
    return ['span', mergeAttributes(rest, { 'data-font': '', style }), 0];
  },
});
export const fontCss = (a?: { family?: string | null; pt?: number | null }) => ({ ...(a?.family ? { fontFamily: `'${a.family}'` } : {}), ...(a?.pt ? { fontSize: `${a.pt}pt` } : {}) });

export function useLayout(doc: Y.Doc | undefined) {
  const [l, setL] = useState<Layout>(LAYOUT_DEFAULT);
  useEffect(() => {
    if (!doc) return;
    const m = doc.getMap('layout');
    const read = () => setL({ ...LAYOUT_DEFAULT, ...(m.toJSON() as Partial<Layout>) });
    read();
    m.observe(read);
    return () => m.unobserve(read);
  }, [doc]);
  const set = (p: Partial<Layout>) => {
    if (!doc) return;
    const m = doc.getMap('layout');
    doc.transact(() => Object.entries(p).forEach(([k, v]) => m.set(k, v)));
  };
  return [l, set] as const;
}

// The page setup button and, on a paged document, the font and size of the selected text.
export function PageTools({ editor, layout, setLayout, part = 'both', openRequest = 0, onRunning }: { editor: Editor; layout: Layout; setLayout: (p: Partial<Layout>) => void; part?: 'both' | 'setup' | 'fonts'; openRequest?: number; onRunning?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  useEffect(() => { if (openRequest) setOpen(true); }, [openRequest]);
  const cur = editor.getAttributes('fontStyle') as { family?: string | null; pt?: number | null };
  const selectedSize = cur.pt ?? layout.pt;
  const [sizeDraft, setSizeDraft] = useState(String(selectedSize));
  const cancelSize = useRef(false);
  useEffect(() => setSizeDraft(String(selectedSize)), [selectedSize]);
  const apply = (p: { family?: string | null; pt?: number | null }) => {
    const next = { family: cur.family ?? null, pt: cur.pt ?? null, ...p };
    const c = editor.chain().focus();
    if (!next.family && !next.pt) c.unsetMark('fontStyle').run();
    else c.setMark('fontStyle', next).run();
  };
  const changeSize = (value: number) => {
    const pt = Math.min(400, Math.max(1, Math.round(value * 2) / 2));
    setSizeDraft(String(pt));
    apply({ pt });
  };
  const commitSize = () => {
    if (cancelSize.current) { cancelSize.current = false; return; }
    const value = Number(sizeDraft);
    if (!sizeDraft.trim() || !Number.isFinite(value)) { setSizeDraft(String(selectedSize)); return; }
    changeSize(value);
  };
  return (
    <>
      {part !== 'setup' && (
        <span className="pg-fonts">
          <NSelect className="pg-sel pg-font tb-box" aria-label="Font" value={cur.family ?? ''} onChange={(e) => apply({ family: e.target.value || null })} onMouseDown={(e) => e.stopPropagation()}>
            <option value="">{layout.font}</option>
            {PAGE_FONTS.map((f) => (
              <option key={f} value={f} style={{ fontFamily: f }}>
                {f}
              </option>
            ))}
          </NSelect>
          <span className="pg-size-controls tb-box">
            <button type="button" aria-label="Decrease font size" onMouseDown={(e) => e.preventDefault()} onClick={() => changeSize(selectedSize - 1)}>−</button>
            <input aria-label="Font size" inputMode="decimal" value={sizeDraft} onChange={(e) => setSizeDraft(e.target.value)} onBlur={() => commitSize()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitSize(); } if (e.key === 'Escape') { cancelSize.current = true; setSizeDraft(String(selectedSize)); editor.commands.focus(); } }} />
            <button type="button" aria-label="Increase font size" onMouseDown={(e) => e.preventDefault()} onClick={() => changeSize(selectedSize + 1)}>+</button>
          </span>
        </span>
      )}
      {part !== 'fonts' && <span className="pg-wrap" ref={ref} onMouseDown={(e) => e.stopPropagation()}>
        <button type="button" className={'tool pg-btn' + (open ? ' on' : '')} aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)} data-tip="Pageless or pages, page size, margins and font">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 3h9l4 4v14H6zM15 3v4h4" />
            {layout.paged && <path d="M9 12h6M9 15.5h6" />}
          </svg>
          <span>{layout.paged ? 'Pages' : 'Pageless'}</span>
        </button>
        {open && <PageSetupDialog layout={layout} onApply={setLayout} onClose={() => setOpen(false)} onRunning={onRunning} />}
      </span>}
    </>
  );
}

// A paged document: white sheets of the chosen size, with a line and a page number where each
// page ends, and the same page size and margins when printed.
export function Paper({ layout, children, appearance = 'auto', paged = layout.paged, editor, ruler = false, onMargins, onRunning, onTabs, title = '', runningRequest }: { title?: string; editor?:Editor; layout: Layout; children: ReactNode; appearance?: 'auto' | 'white' | 'black'; paged?: boolean; ruler?: boolean; onMargins?: (m: import('./documentLayout').PageMargins) => void; onRunning?: (p: Partial<Layout>) => void; onTabs?: (t: number[]) => void; runningRequest?: { part: 'header' | 'footer'; n: number } }) {
  const [running, setRunning] = useState<{ page: number; part: 'header' | 'footer' } | null>(null);
  // The organisation's logo in the header, when chosen. Never ELT Suite's.
  const [logo, setLogo] = useState('');
  const [logoDims, setLogoDims] = useState<{ url: string; w: number; h: number } | null>(null);
  useEffect(() => { if (!layout.runLogo) return; let on = true; void import('../lib/brand').then((m) => m.orgMark()).then((b) => { if (!b) return; if (on) { setLogo(b.dataUrl); setLogoDims({ url: b.dataUrl, w: b.w, h: b.h }); } }).catch(() => {}); return () => { on = false; }; }, [layout.runLogo]);
  const runFont: React.CSSProperties = { fontWeight: layout.runBold ? 700 : undefined, fontStyle: layout.runItalic ? 'italic' : undefined };
  const ref = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  const pagesRef = useRef(1);
  pagesRef.current = pages;
  // Table headings drawn again where a table continues on the next page.
  const [repeated, setRepeated] = useState<Repeat[]>([]);
  const repeatKey = useRef('[]');
  const desk = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  // Insert → Header or Footer: write it on the page you are looking at.
  const handled = useRef(0);
  useEffect(() => {
    if (!runningRequest?.n || handled.current === runningRequest.n || !onRunning || !paged) return;
    const paper = paperRef.current;
    if (!paper) return;
    handled.current = runningRequest.n;
    const r = paper.getBoundingClientRect(), z = r.height / Math.max(1, paper.offsetHeight);
    const page = Math.max(0, Math.min(pagesRef.current - 1, Math.floor((window.innerHeight / 3 - r.top) / (stride * z))));
    setRunning({ page, part: runningRequest.part });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runningRequest?.n, paged, !!onRunning]);
  // Pages open as wide as the space allows (up to 125%), so the page fills the window.
  const [zoomChoice, setZoomChoice] = useState('fill');
  const [available, setAvailable] = useState({ width: 800, height: 650 });
  const base = SIZES.a4;
  const s = layout.orientation === 'landscape' ? { ...base, w: base.h, h: base.w } : base;
  const mg = marginsOf(layout);
  const m = mg.top;
  const inner = s.h - mg.top - mg.bottom;
  const pageGap=24, stride=s.h+pageGap;
  const fitWidth = available.width / s.w;
  const scale = zoomChoice === 'fit' ? Math.min(fitWidth, available.height / s.h) : zoomChoice === 'fill' ? Math.min(1.25, fitWidth) : Number(zoomChoice) / 100;
  const zoom = Math.max(10, Math.min(200, Math.floor(scale * 100)));
  const liveZoom = useRef(zoom);
  liveZoom.current = zoom;
  useEffect(() => {
    const el = desk.current;
    if (!el || !paged) return;
    let startDistance = 0;
    let startZoom = liveZoom.current;
    const change = (value: number) => setZoomChoice(String(Math.max(10, Math.min(200, Math.round(value)))));
    const distance = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    // Trackpads report pinch as Ctrl+wheel; ordinary scrolling remains unchanged.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey || (e.target as Element).closest('.pg-zoom')) return;
      e.preventDefault();
      change(liveZoom.current * Math.exp(-e.deltaY * 0.01));
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 2) { startDistance = 0; return; }
      startDistance = distance(e);
      startZoom = liveZoom.current;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !startDistance) return;
      e.preventDefault();
      change(startZoom * distance(e) / startDistance);
    };
    const end = () => { startDistance = 0; };
    const gestureStart = (e: Event) => { e.preventDefault(); startZoom = liveZoom.current; };
    const gestureChange = (e: Event) => { e.preventDefault(); change(startZoom * ((e as Event & { scale?: number }).scale ?? 1)); };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    el.addEventListener('gesturestart', gestureStart, { passive: false });
    el.addEventListener('gesturechange', gestureChange, { passive: false });
    return () => {
      el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
      el.removeEventListener('gesturestart', gestureStart); el.removeEventListener('gesturechange', gestureChange);
    };
  }, [paged]);
  useLayoutEffect(() => {
    const el = desk.current;
    if (!el) return;
    const measure = () => {
      const width = Math.max(1, el.clientWidth - 48);
      const height = Math.max(1, window.innerHeight - Math.max(0, el.getBoundingClientRect().top) - 112);
      setAvailable((old) => old.width === width && old.height === height ? old : { width, height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  // Reserve the top and bottom margins between sheets in document coordinates.
  // Zoom only scales this layout; it must never change the number of sheets.
  useLayoutEffect(() => {
    const el=ref.current;if(!el)return;
    const originals=new Map<HTMLElement,string>();let measuring=false,frame=0;
    const restore=()=>{for(const [block,margin] of originals)block.style.marginBlockStart=margin;originals.clear();};
    if(!paged)return;
    // Layout-only styles must not be reparsed as collaborative document edits.
    const mutate=(fn:()=>void)=>{const observer=editor&&!editor.isDestroyed?(editor.view as unknown as {domObserver:{flush:()=>void;stop:()=>void;start:()=>void}}).domObserver:null;observer?.flush();observer?.stop();try{fn();}finally{observer?.start();}};
    const measure=()=>{if(measuring)return;measuring=true;mutate(()=>{restore();clearFlow(el);
      const paper=el.closest<HTMLElement>('.pg-paper');if(!paper)return;
      const scale=Number.parseFloat(getComputedStyle(paper).zoom)||1,top=paper.getBoundingClientRect().top;
      const roots=[...el.querySelectorAll<HTMLElement>('.ProseMirror > *, .cd-view > :not(.task-body), .cd-view > .task-body > *')].filter(b=>b.getClientRects().length>0);
      const repeats:Repeat[]=[];
      if((layout.columns||1)>1){
        // Columns: blocks move whole to the next page, as before.
        const blocks=roots.flatMap(b=>b.matches('.studio-form')&&b.offsetHeight>inner?[...b.children].filter(c=>c instanceof HTMLElement) as HTMLElement[]:[b]);
        for(const block of blocks){const r=block.getBoundingClientRect(),y=(r.top-top)/scale,height=r.height/scale,page=Math.max(0,Math.floor(y/stride)),end=page*stride+s.h-mg.bottom;
          const forced=block.matches('.doc-page-break,.doc-section[data-new-page]');
          if(forced||(height<=inner&&y+height>end)||y>end){const delta=(page+1)*stride+m-y;if(delta>0){originals.set(block,block.style.marginBlockStart);const margin=parseFloat(getComputedStyle(block).marginBlockStart)||0;block.style.marginBlockStart=(margin+delta)+'px';}}
        }
      }else{
        // The same page breaks as Print and the downloads (pagination.ts): keep with next, keep
        // lines together, widow and orphan control, page break before, and table headings that
        // repeat on each page.
        const paperY=(r:DOMRect)=>({top:(r.top-top)/scale,bottom:(r.bottom-top)/scale});
        const map=mapFlow(roots,(r)=>{const y=paperY(r);return{top:y.top-m,bottom:y.bottom-m};},{lines:true,rows:true});
        const cuts=paginate(map.total,inner,map.gaps);
        const paperLeft=paper.getBoundingClientRect().left;
        cuts.forEach((cut,k)=>{
          const t=cut.gap>=0?map.targets[cut.gap]:null;if(!t)return;
          const pageTop=(k+1)*stride+m,want=pageTop+(cut.repeat?.height??0);
          if(t.kind==='block')pushBlock(t.el,want-paperY(t.el.getBoundingClientRect()).top);
          else if(t.kind==='row'){
            const rowTop=paperY(t.el.getBoundingClientRect()).top;pushRow(t.el,want-rowTop);
            if(cut.repeat&&t.header.length){const tr=t.table.getBoundingClientRect();repeats.push({top:pageTop,left:(tr.left-paperLeft)/scale,width:tr.width/scale,html:headerCopy(t.table,t.header,scale),maskTop:rowTop,pageEnd:k*stride+s.h,gapEnd:(k+1)*stride,desk:getComputedStyle(paper.closest('.pg-desk')??paper).backgroundColor});}
          }else{
            const lines=textLines(t.el,paperY),line=lines[t.line];if(!line)return;
            splitAt(t.el,line.top-paperY(t.el.getBoundingClientRect()).top,want-line.top);
          }
        });
      }
      const next=JSON.stringify(repeats);if(next!==repeatKey.current){repeatKey.current=next;setRepeated(repeats);}
      const height=el.offsetHeight+mg.top+mg.bottom;setPages(Math.max(1,Math.ceil((height+pageGap)/stride)));});measuring=false;
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};measure();
    const ro=new ResizeObserver(schedule);ro.observe(el);const mo=new MutationObserver(records=>{if(records.some(r=>r.type!=='attributes'||r.attributeName!=='style'))schedule();});mo.observe(el,{subtree:true,childList:true,characterData:true});
    return()=>{cancelAnimationFrame(frame);ro.disconnect();mo.disconnect();mutate(()=>{restore();clearFlow(el);});};
  },[m,mg.bottom,inner,s.h,stride,paged,zoom,editor,layout.columns]);
  useEffect(() => {
    if (!paged) return;
    const st = document.createElement('style');
    st.textContent = `@page { size: ${s.css} ${layout.orientation}; margin: ${mg.top / 96}in ${mg.right / 96}in ${mg.bottom / 96}in ${mg.left / 96}in; } ${marginBoxesCss(layout, { title, logo: logoDims })}`;
    document.head.appendChild(st);
    return () => st.remove();
  }, [s.css, m, mg.left, mg.right, mg.bottom, layout.orientation, paged, layout.header, layout.footer, layout.pageNumbers, layout.firstDifferent, layout.headerFirst, layout.footerFirst, layout.numberStyle, layout.numberAlign, layout.headerAlign, layout.runLogo, logoDims, title]);
  // Where the toolbar ends as you scroll: the ruler and the tabs panel stick below it. The toolbar's height changes as it wraps.
  useEffect(() => {
    const shell = desk.current?.closest<HTMLElement>('.cd');
    const bar = shell?.querySelector<HTMLElement>('.cd-pagebar');
    if (!shell || !bar) return;
    // The sticky top is already the toolbar's border-box top. Adding its margin again
    // leaves a strip of the moving page visible above the ruler while scrolling.
    const set = () => { const cs = getComputedStyle(bar); shell.style.setProperty('--cd-bar-bottom', `${(parseFloat(cs.top) || 0) + bar.offsetHeight}px`); };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(bar);
    const menu = shell.querySelector<HTMLElement>('.document-menubar');
    if (menu) ro.observe(menu);
    // Folding the title and menus away (FoldTop) moves the toolbar up without changing its size.
    const fold = new MutationObserver(set);
    fold.observe(document.documentElement, { attributes: true, attributeFilter: ['data-top-folded', 'data-top-tall'] });
    window.addEventListener('resize', set);
    return () => { ro.disconnect(); fold.disconnect(); window.removeEventListener('resize', set); shell.style.removeProperty('--cd-bar-bottom'); };
  }, []);
  return (
    <div className={paged ? 'pg-desk' : undefined} ref={desk}>
      <div className={paged ? 'pg-column' : 'pg-flow-column'}>
      {paged && ruler && <Ruler width={s.w} zoom={zoom} margins={mg} onChange={(m2) => onMargins?.(m2)} canEdit={!!onMargins} editor={editor} tabs={layout.tabs} onTabs={onTabs} />}
      <div ref={paperRef} className={paged ? 'pg-paper' + (running ? ' pg-running-on' : '') : 'pg-flow'} data-paper-theme={appearance} style={paged ? { width: s.w, minHeight: pages * s.h + (pages-1)*pageGap, padding: `${mg.top}px ${mg.right}px ${mg.bottom}px ${mg.left}px`, ...(layout.pageColour && appearance !== 'black' ? { ['--pg-page-colour' as string]: layout.pageColour } : {}), ['--pg-font' as string]: `'${layout.font}'`, ['--pg-pt' as string]: `${layout.pt}pt`, ['--pg-line-height' as string]: layout.lineSpacing, ['--pg-columns' as string]: layout.columns, zoom: zoom / 100 } : undefined}>
        {paged&&Array.from({length:pages},(_,i)=><div key={'sheet-'+i} className="pg-sheet" aria-hidden="true" style={{top:i*stride,height:s.h}}/>)}
        <div ref={ref} className={paged ? 'pg-text' : undefined}>
          {children}
        </div>
        {paged && repeated.map((r, i) => (
          <div key={'repeat-' + i} aria-hidden="true">
            <span className="pg-repeat-mask" style={{ top: r.maskTop, height: r.top - r.maskTop, left: r.left - 2, width: r.width + 4, ['--pg-a' as string]: `${r.pageEnd - r.maskTop}px`, ['--pg-b' as string]: `${r.gapEnd - r.maskTop}px`, ['--pg-desk' as string]: r.desk }} />
            <div className="pg-repeat" style={{ top: r.top, left: r.left, width: r.width }} dangerouslySetInnerHTML={{ __html: r.html }} />
          </div>
        ))}
        {paged && Array.from({ length: pages - 1 }, (_, i) => (
          <span key={i} className="pg-break" style={{ top: (i + 1) * stride - pageGap }} aria-hidden="true">
            <span>Page {i + 2}</span>
          </span>
        ))}
        {paged && Array.from({ length: pages }, (_, i) => {
          const r = runningOf(layout, i, pages, { title });
          const first = i === 0 && !!layout.firstDifferent;
          const edit = (part: 'header' | 'footer') => onRunning && setRunning({ page: i, part });
          const foot = footerSlots(r);
          const logoAt = r.headerAlign === 'right' ? 'l' : 'r';
          return (
            <div key={'running-' + i} className="pg-running">
              {/* Double-click the top or bottom margin to write the header or footer there. */}
              <span className={'pg-run-zone top' + (onRunning ? ' editable' : '')} style={{ top: i * stride, height: mg.top, left: 0, right: 0 }} onDoubleClick={() => edit('header')} title={onRunning ? 'Double-click to edit the header' : undefined} />
              <span className={'pg-run-zone bottom' + (onRunning ? ' editable' : '')} style={{ top: i * stride + s.h - mg.bottom, height: mg.bottom, left: 0, right: 0 }} onDoubleClick={() => edit('footer')} title={onRunning ? 'Double-click to edit the footer' : undefined} />
              {(r.header || (layout.runLogo && logo)) && (
                <span className="pg-running-header pg-run-row" aria-hidden="true" style={{ ...runFont, top: i * stride + Math.max(12, mg.top / 2 - 11), left: mg.left, right: mg.right, ...(running?.page === i && running.part === 'header' ? { visibility: 'hidden' } : {}) }}>
                  {(['left', 'center', 'right'] as const).map((side) => (
                    <span key={side} className={side[0]}>
                      {r.headerAlign === side ? r.header : ''}
                      {layout.runLogo && logo && side[0] === logoAt && <img className="pg-run-logo" src={logo} alt="" />}
                    </span>
                  ))}
                </span>
              )}
              {(r.footer || r.number) && (
                <span className="pg-running-footer pg-run-row" aria-hidden="true" style={{ ...runFont, top: i * stride + s.h - Math.max(26, mg.bottom / 2 + 9), left: mg.left, right: mg.right, ...(running?.page === i && running.part === 'footer' ? { visibility: 'hidden' } : {}) }}>
                  <span className="l">{foot.left}</span>
                  <span className="c">{foot.center}</span>
                  <span className="r">{foot.right}</span>
                </span>
              )}
              {running?.page === i && onRunning && (
                <RunningEditor
                  key={running.part + i}
                  layout={layout}
                  part={running.part}
                  first={first}
                  font={runFont}
                  line={{ top: running.part === 'header' ? i * stride + Math.max(12, mg.top / 2 - 11) : i * stride + s.h - Math.max(26, mg.bottom / 2 + 9), left: mg.left, right: mg.right }}
                  edge={running.part === 'header' ? i * stride + mg.top : i * stride + s.h - mg.bottom}
                  zoom={zoom}
                  onChange={onRunning}
                  onClose={() => { setRunning(null); editor?.commands.focus(); }}
                />
              )}
            </div>
          );
        })}
      </div>
      </div>
      {paged && <div className="pg-zoom" role="group" aria-label="Document zoom">
        <button type="button" className="pg-zb" aria-label="Zoom out" data-tip="Zoom out" disabled={zoom <= 10} onClick={() => setZoomChoice(String(Math.max(10, Math.ceil(zoom / 10) * 10 - 10)))}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12" /></svg></button>
        <span className="pg-zslide"><input type="range" aria-label="Zoom slider" min="10" max="200" step="1" value={zoom} aria-valuetext={`${zoom}%`} style={{ ['--zp' as string]: `${((zoom - 10) / 190) * 100}%` }} onChange={(e) => setZoomChoice(e.target.value)} /></span>
        <button type="button" className="pg-zb" aria-label="Zoom in" data-tip="Zoom in" disabled={zoom >= 200} onClick={() => setZoomChoice(String(Math.min(200, Math.floor(zoom / 10) * 10 + 10)))}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12M12 6v12" /></svg></button>
        <NSelect aria-label="Zoom percentage" value={zoomChoice} onChange={(e) => setZoomChoice(e.target.value)}>
          <option value="fit">Fit page</option>
          <option value="fill">Fill width</option>
          {[...new Set([50, 75, 90, 100, 125, 150, 175, 200, zoom])].sort((a, b) => a - b).map((n) => <option key={n} value={String(n)}>{n}%</option>)}
        </NSelect>
      </div>}
    </div>
  );
}

// Writing a header or footer on the page itself, in its place and its own type, as in Word: the
// text of the page fades while you write, the fields (title, date, page number) are chips you can
// place anywhere in the line, and a compact strip under it holds the options. Enter or Done keeps
// it; Escape leaves it as it was.
const FIELD_LABEL: Record<string, string> = Object.fromEntries(RUN_FIELDS.map((f) => [f.k, f.label]));
const escText = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const chipHtml = (k: string) => `<span class="pg-field" contenteditable="false" data-field="${k}">${FIELD_LABEL[k]}</span>`;
export const runHtml = (t: string) => t.split(/(\{(?:title|date|page|pages)\})/).map((part) => (FIELD_LABEL[part] ? chipHtml(part) : escText(part))).join('');
export function runText(el: HTMLElement): string {
  let out = '';
  const walk = (n: globalThis.Node) => {
    if (n.nodeType === 3) out += n.textContent ?? '';
    else if (n instanceof HTMLElement) { if (n.dataset.field) out += n.dataset.field; else if (n.tagName === 'BR') out += ' '; else n.childNodes.forEach(walk); }
  };
  el.childNodes.forEach(walk);
  return out.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ').slice(0, 160);
}
function RunningEditor({ layout, part, first, font, line, edge, zoom, onChange, onClose }: { layout: Layout; part: 'header' | 'footer'; first: boolean; font: React.CSSProperties; line: { top: number; left: number; right: number }; edge: number; zoom: number; onChange: (p: Partial<Layout>) => void; onClose: () => void }) {
  const key = (first ? (part === 'header' ? 'headerFirst' : 'footerFirst') : part) as 'header' | 'footer' | 'headerFirst' | 'footerFirst';
  const alignKey = part === 'header' ? 'headerAlign' : 'footerAlign';
  const was = String(layout[key] ?? '');
  const text = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const caret = useRef<Range | null>(null);
  const done = useRef(false);
  const label = `${first ? 'First page ' + part : part === 'header' ? 'Header' : 'Footer'}`;
  // The options keep their usual size whatever the page zoom is.
  const k = zoom / 100;
  const save = () => { if (done.current) return; done.current = true; const t = text.current ? runText(text.current) : was; if (t !== was) onChange({ [key]: t }); onClose(); };
  const cancel = () => { done.current = true; onClose(); };
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    el.innerHTML = runHtml(was);
    el.focus();
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r); caret.current = r.cloneRange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (text.current?.contains(t) || strip.current?.contains(t) || t.closest?.('.sel-list, .pg-run-zone')) return;
      save();
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  });
  const keep = () => { const sel = window.getSelection(); if (sel?.rangeCount && text.current?.contains(sel.anchorNode)) caret.current = sel.getRangeAt(0).cloneRange(); };
  // Text or a field goes in where the cursor was.
  const insert = (node: globalThis.Node) => {
    const el = text.current;
    if (!el) return;
    el.focus();
    const r = caret.current && el.contains(caret.current.startContainer) ? caret.current : (() => { const x = document.createRange(); x.selectNodeContents(el); x.collapse(false); return x; })();
    r.deleteContents(); r.insertNode(node); r.setStartAfter(node); r.collapse(true);
    const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r); caret.current = r.cloneRange();
  };
  const addField = (k: string) => { const t = document.createElement('template'); t.innerHTML = chipHtml(k); insert(t.content.firstChild!); };
  const align = (layout[alignKey] ?? 'center') as Align;
  const icon = (a: Align) => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{a === 'left' ? <path d="M4 6h16M4 10h10M4 14h16M4 18h10" /> : a === 'center' ? <path d="M4 6h16M7 10h10M4 14h16M7 18h10" /> : <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />}</svg>;
  return (
    <>
      <span className={'pg-run-area ' + part} style={{ top: edge }} aria-hidden="true"><span className="pg-run-tag">{label}</span></span>
      <div
        ref={text}
        className={'pg-run-text pg-run-row-edit ' + part}
        role="textbox"
        aria-label={label}
        aria-multiline="false"
        contentEditable
        suppressContentEditableWarning
        spellCheck
        style={{ ...font, top: line.top, left: line.left, right: line.right, textAlign: align === 'center' ? 'center' : align }}
        onKeyUp={keep}
        onMouseUp={keep}
        onInput={keep}
        onBlur={keep}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.preventDefault(); cancel(); } }}
        onPaste={(e) => { e.preventDefault(); const t = e.clipboardData.getData('text/plain').replace(/\s+/g, ' '); if (t) insert(document.createTextNode(t)); }}
        onDrop={(e) => e.preventDefault()}
      />
      <div ref={strip} className={'pg-run-bar ' + part} role="toolbar" aria-label={`${label} options`} style={{ zoom: 1 / k, top: (part === 'header' ? line.top + 26 : line.top - 8) * k, left: Math.max(8, line.left - 8) * k, right: 8 * k, ...(part === 'footer' ? { transform: 'translateY(-100%)' } : {}) }} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input, .nsel, select')) e.preventDefault(); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') cancel(); }}>
        <NSelect className="pg-run-sel" aria-label="Add a field" value="" onChange={(e) => e.target.value && addField(e.target.value)}>
          <option value="">Add a field…</option>
          {RUN_FIELDS.map((f) => <option key={f.k} value={f.k}>{f.label}</option>)}
        </NSelect>
        <span className="pg-run-seg" role="group" aria-label={`Place the ${part}`}>
          {(['left', 'center', 'right'] as const).map((a) => <button key={a} type="button" className={'pg-run-ic' + (align === a ? ' on' : '')} aria-pressed={align === a} aria-label={a === 'center' ? 'Centre' : a[0].toUpperCase() + a.slice(1)} data-tip={a === 'center' ? 'Centre' : a[0].toUpperCase() + a.slice(1)} onClick={() => onChange({ [alignKey]: a })}>{icon(a)}</button>)}
        </span>
        <span className="pg-run-seg" role="group" aria-label="Text style">
          <button type="button" className={'pg-run-ic' + (layout.runBold ? ' on' : '')} aria-pressed={!!layout.runBold} aria-label="Bold" data-tip="Bold" onClick={() => onChange({ runBold: !layout.runBold })}><b>B</b></button>
          <button type="button" className={'pg-run-ic' + (layout.runItalic ? ' on' : '')} aria-pressed={!!layout.runItalic} aria-label="Italic" data-tip="Italic" onClick={() => onChange({ runItalic: !layout.runItalic })}><i style={{ fontFamily: 'Georgia, serif' }}>I</i></button>
        </span>
        {part === 'header' && <label className="pg-run-check"><input type="checkbox" checked={!!layout.runLogo} onChange={(e) => onChange({ runLogo: e.target.checked })} />Organisation logo</label>}
        <label className="pg-run-check"><input type="checkbox" checked={!!layout.firstDifferent} onChange={(e) => onChange({ firstDifferent: e.target.checked })} />Different first page</label>
        <NSelect className="pg-run-sel" aria-label="Page numbers" value={layout.pageNumbers ? layout.numberStyle ?? 'n' : 'off'} onChange={(e) => onChange(e.target.value === 'off' ? { pageNumbers: false } : { pageNumbers: true, numberStyle: e.target.value as 'n' | 'page' | 'of' })}>
          <option value="off">No page numbers</option>
          <option value="n">3</option>
          <option value="page">Page 3</option>
          <option value="of">3 of 8</option>
        </NSelect>
        {layout.pageNumbers && (
          <>
            <NSelect className="pg-run-sel" aria-label="Page number position" value={layout.numberAlign ?? 'center'} onChange={(e) => onChange({ numberAlign: e.target.value as Align })}>
              <option value="left">Number on the left</option>
              <option value="center">Number in the centre</option>
              <option value="right">Number on the right</option>
            </NSelect>
            <label className="pg-run-check">Start at<input type="number" className="pg-run-num" min={0} max={999} value={layout.pageNumberStart || 1} onChange={(e) => onChange({ pageNumberStart: Math.max(0, Math.min(999, Math.round(Number(e.target.value) || 0))) })} aria-label="First page number" /></label>
          </>
        )}
        <button type="button" className="btn small-btn primary" onClick={save}>Done</button>
      </div>
    </>
  );
}
