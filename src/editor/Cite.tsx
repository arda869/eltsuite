import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from '@tiptap/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePopPos } from './usePopPos';
import { CITE_STYLES, inText, isNumbered, orderFor, refsTitle, shortName, type CiteStyle, type Source } from '../lib/cite';
import { useAuth } from '../lib/auth';
import { type SharedDoc, useMyDocs } from '../lib/sharedDocs';
import { allSources, blank, keepSource, Ref, SourceForm, type ReadSource } from '../pd/PdReading';
import { Glyph } from '../components/CommandIcons';
import { UiIcon } from '../components/UiIcon';
import { WinCloseIcon, Window } from '../components/Window';
import './cite.css';

// Citations in a document, from the teacher's PD reading, and the reference list made from them.

import { useCiteStyle } from '../lib/citeContext';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PField } from './ElementPanel';
export { CiteStyleContext, useCiteStyle } from '../lib/citeContext';

const strip = (s: ReadSource | Source): Source => {
  const { notes, sections, paged, order, ...rest } = s as ReadSource;
  void notes, void sections, void paged, void order;
  return JSON.parse(JSON.stringify(rest));
};

function CiteView({ node, selected, editor }: NodeViewProps) {
  const style = useCiteStyle();
  const src = node.attrs.src as Source;
  // In a numbered style, the number is the source's place among those cited so far.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!isNumbered(style)) return;
    const f = () => tick((x) => x + 1);
    editor.on('update', f);
    return () => void editor.off('update', f);
  }, [editor, style]);
  const num = isNumbered(style) && src ? citedSources(editor.state.doc, style).findIndex((x) => (x.id || JSON.stringify(x)) === (src.id || JSON.stringify(src))) + 1 || 1 : 1;
  return (
    <NodeViewWrapper as="span" className={'cite-node' + (selected ? ' is-selected' : '')}>
      <span className="cite" contentEditable={false} title={src?.title}>
        {src ? inText(src, style, node.attrs.page, node.attrs.narrative, num) : '(source)'}
      </span>
    </NodeViewWrapper>
  );
}

export const CiteNode = Node.create({
  name: 'cite',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => ({
    src: { default: null, parseHTML: (el) => JSON.parse((el as HTMLElement).getAttribute('data-src') || 'null'), renderHTML: (a) => ({ 'data-src': JSON.stringify(a.src) }) },
    page: { default: '' },
    narrative: { default: false },
  }),
  parseHTML: () => [{ tag: 'span[data-cite]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-cite': '' })],
  addNodeView: () => ReactNodeViewRenderer(CiteView),
});

// Every source cited in the document, once, in reference-list order.
export function citedSources(doc: { descendants: (f: (n: { type: { name: string }; attrs: Record<string, unknown> }) => void) => void }, style: CiteStyle = 'apa'): Source[] {
  const seen = new Map<string, Source>();
  doc.descendants((n) => {
    if (n.type.name === 'cite' && n.attrs.src) {
      const s = n.attrs.src as Source;
      const k = s.id || JSON.stringify(s);
      if (!seen.has(k)) seen.set(k, s);
    }
  });
  return orderFor([...seen.values()], style);
}

function RefListView({ editor, selected }: NodeViewProps) {
  const style = useCiteStyle();
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((x) => x + 1);
    editor.on('update', f);
    return () => void editor.off('update', f);
  }, [editor]);
  const list = citedSources(editor.state.doc, style);
  return (
    <NodeViewWrapper className={'reflist' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <h2 className="reflist-h">{refsTitle(style)}</h2>
      {list.length ? (
        list.map((s, i) => (
          <p key={s.id} className="reflist-item">
            <Ref s={s} style={style} n={i + 1} />
          </p>
        ))
      ) : (
        <p className="hint">The sources you cite appear here, in order, as you write.</p>
      )}
    </NodeViewWrapper>
  );
}

export const RefListNode = Node.create({
  name: 'refList',
  group: 'block',
  atom: true,
  parseHTML: () => [{ tag: 'div[data-reflist]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-reflist': '' })],
  addNodeView: () => ReactNodeViewRenderer(RefListView),
});

