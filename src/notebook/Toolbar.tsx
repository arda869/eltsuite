import { useEffect, useState, type ReactNode } from 'react';
import { keyLabel } from '../lib/keys';
import type { Editor } from '@tiptap/react';
import { Chevron } from '../components/Chevron';
import { Glyph } from '../components/CommandIcons';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { HighlightTool } from '../editor/Highlight';
import { EmojiTool } from '../emoji/EmojiPicker';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { TextColorTool } from '../editor/TextColor';
import { EDITOR_COMMANDS, commandName, commandTip, type EditorCommandId } from '../lib/editorCommands';
import { useToolGate } from '../lib/toolbarPrefs';
import type { MediaTab } from '../media/MediaDialog';
import { NbIcon } from './icons';
import { arrows } from './PageSettings';
import { TAGS, setTag, tagNow } from './noteText';
import { useUndo, type PageDoc, type ShapeKind } from './pageDoc';
import { INKS, MARKERS, MARKER_SIZES, PEN_SIZES, inkColour, type Tool } from './tools';

export type BarTab = 'home' | 'insert' | 'draw' | 'view';
const TABS: [BarTab, string][] = [['home', 'Home'], ['insert', 'Insert'], ['draw', 'Draw'], ['view', 'View']];
const SHAPES: { f: ShapeKind; label: string }[] = [{ f: 'line', label: 'Line' }, { f: 'arrow', label: 'Arrow' }, { f: 'rect', label: 'Rectangle' }, { f: 'ellipse', label: 'Ellipse' }];
export const SOUND: [MediaTab, string, string][] = [['archive', 'folder', 'My Files'], ['upload', 'upload', 'Upload sound or video'], ['link', 'link', 'YouTube or link'], ['record', 'mic', 'Make a recording'], ['video', 'video', 'Make a video']];
export const STYLES: [string, string, 1 | 2 | 3 | 0][] = [['Text', 'text', 0], ['Heading 1', 'heading', 1], ['Heading 2', 'heading', 2], ['Heading 3', 'heading', 3]];

/** The notebook's bar: four groups of tools, one row at a time. `end`: what stays at the right of the tabs. */
export function NotebookBar({ page, editor, writes, tool, setTool, tab, setTab, zoom, setZoom, onFit, onNote, onPicture, onSound, onFile, onDefinition, onLink, onPrint, points, settings, empty, start, end }: {
  page: PageDoc | null; /** No page is open: there is nothing for the tools to work on. */ empty?: boolean; editor: Editor | null; writes: boolean; tool: Tool; setTool: (t: Tool) => void; tab: BarTab; setTab: (t: BarTab) => void;
  zoom: number; setZoom: (z: number) => void; onFit: () => void; onNote: () => void; onPicture: () => void; /** Teachers add these. */ onSound?: (from: MediaTab) => void; onFile?: () => void; onDefinition: () => void; onLink: () => void; onPrint: () => void; /** They may point (teachers). */ points?: boolean; /** The page's settings, in the pane at the right. */ settings?: { open: boolean; toggle: () => void }; start?: ReactNode; end?: ReactNode;
}) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!editor) return;
    const f = () => tick((n) => n + 1);
    editor.on('transaction', f);
    return () => void editor.off('transaction', f);
  }, [editor]);
  const shown = writes ? TABS : TABS.filter(([k]) => k === 'view');
  const on = shown.some(([k]) => k === tab) ? tab : 'view';
  const pick = (k: BarTab) => { setTab(k); if (k !== 'draw' && tool.k !== 'type' && tool.k !== 'laser') setTool({ k: 'type' }); };
  const e = writes && editor && !editor.isDestroyed ? editor : null;
  return (
    <div className="cnb-bar">
      <div className="cnb-bar-top">
        {start}
        <div className="cnb-tabs" role="tablist" aria-label="Tools" onKeyDown={(ev) => {
          const step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0, i = shown.findIndex(([k]) => k === on);
          if (!step) return;
          ev.preventDefault();
          const next = shown[(i + step + shown.length) % shown.length][0];
          pick(next); document.getElementById(`cnb-tab-${next}`)?.focus();
        }}>
          {shown.map(([k, label]) => <button key={k} type="button" role="tab" id={`cnb-tab-${k}`} aria-selected={on === k} tabIndex={on === k ? 0 : -1} aria-controls={!empty ? 'cnb-tools' : undefined} className={on === k ? 'on' : ''} onClick={() => pick(k)}>{label}</button>)}
        </div>
        <span className="cnb-bar-end">
          {end}
          {points && <ToolButton label="Pointer" tip="Pointer: everyone on this page sees where you point. Press Escape to turn the pointer off" className="cnb-laser-btn" on={tool.k === 'laser'} disabled={!page} onClick={() => setTool({ k: tool.k === 'laser' ? 'type' : 'laser' })}><NbIcon name="laser" /></ToolButton>}
        </span>
      </div>
      {!empty && <div className="cnb-tools ne-bar" id="cnb-tools" role="toolbar" aria-label={TABS.find(([k]) => k === on)![1]}>
        {writes && on !== 'view' && <UndoTools page={page} />}
        {on === 'home' && <HomeTools e={e} onDefinition={onDefinition} onNote={onNote} />}
        {on === 'insert' && <InsertTools e={e} page={page} onNote={onNote} onPicture={onPicture} onSound={onSound} onFile={onFile} onLink={onLink} />}
        {on === 'draw' && <DrawTools tool={tool} setTool={setTool} />}
        {on === 'view' && page && <ViewTools onPrint={onPrint} settings={settings} zoom={zoom} setZoom={setZoom} onFit={onFit} />}
      </div>}
    </div>
  );
}

