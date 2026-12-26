import type { Art } from '../Art';
import { shortLink } from '../shortLink';
import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { ago } from '../../lib/activity';
import { moreRef, openMore, type MenuItem } from '../../components/ContextMenu';
import { colorOf } from '../../collab/CollabDoc';
import { MARK_COLORS, THICK, ToolOptions, pdfStore, penOnly, setPenOnly, setPdfTool, toolHint, usePdfTool } from '../PdfNodes';
import { PdfThumb } from '../PdfStack';
import { GOTO_SPOT, initials, spotNow, type PdfComment } from '../PdfComments';
import type { PageSize } from '../pdfData';
import type { Trail, Unit } from '../pagePlan';
import { Ic, Panel, Seg, Switch, type IconName } from './ui';

// The panel on the right. At rest it shows the pages and the comments; a tool puts its choices here.
export type PagesProps = { src: string; rev: number; first: number; pages: PageSize[]; units: Unit[]; cur: number; go: (i: number) => void; menu?: (i: number) => MenuItem[]; busy: string };
export function Resting({ tab, setTab, pages, comments, onClose }: { tab: 'pages' | 'comments'; setTab: (t: 'pages' | 'comments') => void; pages: PagesProps; comments: CommentsProps; onClose?: () => void }) {
  const open = comments.list.filter((c) => !c.done && !c.parent).length;
  return (
    <section className="pds-panel rest" aria-label="Pages and comments">
      <header role="tablist" aria-label="Pages and comments">
        <button type="button" role="tab" id="pds-tp" aria-controls="pds-tabp" aria-selected={tab === 'pages'} className={tab === 'pages' ? 'on' : ''} onClick={() => setTab('pages')}>Pages</button>
        <button type="button" role="tab" id="pds-tc" aria-controls="pds-tabp" aria-selected={tab === 'comments'} className={tab === 'comments' ? 'on' : ''} onClick={() => setTab('comments')}>Comments{open > 0 && <i>{open}</i>}</button>
        {onClose && <><span className="qb-grow" /><button type="button" className="pds-ib" aria-label="Close the panel" onClick={onClose}><Ic n="close" size={16} /></button></>}
      </header>
      <div className="pds-panel-b" role="tabpanel" id="pds-tabp" aria-labelledby={tab === 'pages' ? 'pds-tp' : 'pds-tc'} tabIndex={0}>{tab === 'pages' ? <PagesTab {...pages} /> : <CommentsTab {...comments} />}</div>
    </section>
  );
}
export function PagesTab({ src, rev, first, pages, units, cur, go, menu, busy }: PagesProps) {
  return (
    <>
      <div className="pds-thumbs">
        {pages.map((p, i) => {
          const u = units.find((x) => x.from === i + 1), was = units.find((x) => x.to === i);
          return [
            (u || (was && !units.some((x) => i + 1 >= x.from && i + 1 <= x.to))) && <h3 key={'u' + i} className="pds-unit">{u ? u.name : 'Other pages'}</h3>,
            <span key={i} className="pds-th-i" data-menu-row>
              <button type="button" className={'pdff-th' + (i === cur ? ' on' : '')} aria-current={i === cur ? 'page' : undefined} aria-label={`Page ${i + 1}`} onClick={() => go(i)}><PdfThumb src={src} n={i + first} size={p} rev={rev} wide={112} /><span className="pdff-th-n">{i + 1}</span></button>
              {menu && <button type="button" ref={moreRef(() => menu(i))} className="pdff-th-more" aria-label={`Page ${i + 1}: more`} disabled={!!busy} onClick={(e) => openMore(e.currentTarget, menu(i))}><Ic n="more" size={14} /></button>}
            </span>,
          ];
        })}
      </div>
    </>
  );
}
export type CommentsProps = { fileId: string; list: PdfComment[]; trail: Trail; rev: number; me: { uid: string; name: string }; canWrite: boolean; canResolve: boolean; owner: boolean };
function CommentsTab({ fileId, list, trail, rev, me, canWrite, canResolve, owner }: CommentsProps) {
  const [text, setText] = useState(''), [done, setDone] = useState(false);
  const shown = list.filter((c) => !c.parent && (done || !c.done)), at = (id: string) => doc(db, 'sharedDocs', fileId, 'comments', id);
  const send = () => { const t = text.trim(); if (!t) return; setText(''); void addDoc(collection(db, 'sharedDocs', fileId, 'comments'), { by: me.uid, name: me.name || 'Someone', text: t.slice(0, 2000), at: Date.now() }).catch(() => setText(t)); };
  return (
    <div className="pds-coms">
      {list.some((c) => c.done) && <Switch label="Show the ones marked as done" on={done} set={setDone} />}
      {!shown.length && <p className="hint">{canWrite ? 'No comments yet. Choose Comment in the bar and click on the page, or write one below about the whole PDF.' : 'No comments yet.'}</p>}
      {shown.map((c) => {
        const spot = spotNow(c, trail, rev);
        return (
          <article key={c.id} className={'pds-com' + (c.done ? ' done' : '')}>
            <span className="pds-com-h"><i style={{ background: colorOf(c.by) }} aria-hidden="true">{initials(c.name)}</i><b>{c.name}</b><small>{ago(c.at)}</small></span>
            <p>{c.text}</p>
            {list.filter((r) => r.parent === c.id).map((r) => <p key={r.id} className="fcm-reply"><b>{r.name}:</b> {r.text}</p>)}
            <span className="pds-com-a">
              {spot ? <button type="button" className="btn link small" onClick={() => window.dispatchEvent(new CustomEvent(GOTO_SPOT, { detail: c.id }))}>On page {spot.page + 1}</button> : <small>{c.spot ? 'On a page that was deleted' : 'About the whole PDF'}</small>}
              <span className="qb-grow" />
              {canResolve && <button type="button" className="btn link small" onClick={() => void updateDoc(at(c.id), { done: !c.done })}>{c.done ? 'Open again' : 'Done'}</button>}
              {(c.by === me.uid || owner) && <button type="button" className="btn link small" onClick={() => void deleteDoc(at(c.id))}>Delete</button>}
            </span>
          </article>
        );
      })}
      {canWrite ? <span className="pds-com-new"><textarea rows={2} aria-label="Write a comment" placeholder="Write a comment" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())} /><button type="button" className="btn small-btn primary" disabled={!text.trim()} onClick={send}>Send</button></span> : <p className="hint">You can view this file. To comment, ask its owner.</p>}
    </div>
  );
}

