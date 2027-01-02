import { keyHint } from '../lib/keys';
import { atOnce } from '../lib/atOnce';
import { ActivityRefNode } from './ActivityRef';
import { InlineMedia, newInlineMedia } from './MediaNode';
import { EditorClassContext, useEditorClass } from './context';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { greyWords } from './formatKeys';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { Toast } from '../components/Window';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLook } from '../typing/later';
import { useSmoothTyping } from '../typing/smooth';
import { dropRowField, fieldUsesRow, setRowField, useRowVersion, useToolRow } from './toolRow';
import { EditorContent, useEditor, type Editor, type EditorOptions, type JSONContent } from '@tiptap/react';
import { isOldScript, readOldScript } from '../lib/oldScript';
import { asText, pastePlain } from './plainPaste';
import { SUITE_TYPES, TOOL_FACE } from './TaskEditor';
import { LessonLink, LINK_LABEL, LinkPop, type LinkPlace } from './LessonLink';
import { useEditorKeys } from './editorKeys';
import { cursorIn } from './cursorIn';
import { keyFor } from '../lib/shortcuts';
import { NO_WORD, takeWord } from './fromWords';
import { showToast } from '../components/Window';
import { pasteThingFrom } from '../things/listen';
import { openMenu } from '../components/ContextMenu';
import { captureFieldSelection, editFieldClipboard } from '../lib/fieldClipboard';
import StarterKit from '@tiptap/starter-kit';
import { PasteAfter } from './pasteAfter';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Highlight, HighlightTool } from './Highlight';
import { TextColor, TextColorTool } from './TextColor';
import { Definition, DefinitionPop } from './Definition';
import { Ipa, newIpa, type Accent } from './Ipa';
import { Stress, newStress } from './Stress';
import { LANG_MARKS } from './langMarks';
import { ProsodyTool } from './Prosody';
import { SymNode, SymbolTool } from './Symbols';
import { useToolGate } from '../lib/toolbarPrefs';
import { ElementBar } from './ElementBar';
import { MarkClicks, useMarkPanels } from './markClicks';
import type { InstrPictures } from './instrPictures';
export { InstrView } from './InstrView';
import { spellingAt } from '../spelling/offer';
import { textAround, undoKeyOf } from './undoKey';
import { showUndo } from '../components/UndoToast';
import { useQuickUnmount } from './quickUnmount';
import { EmojiText } from '../emoji/EmojiText';
import { Predict } from '../predict/ghost';
import type { Writer } from '../predict/live';
import { saidOr } from '../lib/saidOr';

