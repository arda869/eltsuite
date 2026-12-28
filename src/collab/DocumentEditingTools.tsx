import { notice as tellSchwa } from '../schwa/store';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { yUndoPluginKey } from 'y-prosemirror';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { WinCloseIcon } from '../components/Window';
import { NSelect } from '../components/Select';
import { PAGE_FONTS } from './pageFonts';
import { findInDoc, FindError, hasFilter, replaceRange, replacementFor, type DocMatch, type FormatFilter } from './findText';
import { placeNow, pressed } from '../lib/shortcuts';
import './document-windows.css';

const FORMATTING = ['bold', 'italic', 'underline', 'strike', 'textColor', 'highlight', 'fontStyle', 'superscript', 'subscript'];
type SavedMark = { type: string; attrs: Record<string, unknown> };
type Match = { from: number; to: number };

// Search within text blocks, across formatting spans, without crossing embedded elements.
// With no words, a font alone finds every piece of text in that font.
export function findDocumentText(doc: ProseMirrorNode, query: string, matchCase: boolean, font = '', defaultFont = ''): Match[] {
  if (query.includes('\ufffc')) return [];
  if (!query) {
    const out: Match[] = [];
    if (font) doc.descendants((n, pos) => { if (n.isText && ((n.marks.find((m) => m.type.name === 'fontStyle')?.attrs.family as string | undefined) || defaultFont) === font) out.push({ from: pos, to: pos + n.nodeSize }); });
    return out;
  }
  return findInDoc(doc as never, query, { matchCase, format: { font }, defaultFont }).map(({ from, to }) => ({ from, to }));
}

export function useDocumentTools(editor: Editor | null, canFormat: boolean, canReplace: boolean, canFind: boolean, defaultFont = 'Georgia') {
  const [findOpen, setFindOpen] = useState<false | 'find' | 'replace'>(false);
  const isOpen = useRef(false);
  isOpen.current = !!findOpen;
  const [format, setFormat] = useState<SavedMark[] | null>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!editor || !canFind) return;
    const key = (e: KeyboardEvent) => {
      // Again while our box is open: the browser's own Find.
      if (!pressed(e, 'find') || isOpen.current) return;
      e.preventDefault();
      setFindOpen('find');
    };
    const doc = editor.view.dom.closest('.cd'), root = doc ?? editor.view.dom.closest('.task-editor');
    // In a document's own page it works with the cursor nowhere, too.
    const anywhere = (e: KeyboardEvent) => { if (doc && e.target === document.body && placeNow().includes('collab')) key(e); };
    root?.addEventListener('keydown', key as EventListener);
    window.addEventListener('keydown', anywhere);
    return () => { root?.removeEventListener('keydown', key as EventListener); window.removeEventListener('keydown', anywhere); };
  }, [editor, canFind]);
  const copyFormatting = () => {
    tellSchwa(['look-copied']);
    if (!editor || !canFormat) return;
    const { from, empty, $from } = editor.state.selection;
    const marks = empty ? editor.state.storedMarks ?? $from.marks() : editor.state.doc.resolve(from).nodeAfter?.marks ?? $from.marks();
    setFormat(marks.filter((m) => FORMATTING.includes(m.type.name)).map((m) => ({ type: m.type.name, attrs: { ...m.attrs } })));
    setNotice('Formatting copied. Select text, then choose Format → Apply text formatting.');
  };
  const applyFormatting = () => {
    if (!editor || !canFormat || !format) return;
    const chain = editor.chain().focus();
    FORMATTING.filter((name) => editor.schema.marks[name]).forEach((name) => chain.unsetMark(name));
    format.forEach((mark) => chain.setMark(mark.type, mark.attrs));
    chain.run();
    setNotice('Text formatting applied.');
  };
  return {
    openFind: () => setFindOpen('find'), openReplace: () => setFindOpen('replace'), copyFormatting, applyFormatting, hasFormatting: format !== null,
    panel: editor && <>
      {findOpen && canFind && <FindReplace key={findOpen} start={findOpen} editor={editor} defaultFont={defaultFont} canReplace={canReplace} onClose={() => { setFindOpen(false); editor.commands.focus(); }} />}
      {notice && canFormat && <div className="document-tool-notice" role="status"><UiIcon name="design" size={16} /><span>{notice}</span><button type="button" aria-label="Dismiss formatting message" onClick={() => setNotice('')}>×</button></div>}
    </>,
  };
}

