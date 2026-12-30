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
import { findInLesson, type Find, type FindTask, type Spot } from '../lib/lessonFind';
import { placeNow, pressed } from '../lib/shortcuts';
import { createPortal } from 'react-dom';
import { holdSelection } from '../editor/holdSelection';
import { PhoneSheet } from '../components/phone/PhoneSheet';
import { useBackCloses } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import { backToText, bringTo } from './SideWindow';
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

/** A lesson is searched whole: every task, with the words in its questions (lib/lessonFind.ts). */
export type LessonFind = {
  /** A new value when any of its words changed. */ version: unknown; /** The task that is open. */ open: string;
  read: () => Promise<{ list: FindTask[]; missed: boolean }>;
  /** Where a match is, in words: “Task 2, instruction”. */ place: (s: Spot) => string;
  show: (s: Spot | null) => void;
  /** Says what was done. */ replace: (f: Find, to: string, spots: Spot[], all: boolean) => Promise<string>;
  /** How many of these tasks learners have answered. */ answered: (ids: string[]) => Promise<number>;
};
export function useDocumentTools(editor: Editor | null, canFormat: boolean, canReplace: boolean, canFind: boolean, defaultFont = 'Georgia', lesson?: LessonFind) {
  const [findOpen, setFindOpen] = useState<false | 'find' | 'replace'>(false);
  const isOpen = useRef(false);
  isOpen.current = !!findOpen;
  const [format, setFormat] = useState<SavedMark[] | null>(null);
  const [notice, setNotice] = useState('');
  const whole = !!lesson;
  useEffect(() => {
    if (!editor || !canFind) return;
    const key = (e: KeyboardEvent) => {
      // Again while our box is open: the browser's own Find.
      if (!pressed(e, 'find') || isOpen.current) return;
      e.preventDefault();
      setFindOpen('find');
    };
    const doc = editor.view.dom.closest('.cd'), root = doc ?? editor.view.dom.closest(whole ? '.lesson-editor-shell' : '.task-editor');
    // In a document's own page it works with the cursor nowhere, too.
    const anywhere = (e: KeyboardEvent) => { if (doc && e.target === document.body && placeNow().includes('collab')) key(e); };
    root?.addEventListener('keydown', key as EventListener);
    window.addEventListener('keydown', anywhere);
    return () => { root?.removeEventListener('keydown', key as EventListener); window.removeEventListener('keydown', anywhere); };
  }, [editor, canFind, whole]);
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
    panel: (editor || lesson) && <>
      {findOpen && canFind && <FindReplace key={findOpen} start={findOpen} editor={editor} defaultFont={defaultFont} canReplace={canReplace} lesson={lesson} onClose={() => { setFindOpen(false); lesson?.show(null); backToText(editor); }} />}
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

const NONE: Spot[] = [];
/** The matches in the whole lesson, a moment after the last change. */
function useLessonMatches(lesson: LessonFind | null, f: Find) {
  const [got, setGot] = useState<{ spots: Spot[]; error: string; missed: boolean; busy: boolean }>({ spots: NONE, error: '', missed: false, busy: false });
  const on = !!lesson;
  useEffect(() => {
    if (!lesson || !f.query) { setGot((g) => (g.spots.length || g.error || g.busy ? { spots: NONE, error: '', missed: false, busy: false } : g)); return; }
    let gone = false;
    setGot((g) => ({ ...g, busy: true }));
    const t = window.setTimeout(() => void lesson.read().then(({ list, missed }) => { if (!gone) setGot({ spots: findInLesson(list, f), error: '', missed, busy: false }); })
      .catch((e) => { if (!gone) setGot({ spots: NONE, error: e instanceof FindError ? e.message : 'We couldn’t search the lesson. Check your connection and try again.', missed: false, busy: false }); }), 200);
    return () => { gone = true; window.clearTimeout(t); };
  }, [on, lesson?.version, f.query, f.options.matchCase, f.options.wholeWord, f.options.wildcards]); // eslint-disable-line react-hooks/exhaustive-deps
  return got;
}

function FindReplace({ editor, canReplace, onClose, defaultFont, start, lesson }: { editor: Editor | null; canReplace: boolean; onClose: () => void; defaultFont: string; start: 'find' | 'replace'; lesson?: LessonFind }) {
  // On a phone: one line on top of the keyboard, with Replace and the choices behind its arrow.
  const phone = usePhone(), [wide, setWide] = useState(start === 'replace'), [more, setMore] = useState(false);
  useBackCloses(phone, onClose);
  const [query, setQuery] = useState(() => !editor || editor.state.selection.empty ? '' : editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, ' ').slice(0, 200));
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [wildcards, setWildcards] = useState(false);
  // Only in the selection: the part chosen when the window opened, kept in step with edits.
  const [scope, setScope] = useState<{ from: number; to: number } | null>(null);
  const opened = useRef(!editor || editor.state.selection.empty ? null : { from: editor.state.selection.from, to: editor.state.selection.to });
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
    if (!editor) return;
    editor.on('transaction', update);
    return () => { editor.off('transaction', update); };
  }, [editor]);
  const filters: FormatFilter = { ...filter, font };
  // A lesson is searched whole, except where only the open task can say: its selection, its formatting and its paragraphs.
  const whole = !!lesson && !scope && !hasFilter(filters) && !/\^p/i.test(query + replacement);
  const inLesson = useLessonMatches(whole ? lesson! : null, { query, options: { matchCase, wholeWord, wildcards } });
  const [busy, setBusy] = useState(false), [answered, setAnswered] = useState(0);
  const went = useRef(false); // Enter goes to the first match before it goes on to the next
  const result = useMemo<{ matches: DocMatch[]; error: string }>(() => {
    if (!editor || whole) return { matches: [], error: '' };
    try {
      if (!query && font) return { matches: findDocumentText(editor.state.doc, '', matchCase, font, defaultFont).map((m) => ({ ...m, groups: [], text: '' })), error: '' };
      return { matches: findInDoc(editor.state.doc as never, query, { matchCase, wholeWord, wildcards, scope, format: filters, defaultFont }), error: '' };
    } catch (e) {
      return { matches: [], error: e instanceof FindError ? e.message : 'We couldn’t search for that. Try different words.' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, whole, query, matchCase, wholeWord, wildcards, scope, revision, font, filter.bold, filter.italic, filter.underline, filter.highlight, defaultFont]);
  const spots = inLesson.spots, matches: { from: number; to: number }[] = whole ? spots : result.matches, error = whole ? inLesson.error : result.error;
  const current = Math.min(active, Math.max(0, matches.length - 1));
  const select = (i: number) => {
    const match = matches[i];
    if (!match || !editor) return;
    if (!phone) return void editor.chain().setTextSelection(match).scrollIntoView().run();
    editor.commands.setTextSelection(match);
    bringTo(editor, match.from);
  };
  // The first one is in the open task when it has any. A match in another task is opened when the teacher goes to it.
  useEffect(() => { if (whole && !went.current && spots.length) setActive(Math.max(0, spots.findIndex((s) => s.taskId === lesson!.open))); }, [spots]); // eslint-disable-line react-hooks/exhaustive-deps
  const spot = whole ? spots[current] : undefined;
  useEffect(() => { if (whole) { if (spot && (went.current || spot.taskId === lesson!.open)) lesson!.show(spot); else lesson!.show(null); } else select(current); }, [matches, current]); // eslint-disable-line react-hooks/exhaustive-deps -- Selection changes do not update the document revision.
  const move = (step: number) => { if (spot && !went.current) { went.current = true; if (spot.taskId !== lesson!.open) return lesson!.show(spot); } if (matches.length) setActive((current + step + matches.length) % matches.length); };
  const replace = (all: boolean) => {
    // Checked again now: someone may have changed who can edit since the window opened.
    if (whole) {
      if (!canReplace || !spots.length || busy || !lesson) return;
      setBusy(true); setMessage('');
      went.current = !all;
      void lesson.replace({ query, options: { matchCase, wholeWord, wildcards } }, replacement, all ? spots : [spots[current]], all).then(setMessage, () => setMessage('We couldn’t replace the words just now. Check your connection and try again. Your lesson hasn’t changed.')).finally(() => setBusy(false));
      return;
    }
    if (!canReplace || !editor?.isEditable || !result.matches.length || !query) return;
    // One transaction makes Replace all one undo step and preserves surrounding nodes/marks.
    const selected = all ? result.matches : [result.matches[current]];
    const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager;
    undoManager?.stopCapturing();
    const tr = editor.state.tr;
    [...selected].reverse().forEach((m) => replaceRange(tr as never, editor.schema as never, m.from, m.to, replacementFor(replacement, m, wildcards)));
    editor.view.dispatch(tr);
    undoManager?.stopCapturing();
    setMessage(`${selected.length} ${selected.length === 1 ? 'match' : 'matches'} replaced.${all && selected.length > 1 ? ' You can undo this.' : ''}`);
  };
  const replaceFont = () => {
    if (!canReplace || !editor?.isEditable || !newFont || !matches.length) return;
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
  // Without the focus the text doesn’t show what is chosen in it: the match is marked.
  useEffect(() => (phone && editor && !whole && matches.length ? holdSelection(editor) : undefined), [phone, editor, whole, matches, current]);
  const reset = () => { setActive(0); setMessage(''); went.current = false; };
  const inTasks = useMemo(() => [...new Set(spots.map((s) => s.taskId))], [spots]);
  useEffect(() => {
    if (!whole || !canReplace || !inTasks.length) return setAnswered(0);
    let gone = false;
    void lesson!.answered(inTasks).then((n) => { if (!gone) setAnswered(n); }, () => {});
    return () => { gone = true; };
  }, [inTasks, whole, canReplace]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const status = error ? error : whole && query && !spots.length && inLesson.busy ? 'Searching…' : query || font ? matches.length ? `${current + 1} of ${matches.length} matches` : 'No matches' : 'Type the words to find';
  // One small switch in the find row: a real checkbox under a 30 px tile, named by its label.
  const toggle = (label: string, mark: ReactNode, on: boolean, set: (v: boolean) => void, off = false) => <label className="document-find-toggle" data-tip={label}>
    <input type="checkbox" aria-label={label} checked={on} disabled={off} onChange={(e) => { set(e.target.checked); reset(); }} />
    <span aria-hidden="true">{mark}</span>
  </label>;
  const formatting = <>
    <div className="document-find-format" role="group" aria-label="Only text that is">
      <span>Only text that is</span>
      {([['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underlined'], ['highlight', 'Highlighted']] as const).map(([k, label]) => <label key={k} className="document-find-chip"><input type="checkbox" checked={!!filter[k]} onChange={(e) => { setFilter((f) => ({ ...f, [k]: e.target.checked })); reset(); }} />{label}</label>)}
    </div>
    <label>Find font<NSelect aria-label="Find font" value={font} onChange={(e) => { setFont(e.target.value); setActive(0); }}><option value="">Any font</option>{PAGE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}</NSelect></label>
    <label>Change matching text to<NSelect aria-label="Replacement font" value={newFont} onChange={(e) => setNewFont(e.target.value)}><option value="">Choose a font</option>{PAGE_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}</NSelect></label>
    <button type="button" disabled={!canReplace || !newFont || !matches.length} onClick={replaceFont}>Change font for all matches</button>
  </>;
  const characters = <>
      <p className="document-find-note">Choose a character to add it at your cursor, in Find or in Replace with.{wildcards ? '' : ' Turn on Use wildcards to see the second list.'}</p>
      <div className="document-find-codes" role="group" aria-label="Special characters">
        {CODES.filter((c) => c.where !== 'wild').map((c) => <button key={c.code} type="button" onClick={() => { putCode(c.code); setMore(false); }}><code>{c.code}</code><span>{c.label}</span></button>)}
      </div>
      {wildcards && <div className="document-find-codes" role="group" aria-label="Wildcards">
        {CODES.filter((c) => c.where === 'wild').map((c) => <button key={c.code} type="button" onClick={() => { putCode(c.code); setMore(false); }}><code>{c.code}</code><span>{c.label}</span></button>)}
      </div>}
      {wildcards && <p className="document-find-note">Put a backslash before a character to find that character: \? finds a question mark.</p>}
  </>;
  if (phone) {
    const chip = (label: string, on: boolean, set: (v: boolean) => void, off = false) => <button type="button" aria-pressed={on} disabled={off} onClick={() => { set(!on); reset(); }}>{label}</button>;
    const n = matches.length;
    return createPortal(<section className="find-line" role="dialog" aria-label="Find and replace" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      {wide && <>
        <div className="find-line-chips" role="group" aria-label="Search options">
          {chip('Match case', matchCase, setMatchCase)}
          {chip('Whole words', wholeWord && !wildcards, setWholeWord, wildcards)}
          {chip('Wildcards', wildcards, setWildcards)}
          {(opened.current || scope) && chip('Only in the selection', !!scope, (v) => setScope(v ? opened.current : null))}
          <button type="button" aria-haspopup="dialog" className={formatOn || font ? 'on' : undefined} onClick={() => setMore(true)}>More…</button>
        </div>
        {canReplace ? <div className="find-line-row">
          <input ref={replaceInput} aria-label="Replace with" placeholder="Replace with" enterKeyHint="done" value={replacement} onFocus={() => (lastField.current = 'replace')} onChange={(e) => setReplacement(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); replace(false); } }} />
          <button type="button" className="find-line-act" disabled={!n || !query || busy} onClick={() => replace(false)}>Replace</button>
          <button type="button" className="find-line-act" aria-label="Replace all" disabled={!n || !query || busy} onClick={() => replace(true)}>All</button>
        </div> : <p>Switch to Editing to replace text.</p>}
        {answered > 0 && <p>{answered === 1 ? 'Learners have already answered 1 of these tasks' : `Learners have already answered ${answered} of these tasks`}. Where a right answer changes, the learners’ work is marked again.</p>}
      </>}
      {error ? <p role="alert" className="document-find-error">{error}</p> : message ? <p role="status">{message}</p> : spot ? <p>{lesson!.place(spot)}</p> : inLesson.missed && <p>We couldn’t read every task. Check your connection and search again.</p>}
      <div className="find-line-row">
        <button type="button" className="find-line-btn" aria-label="Replace and more choices" aria-expanded={wide} onClick={() => setWide(!wide)}><UiIcon name="filter" size={18} /></button>
        <span className="find-line-field">
          <input ref={input} aria-label="Find" placeholder="Find" enterKeyHint="search" value={query} aria-invalid={!!error || undefined} onFocus={() => (lastField.current = 'find')} onChange={(e) => { setQuery(e.target.value); reset(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); move(e.shiftKey ? -1 : 1); } }} />
          <span role="status">{(query || font) && !error && (whole && query && !n && inLesson.busy ? '…' : n ? `${current + 1} of ${n}` : 'None')}</span>
        </span>
        <button type="button" className="find-line-btn" aria-label="Previous match" disabled={!n} onClick={() => move(-1)}><Chevron open size={18} /></button>
        <button type="button" className="find-line-btn" aria-label="Next match" disabled={!n} onClick={() => move(1)}><Chevron size={18} /></button>
        <button type="button" className="find-line-btn" aria-label="Close find and replace" onClick={onClose}><WinCloseIcon /></button>
      </div>
      {more && <PhoneSheet title="More ways to find" className="doc-sheet find-more" onClose={() => setMore(false)}><section>
        <h3>Formatting</h3>{formatting}
        <h3>Special characters</h3>{characters}
      </section></PhoneSheet>}
    </section>, document.body);
  }
  return <section className={'document-find document-find-bar' + (lesson ? ' is-lesson' : '')} role="dialog" aria-label="Find and replace" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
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
      <div className="document-find-actions"><button type="button" disabled={!canReplace || !matches.length || !query || busy} onClick={() => replace(false)}>Replace</button><button type="button" disabled={!canReplace || !matches.length || !query || busy} onClick={() => replace(true)}>Replace all</button></div>
    </div>
    <div className="document-find-navigation">
      <span role={error ? 'alert' : 'status'} className={error ? 'document-find-error' : undefined}>{status}</span>
      {!canReplace && <span className="document-find-preview">Switch to Editing to replace text.</span>}
      {spot && <span className="document-find-preview document-find-where">{lesson!.place(spot)}: <q>{spot.before}<b>{spot.text}</b>{spot.after}</q></span>}
      {canReplace && query && matches.length > 1 && <span className="document-find-preview">Replace all changes {matches.length} matches{scope ? ' in the selection' : whole && inTasks.length > 1 ? ` in ${inTasks.length} tasks` : lesson && !whole ? ' in this task' : ''}. You can undo this.</span>}
      {answered > 0 && <span className="document-find-preview">{answered === 1 ? 'Learners have already answered 1 of these tasks' : `Learners have already answered ${answered} of these tasks`}. Where a right answer changes, the learners’ work is marked again.</span>}
      {inLesson.missed && <span className="document-find-preview">We couldn’t read every task. Check your connection and search again.</span>}
    </div>
    <details className="document-find-more" onToggle={showPart}><summary><Chevron side />Formatting options{(formatOn || font) && <span className="document-find-on">On</span>}</summary>
    {formatting}
    </details>
    <details className="document-find-more" onToggle={showPart}><summary><Chevron side />Special characters and wildcards</summary>
      {characters}
    </details>
    {message && <p role="status">{message}</p>}
  </section>;
}
