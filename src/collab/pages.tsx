import { NSelect } from '../components/Select';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type * as Y from 'yjs';
import type { Transaction } from '@tiptap/pm/state';
import { ySyncPluginKey } from 'y-prosemirror';
import { useDismiss } from '../lib/useDismiss';

// A Collab document opens pageless, or can use one long pageless canvas,
// like Word: a page size, margins, a font for the whole document, and fonts and sizes for any
// text. The setting is part of the shared document, so everyone writing in it sees the same pages.
// Switching layout preserves the document's text formatting.

import { keepFont, readLayout, SIZES, type Layout } from './documentLayout';
export { LAYOUT_DEFAULT, SIZES, MARGINS, type Layout } from './documentLayout';
import { marginsOf } from './documentLayout';
import { PAGED } from './word/pageNumbers';
import { idsAt, marginBoxesCss, NO_IDS, startOf, type RunIds } from './running';
import { FIRST_RUN, RunningLayer, scrollerOf, type PageRun, type RunHeads } from './RunningHeads';
import { LineNumberLayer, useSheetSvg } from './word/PageExtras';
import { langOf, readLines } from './word/pageExtras';
import { PageSetupDialog } from './PageSetup';
import { Ruler } from './Ruler';
import { paginate } from './pagination';
import { clearColumns, layColumns, layLongSections, type Sheets } from './columnPages';
import { clearFlow, headerCopy, mapFlow, pushBlock, pushRow, splitAt, textLines } from './pageFlowDom';
import { Placer } from './objects/placeNode';
import './word-tools.css';

type Repeat = { top: number; left: number; width: number; html: string; maskTop: number; pageEnd: number; gapEnd: number; desk: string };

import { PAGE_FONTS } from './pageFonts';
export { PAGE_FONTS } from './pageFonts';
export const PAGE_SIZES_PT = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48];

import { applyFont, fontNow } from './textLook';
export { FontStyle, fontCss } from './fontStyle';

export function useLayout(doc: Y.Doc | undefined) {
  const [l, setL] = useState<Layout>(() => readLayout({}));
  const [ownFont, setOwnFont] = useState<string>();
  useEffect(() => {
    if (!doc) return;
    const m = doc.getMap('layout');
    const read = () => { const saved = m.toJSON() as Partial<Layout>; setL(readLayout(saved)); setOwnFont(saved.font); };
    read();
    m.observe(read);
    return () => m.unobserve(read);
  }, [doc]);
  const set = (p: Partial<Layout>) => {
    if (!doc) return;
    const m = doc.getMap('layout');
    doc.transact(() => Object.entries(keepFont(m.toJSON() as Partial<Layout>, p)).forEach(([k, v]) => m.set(k, v)));
  };
  /** `ownFont`: the font saved in the document, when there is one. A pageless page is drawn in it. */
  return [l, set, ownFont] as const;
}

