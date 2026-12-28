import {StudioFormNode,newStudioForm} from './StudioFormNode';
import {STUDIO_FORMS} from './studioForms';
import { InvestigationNode } from '../linguistics/InvestigationNode';
import { auth } from '../lib/firebase';
import { isLearnerEmail } from '../lib/learners';
import { uploadPicture } from '../lib/uploadPicture';
import type { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { PasteAfter } from '../editor/pasteAfter';
import Underline from '@tiptap/extension-underline';
import { TABLE_NODES } from '../editor/tableKit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import Link from '@tiptap/extension-link';
import OrderedList from '@tiptap/extension-ordered-list';
import ListItem from '@tiptap/extension-list-item';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Highlight } from '../editor/Highlight';
import { TextColor } from '../editor/TextColor';
import { Definition } from '../editor/Definition';
import { Ipa } from '../editor/Ipa';
import { Stress } from '../editor/Stress';
import { IconNode } from '../editor/Icons';
import { EmojiText } from '../emoji/EmojiText';
import { SymNode } from '../editor/Symbols';
import { LANG_MARKS } from '../editor/langMarks';
import { CiteNode, RefListNode } from '../editor/Cite';
import { InlineMedia, MediaBlock } from '../editor/MediaNode';
import { Picture } from '../editor/Picture';
import { READ_STYLES, TextBox } from '../editor/TextBox';
import { BoxLine, TextBoxPart } from '../editor/ReadingPart';
import { RevealBox } from '../editor/Reveal';
import { LinkCard } from '../editor/LinkCard';
import { DialogueLine, DialogueNode } from '../editor/Dialogue';
import { TimelineNode } from '../editor/Timeline';
import { ChartNode, MapNode } from '../editor/FigureNodes';
import { CalendarNode } from '../editor/CalendarNode';
import { CueCardsNode } from '../editor/CueCards';
import { PicturePanelNode, PicturePanelsNode } from '../editor/PicturePanels';
import { DiagramCell, DiagramNode, DG_KINDS } from '../editor/Diagram';
import { DictCut } from '../editor/DictCut';
import { TTNode } from '../training/Training';
import { LessonLink } from '../editor/LessonLink';
import { COMMANDS, type Cmd } from '../editor/TaskEditor';
import { commandsFor } from '../things/paste';
import { runAdd } from '../editor/fromWords';
import { Choice, Gap, Mcq } from '../editor/nodes';
import { DropGap, Match, Order, WordBank, Writing } from '../editor/blocks';
import { PackNode } from '../editor/PackNode';
import { SurveyNode } from '../editor/SurveyNode';
import { PickCard, RandomPick } from '../editor/RandomPick';
import { ElementRichWords } from '../editor/richWords';
import { Reflect } from '../editor/Reflect';
import { RemovedStoryboard } from '../editor/RemovedNode';
import { imageToData } from '../lib/flash';
import { addJobs, setJob, type Job } from '../lib/fileJobs';
import { holdPlace, placeNow } from './heldPlace';
import { EXTRA_NODES } from './docExtras';
import { WORD_EXTENSIONS } from './wordFeatures';
import { withPaperFace } from './paperFace';
import { PlaceAttr } from './objects/placeNode';
import { Equation } from './math/Equation';
import { MergeField } from './merge/Field';
import { DocShape } from './objects/Shape';
import './objects/PlacePanel';

// Everything a shared document can hold: the lesson editor's text, language and teaching
// elements, without learner tasks (gaps, choices and the other questions). Every editor that
// opens the same document uses this list, so the shared text always fits.
export const DOC_NODES = [
  InvestigationNode,
  StudioFormNode,
  StarterKit.configure({ history: false, heading: { levels: [1, 2, 3, 4, 5, 6] }, codeBlock: false, orderedList: false, listItem: false }),
  PasteAfter,
  ListItem.extend({ content: '(paragraph | dialogue) block*' }),
  OrderedList.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        listType: { default: '1', parseHTML: (el: HTMLElement) => el.getAttribute('type') || '1', renderHTML: (a: { listType: string }) => ({ type: a.listType }) },
      };
    },
  }),
  TaskList,
  TaskItem.configure({ nested: true }),
  ...TABLE_NODES,
  Image.extend({ addAttributes() { return { ...this.parent?.(), decorative: { default: false, parseHTML: (el: HTMLElement) => el.hasAttribute('data-decorative'), renderHTML: (a: { decorative: boolean }) => (a.decorative ? { 'data-decorative': '' } : {}) } }; } }).configure({ inline: false, allowBase64: true }),
  Picture,
  InlineMedia,
  MediaBlock,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Link.configure({ openOnClick: false, autolink: true, protocols: ['https'], HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } }),
  LessonLink,
  CiteNode,
  RefListNode,
  Underline,
  Highlight,
  TextColor.configure({ collab: true }),
  Definition,
  Ipa,
  Stress,
  IconNode,
  EmojiText,
  SymNode,
  ...EXTRA_NODES,
  ...WORD_EXTENSIONS,
  ...LANG_MARKS,
  TextBox,
  TextBoxPart,
  BoxLine,
  RevealBox,
  PlaceAttr,
  DocShape,
  Equation,
  MergeField,
  LinkCard,
  DialogueNode,
  DialogueLine,
  withPaperFace(TimelineNode),
  ChartNode,
  MapNode,
  withPaperFace(CalendarNode),
  CueCardsNode,
  PicturePanelsNode,
  PicturePanelNode,
  DiagramNode,
  DiagramCell,
  DictCut,
  TTNode,
  // Questions, as in a lesson: in a document they are there to write and share, answered in a class.
  Gap,
  Mcq,
  Choice,
  DropGap,
  withPaperFace(WordBank),
  withPaperFace(Match),
  withPaperFace(Order),
  withPaperFace(Writing),
  PackNode,
  withPaperFace(SurveyNode),
  RemovedStoryboard,
  RandomPick,
  PickCard,
  withPaperFace(Reflect),
  ElementRichWords,
];