// Cite a source: a small window by the cursor. Choose a source, add the page, cite it. A source that isn't in a
// Reading Journal yet can be added from here, and is kept in one.
export function CiteTool({ editor, openRequest = 0 }: { editor: Editor; openRequest?: number }) {
  const { user } = useAuth();
  const { mine, withMe } = useMyDocs(user?.uid);
  const style = useCiteStyle();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const [all, setAll] = useState<{ src: ReadSource; file: SharedDoc }[] | null>(null);
  const [q, setQ] = useState('');
  const [page, setPage] = useState('');
  const [pick, setPick] = useState('');
  const ref = useRef<HTMLSpanElement>(null), pop = useRef<HTMLDivElement>(null);
  const at = useRef<HTMLElement>(null);
  const [spot, setSpot] = useState({ left: 0, top: 0, height: 0 });
  // It opens by the words being written.
  const show = () => {
    const near = () => editor.view.coordsAtPos(editor.state.selection.to), seen = (r: { top: number; bottom: number }) => r.top > 130 && r.bottom < window.innerHeight - 40;
    if (!seen(near())) { const n = editor.view.domAtPos(editor.state.selection.to).node; (n instanceof Element ? n : n.parentElement)?.scrollIntoView({ block: 'center' }); }
    const r = near();
    setSpot({ left: r.left, top: r.top, height: r.bottom - r.top });
    setErr(''); setPage(''); setQ(''); setPick(''); setOpen(true);
  };
  useEffect(() => { if (openRequest) show(); }, [openRequest]);
  useEffect(() => {
    // "/" then Citation opens this.
    window.addEventListener('ll:cite', show);
    return () => window.removeEventListener('ll:cite', show);
  });
  const pos = usePopPos(at, open && !adding, 380, 8, pop);
  const files = useMemo(() => [...new Map([...(mine ?? []), ...(withMe ?? [])].map((f) => [f.id, f])).values()], [mine, withMe]);
  useEffect(() => {
    if (!open || adding) return;
    let active = true;
    void allSources(files).then((list) => active && setAll((was) => [...list, ...(was ?? []).filter((x) => !list.some((y) => y.src.id === x.src.id))]));
    const away = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as globalThis.Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); editor.commands.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { active = false; document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open, adding, files]);
  const words = q.trim().toLowerCase();
  const found = (all ?? []).filter((x) => !words || `${shortName(x.src)} ${x.src.title} ${x.file.title}`.toLowerCase().includes(words));
  const chosen = found.find((x) => x.src.id === pick);
  let hasList = false;
  editor.state.doc.descendants((n) => { if (n.type.name === 'refList') hasList = true; });
  const cite = (src: ReadSource) => {
    const { $from } = editor.state.selection, gap = /\S$/.test($from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc'));
    editor.chain().focus().insertContent([...(gap ? [{ type: 'text', text: ' ' }] : []), { type: 'cite', attrs: { src: strip(src), page: page.trim(), narrative: false } }]).run();
    // The first citation brings the reference list with it.
    if (!hasList) editor.chain().command(({ tr, state }) => { const { refList, paragraph } = state.schema.nodes; if (refList) tr.insert(tr.doc.content.size, [refList.create(), paragraph.create()]); return true; }).run();
    setOpen(false);
  };
  const add = async (s: Omit<ReadSource, 'id'>) => {
    const file = files.find((f) => f.kind === 'pd' && f.owner === user?.uid);
    try {
      const src = await keepSource(file, { uid: user!.uid, name: user!.displayName || 'Teacher' }, s);
      setAll((was) => [{ src, file: file ?? ({ id: '', title: 'Reading Journal' } as SharedDoc) }, ...(was ?? [])]);
      setPick(src.id); setQ(''); setAdding(false);
    } catch { setErr('We couldn’t keep that source just now. Check your connection and try again.'); setAdding(false); }
  };
  return (
    <span className="hl-tool" ref={ref}>
      <button type="button" className={'tool' + (open ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => (open ? setOpen(false) : show())} aria-label="Cite a source" data-tip="Cite a source">
        <span className="ti-row"><Glyph icon="cite" size={16} /><span>Cite</span></span>
      </button>
      {open && <i ref={at} aria-hidden="true" style={{ position: 'fixed', width: 1, pointerEvents: 'none', ...spot }} />}
      {open && !adding && (
        <div className="cite-win" role="dialog" aria-label="Cite a source" ref={pop} style={{ position: 'fixed', ...(pos ?? { left: 0, top: 0, visibility: 'hidden' }) }}>
          <header><h2>Cite a source</h2><button type="button" className="win-x" aria-label="Close" onClick={() => setOpen(false)}><WinCloseIcon /></button></header>
          {all && !all.length ? <div className="cite-none">
            <p><b>No sources yet</b>Add the book, article or web page you want to cite. It’s kept in your Reading Journal, so you can cite it again.</p>
            {err && <p className="error" role="alert">{err}</p>}
            <button type="button" className="btn primary" onClick={() => setAdding(true)}>Add a source</button>
          </div> : <>
            <label className="cite-find"><UiIcon name="search" size={16} /><input type="search" aria-label="Find a source" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Author or title" autoFocus /></label>
            <div className="cite-srcs" role="listbox" aria-label="Your sources">
              {all === null ? <p className="hint">One moment…</p> : found.length ? found.map((x) => (
                <button key={x.file.id + x.src.id} type="button" role="option" aria-selected={pick === x.src.id} className={'cite-src' + (pick === x.src.id ? ' on' : '')} onClick={() => setPick(x.src.id)} onDoubleClick={() => cite(x.src)}>
                  <b>{shortName(x.src)}</b><span>{x.src.title}</span>
                </button>)) : <p className="hint">Nothing matches. Try another word, or add the source.</p>}
            </div>
            {err && <p className="error" role="alert">{err}</p>}
            <div className="cite-how">
              <label><span>Page</span><input aria-label="Page (optional)" value={page} disabled={!chosen} onChange={(e) => setPage(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && chosen) cite(chosen.src); }} placeholder="Optional" /></label>
              <span>{chosen ? <><small>{CITE_STYLES.find((c) => c.k === style)?.label ?? style}</small>{inText(chosen.src, style, page.trim())}</> : <small>Choose a source</small>}</span>
            </div>
            <footer><button type="button" className="btn" onClick={() => setAdding(true)}>Add a source</button><button type="button" className="btn primary" disabled={!chosen} onClick={() => chosen && cite(chosen.src)}>Cite</button></footer>
          </>}
        </div>
      )}
      {adding && <Window steady title="Add a source" label="Add a source" size="md" className="cite-add" onClose={() => setAdding(false)}><SourceForm init={blank()} style={style} onSave={(s) => void add(s)} onCancel={() => setAdding(false)} /></Window>}
    </span>
  );
}

// The citation's Settings: its source, the page and whether the author is part of the sentence.
function CitePanel({ editor, node, update }: ElementProps) {
  const style = useCiteStyle();
  const src = node.attrs.src as Source | null;
  if (!src) return null;
  const num = isNumbered(style) ? citedSources(editor.state.doc, style).findIndex((x) => (x.id || JSON.stringify(x)) === (src.id || JSON.stringify(src))) + 1 || 1 : 1;
  return (
    <ElementPanel
      look={
        <>
          <div className="el-field"><Ref s={src} style={style} /></div>
          <PField label="Page" aria="Page or pages" value={String(node.attrs.page ?? '')} placeholder="12 or 12–14" set={(v) => update({ page: v })} />
          <PCheck on={!!node.attrs.narrative} set={(v) => update({ narrative: v })}>The author is part of the sentence: {inText(src, style, node.attrs.page, true, num)}</PCheck>
        </>
      }
    />
  );
}
registerElement('cite', { name: 'Citation', Panel: CitePanel, hasPanel: (n) => !!n.attrs.src });
registerElement('refList', { name: 'References' });
