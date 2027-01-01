import { barBottom } from './barBottom';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import Collaboration from '@tiptap/extension-collaboration';
import { Cursors } from './cursors';
import { CaretKept } from './caretKept';
import Placeholder from '@tiptap/extension-placeholder';
import { TaskRenderer } from '../components/TaskRenderer';
import { Glyph } from '../components/CommandIcons';
import { cleanPastedHTML } from '../editor/pasteClean';
import { useEditorKeys } from '../editor/editorKeys';
import { ElementBar } from '../editor/ElementBar';
import { elementKinds } from '../editor/elementKinds';
import { elementTab, frontElementTab, useElementTab } from '../editor/elementTabCore';
import { TableHandles } from '../editor/TableHandles';
import { TableInsert } from '../editor/TableInsert';
import { newId } from '../lib/tasks';
import { tell } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { DOC_NODES, addPictures } from './docKit';
import { KeepRedo } from './keepRedo';
import { DocTab, DocumentIndent, DocumentSection, PageBreak, sectionRunning } from './DocumentStructure';
import { ShowMarks } from './marks';
import { BUILD } from './guard';
import { pageMetrics, type Layout } from './documentLayout';
import type { CollabSession } from './session';
import { FontStyle } from './fontStyle';
import { RunField, RunKeys, insertFields, setFieldValues } from './RunField';
import { FIELDS, NO_IDS, fieldText, fillRunning, footerDistance, hasField, hasTabs, headerDistance, isEmptyRun, isNumbered, keyFor, legacyRunning, roomFor, runKey, slotFor, startOf, tabCells, withPageNumber, withoutPageNumber, type Part, type RunCtx, type RunIds, type Slot } from './running';
import { ensureRich, replaceRunning, runField, useRunning, writeRunning } from './runningStore';
import './running.css';

// Headers and footers on the page, as in a word processor: double-click the top or bottom margin (or
// Insert → Header and footer) and write there, with the document's own toolbar. The page's text
// fades, a dashed line marks the area, and Escape or a double-click in the text goes back. Every page
// shows it as you write, for everyone. Its settings are in the panel on the right (RunningPane.tsx).

// Where each page starts: which section's header and footer it shows, and the section it is in.
export type PageRun = { ids: RunIds; section: number; own: { header: boolean; footer: boolean }; /** A block too tall for its page is in this margin. */ under?: { header: boolean; footer: boolean } };
export const FIRST_RUN: PageRun = { ids: NO_IDS, section: -1, own: { header: false, footer: false } };
type At = { page: number; part: Part };
type Request = { part: Part; n: number; number?: boolean };
type Point = { x: number; y: number };

