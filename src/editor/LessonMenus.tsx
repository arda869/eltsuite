import { plural } from '../lib/count';
import { useEffect, useState } from 'react';
import { tr } from '../lib/terms';
import { DocumentMenuBar, type DocumentMenuItem } from '../components/DocumentMenuBar';
import { command } from '../lib/editorCommands';
import { MODES, type LessonMode } from '../lib/lessonMode';
import { DENSITY } from '../components/DensityControl';
import type { Density } from '../lib/worksheet';
import { KIND_ICON, KIND_LABEL, type KindKey } from '../lib/itemKind';
import '../components/lessonMode.css';
import { tell } from '../lib/ask';
import { documentClipboard } from '../collab/documentClipboard';
import { wordCount } from '../collab/documentStats';
import { clearTextFormatting, textColourItems } from './formatKeys';
import { moveBlock } from './editorKeys';
import type { TaskEditorApi } from './TaskEditor';
import { boxStylesFor, type BoxStyle } from './TextBox';
import { setBoxStyle } from './ReadingPart';
import { askForMedia } from './MediaNode';
import { canDefine } from './fromWords';

// The lesson editor's menus, under the top bar as in Collab: the same menu bar (DocumentMenuBar),
// and for the text the same commands, names, icons and shortcuts (lib/editorCommands). Every row
// runs what the lesson already does somewhere else: the toolbar, the task list, the right pane. They sit
// in the top bar, under the lesson's title (TopBar's `menus`), and hold what the bar's Actions and
// ••• menu held.
/** Other words for Check this lesson, in the menus' own search and in Search. */
export const CHECK_KEYS = ['ready', 'empty tasks', 'missing answers', 'broken sound', 'problems', 'mistakes'];
export type LessonMenuContext = {
  api: TaskEditorApi | null;
  /** On a phone: one button for all the menus, with these rows over them. */ oneButton?: boolean; first?: DocumentMenuItem[];
  canEdit: boolean;
  isFile: boolean;
  canTryAsLearner: boolean;
  isLesson: boolean;
  // noSettings: there is no task pane here (a section heading, the lesson plan).
  view: { editing: boolean; learner: boolean; paper: boolean; taskList: boolean; settings: boolean; noSettings?: boolean; notes: boolean; plan?: boolean };
  // The lesson plan (src/lessonPlan): a view of a lesson, and its own print and download window.
  plan?: { show: (on: boolean) => void; print: () => void };
  // How closely the lesson sits, on screen and on paper (lib/density).
  density?: { value: Density; set: (d: Density) => void };
  hasTask: boolean;
  newTask: () => void;
  // What it is: one of the three lesson types or, in a class, self-practice.
  type?: { value: KindKey; inClass: boolean; set: (to: LessonMode | 'self') => void };
  worksheet?: () => void;
  slides?: () => void;
  offline?: () => void;
  recap?: () => void;
  duplicateTask: () => void;
  /** Copies the lesson, or its open task, as text an AI chat can read and that pastes back. */
  copyAsText: (what: 'lesson' | 'task') => void;
  copyTask?: () => void;
  edit: () => void;
  asLearner: () => void;
  paper: (on: boolean) => void;
  toggleTaskList?: () => void;
  toggleSettings: () => void;
  toggleNotes: () => void;
  find: () => void;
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
  /** The address learners open the lesson at (lib/shareLink.ts). */
  learnersLink?: { label: string; icon: string; hint?: string; disabled?: boolean; onClick: () => void };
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
  /** Everything in the lesson that isn’t ready. */ check?: () => void;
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
  // On a phone the rows are made before the menu opens, so they follow what is chosen in the text.
  const [, follow] = useState(0);
  useEffect(() => {
    if (!c.oneButton || !ed) return;
    let next = 0;
    const later = () => { cancelAnimationFrame(next); next = requestAnimationFrame(() => follow((n) => n + 1)); };
    ed.on('selectionUpdate', later);
    return () => { cancelAnimationFrame(next); ed.off('selectionUpdate', later); };
  }, [ed, c.oneButton]);
  const write = !!ed && c.canEdit && c.view.editing;
  const noText = !write;
  const selEmpty = !ed || ed.state.selection.empty;
  const chain = () => ed!.chain().focus();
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
      ...(c.share ? [{ label: 'Share…', icon: 'person', keys: ['share with a colleague', 'send'], run: c.share }] : []),
      ...(c.learnersLink ? [{ label: c.learnersLink.label, icon: c.learnersLink.icon, hint: c.learnersLink.hint, keys: ['address'], disabled: c.learnersLink.disabled, run: c.learnersLink.onClick }] : []),
      'sep',
      // One row for each thing: the worksheet's and the plan's windows print them and make a PDF or a Word file.
      ...(c.slides || c.offline ? [{ label: 'Download', icon: 'download', items: [
        ...(c.slides ? [{ label: 'PowerPoint…', icon: 'present', keys: ['slides', 'pptx', 'presentation', 'projector'], run: c.slides }] : []),
        ...(c.offline ? [{ label: 'Offline lesson', icon: 'download', keys: ['html', 'without internet'], run: c.offline }] : []),
      ] }] : []),
      ...(c.worksheet || c.plan || c.recap ? [{ label: 'Print', icon: 'print', items: [
        ...(c.worksheet ? [{ label: 'Worksheet…', icon: 'print', note: 'Print, PDF or Word', keys: ['answer key', 'paper', 'download', 'pdf', 'word'], run: c.worksheet }] : []),
        ...(c.plan ? [{ label: 'Lesson plan…', icon: 'print', note: 'Print, PDF or Word', keys: ['observation', 'procedure', 'aims', 'download', 'pdf', 'word'], run: c.plan.print }] : []),
        ...(c.recap ? [{ label: 'Lesson recap…', icon: 'print', keys: ['one page per learner'], run: c.recap }] : []),
      ] }] : []),
      ...(c.versionHistory ? ['sep' as const, { label: 'Earlier versions of this task…', icon: 'history', keys: ['version history', 'restore'], disabled: !c.hasTask, run: c.versionHistory }] : []),
      ...(c.deleteLesson ? ['sep' as const, { label: 'Delete lesson', icon: 'trash', danger: true, disabled: !c.canEdit, run: c.deleteLesson }] : []),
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
      // One window finds and replaces. Ctrl+H still opens it on Replace.
      command('find', c.find, { label: 'Find…', disabled: !ed }),
      'sep',
      command('moveUp', () => { ed!.commands.focus(); moveBlock(ed!, -1); }, { disabled: noText }),
      command('moveDown', () => { ed!.commands.focus(); moveBlock(ed!, 1); }, { disabled: noText }),
      { label: 'Duplicate task', icon: 'copy', keys: ['copy'], disabled: !c.canEdit || !c.hasTask, run: c.duplicateTask },
      ...(c.copyTask ? [{ label: 'Copy to another lesson…', icon: 'copy', keys: ['copy to another class', 'duplicate'], disabled: !c.canEdit || !c.hasTask, run: c.copyTask }] : []),
      ...(c.deleteTask ? [{ label: 'Delete task', icon: 'trash', danger: true, disabled: !c.canEdit || !c.hasTask, run: c.deleteTask }] : []),
      'sep',
      { label: 'Copy as text', icon: 'copy', keys: ['copy for ai', 'plain text', 'brackets', 'suitescript', 'export as text'], disabled: !c.canEdit, items: [
        { label: 'Copy this task as text', icon: 'copy', disabled: !c.hasTask, run: () => c.copyAsText('task') },
        { label: 'Copy the lesson as text', icon: 'copy', run: () => c.copyAsText('lesson') },
        { ...command('copyAsText', () => { ed?.commands.focus(); window.dispatchEvent(new Event('ll:copy-as-text')); }, { disabled: !ed || selEmpty }), label: 'Copy the selection as text' },
      ] },
    ] },
    { label: 'View', items: [
      ...(c.oneButton && c.view.editing ? [] : [{ label: 'Editing', checked: c.view.editing && !c.view.learner, run: c.edit }]),
      ...(c.canTryAsLearner ? [{ label: tr('As a learner'), checked: c.view.learner, keys: ['preview'], run: c.asLearner }] : []),
      // Any lesson can be looked at on paper, online or face-to-face: it only changes what you see.
      ...(c.worksheet ? [{ label: 'Paper view', checked: c.view.paper, keys: ['on paper', 'worksheet', 'print preview', 'pages'], run: () => c.paper(!c.view.paper) }] : []),
      ...(c.plan ? [{ label: 'Lesson plan', checked: !!c.view.plan, keys: ['aims', 'stages', 'procedure', 'observation', 'language analysis', 'timing'], run: () => c.plan!.show(!c.view.plan) }] : []),
      ...(c.density ? ['sep' as const, { label: 'Density', icon: 'lineSpacing', items: DENSITY.map(({ v, label, what }) => ({ label, note: what, checked: c.density!.value === v, keys: ['density', 'spacing', 'closer together', 'compact'], disabled: !c.canEdit, run: () => { if (c.density!.value !== v) c.density!.set(v); } })) }] : []),
      ...(c.versions && c.versions.length > 1 && c.openVersion ? ['sep' as const, { label: 'Learner versions', icon: 'group', items: c.versions.map((v) => ({ label: v.label, checked: v.on, run: () => c.openVersion!(v.id) })) }] : []),
      // On a phone these are over the menus, and the page fills the screen already.
      ...(c.oneButton ? [] : ['sep' as const,
      ...(c.toggleTaskList ? [{ label: 'Task list', checked: c.view.taskList, run: c.toggleTaskList }] : []),
      { label: 'Task settings', checked: c.view.settings, disabled: c.view.noSettings, run: c.toggleSettings },
      { label: 'Teacher’s notes', checked: c.view.notes, keys: ['notes'], run: c.toggleNotes },
      'sep' as const,
      command('fullscreen', fullScreen)]),
    ] },
    { label: 'Insert', items: [
      command('elements', () => c.api?.gallery(), { disabled: noText }),
      'sep',
      { label: 'Text box', icon: 'reading', disabled: noText, items: boxStylesFor().map((b) => ({ label: b.label, keys: ['text box', 'reading text'], run: () => addBox(b.key) })) },
      command('picture', () => c.api?.add('image'), { disabled: noText }),
      { label: 'Sound or video…', icon: 'sound', disabled: noText, run: () => c.api?.add('media') },
      { label: 'Record your voice…', icon: 'mic', keys: ['recording', 'microphone'], disabled: noText, run: () => { if (!askForMedia(ed!, 'record')) c.api?.add('media'); } },
      command('table', () => c.api?.add('table'), { disabled: noText }),
      'sep',
      command('link', () => c.api?.link(), { disabled: noText }),
      { label: 'Definition…', icon: 'definition', disabled: noText || !canDefine(ed!), note: write && !canDefine(ed!) ? 'Select a word first' : undefined, run: () => c.api?.definition() },
      { label: 'Emoji…', icon: 'emoji', keys: ['emoji'], disabled: noText, run: () => c.api?.tool('Emoji') },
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
      ...(c.afterCheck ? ['sep' as const, { label: 'After checking', icon: 'tryAgain', keys: ['show answers', 'try again'], disabled: !c.canEdit || !c.hasTask, items: ([['reveal', 'Show answers'], ['retry', 'Try again'], ['none', 'No checking']] as const).map(([k, label]) => ({ label, checked: c.afterCheck!.value === k, run: () => c.afterCheck!.set(k) })) }] : []),
    ] as DocumentMenuItem[] }] : []),
    { label: 'Tools', items: [
      ...(c.ai?.length ? [...c.ai, 'sep' as const] : []),
      ...(c.check ? [{ label: 'Check this lesson…', icon: 'check', keys: CHECK_KEYS, run: c.check }] : []),
      ...(c.accessibility ? [{ label: 'Check accessibility…', icon: 'accessibility', keys: ['alternative text', 'alt text', 'contrast', 'headings', 'screen reader'], disabled: !ed, run: c.accessibility }, 'sep' as const] : []),
      { label: 'Word count', icon: 'wordCount', run: () => void tell(`This task: ${plural(ed ? wordCount(ed.getJSON()) : 0, 'word')}. The whole lesson: about ${plural(c.lessonWords(), 'word')}.`) },
      ...(c.insights ? ['sep' as const, { label: 'How learners are doing…', icon: 'poll', keys: ['learner answers', 'insights'], run: c.insights }] : []),
    ] },
  ];
  return <DocumentMenuBar className="lesson-menubar" label="Lesson menus" editor={ed} menus={menus} oneButton={c.oneButton} first={c.first} />;
}
