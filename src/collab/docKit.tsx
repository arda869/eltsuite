import {StudioFormNode,newStudioForm} from '../coach/StudioFormNode';
import {STUDIO_FORMS} from '../coach/studioForms';
import { InvestigationNode } from '../linguistics/InvestigationNode';
import { auth } from '../lib/firebase';
import { isLearnerEmail } from '../lib/learners';
import { uploadPicture } from '../editor/PackNode';
import type { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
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
import { SymNode } from '../editor/Symbols';
import { LANG_MARKS } from '../editor/langMarks';
import { CiteNode, RefListNode } from '../editor/Cite';
import { InlineMedia, MediaBlock } from '../editor/MediaNode';
import { Picture } from '../editor/Picture';
import { TextBox } from '../editor/TextBox';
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
import { COMMANDS, cellAttrs, type Cmd } from '../editor/TaskEditor';
import { leaveSelectedNode } from '../editor/insertAfter';
import { Choice, Gap, Mcq } from '../editor/nodes';
import { DropGap, Match, Order, WordBank, Writing } from '../editor/blocks';
import { PackNode } from '../editor/PackNode';
import { SurveyNode } from '../editor/SurveyNode';
import { PickCard, RandomPick } from '../editor/RandomPick';
import { Reflect } from '../editor/Reflect';
import { RemovedStoryboard } from '../editor/RemovedNode';
import { imageToData } from '../lib/flash';
import { EXTRA_NODES } from './docExtras';
import { WORD_EXTENSIONS } from './wordFeatures';
import { withPaperFace } from './paperFace';

// Everything a shared document can hold: the lesson editor's text, language and teaching
// elements, without learner tasks (gaps, choices and the other questions). Every editor that
// opens the same document uses this list, so the shared text always fits.
export const DOC_NODES = [
  InvestigationNode,
  StudioFormNode,
  StarterKit.configure({ history: false, heading: { levels: [1, 2, 3] }, codeBlock: false, orderedList: false, listItem: false }),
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
  Table.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        striped: { default: false, parseHTML: (el: HTMLElement) => el.hasAttribute('data-striped'), renderHTML: (a: { striped: boolean }) => (a.striped ? { 'data-striped': '' } : {}) },
        lines: { default: 'all', parseHTML: (el: HTMLElement) => el.getAttribute('data-lines') || 'all', renderHTML: (a: { lines: string }) => ({ 'data-lines': a.lines, class: 'lines-' + a.lines }) },
        // Table → Repeat heading rows: the heading rows again at the top of each page the table reaches.
        repeatHeader: { default: true, parseHTML: (el: HTMLElement) => el.getAttribute('data-repeat-header') !== 'false', renderHTML: (a: { repeatHeader: boolean }) => (a.repeatHeader === false ? { 'data-repeat-header': 'false' } : {}) },
      };
    },
  }).configure({ resizable: false }),
  TableRow,
  TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } }),
  TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellAttrs }; } }),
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
  TextColor,
  Definition,
  Ipa,
  Stress,
  IconNode,
  SymNode,
  ...EXTRA_NODES,
  ...WORD_EXTENSIONS,
  ...LANG_MARKS,
  TextBox,
  RevealBox,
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
export async function addPictures(editor: Editor, files: File[], at?: number) {
  const nodes = [];
  const u = auth.currentUser;
  for (const f of files.filter((x) => x.type.startsWith('image/'))) {
    // A copy goes into My files, to use again.
    if (u && !isLearnerEmail(u.email)) void uploadPicture('user:' + u.uid, f).catch(() => {});
    nodes.push({ type: 'picture', attrs: { src: await imageToData(f, 1100), alt: f.name.replace(/\.[a-z0-9]+$/i, ''), size: files.length > 1 ? 'm' : 'l' } });
  }
  if (!nodes.length) return;
  const c = editor.chain().focus();
  // Several pictures at once sit side by side. One added straight after a picture joins its line.
  const $at = editor.state.doc.resolve(at ?? editor.state.selection.from);
  const nextTo = $at.parent.type.name === 'paragraph' && ($at.nodeBefore?.type.name === 'picture' || $at.nodeAfter?.type.name === 'picture');
  const content = nextTo ? nodes : [{ type: 'paragraph', content: nodes }];
  (at != null ? c.insertContentAt(at, content) : c.insertContent(content)).run();
}

