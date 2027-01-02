import { partOf, placeKey } from './recordingPart';
import { answerIn } from '../pdf/answerBox';
import { fieldsOf } from '../training/whoFills';
import { officeWords } from './officeWords';
import { fieldMarks } from '../collab/running';
import { fieldText } from '../collab/merge/fill';
import { refreshRefs, refTargets, refText, resolveRef, versionLetter, type RefAttrs } from './identity';
import { strongAccent } from './lessonStyle';
import { subTaskPaperInstruction, taskInstructionOnPaper } from './paperInstruction';
import { configFromNode, type ActivityConfig } from '../communicative/model';
import { gameAnswerKey } from '../communicative/gameModel';
import { activityAnswerKey } from '../communicative/answerKey';
import { tilesKeyText } from '../communicative/tiles';
import { snapKeyText } from '../communicative/snap';
import { richParts, splitInline, LIST_FIELDS, inlineOf } from '../communicative/richFields';
import { richWordOf, richWordsOf } from '../editor/richWords';
import { CRITERIA, DEVELOPMENT_FORMS, OBSERVED, TT_KINDS, type TTKind, type TTField } from '../training/formDefinitions';
import { studioDefinition } from '../collab/studioForms';
import { credit, hubShare } from './brand';
import { type Credited, creditLines, CREDITS_TITLE, creditsIn, photoLine } from './pictureCredits';
import { miniName } from '../minigames/model';
import { minigameOnPaper } from '../minigames/paper';
import type { TlAttrs } from '../editor/Timeline';
import { cueAttrs, cueCardText, cueField } from './cueCards';
import { panelsAttrs } from './picturePanels';
import type { Figure } from '../figures/figures';
import { outOf } from './rubric';
import { paperPlacement, PIC_PAPER_MM, type PaperPlacement } from './paperPlacement';
import { calAttrs, calDays, calendarKeyText, calKeyOf, calShown, onCalendar, scoreCalendar, type CalSlot } from './calendar';
import { isPair, pairFree, pairShared, pairSlotLabel } from './calendarPair';
import { plural } from './count';
import { clockAttrs, clockKeyText, formatTime, parseTime, timeWords } from './clock';
import { FACES, isScored, optionLetter, THUMBS } from './surveyScore';
import { lessonSurveyForm, scoredForm, scorePaperLines, type FormScore } from './surveyPaper';
import { listLabel } from './listLabel';
import { cellWideGaps, GAP_BLANK, gapLength } from './gapLength';
import { dropSourceNumbers } from './olNumbers';
import { isTickBox, NUMBERED_TYPES, numberedExamples, numberQuestions, questionLeads } from './questionNumbers';
import type { JSONContent } from '@tiptap/react';
import { boxPhoto, boxWords, emptyWordBox, isBlank, isReading, lineOff, moreOf, plainWords, pricePrefix } from '../editor/readingLooks';
import { resolveTable, type TableLike } from './tableModel';
import { cellWords, docxTable } from './tableDocx';
import { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel, BorderStyle, SectionType, ImageRun, ColumnBreak, PageBreak, ExternalHyperlink } from 'docx';
import type { ExportTask } from './textformat';
import { youngIcons, type YoungAction } from '../lessons/young';
import { highlightText, packAnswerText, packWordRange, scorePack, splitPack, type PackKind } from './pack';
import { isQuestion, keyAnswers, matchOptions, mixed, questionIds, splitWords } from './questions';
import { keyPack } from './keyedBlocks';
import type { DefData } from '../editor/Definition';
import { highlightBg } from '../editor/Highlight';
import { textColor } from '../editor/TextColor';
import { intonRuns, prosodyAttrs } from '../editor/Prosody';
import { glabelAttrs } from '../editor/Symbols';
import { translationsFor } from './langs';
import { sayOf } from '../pronunciation/model';

// Printable worksheets. A task becomes a list of blocks: paragraphs made of runs (text or a
// blank), word boxes, two-column matching, ruled lines, and the answer key.

// A picture prints at its own paper size (width and height in mm) when the teacher set one;
// otherwise at its screen size, as pictures always have. A height crops the picture to that box.
export function picPaperSize(a: Record<string, any>): { size: string; w?: number; mm?: number; hmm?: number } {
  const clamp = (v: unknown, max: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(PIC_PAPER_MM.min, n)) : undefined;
  };
  const p = a.print as { mm?: number; hmm?: number } | null | undefined;
  const mm = p && typeof p === 'object' ? clamp(p.mm, PIC_PAPER_MM.max) : undefined;
  if (mm) return { size: 'm', mm, ...(clamp(p!.hmm, 260) ? { hmm: clamp(p!.hmm, 260) } : {}) };
  const screenH = Number(a.h) > 0 ? clamp(Number(a.h) * 46 / 300, 260) : undefined;
  return { size: String(a.size ?? 'm'), w: Number.isFinite(Number(a.w)) && Number(a.w) > 0 ? Math.round(Number(a.w)) : undefined, ...(screenH ? { hmm: screenH } : {}) };
}

export type Run = {
  t?: string;
  blank?: number;
  wide?: number; // a gap as wide as its table cell, less this much (em) for what is before it on its line
  options?: string[];
  stack?: string[];
  stackRuns?: (Run[] | null)[]; // the options with their marks, printed in place of the plain ones
  num?: number;
  ol?: string; // an option letter (A, B, C) in front of an option
  picked?: number[]; // options or stack: the ones a learner chose, ringed on their own copy
  bold?: boolean;
  italic?: boolean;
  u?: boolean; // underline
  s?: boolean; // strikethrough
  hl?: string; // highlight colour
  color?: string; // text colour
  def?: boolean; // a word with a definition (listed under the exercise)
  ipa?: { text: string; accent: string; show: boolean };
  stress?: { syl: string[]; on: number; style: string };
  icon?: { name: string; tone: string };
  /** An equation in a Collab document (src/collab/math). */
  math?: { source: string; display: boolean };
  sym?: { text: string; shape: string; tone: string };
  pic?: { componentId?: string; placement?: PaperPlacement; bw?: string; caption?: Run[]; src: string; size: string; w?: number; mm?: number; hmm?: number; label: string; alt?: string; key?: string; crop?: string; filter?: string; pts?: { x: number; y: number }[]; tags?: { x: number; y: number; text: string; runs?: Run[] }[] };
  kw?: boolean; // a key word in a frame, as on screen
  stem?: boolean; // the word to change, in a small grey tag // key: the picture as edited (crop, colour)
  ex?: boolean; // the answer of an example, written in
  letters?: string; // letter gaps: the pattern, "_" for each letter to write
  wrap?: Record<string, string>[]; // pronunciation marks and grammar labels, as on screen
  pl?: { k: string; s: string }; // linking between words, or a pause
  subs?: string[]; // a substitution slot
  phon?: { type: string; a: Record<string, unknown> }; // the phonemic chart or a sound card
  aref?: import('./identity').RefView; // a reference to another activity or to Learner A / B
  // Only when the task is flattened with `keyed` (slides, src/slides): where each answer goes.
  ans?: string; // what goes in this gap
  right?: number[]; // options or stack: the right ones
  hit?: boolean; // words learners should find in a text
  drop?: boolean; // a gap a word is dragged into: a box on screen
  many?: boolean; // more than one of the options can be chosen: squares on screen
};
export type BoxPiece = { kind: 'item' | 'result' | 'quote'; style: string; src: string; alt: string; n: number; noTitle?: boolean; contact?: string };
/** from, keyed only: the element a block was printed for, so a slide can give it the look it has on screen. */
export type Block = { from?: JSONContent } & (
  | { kind: 'p'; runs: Run[]; n?: number; heading?: boolean; list?: 'bullet' | 'number'; mark?: string; align?: 'center' | 'right'; /** A line of a reading look (src/editor/readingLooks.ts): a name, an answer, a price. */ as?: string }
  | { kind: 'box'; words: string[]; label: string; rich?: (Run[] | null)[]; used?: string[]; /** Keyed: the word that is the answer. */ right?: number } // rich: each word with its marks, printed in place of the plain one; used: words an example has used, crossed out
  | { kind: 'match'; left: string[]; right: string[]; n: number; mine?: string[]; /** Keyed: the letter for each row. */ key?: string[]; leftRuns?: (Run[] | null)[]; rightRuns?: (Run[] | null)[] }
  | { kind: 'lines'; n: number; count: number; prompt?: string; text?: string; /** Keyed: the answer, or a model answer. */ ans?: string } // text: a learner's own answer, written on the lines
  | { kind: 'table'; rows: string[][]; head?: boolean; structure?: { header: boolean; colspan: number; rowspan: number }[][]; cells?: Run[][][]; /** A cell with a list or a question in it: its parts, printed in place of its runs. */ cellBlocks?: (Block[] | null)[][]; table?: TableLike; /** A board to play on, this many squares across: square cells with lines all round. */ board?: number; /** Keyed: what goes in each empty cell, or the letters found. */ fill?: string[][] }
  | { kind: 'note'; text: string }
  | { kind: 'pagebreak' }
  /** The teacher's next column: what is before it and what comes after stand side by side, as on screen. */
  | { kind: 'nextcolumn'; wide?: boolean }
  | { kind: 'callout'; label: string; tone: string; symbol: string; style: string; blocks: Block[]; box?: Record<string, unknown>; labelRuns?: Run[]; /** Keyed: closed until a learner opens it. */ closed?: boolean; /** One piece of a reading look: a person, a question, an ad. */ part?: BoxPiece }
  | { kind: 'glossary'; items: { word: string; d: DefData }[] }
  | { kind: 'dict'; word: string; d: DefData }
  | { kind: 'form'; title?: string; peer?: boolean; items: FormItem[]; score?: FormScore }
  | { kind: 'draw'; prompt?: string }
  | { kind: 'timeline'; a: TlAttrs; rich?: Record<string, Run[]> }
  | { kind: 'figure'; figure: Figure; caption: string; rich?: Record<string, Run[]> }
  | { kind: 'calendar'; attrs: Record<string, unknown>; /** Keyed: with its answers in. */ full?: Record<string, unknown>; n?: number; rich?: Record<string, Run[]> }
  | { kind: 'clock'; attrs: Record<string, unknown>; full?: Record<string, unknown>; n?: number; rich?: Record<string, Run[]> }
  | { kind: 'snake'; letters: string; rings?: { start: number; len: number }[] }
  | { kind: 'cue'; attrs: Record<string, unknown>; rich?: Record<string, Run[]> }
  | { kind: 'panels'; look: 'panels' | 'bubbles'; cols: number; panels: { badge: string; bubble: string; reply: boolean; blocks: Block[] }[] }
  | { kind: 'diagram'; dkind: string; title: string; labels: string[]; cells: { label: string; blocks: Block[]; id?: string | null; parent?: string | null; labelRuns?: Run[] }[]; titleRuns?: Run[]; labelRuns?: (Run[] | null)[] }
  | { kind: 'media'; id: string; title: string; video: boolean; mode: string; game?: boolean; /** Anyone may play, without an account: a minigame's link. */ guest?: boolean; /** A minigame in a lesson: it is played from the lesson's QR code, never printed. */ mini?: boolean }
  | { kind: 'subtask'; letter: string; text: string; blocks: Block[]; runs?: Run[] }
  /** Where an activity stands in its task: the one at this place in the task's activities. On a worksheet of its own it
   *  prints nothing here (activitiesInPlace in worksheetHtml.ts). */
  | { kind: 'activity'; at: number }
  // Keyed only: an activity, a game or something that lives on a screen, where it stands in the task, with what
  // it prints as, its cards and its answers. Paper keeps these apart from the blocks.
  | { kind: 'live'; type: string; attrs: Record<string, any>; blocks: Block[]; answers: WsTask['answers']; cards: CutCard[]; activity?: ActivityConfig });

// Self-reflection, peer feedback and surveys on paper.
// letters: a scored questionnaire's choices carry a, b, c, so learners can find their points in the key.
export type FormItem = { type: 'stars' | 'faces' | 'thumbs' | 'scale' | 'choice' | 'checklist' | 'rank' | 'text'; prompt: string; options?: string[]; points?: number; low?: string; high?: string; letters?: boolean };
// titleRuns: the title with its language marks (a flashcard's front), printed in place of the plain title.
export type CutCard = { title: string; blocks: Block[]; titleRuns?: Run[] };
// breakBefore: where this task starts on paper (a paper break, set in the Paper view; never on screen).
// place: where the teacher chose to print its activity (src/communicative/paperKinds.ts).
export type WsTask = { /** Who made its pictures, and those in its teacher's notes: shown at the end of the lesson. */ credits?: Credited[]; noteCredits?: Credited[]; fromHub?: boolean; breakBefore?: PaperBreak; place?: 'sheet' | 'lesson'; identity?: import('./identity').ActivityIdentity | null; family?: string | null; activityBlocks?: Record<string, Block[]>; activityRuns?: Record<string, Record<string, Run[]>>; activities?: ActivityConfig[]; id?: string; variant?: string; online?: string[]; icon?: YoungAction | null; icons?: YoungAction[]; title: string; instructions?: string; instrRuns?: Run[]; notes?: string; notesDoc?: JSONContent | null; media?: string[]; blocks: Block[]; answers: { n: number; label?: string; text: string; /** Only option letters: the key writes them as the page does. */ letters?: boolean }[]; marks: number; cutouts?: { mode: string; symbol: string; cards: CutCard[] }[] };
export type WsItem = { kind: 'section'; title: string } | { kind: 'task'; task: WsTask };
export type Paper = 'A4' | 'Letter' | 'A5';
// How tightly a lesson prints: Cozy (one column, roomy) or Dense (two columns, tighter spacing).
export type Density = 'cozy' | 'dense';
export type PaperBreak = 'column' | 'page';
// Uploaded pictures, read before printing: "media:<id>" → the picture and its size.
export type MediaMap = Record<string, { data: string; w: number; h: number }>;
// Sounds and videos: a QR code that opens them, and their script for the answer key.
export type MediaInfo = { url: string; svg: string; png: string; title: string; video: boolean; script: string[] };
// The one QR code of a printed lesson (src/lib/lessonCode.ts). Without an address it is only a drawing of one:
// the Paper view shows where it goes, and the code is made when the lesson prints.
export type LessonCode = { url: string; svg: string; png: string };
// What a published activity says about itself, at the top of its teacher's notes.
// about: what it is, in a sentence or two; summary: the aim when the notes start with the same words;
// intro: notes for the whole activity; answers: answers written apart from the tasks.
type NoteSource = { text?: string; doc?: JSONContent | null };
export type TeacherGuide = { about?: string; facts: [string, string][]; aim?: string; language?: string; prepare?: string; leadIn?: string; intro?: (NoteSource & { title?: string })[]; answers?: (NoteSource & { title?: string })[] };
/** A test's time limit in its printed header: “Time: 45 minutes”. */
export const timeLimit = (minutes: number) => `Time: ${plural(minutes, 'minute')}`;
export type Options = { code?: LessonCode | null; lessonStyle?: import('./lessonStyle').LessonStyle; header: boolean; collectionName?: string; fitReportId?: string; mono?: boolean; key: boolean; notes?: boolean; media?: MediaMap; sounds?: Record<string, MediaInfo>; qr?: boolean; taskIds?: string[]; paper?: Paper; accent?: string; className?: string; level?: string; columns?: 1 | 2; density?: Density; marks?: boolean; exam?: boolean; /** A test's time limit, said over its title. */ minutes?: number | null; cover?: string; origin?: string; size?: 'standard' | 'large' | 'xl'; clear?: boolean; learner?: boolean; sheets?: string[]; lesson?: boolean; guide?: TeacherGuide; fromHub?: boolean; ownBrand?: boolean; letter?: string };
// ownBrand: false leaves out the organisation's logo (a picture everyone sees).
// letter: the version printed, a circle after the title; sheets: which worksheets to print, by key (all when left out); lesson: false leaves the lesson's own pages out; learner: a learner's own copy (its key pages are not "for the teacher")

const abc = (x: string, y: string) => x.localeCompare(y, undefined, { sensitivity: 'base' });
const LET = 'abcdefghijklmnop';
const UP = 'ABCDEFGHIJKLMNOP';
const text = (n?: JSONContent): string => (n ? (n.text ?? '') + (n.content ?? []).map(text).join('') : '');

// Gap lengths a teacher can choose for paper (in the units the print uses for a blank).
/** For questions with no answer of their own to print: said once for the task. */
export const OWN_ANSWERS = 'Learners’ own answers.';
/** Whether any of these tasks has an answer to print. */
export const hasRealAnswers = (tasks: { answers: { text: string }[] }[]) => tasks.some((t) => t.answers.some((a) => a.text.trim()));
/** A task's answers as the teacher's pages say them: a question without one is left out, and a task with none says so
 * once, or nothing when no task has any (`any`). */
export const keyLines = (answers: WsTask['answers'], any = true): WsTask['answers'] => {
  // Matching has its questions' numbers in its answers (“2 a, 3 b”): it needs none in front.
  const told = answers.filter((a) => a.text.trim()).map((a) => (a.letters ? { ...a, label: '' } : a));
  return told.length || !answers.length || !any ? told : [{ n: 0, label: '', text: OWN_ANSWERS }];
};
/** Every question with an id, so its number can be looked up (older and imported tasks can have some without). */
function withIds(content: JSONContent): JSONContent {
  let k = 0;
  const fix = (n: JSONContent): JSONContent => {
    const kids = n.content?.map(fix), needs = NUMBERED_TYPES.includes(n.type ?? '') && !n.attrs?.id;
    return needs || kids?.some((c, i) => c !== n.content![i]) ? { ...n, ...(needs ? { attrs: { ...n.attrs, id: `paper-q${++k}` } } : {}), ...(kids ? { content: kids } : {}) } : n;
  };
  return fix(content);
}
// Elements that only work on a screen, by name, for the note in the worksheet view.
/** What a slide draws in its own way, not as paper does (src/slides/live.ts). */
const LIVE = new Set(['miniGame', 'communicativeActivity', 'randomPick', 'flashDeck', 'cueCards', 'board', 'collab', 'upload', 'speakingPractice', 'bankLink', 'investigation', 'classroomGame', 'lessonLink', 'poll', 'refList', 'drawBoard', 'linkCard', 'pdfBlock', 'tt', 'studioForm']);
const ONLINE: Record<string, string> = { mcq: 'Quiz', reveal: 'Reveal', phonChart: 'Phonemic chart', phonCard: 'Sound card', lessonLink: 'Link to another task', refList: 'Reference list', stress: 'Word stress', poll: 'Poll' };