// Special characters and wildcards, to put in Find or Replace with (findText.ts).
const CODES: { code: string; label: string; where: 'both' | 'find' | 'replace' | 'wild' }[] = [
  { code: '^p', label: 'Paragraph mark', where: 'both' }, { code: '^t', label: 'Tab', where: 'both' }, { code: '^l', label: 'Line break', where: 'both' },
  { code: '^?', label: 'Any character', where: 'find' }, { code: '^#', label: 'Any digit', where: 'find' }, { code: '^$', label: 'Any letter', where: 'find' }, { code: '^w', label: 'White space', where: 'find' },
  { code: '^&', label: 'What was found', where: 'replace' }, { code: '^^', label: 'Caret ^', where: 'both' },
  { code: '?', label: 'Any one character', where: 'wild' }, { code: '*', label: 'Any characters', where: 'wild' }, { code: '[abc]', label: 'One of these', where: 'wild' }, { code: '[a-z]', label: 'One in this range', where: 'wild' },
  { code: '[!abc]', label: 'Any but these', where: 'wild' }, { code: '<', label: 'Start of a word', where: 'wild' }, { code: '>', label: 'End of a word', where: 'wild' }, { code: '{2,3}', label: 'Two or three of the previous character', where: 'wild' },
  { code: '@', label: 'One or more of the previous character', where: 'wild' }, { code: '( )', label: 'A group', where: 'wild' }, { code: '\\1', label: 'Group 1 again (Replace with)', where: 'wild' },
];