// Pictures in a document live in the document itself, made small enough to share live.
// The picture button opens the picture window: upload, paste, or choose from My files.
export const PIC_EVENT = 'll-pictures';
export function pickPictures(editor: Editor) {
  window.dispatchEvent(new CustomEvent(PIC_EVENT, { detail: editor }));
}
export function pickPictureFiles(editor: Editor) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.multiple = true;
  inp.onchange = () => void addPictures(editor, Array.from(inp.files ?? []));
  inp.click();
}
// They go where they were pasted or dropped, wherever the teacher is writing by then, and writing goes on. One that takes
// a moment shows in the panel at the bottom right (lib/fileJobs.ts), as does one that can’t be read; the others still go in.
export async function addPictures(editor: Editor, files: File[], at?: number) {
  const list = files.filter((x) => x.type.startsWith('image/')), u = auth.currentUser;
  if (!list.length) return;
  const start = at ?? editor.state.selection.from, held = holdPlace(editor, start), here = editor.state.selection;
  let jobs: number[] = [];
  const show = (state: Partial<Job>[]) => { jobs = addJobs(list.map((f, i) => ({ way: 'up' as const, name: f.name || 'Picture', state: 'waiting' as const, ...state[i] }))); };
  const slow = window.setTimeout(() => show(list.map((_, i) => ({ state: i in done ? done[i].state : 'going', says: 'Adding…' }))), 400);
  const done: { state: 'done' | 'failed'; why?: string }[] = [], nodes: object[] = [];
  for (const [i, f] of list.entries()) {
    const src = await imageToData(f, 1100).catch(() => '');
    done[i] = src ? { state: 'done' } : { state: 'failed', why: 'We couldn’t read this picture. Save it as a JPG or PNG, then add it again.' };
    if (jobs[i]) setJob(jobs[i], { says: undefined, ...done[i] });
    if (!src) continue;
    // A copy goes into My files, to use again.
    if (u && !isLearnerEmail(u.email)) void uploadPicture('user:' + u.uid, f).catch(() => {});
    nodes.push({ type: 'picture', attrs: { src, alt: f.name.replace(/\.[a-z0-9]+$/i, ''), size: list.length > 1 ? 'm' : 'l' } });
  }
  window.clearTimeout(slow);
  if (nodes.length && (editor.isDestroyed || !editor.isEditable)) { nodes.length = 0; done.forEach((d) => { if (d.state === 'done') Object.assign(d, { state: 'failed', why: 'The page for this picture was closed. Open the page and add the picture again.' }); }); if (jobs.length) done.forEach((d, i) => setJob(jobs[i], d)); }
  if (!jobs.length && done.some((d) => d.state === 'failed')) show(done);
  if (!nodes.length) return;
  const place = at ?? 0, now = placeNow(editor, held) ?? Math.min(start, editor.state.doc.content.size), sel = editor.state.selection;
  // Still where it was pasted: the cursor goes on after the picture. Writing somewhere else by now: it stays there.
  const still = at != null || (sel.eq(here) && place === 0) || sel.from === now;
  // Several pictures at once sit side by side. One added straight after a picture joins its line.
  const $at = editor.state.doc.resolve(now);
  const nextTo = $at.parent.type.name === 'paragraph' && ($at.nodeBefore?.type.name === 'picture' || $at.nodeAfter?.type.name === 'picture');
  const content = nextTo ? nodes : [{ type: 'paragraph', content: nodes }];
  const over = at == null && !sel.empty && still ? { from: sel.from, to: sel.to } : now;
  if (still) editor.chain().focus().insertContentAt(over, content).run();
  else editor.commands.insertContentAt(over, content, { updateSelection: false });
}

const from = (key: string, group: Cmd['group'], over: Partial<Cmd> = {}): Cmd | null => {
  const c = COMMANDS.find((x) => x.key === key);
  return c ? { ...c, group, ...over } : null;
};
const block = (e: Editor, n: object) => e.chain().focus().insertContent([n, { type: 'paragraph' }]).run();