const NO_TITLE = /^(untitled )?task\s*\d*$/i, CHOICES = ['choice', 'mcq'];
/** The title, when it is what the task asks: “Find the cow”, then “Look and choose.” and three answers with no words of their
 *  own. Learners read it on screen, and paper prints the instruction only. */
function titleAsks(t: ExportTask, instructions: string): string {
  const title = t.title.trim(), same = (x: string) => x.trim().toLowerCase().replace(/[.!?…]+$/, '');
  if (!title || NO_TITLE.test(title) || !instructions.trim() || same(title) === same(instructions)) return '';
  let choices = 0, words = false;
  const look = (n: JSONContent) => { if (CHOICES.includes(n.type ?? '')) { choices++; words ||= !!String(n.attrs?.prompt ?? '').trim(); } else { words ||= !!n.text?.trim() || isQuestion(n); n.content?.forEach(look); } };
  look(t.content);
  return choices && !words ? title : '';
}
export function flattenTask(t: ExportTask, lessonStyle: import('./lessonStyle').LessonStyle = 'adult'): WsTask {
  t = { ...t, content: withIds(dropSourceNumbers(t.content)) };
  // A learner printing their own copy with their answers written in (learnerPrint.ts).
  // The answers, put where they go: only for slides, and never for a question without a right answer.
  const keyed = <T extends object>(a: Record<string, any>, extra: T): Partial<T> => (t.keyed && !a.noCorrectAnswer ? extra : {});
  const own = (id: unknown) => (t.mine && typeof id === 'string' ? t.mine[id] : undefined);
  const blocks: Block[] = [];
  const activities: ActivityConfig[] = [];
  const activityBlocks: Record<string, Block[]> = {};
  const activityRuns: Record<string, Record<string, Run[]>> = {};
  let cur: Block[] = blocks;
  const answers: (WsTask['answers'][number] & { line?: string })[] = [];
  // Which questions show a number, and which: decided once, for screen and paper (questionNumbers.ts).
  const numbering = numberQuestions(t.content), plainExamples = numberedExamples(t.content);
  // Numbered lists carry on through the task, so no two questions share a number.
  const listStart = numbering.starts;
  let n = 0;
  let onPaper = 0; // numbers a printed game took, which the screen doesn't count
  const numbered = (a: Record<string, any>) => { const own = numbering.lines[a.id] ? numbering.numbers[a.id] : (numbering.numbers[a.id] ?? n - onPaper + 1) + onPaper; n = own; };
  const leads = questionLeads(t.content);
  /** The number before a question; none in a line that has its own, or for the only question of a task. */
  const numOf = (a: Record<string, any>): Run[] => (numbering.listed.has(a.id) ? [] : [{ num: n }]);
  // In the answer key, a question in a numbered line is under the line's number, and all of a line's answers are one.
  const answer = (a: Record<string, any>, text: string) => {
    const line = numbering.lines[a.id];
    answers.push({ n, text, ...(line ? { label: [subtaskLabel, line.label].filter(Boolean).join('.'), line: String(line.key) } : numbering.listed.has(a.id) ? { label: '' } : {}) });
  };
  let marks = 0;
  const cutouts: NonNullable<WsTask['cutouts']> = [];
  // Every word to drag in the task, read first: the word box usually comes before its gaps.
  const bank: string[] = [];
  // Keep answer spaces consistent within this task. Use the average space needed
  // by its printable gaps; an explicit teacher-selected paper size still wins.
  const chosen = gapLength(t.print?.gap), chosenGap = chosen && GAP_BLANK[chosen], wideGaps = cellWideGaps(t.content, chosen);
  const neededGapWidths: number[] = [];
  const measureGaps = (node: JSONContent) => {
    if (!node.attrs?.example && (node.type === 'gap' || node.type === 'dropgap') && !(node.type === 'gap' && node.attrs?.letters && node.attrs?.pattern)) {
      const answers = node.type === 'gap' ? (node.attrs?.answers ?? []) : [node.attrs?.answer ?? ''];
      const longest = Math.max(0, ...answers.map((answer: unknown) => String(answer ?? '').length));
      neededGapWidths.push(longest ? Math.max(8, (longest + 4) * 2) : 14);
    }
    node.content?.forEach(measureGaps);
  };
  measureGaps(t.content);
  const averageGapWidth = neededGapWidths.length ? Math.round(neededGapWidths.reduce((total, width) => total + width, 0) / neededGapWidths.length) : 14;
  const findDrops = (x: JSONContent) => {
    if (x.type === 'dropgap' && x.attrs?.answer) bank.push(String(x.attrs.answer));
    x.content?.forEach(findDrops);
  };
  findDrops(t.content);
  // Words with a definition: listed under the exercise, since paper can't be tapped.
  const glossary: { word: string; d: DefData; key: string }[] = [];
  const picCount: Record<string, number> = {};
  const mediaUsed: string[] = [];
  const online: string[] = []; // what only works on a screen, left off the paper
  let subtaskLabel = '';
  let subN = 0; // sub-tasks so far: a, b, c
  let lastDef = '';
  const runsOf = (nodes: JSONContent[] | undefined): Run[] => {
    const out: Run[] = [];
    for (const node of intonRuns(nodes) ?? []) {
      const beforeAnswers = answers.length, beforeMarks = marks;
      const a = node.attrs ?? {};
      switch (node.type) {
        case 'text': {
          const mk = (k: string) => node.marks?.find((m) => m.type === k);
          const hl = mk('highlight');
          const tc = mk('textColor');
          const def = mk('definition');
          const d = (def?.attrs?.data ?? {}) as DefData;
          const run: Run = { t: node.text ?? '', bold: !!mk('bold'), italic: !!mk('italic'), u: !!mk('underline'), s: !!mk('strike'), ...(hl ? { hl: highlightBg(hl.attrs?.color) } : {}), ...(tc ? { color: textColor(tc.attrs?.color) } : {}) };
          const wrap = (node.marks ?? []).map((m) => (m.type === 'glabel' ? glabelAttrs(m.attrs) : prosodyAttrs(m.type, m.attrs))).filter((x): x is Record<string, string> => !!x);
          if (wrap.length) run.wrap = wrap;
          if (def && Object.values(d).some((v) => typeof v === 'string' && v.trim())) {
            run.def = true;
            const key = JSON.stringify(d);
            const last = glossary[glossary.length - 1];
            if (last && last.key === key && lastDef === key) last.word += node.text ?? '';
            else glossary.push({ word: node.text ?? '', d, key });
            lastDef = key;
          } else lastDef = '';
          out.push(run);
          break;
        }
        case 'gap':
        case 'choice':
          if (a.example) {
            const zero: Run[] = plainExamples.has(node) ? [] : [{ num: 0 }];
            // An example: 0, with the answer written in. Not in the key and not marked.
            const opts: string[] = a.options ?? [];
            const correct: number[] = Array.isArray(a.correct) ? a.correct : [a.correct];
            const ans = node.type === 'gap' ? (a.answers ?? [])[0] ?? '' : correct.map((i) => opts[i]).filter(Boolean).join(', ');
            out.push(...zero, { t: ans, italic: true, u: true, ex: true });
            if (a.stem) out.push({ t: ' ' }, { t: String(a.stem), bold: true, kw: true, stem: true }, { t: ' ' });
            break;
          }
          if (isTickBox(node)) {
            out.push({ t: `${own(a.id)?.picks?.length ? '☑' : '☐'} ${((a.options ?? []) as string[]).find((o) => o?.trim())!.trim()}` });
            break;
          }
          if (node.type === 'choice') {
            numbered(a);
            const opts: string[] = a.options ?? [];
            const correct: number[] = Array.isArray(a.correct) ? a.correct : [a.correct];
            marks++;
            answer(a, correct.map((i) => opts[i]).filter(Boolean).join(', '));
            const printable = opts.map((option, index) => ({ text: option.trim(), index })).filter(option => option.text);
            const picks = own(a.id)?.picks ?? [];
            const picked = printable.map((option, k) => (picks.includes(option.index) ? k : -1)).filter((k) => k >= 0);
            const chosen = { ...(picked.length ? { picked } : {}), ...keyed(a, { right: printable.flatMap((option, k) => (correct.includes(option.index) ? [k] : [])) }) };
            if (a.display === 'radio') out.push(...numOf(a), { stack: printable.map(option => `${LET[option.index]}  ${option.text}`), ...chosen, ...(t.keyed && a.multi ? { many: true } : {}) });
            else out.push(...numOf(a), { options: printable.map(option => option.text), ...chosen });
            break;
          }
          {
          numbered(a);
          marks++;
          answer(a, keyAnswers(a).join(' / '));
          const said = own(a.id)?.text;
          if (said) out.push(...numOf(a), { t: said, italic: true, u: true, ex: true });
          else if (a.letters && a.pattern) out.push(...numOf(a), { letters: String(a.pattern), ...keyed(a, { ans: String((a.answers ?? [])[0] ?? '') }) });
          else out.push(...numOf(a), { blank: chosenGap ?? averageGapWidth, ...(wideGaps.has(String(a.id)) ? { wide: wideGaps.get(String(a.id))! + (numbering.listed.has(a.id) ? 0 : 1.6) } : {}), ...keyed(a, { ans: String((a.answers ?? [])[0] ?? '') }) });
          if (a.stem) out.push({ t: ' ' }, { t: String(a.stem), bold: true, kw: true, stem: true }, { t: ' ' });
          break;
          }
        case 'dropgap': {
          if (a.example) {
            out.push(...(plainExamples.has(node) ? [] : [{ num: 0 }]), { t: String(a.answer ?? ''), italic: true, u: true, ex: true });
            break;
          }
          numbered(a);
          marks++;
          answer(a, a.answer ?? '');
          const said = own(a.id)?.text;
          if (said) out.push(...numOf(a), { t: said, italic: true, u: true, ex: true });
          else out.push(...numOf(a), { blank: chosenGap ?? averageGapWidth, ...keyed(a, { ans: String(a.answer ?? '') }), ...(t.keyed ? { drop: true } : {}) });
          break;
        }
        case 'inlineMedia':
          if (a.media) out.push({t: `[${a.kind === 'video' ? 'Video' : 'Recording'}: ${a.title || 'Play'}]`});
          break;
        case 'hardBreak':
          out.push({ t: '\n' });
          break;
        case 'picture': {
          const mk = String(a.mark ?? '');
          if (mk) picCount[mk] = (picCount[mk] ?? 0) + 1;
          if (a.src) out.push({ pic: { componentId: a.paperComponentId || a.id || undefined, ...(a.placement ? { placement: paperPlacement(a.placement) } : {}), caption: runsOf(node.content), src: String(a.src), ...picPaperSize(a), label: mk ? listLabel(picCount[mk], mk) : '', alt: String(a.alt ?? ''), key: picKey(String(a.src), a.crop, a.filter), crop: a.crop || undefined, filter: a.filter || undefined, ...(a.bw ? { bw: String(a.bw) } : {}), tags: Array.isArray(a.tags) && a.tags.length ? a.tags.filter((t: { text?: string }) => t.text?.trim()).map((t: { id?: string; x: number; y: number; text: string }) => { const d = t.id ? richWordsOf(a, `tags.${t.id}`) : null; return d ? { ...t, runs: runsOf(inlineOf(d)) } : t; }) : undefined } });
          break;
        }
        default:
          if (node.content) out.push(...runsOf(node.content));
          else if (node.type === 'mention') out.push({t:'@'+String(a.label || 'colleague')});
          else if (node.type === 'lessonLink') out.push({t:String(a.label || a.title || 'Linked activity')});
          else if (node.type === 'activityRef') { const v = resolveRef(a as RefAttrs, null); out.push({ t: refText(v), aref: v }); }
          else if (node.type === 'ipa') String(a.text ?? '').trim() && out.push({ ipa: { text: String(a.text ?? ''), accent: String(a.accent ?? 'RP'), show: !!a.showAccent } });
          else if (node.type === 'stress') out.push({ stress: { syl: (a.syllables ?? []) as string[], on: Number(a.stressed ?? 0), style: String(a.style ?? 'box') } });
          else if (node.type === 'plink') out.push({ t: a.k === 'pause' ? ' | ' : a.k === 'stop' ? ' || ' : ['j', 'w', 'r'].includes(a.k) ? `‿/${a.k}/‿` : '‿', pl: { k: String(a.k ?? 'link'), s: String(a.s ?? 'under') } });
          else if (node.type === 'phonChart' || node.type === 'phonCard') out.push({ t: node.type === 'phonCard' ? ` /${String(a.sound ?? '')}/ ` : ' [phonemic chart] ', phon: { type: node.type, a: a as Record<string, unknown> } });
          else if (node.type === 'subst') ((a.options ?? []) as string[]).some((o) => o.trim()) && out.push({ t: ` | ${((a.options ?? []) as string[]).join(' / ')} | `, subs: (a.options ?? []) as string[] });
          else if (node.type === 'mergeField') out.push(...runsOf([{ type: 'text', text: fieldText(node), marks: fieldMarks(node) }]));
          else if (node.type === 'equation') out.push({ math: { source: String(a.source ?? ''), display: !!a.display } });
          else if (node.type === 'icon') out.push({ icon: { name: String(a.name ?? ''), tone: String(a.tone ?? 'ink') } });
          else if (node.type === 'sym') out.push({ sym: { text: String(a.text ?? ''), shape: String(a.shape ?? 'box'), tone: String(a.tone ?? 'ink') } });
      }
      if (a.noCorrectAnswer) { answers.splice(beforeAnswers); marks = beforeMarks; }
    }
    return out;
  };
  // An element's own field with its marks (src/editor/richWords.ts), or its plain words.
  const richOr = (attrs: Record<string, unknown>, field: string, plain: string): Run[] => {
    const d = richWordsOf(attrs, field);
    return d ? runsOf(inlineOf(d)) : [{ t: plain }];
  };
  // One part of a list learners see in another order (src/lib/richWordsKey.ts wordKey), with its marks.
  const wordRuns = (attrs: Record<string, unknown>, list: string, words: string): Run[] | null => {
    const d = richWordOf(attrs, list, words);
    return d ? runsOf(inlineOf(d)) : null;
  };
  const listOr = (attrs: Record<string, unknown>, list: string, words: string): Run[] => wordRuns(attrs, list, words) ?? [{ t: words }];
  // Fields of an element that have marks, as runs (a clock's prompt, a calendar's title), for the paper drawing.
  const richOf = (attrs: Record<string, unknown>, fields: string[]): { rich?: Record<string, Run[]> } => {
    const out: Record<string, Run[]> = {};
    for (const f of fields) { const d = richWordsOf(attrs, f); if (d) out[f] = runsOf(inlineOf(d)); }
    return Object.keys(out).length ? { rich: out } : {};
  };
  // A box of words, with their marks when any has them.
  const boxOf = (words: string[], label: string, attrs: Record<string, unknown>, list: string): Block => {
    const rich = words.map((w) => wordRuns(attrs, list, w));
    return { kind: 'box', words, label, ...(rich.some(Boolean) ? { rich } : {}) };
  };
  // What is in a cell of a table. Lines of text are runs. A list or a question keeps its parts, each on a line of its
  // own, with its bullet or number.
  const cellParts = (content: JSONContent[]): { runs: Run[]; blocks: Block[] | null } => {
    const lines = (all: Run[][]) => all.flatMap((r, k) => [...(k ? [{ t: '\n' }] : []), ...r]);
    if (content.every((c) => c.type === 'paragraph' || c.type === 'heading')) return { runs: lines(content.map((c) => runsOf(c.content))), blocks: null };
    const outer = cur, own: Block[] = [];
    cur = own;
    content.forEach((c) => walk(c));
    cur = outer;
    let nth = 0;
    const said = (b: Block): Run[][] => {
      if (b.kind === 'live' || b.kind === 'callout' || b.kind === 'subtask') return b.blocks.flatMap(said);
      if (b.kind === 'box') return [[{ t: b.words.join('   ') }]];
      if (b.kind !== 'p') return [];
      nth = b.list === 'number' ? nth + 1 : 0;
      const mark = b.list === 'bullet' && b.mark === undefined ? '•' : b.list === 'number' ? b.mark ?? `${nth}.` : '';
      return [[...(mark ? [{ t: mark + ' ' }] : []), ...b.runs]];
    };
    return { runs: lines(own.flatMap(said)), blocks: own };
  };
  // The pieces of a reading look, without the ones still empty, each with the lines it holds.
  const pieces = (box: JSONContent, put: (n: JSONContent) => void, out: Block[]) => {
    const style = String(box.attrs?.style), m = moreOf(box.attrs);
    let items = 0, results = 0;
    for (const p of box.content ?? []) {
      if (p.type === 'blockquote') { const from = out.length; put(p); const said = out.splice(from); if (said.length) out.push({ kind: 'callout', label: '', tone: 'grey', symbol: '', style: 'quote', blocks: said, part: { kind: 'quote', style, src: '', alt: '', n: 0 } }); continue; }
      if (p.type !== 'textBoxPart') { if (!isBlank(p)) put(p); continue; }
      const result = p.attrs?.kind === 'result';
      const n = result ? ++results : isBlank(p) ? 0 : ++items;
      if (isBlank(p) || (result && (style !== 'quiz' || m.results === false))) continue;
      const own: Block[] = [], outer = cur;
      cur = own;
      for (const l of p.content ?? []) {
        if (l.type !== 'boxLine') { if (!isBlank(l)) walk(l); continue; }
        const as = String(l.attrs?.as ?? 'title');
        if (isBlank(l) || lineOff(style, as, m)) continue;
        const sign = as === 'price' ? pricePrefix(plainWords(l), m) : '';
        cur.push({ kind: 'p', runs: [...(sign ? [{ t: sign }] : []), ...runsOf(l.content)], as });
      }
      cur = outer;
      const said = (p.content ?? []).filter((l) => l.type === 'boxLine');
      out.push({ kind: 'callout', label: '', tone: 'grey', symbol: '', style: 'part', blocks: own, part: { kind: result ? 'result' : 'item', style, src: boxPhoto(p), alt: String(p.attrs?.alt ?? ''), n, noTitle: !said.some((l) => l.attrs?.as === 'title' && !isBlank(l)), ...(style === 'ads' && m.strips ? { contact: plainWords([...said].reverse().find((l) => l.attrs?.as === 'note')).trim() } : {}) } });
    }
  };
  const walkRaw = (node: JSONContent, list?: 'bullet' | 'number', mark?: string) => {
    const a = node.attrs ?? {};
    // A whole question as an example: printed as usual, numbered 0, with its answer written in.
    if (a.example && ['mcq', 'match', 'order', 'writing', 'pq'].includes(node.type ?? '') && !(node.type === 'pq' && a.kind === 'speaking')) {
      const n0 = n;
      const m0 = marks;
      const al = answers.length;
      const cl = cur.length;
      n = -1; // its own numbers, from 0, as on screen
      walk({ ...node, attrs: { ...a, example: false } }, list, mark);
      const got = answers.splice(al);
      n = n0;
      marks = m0;
      const made = cur.splice(cl).filter((b) => b.kind !== 'lines');
      cur.push(...made);
      const ans = node.type === 'writing' ? String(a.model ?? '') : got.map((x) => x.text.replace(/^Model: /, '')).join('; ');
      if (ans) cur.push({ kind: 'p', runs: [{ t: 'Example: ', italic: true }, { t: ans, ex: true }] });
      return;
    }
    switch (node.type) {
      case 'picture':
      case 'phonChart':
      case 'phonCard':
      case 'inlineMedia':
        cur.push({kind:'p',runs:runsOf([node])});
        return;
      case 'paragraph': {
        if (photoLine(node)) return; // the credits are at the end of the lesson (pictureCredits.ts)
        const runs = runsOf(node.content);
        const questionRuns = runs.filter(run => run.num !== undefined);
        if (questionRuns.length === 1 && runs.some(run => run.stack)) {
          const marker = questionRuns[0];
          runs.splice(runs.indexOf(marker), 1);
          const hasQuestionText = runs.some(run => !!run.t?.trim());
          const previous = cur[cur.length - 1];
          // The question sentence can be its own paragraph immediately before a
          // paragraph containing only A/B/C choices. Keep the number with that sentence.
          if (!hasQuestionText && previous?.kind === 'p' && previous.runs.some(run => !!run.t?.trim())
            && !previous.runs.some(run => run.num !== undefined || run.stack)) previous.runs.unshift(marker);
          else runs.unshift(marker);
        }
        // A line with a picture set to Centre or Right prints that way too.
        const placed = (node.content ?? []).find((child) => child.type === 'picture' && (child.attrs?.align === 'center' || child.attrs?.align === 'right'))?.attrs?.align as 'center' | 'right' | undefined;
        if (runs.length) cur.push({ kind: 'p', runs, list, mark, ...(placed && !list ? { align: placed } : {}) });
        return;
      }
      case 'dialogue': {
        // On paper: one line under the other, each with its speaker in bold.
        const sp: string[] = Array.isArray(a.speakers) && a.speakers.length ? a.speakers : ['A', 'B'];
        (node.content ?? []).forEach((ln, k) => {
          const who = sp[Number(ln.attrs?.who) || 0] ?? '';
          if (lessonStyle === 'young') {
            cur.push({ kind: 'callout', label: who, tone: Number(ln.attrs?.who) % 2 ? 'sand' : 'sky', symbol: '', style: 'speech', box: { style: 'speech', tone: Number(ln.attrs?.who) % 2 ? 'sand' : 'sky', label: who, side: Number(ln.attrs?.who) % 2 ? 'right' : 'left' }, blocks: [{ kind: 'p', runs: runsOf(ln.content), list, mark: k === 0 ? mark : list ? '' : undefined }] });
          } else {
          cur.push({ kind: 'p', runs: [{ t: who + '   ', bold: true }, ...runsOf(ln.content)], list, mark: k === 0 ? mark : list ? '' : undefined });
          }
        });
        return;
      }
      case 'heading':
        cur.push({ kind: 'p', runs: [{ t: text(node), bold: true }], heading: true });
        return;
      case 'bulletList':
        node.content?.forEach((li) => li.content?.forEach((c, k) => walk(c, 'bullet', k ? '' : undefined)));
        return;
      case 'orderedList': {
        // Keep the teacher's start and style: 4, 5, 6 · d, e, f · iv, v, vi
        const start = listStart.get(node) ?? (typeof a.start === 'number' ? a.start : 1);
        node.content?.forEach((li, i) => {
          const label = listLabel(start + i, String(a.listType ?? '1'));
          // The line's number is its questions' number, however many there are (questionNumbers.ts).
          li.content?.forEach((child, k) => walk(child, 'number', k ? '' : label + '.'));
        });
        return;
      }
      case 'table': {
        // Plain text for puzzles; the formatting (bold, colours…) for the print and Word.
        const parts = (node.content ?? []).map((r) => (r.content ?? []).map((c) => cellParts(c.content ?? [])));
        const structure = (node.content ?? []).map((row) => (row.content ?? []).map((cell) => ({ header: cell.type === 'tableHeader', colspan: Math.max(1, Number(cell.attrs?.colspan) || 1), rowspan: Math.max(1, Number(cell.attrs?.rowspan) || 1) })));
        const rows = (node.content ?? []).map((r, ri) => (r.content ?? []).map((c, ci) => (parts[ri][ci].blocks ? parts[ri][ci].runs.map((x) => x.t ?? '').join('') : text(c)).trim()));
        const cellBlocks = parts.some((r) => r.some((p) => p.blocks)) ? { cellBlocks: parts.map((r) => r.map((p) => p.blocks)) } : {};
        cur.push({ kind: 'table', table: node as TableLike, structure, rows, cells: parts.map((r) => r.map((p) => p.runs)), ...cellBlocks });
        return;
      }
      case 'match': {
        // Each row is a question, numbered on from the questions before it, as on screen.
        // A learner's copy without the key has the two sides as they saw them, and no pairs.
        const open = !Array.isArray(a.pairs) && Array.isArray(a.left);
        const pairs: { left: string; right: string }[] = open ? (a.left as unknown[]).map((left) => ({ left: String(left ?? ''), right: '' })) : a.pairs ?? [];
        const extras: string[] = a.extras ?? [];
        // The options have the letters they have on screen.
        const right = open ? ((a.right ?? []) as unknown[]).map(String).filter((x) => x.trim()) : matchOptions(pairs.filter((p) => p.left.trim() || p.right.trim()).map((p) => p.right), extras, String(a.id ?? 'ws'));
        numbered(a);
        const first = n;
        n += Math.max(1, pairs.length) - 1;
        marks += pairs.length;
        answers.push({ n: first, letters: true, ...(pairs.length > 1 ? { label: `${first}–${first + pairs.length - 1}` } : {}), text: open ? '' : pairs.map((p, i) => `${first + i} ${LET[right.indexOf(p.right)]}`).join(', ') });
        const rows = own(a.id)?.rows;
        const leftRuns = pairs.map((p) => wordRuns(a, 'left', p.left)), rightRuns = right.map((r) => wordRuns(a, 'right', r));
        cur.push({ kind: 'match', n: first, left: pairs.map((p) => p.left), right, ...(open ? {} : keyed(a, { key: pairs.map((p) => LET[right.indexOf(p.right)] ?? '') })), ...(leftRuns.some(Boolean) ? { leftRuns } : {}), ...(rightRuns.some(Boolean) ? { rightRuns } : {}), ...(rows ? { mine: pairs.map((_, i) => (rows[i] && right.includes(rows[i]) ? LET[right.indexOf(rows[i])] : '')) } : {}) });
        return;
      }
      case 'mcq': {
        numbered(a);
        const options: string[] = Array.isArray(a.options) ? a.options : [];
        const picks = own(a.id)?.picks ?? [];
        const marked = options.map((_, i) => (richWordsOf(a, `options.${i}`) ? runsOf(inlineOf(richWordsOf(a, `options.${i}`))) : null));
        cur.push({ kind: 'p', runs: [...numOf(a), ...richOr(a, 'prompt', String(a.prompt || (ask ? '' : 'Choose an answer.'))), { stack: options.map((option, i) => `${UP[i]}  ${option}`), ...(marked.some(Boolean) ? { stackRuns: marked } : {}), ...(picks.length ? { picked: picks } : {}), ...(options[a.correct] ? keyed(a, { right: [Number(a.correct)] }) : {}) }], list, mark });
        if (options[a.correct]) answer(a, options[a.correct]);
        return;
      }
      case 'tt': {
        const kind = a.kind as TTKind;
        const def = kind === 'custom' ? a.def : DEVELOPMENT_FORMS[kind];
        const mine = own(a.id);
        // The trainer's questions are blank lines until the trainer has done them, whatever was typed there before.
        const form = { kind, mode: a.mode, def, trainer: a.trainer };
        const data: Record<string, string> = { ...fieldsOf(form, { ...(a.data || {}), ...(mine?.fields ?? {}) }, 'trainee'), ...fieldsOf(form, mine?.trainer, 'trainer') };
        const title = a.title || def?.name || TT_KINDS.find(entry => entry.k === kind)?.label || 'Training form';
        cur.push({kind:'p',heading:true,runs:a.title ? richOr(a,'title',String(title)) : [{t:String(title)}]});
        // The trainer's words with their marks (data.<field> in richWords), as the form shows them.
        const field = (key:string,label:string,value = data[key]) => {
          cur.push({kind:'p',runs:[{t:label,bold:true},{t:' '},...(value && value === data[key] && value === a.data?.[key] ? richOr(a,'data.'+key,String(value)) : [{t:String(value || '________________')}])]});
        };
        if (def) {
          for (const f of (def.fields || []) as TTField[]) field(f.id,f.label,f.kind === 'check' && data[f.id] === 'yes' ? 'Yes' : data[f.id]);
        } else if (kind === 'observe') {
          field('who','Teacher observed'); field('by','Observer'); field('when','Lesson and date');
          for (const group of CRITERIA) for (const item of group.items) {
            field('r.'+item.id,item.t,OBSERVED[Number(data['r.'+item.id] ?? -1)] || '');
            field('c.'+item.id,'Evidence');
          }
          field('strengths','Strengths'); field('actions','Action points');
        } else if (kind === 'plan') {
          field('aim','Main aim'); field('subaims','Subsidiary aims'); field('level','Level and length'); field('assume','Assumptions');
          for(let i=0;i<Math.min(100,Math.max(1,Number(data.n)||1));i++) {
            for(const [key,label] of Object.entries({stage:'Stage',aim:'Stage aim',proc:'Procedure',int:'Interaction',time:'Time'})) field('s'+i+'.'+key,label);
          }
        } else {
          const fields = kind === 'loop' ? {tech:'The technique',why:'What I did, and why',qs:'Questions for you'} : {target:'Target language',context:'Context and model sentence',meaning:'Meaning',form:'Form',pron:'Pronunciation',appropriacy:'Use, register and appropriacy',ccqs:'Concept-checking questions, with answers',problems:'Anticipated problems and solutions'};
          for(const [key,label] of Object.entries(fields)) field(key,label);
        }
        return;
      }
      case 'studioForm': {
        const form = studioDefinition(a.kind);
        cur.push({kind:'p',heading:true,runs:[{t:String(a.title || form?.name || 'Studio form')}]});
        for (const [key,label] of form?.fields || []) {
          cur.push({kind:'p',runs:[{t:label,bold:true},{t:' '+String(a.fields?.[key] || '')}]});
        }
        for (const example of a.examples || []) {
          cur.push({kind:'p',runs:[{t:String(example.text || '')},{t:' '+[example.source,example.location,example.licence].filter(Boolean).join(' · '),italic:true}]});
        }
        return;
      }
      case 'speakingPractice': {
        cur.push({kind:'p',heading:true,runs:a.title ? richOr(a,'title',String(a.title)) : [{t:'Speaking practice'}]});
        // The teacher's words with their marks, as learners see them.
        for (const [field,lead] of [['scenario',''],['focus',''],['learnerRole','Your role: '],['partnerRole','Partner: ']] as const) {
          if(a[field])cur.push({kind:'p',runs:[...(lead ? [{t:lead}] : []),...richOr(a,field,String(a[field]))]});
        }
        return;
      }
      // Word pairs to say to a partner, the sentence, and what to talk about. It needs no answer space.
      case 'pronunciation': {
        const s = sayOf(a), pairs = s.pairs.filter((p) => p.a && p.b);
        if (s.title) cur.push({ kind: 'p', heading: true, runs: [{ t: s.title }] });
        if (pairs.length) {
          cur.push({ kind: 'p', runs: [{ t: 'Say one word from each pair. Your partner points to the word they hear. Then change.' }] });
          cur.push({ kind: 'box', words: pairs.map((p) => `${p.a} / ${p.b}`), label: 'Words' });
        }
        if (s.text) cur.push({ kind: 'p', runs: [{ t: 'Say this sentence, or record it in ELT Suite.' }] }, { kind: 'p', runs: [{ t: s.text, bold: true }] });
        if (s.talk || s.questions.length) cur.push({ kind: 'p', runs: [{ t: s.talk || 'Talk with your partner.' }] });
        s.questions.forEach((q) => cur.push({ kind: 'p', runs: [{ t: q }], list: 'bullet' }));
        return;
      }
      case 'classroomGame': {
        return;
      }
      case 'investigation': {
        const label = 'Language investigation';
        cur.push({kind:'note',text:[label,a.title || a.prompt,'Open the original activity in ELT Suite.'].filter(Boolean).join(' · ')});
        return;
      }
      case 'pdfBlock': {
        cur.push({kind:'p',heading:true,runs:[{t:String(a.title || 'Attached PDF')}]});
        const pages = Array.isArray(a.pages) ? a.pages : [];
        for(let i=0;i<pages.length;i++) {
          const page = (Number(a.first) || 0) + i + 1;
          // Answer boxes are places on the page itself, so on paper they are drawn there and not asked again under it.
          // With answers to show (a learner's own, or the key's on a slide) they are listed under the page.
          const places: object[] = [], onPage = new Set<JSONContent>();
          if (a.src && !t.mine && !t.keyed) for (const c of node.content ?? []) {
            const one = Number(c.attrs?.page || 0) === i ? answerIn(c) : null;
            if (!one) continue;
            const kept = cur; cur = []; walk(c); cur = kept;
            const { x, y, w, h } = c.attrs!;
            onPage.add(c); places.push({ type: 'pdfAnswer', x, y, w, h, writing: one.type === 'writing', n: numbering.listed.has(one.attrs!.id) ? 0 : n });
          }
          if (a.src) {
            const src = 'pdf-page:'+page+':'+a.src;
            const drawings = (node.content || []).filter(c => (['pdfMark','pdfInk','pdfShape'].includes(c.type || '') || (c.type === 'pdfBox' && c.attrs?.art && !c.attrs.key)) && Number(c.attrs?.page || 0) === i).map(c => ({type:c.type,...c.attrs}) as object).concat(places);
            cur.push({kind:'p',runs:[{pic:{src,key:drawings.length ? src+'#'+JSON.stringify(drawings) : src,size:'full',label:'',alt:'Page '+(page + (Number(a.begins) || 0))}}]});
          }
          node.content?.filter(c => c.type === 'pdfBox' && !c.attrs?.key && !onPage.has(c) && Number(c.attrs?.page || 0) === i).forEach(c=>walk(c));
        }
        if (!pages.length) {
          cur.push({kind:'note',text:'Open the attached PDF in ELT Suite.'});
          node.content?.filter(c=>c.type === 'pdfBox' && !c.attrs?.key).forEach(c=>walk(c));
        }
        return;
      }
      case 'wordbank': {
        const box = boxOf([...bank, ...(a.extras ?? [])].sort(abc), 'Words', a, 'word');
        const used: string[] = [];
        const findEx = (x: JSONContent) => { if (x.type === 'dropgap' && x.attrs?.example && x.attrs?.answer) used.push(String(x.attrs.answer)); x.content?.forEach(findEx); };
        if (t.content) findEx(t.content);
        cur.push(used.length && box.kind === 'box' ? { ...box, used } : box);
        return;
      }
      case 'order': {
        numbered(a);
        marks++;
        answer(a, a.sentence ?? '');
        // Without the key a learner's copy has the words as they were mixed for them.
        const words = a.sentence || !Array.isArray(a.words) ? mixed(splitWords(String(a.sentence ?? '')), String(a.id ?? 'ws')) : (a.words as unknown[]).map(String);
        cur.push({ kind: 'p', runs: [...numOf(a), { t: words.join(' / '), italic: true }] });
        const said = own(a.id)?.text;
        cur.push({ kind: 'lines', n, count: 1, ...(said ? { text: said } : {}), ...keyed(a, { ans: String(a.sentence ?? '') }) });
        return;
      }
      case 'writing': {
        numbered(a);
        // Its number is in front of the question before it, as on screen.
        const asked = leads.following.has(a.id) ? cur[cur.length - 1] : undefined;
        if (asked?.kind === 'p' && asked.runs.some((run) => run.t?.trim()) && !asked.runs.some((run) => run.num !== undefined)) asked.runs.unshift(...numOf(a));
        marks += !a.getsBack ? Number(a.points) || 5 : a.getsBack.kind === 'mark' ? outOf(a) : 0;
        answer(a, a.model ? 'Model: ' + a.model : '(marked by the teacher)');
        const min = Number(a.minWords) || 0;
        const rawMax = Number(a.maxWords) || 0;
        const max = rawMax >= min ? rawMax : 0;
        const words = max || min;
        const prompt = min && max ? `${min}–${max} words` : min ? `at least ${min} words` : max ? `up to ${max} words` : undefined;
        // The teacher can choose the number of lines, or none (learners write on their own paper).
        const want = t.print?.lines;
        const said = own(a.id)?.text;
        if (said) cur.push({ kind: 'lines', n, count: typeof want === 'number' && want > 0 ? want : 1, prompt, text: said });
        else if (t.keyed) cur.push({ kind: 'lines', n, count: 0, prompt, ...(a.model ? keyed(a, { ans: String(a.model) }) : {}) });
        else if (want === 0) {
          if (prompt) cur.push({ kind: 'note', text: prompt });
        } else cur.push({ kind: 'lines', n, count: typeof want === 'number' ? want : Math.min(14, Math.max(5, Math.ceil(((words as number) || 100) / 12))), prompt });
        return;
      }
      case 'pq': {
        const kind = a.kind as PackKind;
        const d = a.data ?? {};
        if (kind === 'speaking') {
          cur.push({ kind: 'p', runs: [{ t: 'Speaking: ', bold: true }, ...richOr(a, 'prompt', String(d.prompt ?? '')).map((r) => (r.t !== undefined && !r.bold ? { ...r, bold: !richWordsOf(a, 'prompt') } : r))] });
          const imgs = ((d.images ?? []) as unknown[]).map((x) => (typeof x === 'string' ? x : String((x as { src?: string })?.src ?? ''))).filter(Boolean);
          if (imgs.length) cur.push({ kind: 'p', runs: imgs.map((src) => ({ pic: { src, size: String(d.imageSize ?? (imgs.length > 1 ? 'm' : 'l')), label: '' } })) });
          (d.questions ?? []).filter(Boolean).forEach((q: string) => cur.push({ kind: 'p', runs: listOr(a, 'q', q), list: 'bullet' }));
          return;
        }
        numbered(a);
        // A learner's copy without the key is already split: print it as they see it.
        const { pub, key } = a.printPub ? { pub: d, key: null } : splitPack(kind, d, String(a.id ?? 'ws')); // the same order, letters and grid as on screen
        // On paper sentences have letters, and learners write the letters in order.
        if (key) answer(a, kind === 'sentences' ? (key.order as number[]).map((i) => UP[i]).join(', ') : packAnswerText({ kind: 'pack', t: kind, k: key }, pub));
        if (key) marks += Math.max(1, scorePack({ kind: 'pack', t: kind, k: key }, undefined).max);
        const pre = numOf(a);
        const firstMade = cur.length;
        switch (kind) {
          case 'fix':
            cur.push({ kind: 'p', runs: [...pre, { t: 'Find and correct the mistake: ' }, ...richOr(a, 'sentence', String(d.sentence ?? (Array.isArray(d.toks) ? d.toks.join(' ') : '')))] });
            cur.push({ kind: 'lines', n, count: 1 });
            break;
          case 'categorise':
            cur.push({ kind: 'p', runs: [...pre, { t: 'Put each word in the right column.' }] });
            cur.push(boxOf(pub.items, 'Words', a, 'item'));
            cur.push({ kind: 'table', head: true, rows: [pub.cats, ...Array.from({ length: Math.max(3, Math.ceil(pub.items.length / Math.max(1, pub.cats.length)) + 1) }, () => pub.cats.map(() => ''))], ...((pub.cats as string[]).some((c) => wordRuns(a, 'cat', c)) ? { cells: [(pub.cats as string[]).map((c) => listOr(a, 'cat', c))] } : {}) });
            break;
          case 'transform':
            cur.push({ kind: 'p', runs: [...pre, ...richOr(a, 'first', String(d.first ?? ''))] });
            cur.push({ kind: 'p', runs: [...richOr(a, 'before', String(d.before ?? '')), { t: ' ' }, { blank: 24 }, { t: ' ' }, ...(d.keyWord ? [{ t: String(d.keyWord).toUpperCase(), bold: true, kw: true, stem: true }, { t: ' ' }] : []), ...richOr(a, 'after', String(d.after ?? ''))] });
            if (packWordRange(d)) cur.push({ kind: 'note', text: packWordRange(d) });
            break;
          case 'highlight': {
            const instr: Run[] = richWordsOf(a, 'instruction') ? richOr(a, 'instruction', '') : [{ t: String(d.instruction ?? ''), bold: true }];
            if(pub.format==='dialogue'&&Array.isArray(pub.turns)){cur.push({kind:'p',runs:[...pre,...instr]});pub.turns.forEach((turn:{speaker:string;start:number;end:number})=>cur.push({kind:'p',runs:[{t:turn.speaker?turn.speaker+': ':'',bold:true},{t:highlightText(pub,turn.start,turn.end)}]}));}
            else cur.push({ kind: 'p', runs: [...pre, ...instr, { t: ' ' }, { t: highlightText(pub) }] });
            break;
          }
          case 'sentences':
            cur.push({ kind: 'p', runs: [...pre, { t: 'Put in the right order:', bold: true }] });
            pub.items.forEach((s: string, i: number) => cur.push({ kind: 'p', runs: [{ ol: UP[i] }, ...listOr(a, 'item', s)] }));
            cur.push({ kind: 'lines', n, count: 1 });
            break;
          case 'label':
            cur.push({ kind: 'p', runs: [...pre, { t: 'Write the right label next to each number.' }] });
            if (pub.image) cur.push({ kind: 'p', runs: [{ pic: { src: String(pub.image), size: String(d.imageSize ?? 'full'), label: '', pts: pub.points.map((p: { x: number; y: number }) => ({ x: p.x, y: p.y })) } }] });
            cur.push(boxOf(pub.labels, 'Labels', a, 'label'));
            cur.push({ kind: 'p', runs: pub.points.flatMap((_: unknown, i: number) => [{ t: `${i ? '    ' : ''}${i + 1} ` }, { blank: 12 }]) });
            break;
          case 'odd':
            cur.push({ kind: 'p', runs: [...pre, { t: 'Circle the odd one out.' }] });
            cur.push(boxOf(pub.words, 'Odd one out', a, 'word'));
            break;
          case 'gapped':
            cur.push({ kind: 'p', runs: [...pre, { t: String(pub.text ?? '').replace(/\{\{(\d+)\}\}/g, ' [ $1 ] ') }] });
            pub.options.forEach((o: string, i: number) => cur.push({ kind: 'p', runs: [{ ol: UP[i] }, ...listOr(a, 'sent', o)] }));
            break;
          case 'matching': {
            // Each statement is a question, numbered on, as on screen.
            const first = n;
            const st: string[] = pub.statements ?? [];
            n += Math.max(0, st.length - 1);
            // Its answers have the numbers the statements have on the page (“3 B · 4 A”).
            if (key) Object.assign(answers[answers.length - 1], { letters: true, ...(st.length > 1 ? { label: `${first}–${first + st.length - 1}` } : {}), text: answers[answers.length - 1].text.replace(/(^| · )(\d+)(?= )/g, (_, gap: string, i: string) => gap + (first + Number(i) - 1)) });
            const names = (pub.names ?? []) as string[];
            // Letters that stand for people or things: the list learners choose from, as on screen.
            if (names.some(Boolean)) cur.push({ kind: 'callout', label: '', tone: 'neutral', symbol: '', style: 'names', blocks: (pub.options as string[]).map((o, i): Block => ({ kind: 'p', runs: [{ ol: o }, ...richOr(a, `names.${i}`, names[i] ?? '')] })) });
            else cur.push({ kind: 'p', runs: [{ t: 'Options: ', bold: true }, ...(pub.options as string[]).flatMap((o: string, i: number) => [...(i ? [{ t: '   ' }] : []), { t: o, bold: true }])] });
            st.forEach((s: string, i: number) => cur.push({ kind: 'p', runs: [{ num: first + i }, ...listOr(a, 'st', s), { t: ' ' }, { blank: 4 }] }));
            break;
          }
          case 'dictation':
            cur.push({ kind: 'p', runs: [...pre, { t: `Dictation (${pub.count} words): your teacher reads the sentence.` }] });
            cur.push({ kind: 'lines', n, count: 2 });
            break;
          case 'pairs':
          {
            // Each pair is a question, numbered on, as on screen.
            const first = n, count = pub.items.length;
            n += Math.max(0, count - 1);
            if (key && count > 1) answers[answers.length - 1].label = `${first}–${first + count - 1}`;
            cur.push({ kind: 'p', runs: [{ t: 'Circle the word you hear.' }] });
            pub.items.forEach((it: { options: string[] }, i: number) => cur.push({ kind: 'p', runs: [...(pre.length ? [{ num: first + i }] : []), { t: it.options.join(' / ') }] }));
            break;
          }
          case 'crossword': {
            const rows: string[][] = Array.from({ length: pub.rows }, () => Array(pub.cols).fill('■'));
            pub.clues.forEach((c: { n: number; dir: string; row: number; col: number; len: number }) => {
              // A word that crosses the start of another leaves its number there.
              for (let i = 0; i < c.len; i++) { const row = rows[c.dir === 'across' ? c.row : c.row + i], at = c.dir === 'across' ? c.col + i : c.col; if (i === 0) row[at] = String(c.n); else if (row[at] === '■') row[at] = ' '; }
            });
            cur.push({ kind: 'p', runs: [...pre, { t: 'Crossword', bold: true }] });
            // No words yet (a new crossword, or one whose answers have not arrived): no grid to draw.
            if (rows.length) cur.push({ kind: 'table', rows: [rows[0].map(() => ''), ...rows] });
            (['across', 'down'] as const).forEach((dir) => {
              const list = pub.clues.filter((c: { dir: string }) => c.dir === dir).sort((a: { n: number }, b: { n: number }) => a.n - b.n);
              if (list.length) cur.push({ kind: 'p', runs: [{ t: dir[0].toUpperCase() + dir.slice(1) + ': ', bold: true }, { t: list.map((c: { n: number; clue: string; len: number }) => `${c.n} ${c.clue} (${c.len})`).join('  ·  ') }] });
            });
            break;
          }
          case 'wordsearch': {
            const rows: string[][] = Array.from({ length: pub.size }, (_, r) => (pub.grid as string[]).slice(r * pub.size, (r + 1) * pub.size));
            cur.push({ kind: 'p', runs: [...pre, { t: 'Word search', bold: true }] });
            if (rows.length) cur.push({ kind: 'table', rows: [rows[0].map(() => ''), ...rows] });
            if ((pub.clues ?? []).length) cur.push({ kind: 'p', runs: [{ t: 'Find: ', bold: true }, { t: pub.clues.map((c: { clue: string; len: number }) => `${c.clue} (${c.len})`).join('  ·  ') }] });
            break;
          }
          case 'snake': {
            // The letters wind across the page; learners circle the words.
            cur.push({ kind: 'p', runs: [...pre, { t: `Find ${pub.count} ${pub.count === 1 ? 'word' : 'words'} in the snake and circle them.` }] });
            cur.push({ kind: 'snake', letters: String(pub.letters ?? '') });
            if (pub.clues?.length) pub.clues.forEach((c: { clue: string; len: number }, i: number) => cur.push({ kind: 'p', runs: [{ t: `${i + 1}  `, bold: true }, { t: `${c.clue} (${c.len})` }] }));
            break;
          }
        }
        if (t.keyed && key && !a.noCorrectAnswer) keyPack(kind, cur.slice(firstMade), pub, key);
        return;
      }
      case 'picturePanels': {
        // Each panel's picture and words, with its badge, bubble and “You” line.
        const pa = panelsAttrs(a);
        const prev = cur;
        const panels = (node.content ?? []).map((panel) => {
          const inner: Block[] = [];
          cur = inner;
          panel.content?.forEach((c) => walk(c));
          return { badge: String(panel.attrs?.badge ?? ''), bubble: String(panel.attrs?.bubble ?? ''), reply: !!panel.attrs?.reply, blocks: inner };
        });
        cur = prev;
        cur.push({ kind: 'panels', look: pa.look, cols: pa.cols, panels });
        return;
      }
      case 'textBox':
      case 'reveal':
      case 'revealBox': {
        // A reveal box is closed until a learner opens it, so what it hides goes with the answers, not on the
        // learners' page, unless the teacher chose the page (On paper, in its settings). Collab prints it open.
        if (emptyWordBox(node)) return;
        const closed = node.type !== 'textBox' && !t.openBoxes && a.paper !== 'page';
        // A question in it is still one of the task's questions: it prints where it stands, with its number, and only its
        // answer is in the key. The rest of the box (the hint, the ending) stays closed.
        const asks = (x: JSONContent) => questionIds(x).length > 0, asked = closed && asks(node);
        if (closed && !t.keyed) {
          const words = (x: JSONContent): string => x.text ?? (x.content ?? []).map(words).filter(Boolean).join(['doc', 'reveal', 'revealBox', 'bulletList', 'orderedList', 'listItem', 'table', 'tableRow'].includes(x.type ?? '') ? ' ' : '');
          const hidden = asked ? { ...node, content: (node.content ?? []).filter((c) => !asks(c)) } : node;
          if (asked) node.content?.forEach((c) => { if (asks(c)) walk(c); });
          const text = words(hidden).replace(/\s+/g, ' ').trim();
          if (text) answers.push({ n: 0, label: String(a.label ?? a.title ?? '').trim() || 'Answer', text });
          return;
        }
        const inner: Block[] = [];
        const prev = cur, before = [n, marks, answers.length] as const;
        cur = inner;
        if (node.type === 'textBox' && isReading(a.style)) pieces(node, (c) => walk(c), inner);
        else node.content?.forEach((c) => walk(c));
        cur = prev;
        // What is closed has no numbers on paper, so it takes none here.
        if (closed && !asked) { [n, marks] = before; answers.splice(before[2]); }
        // A headline or a photo alone is still something to print in a reading look.
        if (inner.length || (node.type === 'textBox' && isReading(a.style) && (String(a.label ?? '').trim() || a.src))) cur.push({ kind: 'callout', label: String(a.label ?? (node.type !== 'textBox' ? a.title ?? '' : '')), tone: String(a.tone ?? 'grey'), symbol: String(a.symbol ?? ''), style: String(a.style ?? 'box'), blocks: inner, ...(node.type === 'textBox' ? { box: a } : {}), ...(node.type === 'reveal' && richWordsOf(a, 'label') ? { labelRuns: richOr(a, 'label', '') } : {}), ...(closed ? { closed } : {}) });
        return;
      }
      case 'communicativeActivity': {
        // Its cards are the teacher's, and haven't been read yet (splitKey): nothing to print until they are here.
        if (node.attrs?.sealed) return;
        const config = configFromNode(node); activities.push(config);
        if (!t.keyed) cur.push({ kind: 'activity', at: activities.length - 1 });
        // Hangman words, both crossword halves, a maze's way out, right matches and corrections go to the answer key, for the teacher only.
        for (const entry of [...gameAnswerKey(config), ...activityAnswerKey(config)]) answers.push({ n: 0, ...entry });
        for (const item of config.items) {
          activityBlocks[item.id] = flattenTask({title: '',content: {type: 'doc',content: item.content ?? []}, keyed: t.keyed},lessonStyle).blocks;
          // Words with their marks on cards and squares (src/communicative/richFields.ts): each field, and
          // each part of a list (“options.0”), as runs printed in place of the plain words.
          const parts = richParts(item, config.kind), out: Record<string, Run[]> = {};
          for (const [key, nodes] of Object.entries(parts)) {
            out[key] = runsOf(nodes);
            const list = LIST_FIELDS[key], plain = key === 'options' ? item.options : key === 'taboo' ? item.taboo : key === 'useful' ? (item.useful ?? '').split('\n').filter(Boolean) : undefined;
            if (list && plain) splitInline({ type: 'doc', content: [{ type: 'paragraph', content: nodes }] }, list, plain.length)?.forEach((part, n) => { out[`${key}.${n}`] = runsOf(part); });
          }
          if (Object.keys(out).length) activityRuns[item.id] = out;
        }
        // Four-sided tiles: the pairs that should touch go in the answer key.
        if (config.kind === 'tiles') { const text = tilesKeyText(config); if (text) answers.push({ n: 0, label: 'Tiles', text }); }
        // Snap: the groups of matching cards.
        if (config.kind === 'snap') { const text = snapKeyText(config); if (text) answers.push({ n: 0, label: 'Snap', text }); }
        return;
      }
      case 'randomPick': {
        // cards, wheels and boxes print as cut-out cards on their own sheet
        const cards: CutCard[] = [];
        const prev = cur;
        node.content?.forEach((c, i) => {
          const inner: Block[] = [];
          cur = inner;
          c.content?.forEach((x) => walk(x));
          const named = c.attrs?.title && (c.attrs?.titleDoc as JSONContent | null)?.content?.length ? runsOf(inlineOf(c.attrs.titleDoc as JSONContent)) : null;
          cards.push({ title: String(c.attrs?.title || `Card ${i + 1}`), blocks: inner, ...(named ? { titleRuns: named } : {}) });
        });
        cur = prev;
        cutouts.push({ mode: String(a.mode ?? 'cards'), symbol: String(a.symbol ?? ''), cards });
        return;
      }
      case 'miniGame':
      {
        // Minigames don't print. A sheet says Game 1, and the lesson's one QR code opens it. A slide still shows its board.
        const mini = a.mini as { title?: string; game?: string } | null;
        if (!t.keyed) return void cur.push({ kind: 'media', id: String(a.id ?? ''), title: mini?.title?.trim() || miniName((mini?.game ?? 'bridge') as Parameters<typeof miniName>[0]), video: false, mode: 'none', mini: true });
        const game = minigameOnPaper(a, n, runsOf);
        cur.push(...game.blocks); answers.push(...game.answers);
        n += game.count; onPaper += game.count; marks += game.count;
        return;
      }
      case 'flashDeck': {
        // A flashcard set prints as cut-out cards: the front as the card's title, the back under it, with
        // their language marks (word and sentence stress, weak forms, linking…) as the lesson shows them.
        const deck = a.deck as { cfg?: { front?: string[]; back?: string[]; fields?: { id: string; type: string }[] }; cards?: { f: Record<string, unknown> }[] } | null;
        const textOf = (v: unknown): string => typeof v === 'string' ? (v.startsWith('data:') || /^https?:/.test(v) ? '' : v) : v && typeof v === 'object' ? [String((v as { text?: string }).text ?? ''), ...(((v as { content?: unknown[] }).content ?? []).map(textOf))].join(' ').replace(/\s+/g, ' ').trim() : '';
        const shown = (id: string) => !['image', 'audio'].includes(deck?.cfg?.fields?.find((x) => x.id === id)?.type ?? '');
        const side = (f: Record<string, unknown>, ids: string[] = []) => ids.map((id) => (shown(id) ? textOf(f[id]) : '')).filter(Boolean).join(' · ');
        const marked = (v: unknown) => !!v && typeof v === 'object' && /"marks"|"type":"(?!doc"|paragraph"|text")/.test(JSON.stringify(v));
        const sideRuns = (f: Record<string, unknown>, ids: string[] = []): Run[] | null => {
          const parts = ids.filter((id) => shown(id) && textOf(f[id]));
          if (!parts.some((id) => marked(f[id]))) return null;
          return parts.flatMap((id, i) => [...(i ? [{ t: ' · ' }] : []), ...(marked(f[id]) ? ((f[id] as JSONContent).content ?? []).flatMap((p, k) => [...(k ? [{ t: ' ' }] : []), ...runsOf(p.content)]) : [{ t: textOf(f[id]) }])]);
        };
        const cards = (deck?.cards ?? []).map((c) => {
          const front = sideRuns(c.f, deck?.cfg?.front), back = sideRuns(c.f, deck?.cfg?.back);
          return { title: side(c.f, deck?.cfg?.front), ...(front ? { titleRuns: front } : {}), blocks: [{ kind: 'p', runs: back ?? [{ t: side(c.f, deck?.cfg?.back) }] } as Block] };
        }).filter((c) => c.title || (c.blocks[0] as { runs: Run[] }).runs.some((r) => r.t?.trim() || r.ipa || r.stress));
        if (cards.length) {
          cutouts.push({ mode: 'cards', symbol: '', cards });
          cur.push({ kind: 'p', runs: [{ t: cards.length === 1 ? 'Cut out the card.' : `Cut out the ${cards.length} cards.`, italic: true }] });
        }
        return;
      }
      case 'reflect': {
        const items = ((a.items ?? []) as { type: string; prompt: string; options?: string[]; points?: number; low?: string; high?: string }[]).map((it) => ({ ...it, type: (it.type === 'choice' || it.type === 'checklist' || it.type === 'stars' || it.type === 'faces' || it.type === 'scale' ? it.type : 'text') as FormItem['type'], prompt: String(it.prompt ?? '').replace(/\{name\}|\(name\)/gi, 'your classmate') }));
        if (items.length) cur.push({ kind: 'form', title: String(a.title ?? ''), peer: a.about === 'peer', items });
        return;
      }
      case 'askSurvey': {
        // A survey from Surveys. An anonymous one isn't printed: the page has a place for a name, and handwriting says who it is.
        const items = lessonSurveyForm(a);
        if (a.anonymous) cur.push({ kind: 'p', runs: [{ t: `Answer the survey “${String(a.title || 'Survey')}” on your phone or computer.` }] });
        else if (items.length) cur.push({ kind: 'form', title: String(a.title ?? ''), items });
        return;
      }
      case 'survey': {
        // A scored questionnaire: the questions, then the key learners add their own score up with.
        // Nothing goes to the answer key and there are no marks: a personal answer can't be wrong.
        if (isScored(a)) {
          const form = scoredForm(a);
          if (form.items.length) cur.push({ kind: 'form', title: String(a.title ?? ''), items: form.items, score: form.score });
          return;
        }
        const MAP: Record<string, FormItem['type']> = { scale: 'scale', emoji: 'faces', thumbs: 'thumbs', single: 'choice', multi: 'checklist', rank: 'rank', text: 'text' };
        const items = ((a.questions ?? a.items ?? []) as { type: string; prompt: string; options?: string[]; max?: number; low?: string; high?: string }[]).map((q) => ({ type: MAP[q.type] ?? 'text', prompt: String(q.prompt ?? ''), options: q.options, points: q.type === 'emoji' ? FACES.length : q.max, low: q.low, high: q.high }));
        if (items.length) cur.push({ kind: 'form', title: String(a.title ?? ''), items });
        return;
      }
      case 'board':
        // A message board or post-it wall: the question, and room to write.
        if (a.prompt) cur.push({ kind: 'p', runs: [{ t: String(a.prompt) }] });
        cur.push({ kind: 'lines', n: 0, count: 3 });
        return;
      case 'docPageBreak':
        // The teacher's page break: on paper what follows starts a new page.
        cur.push({ kind: 'pagebreak' });
        return;
      case 'timeline':
        cur.push({ kind: 'timeline', a: a as TlAttrs, ...richOf(a, ['title', 'sentence']) });
        return;
      case 'cueCards': {
        // In place as calm boxes, or as cut-out cards on their own sheet.
        const cue = cueAttrs(a);
        if (cue.print === 'cutout') {
          cutouts.push({ mode: 'cards', symbol: '', cards: cue.cards.map((c) => ({ title: [c.kicker, c.title].filter(Boolean).join(': '), blocks: cueCardText({ ...c, kicker: '', title: '' }).map((t): Block => (t.startsWith('• ') ? { kind: 'p', runs: [{ t: t.slice(2) }], list: 'bullet' } : { kind: 'p', runs: [{ t }] })) })) });
          cur.push({ kind: 'p', runs: [{ t: cue.cards.length === 1 ? 'Cut out the card.' : `Cut out the ${cue.cards.length} cards.`, italic: true }] });
        } else cur.push({ kind: 'cue', attrs: a as Record<string, unknown>, ...richOf(a, cue.cards.flatMap((c) => (['kicker', 'title', 'close', 'note'] as const).map((f) => cueField(c.id, f)))) });
        return;
      }
      case 'calendar': {
        // A calendar question is numbered like any question; its answers go to the answer key.
        const cal = calAttrs(a);
        if (cal.mode !== 'read') {
          numbered(a);
          const key = { ...calKeyOf(cal), ...(isPair(cal) ? { pair: true } : {}) };
          const shared = isPair(cal) ? pairShared(pairFree(cal)) : [];
          const text = isPair(cal) ? (shared.length === 1 ? `Both learners are free: ${pairSlotLabel(cal, shared[0])}` : '') : calendarKeyText(cal, key);
          if (text) answer(a, text);
          marks += scoreCalendar(key, undefined).max;
          cur.push({ kind: 'calendar', attrs: { ...a, slots: cal.slots.map((x: CalSlot) => (x.blank && !x.example ? { ...x, answers: [] } : x)), expect: [] }, ...keyed(a, { full: { ...a, slots: cal.slots.map((x: CalSlot) => (x.blank && !x.example ? { ...x, example: true } : x)) } }), ...(numbering.listed.has(a.id) ? {} : { n }), ...richOf(a, ['title']) });
        } else cur.push({ kind: 'calendar', attrs: a, ...richOf(a, ['title']) });
        return;
      }
      case 'clock': {
        // Set the time is numbered like any question; learners draw the hands and the time goes to the answer key.
        const ck = clockAttrs(a);
        if (ck.mode === 'set') {
          numbered(a);
          const text = a.noCorrectAnswer ? '' : clockKeyText({ kind: 'clock', answer: ck.answer });
          if (text) { answer(a, text); marks += 1; }
          cur.push({ kind: 'clock', attrs: { ...a, answer: '' }, ...(ck.answer ? keyed(a, { full: { ...a, mode: 'show', time: ck.answer } }) : {}), ...(numbering.listed.has(a.id) ? {} : { n }), ...richOf(a, ['prompt']) });
        } else cur.push({ kind: 'clock', attrs: a, ...richOf(a, ['prompt']) });
        return;
      }
      case 'chart':
      case 'map':
        // Drawn as a picture on paper, the same drawing learners see on screen.
        if (a.figure && typeof a.figure === 'object') cur.push({ kind: 'figure', figure: a.figure as Figure, caption: String(a.caption ?? ''), ...richOf(a, ['caption']) });
        return;
      case 'storyboard':
        return; // storyboards were removed
      case 'diagram': {
        // Each box keeps what is in it, gaps and all; the drawing is made around them.
        const prev = cur;
        const cells = (node.content ?? []).map((c) => {
          const inner: Block[] = [];
          cur = inner;
          (c.content ?? []).forEach((k) => walk(k));
          return { label: String(c.attrs?.label ?? ''), blocks: inner, id: (c.attrs?.id as string | null) ?? null, parent: (c.attrs?.parent as string | null) ?? null, ...(c.attrs && richWordsOf(c.attrs, 'label') ? { labelRuns: richOr(c.attrs, 'label', '') } : {}) };
        });
        cur = prev;
        const dLabels: string[] = Array.isArray(a.labels) ? a.labels.map(String) : [];
        const labelRuns = dLabels.map((_, i) => (richWordsOf(a, `labels.${i}`) ? richOr(a, `labels.${i}`, '') : null));
        cur.push({ kind: 'diagram', dkind: String(a.kind ?? 'mind'), title: String(a.title ?? ''), labels: dLabels, cells, ...(richWordsOf(a, 'title') ? { titleRuns: richOr(a, 'title', '') } : {}), ...(labelRuns.some(Boolean) ? { labelRuns } : {}) });
        return;
      }
      case 'drawBoard':
        cur.push({ kind: 'draw', prompt: String(a.prompt ?? '') });
        return;
      case 'collab':
        cur.push({ kind: 'note', text: `${a.title ? a.title + ': ' : ''}a shared document, written together in ELT Suite.` });
        cur.push({ kind: 'lines', n: 0, count: 6 });
        return;
      case 'upload': {
        const kinds = (a.kinds ?? []) as string[];
        const what = kinds.includes('any') || !kinds.length ? 'your file' : kinds.map((k) => ({ documents: 'a document', pictures: 'a photo', sound: 'a recording', video: 'a video' })[k] ?? k).join(' or ');
        // A note with its marks prints them; the line stays a note otherwise.
        if (a.note && richWordsOf(a, 'note')) cur.push({ kind: 'p', runs: [...richOr(a, 'note', String(a.note)), { t: ` Hand in ${what} in ELT Suite.`, italic: true }] });
        else cur.push({ kind: 'note', text: `${a.note ? a.note + ' ' : ''}Hand in ${what} in ELT Suite.` });
        return;
      }
      case 'subTask': {
        // A part of the exercise: a, b, c, each with its own instruction and its questions under it.
        const inner: Block[] = [];
        const prev = cur;
        cur = inner;
        const previousLabel = subtaskLabel;
        const letter = String.fromCharCode(97 + (subN++ % 26));
        subtaskLabel = previousLabel ? previousLabel + '.' + letter : letter;
        node.content?.forEach((c) => walk(c));
        subtaskLabel = previousLabel;
        cur = prev;
        // A task has one instruction now. A paper instruction saved before that still prints in its
        // place, as it always did, until the teacher removes it in the editor.
        const paperOwn = subTaskPaperInstruction(a);
        cur.push({ kind: 'subtask', letter, text: String(paperOwn || a.instr || ''), blocks: inner, ...(!paperOwn && richWordsOf(a, 'instr') ? { runs: richOr(a, 'instr', '') } : {}) });
        return;
      }
      case 'media':
        if (a.media) {
          cur.push({ kind: 'media', id: placeKey(String(a.media), partOf(a)), title: String(a.title || (a.kind === 'video' ? 'Video' : 'Listening')), video: a.kind === 'video', mode: String(a.scriptMode || 'karaoke') });
          mediaUsed.push(placeKey(String(a.media), partOf(a)));
        }
        return;
      case 'dictCut':
        if (a.word || Object.keys(a.data ?? {}).length) cur.push({ kind: 'dict', word: String(a.word ?? ''), d: (a.data ?? {}) as DefData });
        return;
      case 'linkCard':
        if (a.url) cur.push({ kind: 'p', runs: [{ t: '▸ ', bold: true }, { t: String(a.title || a.url), bold: true }, ...(a.title ? [{ t: `  ${a.url}`, italic: true }] : []), ...(a.note ? [{ t: ' · ' }, ...richOr(a, 'note', String(a.note))] : [])] });
        return;
      case 'bankLink':
        cur.push({kind:'note',text:[a.label || a.title || 'Notebook entry',a.bank === 'vocabulary' ? 'Vocabulary bank' : 'Grammar bank'].join(' · ')});
        return;
      case 'image':
        if (a.src) cur.push({ kind: 'p', runs: [{ pic: { src: String(a.src), size: 'l', label: '', alt: String(a.alt ?? '') } }] });
        return;
      case 'columnBreak':
        // Only the first one, between two parts of the task, makes columns: as on screen (TaskRenderer).
        if (cur === blocks && node === (t.content.content ?? []).find((c) => c.type === 'columnBreak')) cur.push({ kind: 'nextcolumn', ...(t.layout === 'two-wide' ? { wide: true } : {}) });
        return;
      case 'gameBlock':
        // The Game element is retired: its questions print as ordinary questions.
        node.content?.forEach((c) => walk(c));
        return;
      default:
        if (node.content) node.content.forEach((c) => walk(c));
        else if (node.type && ONLINE[node.type]) online.push(ONLINE[node.type]);
    }
  };
  const walk = (node: JSONContent, list?: 'bullet' | 'number', mark?: string) => {
    const beforeAnswers = answers.length, beforeMarks = marks;
    const live = t.keyed && LIVE.has(node.type ?? '') ? { at: cur.length, cut: cutouts.length, act: activities.length } : null, first = cur.length;
    walkRaw(node, list, mark);
    if (t.keyed) for (const b of cur.slice(first)) if (!b.from || node.type === 'blockquote') b.from = node;
    if (live) cur.push({ kind: 'live', type: node.type!, attrs: node.attrs ?? {}, blocks: cur.splice(live.at), answers: answers.slice(beforeAnswers), cards: cutouts.splice(live.cut).flatMap((x) => x.cards), ...(activities[live.act] ? { activity: activities[live.act] } : {}) });
    if (node.attrs?.noCorrectAnswer) { answers.splice(beforeAnswers); marks = beforeMarks; }
  };
  // A formatted instruction keeps its bold, colour, IPA and word stress on paper too.
  // A task has one instruction now. A paper instruction saved before that (print.instr, print.instrDoc)
  // still replaces it on paper, as it always did, until the teacher removes it in the editor.
  const { instructions, instrDoc: effectiveInstrDoc } = taskInstructionOnPaper(t);
  const instrRuns = effectiveInstrDoc ? (effectiveInstrDoc.content ?? []).flatMap((p, i) => [...(i ? [{ t: ' ' }] : []), ...runsOf(p.content)]) : undefined;
  const ask = t.keyed ? '' : titleAsks(t, instructions || instrRuns?.map((r) => r.t ?? '').join('') || '');
  if (ask) cur.push({ kind: 'p', runs: [{ t: ask }] });
  (t.content.content ?? []).forEach((c) => walk(c));
  // The videos in a line and the words with a definition are listed under the task, before an activity that ends it.
  const list = (b: Block) => { let end = blocks.length; while (end && blocks[end - 1].kind === 'activity') end--; blocks.splice(end, 0, b); };
  const inlineRefs = (node: JSONContent) => {
    if (node.type === 'inlineMedia' && node.attrs?.media && !mediaUsed.includes(placeKey(String(node.attrs.media), partOf(node.attrs)))) {
      const a = node.attrs, id = placeKey(String(a.media), partOf(a)); mediaUsed.push(id);
      list({kind:'media',id,title:String(a.title || 'Video'),video:a.kind === 'video',mode:String(a.scriptMode || 'none')});
    }
    node.content?.forEach(inlineRefs);
  };
  inlineRefs(t.content); if (effectiveInstrDoc) inlineRefs(effectiveInstrDoc);
  // The answers of one numbered line are one line of the key: “3 has, been”.
  for (let i = 0; i < answers.length; i++) {
    const { line } = answers[i];
    let to = i + 1;
    while (line && answers[to]?.line === line) to++;
    const said = answers.splice(i + 1, to - i - 1).reduce((all, a) => [...all, a.text], [answers[i].text]);
    const told = said.filter((x) => x.trim());
    answers[i].text = told.join(told.some((x) => x.includes(',')) ? '; ' : ', ');
  }
  answers.forEach((a) => delete a.line);
  if (glossary.length) list({ kind: 'glossary', items: glossary.map(({ word, d }) => ({ word: word.trim(), d })) });
  // Young learner: the pictures of what to do, from the instruction's verbs (a saved paper instruction if there is one).
  const icons = lessonStyle === 'young' ? youngIcons(t.print?.icon && t.print.icon !== 'same' ? t.print.icon : t.ylIcon, t.content, instructions) : [];
  const icon = icons[0] ?? null;
  const breakBefore = t.print?.breakBefore === 'column' || t.print?.breakBefore === 'page' ? t.print.breakBefore : undefined;
  const credits = creditsIn([t.instrDoc, t.content], { games: !!t.keyed }), noteCredits = creditsIn(t.notesDoc);
  return { ...(credits.length ? { credits } : {}), ...(noteCredits.length ? { noteCredits } : {}), ...(breakBefore ? { breakBefore } : {}), ...(t.print?.place === 'sheet' || t.print?.place === 'lesson' ? { place: t.print.place } : {}), ...(t.identity ? { identity: t.identity } : {}), ...(t.fromHub ? { fromHub: true } : {}), ...(t.id ? {id:t.id} : {}), ...(t.family ? {family:t.family} : {}), ...(online.length ? { online: [...new Set(online)] } : {}), ...(icon ? { icon, icons } : {}), title: t.title, variant: t.variant ?? undefined, instructions, ...(instrRuns?.length ? { instrRuns } : {}), ...(t.notes?.trim() ? { notes: t.notes.trim() } : {}), ...(t.notesDoc?.content?.length ? { notesDoc: t.notesDoc } : {}), ...(mediaUsed.length ? { media: mediaUsed } : {}), blocks, answers, marks, ...(activities.length ? { activities, activityBlocks, ...(Object.keys(activityRuns).length ? { activityRuns } : {}) } : {}), ...(cutouts.length ? { cutouts } : {}) };
}

