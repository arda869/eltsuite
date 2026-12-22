import { keyLabel } from '../lib/keys';
import { ActivityRefNode, insertActivityRef, REF_TOOL_FACE } from './ActivityRef';
import { InlineMedia, newInlineMedia } from './MediaNode';
import { EditorClassContext, useEditorClass } from './context';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { commandTip } from '../lib/editorCommands';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { Toast } from '../components/Window';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dropRowField, fieldUsesRow, setRowField, useRowVersion, useToolRow } from './toolRow';
import { EditorContent, useEditor, type Editor, type EditorOptions, type JSONContent } from '@tiptap/react';
import { isSuiteScript, parseSuiteScript, toSuiteScript } from '../lib/suiteScript';
import { SUITE_TYPES, TOOL_FACE } from './TaskEditor';
import { LessonLink, LinkPop, type LinkPlace } from './LessonLink';
import { useEditorKeys } from './editorKeys';
import { resolveSuiteScriptContent } from '../lib/suiteScriptResolve';
import { suiteScriptCopyNodes } from '../lib/suiteScriptCopy';
import { auth } from '../lib/firebase';
import { openMenu } from '../components/ContextMenu';
import { SuiteScriptSourceEditor } from './SuiteScriptSourceEditor';
import { captureFieldSelection, editFieldClipboard } from '../lib/fieldClipboard';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Highlight, HighlightTool } from './Highlight';
import { TextColor, TextColorTool } from './TextColor';
import { Definition, DefinitionPop } from './Definition';
import { Ipa, newIpa, type Accent } from './Ipa';
import { Stress, newStress } from './Stress';
import { TaskRenderer } from '../components/TaskRenderer';
import { LANG_MARKS } from './langMarks';
import { ProsodyTool } from './Prosody';
import { SymNode, SymbolTool } from './Symbols';
import { useToolGate } from '../lib/toolbarPrefs';
import { ElementBar } from './ElementBar';
import { MarkClicks, useMarkPanels } from './markClicks';
import type { InstrPictures } from './instrPictures';
import { showUndo } from '../components/UndoToast';
import { useQuickUnmount } from './quickUnmount';