const Sep = () => <span className="tool-sep" aria-hidden="true" />;
function UndoTools({ page }: { page: PageDoc | null }) {
  const can = useUndo(page);
  return <span className="cnb-g">
    <ToolButton label="Undo" tip={commandTip('undo')} disabled={!can.undo} onClick={() => page?.undo.undo()}><Glyph icon="undo" /></ToolButton>
    <ToolButton label="Redo" tip={commandTip('redo')} disabled={!can.redo} onClick={() => page?.undo.redo()}><Glyph icon="redo" /></ToolButton>
  </span>;
}

function HomeTools({ e, onDefinition, onNote }: { e: Editor | null; onDefinition: () => void; onNote: () => void }) {
  const gate = useToolGate();
  const T = (id: EditorCommandId, run: (e: Editor) => void, on?: boolean) => <ToolButton label={commandName(id)} tip={commandTip(id)} on={!!e && on} disabled={!e} onClick={() => e && run(e)}><Glyph icon={EDITOR_COMMANDS[id].icon} /></ToolButton>;
  const style = e ? STYLES.find(([, , l]) => l && e.isActive('heading', { level: l })) ?? STYLES[0] : STYLES[0];
  const tag = e ? tagNow(e) : null;
  return <>
    <Sep />
    <button type="button" className="tool cnb-style" disabled={!e} aria-haspopup="menu" aria-label={`Style: ${style[0]}`} onMouseDown={(ev) => ev.preventDefault()}
      onClick={(ev) => e && openMenuAt(ev.currentTarget, STYLES.map(([label, , l]): MenuItem => ({ label, checked: style[2] === l, onClick: () => { const c = e.chain().focus(); if (l) c.setHeading({ level: l }).run(); else c.setParagraph().run(); } })))}>{style[0]} <Chevron size={10} /></button>
    <Sep />
    <span className="cnb-g">
      {T('bold', (x) => x.chain().focus().toggleBold().run(), e?.isActive('bold'))}
      {T('italic', (x) => x.chain().focus().toggleItalic().run(), e?.isActive('italic'))}
      {T('underline', (x) => x.chain().focus().toggleUnderline().run(), e?.isActive('underline'))}
      {e ? <><TextColorTool editor={e} /><HighlightTool editor={e} /></> : <>
        <ToolButton label="Text colour" disabled onClick={() => {}}><Glyph icon="textColour" /></ToolButton><ToolButton label="Highlight" disabled onClick={() => {}}><Glyph icon="highlight" /></ToolButton></>}
    </span>
    <Sep />
    <span className="cnb-g">
      {T('bulletList', (x) => x.chain().focus().toggleBulletList().run(), e?.isActive('bulletList'))}
      {T('numberedList', (x) => x.chain().focus().toggleOrderedList().run(), e?.isActive('orderedList'))}
      {T('checklist', (x) => x.chain().focus().toggleTaskList().run(), e?.isActive('taskList'))}
    </span>
    <Sep />
    <span className="cnb-g" role="group" aria-label="Tags">
      {TAGS.map((t) => <ToolButton key={t.k} label={t.label} tip={t.k === 'word' ? 'Practise this word in My words on Home' : `Tag: ${t.label.toLowerCase()}`} className={`cnb-tag is-${t.k}`} on={tag === t.k} disabled={!e} onClick={() => e && setTag(e, t.k)}><NbIcon name={t.k} />{t.k === 'word' && <span>{t.label}</span>}</ToolButton>)}
    </span>
    <Sep />
    {e ? <span className="cnb-g">
      {gate('definition') !== 'hide' && <ToolButton label="Definition" tip="Definition: select a word, then add its meaning" on={e.isActive('definition')} disabled={e.state.selection.empty && !e.isActive('definition')} onClick={onDefinition}><Glyph icon="definition" /></ToolButton>}
      {gate('pron') !== 'hide' && <ProsodyTool editor={e} />}
      {gate('symbols') !== 'hide' && <SymbolTool editor={e} />}
      {gate('icons') !== 'hide' && <EmojiTool editor={e} />}
    </span> : <button type="button" className="tool cnb-wide" onClick={onNote}><NbIcon name="note" /> New note</button>}
  </>;
}