// The page setup button and, on a paged document, the font and size of the selected text.
export function PageTools({ editor, layout, setLayout, part = 'both', openRequest = 0, onRunning }: { editor: Editor; layout: Layout; setLayout: (p: Partial<Layout>) => void; part?: 'both' | 'setup' | 'fonts'; openRequest?: number; onRunning?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLSpanElement>(open, () => setOpen(false));
  // Only a new request opens it: not one from before the toolbar was last drawn (Viewing, then Editing).
  const asked = useRef(openRequest);
  useEffect(() => { if (openRequest !== asked.current) { asked.current = openRequest; setOpen(true); } }, [openRequest]);
  // What the text shows: a heading's own size, and nothing where the words selected have several.
  const cur = part === 'setup' ? { family: null, pt: layout.pt } : fontNow(editor, layout);
  const sizeText = cur.pt === undefined ? '' : String(cur.pt), selectedSize = cur.pt ?? layout.pt;
  const [sizeDraft, setSizeDraft] = useState(sizeText);
  const cancelSize = useRef(false);
  useEffect(() => setSizeDraft(sizeText), [sizeText]);
  const apply = (p: { family?: string | null; pt?: number | null }) => applyFont(editor, p);
  // From 10.5 the buttons go to 10 and 11, then a point at a time.
  const step = (dir: 1 | -1) => changeSize(dir > 0 ? Math.floor(selectedSize) + 1 : Math.ceil(selectedSize) - 1);
  const changeSize = (value: number) => {
    const pt = Math.min(400, Math.max(1, Math.round(value * 2) / 2));
    setSizeDraft(String(pt));
    apply({ pt });
  };
  const commitSize = () => {
    if (cancelSize.current) { cancelSize.current = false; return; }
    const value = Number(sizeDraft);
    if (sizeDraft === sizeText) return;
    if (!sizeDraft.trim() || !Number.isFinite(value)) { setSizeDraft(sizeText); return; }
    changeSize(value);
  };
  return (
    <>
      {part !== 'setup' && (
        <span className="pg-fonts">
          <NSelect className="pg-sel pg-font tb-box" aria-label="Font" value={cur.family === undefined ? 'mixed' : cur.family ?? ''} onChange={(e) => apply({ family: e.target.value || null })} onMouseDown={(e) => e.stopPropagation()}>
            {cur.family === undefined && <option value="mixed" disabled>Mixed</option>}
            <option value="">{layout.font}</option>
            {PAGE_FONTS.map((f) => (
              <option key={f} value={f} style={{ fontFamily: f }}>
                {f}
              </option>
            ))}
          </NSelect>
          <span className="pg-size-controls tb-box">
            <button type="button" aria-label="Decrease font size" onMouseDown={(e) => e.preventDefault()} onClick={() => step(-1)}>−</button>
            <input aria-label="Font size" inputMode="decimal" placeholder={cur.pt === undefined ? '–' : undefined} value={sizeDraft} onChange={(e) => setSizeDraft(e.target.value)} onBlur={() => commitSize()} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commitSize(); } if (e.key === 'Escape') { cancelSize.current = true; setSizeDraft(sizeText); editor.commands.focus(); } }} />
            <button type="button" aria-label="Increase font size" onMouseDown={(e) => e.preventDefault()} onClick={() => step(1)}>+</button>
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

const rootsOf = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.ProseMirror > *, .cd-view > :not(.task-body), .cd-view > .task-body > *, .doc-ends')].filter((b) => b.getClientRects().length > 0);
// A paged document: white sheets of the chosen size, with a line and a page number where each
// page ends, and the same page size and margins when printed.
export function Paper({ layout, children, appearance = 'auto', paged = layout.paged, editor, ruler = false, onMargins, onTabs, hf, sized = false, font, tools = true }: { /** The toolbar is on the page. */ tools?: boolean; sized?: boolean; /** The font saved in the document, for its pageless page. */ font?: string; hf: RunHeads; editor?:Editor; layout: Layout; children: ReactNode; appearance?: 'auto' | 'white' | 'black'; paged?: boolean; ruler?: boolean; onMargins?: (m: import('./documentLayout').PageMargins) => void; onTabs?: (t: number[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const pages = hf.pages.length;
  const hfRef = useRef(hf);
  hfRef.current = hf;
  // Table headings drawn again where a table continues on the next page.
  const [repeated, setRepeated] = useState<Repeat[]>([]);
  const repeatKey = useRef('[]');
  const desk = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);
  // Insert → Header or Footer: write it on the page you are looking at.
  const handled = useRef(0);
  useEffect(() => {
    const request = hf.request;
    if (!request || handled.current === request.n || !paged) return;
    const paper = paperRef.current;
    if (!paper) return;
    handled.current = request.n;
    const r = paper.getBoundingClientRect(), z = r.height / Math.max(1, paper.offsetHeight);
    const page = Math.max(0, Math.min(pages - 1, Math.floor((window.innerHeight / 3 - r.top) / (stride * z))));
    hf.start({ page: hf.at?.page ?? page, part: request.part });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hf.request?.n, paged]);
  // Pages open as wide as the space allows (up to 125%), so the page fills the window.
  const [zoomChoice, setZoomChoice] = useState('fill');
  const [available, setAvailable] = useState({ width: 800, height: 650 });
  const base = SIZES.a4;
  const s = layout.orientation === 'landscape' ? { ...base, w: base.h, h: base.w } : base;
  const mg = marginsOf(layout);
  const inner = s.h - mg.top - mg.bottom;
  // The first page's text starts below its header when the header is taller than the margin.
  const first = hf.box(0, hf.pageRun(0).ids), last = hf.box(pages - 1, hf.pageRun(pages - 1).ids);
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
  // A page wider than its room can be scrolled sideways, and what stands round it stays (settings-pane.css).
  const wide = paged && (s.w * zoom) / 100 > available.width + 34;
  useLayoutEffect(() => {
    const shell = wide ? desk.current?.closest<HTMLElement>('.dp') : null;
    if (!shell) return;
    const pan = () => shell.style.setProperty('--pan', shell.scrollLeft + 'px');
    shell.classList.add('is-wide');
    shell.addEventListener('scroll', pan, { passive: true });
    return () => { shell.scrollLeft = 0; shell.classList.remove('is-wide'); shell.style.removeProperty('--pan'); shell.removeEventListener('scroll', pan); };
  }, [wide]);
  // What the page stays with while it is laid out again: a block, and how far down the window a point of it is.
  // Laying out takes a few rounds, so it holds for a moment, or until the teacher does something.
  const steady = useRef<{ el: HTMLElement; at: number; part: number } | null>(null), holds = useRef(0);
  useEffect(() => {
    const stop = () => { steady.current = null; }, by = ['wheel', 'touchmove', 'pointerdown', 'keydown'];
    by.forEach((n) => window.addEventListener(n, stop, { capture: true, passive: true }));
    return () => { window.clearTimeout(holds.current); by.forEach((n) => window.removeEventListener(n, stop, true)); };
  }, []);
  const steadyOn = (writing: boolean) => {
    const box = ref.current; if (!box) return;
    window.clearTimeout(holds.current); holds.current = window.setTimeout(() => { steady.current = null; }, 700);
    if (steady.current?.el.isConnected) return;
    const top = (parseFloat(getComputedStyle(box).getPropertyValue('--cd-bar-bottom')) || 0) + 40, roots = rootsOf(box);
    if (writing && editor && !editor.isDestroyed && editor.view.hasFocus()) {
      const at = editor.view.domAtPos(editor.state.selection.head).node, mine = roots.find((b) => b.contains(at)), r = mine?.getBoundingClientRect();
      if (mine && r && r.bottom > top - 40 && r.top < window.innerHeight) return void (steady.current = { el: mine, at: r.top, part: 0 });
    }
    const el = roots.find((b) => b.getBoundingClientRect().bottom > top), r = el?.getBoundingClientRect();
    // At the very top of the document there is nothing above to make room for.
    if (el && r && scrollerOf(box).scrollTop > 0) steady.current = r.top > top ? { el, at: r.top, part: 0 } : { el, at: top, part: (top - r.top) / r.height };
  };
  // The page gets larger or smaller (its zoom, or the room beside it): the lines being read stay where they are.
  const scaled = useRef(zoom);
  if (paged && scaled.current !== zoom) steadyOn(false); // the page still has its old size here
  useLayoutEffect(() => { scaled.current = zoom; }, [zoom]);
  // Somebody else writes further up: the line being written stays where it is, also when it goes on to the next page.
  const steadyRef = useRef(steadyOn); steadyRef.current = steadyOn;
  useEffect(() => {
    if (!editor || !paged) return;
    const before = ({ transaction: tr }: { transaction: Transaction }) => { if (tr.docChanged && tr.getMeta(ySyncPluginKey)?.isChangeOrigin && !tr.getMeta(ySyncPluginKey)?.isUndoRedoOperation) steadyRef.current(true); };
    editor.on('beforeTransaction', before);
    return () => { editor.off('beforeTransaction', before); };
  }, [editor, paged]);
  // Reserve the top and bottom margins between sheets in document coordinates.
  // Zoom only scales this layout; it must never change the number of sheets.
  useLayoutEffect(() => {
    const el=ref.current;if(!el)return;
    let measuring=false,frame=0;
    // Layout-only styles must not be reparsed as collaborative document edits.
    const mutate=(fn:()=>void)=>{const observer=editor&&!editor.isDestroyed?(editor.view as unknown as {domObserver:{flush:()=>void;stop:()=>void;start:()=>void}}).domObserver:null;observer?.flush();observer?.stop();try{fn();}finally{observer?.start();}};
    // Pictures, boxes and shapes that stand free on the page, with the words round them (objects/placeFlow.ts).
    const placer=new Placer(el,editor);
    const settle=(ro:ResizeObserver,mo:MutationObserver)=>{placer.elements().forEach(x=>ro.observe(x));mo.takeRecords();};
    if(!paged){
      let frame=0;
      const lay=()=>{if(!placer.on&&!placer.any())return;mutate(()=>clearFlow(el));
        const text=el.querySelector<HTMLElement>('.ProseMirror, .cd-view');if(!text)return;
        const cs=getComputedStyle(text),r=text.getBoundingClientRect(),left=r.left+parseFloat(cs.paddingLeft),width=text.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
        const flow=(x:DOMRect)=>({top:x.top-r.top,bottom:x.bottom-r.top,left:x.left-left,right:x.right-left});
        placer.words({blocks:()=>rootsOf(el),measure:flow,sheets:()=>[{from:0,top:0,room:Infinity}],env:{paged:false,w:width,h:Infinity,left:mg.left,width}},mutate);
        mutate(()=>placer.things(flow,(_,x,y)=>({x,y})));settle(ro,mo);};
      const again=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(lay);};
      const ro=new ResizeObserver(again),mo=new MutationObserver(records=>{if(records.some(r=>r.type!=='attributes'||r.attributeName!=='style'))again();});
      lay();ro.observe(el);mo.observe(el,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-place']});
      return()=>{cancelAnimationFrame(frame);ro.disconnect();mo.disconnect();mutate(()=>{placer.clear();clearFlow(el);});};
    }
    // What each page starts with decides whose header and footer it has, and so how much room is left.
    const runIn=()=>{const sections=[...el.querySelectorAll('.doc-section')];return(b?:Element|null):PageRun=>{const at=b?.closest('.doc-section');return{ids:b?idsAt(b):NO_IDS,section:at?sections.indexOf(at):-1,own:{header:!!at?.hasAttribute('data-header-id'),footer:!!at?.hasAttribute('data-footer-id')}};};};
    const pagesOf=(roots:HTMLElement[],flow:(r:DOMRect)=>{top:number;bottom:number})=>{
      const runAt=runIn(),runs:PageRun[]=[roots.length?runAt(roots[0]):FIRST_RUN];
      const map=mapFlow(roots,flow,{lines:true,rows:true}),boxAt=(i:number)=>hfRef.current.box(i,(runs[i]??runs[runs.length-1]).ids),room=(i:number)=>{const b=boxAt(i);return s.h-b.top-b.bottom;};
      const cuts=paginate(map.total,(i,gap)=>{const t=gap>=0?map.targets[gap]:null;if(i)runs[i]=t?runAt(t.el):runs[i-1];return room(i);},map.gaps);
      return{map,cuts,runs,box:boxAt,room};
    };
    const measure=()=>{if(measuring)return;measuring=true;
      // The text is shorter for a moment while it is measured: what you were looking at stays where it was.
      const scroller=scrollerOf(el),was=scroller.scrollTop;
      mutate(()=>{clearColumns(el);clearFlow(el);});
      const paper0=el.closest<HTMLElement>('.pg-paper');
      if(paper0&&(placer.on||placer.any())){
        const z=Number.parseFloat(getComputedStyle(paper0).zoom)||1,pr=paper0.getBoundingClientRect(),m=(el.getBoundingClientRect().top-pr.top)/z,left=pr.left/z+mg.left;
        const flow=(r:DOMRect)=>({top:(r.top-pr.top)/z-m,bottom:(r.bottom-pr.top)/z-m,left:r.left/z-left,right:r.right/z-left});
        const cols=(layout.columns||1)>1;
        placer.words({blocks:()=>rootsOf(el),measure:flow,env:{paged:true,w:s.w,h:s.h,left:mg.left,width:cols?0:s.w-mg.left-mg.right},sheets:()=>{const f=pagesOf(rootsOf(el),flow);return[{from:0,top:f.box(0).top,room:f.room(0)},...f.cuts.map((c,k)=>({from:c.start,top:f.box(k+1).top+(c.repeat?.height??0),room:f.room(k+1)-(c.repeat?.height??0)}))];}},mutate);
      }
      mutate(()=>{
      const paper=el.closest<HTMLElement>('.pg-paper');if(!paper)return;
      const scale=Number.parseFloat(getComputedStyle(paper).zoom)||1,top=paper.getBoundingClientRect().top;
      const roots=rootsOf(el);
      const repeats:Repeat[]=[];
      const box=hfRef.current.box,runAt=runIn();
      let runs:PageRun[]=[roots.length?runAt(roots[0]):FIRST_RUN];
      const idsOf=(i:number):RunIds=>(runs[i]??runs[runs.length-1]).ids;
      const m=(el.getBoundingClientRect().top-top)/scale;
      const sheets=(list:PageRun[]):Sheets=>({at:(r)=>{const now=paper.getBoundingClientRect().top;return{top:(r.top-now)/scale,bottom:(r.bottom-now)/scale};},pageAt:(y)=>Math.max(0,Math.floor(y/stride)),
        page:(i)=>{const b=box(i,(list[i]??list[list.length-1]).ids);return{top:i*stride+b.top,bottom:i*stride+s.h-b.bottom};},
        starts:(i,block)=>{while(list.length<i)list.push(list[list.length-1]);list[i]=runAt(block);}});
      if((layout.columns||1)>1){
        // Columns: each page fills its columns before the text goes on to the next (columnPages.ts).
        const host=roots[0]?.parentElement;
        if(host)layColumns(host,roots.flatMap(b=>b.matches('.studio-form')&&b.offsetHeight>inner?[...b.children].filter(c=>c instanceof HTMLElement) as HTMLElement[]:[b]),Math.min(3,layout.columns),sheets(runs));
      }else{
        // The same page breaks as Print and the downloads (pagination.ts): keep with next, keep
        // lines together, widow and orphan control, page break before, and table headings that
        // repeat on each page.
        // Read afresh each time: the browser can scroll the page a little while it is laid out.
        const paperY=(r:DOMRect)=>{const now=paper.getBoundingClientRect().top;return{top:(r.top-now)/scale,bottom:(r.bottom-now)/scale};};
        const flowed=pagesOf(roots,(r)=>{const y=paperY(r);return{top:y.top-m,bottom:y.bottom-m};}),{map,cuts}=flowed;
        runs=flowed.runs;
        const paperLeft=paper.getBoundingClientRect().left;
        cuts.forEach((cut,k)=>{
          const t=cut.gap>=0?map.targets[cut.gap]:null;if(!t)return;
          const pageTop=(k+1)*stride+box(k+1,idsOf(k+1)).top,want=pageTop+(cut.repeat?.height??0);
          if(t.kind==='block')pushBlock(t.el,want-paperY(t.el.getBoundingClientRect()).top);
          else if(t.kind==='row'){
            const rowTop=paperY(t.el.getBoundingClientRect()).top;pushRow(t.el,want-rowTop);
            if(cut.repeat&&t.header.length){const tr=t.table.getBoundingClientRect();repeats.push({top:pageTop,left:(tr.left-paperLeft)/scale,width:tr.width/scale,html:headerCopy(t.table,t.header,scale),maskTop:rowTop,pageEnd:k*stride+s.h,gapEnd:(k+1)*stride,desk:getComputedStyle(paper.closest('.pg-desk')??paper).backgroundColor});}
          }else{
            const lines=textLines(t.el,paperY),line=lines[t.line];if(!line)return;
            splitAt(t.el,line.top-paperY(t.el.getBoundingClientRect()).top,want-line.top);
          }
        });
        layLongSections(roots,sheets(runs));
      }
      if(placer.on){const pr=paper.getBoundingClientRect();placer.things((r)=>({top:(r.top-pr.top)/scale,bottom:(r.bottom-pr.top)/scale,left:(r.left-pr.left)/scale,right:(r.right-pr.left)/scale}),(page,x,y)=>({x,y:page*stride+y}));}
      const next=JSON.stringify(repeats);if(next!==repeatKey.current){repeatKey.current=next;setRepeated(repeats);}
      const count=Math.max(1,Math.ceil((m+el.offsetHeight+box(runs.length-1,idsOf(runs.length-1)).bottom+pageGap-1)/stride));
      // A block too tall for its page (a form, an activity) runs through the margins: a click there is for the block.
      const tall=roots.filter(b=>b.matches('.react-renderer, .studio-form')&&!b.querySelector('.pg-split, .pg-row-push')).map(b=>{const r=b.getBoundingClientRect(),now=paper.getBoundingClientRect().top;return{top:(r.top-now)/scale,bottom:(r.bottom-now)/scale};});
      const over=(from:number,to:number)=>tall.some(b=>b.top<to-2&&b.bottom>from+2);
      const list=Array.from({length:count},(_,i):PageRun=>{const run=runs[i]??runs[runs.length-1],b=box(i,run.ids),y=i*stride,header=over(y,y+b.top),footer=over(y+s.h-b.bottom,y+s.h);return header||footer?{...run,under:{header,footer}}:run;});
      if(JSON.stringify(list)!==JSON.stringify(hfRef.current.pages))hfRef.current.setPages(list);});if(scroller.scrollTop!==was)scroller.scrollTop=was;const keep=steady.current;if(keep?.el.isConnected){const r=keep.el.getBoundingClientRect(),off=Math.round(r.top+r.height*keep.part-keep.at);if(off)scroller.scrollTop+=off;}if(placer.on)settle(ro,mo);measuring=false;window.dispatchEvent(new CustomEvent(PAGED));
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(measure);};
    const ro=new ResizeObserver(schedule),mo=new MutationObserver(records=>{if(records.some(r=>r.type!=='attributes'||r.attributeName!=='style'))schedule();});
    measure();ro.observe(el);mo.observe(el,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-place']});
    return()=>{cancelAnimationFrame(frame);ro.disconnect();mo.disconnect();mutate(()=>{clearColumns(el);placer.clear();clearFlow(el);});};
  },[first.top,mg.top,mg.bottom,inner,s.h,stride,paged,zoom,editor,layout.columns,hf.shape]);
  useEffect(() => {
    if (!paged) return;
    const st = document.createElement('style');
    st.textContent = `@page { size: ${s.css} ${layout.orientation}; margin: ${first.top / 96}in ${mg.right / 96}in ${first.bottom / 96}in ${mg.left / 96}in; } ${marginBoxesCss({ ...layout, running: hf.running }, hf.ctx)}`;
    document.head.appendChild(st);
    return () => st.remove();
  }, [s.css, first.top, first.bottom, mg.left, mg.right, paged, layout, hf.running, hf.ctx]);
  // Where the toolbar ends as you scroll: the ruler and the tabs panel stick below it. The toolbar's height changes as it wraps.
  useEffect(() => {
    const shell = desk.current?.closest<HTMLElement>('.cd');
    // Someone who only reads or comments has no toolbar: everything rests under the page's own bar.
    const bar = shell?.querySelector<HTMLElement>('.cd-pagebar') ?? shell?.closest('.dp')?.querySelector<HTMLElement>('.dp-bar');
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
  }, [tools]);
  // While a header or footer is being written the text only waits: one click there changes nothing, and
  // a double-click goes back to it, with the cursor where you clicked.
  const hold = (e: React.MouseEvent) => { if (hf.at) { e.preventDefault(); e.stopPropagation(); } };
  const leave = (e: React.MouseEvent) => {
    if (!hf.at || (e.target as Element).closest('.pg-running, .pg-hf-edit')) return;
    const at = editor?.view.posAtCoords({ left: e.clientX, top: e.clientY });
    hf.close();
    if (at && editor) editor.commands.setTextSelection(at.pos);
  };
  const extras = useSheetSvg(layout, s, mg);
  return (
    <div className={paged ? 'pg-desk' : undefined} ref={desk}>
      <div className={paged ? 'pg-column' : 'pg-flow-column'}>
      {paged && ruler && <Ruler width={s.w} zoom={zoom} margins={mg} onChange={(m2) => onMargins?.(m2)} canEdit={!!onMargins} editor={editor} tabs={layout.tabs} onTabs={onTabs} />}
      <div ref={paperRef} onDoubleClick={leave} className={paged ? 'pg-paper' + (layout.sized ? ' is-sized' : '') + (hf.at ? ' pg-running-on' : '') : 'pg-flow' + (sized ? ' is-sized' : '') + (font ? ' has-font' : '') + (readLines(layout.lineNumbers) ? ' has-lines' : '')} data-paper-theme={appearance} data-stride={paged ? stride : undefined} data-first={startOf(layout)} data-format={layout.numberFormat ?? 'n'} style={paged ? { ['--pg-z' as string]: zoom / 100, width: s.w, minHeight: pages * s.h + (pages-1)*pageGap, padding: `${first.top}px ${mg.right}px ${last.bottom}px ${mg.left}px`, ...(layout.pageColour && appearance !== 'black' ? { ['--pg-page-colour' as string]: layout.pageColour } : {}), ['--pg-font' as string]: `'${layout.font}'`, ['--pg-pt' as string]: `${layout.pt}pt`, ['--pg-line-height' as string]: layout.lineSpacing, ['--pg-columns' as string]: layout.columns, zoom: zoom / 100 } : { ...(sized ? { ['--pg-pt' as string]: `${layout.pt}pt` } : {}), ...(font ? { ['--pg-font' as string]: `'${font}'` } : {}) }}>
        {paged&&Array.from({length:pages},(_,i)=><div key={'sheet-'+i} className="pg-sheet" aria-hidden="true" style={{top:i*stride,height:s.h}} {...(extras?{dangerouslySetInnerHTML:{__html:extras}}:{})}/>)}
        <div ref={ref} className={[paged ? 'pg-text' : '', layout.hyphenate ? 'doc-hyphens' : ''].filter(Boolean).join(' ') || undefined} lang={langOf(layout) ?? undefined} onMouseDownCapture={hold}>
          {children}
        </div>
        <LineNumberLayer layout={layout} paper={paperRef} stride={paged ? stride : null} />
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
        {paged && <RunningLayer hf={hf} stride={stride} size={s} side={mg} zoom={zoom} />}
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