// The task instruction as rich text: bold, colour, highlight, a definition on a word, IPA, word stress.
// One line (Shift + Enter for a new line). The plain text is kept beside it for exports and search.
const plainDoc = (text: string): JSONContent => ({ type: 'doc', content: [text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' }] });
// Anything plain text can't keep: a mark, or a node such as IPA, word stress, a symbol or linking.
const hasRich = (doc?: JSONContent | null) => !!doc && /"marks"|"type":"(?!doc"|paragraph"|text")/.test(JSON.stringify(doc));
const instructionNodes = (nodes: JSONContent[]): JSONContent[] => {
  if (nodes.some(node => node.type !== 'paragraph' && node.type !== 'media')) throw new Error('This instruction supports text and inline audio or video. Put full activities in task content.');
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

// tools: 'marks' keeps only the text and language marks (bold, colour, highlight, IPA, word stress,
// symbols and the pronunciation marks), for short words such as a flashcard's (src/flash/CardTextInput.tsx).
// 'words' adds a definition and a link: the bar of every card field (src/communicative/CardEditor.tsx).
// 'card' adds a Picture button too, for the fields that can hold a picture.
// bar 'above' floats the bar over the field, as the cards and squares have it.
export function InstrEditor({ places = [], doc, text, classId: givenClass, lessonId: givenLesson, onChange, placeholder = 'Instruction, for example: Complete the sentences.', suiteScriptEnabled = false, suiteScriptAudience = 'private', suiteScriptLearnerSeat = 0, suiteScriptPreviewAudience = 'learner', onSuiteScriptTask, tools = 'all', label = 'Instruction', autoFocus = false, onBlur, onFocus, bar = 'below', fieldAttrs, onKey, onPicture, pictureOn = false, onPastePictures, className = '', pictures }: { /** Other tasks in the lesson, for links. */ places?: LinkPlace[]; onSuiteScriptTask?: () => void; doc?: JSONContent | null; text: string; classId?:string; lessonId?:string; onChange: (doc: JSONContent | null, text: string) => void; placeholder?: string; suiteScriptEnabled?: boolean; suiteScriptAudience?: 'private' | 'resourceHub'; suiteScriptLearnerSeat?: number; suiteScriptPreviewAudience?: 'learner' | 'teacher'; tools?: 'all' | 'marks' | 'words' | 'card'; label?: string; autoFocus?: boolean | 'all' | 'end'; onBlur?: () => void; onFocus?: () => void;
  bar?: 'below' | 'above';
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
  const pasteRef = useRef(onPastePictures);
  pasteRef.current = onPastePictures;
  const onFocusRef = useRef(onFocus);
  onFocusRef.current = onFocus;
  const sent = useRef(signature(doc, text));
  const ctx=useEditorClass();
  const [sourceMode, setSourceMode] = useState(false);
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
  const live = useRef({ givenClass, classId: ctx.classId, suiteScriptAudience });
  live.current = { givenClass, classId: ctx.classId, suiteScriptAudience };
  const [content] = useState(() => doc ?? plainDoc(text));
  const attrsKey = JSON.stringify(fieldAttrs ?? {});
  const overRef = useRef<() => void>(() => {});
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const picturesRef = useRef(pictures);
  picturesRef.current = pictures;
  // In a lesson, an element's own text and the task's instruction have no bar of their own: the lesson's
  // row of tools acts on the field while it has the cursor (src/editor/toolRow.ts).
  const rowFocusRef = useRef<() => void>(() => {});
  const extensions = useMemo(() => [
      StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false }),
      Underline,
      InlineMedia,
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
      MarkClicks,
      // The task instruction can hold a picture in its line (pasted with Ctrl+V, as in the task).
      ...(all && pictures ? [pictures.node] : []),
      Placeholder.configure({ placeholder }),
    ], [placeholder, all, pictures]);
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
      handlePaste: (_view, event) => {
        // A table took the paste already (many cells from a spreadsheet).
        if (event.defaultPrevented) return true;
        const pics = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        const take = pasteRef.current ?? (all && picturesRef.current ? ownPasteRef.current : undefined);
        if (pics.length && take) { event.preventDefault(); take(pics); return true; }
        const plain = event.clipboardData?.getData('text/plain') ?? '';
        if (!teacherRef.current || !isSuiteScript(plain)) return false;
        event.preventDefault();
        const result = parseSuiteScript(plain, SUITE_TYPES);
        if (result.errors.length) { void tell(result.errors.join('\n')); return true; }
        void (async () => {
          try {
            const { givenClass, classId: fromLesson, suiteScriptAudience } = live.current;
            const classId = givenClass || fromLesson;
            const resolved = await resolveSuiteScriptContent(instructionNodes(result.content), suiteScriptAudience === 'resourceHub' ? { mode: 'resourceHub' } : classId && !classId.startsWith('user:') ? { mode: 'class', classId } : { mode: 'private' });
            if (resolved.warnings.length) { void tell(resolved.warnings.join('\n')); return; }
            const inline = resolved.content.flatMap((node, index) => [...(index ? [{ type: 'hardBreak' }] : []), ...(node.content ?? [])]);
            inline.forEach(node => editorRef.current?.schema.nodeFromJSON(node).check());
            editorRef.current?.chain().focus().insertContent(inline).run();
          } catch (error) { void tell(`SuiteScript could not be pasted into this instruction: ${error instanceof Error ? error.message : String(error)}`); }
        })();
        return true;
      },
      // One paragraph: Enter does nothing, Shift + Enter makes a line break.
      handleKeyDown: (_view, e) => (!!editorRef.current && !!onKeyRef.current?.(e, editorRef.current)) || (e.key === 'Enter' && !e.shiftKey),
    }), [label, attrsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const editor = useEditor({
    extensions,
    content,
    autofocus: autoFocus === 'all' ? 'all' : autoFocus ? 'end' : false,
    onBlur: () => {
      onBlurRef.current?.();
      // Away from the field (to the task title, say, not to the row's own tools): the row stops acting on it.
      window.setTimeout(() => {
        const ed = editorRef.current;
        if (!ed || ed.isDestroyed || ed.isFocused || document.activeElement?.closest('.lesson-tools-row')) return;
        dropRowField(ed);
      }, 0);
    },
    onFocus: () => { onFocusRef.current?.(); rowFocusRef.current(); },
    editorProps,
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
  editorRef.current = editor;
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
      const srcs: string[] = [];
      for (const f of files) srcs.push(await pictures.upload(cls, f));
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
  const outside = signature(doc, text);
  useQuickUnmount(editor);
  useEffect(() => {
    if (!editor || editor.isDestroyed || outside === sent.current) return;
    sent.current = outside;
    const { from, to } = editor.state.selection;
    editor.commands.setContent(doc ?? plainDoc(text), false);
    if (editor.isFocused) { const end = editor.state.doc.content.size; editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) }); }
  }, [editor, outside]); // eslint-disable-line react-hooks/exhaustive-deps
  useMarkPanels(editor, setDefOpen, setLinkOpen);
  // One ref function for the field's box, so React gives it the box once (not again at every redraw).
  const setWrap = useCallback((el: HTMLDivElement | null) => { wrapRef.current = el; setWrapHost(el); }, []);
  const rowHost = useToolRow();
  const rowVersion = useRowVersion();
  const [inRow, setInRow] = useState(false);
  useLayoutEffect(() => setInRow(!!rowHost && fieldUsesRow(wrapHost)), [rowHost, wrapHost, rowVersion]);
  const withWords = all || wordTools;
  rowFocusRef.current = () => {
    if (!editor || !rowHost || !fieldUsesRow(wrapRef.current)) return;
    setRowField({
      editor,
      tools,
      definition: withWords ? () => {
        if (editor.state.selection.empty && !editor.isActive('definition')) return void tell('Select a word or phrase first, then add its definition.');
        setDefOpen(true);
      } : undefined,
      link: withWords ? () => {
        if (editor.state.selection.empty && !editor.isActive('lessonLink') && !editor.isActive('link')) return void tell('Select the words to link first.');
        setLinkOpen(true);
      } : undefined,
    });
  };
  // Focused before the row knew of it (the task's editor came after): act on it now.
  useEffect(() => { if (inRow && editor?.isFocused) rowFocusRef.current(); }, [inRow, editor]);
  useEffect(() => () => { if (editor) dropRowField(editor); }, [editor]);
  useEffect(() => {
    if (!editor) return;
    const copy = () => {
      if (!teacherRef.current || !editor.isFocused) return;
      const nodes = editor.state.selection.empty ? editor.getJSON().content ?? [] : editor.state.selection.content().content.toJSON() as JSONContent[];
      void (async () => {
        try {
          const ready = auth.currentUser ? await suiteScriptCopyNodes(nodes, auth.currentUser.uid, givenClass || ctx.classId) : nodes;
          await navigator.clipboard.writeText(toSuiteScript(ready, SUITE_TYPES));
          setCopyToast('SuiteScript copied');
        } catch (error) { void tell(error instanceof Error ? error.message : 'Your browser could not copy SuiteScript.'); }
      })();
    };
    window.addEventListener('ll:copy-suitescript', copy);
    return () => window.removeEventListener('ll:copy-suitescript', copy);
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
  const openSourceMenu = (event: React.MouseEvent) => {
    const field = (event.target as HTMLElement).closest('.instr-editor') as HTMLElement | null;
    if (!suiteScriptEnabled || !teacherRef.current || !field) return;
    const saved = captureFieldSelection(field);
    openMenu(event, [
      { label: 'Cut', icon: 'cut', hint: keyLabel('Mod+X'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'cut', saved) },
      { label: 'Copy', icon: 'copyall', hint: keyLabel('Mod+C'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'copy', saved) },
      { label: 'Paste', icon: 'paste', hint: keyLabel('Mod+V'), onClick: () => { void navigator.clipboard.readText().then(value => { field.focus(); document.execCommand('insertText', false, value); }).catch(() => void tell('Use your normal Paste shortcut here.')); } },
      { label: 'Select all', icon: 'selectAll', hint: keyLabel('Mod+A'), onClick: () => editor.chain().focus().selectAll().run() },
      // In a lesson the instruction's own bar is the lesson's row; a video in its line is added from here.
      ...(inRow && all ? ['sep' as const, { label: 'Embed a video', icon: 'video', onClick: () => editor.chain().focus().insertContent(newInlineMedia()).run() }] : []),
      'sep',
      ...(onSuiteScriptTask ? [{ label: 'Edit whole task as SuiteScript', icon: 'suiteScript', onClick: () => { setDefOpen(false); onSuiteScriptTask(); } }] : []),
      { label: onSuiteScriptTask ? 'Edit this instruction as SuiteScript' : 'Edit as SuiteScript', icon: 'suiteScript', onClick: () => { setDefOpen(false); setSourceMode(true); } },
    ]);
  };
  return (
    <EditorClassContext.Provider value={{...ctx,classId:givenClass || ctx.classId,lessonId:givenLesson || ctx.lessonId}}><div className={'instr-wrap' + (inRow ? ' in-row' : '')} ref={setWrap} onFocus={overTaskBar} onContextMenu={openSourceMenu}>
      <EditorContent editor={editor} className={'task-instr input' + (className ? ' ' + className : '')} style={sourceMode ? { display: 'none' } : undefined} />
      {!inRow && <div className={'ne-bar instr-bar' + (bar === 'above' ? ' instr-bar-above' : '')} role="toolbar" aria-label={`${label} formatting`} style={sourceMode ? { display: 'none' } : undefined}>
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
            if (editor.state.selection.empty && !editor.isActive('definition')) return void tell('Select a word or phrase first, then add its definition.');
            setDefOpen(true);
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
          label={linked ? 'Change the link' : 'Link the selected words to another task or a web page'}
          tip={commandTip('link', linked ? 'Change the link' : 'Link')}
          on={linked}
          onClick={() => {
            if (editor.state.selection.empty && !linked) return void tell('Select the words to link first.');
            setLinkOpen(true);
          }}
        >{TOOL_FACE.link}</ToolButton>}
        {all && <ToolButton label="Refer to another activity or to Learner A or B" on={editor.isActive('activityRef')} onClick={() => void insertActivityRef(editor)}>{REF_TOOL_FACE}</ToolButton>}
      </div>}
      <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
      {!sourceMode && <ElementBar editor={editor} host={wrapHost} space={givenClass || ctx.classId} />}
      {!sourceMode && <LinkPop editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} places={places} />}
      {copyToast && <Toast message={copyToast} onDismiss={() => setCopyToast('')} />}
      {sourceMode && <SuiteScriptSourceEditor
        editor={editor}
        previewLearnerSeat={suiteScriptLearnerSeat}
        previewAudience={suiteScriptPreviewAudience}
        labels={SUITE_TYPES}
        commands={[]}
        textOnly
        title="Instruction"
        previewClassId={suiteScriptAudience === 'resourceHub' ? '' : givenClass || ctx.classId}
        referenceDestination={suiteScriptAudience === 'resourceHub' ? { mode: 'resourceHub' } : givenClass || ctx.classId ? (givenClass || ctx.classId).startsWith('user:') ? { mode: 'private' } : { mode: 'class', classId: givenClass || ctx.classId } : { mode: 'private' }}
        loadSource={async () => {
          const uid = auth.currentUser?.uid;
          if (!uid) throw new Error('Sign in before editing this instruction as SuiteScript.');
          const ready = await suiteScriptCopyNodes(editor.getJSON().content ?? [], uid, givenClass || ctx.classId);
          return toSuiteScript(ready, SUITE_TYPES);
        }}
        prepareContent={async (parsed) => {
          const place = givenClass || ctx.classId;
          const resolved = await resolveSuiteScriptContent(instructionNodes(parsed), suiteScriptAudience === 'resourceHub' ? { mode: 'resourceHub' } : place && !place.startsWith('user:') ? { mode: 'class', classId: place } : { mode: 'private' });
          const inline = resolved.content.flatMap((node, index) => [...(index ? [{ type: 'hardBreak' }] : []), ...(node.content ?? [])]);
          return { content: [{ type: 'paragraph', ...(inline.length ? { content: inline } : {}) }], warnings: resolved.warnings };
        }}
        applyContent={(prepared) => { editor.commands.setContent({ type: 'doc', content: prepared }, true); }}
        onClose={() => { setSourceMode(false); window.requestAnimationFrame(() => editor.commands.focus()); }}
        onWholeTask={onSuiteScriptTask ? () => { setSourceMode(false); onSuiteScriptTask(); } : undefined}
      />}
    </div></EditorClassContext.Provider>
  );
}

// The instruction as learners (and the teaching screen) see it.
// A link to another task works here as in the task itself: give it onOpenTask (and taskState for learners).
export function InstrView({ doc, text, classId: givenClass, onOpenTask, taskState }: { doc?: JSONContent | null; text: string; classId?:string; onOpenTask?: (taskId: string) => void; taskState?: (taskId: string) => 'open' | 'locked' | 'missing' }) {
  const { classId } = useEditorClass();
  const teacher=useAuth().profile?.role === 'teacher';
  if (!doc) return text ? <p className="task-instr">{text}</p> : null;
  return (
    <div className="task-instr rich">
      <TaskRenderer content={doc} responses={{}} classId={givenClass || classId} teacher={teacher} disabled onOpenTask={onOpenTask} taskState={taskState} />
    </div>
  );
}