const from = (key: string, group: Cmd['group'], over: Partial<Cmd> = {}): Cmd | null => {
  const c = COMMANDS.find((x) => x.key === key);
  return c ? { ...c, group, ...over } : null;
};
const block = (e: Editor, n: object) => e.chain().focus().insertContent([n, { type: 'paragraph' }]).run();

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
  from('reveal', 'Basic', { label: 'Toggle', hint: 'Hidden until someone opens it' }),
  { key: 'image', label: 'Picture', hint: 'Upload, paste or choose from Personal files', group: 'Media', run: (e) => pickPictures(e) },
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
  ...COMMANDS.filter((c) => c.group === 'Questions' && !['collab', 'upload', 'board', 'postits'].includes(c.key)).map((c) => ({ ...c })),
  from('tt-analysis', 'Training'),
  from('tt-plan', 'Training'),
  from('tt-loop', 'Training'),
  from('tt-org', 'Training'),
];
// Adding while a whole part is selected puts the new part after it, never in its place.
return cachedCommands=DOC_ALL.filter((c): c is Cmd => !!c).map(c=>({...c,run:(e:Editor)=>{leaveSelectedNode(e);c.run(e);}}));
}

export const DOC_GROUPS: { k: Cmd['group']; label: string }[] = [
  { k: 'Basic', label: 'Basic' },
  { k: 'Media', label: 'Pictures and media' },
  { k: 'Writing', label: 'Academic writing' },
  { k: 'Language', label: 'Language' },
  { k: 'Questions', label: 'Questions' },
  { k: 'Training', label: 'Teacher training' },
];
export const PRON_KEYS = ['stress', 'ipa', 'subst', 'phonchart', 'phoncard', 'phonhow'];

type DocSection={title:string;blurb:string;keys:string[]};
let cachedSections:DocSection[]|undefined;
export function docSections():DocSection[]{return cachedSections??=[
{title:'Professional forms',blurb:'Editable forms kept in this document and available to Teacher’s Companion.',keys:STUDIO_FORMS.filter(f=>f.kind!=='observation').map(f=>'studio-'+f.kind)},
  { title: 'Basic', blurb: 'Headings, lists, checklists, tables and boxes.', keys: ['h1', 'h2', 'h3', 'text', 'list', 'numbered', 'checklist', 'table', 'quote', 'divider', 'info', 'textbox', 'reveal'] },
  { title: 'Pictures and media', blurb: 'Pictures from your device, videos, web pages, charts, maps and calendars.', keys: ['image', 'inline-video', 'linkcard', 'chart', 'map', 'calendar'] },
  { title: 'Academic writing', blurb: 'Citations from your Reading Journal and a reference list in the document’s style.', keys: ['cite', 'reflist'] },
  { title: 'Language', blurb: 'Pronunciation, dictionary entries, dialogues and timelines.', keys: ['stress', 'ipa', 'subst', 'phonchart', 'phoncard', 'phonhow', 'dictcut', 'dialogue', 'timeline', 'cuecards', 'panels', 'panels-bubbles'] },
  { title: 'Diagrams', blurb: 'What you draw on the board: mind maps, Venn diagrams, clines, flow charts and more. Any box can hold a question.', keys: DG_KINDS.map((k) => 'dg-' + k) },
  { title: 'Questions', blurb: 'Gaps, choices, matching, word order and every other question a lesson can hold.', keys: COMMANDS.filter((c) => c.group === 'Questions' && !['collab', 'upload', 'board', 'postits'].includes(c.key)).map((c) => c.key) },
  { title: 'Teacher training', blurb: 'Language analysis, lesson plans and loop input.', keys: ['tt-analysis', 'tt-plan', 'tt-loop', 'tt-org'] },
];}