export type RunHeads = ReturnType<typeof useRunningHeads>;
export function useRunningHeads({ session, layout, setLayout, body, canEdit, denied, title, author, me, color, space, paged, phone }: {
  session: CollabSession; layout: Layout; setLayout: (p: Partial<Layout>) => void; body: Editor | null; canEdit: boolean; denied: string; title: string; author: string; me: { uid: string; name: string }; color: string; space: string; paged: boolean; phone: boolean;
}) {
  const doc = session.doc, running = useRunning(doc, layout);
  const [at, setAt] = useState<At | null>(null);
  const [pane, setPaneOpen] = useState(false);
  // The panel takes some of the page's width, so the page changes size: what you are writing stays where it is.
  const held = useRef<{ top: number; until: number } | null>(null);
  const setPane = (on: boolean) => { const el = document.querySelector('.pg-hf-edit > .pg-hf'); held.current = el ? { top: el.getBoundingClientRect().top, until: Date.now() + 1500 } : null; setPaneOpen(on); };
  // The options are a tab of the pane at the right: it opens for them. With no pane (a narrow screen) they are a panel.
  const [optionsAsked, setOptionsAsked] = useState(0);
  const showOptions = () => { const t = elementTab(); setOptionsAsked((n) => n + 1); if (t.host || t.open) { frontElementTab(true); t.open?.(); } else setPane(true); };
  const [editor, setEditor] = useState<Editor | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [pages, setPages] = useState<PageRun[]>([FIRST_RUN]);
  const [logo, setLogo] = useState<RunCtx['logo']>(null);
  const point = useRef<Point | null>(null), opened = useRef(0), settled = useRef(false);
  const useLogo = !!at || Object.values(running).some((j) => hasField(j, 'logo'));
  useEffect(() => {
    if (!useLogo) return;
    let on = true;
    void import('../lib/brand').then((m) => m.orgMark()).then((b) => { if (on && b) setLogo({ url: b.dataUrl, w: b.w, h: b.h }); }).catch(() => {});
    return () => { on = false; };
  }, [useLogo]);
  const ctx = useMemo<RunCtx>(() => ({ title, author, logo }), [title, author, logo]);
  const height = pageMetrics(layout).h;

  const pageRun = (i: number) => pages[i] ?? pages[pages.length - 1] ?? FIRST_RUN;
  const keyAt = (part: Part, page: number, ids = pageRun(page).ids) => keyFor(layout, part, page, ids);
  const heightOf = (key: string) => (isEmptyRun(running[key]) && !(at && keyAt(at.part, at.page) === key) ? 0 : heights[key] ?? 0);
  // Where the text starts and ends on a page: below a tall header, above a tall footer.
  const box = (page: number, ids: RunIds) => roomFor(layout, height, heightOf(keyAt('header', page, ids)), heightOf(keyAt('footer', page, ids)));
  // Changes when any page's room could have.
  const shape = JSON.stringify([Object.keys({ ...running, ...heights }).sort().map((k) => [k, heightOf(k)]), layout.firstDifferent, layout.evenDifferent, layout.pageNumberStart, headerDistance(layout), footerDistance(layout)]);

  const start = (next: At, where: Point | null = null) => {
    if (!canEdit) return void (denied && tell(denied));
    ensureRich(doc);
    point.current = where;
    opened.current = Date.now();
    settled.current = false;
    setAt(next);
  };
  const close = (focus = true) => { setAt(null); setPane(false); setEditor(null); if (focus) body?.view.focus(); };
  // What only pages can show turns them on by itself, and says so, with Undo.
  const needPages = (why: string) => { if (layout.paged) return; setLayout({ paged: true }); showUndo(why, () => setLayout({ paged: false }), true); };
  // Insert → Header, Footer or Page numbers, and Page setup: on the page you are looking at.
  const write = (part: Part, number = false) => {
    if (!canEdit) return void (denied && tell(denied));
    needPages('Pages are on now, because headers and footers need them.');
    if (phone) { if (number) setNumbered(true); return start({ page: layout.firstDifferent ? 0 : 2, part }); } // in a sheet (PhoneDoc.tsx)
    setRequest({ part, n: Date.now(), number });
  };
  // The page number asked for, once the footer is there to put it in.
  const wantsNumber = useRef(false);
  useEffect(() => { if (request?.number) { wantsNumber.current = true; showOptions(); } }, [request]);
  useEffect(() => {
    if (!editor || at?.part !== request?.part || !wantsNumber.current) return;
    wantsNumber.current = false;
    if (hasField(editor.getJSON(), 'page')) return;
    const c = editor.chain().focus('end');
    if (!editor.isEmpty) c.splitBlock();
    c.setTextAlign('center').run();
    insertFields(editor, ['page']);
  }, [editor, at, request]);
  useEffect(() => { if (at && (!canEdit || (!paged && !phone))) close(false); }, [canEdit, paged]); // eslint-disable-line react-hooks/exhaustive-deps
  // Writing in the text again leaves the header; the menus give the text its focus back as they close, just after opening.
  useEffect(() => {
    if (!body || !at || phone) return;
    // On a slow computer that can be long after, so what counts is whether the header has been written in yet, or the text pressed.
    const back = () => { if (!settled.current || Date.now() - opened.current < 600) window.setTimeout(() => editor?.view.focus(), 0); else close(false); };
    const here = () => { settled.current = true; }, dom = body.view.dom;
    body.on('focus', back); editor?.on('focus', here); dom.addEventListener('pointerdown', here, true);
    if (editor?.isFocused) here();
    return () => { body.off('focus', back); editor?.off('focus', here); dom.removeEventListener('pointerdown', here, true); };
  }, [body, editor, !!at]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = pages.length;
  const setHeight = useCallback((key: string, h: number) => setHeights((x) => (Math.abs((x[key] ?? 0) - h) < 0.5 ? x : { ...x, [key]: h })), []);
  // Turning page numbers on or off in Page setup: a number in the middle of each footer, or none.
  const setNumbered = (on: boolean) => {
    ensureRich(doc);
    doc.transact(() => {
      const now = running;
      if (!on) { for (const [k, j] of Object.entries(now)) if (hasField(j, 'page')) writeRunning(doc, k, withoutPageNumber(j)); return; }
      const slots: Slot[] = ['footer', ...(layout.firstDifferent ? ['footerFirst' as const] : []), ...(layout.evenDifferent ? ['footerEven' as const] : [])];
      if (!isNumbered(now)) for (const s of slots) writeRunning(doc, s, withPageNumber(now[s]));
    });
  };
  // This section's own header, starting as a copy of the one it shows now; or the same as the section before.
  const setSame = (part: Part, same: boolean) => {
    const run = at && pageRun(at.page);
    if (!body || !run || run.section < 0) return;
    if (same) return void sectionRunning(body, run.section, part, null);
    const id = newId().replace(/[^\w]/g, '').slice(0, 8);
    doc.transact(() => { for (const s of [part, `${part}First`, `${part}Even`] as Slot[]) { const j = running[runKey(s, run.ids[part])]; if (j) writeRunning(doc, runKey(s, id), j); } });
    sectionRunning(body, run.section, part, id);
  };
  // An earlier version's headers and footers come back with it.
  const restore = (l: Layout) => {
    const { running: r, ...rest } = l, next = r ?? legacyRunning(l);
    setLayout({ ...rest, hfRich: true, headerDistance: headerDistance(l), footerDistance: footerDistance(l), pageNumberStart: startOf(l), numberFormat: l.numberFormat ?? 'n', firstDifferent: !!l.firstDifferent, evenDifferent: !!l.evenDifferent });
    replaceRunning(doc, next);
  };
  return { doc, session, layout, setLayout, running, ctx, canEdit, denied, at, setAt, start, close, write, needPages, request, pane, setPane, showOptions, optionsAsked, editor, setEditor, held, setHeight, pages, setPages, pageRun, count, keyAt, box, shape, setNumbered, setSame, restore, numbered: isNumbered(running), me, color, space, point, distance: { header: headerDistance(layout), footer: footerDistance(layout) } };
}

// ------------------------------------------------------------------ a header or footer to read
const Text = memo(function Text({ json, space }: { json: string; space: string }) {
  const groups = useMemo(() => {
    const out: (JSONContent[] | JSONContent)[] = [];
    for (const b of (JSON.parse(json) as JSONContent).content ?? []) {
      const last = out[out.length - 1];
      if (hasTabs(b)) out.push(b); else if (Array.isArray(last)) last.push(b); else out.push([b]);
    }
    return out;
  }, [json]);
  const show = (content: JSONContent[]) => <TaskRenderer content={{ type: 'doc', content }} responses={{}} onChange={() => {}} classId={space} />;
  return <>{groups.map((g, i) => (Array.isArray(g) ? <div key={i}>{show(g)}</div> : <div key={i} className="run-tabs">{tabCells(g).map((c, k) => <div key={k}>{c.content?.length ? show([c]) : null}</div>)}</div>))}</>;
});

// A header or footer drawn once for each page, and once out of sight to know its height.
export function RunningLayer({ hf, stride, size, side, zoom }: { hf: RunHeads; stride: number; size: { w: number; h: number }; side: { left: number; right: number }; zoom: number }) {
  const { layout, running, at } = hf, count = hf.count;
  const filled = (key: string, page: number) => JSON.stringify(fillRunning(running[key] ?? { type: 'doc' }, layout, page, count, hf.ctx));
  const editing = at ? hf.keyAt(at.part, Math.min(at.page, count - 1)) : '';
  const used = useMemo(() => [...new Set(hf.pages.flatMap((_, i) => (['header', 'footer'] as const).map((p) => hf.keyAt(p, i))))], [hf.pages, hf.shape]); // eslint-disable-line react-hooks/exhaustive-deps
  const zone = (page: number, part: Part) => (hf.canEdit || hf.denied ? {
    title: hf.canEdit && !at ? `Double-click to write the ${part}` : undefined,
    onMouseDown: (e: React.MouseEvent) => {
      // Already writing one: a click goes to the place you click, on any page.
      if (!at) return;
      e.preventDefault();
      if (at.page !== page || at.part !== part) hf.start({ page, part }, { x: e.clientX, y: e.clientY });
      else hf.editor?.view.focus();
    },
    onDoubleClick: (e: React.MouseEvent) => { if (!at) hf.start({ page, part }, { x: e.clientX, y: e.clientY }); },
  } : {});
  return (
    <>
      <div className="pg-hf-measure" aria-hidden="true" {...{ inert: '' }} style={{ width: size.w - side.left - side.right }}>
        {used.filter((k) => !isEmptyRun(running[k])).map((k) => <Measured key={k} onHeight={(h) => hf.setHeight(k, h)} live={editing === k ? hf.editor : null}><Text json={filled(k, 0)} space={hf.space} /></Measured>)}
      </div>
      {Array.from({ length: count }, (_, i) => {
        const run = hf.pageRun(i), room = hf.box(i, run.ids);
        return (
          <div key={i} className="pg-running" style={{ top: i * stride, height: size.h }}>
            {/* Double-click the top or bottom margin to write the header or footer there. */}
            <span className={'pg-run-zone top' + ((hf.canEdit || hf.denied) && !run.under?.header ? ' editable' : '')} style={{ top: 0, height: room.top, left: 0, right: 0 }} {...zone(i, 'header')} />
            <span className={'pg-run-zone bottom' + ((hf.canEdit || hf.denied) && !run.under?.footer ? ' editable' : '')} style={{ bottom: 0, height: room.bottom, left: 0, right: 0 }} {...zone(i, 'footer')} />
            {(['header', 'footer'] as const).map((part) => {
              const key = hf.keyAt(part, i), here = at?.page === i && at.part === part;
              if (isEmptyRun(running[key]) || here) return null;
              const place = { left: side.left, right: side.right, ...(part === 'header' ? { top: hf.distance.header } : { bottom: hf.distance.footer }) };
              // Read once, on the first page; the same words on every page would only repeat.
              const reader = i === 0 ? { role: 'group', 'aria-label': part === 'header' ? 'Header' : 'Footer' } : { 'aria-hidden': true, inert: '' };
              return <div key={part} className={`pg-running-${part} pg-hf doc cd-doc`} style={place} {...reader}><Text json={filled(key, i)} space={hf.space} /></div>;
            })}
          </div>
        );
      })}
      {at && <RunningEditor key={editing} hf={hf} field={editing} page={Math.min(at.page, count - 1)} part={at.part} stride={stride} size={size} side={side} zoom={zoom} />}
    </>
  );
}
function Measured({ children, onHeight, live }: { children: React.ReactNode; onHeight: (h: number) => void; live: Editor | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || live) return;
    const read = () => onHeight(el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={ref} className="pg-hf doc cd-doc">{children}</div>;
}

// ------------------------------------------------------------------ writing one
// A table is set up as it is in the text (its handles, its settings); everything else is plain writing here.
const notTables = () => elementKinds().map(([type]) => type).filter((type) => type !== 'table');
// What scrolls the page: the document's own window, or the whole page.
export function scrollerOf(el: Element): Element {
  for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight) return x;
  return document.scrollingElement ?? document.documentElement;
}
export function runLabel(layout: Layout, part: Part, page: number, section: number): string {
  const slot = slotFor(layout, part, page), name = part;
  const which = slot.endsWith('First') ? `First page ${name}` : slot.endsWith('Even') ? `Even page ${name}` : layout.evenDifferent ? `Odd page ${name}` : part === 'header' ? 'Header' : 'Footer';
  return section >= 0 ? `${which}, section ${section + 2}` : which;
}
/** The shared text of one header or footer, ready to be written in. */
export function useRunEditor(hf: RunHeads, field: string, page: number, part: Part): Editor | null {
  const label = part === 'header' ? 'Header' : 'Footer', live = useRef(hf);
  live.current = hf;
  const edRef = useRef<Editor | null>(null);
  const [, tick] = useState(0);
  const editor = useEditor({
    // After this has drawn: an editor in shared text tells everyone who is here as it starts.
    immediatelyRender: false,
    extensions: [
      ...DOC_NODES, FontStyle, PageBreak, DocumentSection, DocumentIndent, DocTab, ShowMarks, RunField,
      RunKeys.configure({ close: () => live.current.close() }),
      Placeholder.configure({ placeholder: part === 'header' ? 'Write the header' : 'Write the footer' }),
      Collaboration.configure({ document: hf.session.doc, field: runField(field) }),
      KeepRedo,
      CaretKept.configure({ awareness: hf.session.provider.awareness }),
      Cursors.configure({ provider: hf.session.provider, user: { name: hf.me.name || 'Someone', color: hf.color, uid: hf.me.uid, build: BUILD } }),
    ],
    editorProps: {
      attributes: { class: 'cd-text', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, 'aria-describedby': 'pg-run-help' },
      transformPastedHTML: cleanPastedHTML,
      handlePaste: (_v, e) => {
        const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (!files.length || !edRef.current) return false;
        void addPictures(edRef.current, files);
        return true;
      },
    },
    onCreate: ({ editor: e }) => { (e.storage as { documentIndent: { running: boolean } }).documentIndent.running = true; window.dispatchEvent(new Event('doc-tabs-changed')); },
    onTransaction: () => tick((n) => n + 1),
  }, []);
  edRef.current = editor;
  useEditorKeys(editor, () => false);
  const { layout, ctx, count } = hf;
  useEffect(() => {
    if (!editor) return;
    setFieldValues(editor, { ...Object.fromEntries(FIELDS.map((f) => [f.k, fieldText(f.k, layout, page, count, ctx)])), logo: ctx.logo?.url ?? '' });
    window.dispatchEvent(new Event('doc-tabs-changed'));
  }, [editor, layout, page, count, ctx]);
  return editor;
}
function RunningEditor({ hf, field, page, part, stride, size, side, zoom }: { hf: RunHeads; field: string; page: number; part: Part; stride: number; size: { w: number; h: number }; side: { left: number; right: number }; zoom: number }) {
  const label = part === 'header' ? 'Header' : 'Footer', live = useRef(hf);
  live.current = hf;
  const editor = useRunEditor(hf, field, page, part);
  // The cursor goes where you double-clicked, or after the last word.
  useEffect(() => {
    if (!editor) return;
    hf.setEditor(editor);
    const t = window.setTimeout(() => {
      if (editor.isDestroyed) return;
      const p = hf.point.current, hit = p ? editor.view.posAtCoords({ left: p.x, top: Math.max(editor.view.dom.getBoundingClientRect().top + 2, Math.min(p.y, editor.view.dom.getBoundingClientRect().bottom - 2)) }) : null;
      hf.point.current = null;
      if (hit) editor.commands.setTextSelection(hit.pos); else editor.commands.setTextSelection(editor.state.doc.content.size);
      // In sight, clear of the toolbar and the ruler, which stay at the top as the page scrolls.
      const at = wrap.current?.getBoundingClientRect(), bar = barBottom(editor.view.dom), scroller = scrollerOf(editor.view.dom);
      if (at) scroller.scrollTop += at.top < bar + 56 ? at.top - bar - 56 : at.bottom > window.innerHeight - 88 ? at.bottom - window.innerHeight + 88 : 0;
      editor.view.dom.focus({ preventScroll: true });
    }, 0);
    return () => { window.clearTimeout(t); live.current.setEditor((x) => (x === editor ? null : x)); };
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  const { layout } = hf;
  const tab = useElementTab(), wrap = useRef<HTMLDivElement>(null), [host, setHost] = useState<HTMLElement | null>(null);
  const hold = useCallback((el: HTMLDivElement | null) => { (wrap as { current: HTMLDivElement | null }).current = el; setHost(el); }, []);
  const plain = useMemo(notTables, []);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const read = () => hf.setHeight(field, el.offsetHeight);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [editor, field]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const was = hf.held.current, el = wrap.current;
    if (!was || !el || Date.now() > was.until) return;
    const d = el.getBoundingClientRect().top - was.top;
    if (Math.abs(d) > 1) scrollerOf(el).scrollTop += d;
  }, [zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = hf.pageRun(page), room = hf.box(page, run.ids);
  // The label and its two buttons keep their size whatever the page's zoom.
  const k = zoom / 100;
  return (
    <div className="pg-hf-edit" style={{ top: page * stride, height: size.h }}>
      <div ref={hold} className={`pg-running-${part} pg-hf doc cd-doc`} style={{ left: side.left, right: side.right, ...(part === 'header' ? { top: hf.distance.header } : { bottom: hf.distance.footer }) }}>
        <EditorContent editor={editor} />
        {editor && host && <TableHandles editor={editor} host={host} />}
        {editor && host && <TableInsert editor={editor} host={host} />}
        {editor && host && <ElementBar editor={editor} host={host} space={hf.space} skip={plain} />}
      </div>
      <div className={'pg-run-area ' + part} style={part === 'header' ? { top: room.top } : { bottom: room.bottom }}>
        <div className="pg-run-quick" role="toolbar" aria-label={`${label} tools`} style={{ zoom: 1 / k }} onMouseDown={(e) => e.preventDefault()}>
          <span className="pg-run-tag">{runLabel(layout, part, page, run.own[part] ? run.section : -1)}</span>
          <span className="pg-run-acts">
            <button type="button" className="btn small-btn" onClick={() => editor && insertFields(editor, ['page'])}><Glyph icon="pageNumbers" size={15} /> Page number</button>
            <button type="button" className="btn small-btn" aria-expanded={tab.host ? tab.front : hf.pane} onClick={() => (hf.pane && !tab.host ? hf.setPane(false) : hf.showOptions())}><Glyph icon="headerFooter" size={15} /> Options</button>
          </span>
        </div>
      </div>
      <span id="pg-run-help" className="sr-only">Press Tab for the centre and the right. Press Esc to go back to the text.</span>
    </div>
  );
}
