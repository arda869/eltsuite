import { byTouch } from '../../lib/touch';
import { tapWords } from '../../lib/tapWords';
import type { ReactNode } from 'react';
import type { Art } from '../Art';
import { shortLink } from '../shortLink';
import type { Editor } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { moreRef, openMore, type MenuItem } from '../../components/ContextMenu';
import { INK_COLORS, MARK_COLORS, THICK, ToolOptions, pdfStore, penOnly, setPenOnly, setPdfTool, toolHint, usePdfTool } from '../PdfNodes';
import { PdfThumb } from '../PdfStack';
import { CommentList, WholeComment } from '../../comments/List';
import { fileTalk, type FileTalk } from '../../comments/fileNotes';
import { pdfWhere } from '../../comments/PdfNotes';
import type { PageSize } from '../pdfData';
import type { Trail, Unit } from '../pagePlan';
import { textColor } from '../../lib/textColours';
import { useRoving } from './roving';
import { WordControls } from './WordControls';
import { useAuth } from '../../lib/auth';
import { Ic, Panel, Seg, Switch, type IconName } from './ui';

/** What is on the page is for teachers alone. Learners make no answer key, so they have no switch for one. */
function KeySwitch(p: { hint: string; on: boolean; set: (on: boolean) => void }) {
  return useAuth().profile?.role === 'teacher' ? <Switch label="Part of the answer key" {...p} /> : null;
}

// The panel on the right. At rest it shows the pages and the comments; a tool puts its choices here.
export type PagesProps = { src: string; rev: number; first: number; pages: PageSize[]; units: Unit[]; cur: number; go: (i: number) => void; menu?: (i: number) => MenuItem[]; busy: string };
export type SideTab = 'pages' | 'learners' | 'comments';
export function Resting({ tab, setTab, pages, comments, learners, onClose }: { tab: SideTab; setTab: (t: SideTab) => void; pages: PagesProps; comments: CommentsProps; /** Once it is given to a class. */ learners?: ReactNode; onClose?: () => void }) {
  const open = comments.talk.list.filter((c) => !c.done && !c.parent).length;
  return (
    <section className="pds-panel rest" aria-label="Pages and comments">
      <header role="tablist" aria-label="Pages and comments">
        <button type="button" role="tab" id="pds-tp" aria-controls="pds-tabp" aria-selected={tab === 'pages'} className={tab === 'pages' ? 'on' : ''} onClick={() => setTab('pages')}>Pages</button>
        {learners && <button type="button" role="tab" id="pds-tl" aria-controls="pds-tabp" aria-selected={tab === 'learners'} className={tab === 'learners' ? 'on' : ''} onClick={() => setTab('learners')}>Learners</button>}
        <button type="button" role="tab" id="pds-tc" aria-controls="pds-tabp" aria-selected={tab === 'comments'} className={tab === 'comments' ? 'on' : ''} onClick={() => setTab('comments')}>Comments{open > 0 && <i>{open}</i>}</button>
        {onClose && <><span className="qb-grow" /><button type="button" className="pds-ib" aria-label="Close the panel" onClick={onClose}><Ic n="close" size={16} /></button></>}
      </header>
      <div className="pds-panel-b" role="tabpanel" id="pds-tabp" aria-labelledby={tab === 'comments' ? 'pds-tc' : tab === 'learners' && learners ? 'pds-tl' : 'pds-tp'} tabIndex={0}>{tab === 'learners' && learners ? learners : tab !== 'comments' ? <PagesTab {...pages} /> : <CommentsTab {...comments} />}</div>
    </section>
  );
}
export function PagesTab({ src, rev, first, pages, units, cur, go, menu, busy }: PagesProps) {
  const rove = useRoving('.pdff-th, .pdff-th-more');
  return (
    <>
      <div className="pds-thumbs" {...rove}>
        {pages.map((p, i) => {
          const u = units.find((x) => x.from === i + 1), was = units.find((x) => x.to === i);
          return [
            (u || (was && !units.some((x) => i + 1 >= x.from && i + 1 <= x.to))) && <h3 key={'u' + i} className="pds-unit">{u ? u.name : 'Other pages'}</h3>,
            <span key={i} className="pds-th-i" data-menu-row>
              <button type="button" className={'pdff-th' + (i === cur ? ' on' : '')} aria-current={i === cur ? 'page' : undefined} aria-label={`Page ${i + 1}`} onClick={() => go(i)}><PdfThumb src={src} n={i + first} size={p} rev={rev} wide={112} over={i} /><span className="pdff-th-n">{i + 1}</span></button>
              {menu && <button type="button" ref={moreRef(() => menu(i))} className="pdff-th-more" aria-label={`Page ${i + 1}: more`} disabled={!!busy} onClick={(e) => openMore(e.currentTarget, menu(i))}><Ic n="more" size={14} /></button>}
            </span>,
          ];
        })}
      </div>
    </>
  );
}
export type CommentsProps = { /** Comment is on: the next click on a page puts one there. */ placing?: boolean; talk: FileTalk; trail: Trail; rev: number; open: string | null; setOpen: (id: string | null) => void };
export function CommentsTab({ placing, talk, trail, rev, open, setOpen }: CommentsProps) {
  const { notes, post } = fileTalk(talk, pdfWhere(trail, rev)), key = 'file:' + talk.d.id;
  return (
    <div className="pds-coms">
      {placing && <p className="pds-lead" role="status">{tapWords('Click the page to place the comment. Comment stays on until you choose Select.')}</p>}
      <CommentList notes={notes} open={open} onOpen={setOpen} placeKey={key} empty={talk.canWrite ? tapWords('No comments yet. Choose some words on a page, or choose Comment in the bar and click on the page.') : 'No comments yet.'} />
      {talk.canWrite ? <WholeComment talk={talk} onSend={(t) => post(t)} label="Write a comment about the whole PDF" /> : <p className="hint">You can only view this PDF. To comment, ask the owner.</p>}
    </div>
  );
}

