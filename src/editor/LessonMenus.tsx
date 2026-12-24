import { keyLabel } from '../lib/keys';
import { DocumentMenuBar, type DocumentMenuItem } from '../components/DocumentMenuBar';
import { command } from '../lib/editorCommands';
import { MODES, type LessonMode } from '../lib/lessonMode';
import { DENSITY } from '../components/DensityControl';
import type { Density } from '../lib/worksheet';
import { KIND_ICON, KIND_LABEL, type KindKey } from '../lib/itemKind';
import '../components/lessonMode.css';
import { ask, tell } from '../lib/ask';
import { documentClipboard } from '../collab/documentClipboard';
import { wordCount } from '../collab/export';
import { clearTextFormatting, textColourItems } from './formatKeys';
import { moveBlock } from './editorKeys';
import type { TaskEditorApi } from './TaskEditor';
import { boxStylesFor, type BoxStyle } from './TextBox';
import { setBoxStyle } from './ReadingPart';
import { recordInto } from './MediaNode';

// The lesson editor's menus, under the top bar as in Collab: the same menu bar (DocumentMenuBar),
// and for the text the same commands, names, icons and shortcuts (lib/editorCommands). Every row
// runs what the lesson already does somewhere else: the toolbar, the task list, the right pane. They sit
// in the top bar, under the lesson's title (TopBar's `menus`), and hold what the bar's Actions and
// ••• menu held.
export type LessonMenuContext = {
  api: TaskEditorApi | null;
  canEdit: boolean;
  isFile: boolean;
  canPrint: boolean;
  canSendPdf: boolean;
  canTryAsLearner: boolean;
  isLesson: boolean;
  // noSettings: this task has nothing in the task pane here (the Paper view, a task with nothing to check).
  view: { editing: boolean; learner: boolean; paper: boolean; taskList: boolean; settings: boolean; noSettings?: boolean; notes: boolean; plan?: boolean };
  // The lesson plan (src/lessonPlan): a view of a lesson, and its own print and download window.
  plan?: { show: (on: boolean) => void; print: () => void };
  // How closely the lesson sits, on screen and on paper (lib/density).
  density?: { value: Density; set: (d: Density) => void };
  hasTask: boolean;
  newTask: () => void;
  // What it is: one of the three lesson types or, in a class, self-practice.
  type?: { value: KindKey; inClass: boolean; set: (to: LessonMode | 'self') => void };
  worksheet: () => void;
  slides?: () => void;
  offline?: () => void;
  recap?: () => void;
  duplicateTask: () => void;
  /** Copies the lesson, or its open task, as text an AI chat can read and that pastes back. */
  copyAsText: (what: 'lesson' | 'task') => void;
  edit: () => void;
  asLearner: () => void;
  paper: (on: boolean) => void;
  toggleTaskList: () => void;
  toggleSettings: () => void;
  toggleNotes: () => void;
  find: () => void;
  replace: () => void;
  copyFormatting: () => void;
  applyFormatting: () => void;
  hasFormatting: boolean;
  specialCharacters: () => void;
  flashcards?: () => void;
  teachLive?: () => void;
  groups?: () => void;
  insights?: () => void;
  lessonWords: () => number;
  // The lesson as a whole, where it lives in a class: the same actions as its ••• menu in the class.
  rename?: () => void;
  copyLesson?: () => void;
  copyToClass?: () => void;
  share?: () => void;
  versionHistory?: () => void;
  deleteLesson?: () => void;
  deleteTask?: () => void;
  /** The last task deleted or moved, while Undo can take it back. */
  taskUndo?: { label: string; back: () => Promise<void> } | null;
  // The task's versions and who sees it (small windows, built from TaskAudience), and how learners check it
  // (the task pane's Checking).
  versions?: { id: string; label: string; on: boolean }[];
  openVersion?: (id: string) => void;
  whoSees?: () => void;
  taskVersions?: { label: string; run: () => void };
  afterCheck?: { value: 'reveal' | 'retry' | 'none'; set: (v: 'reveal' | 'retry' | 'none') => void };
  videoRoom?: () => void;
  // The class's video room isn't ready (or is paused): the note the top bar used to show.
  videoNote?: string;
  accessibility?: () => void;
  // The top bar's Actions (the AI jobs on this lesson), and a lesson file's own rows from its ••• menu.
  ai?: DocumentMenuItem[];
  teachExtra?: DocumentMenuItem[];
  formatExtra?: DocumentMenuItem[];
};

