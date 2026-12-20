import { DocumentMenuBar, type DocumentMenuItem } from '../components/DocumentMenuBar';
import { command } from '../lib/editorCommands';
import { MODE_LABEL, type LessonMode } from '../lib/lessonMode';
import { tell } from '../lib/ask';
import { documentClipboard } from '../collab/documentClipboard';
import { wordCount } from '../collab/export';
import { clearTextFormatting, textColourItems } from './formatKeys';
import { moveBlock } from './editorKeys';
import { insertActivityRef } from './ActivityRef';
import type { TaskEditorApi } from './TaskEditor';

// The lesson editor's menus, under the top bar as in Collab: the same menu bar (DocumentMenuBar),
// and for the text the same commands, names, icons and shortcuts (lib/editorCommands). Every row
// runs what the lesson already does somewhere else: the toolbar, the task list, the bar's ••• menu.
export type LessonMenuContext = {
  api: TaskEditorApi | null;
  canEdit: boolean;
  isFile: boolean;
  lessonMode: LessonMode | null;
  canPrint: boolean;
  canTryAsLearner: boolean;
  isLesson: boolean;
  view: { editing: boolean; learner: boolean; paper: boolean; taskList: boolean; settings: boolean; notes: boolean };
  hasTask: boolean;
  newTask: () => void;
  switchMode?: (to: LessonMode) => void;
  worksheet: () => void;
  offline?: () => void;
  recap?: () => void;
  duplicateTask: () => void;
  suiteScriptLesson: () => void;
  suiteScriptTask: () => void;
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
  differentiate?: () => void;
  insights?: () => void;
  lessonWords: () => number;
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
  const menus: { label: string; items: DocumentMenuItem[] }[] = [
    { label: 'File', items: [
      { label: 'New task', icon: 'add', disabled: !c.canEdit, run: c.newTask },
      ...(c.lessonMode && c.switchMode ? ['sep' as const, { label: 'Lesson mode', icon: 'paper', disabled: !c.canEdit, items: (['online', 'f2f'] as const).map((m) => ({ label: MODE_LABEL[m], checked: c.lessonMode === m, run: () => c.switchMode!(m) })) }] : []),
      'sep',
      { label: 'Download', icon: 'download', disabled: !c.canPrint, items: [
        { label: 'Worksheet as PDF or Word…', icon: 'pdf', run: c.worksheet },
        ...(c.offline ? [{ label: 'Offline lesson', icon: 'download', keys: ['html', 'without internet'], run: c.offline }] : []),
      ] },
      { label: 'Print', icon: 'print', disabled: !c.canPrint, items: [
        { label: 'Worksheet…', icon: 'print', keys: ['answer key', 'paper'], run: c.worksheet },
        ...(c.recap ? [{ label: 'Lesson recap…', icon: 'print', keys: ['one page per learner'], run: c.recap }] : []),
      ] },
    ] },
    { label: 'Edit', items: [
      command('undo', () => { chain().undo().run(); }, { disabled: noText || !ed!.can().undo() }),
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
      'sep',
      { label: 'SuiteScript', icon: 'code', disabled: !c.canEdit, items: [
        { label: 'Edit the lesson as SuiteScript', icon: 'code', run: c.suiteScriptLesson },
        { label: 'Edit this task as SuiteScript', icon: 'code', disabled: !c.hasTask, run: c.suiteScriptTask },
        command('copySuiteScript', () => { ed?.commands.focus(); window.dispatchEvent(new Event('ll:copy-suitescript')); }, { disabled: !ed }),
      ] },
    ] },
    { label: 'View', items: [
      { label: 'Editing', checked: c.view.editing && !c.view.learner, run: c.edit },
      ...(c.canTryAsLearner ? [{ label: 'As a learner', checked: c.view.learner, run: c.asLearner }] : []),
      ...(c.canPrint ? [{ label: 'On paper', checked: c.view.paper, disabled: c.view.learner, run: () => c.paper(!c.view.paper) }] : []),
      'sep',
      { label: 'Task list', checked: c.view.taskList, run: c.toggleTaskList },
      { label: 'Task settings', checked: c.view.settings, run: c.toggleSettings },
      { label: 'Notes', checked: c.view.notes, keys: ['teacher’s notes'], run: c.toggleNotes },
      'sep',
      command('fullscreen', fullScreen),
    ] },
    { label: 'Insert', items: [
      command('elements', () => c.api?.gallery(), { disabled: noText }),
      'sep',
      { label: 'Question…', icon: 'questions', keys: ['gap', 'choice', 'matching', 'true or false'], disabled: noText, run: () => c.api?.gallery('questions') },
      { label: 'Text box', icon: 'box', disabled: noText, run: () => c.api?.add('textbox') },
      command('picture', () => c.api?.add('image'), { disabled: noText }),
      { label: 'Sound or video…', icon: 'sound', disabled: noText, run: () => c.api?.add('media') },
      command('table', () => c.api?.add('table'), { disabled: noText }),
      'sep',
      command('link', () => c.api?.link(), { disabled: noText }),
      { label: 'Reference to another task', icon: 'refTask', keys: ['refer', 'learner a', 'learner b'], disabled: noText, run: () => void insertActivityRef(ed!) },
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
      'sep',
      command('copyFormat', c.copyFormatting, { disabled: noText }),
      command('applyFormat', c.applyFormatting, { disabled: noText || !c.hasFormatting }),
      command('clearFormat', () => { clearTextFormatting(ed!); }, { disabled: noText }),
    ] },
    { label: 'Language', items: [
      { label: 'Phonemic symbols (IPA)', icon: 'ipa', disabled: noText, run: () => c.api?.add('ipa') },
      { label: 'Word stress', icon: 'stress', disabled: noText, run: () => c.api?.add('stress') },
      { label: 'Pronunciation marks…', icon: 'ipa', keys: ['intonation', 'linking', 'sounds'], disabled: noText, run: () => c.api?.tool('Pronunciation') },
      { label: 'Symbols and grammar labels…', icon: 'labels', disabled: noText, run: () => c.api?.tool('Symbols and grammar labels') },
      { label: 'Definition…', icon: 'definition', disabled: noText, run: () => c.api?.definition() },
      ...(c.flashcards ? ['sep' as const, { label: 'Make flashcards from this lesson…', icon: 'copy', keys: ['word bank', 'glossary'], run: c.flashcards }] : []),
    ] },
    ...(c.teachLive || c.groups || c.differentiate ? [{ label: 'Teach', items: [
      ...(c.teachLive ? [{ label: 'Teach live', icon: 'play', run: c.teachLive }] : []),
      ...(c.groups ? ['sep' as const, { label: 'Groups and breakout rooms…', icon: 'group', run: c.groups }] : []),
      ...(c.differentiate ? ['sep' as const, { label: 'Differentiate the activity…', icon: 'group', disabled: !c.hasTask, run: c.differentiate }] : []),
    ] as DocumentMenuItem[] }] : []),
    { label: 'Tools', items: [
      { label: 'Word count', icon: 'wordCount', run: () => void tell(`This task: ${ed ? wordCount(ed.getJSON()) : 0} words. The whole lesson: about ${c.lessonWords()} words.`) },
      ...(c.insights ? ['sep' as const, { label: 'How learners are doing…', icon: 'answers', keys: ['learner answers', 'insights'], run: c.insights }] : []),
    ] },
  ];
  return <DocumentMenuBar className="lesson-menubar" label="Lesson menus" editor={ed} menus={menus} help={['sep', command('help', () => window.dispatchEvent(new Event('elt-open-help')))]} />;
}