function FindReplace({ editor, canReplace, onClose, defaultFont, start }: { editor: Editor; canReplace: boolean; onClose: () => void; defaultFont: string; start: 'find' | 'replace' }) {
  const [query, setQuery] = useState(() => editor.state.selection.empty ? '' : editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ').slice(0, 200));
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [wildcards, setWildcards] = useState(false);
  // Only in the selection: the part chosen when the window opened, kept in step with edits.
  const [scope, setScope] = useState<{ from: number; to: number } | null>(null);
  const opened = useRef(editor.state.selection.empty ? null : { from: editor.state.selection.from, to: editor.state.selection.to });
  const [revision, setRevision] = useState(0);
  const [active, setActive] = useState(0);
  const [message, setMessage] = useState('');
  const [font, setFont] = useState('');
  const [newFont, setNewFont] = useState('');
  const [filter, setFilter] = useState<FormatFilter>({});
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const lastField = useRef<'find' | 'replace'>(start);
  useEffect(() => { const el = start === 'replace' && canReplace ? replaceInput.current : input.current; el?.focus(); el?.select(); }, []);
  useEffect(() => {
    const update = ({ transaction }: { transaction: { docChanged: boolean; mapping: { map: (pos: number, assoc?: number) => number } } }) => {
      if (!transaction.docChanged) return;
      const m = transaction.mapping;
      if (opened.current) opened.current = { from: m.map(opened.current.from, 1), to: m.map(opened.current.to, -1) };
      setScope((sc) => (sc ? { from: m.map(sc.from, 1), to: m.map(sc.to, -1) } : sc));
      setRevision((n) => n + 1);
    };
    editor.on('transaction', update);
    return () => { editor.off('transaction', update); };
  }, [editor]);
  const filters: FormatFilter = { ...filter, font };
  const result = useMemo<{ matches: DocMatch[]; error: string }>(() => {
    try {
      if (!query && font) return { matches: findDocumentText(editor.state.doc, '', matchCase, font, defaultFont).map((m) => ({ ...m, groups: [], text: '' })), error: '' };
      return { matches: findInDoc(editor.state.doc as never, query, { matchCase, wholeWord, wildcards, scope, format: filters, defaultFont }), error: '' };
    } catch (e) {
      return { matches: [], error: e instanceof FindError ? e.message : 'We couldn’t search for that. Try different words.' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, query, matchCase, wholeWord, wildcards, scope, revision, font, filter.bold, filter.italic, filter.underline, filter.highlight, defaultFont]);
  const { matches, error } = result;
  const current = Math.min(active, Math.max(0, matches.length - 1));
  const select = (i: number) => {
    const match = matches[i];
    if (match) editor.chain().setTextSelection(match).scrollIntoView().run();
  };
  useEffect(() => { select(current); }, [matches, current]); // Selection changes do not update the document revision.
  const move = (step: number) => { if (matches.length) setActive((current + step + matches.length) % matches.length); };
  const replace = (all: boolean) => {
    // Checked again now: someone may have changed who can edit since the window opened.
    if (!canReplace || !editor.isEditable || !matches.length || !query) return;
    // One transaction makes Replace all one undo step and preserves surrounding nodes/marks.
    const selected = all ? matches : [matches[current]];
    const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager;
    undoManager?.stopCapturing();
    const tr = editor.state.tr;
    [...selected].reverse().forEach((m) => replaceRange(tr as never, editor.schema as never, m.from, m.to, replacementFor(replacement, m, wildcards)));
    editor.view.dispatch(tr);
    undoManager?.stopCapturing();
    setMessage(`${selected.length} ${selected.length === 1 ? 'match' : 'matches'} replaced.${all && selected.length > 1 ? ' You can undo this.' : ''}`);
  };
  const replaceFont = () => {
    if (!canReplace || !editor.isEditable || !newFont || !matches.length) return;
    const tr = editor.state.tr;
    for (const match of matches) {
      editor.state.doc.nodesBetween(match.from, match.to, (n, pos) => {
        if (!n.isText) return;
        const attrs = n.marks.find((m) => m.type.name === 'fontStyle')?.attrs ?? {};
        tr.addMark(Math.max(match.from, pos), Math.min(match.to, pos + n.nodeSize), editor.schema.marks.fontStyle.create({ ...attrs, family: newFont }));
      });
    }
    const undo = yUndoPluginKey.getState(editor.state)?.undoManager;
    undo?.stopCapturing(); editor.view.dispatch(tr); undo?.stopCapturing();
    setMessage('Font changed for all matches.');
  };
  const reset = () => { setActive(0); setMessage(''); };
  const putCode = (code: string) => {
    const field = lastField.current === 'replace' && canReplace ? replaceInput.current : input.current;
    const set = lastField.current === 'replace' && canReplace ? setReplacement : setQuery;
    if (!field) return;
    const at = field.selectionStart ?? field.value.length, to = field.selectionEnd ?? at;
    const text = code === '( )' ? '()' : code;
    set(field.value.slice(0, at) + text + field.value.slice(to));
    reset();
    requestAnimationFrame(() => { field.focus(); const c = at + (code === '( )' ? 1 : text.length); field.setSelectionRange(c, c); });
  };
  const formatOn = hasFilter(filter);
  // The window keeps its size: a part that opens comes up into it, and the rest scrolls.
  const showPart = (e: { currentTarget: HTMLDetailsElement }) => { if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'start' }); };
  const status = error ? error : query || font ? matches.length ? `${current + 1} of ${matches.length} matches` : 'No matches' : 'Type the words to find';
  // One small switch in the find row: a real checkbox under a 30 px tile, named by its label.
  const toggle = (label: string, mark: ReactNode, on: boolean, set: (v: boolean) => void, off = false) => <label className="document-find-toggle" data-tip={label}>
    <input type="checkbox" aria-label={label} checked={on} disabled={off} onChange={(e) => { set(e.target.checked); reset(); }} />
    <span aria-hidden="true">{mark}</span>
  </label>;
  return <section className="document-find document-find-bar" role="dialog" aria-label="Find and replace" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
    <div className="document-find-row">
      <input ref={input} aria-label="Find" placeholder="Find" value={query} aria-invalid={!!error || undefined} onFocus={() => (lastField.current = 'find')} onChange={(e) => { setQuery(e.target.value); reset(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); move(e.shiftKey ? -1 : 1); } }} />
      <div className="document-find-options" role="group" aria-label="Search options">
        {toggle('Match case', 'Aa', matchCase, setMatchCase)}
        {toggle('Whole words only', <u>W</u>, wholeWord && !wildcards, setWholeWord, wildcards)}
        {toggle('Use wildcards', '?*', wildcards, setWildcards)}
        {toggle('Only in the selection', <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7V5h2M10 5h4M18 5h2v2M20 11v2M20 17v2h-2M14 19h-4M6 19H4v-2M4 13v-2" /><path d="M9 12h6" /></svg>, !!scope, (v) => setScope(v ? opened.current : null), !opened.current && !scope)}
      </div>
      <div className="document-find-steps">
        <button type="button" aria-label="Previous match" data-tip="Previous match" disabled={!matches.length} onClick={() => move(-1)}><Chevron open size={14} /></button>
        <button type="button" aria-label="Next match" data-tip="Next match" disabled={!matches.length} onClick={() => move(1)}><Chevron size={14} /></button>
      </div>
      <button type="button" className="win-x" aria-label="Close find and replace" data-tip="Close" onClick={onClose}><WinCloseIcon /></button>
    </div>
    <div className="document-find-row">
      <input ref={replaceInput} aria-label="Replace with" placeholder="Replace with" value={replacement} disabled={!canReplace} onFocus={() => (lastField.current = 'replace')} onChange={(e) => setReplacement(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); replace(false); } }} />
      <div className="document-find-actions"><button type="button" disabled={!canReplace || !matches.length || !query} onClick={() => replace(false)}>Replace</button><button type="button" disabled={!canReplace || !matches.length || !query} onClick={() => replace(true)}>Replace all</button></div>
    </div>
    <div className="document-find-navigation">
      <span role={error ? 'alert' : 'status'} className={error ? 'document-find-error' : undefined}>{status}</span>
      {!canReplace && <span className="document-find-preview">Switch to Editing to replace text.</span>}
      {canReplace && query && matches.length > 1 && <span className="document-find-preview">Replace all changes {matches.length} matches{scope ? ' in the selection' : ''}. You can undo this.</span>}
    </div>
    <details className="document-find-more" onToggle={showPart}><summary><Chevron side />Formatting options{(formatOn || font) && <span className="document-find-on">On</span>}</summary>
    <div className="document-find-format" role="group" aria-label="Only text that is">
      <span>Only text that is</span>
      {([['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underlined'], ['highlight', 'Highlighted']] as const).map(([k, label]) => <label key={k} className="document-find-chip"><input type="checkbox" checked={!!filter[k]} onChange={(e) => { setFilter((f) => ({ ...f, [k]: e.target.checked })); reset(); }} />{label}</label>)}
    </div>
    <label>Find font<NSelect aria-label="Find font" value={font} onChange={(e) => { setFont(e.target.value); setActive(0); }}><option value="">Any font</option>{PAGE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}</NSelect></label>    <label>Change matching text to<NSelect aria-label="Replacement font" value={newFont} onChange={(e) => setNewFont(e.target.value)}><option value="">Choose a font</option>{PAGE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}</NSelect></label>
    <button type="button" disabled={!canReplace || !newFont || !matches.length} onClick={replaceFont}>Change font for all matches</button>
    </details>
    <details className="document-find-more" onToggle={showPart}><summary><Chevron side />Special characters and wildcards</summary>
      <p className="document-find-note">Choose a character to add it at your cursor, in Find or in Replace with.{wildcards ? '' : ' Turn on Use wildcards to see the second list.'}</p>
      <div className="document-find-codes" role="group" aria-label="Special characters">
        {CODES.filter((c) => c.where !== 'wild').map((c) => <button key={c.code} type="button" onClick={() => putCode(c.code)}><code>{c.code}</code><span>{c.label}</span></button>)}
      </div>
      {wildcards && <div className="document-find-codes" role="group" aria-label="Wildcards">
        {CODES.filter((c) => c.where === 'wild').map((c) => <button key={c.code} type="button" onClick={() => putCode(c.code)}><code>{c.code}</code><span>{c.label}</span></button>)}
      </div>}
      {wildcards && <p className="document-find-note">Put a backslash before a character to find that character: \? finds a question mark.</p>}
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}