const fullScreen = () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => tell('Your browser didn’t allow full screen. Try F11.'));
};

export function LessonMenus(c: LessonMenuContext) {
  const ed = c.api?.editor ?? null;
  const write = !!ed && c.canEdit && c.view.editing;
  const noText = !write;
  const selEmpty = !ed || ed.state.selection.empty;
  const chain = () => ed!.chain().focus();
  // An online lesson isn't printed (lib/lessonMode). Rather than a greyed row, say so, and offer the
  // type that is taught on screen and printed: nothing in the lesson changes.
  const printable = (run: () => void) => () => {
    if (c.canPrint) { run(); return; }
    if (!c.canEdit || !c.type) { void tell('This is an online lesson, so it isn’t set up for paper. To print it, ask its owner to change it to face-to-face.'); return; }
    void ask('This is an online lesson, so it isn’t set up for paper. Change it to face-to-face, with devices, and print it? Every task stays as it is, you can still teach it live, and you can change it back at any time.', { ok: 'Change it and print' }).then((ok) => { if (ok) { c.type!.set('devices'); window.setTimeout(run, 300); } });
  };
  // A text box in a chosen style: added where the toolbar's Add puts one, then given the style.
  const addBox = (style: BoxStyle) => {
    if (!ed || !c.api) return;
    c.api.add('textbox');
    let at = -1;
    ed.state.doc.descendants((n, p) => { if (n.type.name === 'textBox' && p < ed.state.selection.from) at = p; });
    const n = at >= 0 ? ed.state.doc.nodeAt(at) : null;
    if (n) setBoxStyle(ed, at, style);
  };
  // The box the caret is in, or the one that is selected.
  const styleBox = (style: BoxStyle) => {
    if (!ed) return;
    const { $from, from } = ed.state.selection;
    let at = ed.state.doc.nodeAt(from)?.type.name === 'textBox' ? from : -1;
    for (let d = $from.depth; at < 0 && d > 0; d--) if ($from.node(d).type.name === 'textBox') at = $from.before(d);
    if (at >= 0) setBoxStyle(ed, at, style);
  };
  const inBox = !!ed?.isActive('textBox');
  const boxStyle = (ed?.getAttributes('textBox').style as BoxStyle | undefined) ?? 'box';
  const menus: { label: string; items: DocumentMenuItem[] }[] = [
    { label: 'File', items: [
      { label: 'New task', icon: 'add', disabled: !c.canEdit, run: c.newTask },
      ...(c.copyLesson ? [{ label: 'Make a copy of this lesson', icon: 'copy', keys: ['duplicate'], disabled: !c.canEdit, run: c.copyLesson }] : []),
      'sep',
      ...(c.rename ? [{ label: 'Rename lesson', icon: 'info', keys: ['title', 'lesson details'], disabled: !c.canEdit, run: c.rename }] : []),
      ...(c.type ? [{ label: 'Lesson type', icon: KIND_ICON[c.type.value], keys: ['lesson mode', 'kind', 'online', 'face-to-face', 'homework', 'self-practice'], disabled: !c.canEdit, items: [...MODES, ...(c.type.inClass ? ['self' as const] : [])].map((k) => ({ label: KIND_LABEL[k], icon: KIND_ICON[k], tone: k, checked: c.type!.value === k, run: () => { if (c.type!.value !== k) c.type!.set(k); } })) }] : []),
      ...(c.copyToClass ? [{ label: 'Copy to another class…', icon: 'copy', keys: ['move to another class'], run: c.copyToClass }] : []),
      ...(c.share ? [{ label: 'Share with colleagues…', icon: 'person', keys: ['share with a colleague', 'send'], run: c.share }] : []),
      'sep',
      { label: 'Download', icon: 'download', items: [
        { label: 'Worksheet as PDF or Word…', icon: 'pdf', run: c.canSendPdf ? c.worksheet : printable(c.worksheet) },
        ...(c.plan ? [{ label: 'Lesson plan as PDF or Word…', icon: 'pdf', keys: ['observation', 'procedure', 'aims'], run: c.plan.print }] : []),
        ...(c.slides ? [{ label: 'PowerPoint…', icon: 'present', keys: ['slides', 'pptx', 'presentation', 'projector'], run: c.slides }] : []),
        ...(c.offline ? [{ label: 'Offline lesson', icon: 'download', keys: ['html', 'without internet'], run: printable(c.offline) }] : []),
      ] },
      { label: 'Print', icon: 'print', items: [
        { label: 'Worksheet…', icon: 'print', keys: ['answer key', 'paper'], run: printable(c.worksheet) },
        ...(c.plan ? [{ label: 'Lesson plan…', icon: 'print', keys: ['observation', 'procedure', 'aims'], run: c.plan.print }] : []),
        ...(c.recap ? [{ label: 'Lesson recap…', icon: 'print', keys: ['one page per learner'], run: c.recap }] : []),
      ] },
      ...(c.versionHistory ? ['sep' as const, { label: 'Version history…', icon: 'history', keys: ['history', 'restore'], disabled: !c.hasTask, run: c.versionHistory }] : []),
      ...(c.deleteLesson ? ['sep' as const, { label: 'Delete lesson…', icon: 'trash', danger: true, disabled: !c.canEdit, run: c.deleteLesson }] : []),
    ] },
    { label: 'Edit', items: [
      command('undo', () => { chain().undo().run(); }, { disabled: noText || !ed!.can().undo() }),
      ...(c.taskUndo ? [{ label: c.taskUndo.label, icon: 'undo', keys: ['undo delete', 'undo move', 'restore', 'deleted task'], disabled: !c.canEdit, run: () => void c.taskUndo!.back() }] : []),
      command('redo', () => { chain().redo().run(); }, { disabled: noText || !ed!.can().redo() }),
      'sep',
      command('cut', () => void documentClipboard(ed!, 'cut'), { disabled: noText || selEmpty }),
      command('copy', () => void documentClipboard(ed!, 'copy'), { disabled: !ed || selEmpty }),
      command('paste', () => void documentClipboard(ed!, 'paste'), { disabled: noText }),
      command('pastePlain', () => void documentClipboard(ed!, 'plain'), { disabled: noText }),
      command('selectAll', () => { chain().selectAll().run(); }, { disabled: !ed }),
      'sep',
      command('find', c.find, { disabled: !ed }),
      command('replace', c.replace, { disabled: noText }),
      'sep',
      command('moveUp', () => { ed!.commands.focus(); moveBlock(ed!, -1); }, { disabled: noText }),
      command('moveDown', () => { ed!.commands.focus(); moveBlock(ed!, 1); }, { disabled: noText }),
      { label: 'Duplicate task…', icon: 'copy', keys: ['copy to another lesson'], disabled: !c.canEdit || !c.hasTask, run: c.duplicateTask },
      ...(c.deleteTask ? [{ label: 'Delete task…', icon: 'trash', danger: true, disabled: !c.canEdit || !c.hasTask, run: c.deleteTask }] : []),
      'sep',
      { label: 'Copy as text', icon: 'copy', keys: ['copy for ai', 'plain text', 'brackets', 'suitescript', 'export as text'], disabled: !c.canEdit, items: [
        { label: 'Copy this task as text', icon: 'copy', disabled: !c.hasTask, run: () => c.copyAsText('task') },
        { label: 'Copy the lesson as text', icon: 'copy', run: () => c.copyAsText('lesson') },
        { ...command('copyAsText', () => { ed?.commands.focus(); window.dispatchEvent(new Event('ll:copy-as-text')); }, { disabled: !ed || selEmpty }), label: 'Copy the selection as text' },
      ] },
    ] },
    { label: 'View', items: [
      { label: 'Editing', checked: c.view.editing && !c.view.learner, run: c.edit },
      ...(c.canTryAsLearner ? [{ label: 'As a learner', checked: c.view.learner, hint: keyLabel('Mod+Shift+P'), keys: ['preview'], run: c.asLearner }] : []),
      // Any lesson can be looked at on paper, online or face-to-face: it only changes what you see.
      { label: 'Paper view', checked: c.view.paper, hint: keyLabel('Mod+Alt+P'), keys: ['on paper', 'worksheet', 'print preview', 'pages'], run: () => c.paper(!c.view.paper) },
      ...(c.plan ? [{ label: 'Lesson plan', checked: !!c.view.plan, keys: ['aims', 'stages', 'procedure', 'observation', 'language analysis', 'timing'], run: () => c.plan!.show(!c.view.plan) }] : []),
      ...(c.density ? ['sep' as const, { label: 'Density', icon: 'lineSpacing', items: DENSITY.map(({ v, label, what }) => ({ label, note: what, checked: c.density!.value === v, keys: ['density', 'spacing', 'closer together', 'compact'], disabled: !c.canEdit, run: () => { if (c.density!.value !== v) c.density!.set(v); } })) }] : []),
      ...(c.versions && c.versions.length > 1 && c.openVersion ? ['sep' as const, { label: 'Learner versions', icon: 'group', items: c.versions.map((v) => ({ label: v.label, checked: v.on, run: () => c.openVersion!(v.id) })) }] : []),
      'sep',
      { label: 'Task list', checked: c.view.taskList, run: c.toggleTaskList },
      { label: 'Task settings', checked: c.view.settings, disabled: c.view.noSettings, run: c.toggleSettings },
      { label: 'Teacher’s notes', checked: c.view.notes, keys: ['notes'], run: c.toggleNotes },
      'sep',
      command('fullscreen', fullScreen),
    ] },
    { label: 'Insert', items: [
      command('elements', () => c.api?.gallery(), { disabled: noText }),
      'sep',
      { label: 'Text box', icon: 'reading', disabled: noText, items: boxStylesFor().map((b) => ({ label: b.label, keys: ['text box', 'reading text'], run: () => addBox(b.key) })) },
      command('picture', () => c.api?.add('image'), { disabled: noText }),
      { label: 'Sound or video…', icon: 'sound', disabled: noText, run: () => c.api?.add('media') },
      { label: 'Record your voice…', icon: 'mic', keys: ['recording', 'microphone'], disabled: noText, run: () => { c.api?.add('media'); recordInto(ed!); } },
      command('table', () => c.api?.add('table'), { disabled: noText }),
      'sep',
      command('link', () => c.api?.link(), { disabled: noText }),
      { label: 'Definition…', icon: 'definition', disabled: noText, run: () => c.api?.definition() },
      { label: 'Icon…', icon: 'emoji', keys: ['emoji'], disabled: noText, run: () => c.api?.tool('Add an icon') },
      command('special', c.specialCharacters, { disabled: noText }),
      'sep',
      command('pageBreak', () => c.api?.add('pagebreak'), { disabled: noText }),
      { label: 'Next column', icon: 'columns', disabled: noText, run: () => c.api?.add('column') },
    ] },
    { label: 'Format', items: [
      { label: 'Text', icon: 'text', disabled: noText, items: [
        command('bold', () => { chain().toggleBold().run(); }),
        command('italic', () => { chain().toggleItalic().run(); }),
        command('underline', () => { chain().toggleUnderline().run(); }),
        command('strike', () => { chain().toggleStrike().run(); }),
        'sep',
        command('highlight', () => { if (ed!.isActive('highlight')) chain().unsetMark('highlight').run(); else chain().setMark('highlight', { color: 'yellow' }).run(); }),
        ...(ed ? [{ label: 'Text colour', icon: 'textColour', items: textColourItems(ed) }] : []),
      ] },
      { label: 'Paragraph styles', icon: 'styles', disabled: noText, items: [
        command('normalText', () => { chain().setParagraph().run(); }, { checked: !!ed?.isActive('paragraph') }),
        command('heading3', () => { chain().toggleHeading({ level: 3 }).run(); }, { label: 'Heading', checked: !!ed?.isActive('heading') }),
      ] },
      { label: 'Bullets and numbering', icon: 'bulletList', disabled: noText, items: [
        command('bulletList', () => { chain().toggleBulletList().run(); }),
        command('numberedList', () => { chain().toggleOrderedList().run(); }),
      ] },
      { label: 'Text box style', icon: 'box', keys: ['reading text', 'email', 'web page'], disabled: noText || !inBox, items: boxStylesFor(inBox ? boxStyle : undefined).map((b) => ({ label: b.label, checked: inBox && boxStyle === b.key, run: () => styleBox(b.key) })) },
      'sep',
      command('copyFormat', c.copyFormatting, { disabled: noText }),
      command('applyFormat', c.applyFormatting, { disabled: noText || !c.hasFormatting }),
      command('clearFormat', () => { clearTextFormatting(ed!); }, { disabled: noText }),
      ...(c.formatExtra?.length ? ['sep' as const, ...c.formatExtra] : []),
    ] },
    { label: 'Language', items: [
      { label: 'Phonemic symbols (IPA)', icon: 'ipa', disabled: noText, run: () => c.api?.add('ipa') },
      { label: 'Word stress', icon: 'stress', disabled: noText, run: () => c.api?.add('stress') },
      { label: 'Pronunciation marks…', icon: 'ipa', keys: ['intonation', 'linking', 'sounds'], disabled: noText, run: () => c.api?.tool('Pronunciation') },
      { label: 'Symbols and grammar labels…', icon: 'labels', disabled: noText, run: () => c.api?.tool('Grammar') },
      { label: 'Definition…', icon: 'definition', disabled: noText, run: () => c.api?.definition() },
      ...(c.flashcards ? ['sep' as const, { label: 'Make flashcards from this lesson…', icon: 'copy', keys: ['word bank', 'glossary'], run: c.flashcards }] : []),
    ] },
    ...(c.teachLive || c.groups || c.teachExtra?.length || c.whoSees || c.taskVersions || c.afterCheck ? [{ label: 'Teach', items: [
      ...(c.teachLive ? [{ label: 'Teach live', icon: 'play', run: c.teachLive }] : []),
      ...(c.teachExtra ?? []),
      ...(c.videoRoom ? [{ label: 'Open the video room', icon: 'video', keys: ['call', 'video'], run: c.videoRoom }] : []),
      ...(c.videoNote ? [{ label: c.videoNote, icon: 'video', keys: ['call', 'video room'], disabled: true, run: () => {} }] : []),
      ...(c.groups ? [{ label: 'Groups…', icon: 'group', keys: ['groupings'], run: c.groups }] : []),
      'sep',
      ...(c.whoSees ? [{ label: 'Who sees this…', icon: 'person', keys: ['audience', 'only some learners', 'groups', 'hide from'], disabled: !c.canEdit || !c.hasTask, run: c.whoSees }] : []),
      ...(c.taskVersions ? [{ label: c.taskVersions.label, icon: 'copy', keys: ['make version b', 'learner a', 'learner b', 'learner versions', 'level versions', 'give out versions', 'role cards'], disabled: !c.canEdit || !c.hasTask, run: c.taskVersions.run }] : []),
      ...(c.afterCheck ? ['sep' as const, { label: 'After checking', icon: 'answers', keys: ['show answers', 'try again'], disabled: !c.canEdit || !c.hasTask, items: ([['reveal', 'Show answers'], ['retry', 'Try again'], ['none', 'No checking']] as const).map(([k, label]) => ({ label, checked: c.afterCheck!.value === k, run: () => c.afterCheck!.set(k) })) }] : []),
    ] as DocumentMenuItem[] }] : []),
    { label: 'Tools', items: [
      ...(c.ai?.length ? [...c.ai, 'sep' as const] : []),
      ...(c.accessibility ? [{ label: 'Check accessibility…', icon: 'accessibility', keys: ['alternative text', 'alt text', 'contrast', 'headings', 'screen reader'], disabled: !ed, run: c.accessibility }, 'sep' as const] : []),
      { label: 'Word count', icon: 'wordCount', run: () => void tell(`This task: ${ed ? wordCount(ed.getJSON()) : 0} words. The whole lesson: about ${c.lessonWords()} words.`) },
      ...(c.insights ? ['sep' as const, { label: 'How learners are doing…', icon: 'answers', keys: ['learner answers', 'insights'], run: c.insights }] : []),
    ] },
  ];
  return <DocumentMenuBar className="lesson-menubar" label="Lesson menus" editor={ed} menus={menus} help={['sep', command('help', () => window.dispatchEvent(new Event('elt-open-help')))]} />;
}