const NAME: Record<string, [string, IconName]> = { mark: ['Highlight', 'mark'], draw: ['Draw', 'draw'], shape: ['Shapes', 'shape'], erase: ['Eraser', 'erase'], text: ['Text box', 'text'], comment: ['Comment', 'comment'] };
// What the chosen tool can do, and how to use it.
export function ToolPanel({ editor, placing, colours = true, onClose }: { editor: Editor; placing: boolean; /** false: they are beside the page already (Palette) */ colours?: boolean; onClose: () => void }) {
  const st = usePdfTool(editor), k = placing ? 'comment' : st.tool, [title, icon] = NAME[k] ?? NAME.text;
  return (
    <Panel icon={icon} title={st.pending ? st.pending.label : title} onClose={onClose}>
      <p className="pds-lead">{placing ? 'Click on the page where the comment goes.' : k === 'mark' ? 'Drag across the words. On a photo, drag a box.' : toolHint(editor)}</p>
      {(k === 'shape' || (colours && (k === 'mark' || k === 'draw'))) && <><h3>{k === 'shape' ? 'Shape and colour' : 'Colour'}</h3><ToolOptions editor={editor} /></>}
      {k === 'draw' && <><h3>Thickness</h3><Seg label="Thickness" value={String(st.thick ?? 1)} set={(v) => { pdfStore(editor).thick = +v; setPdfTool(editor, 'draw'); }} options={THICK.map((t) => ({ ...t }))} />
        <Switch label="Only the pen writes" hint="Your finger moves the page. This turns on by itself when you use a pen." on={penOnly()} set={setPenOnly} /></>}
      {(colours || k === 'shape') && (k === 'draw' || k === 'shape' || k === 'erase') && <button type="button" className={'btn small-btn pds-er' + (k === 'erase' ? ' on' : '')} aria-pressed={k === 'erase'} onClick={() => setPdfTool(editor, k === 'erase' ? 'draw' : 'erase')}><Ic n={k === 'erase' ? 'draw' : 'erase'} size={16} /> {k === 'erase' ? 'Back to drawing' : 'Eraser'}</button>}
    </Panel>
  );
}
// On a tablet: the colours beside the page, near the hand.
export function Palette({ editor }: { editor: Editor }) {
  const st = usePdfTool(editor);
  if (st.pending || !['draw', 'erase', 'mark'].includes(st.tool)) return null;
  const mark = st.tool === 'mark', INKS = [{ k: 'red', c: '#a6463a', label: 'Red' }, { k: 'blue', c: '#2b5c94', label: 'Blue' }, { k: 'green', c: '#4e6e52', label: 'Green' }, { k: 'ink', c: '#2f2c28', label: 'Black' }];
  return (
    <span className="pds-palette" role="toolbar" aria-label={mark ? 'Highlighter colours' : 'Pen colours'}>
      {(mark ? MARK_COLORS.map((c) => ({ k: c.k, c: c.bg.replace(/[\d.]+\)$/, '.9)'), label: c.label })) : INKS).map((c) => { const v = mark || c.k === 'ink' ? c.k : c.c, on = st.tool !== 'erase' && (mark ? st.color === c.k : (st.ink ?? 'ink') === v); return <button key={c.k} type="button" aria-label={c.label} aria-pressed={on} className={on ? 'on' : ''} onClick={() => setPdfTool(editor, mark ? 'mark' : 'draw', v)}><i style={{ background: c.c }} /></button>; })}
      {!mark && <><span className="pal-sep" /><button type="button" aria-label="Eraser" aria-pressed={st.tool === 'erase'} className={st.tool === 'erase' ? 'on' : ''} onClick={() => setPdfTool(editor, st.tool === 'erase' ? 'draw' : 'erase')}><Ic n="erase" size={20} /></button><button type="button" aria-label="Tick" onClick={() => { pdfStore(editor).shape = 'tick'; setPdfTool(editor, 'shape', st.ink); }}><Ic n="tick" size={20} /></button></>}
    </span>
  );
}
// The box being written in: its words, and how the box looks.
export function BoxPanel({ editor, fmt, onClose }: { editor: Editor; fmt: React.ReactNode; onClose: () => void }) {
  const { $from } = editor.state.selection;
  let d = $from.depth;
  while (d > 0 && $from.node(d).type.name !== 'pdfBox') d--;
  const chosen = (editor.state.selection as { node?: PMNode }).node;
  if (!d && chosen?.type.name !== 'pdfBox') return null;
  const pos = d ? $from.before(d) : $from.pos, a = (d ? $from.node(d) : chosen!).attrs as { tone: string; key: boolean; fs: number | null; art?: Art | null };
  const set = (more: Partial<typeof a>) => editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, ...more }));
  const drop = () => { editor.view.dispatch(editor.state.tr.delete(pos, pos + editor.state.doc.nodeAt(pos)!.nodeSize)); editor.commands.blur(); };
  const hold = (e: React.MouseEvent) => e.preventDefault(), size = a.fs ?? 11;
  return (
    a.art ? <Panel icon={a.art.kind === 'qr' ? 'qr' : 'picture'} title={a.art.kind === 'qr' ? 'QR code' : 'Picture'} onClose={onClose}>
      <p className="hint">Drag it by its handle, or use the arrow keys.{a.art.kind === 'pic' ? ' Drag its corner to change the size.' : ' The code prints 20 mm wide, as in your worksheets.'}</p>
      {a.art.kind === 'qr' ? <label className="pds-f"><span>Title</span><input className="input" defaultValue={a.art.title} key={a.art.url} maxLength={80} onBlur={(e) => { const title = e.target.value.trim(); if (title && title !== (a.art as { title: string }).title) set({ art: { ...a.art, title } as Art }); }} /></label>
        : <label className="pds-f"><span>Description</span><input className="input" defaultValue={a.art.alt} key={a.art.src.length} maxLength={200} placeholder="For people who can’t see it" onBlur={(e) => set({ art: { ...a.art, alt: e.target.value.trim() } as Art })} /></label>}
      {a.art.kind === 'qr' && <p className="hint">It opens <a href={a.art.url} target="_blank" rel="noreferrer">{shortLink(a.art.url)}</a></p>}
      <Switch label="Part of the answer key" hint="Only teachers see it, and it’s left out of learners’ copies" on={!!a.key} set={(key) => set({ key })} />
      <button type="button" className="btn link small pte-del" onMouseDown={hold} onClick={drop}>{a.art.kind === 'qr' ? 'Delete the code' : 'Delete the picture'}</button>
    </Panel> : <Panel icon="text" title="Text box" onClose={onClose}>
      <h3>The words</h3>
      {fmt}
      <span className="pds-row"><span>Size</span><span className="pte-size" role="group" aria-label="Size"><button type="button" aria-label="Smaller" onMouseDown={hold} onClick={() => set({ fs: Math.max(5, size - 1) })}><Ic n="minus" size={14} /></button><output aria-label="Size">{size}</output><button type="button" aria-label="Bigger" onMouseDown={hold} onClick={() => set({ fs: Math.min(60, size + 1) })}><Ic n="plus" size={14} /></button></span></span>
      <h3>The box</h3>
      <span className="pds-seg" role="radiogroup" aria-label="Look">{([['clear', 'No background'], ['paper', 'White'], ['note', 'Note']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={(a.tone || 'paper') === k} className={(a.tone || 'paper') === k ? 'on' : ''} onMouseDown={hold} onClick={() => set({ tone: k })}>{l}</button>)}</span>
      <Switch label="Part of the answer key" hint="Only teachers see it, and it’s left out of learners’ copies" on={!!a.key} set={(key) => set({ key })} />
      <button type="button" className="btn link small pte-del" onMouseDown={hold} onClick={drop}>Delete the box</button>
    </Panel>
  );
}
