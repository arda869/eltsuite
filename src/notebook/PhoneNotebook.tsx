import { useEffect, useReducer, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import type { MenuItem } from '../components/ContextMenu';
import { PhoneHead, PhoneMain, PhoneSheet, SheetRow, TextChoices, WritingBar } from '../components/phone';
import { Chevron } from '../components/Chevron';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { EmojiTool } from '../emoji/EmojiPicker';
import { useToolGate } from '../lib/toolbarPrefs';
import { NbIcon } from './icons';
import { TAGS, setTag, tagNow } from './noteText';
import { useUndo, type PageDoc } from './pageDoc';
import { DrawTools, SOUND, STYLES, lastPen } from './Toolbar';
import type { Tool } from './tools';
import type { MediaTab } from '../media/MediaDialog';

/** A page of the notebook on a phone. It is read until they press Write; then Write or Draw is chosen at the
    top, with one row of tools at the bottom. */
export function PhoneNotebook({ page, editor, tool, setTool, title, small = 'Notebook', color, onBack, backTo, onPages, onSound, onFile, points, here, find, onFind, may, writing, onWrite, onDone, items, settings, onNew, onPrint, onFit, onNote, onPicture, onDefinition, onLink }: {
  page: PageDoc | null; editor: Editor | null; tool: Tool; setTool: (t: Tool) => void; title: string; small?: string; color: string; /** Not while the teacher moves the class. */ onBack?: () => void; backTo: string; /** In a lesson: its section's pages. */ onPages?: () => void;
  /** A teacher's: recordings, files and the pointer. */ onSound?: (from: MediaTab) => void; onFile?: () => void; points?: boolean; /** Who else is on this page. */ here: string[]; find: boolean; onFind: () => void;
  may: boolean; writing: boolean; onWrite: () => void; onDone: () => void; /** The page's own menu. */ items: MenuItem[]; settings: ReactNode;
  onNew?: () => void; onPrint?: () => void; onFit?: () => void; onNote: () => void; onPicture: () => void; onDefinition: () => void; onLink: () => void;
}) {
  const [sheet, setSheet] = useState<'' | 'more' | 'settings' | 'text' | 'add' | 'sound'>('');
  const [, again] = useReducer((n: number) => n + 1, 0), gate = useToolGate(), can = useUndo(page);
  useEffect(() => { if (!editor) return; editor.on('transaction', again); return () => void editor.off('transaction', again); }, [editor]);
  const e = writing && editor && !editor.isDestroyed ? editor : null, drawing = writing && tool.k !== 'type' && tool.k !== 'laser';
  const style = e ? STYLES.find(([, , l]) => l && e.isActive('heading', { level: l })) ?? STYLES[0] : STYLES[0], tag = e ? tagNow(e) : null, chosen = !!e && !e.state.selection.empty;
  /** Back in the text, unless what was pressed opens something of its own. */
  const close = () => { setSheet(''); window.setTimeout(() => { if (editor && !editor.isDestroyed && writing) editor.commands.focus(); }, 0); };
  const then = (run: () => void) => () => { setSheet(''); window.setTimeout(run, 0); };
  const add = (run: (x: Editor) => void) => () => { setSheet(''); window.setTimeout(() => { if (e && !e.isDestroyed) run(e); }, 0); };
  const more = <button type="button" className="pho-tool" aria-label="More for this page" aria-haspopup="dialog" aria-expanded={sheet === 'more'} onClick={() => setSheet('more')}><UiIcon name="more" size={22} /></button>;
  const rows = (danger: boolean) => items.map((m, i) => (m === 'sep' || m.disabled || !!m.danger !== danger ? null : <SheetRow key={i} icon={m.icon} label={m.label} danger={danger} disabled={m.disabled} onClick={then(m.onClick)} />));
  const has = !!onPages || !!items.length || !!settings || !!onNew || !!onFit || !!onPrint;
  return (
    <>
      {writing
        ? <PhoneHead start={<button type="button" className="pho-done" onClick={onDone}>Done</button>} middle={
          <span className="pho-seg" role="group" aria-label="Write or draw">
            <button type="button" aria-pressed={!drawing} onClick={() => { if (drawing) onWrite(); }}>Write</button>
            <button type="button" aria-pressed={drawing} onClick={() => { if (!drawing) setTool(lastPen()); }}>Draw</button>
          </span>}>{more}</PhoneHead>
        : <PhoneHead back={onBack && { label: backTo, onClick: onBack }} small={small} title={title}>
          <button type="button" className={'pho-tool' + (find ? ' on' : '')} aria-label="Find in the notebook" aria-pressed={find} onClick={onFind}><UiIcon name="search" size={22} /></button>
          {has && more}
        </PhoneHead>}
      {tool.k === 'laser' && <button type="button" className="btn primary cnb-stop" onClick={() => setTool({ k: 'type' })}>Stop pointing</button>}
      {may && !writing && !find && tool.k !== 'laser' && <PhoneMain label="Write" icon="edit" onClick={onWrite} />}
      {writing && !drawing && <WritingBar editor={e} undoing={{ canUndo: can.undo, canRedo: can.redo, undo: () => page?.undo.undo(), redo: () => page?.undo.redo() }} onText={() => setSheet('text')} textOpen={sheet === 'text'} onPicture={onPicture} onAdd={() => setSheet('add')}
        end={<button type="button" className={'tool cnb-to-card' + (tag === 'word' ? ' on' : '')} aria-label="Practise this word" aria-pressed={tag === 'word'} disabled={!e} onMouseDown={(x) => x.preventDefault()} onClick={() => e && setTag(e, 'word')}><NbIcon name="word" size={20} /><span>Practise</span></button>} />}
      {drawing && <div className="cnb-draw" data-own-touch=""><div className="cnb-tools ne-bar" role="toolbar" aria-label="Draw"><DrawTools tool={tool} setTool={setTool} page={page} /></div></div>}

      {sheet === 'sound' && <PhoneSheet title="Sound or video" back={() => setSheet('add')} onClose={close}>{SOUND.map(([from, icon, label]) => <SheetRow key={from} icon={icon} label={label} onClick={then(() => onSound?.(from))} />)}</PhoneSheet>}
      {sheet === 'more' && <PhoneSheet title={title} sub={here.length ? `Also here: ${here.join(', ')}` : undefined} onClose={() => setSheet('')}>
        {onPages && <SheetRow icon="notebook" label="All pages" onClick={then(onPages)} />}
        {onNew && <SheetRow icon="plus" label="New page" onClick={then(onNew)} />}
        {rows(false)}
        {onPrint && <SheetRow icon="print" label="Print or make a PDF…" onClick={then(onPrint)} />}
        {settings && <SheetRow icon="settings" label="Page settings" onClick={() => setSheet('settings')} />}
        {points && page && !page.old && <SheetRow icon="pointer" label="Pointer" hint="Everyone on this page sees where your finger is" onClick={then(() => { onDone(); setTool({ k: 'laser' }); })} />}
        {onFit && <SheetRow icon="fitPage" label="Fit the page to the screen" onClick={then(onFit)} />}
        {rows(true)}
      </PhoneSheet>}
      {sheet === 'settings' && <PhoneSheet title="Page settings" className="cnb-set-sheet cnb-colours" clear onClose={() => setSheet('')} style={{ ['--c' as string]: color }}>{settings}</PhoneSheet>}
      {sheet === 'text' && e && <PhoneSheet title="Text" clear onClose={close}>
        <TextChoices editor={e} styles={STYLES.map(([label, , l]) => ({ k: String(l), label, heading: !!l }))} style={String(style[2])} onStyle={(k) => { const l = Number(k) as 0 | 1 | 2 | 3, c = e.chain().focus(); if (l) c.setHeading({ level: l }).run(); else c.setParagraph().run(); }} />
      </PhoneSheet>}
      {sheet === 'add' && <PhoneSheet title="Add" onClose={close}>
        <SheetRow icon={<NbIcon name="note" size={22} />} label="Another note" hint="Or tap an empty place on the page" onClick={then(onNote)} />
        {onSound && <SheetRow icon="mic" label="Sound or video" onClick={() => setSheet('sound')} end={<Chevron side size={16} />} />}
        {onFile && <SheetRow icon="page" label="File" hint="For the class to download, up to 10 MB" onClick={then(onFile)} />}
        {e && <>
          <SheetRow icon={<Glyph icon="table" size={22} />} label="Table" onClick={add((x) => x.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())} />
          <SheetRow icon={<Glyph icon="date" size={22} />} label="Date" onClick={add((x) => x.chain().focus().insertContent(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })).run())} />
          <SheetRow icon={<Glyph icon="link" size={22} />} label="Link" hint={chosen || e.isActive('link') ? undefined : 'Select some words first'} disabled={!chosen && !e.isActive('link')} onClick={then(onLink)} />
          {gate('definition') !== 'hide' && <SheetRow icon={<Glyph icon="definition" size={22} />} label="Definition" hint={chosen || e.isActive('definition') ? undefined : 'Select a word first'} disabled={!chosen && !e.isActive('definition')} onClick={then(onDefinition)} />}
          <div className="cnb-add-row" role="group" aria-label="Tags">
            {TAGS.filter((t) => t.k !== 'word').map((t) => <ToolButton key={t.k} label={t.label} className={`cnb-tag is-${t.k}`} on={tag === t.k} onClick={() => { setTag(e, t.k); setSheet(''); }}><NbIcon name={t.k} size={22} /><span>{t.label}</span></ToolButton>)}
          </div>
          <div className="cnb-add-row cnb-tools" role="group" aria-label="Sounds, symbols and emoji">
            {gate('pron') !== 'hide' && <ProsodyTool editor={e} />}
            {gate('symbols') !== 'hide' && <SymbolTool editor={e} />}
            {gate('icons') !== 'hide' && <EmojiTool editor={e} />}
          </div>
        </>}
      </PhoneSheet>}
    </>
  );
}
