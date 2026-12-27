import { useEffect, useReducer, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { Glyph } from '../components/CommandIcons';
import type { MenuItem } from '../components/ContextMenu';
import { PhoneHead, PhoneMain, PhoneSheet, SheetRow, TextChoices, WritingBar } from '../components/phone';
import { ToolButton } from '../components/ToolButton';
import { UiIcon } from '../components/UiIcon';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { EmojiTool } from '../emoji/EmojiPicker';
import { useToolGate } from '../lib/toolbarPrefs';
import { NbIcon } from './icons';
import { TAGS, setTag, tagNow } from './noteText';
import { useUndo, type PageDoc } from './pageDoc';
import { DrawTools, STYLES, lastPen } from './Toolbar';
import type { Tool } from './tools';

/** A page of the notebook on a learner's phone. It is read until they press Write; then Write or Draw is chosen at the
    top, with one row of tools at the bottom. */
export function PhoneNotebook({ page, editor, tool, setTool, title, color, onBack, find, onFind, may, writing, onWrite, onDone, items, settings, onNew, onPrint, onFit, onNote, onPicture, onDefinition, onLink }: {
  page: PageDoc | null; editor: Editor | null; tool: Tool; setTool: (t: Tool) => void; title: string; color: string; onBack: () => void; find: boolean; onFind: () => void;
  may: boolean; writing: boolean; onWrite: () => void; onDone: () => void; /** The page's own menu. */ items: MenuItem[]; settings: ReactNode;
  onNew?: () => void; onPrint?: () => void; onFit?: () => void; onNote: () => void; onPicture: () => void; onDefinition: () => void; onLink: () => void;
}) {
  const [sheet, setSheet] = useState<'' | 'more' | 'settings' | 'text' | 'add'>('');
  const [, again] = useReducer((n: number) => n + 1, 0), gate = useToolGate(), can = useUndo(page);
  useEffect(() => { if (!editor) return; editor.on('transaction', again); return () => void editor.off('transaction', again); }, [editor]);
  const e = writing && editor && !editor.isDestroyed ? editor : null, drawing = writing && tool.k !== 'type' && tool.k !== 'laser';
  const style = e ? STYLES.find(([, , l]) => l && e.isActive('heading', { level: l })) ?? STYLES[0] : STYLES[0], tag = e ? tagNow(e) : null, chosen = !!e && !e.state.selection.empty;
  /** Back in the text, unless what was pressed opens something of its own. */
  const close = () => { setSheet(''); window.setTimeout(() => { if (editor && !editor.isDestroyed && writing) editor.commands.focus(); }, 0); };
  const then = (run: () => void) => () => { setSheet(''); window.setTimeout(run, 0); };
  const add = (run: (x: Editor) => void) => () => { setSheet(''); window.setTimeout(() => { if (e && !e.isDestroyed) run(e); }, 0); };
  const more = <button type="button" className="pho-tool" aria-label="More for this page" aria-haspopup="dialog" aria-expanded={sheet === 'more'} onClick={() => setSheet('more')}><UiIcon name="more" size={22} /></button>;
  const rows = (danger: boolean) => items.map((m, i) => (m === 'sep' || !!m.danger !== danger ? null : <SheetRow key={i} icon={m.icon} label={m.label} danger={danger} disabled={m.disabled} onClick={then(m.onClick)} />));
  const has = !!items.length || !!settings || !!onNew || !!onFit || !!onPrint;
  return (
    <>
      {writing
        ? <PhoneHead start={<button type="button" className="pho-done" onClick={onDone}>Done</button>} middle={
          <span className="pho-seg" role="group" aria-label="Write or draw">
            <button type="button" aria-pressed={!drawing} onClick={() => { if (drawing) onWrite(); }}>Write</button>
            <button type="button" aria-pressed={drawing} onClick={() => { if (!drawing) setTool(lastPen()); }}>Draw</button>
          </span>}>{more}</PhoneHead>
        : <PhoneHead back={{ label: 'the list of pages', onClick: onBack }} small="Notebook" title={title}>
          <button type="button" className={'pho-tool' + (find ? ' on' : '')} aria-label="Find in the notebook" aria-pressed={find} onClick={onFind}><UiIcon name="search" size={22} /></button>
          {has && more}
        </PhoneHead>}
      {may && !writing && !find && <PhoneMain label="Write" icon="edit" onClick={onWrite} />}
      {writing && !drawing && <WritingBar editor={e} undoing={{ canUndo: can.undo, canRedo: can.redo, undo: () => page?.undo.undo(), redo: () => page?.undo.redo() }} onText={() => setSheet('text')} textOpen={sheet === 'text'} onPicture={onPicture} onAdd={() => setSheet('add')}
        end={<button type="button" className={'tool cnb-to-card' + (tag === 'word' ? ' on' : '')} aria-pressed={tag === 'word'} disabled={!e} onMouseDown={(x) => x.preventDefault()} onClick={() => e && setTag(e, 'word')}><NbIcon name="word" size={20} /><span>Flashcard</span></button>} />}
      {drawing && <div className="cnb-draw" data-own-touch=""><div className="cnb-tools ne-bar" role="toolbar" aria-label="Draw"><DrawTools tool={tool} setTool={setTool} page={page} /></div></div>}

      {sheet === 'more' && <PhoneSheet title={title} onClose={() => setSheet('')}>
        {onNew && <SheetRow icon="plus" label="New page" onClick={then(onNew)} />}
        {rows(false)}
        {onPrint && <SheetRow icon="print" label="Print or make a PDF…" onClick={then(onPrint)} />}
        {settings && <SheetRow icon="settings" label="Page settings" onClick={() => setSheet('settings')} />}
        {onFit && <SheetRow icon="fitPage" label="Fit the page to the screen" onClick={then(onFit)} />}
        {rows(true)}
      </PhoneSheet>}
      {sheet === 'settings' && <PhoneSheet title="Page settings" className="cnb-set-sheet cnb-colours" clear onClose={() => setSheet('')} style={{ ['--c' as string]: color }}>{settings}</PhoneSheet>}
      {sheet === 'text' && e && <PhoneSheet title="Text" clear onClose={close}>
        <TextChoices editor={e} styles={STYLES.map(([label, , l]) => ({ k: String(l), label, heading: !!l }))} style={String(style[2])} onStyle={(k) => { const l = Number(k) as 0 | 1 | 2 | 3, c = e.chain().focus(); if (l) c.setHeading({ level: l }).run(); else c.setParagraph().run(); }} />
      </PhoneSheet>}
      {sheet === 'add' && <PhoneSheet title="Add" onClose={close}>
        <SheetRow icon={<NbIcon name="note" size={22} />} label="Another note" hint="Or tap an empty place on the page" onClick={then(onNote)} />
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