// The task instruction as rich text: bold, colour, highlight, a definition on a word, IPA, word stress.
// One line (Shift + Enter for a new line). The plain text is kept beside it for exports and search.
const plainDoc = (text: string): JSONContent => ({ type: 'doc', content: [text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' }] });
// Anything plain text can't keep: a mark, or a node such as IPA, word stress, a symbol or linking.
const hasRich = (doc?: JSONContent | null) => !!doc && /"marks"|"type":"(?!doc"|paragraph"|text")/.test(JSON.stringify(doc));
const instructionNodes = (nodes: JSONContent[]): JSONContent[] => {
  if (nodes.some(node => node.type !== 'paragraph' && node.type !== 'media')) throw new Error('You can add text, audio and video to an instruction. Add activities below it.');
  return nodes.map(node => node.type === 'media'
    ? { type: 'paragraph', content: [{ type: 'inlineMedia', attrs: node.attrs }] }
    : node);
};

// A short signature of the words and their marks, to tell a change made elsewhere (undo, another
// teacher, a pasted list) from the words this editor has just sent.
const signature = (doc?: JSONContent | null, text = '') => {
  if (!doc) return 't:' + text.replace(/\s+/g, ' ').trim();
  const walk = (n: JSONContent): unknown => [n.type, n.text ?? '', (n.marks ?? []).map((m) => [m.type, m.attrs ?? null]), n.type === 'paragraph' || n.type === 'doc' ? null : n.attrs ?? null, (n.content ?? []).map(walk)];
  return 'd:' + JSON.stringify(walk(doc));
};

// The bar over a field opens with it and stands after it in the page, so Tab went to Bold and what was typed next was
// lost. Tab passes it by; Alt + F10 goes to it, the arrows along it, and Escape back to the words.
const barStops = (bar: HTMLElement) => [...bar.querySelectorAll<HTMLElement>('button')].filter((b) => !(b as HTMLButtonElement).disabled && b.getClientRects().length > 0);
function passBar(bar: HTMLElement) {
  bar.inert = true; // only while the browser works out where Tab goes
  window.setTimeout(() => { bar.inert = false; }, 0);
}
function barKeys(e: React.KeyboardEvent<HTMLElement>, back: () => void) {
  // A list opened from the bar (colours, symbols) has its own keys.
  if (e.defaultPrevented || !e.currentTarget.contains(e.target as Node) || (e.target as HTMLElement).closest('[role="menu"], [role="dialog"], [role="listbox"]')) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return back(); }
  const way = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, stops = barStops(e.currentTarget), at = stops.indexOf(e.target as HTMLElement);
  if (!way || at < 0) return;
  e.preventDefault();
  stops[(at + way + stops.length) % stops.length].focus();
}

// tools: 'marks' keeps only the text and language marks (bold, colour, highlight, IPA, word stress,
// symbols and the pronunciation marks), for short words such as a flashcard's (src/flash/CardTextInput.tsx).
// 'words' adds a definition and a link: the bar of every card field (src/communicative/CardEditor.tsx).
// 'card' adds a Picture button too, for the fields that can hold a picture.
// bar 'above' floats the bar over the field, as the cards and squares have it.
// Leaving a field takes its bar away, and what is under it would move up from the pointer between the press and the
// release, which would then land on something else. So its bar stays until the press is over.
if (typeof window !== 'undefined') {
  let held: HTMLElement | null = null;
  const over = () => { const was = held; held = null; if (was) window.setTimeout(() => { delete was.dataset.held; }); };
  window.addEventListener('pointerdown', (e) => {
    over();
    const wrap = document.activeElement?.closest<HTMLElement>('.instr-wrap');
    if (wrap && !wrap.contains(e.target as Node)) { held = wrap; wrap.dataset.held = ''; }
  }, true);
  for (const on of ['pointerup', 'pointercancel', 'dragend'] as const) window.addEventListener(on, over, true);
  window.addEventListener('blur', over);
}

export function InstrEditor({ places = [], doc, text, latest, classId: givenClass, lessonId: givenLesson, onChange, placeholder = 'Instruction, for example: Complete the sentences.', onTasks, tools = 'all', label = 'Instruction', autoFocus = false, onBlur, onFocus, bar = 'below', fieldAttrs, onKey, onPicture, pictureOn = false, onPastePictures, className = '', pictures, ownUndo = false, predict }: { /** The teacher’s own words, with predictive typing (src/predict). null when nothing is predicted. */ predict?: () => Writer | null;  /** Words put in from outside are no step of this field's own undo. */ ownUndo?: boolean; /** Other tasks in the lesson, for links. */ places?: LinkPlace[]; /** The instruction of a lesson’s task: a whole task pasted here goes to the lesson. True when it takes it. */ onTasks?: (text: string, html: string) => boolean; doc?: JSONContent | null; text: string; classId?:string; lessonId?:string; onChange: (doc: JSONContent | null, text: string) => void; placeholder?: string; tools?: 'all' | 'marks' | 'words' | 'card'; label?: string; autoFocus?: boolean | 'all' | 'end'; onBlur?: () => void; onFocus?: () => void;
  bar?: 'below' | 'above';
  /** The words as they are now, where the page can be drawn a letter or two behind them. */
  latest?: () => { doc?: JSONContent | null; text: string } | null;
  /** More attributes for the editable field itself (a table cell's place, for example). */
  fieldAttrs?: Record<string, string>;
  /** Keys the field's owner handles first (a table moves between cells). Return true when handled. */
  onKey?: (e: KeyboardEvent, editor: Editor) => boolean;
  /** The Picture button: opens the picture window for this field. */
  onPicture?: () => void; pictureOn?: boolean;
  /** The task instruction can hold pictures: the picture node and how to save one (given by the lesson editor). */
  pictures?: InstrPictures;
  /** Pictures pasted or dropped into the field. Without it, pictures are not taken here. */
  onPastePictures?: (files: File[]) => void; className?: string }) {
  const all = tools === 'all';
  const wordTools = tools === 'words' || tools === 'card';
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  const barRef = useRef<HTMLDivElement>(null);
  const pasteRef = useRef(onPastePictures);
  pasteRef.current = onPastePictures;
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;
  const sent = useRef(signature(doc, text));
  const ctx=useEditorClass();
  const [copyToast, setCopyToast] = useState('');
  const teacherRef = useRef(false);
  teacherRef.current = useAuth().profile?.role === 'teacher';
  const editorRef = useRef<Editor | null>(null);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const [defOpen, setDefOpen] = useState(false);
  const [wrapHost, setWrapHost] = useState<HTMLDivElement | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const gate = useToolGate();
  // The editor's options stay the same object from one render to the next, so a re-render doesn't reset
  // the editor (setOptions lays the page out again, which is slow with a table full of fields).
  const live = useRef({ givenClass, classId: ctx.classId, onTasks });
  live.current = { givenClass, classId: ctx.classId, onTasks };
  const [content] = useState(() => doc ?? plainDoc(text));
  const attrsKey = JSON.stringify(fieldAttrs ?? {});
  const overRef = useRef<() => void>(() => {});
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const predictRef = useRef(predict), predicts = !!predict;
  predictRef.current = predict;
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  // In a lesson, an element's own text and the task's instruction have no bar of their own: the lesson's
  // row of tools acts on the field while it has the cursor (src/editor/toolRow.ts).
  const rowFocusRef = useRef<() => void>(() => {});
  const extensions = useMemo(() => [
      StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false }),
      Underline,
      InlineMedia,
      PasteAfter,
      Highlight,
      TextColor,
      Definition,
      Ipa,
      Stress,
      SymNode,
      ...LANG_MARKS,
      Link.configure({ openOnClick: false, autolink: true, protocols: ['https'], HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } }),
      LessonLink,
      ActivityRefNode,
      EmojiText,
      ...(predicts ? [Predict.configure({ writer: () => (teacherRef.current ? predictRef.current?.() ?? null : null) })] : []),
      MarkClicks,
      // The task instruction can hold a picture in its line (pasted with Ctrl+V, as in the task).
      ...(all && pictures ? [pictures.node] : []),
      Placeholder.configure({ placeholder: greyWords(placeholder) }),
    ], [placeholder, all, pictures, predicts]);
  const editorProps = useMemo((): EditorOptions['editorProps'] => ({
      attributes: { class: 'instr-editor', 'aria-label': label, role: 'textbox', ...JSON.parse(attrsKey) as Record<string, string> },
      // A picture copied anywhere pastes straight into the field (a card's picture), as in the task itself.
      handleDrop: (_view, event) => {
        const files = Array.from((event as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        const take = pasteRef.current ?? (all && picturesRef.current ? ownPasteRef.current : undefined);
        if (!files.length || !take) return false;
        event.preventDefault();
        take(files);
        return true;
      },
      handlePaste: (view, event) => {
        // A table took the paste already (many cells from a spreadsheet).
        if (event.defaultPrevented) return true;
        const pics = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        const take = pasteRef.current ?? (all && picturesRef.current ? ownPasteRef.current : undefined);
        if (pics.length && take) { event.preventDefault(); take(pics); return true; }
        const plain = event.clipboardData?.getData('text/plain') ?? '', html = event.clipboardData?.getData('text/html') ?? '';
        const input = (view as unknown as { input?: { shiftKey?: boolean; lastKeyCode?: number } }).input;
        // Ctrl+Shift+V pastes the text as it is.
        if (!teacherRef.current || !plain || (input?.shiftKey && input.lastKeyCode !== 45) || /data-pm-slice|data-lessonlit/.test(html)) return false;
        const space = live.current.givenClass || live.current.classId;
        if (live.current.onTasks?.(plain, html)) { event.preventDefault(); return true; }
        if (isOldScript(plain)) {
          event.preventDefault();
          void readOldScript(plain, SUITE_TYPES, space).then((content) => {
            const inline = instructionNodes(content).flatMap((node, index) => [...(index ? [{ type: 'hardBreak' }] : []), ...(node.content ?? [])]);
            inline.forEach((node) => view.state.schema.nodeFromJSON(node).check());
            editorRef.current?.chain().focus().insertContent(inline).run();
          }).catch((error) => void tell(`We couldn’t paste that here. ${saidOr(error, 'Try again.')}`));
          return true;
        }
        if (!editorRef.current || !pastePlain(editorRef.current, plain, html, { space, field: true })) return false;
        event.preventDefault();
        return true;
      },
      // One paragraph: Enter does nothing, Shift + Enter makes a line break. Tab goes on to the next field, and Alt + F10
      // to this field's own bar.
      handleKeyDown: (_view, e) => {
        if (editorRef.current && onKeyRef.current?.(e, editorRef.current)) return true;
        const what = ownUndo ? null : undoKeyOf(e), around = what && textAround<Editor>(wrapRef.current);
        if (what && around) {
          around.commands[what]();
          // The item can have gone with it: the cursor goes back to the text.
          window.setTimeout(() => { if (!around.isDestroyed && (!document.activeElement || document.activeElement === document.body)) around.view.focus(); }, 60);
          return true;
        }
        const bar = barRef.current;
        if (bar && e.key === 'F10' && e.altKey) { barStops(bar)[0]?.focus(); return true; }
        if (bar && e.key === 'Tab' && !e.shiftKey && !e.isComposing) passBar(bar);
        return e.key === 'Enter' && !e.shiftKey;
      },
    }), [label, attrsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const editor = useEditor({
    extensions,
    content,
    onBlur: () => {
      onBlurRef.current?.();
      // Away from the field (to the task title, say, not to the row's own tools): the row stops acting on it.
      window.setTimeout(() => {
        const ed = editorRef.current;
        if (!ed || ed.isDestroyed || ed.isFocused || document.activeElement?.closest('.lesson-tools-row, .tool-sheet')) return;
        dropRowField(ed);
      }, 0);
    },
    onFocus: () => { onFocusRef.current?.(); rowFocusRef.current(); },
    editorProps,
    shouldRerenderOnTransaction: false,
    onUpdate: ({ editor: e }) => {
      const json = e.getJSON();
      const plain = e.getText({ blockSeparator: ' ' }).replace(/\s+/g, ' ').trim();
      // Keep only the plain text when nothing is formatted, so ordinary instructions stay simple.
      const rich = hasRich(json) ? json : null;
      sent.current = signature(rich, plain);
      changeRef.current(rich, plain);
      // The field may have grown (a picture, a new line): its bar follows the task's bar row again.
      if (wrapRef.current?.dataset.overToolbar !== undefined) requestAnimationFrame(() => overRef.current());
    },
  });
  useLook(editor);
  useSmoothTyping(editor);
  editorRef.current = editor;
  // Ready to type in as soon as it is there: a letter typed at once goes in, and nothing chosen later can take its place.
  useLayoutEffect(() => { if (autoFocus && editor) cursorIn(editor, autoFocus === 'all' ? 'all' : 'end'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A picture pasted into the task instruction goes in its line, saved with the class's pictures as in the
  // task itself, and the toast offers it back.
  const ownPasteRef = useRef<(files: File[]) => void>();
  ownPasteRef.current = (files: File[]) => void (async () => {
    const ed = editorRef.current;
    const cls = live.current.givenClass || live.current.classId;
    const pictures = picturesRef.current;
    if (!ed || ed.isDestroyed || !pictures) return;
    if (!cls) { void tell('Save the lesson in a class before adding a picture. Your words are still here.'); return; }
    try {
      const srcs = await atOnce(files, (f) => pictures.upload(cls, f), 3);
      if (ed.isDestroyed) return;
      ed.chain().focus().insertContent(srcs.map((src) => ({ type: 'picture', attrs: { src, alt: '', size: 's' } }))).run();
      showUndo(srcs.length > 1 ? 'Pictures pasted into the instruction' : 'Picture pasted into the instruction', () => {
        if (ed.isDestroyed) return;
        const tr = ed.state.tr;
        const at: { pos: number; size: number }[] = [];
        ed.state.doc.descendants((n, pos) => { if (n.type.name === 'picture' && srcs.includes(String(n.attrs.src))) at.push({ pos, size: n.nodeSize }); });
        for (const x of at.reverse()) tr.delete(x.pos, x.pos + x.size);
        ed.view.dispatch(tr);
      });
    } catch {
      void tell('We couldn’t add that picture. Try a smaller one. Your words are still here.');
    }
  })();
  // The words changed elsewhere (undo in the task, a pasted table, another teacher): show them.
  const outside = signature(doc, text), given = { doc, text };
  useQuickUnmount(editor);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    // The page may have been drawn a letter ago: what counts is how the words are now, or it would take that letter back.
    const { doc, text } = latest?.() ?? given, now = signature(doc, text);
    if (now === sent.current) return;
    sent.current = now;
    const { from, to } = editor.state.selection;
    editor.chain().setMeta('addToHistory', !ownUndo).setContent(doc ?? plainDoc(text), false).run();
    if (editor.isFocused) { const end = editor.state.doc.content.size; editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) }); }
  }, [editor, outside]); // eslint-disable-line react-hooks/exhaustive-deps
  useMarkPanels(editor, setDefOpen, setLinkOpen);
  // One ref function for the field's box, so React gives it the box once (not again at every redraw).
  const setWrap = useCallback((el: HTMLDivElement | null) => { wrapRef.current = el; setWrapHost(el); }, []);
  const rowHost = useToolRow();
  const rowVersion = useRowVersion();
  const [inRow, setInRow] = useState(false);
  useLayoutEffect(() => setInRow(!!rowHost && fieldUsesRow(wrapHost, tools)), [rowHost, wrapHost, rowVersion, tools]);
  const withWords = all || wordTools;
  rowFocusRef.current = () => {
    if (!editor || !rowHost || !fieldUsesRow(wrapRef.current, tools)) return;
    setRowField({
      editor,
      tools,
      definition: withWords ? () => {
        if (takeWord(editor)) setDefOpen(true); else showToast(NO_WORD);
      } : undefined,
      link: withWords ? () => {
        setLinkOpen(true);
      } : undefined,
    });
  };
  // Focused before the row knew of it (the task's editor came after): act on it now.
  useEffect(() => { if (inRow && editor?.isFocused) rowFocusRef.current(); }, [inRow, editor]);
  useEffect(() => () => { if (editor) dropRowField(editor); }, [editor]);
  const copyText = useRef(() => {});
  copyText.current = () => {
    if (!editor) return;
    const nodes = editor.state.selection.empty ? editor.getJSON().content ?? [] : editor.state.selection.content().content.toJSON() as JSONContent[];
    void navigator.clipboard.writeText(asText(nodes, givenClass || ctx.classId)).then(() => setCopyToast('Copied as text.'), () => void tell('Your browser didn’t let us copy. Allow clipboard access for this site and try again.'));
  };
  useEffect(() => {
    if (!editor) return;
    const copy = () => { if (teacherRef.current && editor.isFocused) copyText.current(); };
    window.addEventListener('ll:copy-as-text', copy);
    return () => window.removeEventListener('ll:copy-as-text', copy);
  }, [editor]);
  // useEditor destroys the editor itself when the field goes (and keeps it through React’s development double mount).
  // ⌘K links the selected words, as in the task itself.
  useEditorKeys(editor, () => {
    if (!editor || (editor.state.selection.empty && !editor.isActive('lessonLink') && !editor.isActive('link'))) return false;
    setLinkOpen(true);
    return true;
  }, false);
  if (!editor) return null;
  const lastAccent = () => {
    let a: Accent | undefined;
    editor.state.doc.descendants((n) => {
      if (n.type.name === 'ipa') a = n.attrs.accent;
    });
    return a ?? 'RP';
  };
  const linked = editor.isActive('lessonLink') || editor.isActive('link');
  // In a lesson task, the instruction's bar sits in the row of the task's own formatting bar while you
  // write the instruction (that bar hides meanwhile), so the two never overlap.
  const overTaskBar = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    if (inRow) { delete wrap.dataset.overToolbar; return; }
    // A field inside the task itself (an option of a question, say) does the same with its task's bar.
    // Cards of an activity keep their bar over the card.
    const inTask = wrap.closest('.ca-editor-node, .pick-node') ? null : wrap.parentElement?.closest<HTMLElement>('.task-editor');
    const bar = inTask ? inTask.querySelector<HTMLElement>(':scope > .toolbar') : wrap.closest('.frame-head') ? wrap.closest('.frame-inner')?.querySelector<HTMLElement>('.frame-body .task-editor > .toolbar') : null;
    const box = bar?.getBoundingClientRect();
    if (!bar || !box?.height) { delete wrap.dataset.overToolbar; return; }
    const at = wrap.getBoundingClientRect();
    wrap.style.setProperty('--instr-bar-top', `${Math.round(box.top - at.top + (box.height - 36) / 2)}px`);
    if (inTask) wrap.style.setProperty('--instr-bar-left', `${Math.round(box.left - at.left + 8)}px`);
    wrap.dataset.overToolbar = '';
  };
  overRef.current = overTaskBar;
  // A picture that loads later makes the field taller too: follow the task's bar row then as well.
  useEffect(() => {
    const wrap = wrapHost;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => { if (wrap.dataset.overToolbar !== undefined) overRef.current(); });
    watch.observe(wrap);
    return () => watch.disconnect();
  }, [wrapHost]);
  // Reached with Tab, the field shows it (styles.css). A browser calls every writing field :focus-visible, clicked or not.
  const tabbedIn = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'Tab' && (e.target as HTMLElement).closest('.instr-editor')) e.currentTarget.dataset.tabbed = ''; };
  const notTabbed = (e: React.SyntheticEvent<HTMLElement>) => { delete e.currentTarget.dataset.tabbed; };
  const openFieldMenu = (event: React.MouseEvent) => {
    const field = (event.target as HTMLElement).closest('.instr-editor') as HTMLElement | null;
    if (!onTasks || !teacherRef.current || !field) return;
    const saved = captureFieldSelection(field);
    openMenu(event, [
      { label: 'Cut', icon: 'cut', hint: keyHint('Mod+X'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'cut', saved) },
      { label: 'Copy', icon: 'copyall', hint: keyHint('Mod+C'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'copy', saved) },
      { label: 'Paste', icon: 'paste', hint: keyHint('Mod+V'), onClick: () => { void pasteThingFrom(field).catch(() => false).then(async taken => { if (!taken) await navigator.clipboard.readText().then(value => { field.focus(); if (!onTasks(value, '') && !pastePlain(editor, value, '', { space: givenClass || ctx.classId, field: true })) document.execCommand('insertText', false, value); }); }).catch(() => void tell('Use your normal Paste shortcut here.')); } },
      { label: 'Select all', icon: 'selectAll', hint: keyHint('Mod+A'), onClick: () => editor.chain().focus().selectAll().run() },
      // In a lesson the instruction's own bar is the lesson's row; a video in its line is added from here.
      ...(inRow && all ? ['sep' as const, { label: 'Embed a video', icon: 'video', onClick: () => editor.chain().focus().insertContent(newInlineMedia()).run() }] : []),
      'sep',
      { label: 'Copy as text', icon: 'copyall', hint: keyHint(keyFor('copy-suite-script')), onClick: () => copyText.current() },
    ], spellingAt(event.nativeEvent));
  };
  return (
    <EditorClassContext.Provider value={{...ctx,classId:givenClass || ctx.classId,lessonId:givenLesson || ctx.lessonId}}><div className={'instr-wrap' + (inRow ? ' in-row' : '')} ref={setWrap} onFocus={overTaskBar} onKeyUp={tabbedIn} onPointerDown={notTabbed} onBlur={notTabbed} onContextMenu={openFieldMenu}>
      <EditorContent editor={editor} className={'task-instr input' + (className ? ' ' + className : '')} />
      {!inRow && <div className={'ne-bar instr-bar' + (bar === 'above' ? ' instr-bar-above' : '')} ref={barRef} data-own-escape role="toolbar" aria-label={`${label} formatting`} onKeyDown={(e) => barKeys(e, () => editor.commands.focus())}>
        <ToolButton label="Bold" tip={commandTip('bold')} on={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><Glyph icon="bold" /></ToolButton>
        <ToolButton label="Italic" tip={commandTip('italic')} on={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><Glyph icon="italic" /></ToolButton>
        <ToolButton label="Underline" tip={commandTip('underline')} on={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><Glyph icon="underline" /></ToolButton>
        <TextColorTool editor={editor} />
        <HighlightTool editor={editor} />
        {all && <ToolButton label="Embed a video" onClick={() => editor.chain().focus().insertContent(newInlineMedia()).run()}><Glyph icon="video" /></ToolButton>}
        <span className="tool-sep" aria-hidden="true" />
        {(all || wordTools) && <ToolButton
          label={editor.isActive('definition') ? 'Edit the definition' : 'Definition'}
          tip={editor.isActive('definition') ? 'Edit the definition' : 'Definition: select a word, then add its meaning'}
          on={editor.isActive('definition')}
          onClick={() => {
            if (takeWord(editor)) setDefOpen(true); else showToast(NO_WORD);
          }}
        ><Glyph icon="definition" /></ToolButton>}
        {/* Pronunciation adds both of these; on their own only where that tool is hidden. */}
        {gate('pron') === 'hide' && <>
          <ToolButton label="Phonemic symbols (IPA)" tip="Phonemic symbols (IPA), British or American" onClick={() => editor.chain().focus().insertContent(newIpa(lastAccent())).run()}><Glyph icon="ipa" /></ToolButton>
          <ToolButton label="Word stress" tip="Word stress: mark the stressed syllable" onClick={() => editor.chain().focus().insertContent(newStress('box')).run()}><Glyph icon="stress" /></ToolButton>
        </>}
        {gate('symbols') !== 'hide' && <SymbolTool editor={editor} />}
        {gate('pron') !== 'hide' && <ProsodyTool editor={editor} />}
        {tools === 'card' && onPicture && <><span className="tool-sep" aria-hidden="true" /><button type="button" className={'tool ne-pic' + (pictureOn ? ' on' : '')} data-tip="Add a picture to this card, or paste one" aria-label="Picture" aria-pressed={pictureOn} onMouseDown={(e) => e.preventDefault()} onClick={onPicture}><Glyph icon="picture" /><span>Picture</span></button></>}
        {(all || wordTools) && <span className="tool-sep" aria-hidden="true" />}
        {(all || wordTools) && <ToolButton
          label={linked ? 'Change the link' : LINK_LABEL}
          tip={commandTip('link', linked ? 'Change the link' : 'Link')}
          on={linked}
          onClick={() => {
            setLinkOpen(true);
          }}
        >{TOOL_FACE.link}</ToolButton>}
      </div>}
      <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
      <ElementBar editor={editor} host={wrapHost} space={givenClass || ctx.classId} />
      <LinkPop editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} places={places} />
      {copyToast && <Toast message={copyToast} onDismiss={() => setCopyToast('')} />}
    </div></EditorClassContext.Provider>
  );
}