// Outside the row, so a redraw while one is being pressed keeps it.
function Big({ icon, label, run, disabled, tip, page }: { icon: ReactNode; label: string; run: () => void; disabled?: boolean; tip?: string; page: PageDoc | null }) {
  return <button type="button" className="tool cnb-wide" data-tip={tip} disabled={disabled || !page} onMouseDown={(x) => x.preventDefault()} onClick={run}>{icon} {label}</button>;
}
function InsertTools({ e, page, onNote, onPicture, onSound, onFile, onLink }: { onSound?: (from: MediaTab) => void; onFile?: () => void; e: Editor | null; page: PageDoc | null; onNote: () => void; onPicture: () => void; onLink: () => void }) {
  // In the note being written in, or in a note of its own.
  const table = () => {
    if (e) return void e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    onNote();
    window.setTimeout(() => (document.activeElement as unknown as { editor?: Editor } | null)?.editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), 80);
  };
  return <>
    <Sep />
    <Big page={page} icon={<NbIcon name="note" />} label="Note" tip="Or click anywhere on the page" run={onNote} />
    <Big page={page} icon={<Glyph icon="picture" />} label="Picture" run={onPicture} />
    <Big page={page} icon={<Glyph icon="table" />} label="Table" run={table} />
    {onSound && <button type="button" className="tool cnb-wide" aria-haspopup="menu" disabled={!page} onClick={(ev) => openMenuAt(ev.currentTarget, SOUND.map(([from, icon, label]): MenuItem => ({ label, icon, onClick: () => onSound(from) })))}><UiIcon name="mic" size={18} /><span>Sound or video</span> <Chevron size={10} /></button>}
    {onFile && <Big page={page} icon={<UiIcon name="page" size={18} />} label="File" tip="For the class to download, up to 10 MB" run={onFile} />}
    <Sep />
    <Big page={page} icon={<Glyph icon="link" />} label="Link" tip="Select some words in a note first" disabled={!e || (e.state.selection.empty && !e.isActive('link'))} run={onLink} />
    <Big page={page} icon={<Glyph icon="date" />} label="Date" disabled={!e} run={() => e?.chain().focus().insertContent(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })).run()} />
  </>;
}