// The lesson as printed: section headings followed by their tasks. A section is kept only
// when at least one of its tasks is printed.
/** What a lesson prints: its tasks, or one whole lesson for each version (A, B…) when some tasks have versions. A task with
 *  no version for a letter prints its A version. Hidden tasks and tasks for the screen only aren't printed. `ids` are places in the list. */
export function printedVersions(tasks: Pick<ExportTask, 'id' | 'kind' | 'hidden' | 'print' | 'family' | 'variant'>[]): { letter?: string; ids: Set<number> }[] {
  const isVar = (t: (typeof tasks)[number]) => !!t.family && t.family !== t.id;
  const visible = tasks.map((t, i) => ({ t, i })).filter(({ t }) => t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen');
  const letters = [...new Set(tasks.filter(isVar).map((t) => versionLetter(t.variant)).filter(Boolean).concat('A'))].sort();
  if (letters.length < 2) return [{ ids: new Set(visible.filter(({ t }) => !isVar(t)).map((x) => x.i)) }];
  return letters.map((letter) => ({ letter, ids: new Set(visible.filter(({ t }) => (isVar(t) ? versionLetter(t.variant) === letter : letter === 'A' || !visible.some(({ t: v }) => isVar(v) && v.family === t.id && versionLetter(v.variant) === letter))).map((x) => x.i)) }));
}

export function flattenWithSections(tasksIn: ExportTask[], ids?: Set<number>, lessonStyle: import('./lessonStyle').LessonStyle = 'adult'): WsItem[] {
  const tasks = withFreshRefs(tasksIn);
  const out: WsItem[] = [];
  let pending: string | null = null;
  tasks.forEach((t, i) => {
    if (t.kind === 'section') return void (pending = t.title);
    if (t.hidden || (t.print?.show === 'screen' && !t.keyed) || (ids && !ids.has(i))) return;
    if (pending !== null) out.push({ kind: 'section', title: pending }), (pending = null);
    out.push({ kind: 'task', task: flattenTask(t, lessonStyle) });
  });
  return out;
}

export function flattenLesson(tasksIn: ExportTask[], ids?: Set<number>) {
  const tasks = withFreshRefs(tasksIn);
  return tasks.map((t, i) => ({ t, i })).filter(({ t, i }) => t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen' && (!ids || ids.has(i))).map(({ t }) => flattenTask(t));
}

// References show the lesson's current names and numbers on paper.
export const withFreshRefs = <T extends ExportTask>(tasks: T[]): T[] => refreshRefs(tasks, refTargets(tasks as never));

// ---------------------------------------------------------------- DOCX

export async function lessonDocx(title: string, items: WsItem[], opts: Options): Promise<Blob> {
  // The lesson's pages, with the same worksheet and listening numbers as the PDF. A task in versions prints them
  // after the lesson, each on a page of its own (Worksheet 2A, 2B), and so do the cards to cut out. Boards and an
  // activity's own cards need the PDF: the lesson says which worksheet they are.
  const { worksheetsOf, worksheetLine, wordBlocks, taskNumbers, isWorksheetOf } = await import('./worksheetHtml');
  const sheets = worksheetsOf(items), taskNos = taskNumbers(items), numbers = mediaNumbers(items);
  const inVersions = new Map<string, WsTask[]>();
  for (const w of sheets.filter((x) => x.key.endsWith(':versions'))) {
    const family = w.key.slice(0, -':versions'.length);
    inVersions.set(family, items.flatMap((x) => (x.kind === 'task' && x.task.family === family ? [x.task] : [])));
  }
  // Word keeps the same look as the print version: serif text, the class colour for numbers and
  // labels, tinted boxes. Fonts that ship with Word and Google Docs are used so it looks right anywhere.
  const ACC = (opts.accent ?? '#d98f63').replace('#', '').toUpperCase();
  // Same mixes as the printed page: a darker accent for text, a pale accent for boxes.
  const mix = (hex: string, other: number, t: number) => [0, 2, 4].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + other * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const ACC_INK = mix(ACC, 0, 0.28);
  const ACC_TINT = mix(ACC, 255, 0.9);
  // List items: bullets as Word bullets; numbered items keep the teacher's own labels (4. · d. · iv.).
  const listParas = (b: Extract<Block, { kind: 'p' }>) => {
    if (b.list === 'bullet' && b.mark === undefined) return { bullet: { level: 0 } };
    if (!b.list) return {};
    return { indent: { left: 400, hanging: b.mark ? 400 : 0 }, tabStops: [{ type: 'left' as never, position: 400 }] };
  };
  // Our fonts, embedded in the file so Word shows them even where they are not installed
  // (Google Docs has both as Google Fonts).
  // The clearer (dyslexia-friendly) version uses Verdana throughout, which every computer has.
  const SERIF = opts.clear ? 'Verdana' : 'Fraunces';
  const SANS = opts.clear ? 'Verdana' : 'Karla';
  const K = { standard: 1, large: 1.2, xl: 1.4 }[opts.size ?? 'standard'];
  const S = (n: number) => Math.round(n * K);
  const fontData = async (f: string) => new Uint8Array(await (await fetch(`/fonts/${f}`)).arrayBuffer()) as unknown as Buffer;
  const embedded = await Promise.all([fontData('Fraunces-Regular.ttf'), fontData('Karla-Regular.ttf')]).then(
    ([fr, ka]) => [
      { name: 'Fraunces', data: fr },
      { name: 'Karla', data: ka },
    ],
    () => [],
  );
  const label = (t: string) => new TextRun({ text: t.toUpperCase(), bold: true, font: SANS, size: S(15), color: '8A847D', characterSpacing: 30 });
  const runsToDocx = (runs: Run[], as: { font?: string; size?: number } = {}): (TextRun | ImageRun)[] =>
    runs.flatMap((r) => {
      if (r.letters) return [new TextRun({ text: ' ' + Array.from(r.letters).map((c) => (c === '_' ? '_' : c === ' ' ? '  ' : c)).join(' ') + ' ', font: SANS })];
      if (r.blank) return [new TextRun({ text: '\u00A0'.repeat(Math.max(6, Math.min(18, Math.round(r.blank * 0.6)))), underline: {} })];
      if (r.options) return [new TextRun({ text: ' ' + r.options.join('  /  ') + ' ', font: SANS, size: S(20) })];
      if (r.stack) return r.stack.map((o) => new TextRun({ text: '      ' + o, break: 1, font: SERIF }));
      if (r.aref) return [new TextRun({ text: refText(r.aref), bold: true, font: SANS, color: (r.aref.colour || '').replace('#', '') || ACC_INK })];
      if (r.num !== undefined) return [new TextRun({ text: ` ${r.num} `, bold: true, font: SERIF, color: ACC_INK })];
      if (r.ol) return [new TextRun({ text: `${r.ol}  `, bold: true, font: SANS, color: '8A847D' })];
      const q = /^\s*\((\d+)\)\s*$/.exec(r.t ?? '');
      if (q) return [new TextRun({ text: ` ${q[1]} `, bold: true, font: SANS, size: S(16), color: ACC, superScript: false })];
      const IPA_FONT = 'Segoe UI';
      if (r.ipa) return [...(r.ipa.show ? [new TextRun({ text: (r.ipa.accent === 'GA' ? 'US' : 'UK') + ' ', bold: true, font: SANS, size: S(14), color: ACC_INK })] : []), new TextRun({ text: `/${r.ipa.text}/`, font: IPA_FONT, color: '6F6A64' })];
      // Word stress: the stressed syllable in bold and underlined (Word has no box above a letter).
      if (r.stress) return r.stress.syl.map((sy, i) => new TextRun({ text: sy, font: SERIF, ...(i === r.stress!.on ? { bold: true, underline: {}, color: ACC_INK } : {}) }));
      if (r.sym) return [new TextRun({ text: ` ${r.sym.text} `, bold: true, font: SANS, size: S(16), border: { style: BorderStyle.SINGLE, size: 4, color: r.sym.tone === 'accent' ? ACC_INK : '3D3A36', space: 1 } })];
      if (r.math) return [new TextRun({ text: r.math.source, font: SERIF, italics: true })];
      if (r.icon) return [];
      if (r.pic) {
        const m = opts.media?.[r.pic.key ?? r.pic.src];
        if (!m) return [new TextRun({ text: `[picture${r.pic.label ? ' ' + r.pic.label : ''}]`, italics: true, color: '8A847D', font: SANS, size: S(16) })];
        // A dragged width is measured in screen pixels. Keep the same relative scale as the
        // presets (300 px on screen is 200 px in Word), then fit it to the printed column.
        const customW = Number(r.pic.mm) > 0 ? Number(r.pic.mm) * 300 / 46 : Number(r.pic.w);
        const maxW = Number.isFinite(customW) && customW > 0
          ? Math.min(opts.columns === 1 ? 600 : 300, Math.max(40, Math.round(customW * 2 / 3)))
          : { s: 120, m: 200, l: 300, full: opts.columns === 1 ? 600 : 300 }[r.pic.size as 's' | 'm' | 'l' | 'full'] ?? 200;
        const rawW = Math.min(maxW, m.w);
        const rawH = Math.round((m.h / m.w) * rawW);
        // A tall map can otherwise fill an entire Word page. With its task
        // heading kept beside it, Word pushes both onto page two and leaves
        // the header alone on page one. Fit the picture beneath that heading.
        const pageHeight = opts.paper === 'A5' ? 480 : opts.paper === 'Letter' ? 720 : 780;
        const scale = Math.min(1, pageHeight / Math.max(1, rawH));
        const w = Math.max(1, Math.round(rawW * scale));
        const h = Math.max(1, Math.round(rawH * scale));
        const type = /^data:image\/png/.test(m.data) ? 'png' : /^data:image\/gif/.test(m.data) ? 'gif' : 'jpg';
        const bytes = Uint8Array.from(atob(m.data.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
        return [
          ...(r.pic.label ? [new TextRun({ text: ` ${r.pic.label} `, bold: true, font: SANS, size: S(16), color: 'FFFFFF', shading: { type: 'clear' as never, color: 'auto', fill: ACC } }), new TextRun({ text: ' ' })] : []),
          new ImageRun({ type, data: bytes, transformation: { width: w, height: h }, altText: { name: r.pic.label || 'Picture', description: r.pic.alt || '', title: r.pic.label || '' } }),
          ...(r.pic.caption?.length ? [new TextRun({break: 1}), ...runsToDocx(r.pic.caption)] : []),
          new TextRun({ text: '  ' }),
        ];
      }
      const hex = (c?: string) => (!c ? undefined : c.startsWith('#') ? c.slice(1).toUpperCase() : ACC_INK);
      return [
        new TextRun({
          text: r.t ?? '',
          bold: r.bold,
          italics: r.italic,
          strike: r.s,
          font: as.font ?? SERIF,
          size: as.size,
          ...(r.u ? { underline: {} } : r.def ? { underline: { type: 'dotted' as never, color: ACC_INK } } : {}),
          ...(r.color ? { color: hex(r.color) } : {}),
          ...(r.hl ? { shading: { type: 'clear' as never, color: 'auto', fill: hex(r.hl) } } : {}),
        }),
      ];
    });
  const shaded = (fill: string, kids: Paragraph[]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0DA' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0DA' }, left: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0DA' }, right: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0DA' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
      rows: [new TableRow({ children: [new TableCell({ shading: { fill, color: 'auto', type: 'clear' as never }, margins: { top: 120, bottom: 120, left: 180, right: 180 }, children: kids })] })],
    });
  const photoRun = (src: string, alt: string): Block => ({ kind: 'p', runs: [{ pic: { src, size: 'm', label: '', alt } }] });
  // One piece of a reading look in Word: its name or question in bold, its answers lettered, a dish with its price.
  const pieceParas = (b: Extract<Block, { kind: 'callout' }>, kn: boolean): (Paragraph | Table)[] => {
    const part = b.part!, out: (Paragraph | Table)[] = [];
    if (part.kind === 'quote') return toParas(b.blocks.map((q) => (q.kind === 'p' ? { ...q, runs: q.runs.map((r) => ({ ...r, italic: true })) } : q)), kn);
    if (part.src && part.style === 'profiles') out.push(...toParas([photoRun(part.src, part.alt)], true));
    if (part.kind === 'result') out.push(new Paragraph({ keepNext: true, keepLines: true, children: [label(`Mostly ${listLabel(part.n, 'a')}`)] }));
    let options = 0;
    for (let i = 0; i < b.blocks.length; i++) {
      const x = b.blocks[i];
      if (x.kind !== 'p' || !x.as) { out.push(...toParas([x], kn)); continue; }
      const next = b.blocks[i + 1];
      const price = x.as === 'dish' && next?.kind === 'p' && next.as === 'price' ? next.runs : null;
      const lead = x.as === 'title' && (part.style === 'quiz' || part.style === 'guide') ? `${part.n}  ` : x.as === 'option' ? `${listLabel(++options, 'a')}  ` : x.as === 'note' && part.style === 'guide' ? 'Tip: ' : '';
      const strong = x.as === 'title' || x.as === 'dish';
      const runs = [...(lead ? [{ t: lead, bold: true }] : []), ...x.runs.map((r) => (r.t && (strong || x.as === 'desc') ? { ...r, ...(strong ? { bold: true } : { italic: true }) } : r)), ...(price ? [{ t: '   ' }, ...price] : [])];
      if (price) i++;
      out.push(new Paragraph({ keepNext: kn || strong, keepLines: true, spacing: { before: x.as === 'title' ? 120 : 0, after: 40 }, ...(x.as === 'option' ? { indent: { left: 360 } } : {}), children: runsToDocx(runs) }));
    }
    return out;
  };
  const said = new Set<Block>(); // recordings and videos already named beside their task's instruction
  const toParas = (list: Block[], kn = false): (Paragraph | Table)[] => {
    const out: (Paragraph | Table)[] = [];
    // Two columns, as on screen, where the page is one column wide.
    const at = opts.columns === 1 && opts.lessonStyle !== 'young' ? list.findIndex((b) => b.kind === 'nextcolumn') : -1, col = list[at];
    if (col?.kind === 'nextcolumn' && at > 0 && at < list.length - 1 && !list.some((b) => b.kind === 'pagebreak')) {
      const wide = col.wide ? 60 : 50, side = (part: Block[], size: number) => new TableCell({ borders: noBorders, width: { size, type: WidthType.PERCENTAGE }, margins: { right: 160 }, children: [...toParas(part), new Paragraph({ text: '' })] });
      return [new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { ...noBorders, insideHorizontal: noBorders.top, insideVertical: noBorders.top }, rows: [new TableRow({ children: [side(list.slice(0, at), wide), side(list.slice(at + 1), 100 - wide)] })] })];
    }
    for (const b of list) {
      if (b.kind === 'p') out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [...(b.list === 'number' && b.mark ? [new TextRun({ text: b.mark + '\t', bold: true, font: SANS, color: ACC_INK })] : []), ...runsToDocx(b.runs)], ...listParas(b), heading: b.heading ? HeadingLevel.HEADING_3 : undefined, ...(b.align ? { alignment: b.align === 'center' ? AlignmentType.CENTER : AlignmentType.RIGHT } : {}), spacing: b.runs.some((r) => r.pic) ? { after: 100 } : { after: 100, line: 320 } }));
      else if (b.kind === 'form') {
        if (b.title) out.push(new Paragraph({ keepNext: kn, keepLines: true, spacing: { after: 60 }, children: [new TextRun({ text: b.title, bold: true, font: SERIF })] }));
        if (b.peer) out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: 'Classmate’s name  ', bold: true, font: SANS, size: S(16) }), new TextRun({ text: '\u00A0'.repeat(40), underline: {} })] }));
        b.items.forEach((it, i) => {
          out.push(new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 80, after: 30 }, children: [new TextRun({ text: ` ${i + 1} `, bold: true, font: SERIF, color: ACC_INK }), new TextRun({ text: it.prompt, font: SERIF })] }));
          const line = (text: string) => out.push(new Paragraph({ keepNext: kn, keepLines: true, indent: { left: 360 }, children: [new TextRun({ text, font: 'Segoe UI Symbol', size: S(22) })] }));
          const ends = (mid: string) => line(`${it.low ? it.low + '   ' : ''}${mid}${it.high ? '   ' + it.high : ''}`);
          if (it.type === 'stars') ends('☆  '.repeat(Math.max(3, Math.min(10, it.points ?? 5))).trim());
          else if (it.type === 'faces') line(it.points === 5 ? '😞      🙁      😐      🙂      😀' : '🙁      😐      🙂      😀');
          else if (it.type === 'thumbs') line(`👎      ${THUMBS[1]}      👍`);
          else if (it.type === 'scale') ends(Array.from({ length: Math.max(2, Math.min(10, it.points ?? 5)) }, (_, k) => `${k + 1} ☐`).join('   '));
          else if (it.type === 'choice' || it.type === 'checklist' || it.type === 'rank') (it.options ?? []).filter(Boolean).forEach((o, k) => line(`${it.type === 'choice' ? '○' : it.type === 'checklist' ? '☐' : '____'}  ${it.letters ? optionLetter(k) + '  ' : ''}${o}`));
          else out.push(new Paragraph({ keepNext: kn, keepLines: true, indent: { left: 360 }, children: [new TextRun({ text: '\u00A0'.repeat(80), underline: {} })] }), new Paragraph({ keepNext: kn, keepLines: true, indent: { left: 360 }, children: [new TextRun({ text: '\u00A0'.repeat(80), underline: {} })] }));
        });
        if (b.score) for (const l of scorePaperLines(b.score)) out.push(new Paragraph({ keepNext: kn, keepLines: true, spacing: l.heading ? { before: 160, after: 40 } : { after: 30 }, children: [new TextRun({ text: l.text, bold: !!l.heading, font: l.heading ? SANS : SERIF, ...(l.heading ? { size: S(16) } : {}) })] }));
      } else if (b.kind === 'media') {
        if (said.has(b)) continue;
        const n = numbers[b.id], own = b.mini ? opts.sounds?.[b.id] : undefined;
        if (own?.png) out.push(new Paragraph({ keepNext: true, keepLines: true, children: [new ImageRun({ type: 'png', data: Uint8Array.from(atob(own.png.split(',')[1] ?? ''), (c) => c.charCodeAt(0)), transformation: { width: 82, height: 82 }, altText: { name: 'QR code', description: `Play ${b.title}`, title: 'Play' } }), new TextRun({ text: '   ' + own.url.replace(/^https?:\/\//, ''), font: SANS, size: S(14), color: '6F6A64' })] }));
        out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: (n?.label ?? (b.mini ? 'Game' : b.video ? 'Video' : 'Listening')) + '  ', bold: true, font: SANS, size: S(18), color: ACC_INK }), new TextRun({ text: n?.title ?? b.title, bold: true, font: SERIF })] }));
      } else if (b.kind === 'draw') {
        if (b.prompt) out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: b.prompt, font: SERIF })] }));
        const dash = { style: BorderStyle.DASHED, size: 4, color: 'B8B2AA' };
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: dash, bottom: dash, left: dash, right: dash, insideHorizontal: dash, insideVertical: dash }, rows: [new TableRow({ cantSplit: true, height: { value: 2600, rule: 'exact' as never }, children: [new TableCell({ children: [new Paragraph({ text: '' })] })] })] }), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      } else if (b.kind === 'dict') {
        const d = b.d;
        if(d.image)out.push(new Paragraph({keepNext:true,children:runsToDocx([{pic:{src:d.image,size:'s',label:'',alt:d.imageAlt||b.word}}])}));
        out.push(
          new Paragraph({
            keepNext: kn,
            keepLines: true,
            spacing: { before: 120, after: 120 },
            border: { top: { style: BorderStyle.DASHED, size: 4, color: 'B8B2AA', space: 4 }, bottom: { style: BorderStyle.DASHED, size: 4, color: 'B8B2AA', space: 4 }, left: { style: BorderStyle.DASHED, size: 4, color: 'B8B2AA', space: 4 }, right: { style: BorderStyle.DASHED, size: 4, color: 'B8B2AA', space: 4 } },
            children: [
              new TextRun({ text: b.word, bold: true, font: SERIF, size: S(26), color: ACC_INK }),
              ...(d.ipa ? [new TextRun({ text: '  ' + (d.ipa.startsWith('/') ? d.ipa : `/${d.ipa}/`), font: 'Segoe UI' })] : []),
              ...(d.pos ? [new TextRun({ text: '  ' + d.pos, italics: true, font: SERIF })] : []),
              ...(d.meaning ? [new TextRun({ text: d.meaning, font: SERIF, break: 1 })] : []),
              ...(d.example ? [new TextRun({ text: d.example, italics: true, font: SERIF, break: 1 })] : []),
              ...(
                [
                  ['COLLOCATIONS', d.collocations],
                  ['SYN', d.synonyms],
                  ['OPP', d.antonyms],
                  ...translationsFor(d, null).map(([l, v]) => [l.toUpperCase(), v]),
                  ['COMMON MISTAKE', d.mistakes],
                ] as [string, string | undefined][]
              ).filter(([, v]) => v).flatMap(([k, v]) => [new TextRun({ text: k + '  ', bold: true, font: SANS, size: S(14), color: ACC_INK, break: 1 }), new TextRun({ text: v!, font: SERIF })]),
            ],
          }),
        );
      } else if (b.kind === 'glossary')
        out.push(
          new Paragraph({ keepNext: kn, keepLines: true, spacing: { before: 100, after: 40 }, children: [new TextRun({ text: 'GLOSSARY', bold: true, font: SANS, size: S(14), color: ACC_INK, characterSpacing: 30 })] }),
          ...b.items.map(
            ({ word, d }) =>
              new Paragraph({
                keepNext: kn,
                keepLines: true,
                spacing: { after: 30 },
                children: [
                  new TextRun({ text: word, bold: true, font: SERIF, size: S(20) }),
                  ...(d.pos ? [new TextRun({ text: ` (${d.pos})`, italics: true, font: SERIF, size: S(20) })] : []),
                  ...(d.ipa ? [new TextRun({ text: ` ${d.ipa}`, font: 'Segoe UI', size: S(18), color: '6F6A64' })] : []),
                  ...(d.meaning ? [new TextRun({ text: ` ${d.meaning}`, font: SERIF, size: S(20) })] : []),
                  ...translationsFor(d, null).map(([l, v]) => new TextRun({ text: `  ${l}: ${v}`, italics: true, font: SERIF, size: S(20), color: '6F6A64' })),
                ],
              }),
          ),
        );
      else if (b.kind === 'diagram')
        out.push(shaded(ACC_TINT, [...(b.title ? [new Paragraph({ keepNext: kn, keepLines: true, children: [label(b.title)], spacing: { after: 80 } })] : []), ...b.cells.flatMap((c, i) => [new Paragraph({ keepNext: kn, keepLines: true, children: [label(`${i + 1}${c.label ? '  ' + c.label : ''}`)], spacing: { before: 60 } }), ...(toParas(c.blocks, kn).filter((x) => x instanceof Paragraph) as Paragraph[])])]), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      else if (b.kind === 'snake') out.push(new Paragraph({ keepNext: kn, keepLines: true, spacing: { before: 120, after: 120 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: b.letters.split('').join(' '), font: SERIF, size: S(24), characterSpacing: 20 })] }));
      else if (b.kind === 'calendar') {
        const cal = calShown(calAttrs(b.attrs));
        const days = calDays(cal);
        const lines = cal.slots.filter((x) => onCalendar(cal, x)).map((x) => `${days[x.day]?.label ?? ''} ${x.time}: ${x.blank && !x.example ? '__________' : x.example ? x.answers?.[0] ?? x.text : x.text}`);
        out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [label('CALENDAR  '), new TextRun({ text: [cal.title, ...lines].filter(Boolean).join(' — '), font: SERIF })] }));
      } else if (b.kind === 'clock') {
        const ck = clockAttrs(b.attrs);
        const t = parseTime(ck.time);
        const what = ck.mode === 'set' ? 'Draw the hands.' : t ? `${formatTime(t)} (${timeWords(t)})` : '';
        out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [label('CLOCK  '), new TextRun({ text: [b.n ? `${b.n}. ${ck.prompt}` : ck.prompt, what].filter(Boolean).join(' — '), font: SERIF })] }));
      }       else if (b.kind === 'figure') {
        const f = b.figure;
        const detail = f.kind === 'chart' ? [f.title, f.categories.join(', ')].filter(Boolean).join(' — ') : [f.title, f.items.map((i) => i.label).filter(Boolean).join(' · ')].filter(Boolean).join(' — ');
        out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [label(f.kind === 'chart' ? 'CHART  ' : 'MAP  '), new TextRun({ text: [detail, b.caption].filter(Boolean).join(' — '), font: SERIF })] }));
      } else if (b.kind === 'cue') {
        for (const c of cueAttrs(b.attrs).cards) out.push(new Paragraph({ keepNext: kn, keepLines: true, border: { top: { style: BorderStyle.SINGLE, size: 6, color: 'A9A49D', space: 4 }, bottom: { style: BorderStyle.SINGLE, size: 6, color: 'A9A49D', space: 4 }, left: { style: BorderStyle.SINGLE, size: 6, color: 'A9A49D', space: 6 }, right: { style: BorderStyle.SINGLE, size: 6, color: 'A9A49D', space: 6 } }, spacing: { before: 120, after: 120 }, children: cueCardText(c).flatMap((t, i) => [...(i ? [new TextRun({ text: '', break: 1 })] : []), new TextRun({ text: t, bold: i === 0 && !!(c.kicker || c.title), font: i === 0 && (c.kicker || c.title) ? SANS : SERIF })]) }));
      }       else if (b.kind === 'timeline') {
        const t = b.a;
        out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [label('TIMELINE  '), new TextRun({ text: [t.title, (t.items ?? []).map((i) => i.label).filter(Boolean).join(' · '), t.sentence].filter(Boolean).join(' — '), font: SERIF })], spacing: { after: 100 } }));
      } else if (b.kind === 'note') out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: b.text, italics: true, color: '8A847D', font: SANS, size: S(18) })] }));
      else if (b.kind === 'box') out.push(shaded('F7EFE9', [new Paragraph({ keepNext: kn, keepLines: true, children: [label(b.label + '   '), new TextRun({ text: b.words.join('     '), font: SERIF })] })]), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      else if (b.kind === 'subtask') {
        out.push(new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 120, after: 60 }, children: [new TextRun({ text: b.letter + '  ', bold: true, font: SANS, color: ACC_INK }), new TextRun({ text: b.text, font: SERIF })] }));
        out.push(...toParas(b.blocks, kn));
      }
      else if (b.kind === 'panels') b.panels.forEach((p) => { if (p.badge || p.bubble || p.reply) out.push(new Paragraph({ keepNext: true, keepLines: true, children: [...(p.badge ? [label(p.badge + '   ')] : []), ...(p.bubble ? [new TextRun({ text: `“${p.bubble}”`, font: SERIF, bold: true })] : []), ...(p.reply ? [label('   YOU')] : [])] })); out.push(...(toParas(p.blocks, kn).filter((x) => x instanceof Paragraph) as Paragraph[])); });
      else if (b.kind === 'callout' && b.part) out.push(...pieceParas(b, kn));
      else if (b.kind === 'callout' && b.box && isReading(b.box.style)) {
        // A reading look in Word: its headline and lines as headed text, its photo, then the text itself.
        const words = boxWords(b.box);
        const lineOf = (w: { t: string; as: string }) => new Paragraph({ keepNext: kn, keepLines: true, spacing: { after: w.as === 'head' ? 80 : 60 }, children: [w.as === 'head' ? new TextRun({ text: w.t, bold: true, font: SERIF, size: S(30) }) : w.as === 'kick' ? label(w.t) : new TextRun({ text: w.t, italics: w.as === 'intro', bold: w.as === 'strong', font: w.as === 'small' ? SANS : SERIF, ...(w.as === 'small' ? { size: S(17), color: '66615B' } : {}) })] });
        const photo = String(b.box.src ?? '');
        out.push(...words.before.map(lineOf), ...(photo ? toParas([photoRun(photo, String(moreOf(b.box).alt ?? ''))], kn) : []), ...toParas(b.blocks, kn), ...words.after.map(lineOf), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      }
      // Activities need the PDF: a line where it stands says so, so nobody hands out a page with a hole.
      else if (b.kind === 'activity') out.push(new Paragraph({ keepNext: kn, keepLines: true, spacing: { after: 100 }, children: [new TextRun({ text: 'This activity is in the PDF of this lesson.', font: SANS, italics: true })] }));
      else if (b.kind === 'callout') out.push(shaded(ACC_TINT, [...(b.label ? [new Paragraph({ keepNext: kn, keepLines: true, children: [label((b.symbol ? b.symbol + '  ' : '') + b.label)], spacing: { after: 80 } })] : []), ...(toParas(b.blocks, kn).filter((x) => x instanceof Paragraph) as Paragraph[])]), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      else if (b.kind === 'lines') {
        if (b.prompt) out.push(new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: b.prompt, font: SANS, size: S(16), color: '8A847D' })] }));
        const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
        const rule = { style: BorderStyle.SINGLE, size: 4, color: 'C9C4BD' };
        out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: none, bottom: rule, left: none, right: none, insideHorizontal: rule, insideVertical: none }, rows: Array.from({ length: b.count }, () => new TableRow({ cantSplit: true, height: { value: 480, rule: 'atLeast' as never }, children: [new TableCell({ children: [new Paragraph({ text: '', keepNext: kn })] })] })) }), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      } else if (b.kind === 'match')
        out.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
            rows: Array.from({ length: Math.max(b.left.length, b.right.length) }, (_, i) => new TableRow({ cantSplit: true, children: [new TableCell({ borders: noBorders, children: [new Paragraph({ keepNext: kn, keepLines: true, children: b.left[i] ? [new TextRun({ text: `${b.n ? b.n + i : i + 1}  `, bold: true, color: ACC, font: SANS, size: S(18) }), new TextRun({ text: b.left[i], font: SERIF }), new TextRun({ text: '   ______', font: SERIF })] : [] })] }), new TableCell({ borders: noBorders, children: [new Paragraph({ keepNext: kn, keepLines: true, children: b.right[i] ? [new TextRun({ text: `${LET[i]}  `, bold: true, color: '8A847D', font: SANS, size: S(18) }), new TextRun({ text: b.right[i], font: SERIF })] : [] })] })] })),
          }),
        );
      else if (b.kind === 'table' && b.table) {
        const t = resolveTable(b.table);
        out.push(docxTable({ Table, TableRow, TableCell }, t, {
          accent: '#' + ACC, room: 640, headFill: 'F7EFE9',
          children: (c, ri, i) => {
            // A question with more to it than lines of words (a crossword, a clock) is drawn in its cell as anywhere else.
            const own = b.cellBlocks?.[ri]?.[i];
            if (own && !own.every((x) => x.kind === 'p' || x.kind === 'box')) return [...toParas(own), new Paragraph({ text: '' })];
            const w = cellWords(c, '#' + ACC), lines: Run[][] = [[]];
            for (const r of b.cells?.[ri]?.[i] ?? []) if (r.t === '\n') lines.push([]); else lines[lines.length - 1].push(r.t === undefined ? r : { ...r, ...(c.head || w.bold ? { bold: true } : {}), ...(w.color && !r.color ? { color: '#' + w.color } : {}) });
            return lines.map((l) => new Paragraph({ keepNext: kn, keepLines: true, alignment: w.align, children: runsToDocx(l, c.head ? { font: SANS, size: S(t.set ? 20 : 18) } : {}) }));
          },
        }), new Paragraph({ keepNext: kn, keepLines: true, text: '' }));
      } else if (b.kind === 'table') out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: b.rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c) => new TableCell({ shading: ri === 0 ? { fill: 'F7EFE9', color: 'auto', type: 'clear' as never } : c === '■' ? { fill: 'E6E3DE', color: 'auto', type: 'clear' as never } : undefined, children: [new Paragraph({ keepNext: kn, keepLines: true, children: [new TextRun({ text: c === '■' ? '' : c, bold: ri === 0, font: ri === 0 ? SANS : SERIF, size: ri === 0 ? 18 : 22 })] })] })) })) }));
    }
    return out;
  };
  const children: (Paragraph | Table)[] = [];
  const tasks = items.flatMap((i) => (i.kind === 'task' ? [i.task] : []));
  children.push(new Paragraph({ shading: { fill: 'ECEBE7', color: 'auto', type: 'clear' as never }, children: [new TextRun({ text: opts.header ? 'NAME ________________________________' : ' ', font: SANS, size: S(15), bold: true, color: '3D3A36' }), new TextRun({ text: '\tELT Suite', font: SERIF, size: S(26), bold: true, color: '262420' })], tabStops: [{ type: 'right' as never, position: 9600 }], spacing: { after: 0 } }));
  children.push(new Paragraph({ shading: { fill: 'ECEBE7', color: 'auto', type: 'clear' as never }, children: [new TextRun({ text: title, font: SANS, size: S(30), bold: true, color: '4B4843' }), new TextRun({ text: '\t' + [opts.className, opts.level, opts.header && opts.minutes && timeLimit(opts.minutes)].filter(Boolean).join(' · '), font: SANS, size: S(15), bold: true, color: ACC })], tabStops: [{ type: 'right' as never, position: 9600 }], spacing: { after: 280 } }));
  const body: (Paragraph | Table)[] = [];
  // The activity type: a small filled label between the task number and the instruction, as in the PDF.
    const typeLabel = (id: WsTask['identity']) => (id ? [new TextRun({ text: `\u00a0${id.name.toUpperCase()}\u00a0`, bold: true, font: SANS, size: S(15), color: 'FFFFFF', shading: { type: 'clear', color: 'auto', fill: strongAccent(id.colour).slice(1) } }), new TextRun({ text: '  ', size: S(23) })] : []);
  // The recordings and videos of a task are named on the line of its instruction, as in the PDF.
  const mediaLabels = (blocks: Block[]) => {
    const here = blocks.filter((b): b is Extract<Block, { kind: 'media' }> => b.kind === 'media' && !b.game), ids = [...new Set(here.map((b) => b.id))];
    if (!ids.length || ids.length > 3) return [];
    here.forEach((b) => said.add(b));
    return ids.map((id) => new TextRun({ text: `▶ ${numbers[id]?.label ?? 'Listening'}   `, bold: true, font: SANS, size: S(18), color: ACC_INK }));
  };
    const markRun = (n: number) => new TextRun({ text: `   _____ / ${n}`, font: SANS, size: S(17), bold: true, color: '57534D' });
  let num = 0;
  let sec = '';
  let secMarks = 0;
  const closeSec = () => {
    if (opts.marks && sec && secMarks) body.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 60, after: 200 }, children: [new TextRun({ text: `${sec} total`, font: SANS, size: S(16), bold: true }), markRun(secMarks)] }));
    secMarks = 0;
  };
  // Paper breaks: a task set to start in the next column or on a new page. A section heading goes with
  // the task after it, so the break comes before the heading.
  const breakAt = new Map<number, 'column' | 'page'>();
  items.forEach((it, i) => { if (it.kind === 'task' && it.task.breakBefore) breakAt.set(items[i - 1]?.kind === 'section' ? i - 1 : i, it.task.breakBefore); });
  const paperBreak = (i: number) => {
    const b = breakAt.get(i);
    if (b && body.length) body.push(new Paragraph({ spacing: { before: 0, after: 0 }, children: [b === 'column' && (opts.columns ?? 2) === 2 ? new ColumnBreak() : new PageBreak()] }));
  };
  for (const [i, it] of items.entries()) {
    paperBreak(i);
    if (it.kind === 'section') {
      closeSec();
      sec = it.title;
      body.push(new Paragraph({ keepNext: true, spacing: { before: 240, after: 120 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACC, space: 2 } }, children: [new TextRun({ text: it.title.toUpperCase(), font: SANS, size: S(21), bold: true, color: ACC_INK, characterSpacing: 20 })] }));
      continue;
    }
    let t = it.task;
    const family = t.family ? inVersions.get(t.family) : undefined;
    if (family && family[0] !== t) { secMarks += t.marks; continue; } // printed with its first version
    if (family) t = { ...t, blocks: [] };
    num = taskNos.get(it.task)!;
    secMarks += t.marks;
    const leadIndex=t.blocks.findIndex(b=>b.kind==='subtask');
    const lead = !t.instructions?.trim() && !(t.instrRuns ?? []).some((r) => (r.t ?? '').trim()) && leadIndex>=0 ? (t.blocks[leadIndex] as Extract<Block, { kind: 'subtask' }>) : null;
    if (lead) {
      // No main instruction: the first sub-task goes on the task's own line.
      body.push(new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 160, after: 80 }, children: [new TextRun({ text: `${num}  `, bold: true, font: SERIF, size: S(23), color: ACC_INK }), ...typeLabel(t.identity), new TextRun({ text: lead.letter + '  ', bold: true, font: SANS, color: ACC_INK }), ...mediaLabels([...t.blocks.slice(0, leadIndex), ...lead.blocks, ...t.blocks.slice(leadIndex + 1)]), new TextRun({ text: lead.text, font: SERIF, size: S(23) })] }));
      t = { ...t, blocks: [...t.blocks.slice(0,leadIndex), ...lead.blocks, ...t.blocks.slice(leadIndex+1)] };
    } else
    body.push(new Paragraph({ keepNext: true, keepLines: true, spacing: { before: 160, after: 80 }, children: [new TextRun({ text: `${num}  `, bold: true, font: SERIF, size: S(23), color: ACC_INK }), ...typeLabel(t.identity), ...mediaLabels(t.blocks), ...(t.instrRuns ? runsToDocx(t.instrRuns) : [new TextRun({ text: t.instructions?.trim() || t.title, font: SERIF, size: S(23) })])] }));
    for (const w of sheets.filter((x) => isWorksheetOf(x, it.task, num))) body.push(new Paragraph({ keepNext: true, keepLines: true, shading: { fill: ACC_TINT, color: 'auto', type: 'clear' as never }, spacing: { after: 100 }, children: [new TextRun({ text: `Worksheet ${w.no}   `, bold: true, font: SANS, color: ACC_INK }), new TextRun({ text: worksheetLine(w), font: SERIF })] }));
    body.push(...toParas(wordBlocks(t), true));
    body.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { after: 160 }, children: opts.marks && t.marks ? [markRun(t.marks)] : [] }));
  }
  closeSec();
  const grand = tasks.reduce((sum, t) => sum + t.marks, 0);
  if (opts.marks && grand) body.push(new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 120 }, children: [new TextRun({ text: 'TOTAL', font: SANS, size: S(18), bold: true }), markRun(grand)] }));
  // The lesson's one QR code closes it: every recording and video opens from it.
  if (opts.code?.png && opts.qr !== false && Object.keys(numbers).length) {
    const codeSays = codeHeading(Object.values(numbers));
    const bytes = Uint8Array.from(atob(opts.code.png.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    body.push(new Paragraph({ keepLines: true, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D6D3CD', space: 8 } }, spacing: { before: 280, after: 120 }, children: [
      new ImageRun({ type: 'png', data: bytes, transformation: { width: 82, height: 82 }, altText: { name: 'QR code', description: `${codeSays}: everything to play in this lesson`, title: codeSays } }),
      new TextRun({ text: `   ${codeSays}  `, bold: true, font: SANS, size: S(20), color: '262420' }),
      new TextRun({ text: opts.code.url.replace(/^https?:\/\//, ''), font: SANS, size: S(14), color: '6F6A64' }),
    ] }));
  }
  const keyParas: (Paragraph | Table)[] = [];
  const withNotes = !!opts.notes;
  const hasTeacherContent = tasks.some((t) =>
    (opts.key && (t.answers.length > 0 || (t.media ?? []).some((id) => (opts.sounds?.[id]?.script.length ?? 0) > 0))) ||
    (withNotes && !!t.notes?.trim()),
  );
  if (hasTeacherContent) {
    keyParas.push(new Paragraph({ children: [new TextRun({ text: 'FOR THE TEACHER', font: SANS, size: S(15), bold: true, color: ACC, characterSpacing: 40 })] }));
    keyParas.push(new Paragraph({ children: [new TextRun({ text: opts.key && withNotes ? 'Answer key and notes' : opts.key ? 'Answer key' : 'Teacher’s notes', font: SERIF, size: S(40), bold: true })], border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACC, space: 6 } }, spacing: { after: 200 } }));
    let keyNo = 0;
    const anyAnswers = hasRealAnswers(tasks);
    const numbered = new Set<string>();
    tasks.forEach((t) => {
      const again = !!t.family && inVersions.has(t.family) && numbered.has(t.family);
      if (!again) keyNo++;
      if (t.family) numbered.add(t.family);
      const ti = keyNo - 1;
      const which = t.family && inVersions.has(t.family) && t.variant ? ` · ${t.variant}` : '';
      const answers = opts.key ? keyLines(t.answers, anyAnswers) : [];
      const notes = withNotes ? t.notes?.trim() ?? '' : '';
      const scripts = opts.key ? (t.media ?? []).filter((id) => opts.sounds?.[id]?.script.length).map((id) => ({ ...opts.sounds![id], label: numbers[id]?.label ?? '' })) : [];
      if (!answers.length && !notes && !scripts.length) return;
      keyParas.push(new Paragraph({ keepNext: true, spacing: { before: 160, after: 60 }, children: [new TextRun({ text: `${ti + 1}  `, bold: true, color: ACC, font: SANS }), new TextRun({ text: t.title + which, bold: true, font: SERIF })] }));
      answers.forEach((a) => keyParas.push(new Paragraph({ children: [...(a.label === '' ? [] : [new TextRun({ text: `${a.label ?? a.n}   `, bold: true, font: SANS, size: S(18), color: ACC })]), new TextRun({ text: a.text, font: SERIF })] })));
      scripts.forEach((m) =>
        keyParas.push(
          new Paragraph({ spacing: { before: 60, after: 20 }, children: [new TextRun({ text: (m.label ? m.label.toUpperCase() + ' · ' : '') + (m.video ? 'VIDEO SCRIPT' : 'AUDIOSCRIPT') + '  ', bold: true, font: SANS, size: S(14), color: ACC, characterSpacing: 30 }), new TextRun({ text: m.title, font: SANS, size: S(16), color: '8A847D' })] }),
          ...m.script.map((l) => new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: l, font: SERIF, size: S(20) })] })),
        ),
      );
      if (notes)
        keyParas.push(
          new Paragraph({ spacing: { before: 60, after: 20 }, children: [new TextRun({ text: 'NOTES', bold: true, font: SANS, size: S(14), color: ACC, characterSpacing: 30 })] }),
          ...notes.split('\n').filter((l) => l.trim()).map((l) => new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: l, font: SANS, size: S(19), color: '3D3A36' })] })),
        );
    });
  }
  // A task in versions, after the lesson: Worksheet 2A, then 2B, each on its own page.
  const versionParas: (Paragraph | Table)[] = [];
  for (const w of sheets.filter((x) => x.key.endsWith(':versions'))) inVersions.get(w.key.slice(0, -':versions'.length))!.forEach((t, k) => {
    versionParas.push(new Paragraph({ pageBreakBefore: versionParas.length > 0, spacing: { after: 160 }, children: [new TextRun({ text: `Worksheet ${w.no}${w.letters[k]}`, font: SANS, size: S(20), bold: true, color: ACC_INK }), new TextRun({ text: `   Learner ${w.letters[k]}`, font: SANS, size: S(28), bold: true }), new TextRun({ text: `   Task ${w.taskNo} · ${w.title}`, font: SANS, size: S(16), color: '6F6A64' })] }));
    versionParas.push(new Paragraph({ spacing: { after: 100 }, children: t.instrRuns ? runsToDocx(t.instrRuns) : [new TextRun({ text: t.instructions?.trim() || t.title, font: SERIF, size: S(23) })] }));
    versionParas.push(...toParas(wordBlocks(t)));
  });
  // Cut-out cards: a two-column table with dashed cut lines, on its own page, with its worksheet's number.
  const numberOf = (t: WsTask, set: number) => sheets.find((w) => w.key === `${t.id || `task-${tasks.indexOf(t) + 1}`}:cards${set || ''}`)?.no;
  const cutCards = tasks.flatMap((t) => (t.cutouts ?? []).flatMap((set, k) => set.cards.map((c) => ({ ...c, ex: numberOf(t, k) }))));
  const cardParas: (Paragraph | Table)[] = [];
  if (cutCards.length) {
    const dash = { style: BorderStyle.DASHED, size: 6, color: '8D8983' };
    cardParas.push(new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: '\u2702\uFE0E  ', font: 'Segoe UI Symbol', size: S(24), color: ACC_INK }), new TextRun({ text: 'Cards to cut out', font: SANS, size: S(24), bold: true })] }));
    const rows: TableRow[] = [];
    for (let i = 0; i < cutCards.length; i += 2) {
      rows.push(
        new TableRow({
          cantSplit: true,
          height: { value: 3000, rule: 'atLeast' as never },
          children: [0, 1].map((j) => {
            const c = cutCards[i + j];
            return new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              margins: { top: 240, bottom: 240, left: 240, right: 240 },
              children: c ? [new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: c.title.toUpperCase(), font: SANS, size: S(18), bold: true, color: ACC, characterSpacing: 20 }), new TextRun({ text: `\tWorksheet ${c.ex}`, font: SANS, size: S(13), color: '8D8983' })], tabStops: [{ type: 'right' as never, position: 4200 }] }), ...(toParas(c.blocks).filter((x) => x instanceof Paragraph) as Paragraph[])] : [new Paragraph('')],
            });
          }),
        }),
      );
    }
    cardParas.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: { top: dash, bottom: dash, left: dash, right: dash, insideHorizontal: dash, insideVertical: dash }, rows }));
  }
  const SIZES: Record<string, { width: number; height: number }> = { A4: { width: 11906, height: 16838 }, Letter: { width: 12240, height: 15840 }, A5: { width: 8391, height: 11906 } };
  // Who made the pictures, then who made it, at the end of the worksheet.
  const thanks = creditLines(tasks.flatMap((t) => [...(t.credits ?? []), ...(opts.notes ? t.noteCredits ?? [] : [])]));
  if (thanks.length) {
    body.push(new Paragraph({ spacing: { before: 360, after: 40 }, keepNext: true, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D6D3CD', space: 6 } }, children: [new TextRun({ text: CREDITS_TITLE, font: SANS, size: S(14), bold: true, color: '4B4843' })] }));
    for (const line of thanks) body.push(new Paragraph({ spacing: { after: 20 }, children: line.map((p) => (p.url ? new ExternalHyperlink({ link: p.url, children: [new TextRun({ text: p.t, font: SANS, size: S(13), color: '6F6A64' })] }) : new TextRun({ text: p.t, font: SANS, size: S(13), color: '6F6A64' }))) }));
  }
  const cr = credit(hubShare(tasks));
  body.push(new Paragraph({ spacing: { before: 360, after: 40 }, border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D6D3CD', space: 6 } }, children: [new TextRun({ text: cr.by, font: SANS, size: S(14), bold: true, color: '4B4843' })] }));
  body.push(new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: cr.note, font: SANS, size: S(13), color: '6F6A64' })] }));
  const doc = new Document({
    fonts: embedded,
    styles: { default: { document: { run: { font: SERIF, size: S(opts.paper === 'A5' ? 20 : 22), color: '2F2C29' } } } },
    sections: [
      { properties: { page: { size: SIZES[opts.paper ?? 'A4'], margin: { top: 800, bottom: 1000, left: 1000, right: 1000 } } }, children },
      { properties: { type: SectionType.CONTINUOUS, column: { count: opts.columns ?? 2, space: 500 }, page: { size: SIZES[opts.paper ?? 'A4'], margin: { top: 800, bottom: 1000, left: 1000, right: 1000 } } }, children: body },
      ...(versionParas.length ? [{ properties: { type: SectionType.NEXT_PAGE, page: { size: SIZES[opts.paper ?? 'A4'], margin: { top: 800, bottom: 1000, left: 1000, right: 1000 } } }, children: versionParas }] : []),
      // The cards to cut out, then the answer key: the worksheets come before the teacher's pages.
      ...(cardParas.length ? [{ properties: { type: SectionType.NEXT_PAGE, page: { size: SIZES[opts.paper ?? 'A4'], margin: { top: 800, bottom: 1000, left: 1000, right: 1000 } } }, children: cardParas }] : []),
      ...(keyParas.length ? [{ properties: { type: SectionType.NEXT_PAGE, column: { count: 2, space: 500 }, page: { size: SIZES[opts.paper ?? 'A4'], margin: { top: 800, bottom: 1000, left: 1000, right: 1000 } } }, children: keyParas }] : []),
    ],
  });
  return officeWords(await Packer.toBlob(doc));
}
const noBorders = { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } };

export function saveBlob(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Every sound and video the worksheet uses.
export function collectMedia(items: WsItem[]): { id: string; mode: string; taskId?: string }[] {
  const out = new Map<string, {mode:string;taskId?:string}>();
  const rank=(mode:string)=>mode==='none'?0:mode==='after'?1:2;
  const walk = (bs: Block[],taskId?:string) =>
    bs.forEach((b) => {
      if (b.kind === 'media' && (!out.has(b.id)||rank(b.mode)<rank(out.get(b.id)!.mode))) out.set(b.id, {mode:b.mode,taskId});
      if (b.kind === 'callout' || b.kind === 'subtask') walk(b.blocks,taskId);
      if (b.kind === 'live') { walk(b.blocks, taskId); b.cards.forEach((card) => walk(card.blocks, taskId)); }
      if (b.kind === 'panels') b.panels.forEach((p) => walk(p.blocks, taskId));
      if (b.kind === 'diagram') b.cells.forEach(cell => walk(cell.blocks,taskId));
    });
  items.forEach(it => {
    if (it.kind !== 'task') return;
    walk(it.task.blocks,it.task.id);
    Object.values(it.task.activityBlocks ?? {}).forEach((blocks) => walk(blocks, it.task.id));
    it.task.cutouts?.forEach(set => set.cards.forEach(card => walk(card.blocks,it.task.id)));
  });
  return [...out].map(([id, {mode,taskId}]) => ({ id, mode, taskId }));
}

// What there is to play in a printed lesson, in its order, each kind counted apart: Listening 1, Listening 2,
// Video 1. One used again keeps its number. Its label is all that prints in the tasks: they all open from the
// lesson's one QR code. Every print, the Paper view, the answer key and the Word file take their numbers here.
/** What the QR code is for, as its heading: Listen, Listen and watch, Listen, watch and play. */
export function codeHeading(list: { video: boolean; mini?: boolean }[]): string {
  const all = [list.some((m) => !m.video && !m.mini) && 'listen', list.some((m) => m.video) && 'watch', list.some((m) => m.mini) && 'play'].filter(Boolean).join(', ').replace(/, (\w+)$/, ' and $1');
  return all.charAt(0).toUpperCase() + all.slice(1);
}
export type MediaNumber = { id: string; label: string; title: string; video: boolean; taskId: string; /** A minigame. */ mini?: boolean };
export function mediaNumbers(items: WsItem[]): Record<string, MediaNumber> {
  const out: Record<string, MediaNumber> = {};
  const tasks = new Map(collectMedia(items).map((m) => [m.id, m.taskId ?? '']));
  let listening = 0, videos = 0, games = 0;
  const walk = (list: Block[]) => list.forEach((b) => {
    if (b.kind === 'media' && !b.game && !out[b.id]) out[b.id] = { id: b.id, label: b.mini ? `Game ${++games}` : b.video ? `Video ${++videos}` : `Listening ${++listening}`, ...(b.mini ? { mini: true } : {}), title: /^(listening|video)$/i.test(b.title.trim()) ? '' : b.title.trim(), video: b.video, taskId: tasks.get(b.id) ?? '' };
    if (b.kind === 'callout' || b.kind === 'subtask') walk(b.blocks);
    if (b.kind === 'panels') b.panels.forEach((p) => walk(p.blocks));
    if (b.kind === 'diagram') b.cells.forEach((cell) => walk(cell.blocks));
  });
  for (const it of items) {
    if (it.kind !== 'task') continue;
    walk(it.task.blocks);
    Object.values(it.task.activityBlocks ?? {}).forEach(walk);
    it.task.cutouts?.forEach((set) => set.cards.forEach((card) => walk(card.blocks)));
  }
  return out;
}

// A picture with its crop and colour, as one key.
export const picKey = (src: string, crop?: string, filter?: string) => (crop || filter ? `${src}#${crop ?? ''}|${filter ?? ''}` : src);

// Every picture the worksheet uses, so they can be read (and edited copies made) before printing.
export function collectPictures(items: WsItem[]): { key: string; src: string; crop?: string; filter?: string }[] {
  const out = new Map<string, { key: string; src: string; crop?: string; filter?: string }>();
  const pictures = (runs: Run[]) => runs.forEach(({pic}) => {
    if (pic) out.set(pic.key ?? pic.src, {key:pic.key ?? pic.src,src:pic.src,crop:pic.crop,filter:pic.filter});
    if (pic?.bw) out.set(pic.bw, { key: pic.bw, src: pic.bw });
  });
  const blocks = (bs: Block[]) =>
    bs.forEach((b) => {
      if (b.kind === 'dict' && b.d.image) out.set(b.d.image,{key:b.d.image,src:b.d.image});
      if (b.kind === 'glossary') b.items.forEach(({d})=>{if(d.image)out.set(d.image,{key:d.image,src:d.image});});
      if (b.kind === 'p') pictures(b.runs);
      if (b.kind === 'table') { b.cells?.forEach(row => row.forEach(pictures)); b.cellBlocks?.forEach((row) => row.forEach((c) => c && blocks(c))); }
      if (b.kind === 'diagram') b.cells.forEach(cell => blocks(cell.blocks));
      if (b.kind === 'callout') { const photo = String(b.box?.src || b.part?.src || ''); if (photo) out.set(photo, { key: photo, src: photo }); }
      if (b.kind === 'callout' || b.kind === 'subtask') blocks(b.blocks);
      if (b.kind === 'live') { blocks(b.blocks); b.cards.forEach((card) => blocks(card.blocks)); }
      if (b.kind === 'panels') b.panels.forEach((p) => blocks(p.blocks));
    });
  items.forEach((it) => {
    if (it.kind !== 'task') return;
    pictures(it.task.instrRuns ?? []);
    for (const activity of it.task.activities ?? []) {
      for (const item of activity.items) for (const picture of [item.picture,item.matchPicture]) { if (picture?.src) out.set(picture.src,{key:picture.src,src:picture.src}); if (picture?.bw) out.set(picture.bw,{key:picture.bw,src:picture.bw}); }
      for (const version of activity.settings.versions ?? []) if (version.picture.src) out.set(version.picture.src, { key: version.picture.src, src: version.picture.src });
    }
    blocks(it.task.blocks);
    Object.values(it.task.activityBlocks ?? {}).forEach(blocks);
    it.task.cutouts?.forEach((set) => set.cards.forEach((c) => blocks(c.blocks)));
  });
  return [...out.values()];
}
