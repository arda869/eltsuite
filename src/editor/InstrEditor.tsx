import { keyLabel } from '../lib/keys';
import { ActivityRefNode, insertActivityRef, REF_TOOL_FACE } from './ActivityRef';
import { InlineMedia, newInlineMedia } from './MediaNode';
import { EditorClassContext, useEditorClass } from './context';
import { UiIcon } from '../components/UiIcon';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { Toast } from '../components/Window';
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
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
import { Highlight } from './Highlight';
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

// tools: 'marks' keeps only the text and language marks (bold, colour, highlight, IPA, word stress,
// symbols and the pronunciation marks), for short words such as a flashcard's (src/flash/CardTextInput.tsx).
export function InstrEditor({ places = [], doc, text, classId: givenClass, lessonId: givenLesson, onChange, placeholder = 'Instruction, for example: Complete the sentences.', suiteScriptEnabled = false, suiteScriptAudience = 'private', suiteScriptLearnerSeat = 0, suiteScriptPreviewAudience = 'learner', onSuiteScriptTask, tools = 'all', label = 'Instruction', autoFocus = false, onBlur }: { /** Other tasks in the lesson, for links. */ places?: LinkPlace[]; onSuiteScriptTask?: () => void; doc?: JSONContent | null; text: string; classId?:string; lessonId?:string; onChange: (doc: JSONContent | null, text: string) => void; placeholder?: string; suiteScriptEnabled?: boolean; suiteScriptAudience?: 'private' | 'resourceHub'; suiteScriptLearnerSeat?: number; suiteScriptPreviewAudience?: 'learner' | 'teacher'; tools?: 'all' | 'marks'; label?: string; autoFocus?: boolean; onBlur?: () => void }) {
  const all = tools === 'all';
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
  const editor = useEditor({
    extensions: [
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
      Placeholder.configure({ placeholder }),
    ],
    content: doc ?? plainDoc(text),
    autofocus: autoFocus ? 'end' : false,
    onBlur: () => onBlurRef.current?.(),
    editorProps: {
      attributes: { class: 'instr-editor', 'aria-label': label, role: 'textbox' },
      handlePaste: (_view, event) => {
        const plain = event.clipboardData?.getData('text/plain') ?? '';
        if (!teacherRef.current || !isSuiteScript(plain)) return false;
        event.preventDefault();
        const result = parseSuiteScript(plain, SUITE_TYPES);
        if (result.errors.length) { void tell(result.errors.join('\n')); return true; }
        void (async () => {
          try {
            const classId = givenClass || ctx.classId;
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
      handleKeyDown: (_view, e) => e.key === 'Enter' && !e.shiftKey,
    },
    onUpdate: ({ editor: e }) => {
      const json = e.getJSON();
      const plain = e.getText({ blockSeparator: ' ' }).replace(/\s+/g, ' ').trim();
      // Keep only the plain text when nothing is formatted, so ordinary instructions stay simple.
      changeRef.current(hasRich(json) ? json : null, plain);
    },
  });
  editorRef.current = editor;
  useMarkPanels(editor, setDefOpen, setLinkOpen);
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
  useEffect(() => () => editor?.destroy(), [editor]);
  // ⌘K links the selected words, as in the task itself.
  useEditorKeys(editor, () => {
    if (!editor || (editor.state.selection.empty && !editor.isActive('lessonLink') && !editor.isActive('link'))) return false;
    setLinkOpen(true);
    return true;
  }, false);
  if (!editor) return null;
  const B = (label: React.ReactNode, on: boolean, run: () => void, title: string) => (
    <button type="button" className={'ne-btn' + (on ? ' on' : '')} data-tip={title} aria-label={title} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={run}>
      {label}
    </button>
  );
  const lastAccent = () => {
    let a: Accent | undefined;
    editor.state.doc.descendants((n) => {
      if (n.type.name === 'ipa') a = n.attrs.accent;
    });
    return a ?? 'RP';
  };
  // In a lesson task, the instruction's bar sits in the row of the task's own formatting bar while you
  // write the instruction (that bar hides meanwhile), so the two never overlap.
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const overTaskBar = () => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const bar = wrap.closest('.frame-head') ? wrap.closest('.frame-inner')?.querySelector<HTMLElement>('.frame-body .task-editor > .toolbar') : null;
    const box = bar?.getBoundingClientRect();
    if (!bar || !box?.height) { delete wrap.dataset.overToolbar; return; }
    wrap.style.setProperty('--instr-bar-top', `${Math.round(box.top - wrap.getBoundingClientRect().top + (box.height - 34) / 2)}px`);
    wrap.dataset.overToolbar = '';
  };
  const openSourceMenu = (event: React.MouseEvent) => {
    const field = (event.target as HTMLElement).closest('.instr-editor') as HTMLElement | null;
    if (!suiteScriptEnabled || !teacherRef.current || !field) return;
    const saved = captureFieldSelection(field);
    openMenu(event, [
      { label: 'Cut', icon: 'cut', hint: keyLabel('Mod+X'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'cut', saved) },
      { label: 'Copy', icon: 'copyall', hint: keyLabel('Mod+C'), disabled: !saved.text, onClick: () => void editFieldClipboard(field, 'copy', saved) },
      { label: 'Paste', icon: 'paste', hint: keyLabel('Mod+V'), onClick: () => { void navigator.clipboard.readText().then(value => { field.focus(); document.execCommand('insertText', false, value); }).catch(() => void tell('Use your normal Paste shortcut here.')); } },
      { label: 'Select all', icon: 'selectAll', hint: keyLabel('Mod+A'), onClick: () => editor.chain().focus().selectAll().run() },
      'sep',
      ...(onSuiteScriptTask ? [{ label: 'Edit whole task as SuiteScript', icon: 'suiteScript', onClick: () => { setDefOpen(false); onSuiteScriptTask(); } }] : []),
      { label: onSuiteScriptTask ? 'Edit this instruction as SuiteScript' : 'Edit as SuiteScript', icon: 'suiteScript', onClick: () => { setDefOpen(false); setSourceMode(true); } },
    ]);
  };
  return (
    <EditorClassContext.Provider value={{...ctx,classId:givenClass || ctx.classId,lessonId:givenLesson || ctx.lessonId}}><div className="instr-wrap" ref={(el) => { wrapRef.current = el; if (el !== wrapHost) setWrapHost(el); }} onFocus={overTaskBar} onContextMenu={openSourceMenu}>
      <EditorContent editor={editor} className="task-instr input" style={sourceMode ? { display: 'none' } : undefined} />
      <div className="ne-bar instr-bar" role="toolbar" aria-label={`${label} formatting`} style={sourceMode ? { display: 'none' } : undefined}>
        {B('B', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'Bold')}
        {B('I', editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'Italic')}
        {B('U', editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), 'Underline')}
        <TextColorTool editor={editor} />
        {all && B(<UiIcon name="video" size={15} />, false, () => editor.chain().focus().insertContent(newInlineMedia()).run(), "Embed a video")}
        {B('▮', editor.isActive('highlight'), () => editor.chain().focus().toggleMark('highlight', { color: 'yellow' }).run(), 'Highlight')}
        <span className="ne-sep" aria-hidden="true" />
        {all && B(
          <span className="ne-def">Aa</span>,
          editor.isActive('definition'),
          () => {
            if (editor.state.selection.empty && !editor.isActive('definition')) return void tell('Select a word or phrase first, then add its definition.');
            setDefOpen(true);
          },
          editor.isActive('definition') ? 'Edit the definition' : 'Definition: select a word, then add its meaning',
        )}
        {B(<span className="ne-ipa">/ə/</span>, false, () => editor.chain().focus().insertContent(newIpa(lastAccent())).run(), 'IPA: phonemic symbols, British or American')}
        {B(<span className="ne-stress">Oo</span>, false, () => editor.chain().focus().insertContent(newStress('box')).run(), 'Word stress: mark the stressed syllable')}
        {gate('symbols') !== 'hide' && <SymbolTool editor={editor} />}
        {gate('pron') !== 'hide' && <ProsodyTool editor={editor} />}
        {all && <span className="ne-sep" aria-hidden="true" />}
        {all && B(TOOL_FACE.link, editor.isActive('lessonLink') || editor.isActive('link'), () => {
          if (editor.state.selection.empty && !editor.isActive('lessonLink') && !editor.isActive('link')) return void tell('Select the words to link first.');
          setLinkOpen(true);
        }, editor.isActive('lessonLink') || editor.isActive('link') ? 'Change the link' : 'Link the selected words to another task or a web page')}
        {all && B(REF_TOOL_FACE, editor.isActive('activityRef'), () => void insertActivityRef(editor), 'Refer to another activity or to Learner A or B')}
      </div>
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
export function InstrView({ doc, text, classId: givenClass }: { doc?: JSONContent | null; text: string; classId?:string }) {
  const { classId } = useEditorClass();
  const teacher=useAuth().profile?.role === 'teacher';
  if (!doc) return text ? <p className="task-instr">{text}</p> : null;
  return (
    <div className="task-instr rich">
      <TaskRenderer content={doc} responses={{}} classId={givenClass || classId} teacher={teacher} disabled />
    </div>
  );
}