const keptPens = (): Pens => { try { const p = JSON.parse(localStorage.getItem('ll.nbPens') ?? ''); if (p.pen && p.marker && p.shape) return p as Pens; } catch { /* the first time */ } return FIRST; };
/** The pen as it was left. */
export const lastPen = (): Tool => ({ k: 'pen', ...keptPens().pen });
export function DrawTools({ tool, setTool, page }: { tool: Tool; setTool: (t: Tool) => void; /** On a phone: with undo, and without Write and move, which is the switch at the top there. */ page?: PageDoc | null }) {
  // The pens are kept as they were left, on this device.
  const [pens, setPens] = useState(keptPens);
  const keep = (p: Pens) => { setPens(p); try { localStorage.setItem('ll.nbPens', JSON.stringify(p)); } catch { /* fine */ } };
  const use = (k: 'pen' | 'marker', c = pens[k].c, s = pens[k].s) => { keep({ ...pens, [k]: { c, s } }); setTool({ k, c, s }); };
  const shape = (f = pens.shape.f, c = pens.shape.c, s = pens.shape.s) => { keep({ ...pens, shape: { f, c, s } }); setTool({ k: 'shape', f, c, s }); };
  const colours = tool.k === 'marker' ? MARKERS : INKS, sizes = tool.k === 'marker' ? MARKER_SIZES : PEN_SIZES;
  const has = tool.k === 'pen' || tool.k === 'marker' || tool.k === 'shape';
  const set = (c?: string, s?: number) => { if (tool.k === 'shape') shape(tool.f, c ?? tool.c, s ?? tool.s); else if (tool.k === 'pen' || tool.k === 'marker') use(tool.k, c ?? tool.c, s ?? tool.s); };
  return <>
    {page !== undefined ? <UndoTools page={page} /> : null}
    <Sep />
    <span className="cnb-g">
      {page === undefined && <ToolButton label="Write and move" on={tool.k === 'type'} onClick={() => setTool({ k: 'type' })}><NbIcon name="type" /></ToolButton>}
      <ToolButton label="Select by drawing around things" on={tool.k === 'lasso'} onClick={() => setTool({ k: 'lasso' })}><NbIcon name="lasso" /></ToolButton>
      <ToolButton label="Eraser" tip="Eraser: removes whole strokes" on={tool.k === 'eraser'} onClick={() => setTool({ k: 'eraser' })}><UiIcon name="eraser" /></ToolButton>
    </span>
    <Sep />
    <span className="cnb-g">
      <button type="button" className={'tool cnb-pen' + (tool.k === 'pen' ? ' on' : '')} aria-label="Pen" data-tip="Pen" aria-pressed={tool.k === 'pen'} onClick={() => use('pen')}><UiIcon name="pen" /><i style={{ background: inkColour(pens.pen.c) }} /></button>
      <button type="button" className={'tool cnb-pen' + (tool.k === 'marker' ? ' on' : '')} aria-label="Highlighter" data-tip="Highlighter" aria-pressed={tool.k === 'marker'} onClick={() => use('marker')}><UiIcon name="highlight" /><i style={{ background: inkColour(pens.marker.c) }} /></button>
    </span>
    <Sep />
    <span className="cnb-g" role="group" aria-label="Shapes">
      {SHAPES.map((x) => <ToolButton key={x.f} label={x.label} on={tool.k === 'shape' && tool.f === x.f} onClick={() => shape(x.f)}><NbIcon name={x.f} /></ToolButton>)}
    </span>
    {has && <>
      <Sep />
      <span className="cnb-g" role="radiogroup" aria-label="Colour" onKeyDown={arrows}>
        {colours.map((c) => <button key={c.k} type="button" role="radio" className="cnb-dot" aria-checked={tool.c === c.k} tabIndex={tool.c === c.k ? 0 : -1} aria-label={c.label} data-tip={c.label} style={{ ['--c' as string]: inkColour(c.k) }} onClick={() => set(c.k)} />)}
      </span>
      <span className="cnb-g" role="radiogroup" aria-label="Thickness" onKeyDown={arrows}>
        {sizes.map((z, i) => <button key={z.s} type="button" role="radio" className="tool cnb-size" aria-checked={tool.s === z.s} tabIndex={tool.s === z.s ? 0 : -1} aria-label={z.label} data-tip={z.label} onClick={() => set(undefined, z.s)}><i style={{ height: 2 + i * 2.5 }} /></button>)}
      </span>
    </>}
  </>;
}
type Pens = { pen: { c: string; s: number }; marker: { c: string; s: number }; shape: { f: ShapeKind; c: string; s: number } };
const FIRST: Pens = { pen: { c: 'blue', s: 3.5 }, marker: { c: 'yellow', s: 20 }, shape: { f: 'rect', c: 'ink', s: 2 } };

function ViewTools({ onPrint, zoom, setZoom, onFit, settings }: { onPrint: () => void; zoom: number; setZoom: (z: number) => void; onFit: () => void; settings?: { open: boolean; toggle: () => void } }) {
  return <>
    {settings && <>
      <button type="button" className={'tool cnb-wide cnb-settings-btn' + (settings.open ? ' on' : '')} aria-expanded={settings.open} onClick={settings.toggle}><UiIcon name="settings" size={18} /> Page settings</button>
      <Sep />
    </>}
    <span className="cnb-g">
      <ToolButton label="Zoom out" disabled={zoom <= 0.3} onClick={() => setZoom(Math.max(0.3, Math.ceil(zoom * 10 - 1.01) / 10))}><UiIcon name="zoomOut" /></ToolButton>
      <button type="button" className="tool cnb-zoom" aria-label={`Zoom ${Math.round(zoom * 100)}%. Back to 100%`} data-tip="Back to 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
      <ToolButton label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, Math.floor(zoom * 10 + 1.01) / 10))}><UiIcon name="zoomIn" /></ToolButton>
      <ToolButton label="Fit the page to the screen" onClick={onFit}><UiIcon name="fitPage" /></ToolButton>
    </span>
    <Sep />
    <button type="button" className="tool cnb-wide" data-tip={`Print, or make a PDF (${keyLabel('Mod+P')})`} onClick={onPrint}><UiIcon name="print" size={18} /> Print</button>
  </>;
}