// Played in a lesson, which keeps the learners’ cards and scores. A document has no such elements (DOC_NODES), so they
// aren’t offered there: chosen, they added nothing and took the empty line with them.
export const NEEDS_LESSON = /^(flash|mini-|clock)/;
// TaskEditor also embeds documents. Read its commands after module initialization.
let cachedCommands:Cmd[]|undefined;
export function docCommands():Cmd[]{
  if(cachedCommands)return cachedCommands;
// The "/" menu in a document, in the order a writer reaches for things.
const DOC_ALL: (Cmd | null)[] = [
  ...STUDIO_FORMS.filter(f=>f.kind!=='observation').map(f=>({key:'studio-'+f.kind,label:f.name,hint:'An editable studio form in this document',group:'Training' as const,run:(e:Editor)=>block(e,newStudioForm(f.kind))})),
  { key: 'h1', label: 'Heading 1', hint: 'A big section heading', group: 'Basic', run: (e) => e.chain().focus().setNode('heading', { level: 1 }).run() },
  { key: 'h2', label: 'Heading 2', hint: 'A medium heading', group: 'Basic', run: (e) => e.chain().focus().setNode('heading', { level: 2 }).run() },
  { key: 'h3', label: 'Heading 3', hint: 'A small heading', group: 'Basic', run: (e) => e.chain().focus().setNode('heading', { level: 3 }).run() },
  { key: 'text', label: 'Text', hint: 'Plain writing', group: 'Basic', run: (e) => e.chain().focus().setParagraph().run() },
  from('list', 'Basic'),
  from('numbered', 'Basic'),
  { key: 'checklist', label: 'Checklist', hint: 'Items to tick off', group: 'Basic', run: (e) => e.chain().focus().toggleTaskList().run() },
  from('table', 'Basic'),
  from('quote', 'Basic'),
  { key: 'divider', label: 'Divider', hint: 'A line between sections', group: 'Basic', run: (e) => e.chain().focus().setHorizontalRule().run() },
  from('info', 'Basic', { label: 'Callout', hint: 'A coloured box for a rule, a tip or useful language' }),
  from('textbox', 'Basic'),
  ...READ_STYLES.map((s) => from('read-' + s, 'Basic')),
  from('reveal', 'Basic', { label: 'Toggle', hint: 'Hidden until someone opens it' }),
  { key: 'image', label: 'Picture', hint: 'Upload, choose from My Files or make one with AI', group: 'Media', run: (e) => pickPictures(e) },
  from('inline-video', 'Media'),
  from('linkcard', 'Media', { label: 'Video or web page', hint: 'A YouTube video, a sound file or a web page' }),
  { key: 'cite', label: 'Citation', hint: 'Cite a source from your Reading Journal', group: 'Writing', run: () => void window.dispatchEvent(new CustomEvent('ll:cite')) },
  {
    key: 'reflist',
    label: 'Reference list',
    hint: 'Every source you cite, in the citation style',
    group: 'Writing',
    run: (e) => {
      let has = false;
      e.state.doc.descendants((n) => {
        if (n.type.name === 'refList') has = true;
      });
      if (!has) block(e, { type: 'refList' });
    },
  },
  from('stress', 'Language'),
  from('ipa', 'Language'),
  from('subst', 'Language'),
  from('phonchart', 'Language'),
  from('phoncard', 'Language'),
  from('phonhow', 'Language'),
  from('dictcut', 'Language'),
  from('dialogue', 'Language'),
  from('timeline', 'Language'),
  from('cuecards', 'Language'),
  from('panels', 'Language'),
  from('panels-bubbles', 'Language'),
  from('chart', 'Media'),
  from('map', 'Media'),
  from('calendar', 'Media'),
  ...DG_KINDS.map((k) => from('dg-' + k, 'Language')),
  ...COMMANDS.filter((c) => c.group === 'Questions' && !['collab', 'upload', 'board', 'postits'].includes(c.key) && !NEEDS_LESSON.test(c.key)).map((c) => ({ ...c })),
  from('tt-analysis', 'Training'),
  from('tt-plan', 'Training'),
  from('tt-loop', 'Training'),
  from('tt-org', 'Training'),
];
// Adding while words or a whole part are selected uses the words, or puts the new part after them (fromWords.ts).
return cachedCommands=DOC_ALL.filter((c): c is Cmd => !!c).map(c=>({...c,run:(e:Editor)=>runAdd(e,c.key,c.run)}));
}

commandsFor('document', docCommands);

export const DOC_GROUPS: { k: Cmd['group']; label: string }[] = [
  { k: 'Basic', label: 'Basic' },
  { k: 'Media', label: 'Pictures and media' },
  { k: 'Writing', label: 'Academic writing' },
  { k: 'Language', label: 'Language' },
  { k: 'Questions', label: 'Questions' },
  { k: 'Training', label: 'Teacher training' },
];
export const PRON_KEYS = ['stress', 'ipa', 'subst', 'phonchart', 'phoncard', 'phonhow'];

// What the Add window shows for a document comes from the one catalogue (src/editor/addCatalogue.ts).