const NAME: Record<string, [string, IconName]> = { mark: ['Highlight', 'mark'], draw: ['Draw', 'draw'], shape: ['Shapes', 'shape'], erase: ['Eraser', 'erase'], text: ['Text box', 'text'] };
// What the chosen tool can do, and how to use it.
export function ToolPanel({ editor, colours = true, onClose }: { editor: Editor; /** false: they are beside the page already (Palette) */ colours?: boolean; onClose: () => void }) {
  const st = usePdfTool(editor), k = st.tool, [title, icon] = NAME[k] ?? NAME.text;
  return (
    <Panel icon={icon} title={st.pending ? st.pending.label : title} onClose={onClose}>
      <p className="pds-lead">{k === 'mark' ? 'Drag across the words. On a photo, drag a box.' : toolHint(editor)}</p>
      {(k === 'mark' || k === 'text') && !st.pending && <p className="hint">With the keyboard: the arrows move over the page{k === 'mark' ? ', Shift takes more words' : ''}, and Enter {k === 'mark' ? 'highlights' : 'puts the text box on the page'}.</p>}
      {(k === 'shape' || (colours && (k === 'mark' || k === 'draw'))) && <><h3>{k === 'shape' ? 'Shape and colour' : 'Colour'}</h3><ToolOptions editor={editor} /></>}
      {k === 'draw' && <><h3>Thickness</h3><Seg label="Thickness" value={String(st.thick ?? 1)} set={(v) => { pdfStore(editor).thick = +v; setPdfTool(editor, 'draw'); }} options={THICK.map((t) => ({ ...t }))} />
        <Switch label="Only the pen writes" hint="Your finger moves the page. This setting turns on by itself when you use a pen." on={penOnly()} set={setPenOnly} /></>}
      {(colours || k === 'shape') && (k === 'draw' || k === 'shape' || k === 'erase') && <button type="button" className={'btn small-btn pds-er' + (k === 'erase' ? ' on' : '')} aria-pressed={k === 'erase'} onClick={() => setPdfTool(editor, k === 'erase' ? 'draw' : 'erase')}><Ic n={k === 'erase' ? 'draw' : 'erase'} size={16} /> {k === 'erase' ? 'Back to drawing' : 'Eraser'}</button>}
    </Panel>
  );
}
// On a tablet: the colours beside the page, near the hand.
export function Palette({ editor }: { editor: Editor }) {
  const st = usePdfTool(editor);
  if (st.pending || !['draw', 'erase', 'mark'].includes(st.tool)) return null;
  const mark = st.tool === 'mark', INKS = INK_COLORS.slice(0, 4);
  return (
    <span className="pds-palette" role="toolbar" aria-label={mark ? 'Highlighter colours' : 'Pen colours'}>
      {(mark ? MARK_COLORS.map((c) => ({ k: c.k, c: c.bg.replace(/[\d.]+\)$/, '.9)'), label: c.label })) : INKS).map((c) => { const v = c.k, on = st.tool !== 'erase' && (mark ? st.color === c.k : (st.ink ?? 'ink') === v); return <button key={c.k} type="button" aria-label={c.label} aria-pressed={on} className={on ? 'on' : ''} onClick={() => setPdfTool(editor, mark ? 'mark' : 'draw', v)}><i style={{ background: c.c }} /></button>; })}
      {!mark && <><span className="pal-sep" /><button type="button" aria-label="Eraser" aria-pressed={st.tool === 'erase'} className={st.tool === 'erase' ? 'on' : ''} onClick={() => setPdfTool(editor, st.tool === 'erase' ? 'draw' : 'erase')}><Ic n="erase" size={20} /></button><button type="button" aria-label="Tick" onClick={() => { pdfStore(editor).shape = 'tick'; setPdfTool(editor, 'shape', st.ink); }}><Ic n="tick" size={20} /></button></>}
    </span>
  );
}
// The box being written in: its words, and how the box looks.
export function BoxPanel({ editor, fmt, sign, onClose }: { editor: Editor; fmt: React.ReactNode; sign: { again: () => void; forget: () => void }; onClose: () => void }) {
  const { $from } = editor.state.selection;
  let d = $from.depth;
  while (d > 0 && $from.node(d).type.name !== 'pdfBox') d--;
  const chosen = (editor.state.selection as { node?: PMNode }).node;
  if (!d && chosen?.type.name !== 'pdfBox') return null;
  const pos = d ? $from.before(d) : $from.pos, a = (d ? $from.node(d) : chosen!).attrs as { tone: string; key: boolean; fs: number | null; art?: Art | null };
  const set = (more: Partial<typeof a>) => editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...editor.state.doc.nodeAt(pos)!.attrs, ...more }));
  const drop = () => { editor.view.dispatch(editor.state.tr.delete(pos, pos + editor.state.doc.nodeAt(pos)!.nodeSize)); editor.commands.blur(); };
  const hold = (e: React.MouseEvent) => e.preventDefault(), size = a.fs ?? 11, on = (k: string) => editor.isActive(k), hex = on('textColor') ? textColor(editor.getAttributes('textColor').color as string) : undefined;
  // With the whole box chosen, a change is for all of its words.
  const words = () => { const n = editor.state.doc.nodeAt(pos)!; return d ? editor.chain().focus() : editor.chain().focus().setTextSelection({ from: pos + 2, to: pos + n.nodeSize - 2 }); };
  return (
    a.art?.kind === 'pic' && a.art.sign ? <Panel icon="sign" title="Signature" onClose={onClose}>
      <p className="hint">{byTouch() ? 'Move the signature with its handle. Pull the corner to change the size.' : 'Drag the handle or use the arrow keys to move the signature. Drag the corner to change the size.'}</p>
      <KeySwitch hint="Only teachers see this signature. Learners’ copies leave the signature out." on={!!a.key} set={(key) => set({ key })} />
      <h3>Your saved signature</h3>
      <button type="button" className="btn pds-big" onClick={sign.again}>Write a new signature</button>
      <button type="button" className="btn pds-big" onClick={sign.forget}>Delete the saved signature</button>
      <button type="button" className="btn link small pte-del" onMouseDown={hold} onClick={drop}>Remove the signature from this page</button>
    </Panel> : a.art ? <Panel icon={a.art.kind === 'qr' ? 'qr' : 'picture'} title={a.art.kind === 'qr' ? 'QR code' : 'Picture'} onClose={onClose}>
      <p className="hint">{byTouch() ? 'Use the handle to move' : 'Drag the handle or use the arrow keys to move'} the {a.art.kind === 'qr' ? 'code' : 'picture'}.{a.art.kind === 'pic' ? byTouch() ? ' Pull the corner to change the size.' : ' Drag the corner to change the size.' : ' The code prints 20 mm wide, as in your worksheets.'}</p>
      {a.art.kind === 'qr' ? <label className="pds-f"><span>Title</span><input className="input" defaultValue={a.art.title} key={a.art.url} maxLength={80} onBlur={(e) => { const title = e.target.value.trim(); if (title && title !== (a.art as { title: string }).title) set({ art: { ...a.art, title } as Art }); }} /></label>
        : <label className="pds-f"><span>Description</span><input className="input" defaultValue={a.art.alt} key={a.art.src.length} maxLength={200} placeholder="Description for people who can’t see the picture" onBlur={(e) => set({ art: { ...a.art, alt: e.target.value.trim() } as Art })} /></label>}
      {a.art.kind === 'qr' && <p className="hint">The code opens <a href={a.art.url} target="_blank" rel="noreferrer">{shortLink(a.art.url)}</a></p>}
      <KeySwitch hint={`Only teachers see this ${a.art.kind === 'qr' ? 'code' : 'picture'}. Learners’ copies leave the ${a.art.kind === 'qr' ? 'code' : 'picture'} out.`} on={!!a.key} set={(key) => set({ key })} />
      <button type="button" className="btn link small pte-del" onMouseDown={hold} onClick={drop}>{a.art.kind === 'qr' ? 'Delete the code' : 'Delete the picture'}</button>
    </Panel> : <Panel icon="text" title="Text box" onClose={onClose}>
      <h3>The words</h3>
      <WordControls look={{ size, bold: on('bold'), italic: on('italic'), u: on('underline'), colour: hex, align: (['center', 'right', 'justify'] as const).find((k) => editor.isActive({ textAlign: k })) ?? 'left' }} own={{ c: '#2b2a28', label: 'The usual colour' }}
        onSize={(by) => set({ fs: Math.max(5, Math.min(60, size + by)) })} toggle={(k) => void words().toggleMark({ b: 'bold', i: 'italic', u: 'underline' }[k]).run()} onColour={(color) => void (color ? words().setMark('textColor', { color }) : words().unsetMark('textColor')).run()} onAlign={(k) => void words().setTextAlign(k).run()} />
      {fmt}
      <h3>The box</h3>
      <span className="seg pds-seg" role="radiogroup" aria-label="Look">{([['clear', 'No background'], ['paper', 'White'], ['note', 'Note']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={(a.tone || 'paper') === k} className={(a.tone || 'paper') === k ? 'on' : ''} onMouseDown={hold} onClick={() => set({ tone: k })}>{l}</button>)}</span>
      <KeySwitch hint="Only for teachers. Left out of learners’ copies." on={!!a.key} set={(key) => set({ key })} />
      <button type="button" className="btn link small pte-del" onMouseDown={hold} onClick={drop}>Delete the box</button>
    </Panel>
  );
}
