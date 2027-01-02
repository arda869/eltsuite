import { FixSpot } from './FixSpot';
import { later } from './later';
import { fieldMarks } from '../collab/running';
import { fieldText } from '../collab/merge/fill';
import { readEquation } from '../collab/math/equationCss';
import { useContext } from 'react';
import { blockProps } from '../collab/word/viewBlock';
import { refData } from '../collab/refs';
import { headList } from '../collab/word/ListView';
import { readKeys, ReadEnds, ReadList, ReadNote, ReadXref } from '../collab/word/ReadRefs';
import { boxesOf } from '../collab/box';
import { DocLook } from '../collab/word/docLook';
import { photoLine } from '../lib/pictureCredits';
import { bulletMark, numberJson } from '../collab/numbering';
import { GapInput } from './GapInput';
import { cellWideGaps, gapLength } from '../lib/gapLength';
import { gapKeys, gapHint } from '../lib/gapKeys';
import { byTouch, carry, mayCarry } from '../lib/touch';
import { DeckPlayer } from '../flash/DeckPlayer';
import { ChatGame } from '../minigames/inChat';
import { MiniTask } from '../minigames/MiniTask';
import { dropSourceNumbers } from '../lib/olNumbers';
import { LocalActivity, LocalActivityMode, LocalTimer } from '../communicative/LocalActivity';
import { EmptyQuestion } from '../editor/emptyQuestion';
import { LiveActivity } from '../communicative/LiveActivity';
import { ACTIVITY_LABELS, configFromNode } from '../communicative/model';
import { OfflineAnswers } from '../offline/answers';
import { OfflineMedia } from '../offline/OfflineMedia';
import { OfflineNote } from '../offline/OfflineNote';
import type { PauseUse } from '../media/PausePoints';
import {Concordance,concordanceRows} from '../linguistics/Concordance';
import {studioDefinition} from '../collab/studioForms';
import {InlineInvestigation} from '../linguistics/InlineInvestigation';
import { SpeakingActivity } from '../speaking/SpeakingActivity';
import type { SpeakingConfig } from '../speaking/types';
import { useCiteStyle } from '../lib/citeContext';
import { inText, orderFor, reference, refsTitle, type Source } from '../lib/cite';
import { PdfStack, toStack } from '../pdf/PdfStack';
import { PhonePages } from '../pdf/given/PhonePages';
import { OnPdf } from '../pdf/given/onPdf';
import { InkSvg, MARK_COLORS, ShapeSvg, answerSize, boxClass, boxStyle } from '../pdf/PdfNodes';
import { AnswerField } from '../pdf/AnswerField';
import { answerIn, hasAnswers } from '../pdf/answerBox';
import { ArtBody, type Art } from '../pdf/Art';
import type { PageSize } from '../pdf/pdfData';
import { createPortal } from 'react-dom';
import { TimelineFigure, type TlAttrs } from '../editor/Timeline';
import { CueCardsView } from '../editor/CueCards';
import { PanelFrame, PanelsGrid } from '../editor/PicturePanels';
import { FigureBlock } from '../editor/FigureNodes';
import { CalendarQuestion } from '../editor/CalendarNode';
import { ClockQuestion } from '../editor/ClockNode';
import { DiagramFrame, cellStyles, type DgAttrs, type DgKind } from '../editor/Diagram';
import { LetterGap } from './LetterGap';
import { PicFrame } from '../editor/Picture';
import { SHAPE_DEFAULT, shapeHtml, type ShapeAttrs } from '../collab/objects/shapeDraw';
import { listLabel } from '../lib/listLabel';
import { BankLinkCard } from '../editor/BankLink';
import { SurveyBlock } from './Survey';
import { LessonSurvey } from '../surveys/LessonSurvey';
import type { LessonSurvey as HeldSurvey } from '../surveys/inLesson';
import { splitFeedback } from '../feedback/written';
import { CriteriaList, FeedbackBand, TaskTip, TryNext, shortMark } from '../feedback/Given';
import { criteriaOf, guideOf, outOf, genreLabel } from '../lib/rubric';
import { PackQuestion } from './PackRender';
import { Marked, TheAnswer, TICK } from './TheAnswer';
import { answerFromKey } from '../lib/pack';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DefCard, type DefData } from '../editor/Definition';
import { speakerVars } from '../editor/Dialogue';
import { StressedWord } from '../editor/Stress';
import { LinkMark, intonRunsDeep, prosodyAttrs } from '../editor/Prosody';
import { SubstSlot, type SubstLines } from '../editor/Subst';
import { PhonView } from '../editor/Phonemes';
import { MomentNotes } from '../comments/MomentNotes';
import { TTBlock, useTrainingClass, type Fields, type TTKind } from '../training/Training';
import { trainerQuestions } from '../training/whoFills';
import { DictCutout } from '../editor/DictCut';
import { glabelAttrs } from '../editor/Symbols';
import { highlightBg } from '../editor/Highlight';
import { textColor } from '../editor/TextColor';
import { cellBg, cellCss, reactCss, resolveTable, tableClass, tableCss, type ResolvedCell, type TableLike } from '../lib/tableModel';
import '../editor/table.css';
import '../lessons/edges.css';
import { Icon } from '../editor/Icons';
import { Sym } from '../editor/Symbols';
import { Board, type BoardAttrs, type BoardMe } from './Board';
import { BoardTask, type BoardAttrs2 } from './BoardTask';
import { MentionTag } from '../editor/Mention';
import { AnswerMarkup, CodeKey } from './AnswerMarkup';
import { EarlierVersions, hasComments, lastHelps, WroteLastTime } from './EarlierVersions';
import { Chevron } from './Chevron';
import { filesKept, type ShownVersion } from '../lib/versions';
import type { Annotation, Code } from '../lib/annotations';
import { isMarked } from '../lib/needs';
import type { Correction, Mark } from '../lib/tasks';
import { RevealBlock } from '../editor/Reveal';
import { NextSub, subLetter, subShown, subTasksOf, useOpenSubs } from '../editor/SubTask';
import type { CoverMode, CoverProps } from '../editor/PicEdit';
import { MediaPlayer } from '../media/Player';
import { HearPart } from '../media/HearPart';
import { inside, partOf, soundsIn } from '../lib/recordingPart';
import { UploadBox, type UploadAnswer, type UploadAttrs } from '../editor/UploadNode';
import { SayActivity } from '../pronunciation/SayActivity';
import type { SayAnswer } from '../pronunciation/model';
import type { CollabAttrs } from '../collab/CollabTask';
import { LinkCardView } from '../editor/LinkCard';
import { DocHandIn, TheirDoc } from '../beside/DocHandIn';
import { docHandedIn, docIn } from '../beside/docIn';
import { IpaText } from '../editor/Ipa';
import { ReflectBlock } from './ReflectBlock';
import type { ReflectAnswer, RItem } from '../editor/Reflect';
import { LINK_ICON } from '../editor/LessonLink';
import { RefChip, useRefView } from './Identity';
import type { JSONContent } from '@tiptap/react';
import { AttrWords, ListWords, RichInline } from '../communicative/richText';
import { inlineOf } from '../communicative/richFields';
import { RichAnswer } from './RichAnswer';
import { BoxFrame, type BoxAttrs } from '../editor/TextBox';
import { emptyWordBox } from '../editor/readingLooks';
import { BoxMedia, ReadingContent, countPieces } from '../editor/ReadingFrame';
import { picOnly } from '../lib/picOnly';
import { heldAt, shownAnswers, shownContent, shownKeyOf, turner } from '../lib/keptPlaces';
import { useSteadyKeys, useKeepWriting } from './steady';
import { drawnCards, isAnswered, keyAnswers, matchWant, normalise, pickState, questionIds, scoreQuestion, splitKey, countWords, splitWords, textOf, type AnswerKey, type PickState, type Response, type Responses } from '../lib/questions';
import { PickStage, type PickLook } from './PickStage';
import { rightSay } from '../lib/rightSay';
import { gapWords } from '../lib/gapWords';
import { radioKeys, radioTab } from '../lib/radioKeys';
import { isTickBox, NUMBERED_TYPES, numberedExamples, numberQuestions, paragraphLead, questionLeads, readOnlyClock, rowsOf, saidNumber } from '../lib/questionNumbers';
import { AnswerTally } from '../messages/ask/tally';
import '../messages/ask/tally.css';
import type { SharedPick } from '../lib/picks';
import type { SentFeedback } from '../lib/feedback';
import { openNearGap } from '../lib/nearGap';
import '../collab/studioForms.css';
const CollabTask = later(() => import('../collab/CollabTask').then((m) => m.CollabTask), true); // it brings the whole document editor

const LETTERS = 'abcdefghijklmnop';

/** The two sides of a task on a narrow screen: whether its questions have been on the screen, and the way to them. */
export type Sides = { unseen: boolean; at: number; questions: () => void; show: (id: string) => void };
/** Few enough words to stand above the questions on a phone, and nothing to look at or listen to. */
const shortText = (nodes: JSONContent[]) => {
  let n = 0, plain = true;
  const walk = (x: JSONContent) => { n += x.text?.length ?? 0; if (['picture', 'image', 'media', 'video', 'audio', 'figure', 'table', 'board'].includes(x.type ?? '')) plain = false; x.content?.forEach(walk); };
  nodes.forEach(walk);
  return plain && n <= 420;
};

type Props = {
  content: JSONContent | null;
  responses: Responses;
  onChange?: (id: string, value: Response) => void;
  results?: AnswerKey | null; // when present, show right and wrong
  checkedQuestionIds?: string[]; // partial feedback: only these questions are checked
  checkedSubTasks?: string[];
  checkingSubTask?: string;
  onCheckSubTask?: (partId: string) => void;
  hideAnswers?: boolean; // show only right or wrong, not the correct answer
  onSides?: (sides: Sides | null) => void; // a narrow screen shows one side of a two-column task at a time
  disabled?: boolean;
  layout?: 'single' | 'two' | 'two-wide' | 'media';
  colScroll?: 'separate' | 'together';
  /** The length chosen for the task's gaps (`print.gap`), the same as on paper. */
  gaps?: string;
  revealed?: AnswerKey | null; // answers the teacher has revealed to the class
  revealedBeside?: boolean; // the teacher is in a learner's or a group's copy: revealed answers go beside what they wrote, as they see them, never over it
  flags?: string[]; // questions the learner flagged to come back to
  onToggleFlag?: (id: string) => void;
  /** On a learner's phone a question's number opens its gap. What to look at again is chosen in the list of tasks. */ fingers?: boolean;
  // "Draw a card" played together: the class pile, and who is looking at it.
  shared?: Record<string, SharedPick>;
  /** Who plays a random pick: the task's own way of working. Whole class is one pile for the class; On their own
   *  and In groups draw in their own copy of the task (a group shares its copy). Not given (a document, a
   *  preview): the pick's own choice (`play`) stands. */
  pickTogether?: boolean;
  onSharedDraw?: (pickId: string, next: PickState, seq: number) => void;
  onSharedReset?: (pickId: string) => void;
  teacher?: boolean;
  onOpenTask?: (taskId: string) => void; // links to another task in the lesson
  onOpenNotebook?: (entryId: string) => void; // links to a notebook page
  taskState?: (taskId: string) => 'open' | 'locked' | 'missing';
  classmates?: { id: string; name: string }[];
  selfId?: string;
  received?: SentFeedback[]; // peer feedback other learners sent to this learner
  classId?: string; // for audio clips
  itemId?: string; // saved lesson, used to enforce a recording's script setting
  taskId?: string;
  boardMe?: BoardMe; // who is posting on message boards
  /** One learner's answers, shown to their teacher. */
  work?: boolean;
  teacherMarks?: Record<string, Mark>; // teacher's marks on long answers
  trainerSet?: (id: string, fields: Record<string, string>) => void; // the trainer, filling in their part of a training form
  notSentUntil?: string; // learners: the button that hands in the files they have added, or 'parts' when each part has its own
  versions?: Record<string, ShownVersion[]>; // writing and files handed in before what is there now
  writingReview?: { anns: Annotation[]; corrections: Record<string, Correction>; codes: Code[] };
  liveHere?: boolean; // learners: the teacher is teaching this lesson now
  asExample?: boolean; // an example question, shown answered and numbered 0
  numberAs?: Record<string, { n: number; listed?: boolean }>; // a question's number in the whole task, when only part of it is drawn (the lesson editor)
  reviewAllParts?: boolean; // author review: inspect every part without changing learner progression
};

function DefWord({ word, data, children, space }: { word: string; data: DefData; children: ReactNode; space?:string }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLSpanElement>(null);
  const shut = useRef(0);
  const enter = () => window.clearTimeout(shut.current);
  const leave = () => {
    window.clearTimeout(shut.current);
    shut.current = window.setTimeout(() => !pinned && setOpen(false), 160);
  };
  const [at, setAt] = useState<{ top: number; left: number; below: boolean; vars?: Record<string, string> }>({ top: 0, left: 0, below: true });
  useEffect(() => {
    if (!pinned) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && !cardRef.current?.contains(e.target as Node) && (setPinned(false), setOpen(false));
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [pinned]);
  const place = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom > 320 || r.top < 320;
    const w = Math.min(320, window.innerWidth - 24);
    // The card is drawn on the page itself (a zoomed or tilted box around the word would push a
    // fixed card away from it), with the class colours of the word's place.
    const cs = getComputedStyle(ref.current!);
    const vars = Object.fromEntries(['--accent', '--accent-text', '--tint', '--tint-strong'].map((k) => [k, cs.getPropertyValue(k)]).filter(([, v]) => v));
    setAt({ below, top: below ? r.bottom + 6 : r.top - 6, left: Math.max(12, Math.min(r.left - 8, window.innerWidth - 12 - w)), vars });
  };
  useEffect(() => {
    if (!open) return;
    const close = () => (setOpen(false), setPinned(false));
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open]);
  return (
    <span
      ref={ref}
      className={'def-word' + (open ? ' open' : '')}
      onMouseEnter={() => (enter(), place(), setOpen(true))}
      onMouseLeave={leave}
    >
      <button type="button" className="def-trigger" aria-expanded={open} onClick={() => (place(), setPinned(!pinned), setOpen(!pinned))}>
        {children}
      </button>
      {open &&
        createPortal(
          <span ref={cardRef} className={'def-card' + (at.below ? ' below' : ' above')} style={{ top: at.top, left: at.left, ...(at.vars as object) }} role="tooltip" onMouseEnter={enter} onMouseLeave={leave}>
            <DefCard word={word} d={data} space={space}/>
          </span>,
          document.body,
        )}
    </span>
  );
}

function marks(text: ReactNode, m: JSONContent['marks'], space?:string) {
  let out = text;
  const def = m?.find((x) => x.type === 'definition');
  for (const mark of m ?? []) {
    if (mark.type === 'bold') out = <strong>{out}</strong>;
    else if (mark.type === 'italic') out = <em>{out}</em>;
    else if (mark.type === 'underline') out = <u>{out}</u>;
    else if (mark.type === 'strike') out = <s>{out}</s>;
    // Only an earlier version of a document has these here (collab/DocumentHistory.tsx): what it changed.
    else if (mark.type === 'suggestIns') out = <ins data-was="">{out}</ins>;
    else if (mark.type === 'suggestDel') out = <del data-was="">{out}</del>;
    else if (mark.type === 'link' && (/^https:\/\//i.test(mark.attrs?.href ?? '') || mark.attrs?.href?.startsWith(`${globalThis.location?.origin}/`))) out = <a href={mark.attrs!.href} target="_blank" rel="noopener noreferrer" className="web-link">{out}</a>;
    else if (mark.type === 'textColor') out = <span style={{ color: textColor(mark.attrs?.color) }}>{out}</span>;
    else if (mark.type === 'fontStyle') out = <span style={{ ...(mark.attrs?.family ? { fontFamily: `'${mark.attrs.family}'` } : {}), ...(mark.attrs?.pt ? { fontSize: `${mark.attrs.pt}pt` } : {}) }}>{out}</span>;
    else if (mark.type === 'highlight') out = <mark className="hl" style={{ backgroundColor: highlightBg(mark.attrs?.color) }}>{out}</mark>;
    // Only on the page a teacher watches while the AI works (src/ai/live): words arriving, crossed out or written in.
    else if (mark.type === 'aiLive') out = liveMark(mark.attrs, out);
    else if (mark.type === 'glabel') out = <span {...glabelAttrs(mark.attrs)}>{out}</span>;
    else {
      const p = prosodyAttrs(mark.type, mark.attrs);
      if (p) out = <span {...p}>{out}</span>;
    }
  }
  if (def) out = <DefWord space={space} word={String(text)} data={(def.attrs?.data ?? {}) as DefData}>{out}</DefWord>;
  return out;
}

function liveMark(a: Record<string, unknown> | undefined, inner: ReactNode, key?: string) {
  const Tag = a?.k === 'old' ? 'del' : a?.k === 'fresh' ? 'ins' : a?.block ? 'div' : 'span';
  return <Tag key={key} className={'ai-live-' + String(a?.k) + (a?.pen ? ' has-pen' : '') + (a?.gap ? ' is-gap' : '') + (a?.block ? ' is-block' : '')} data-step={a?.i as number | undefined} data-s={a?.s as string | undefined}>{inner}</Tag>;
}

// True on phone-sized screens.
function useNarrow() {
  const q = '(max-width: 700px)';
  const [n, setN] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setN(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return n;
}
const questionsIn = (n: JSONContent): string[] => [...(n.attrs?.id && QTYPES.includes(n.type ?? '') && !readOnlyClock(n) ? [n.attrs.id as string] : []), ...(n.content ?? []).flatMap(questionsIn)];

const QTYPES = NUMBERED_TYPES;
// A clock to read, or a calendar to read, is not a question and takes no number (as on paper): readOnlyClock.
/** How many numbered questions a task has, counted as the renderer numbers them (a matching counts each row). */
export function questionCount(content: JSONContent | null | undefined): number {
  let n = 0;
  const walk = (node: JSONContent) => {
    if (node.type === 'randomPick') return;
    const a = node.attrs;
    if (a?.id && !a.example && QTYPES.includes(node.type ?? '') && !(node.type === 'pq' && a.kind === 'speaking') && !readOnlyClock(node))
      n += rowsOf(node);
    node.content?.forEach(walk);
  };
  if (content) walk(content);
  return n;
}
// Reflection blocks are answered but not numbered.

export function TaskRenderer({ content: contentSaved, responses: responsesSaved, onChange: onAnswer, results: resultsSaved, checkedQuestionIds, checkedSubTasks, checkingSubTask, onCheckSubTask, disabled, hideAnswers, layout = 'single', colScroll = 'separate', gaps, revealed: revealedSaved, revealedBeside, flags, fingers, onToggleFlag, shared: sharedSaved, pickTogether, onSharedDraw: onDrawn, onSharedReset, teacher, onOpenTask, onOpenNotebook, taskState, classmates, selfId, received: receivedSaved, classId, itemId, taskId, boardMe, teacherMarks, trainerSet, work, writingReview, versions, notSentUntil, liveHere, asExample, numberAs, reviewAllParts, onSides }: Props) {
  // Answers are saved by the places of the options, which stay when the teacher takes one out or adds one
  // (lib/keptPlaces.ts). Everything below works on the task as it is shown; only here are the two turned into each other.
  const turn = useMemo(() => turner(contentSaved), [contentSaved]);
  const contentIn = useMemo(() => shownContent(contentSaved, { surveys: false }), [contentSaved]);
  const responsesIn = useMemo(() => (turn ? shownAnswers(contentSaved, responsesSaved) : responsesSaved), [turn, contentSaved, responsesSaved]);
  const resultsIn = useMemo(() => (resultsSaved ? shownKeyOf(contentSaved, resultsSaved) : resultsSaved), [contentSaved, resultsSaved]), revealedIn = useMemo(() => (revealedSaved ? shownKeyOf(contentSaved, revealedSaved) : revealedSaved), [contentSaved, revealedSaved]);
  const onChange = !turn || !onAnswer ? onAnswer : (id: string, value: Response) => onAnswer(id, turn(id, value, 'stored', responsesSaved[id]));
  const shared = !turn || !sharedSaved ? sharedSaved : Object.fromEntries(Object.entries(sharedSaved).map(([id, p]) => [id, turn(id, p, 'shown') as typeof p]));
  const onSharedDraw = !turn || !onDrawn ? onDrawn : (id: string, next: PickState, seq: number) => onDrawn(id, turn(id, next, 'stored'), seq);
  const received = !turn || !receivedSaved ? receivedSaved : receivedSaved.map((f) => ({ ...f, ratings: turn(f.blockId, f, 'shown').ratings }));
  const offlineActivity = useContext(LocalActivityMode);
  // A downloaded lesson: a minigame is played on the teacher's own screen.
  const onThisScreen = useContext(OfflineAnswers), chatGame = useContext(ChatGame), tally = useContext(AnswerTally);
  // A coursebook's own numbers before gaps are left out: we number the questions.
  const content = useMemo(() => intonRunsDeep(dropSourceNumbers(contentIn)), [contentIn]);
  const steady = useSteadyKeys(content);
  useKeepWriting(content);
  // A Collab document being read: its own numbers, as they are where it is written (collab/numbering.ts).
  const nearby = useMemo(() => gapWords(content), [content]);
  const docLook = useContext(DocLook), docNums = useMemo(() => (docLook && content ? numberJson(content, docLook.headNumbers) : null), [docLook?.headNumbers, content]); // eslint-disable-line react-hooks/exhaustive-deps
  const docRefs = useMemo(() => { if (!docLook || !content) return null; const refs = refData(content, docLook.headNumbers), heads = headList(refs); return { refs, heads, keys: readKeys(refs, heads) }; }, [docLook?.headNumbers, content]); // eslint-disable-line react-hooks/exhaustive-deps
  const docBoxes = useMemo(() => (docLook && content ? boxesOf(content, docLook.styles) : null), [docLook?.styles, content]); // eslint-disable-line react-hooks/exhaustive-deps
  const ungraded = useMemo(() => {
    const ids = new Set<string>();
    const visit = (node: JSONContent) => { if (node.attrs?.noCorrectAnswer && node.attrs.id) ids.add(String(node.attrs.id)); node.content?.forEach(visit); };
    if (content) visit(content);
    for (const [id, key] of Object.entries(resultsIn ?? {})) if (key.ungraded) ids.add(id);
    return ids;
  }, [content, resultsIn]);
  // Writing that gets feedback without a mark is read by the teacher, so it never says “No correct answer”.
  const readBack = useMemo(() => { const ids = new Set<string>(), visit = (n: JSONContent) => { if (n.attrs?.getsBack && n.attrs.id) ids.add(String(n.attrs.id)); n.content?.forEach(visit); }; if (content) visit(content); return ids; }, [content]);
  const results = resultsIn ? Object.fromEntries(Object.entries(resultsIn).filter(([id, entry]) => !ungraded.has(id) && !entry.ungraded)) : resultsIn;
  const revealed = revealedIn ? Object.fromEntries(Object.entries(revealedIn).filter(([id, entry]) => !ungraded.has(id) && !entry.ungraded)) : revealedIn;
  const citationStyle = useCiteStyle();
  const citationSources = useMemo(() => {
    const seen = new Map<string, Source>();
    const walk = (n: JSONContent) => { if (n.type === 'cite' && n.attrs?.src) { const source = n.attrs.src as Source; const key = source.id || JSON.stringify(source); if (!seen.has(key)) seen.set(key, source); } n.content?.forEach(walk); };
    if (content) walk(content);
    return orderFor([...seen.values()], citationStyle);
  }, [content, citationStyle]);
  const picCount: Record<string, number> = {}; // picture labels count on in reading order
  const [picked, setPicked] = useState<string | null>(null); // word picked from a word bank
  const [heldPair, setPair] = useState<{ id: string; side: 'l' | 'r'; i: number; words: string; under: boolean } | null>(null); // half-made match
  const hidden = (id: string) => !!hideAnswers && !revealed?.[id]; // “Try again” keeps the answers back, until the teacher shows them to the class
  const sounds = useMemo(() => soundsIn(content), [content]), checkedNow = (id: string) => (checkedQuestionIds ? checkedQuestionIds.includes(id) : !!resultsIn);
  const checkedId = (id: string) => !ungraded.has(id) && (checkedQuestionIds ? checkedQuestionIds.includes(id) : !!results);
  const lockedId = (id: string) => !!disabled || (checkedQuestionIds ? checkedQuestionIds.includes(id) : !!resultsIn);
  const locked = disabled || (!!results && !checkedQuestionIds);
  const training = useTrainingClass(classId);
  const boxMedia = useMemo(() => ({ classId }), [classId]);
  // A recording's pause points: one line for an answer, kept with the task's other answers and never marked.
  const pauseUse: PauseUse = { answers: responsesIn, onAnswer: onChange && !teacher && !!taskId ? (id, text) => onChange(id, text) : undefined, locked: lockedId };
  const narrow = useNarrow();
  // Which side of a two-column task is open on a phone. Another task opens on its first.
  const [tabOf, setTabOf] = useState({ task: taskId, i: 0 }), tab = tabOf.task === taskId ? tabOf.i : 0, setTab = (i: number) => setTabOf({ task: taskId, i });
  // Sub-tasks opened so far (by their id), and every sub-task of this task in order.
  const openSubs = useOpenSubs();
  const subs = useMemo(() => subTasksOf(content), [content]);
  const onPdf = useContext(OnPdf);
  // Covered pictures: boxes opened here. On the teaching screen the teacher's boxes open for the
  // whole class; learners then see what the teacher has opened.
  const [lastOpen, setLastOpen] = useState<string[]>([]); // writing with last time’s words open beside it
  const [covers, setCovers] = useState<Record<string, number[]>>({});
  const coverOf = (a: Record<string, unknown>): CoverProps | undefined => {
    const mode = String(a.cover ?? '') as CoverMode;
    if (!mode) return undefined;
    const pid = String(a.pid ?? '');
    const grid = Number(a.grid) || 3;
    const key = 'cov_' + pid;
    const byTeacher = String(a.coverBy ?? 'teacher') !== 'learner';
    const live = byTeacher && !!shared && !!pid && (teacher || !!liveHere);
    if (live && teacher)
      return { mode, grid, opened: shared?.[key]?.b ?? covers[pid] ?? [], canOpen: true, teacherTools: true, onChange: (b) => (setCovers((c) => ({ ...c, [pid]: b })), onSharedDraw?.(key, { h: [], b }, (shared?.[key]?.seq ?? 0) + 1)) };
    if (live) return { mode, grid, opened: shared?.[key]?.b ?? [], canOpen: false, onChange: () => {} };
    return { mode, grid, opened: covers[pid] ?? [], canOpen: true, teacherTools: !!teacher, onChange: (b) => setCovers((c) => ({ ...c, [pid]: b })) };
  };

  // Teaching screen: revealed answers are written into the questions, the way a learner's
  // answer looks (blue pen), instead of a chip next to an empty question.
  const penKey = teacher && revealed && !revealedBeside && !results ? revealed : null;
  const responses: Responses = useMemo(() => {
    if (!penKey) return responsesIn;
    const out: Responses = { ...responsesIn };
    for (const [id, e] of Object.entries(penKey)) {
      if (e.kind === 'gap') out[id] = e.answers[0] ?? '';
      else if (e.kind === 'mcq') out[id] = e.correct;
      else if (e.kind === 'multi') out[id] = e.correct;
      else if (e.kind === 'match') out[id] = e.map;
      else if (e.kind === 'drop' || e.kind === 'order') out[id] = e.answer;
      else if (e.kind === 'pack') out[id] = answerFromKey(e) as Responses[string];
      else if (e.kind === 'clock') out[id] = e.answer;
    }
    return out;
  }, [penKey, responsesIn]);
  const inPen = (id: string) => !!penKey?.[id] && penKey[id].kind !== 'writing';
  const pf = (id: string) => (inPen(id) ? ' pen-fill' : '');

  // Numbering: the same as on paper and in the editor (src/lib/questionNumbers.ts). Only the cards
  // of a random pick that were drawn are numbered, in the order they were drawn.
  // A pick played together uses the class pile; otherwise this person's own draws.
  // One answer to who plays: the task's way of working when it has one, else what the pick itself was given.
  const sharedOn = (node: JSONContent) => (pickTogether ?? node.attrs?.play === 'class') && !!shared;
  const pickOf = (node: JSONContent): PickState => {
    const id = node.attrs?.id as string;
    if (sharedOn(node)) return { h: shared?.[id]?.h ?? [], b: shared?.[id]?.b ?? [] };
    return pickState(responses[id]);
  };
  const numbering = numberQuestions(content, { asExample, cards: (node) => drawnCards(pickOf(node) as unknown as Response) });
  // The lesson editor draws one question at a time, with its number in the whole task.
  if (numberAs) for (const [qid, at] of Object.entries(numberAs)) {
    numbering.numbers[qid] = at.n;
    if (at.listed) numbering.listed.add(qid); else numbering.listed.delete(qid);
  }
  // Numbered lists carry on through the task, so no two questions share a number.
  const { numbers, listed, starts: listStart } = numbering;
  const plainExamples = numberedExamples(content);
  const wideGaps = cellWideGaps(content, gaps), longGaps = gapLength(gaps) === 'long';
  const said = (id: string) => saidNumber(numbering, id);
  // “Question 1: I … to Tokyo twice”: a question in a sentence is named with the words around it.
  const called = (id: string) => `Question ${said(id)}${nearby[id] ? `: ${nearby[id]}` : ''}`;
  // Questions whose number is drawn at the start of their sentence (see 'paragraph').
  const leadNum = new Set<string>();
  const leads = questionLeads(content);

  // Words already placed in drag-and-drop gaps.
  const placedWords: string[] = [];
  // Words an example has used: the word box shows them crossed out, as in a coursebook.
  const exampleWords: string[] = [];
  const collectDrops = (node: JSONContent) => {
    if (node.type === 'dropgap' && node.attrs?.example && node.attrs?.answer) exampleWords.push(String(node.attrs.answer));
    if (node.type === 'dropgap' && node.attrs?.id && isAnswered(responses[node.attrs.id])) placedWords.push(String(responses[node.attrs.id]));
    node.content?.forEach(collectDrops);
  };
  if (content) collectDrops(content);

  const FLAG = (
    <svg width="9" height="10" viewBox="0 0 20 22" aria-hidden="true">
      <path d="M3 21V2M3 3h12l-2.5 4L15 11H3" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
  const numBase = (id: string, offset = 0) => {
    const flagged = flags?.includes(id);
    // The only question of a task has no number, so nothing to tap: an unseen button above the writing box marked it.
    const alone = listed.has(id) && Object.keys(numbers).length === 1 && !flagged;
    if (fingers && onToggleFlag && offset === 0 && !checkedId(id) && (flagged || !listed.has(id)))
      return (
        <span className={'q-num flag-btn' + (flagged ? ' flagged' : '') + (listed.has(id) ? ' listed' : '')}>
          {!listed.has(id) && <span aria-hidden="true">{numbers[id]}</span>}
          <span className="flag-icon">{FLAG}</span>{flagged && <span className="sr-only">Question {said(id)}, to look at again</span>}
        </span>
      );
    if (onToggleFlag && !fingers && offset === 0 && !checkedId(id) && !alone)
      return (
        <button
          type="button"
          className={'q-num flag-btn' + (flagged ? ' flagged' : '') + (listed.has(id) ? ' listed' : '')}
          title={flagged ? 'You marked this question to check again. Tap to remove the mark' : 'Mark this question to check again'}
          aria-label={`Question ${said(id)}: ${flagged ? 'you marked it to check again. Tap to remove the mark' : 'mark it to check again'}`}
          aria-pressed={flagged}
          onClick={() => onToggleFlag(id)}
        >
          {!listed.has(id) && numbers[id]}
          <span className="flag-icon">{FLAG}</span>
        </button>
      );
    return listed.has(id) && offset === 0 ? null : (
      <sup className="q-num" aria-hidden="true">{numbers[id] + offset}</sup>
    );
  };

  const num = (id: string, offset = 0) => <>{numBase(id, offset)}{offset === 0 && ungraded.has(id) && !readBack.has(id) && <span className="ca-nca">No correct answer</span>}</>;

  // Answer the teacher has revealed, shown next to the question.
  const revealOf = (node: JSONContent): string | null => {
    const id = node.attrs?.id as string;
    const e = revealed?.[id];
    if (!e || checkedId(id) || inPen(id)) return null;
    const options: string[] = node.attrs?.options ?? [];
    switch (e.kind) {
      case 'gap':
        return keyAnswers(e).join(' / ');
      case 'mcq':
        return options[e.correct] ?? null;
      case 'multi':
        return isTickBox(node) ? (e.correct.length ? 'Tick this box' : null) : e.correct.map((i) => options[i]).join(', ');
      case 'drop':
      case 'order':
        return e.answer;
      case 'match':
        return e.map.map((m, i) => `${numbers[id] + i}–${LETTERS[m]}`).join('  ');
      default:
        return null;
    }
  };
  // An example: numbered 0, with its answer written in, like the first line of a coursebook exercise.
  const exampleOf = (node: JSONContent, key: string) => {
    const a = node.attrs ?? {};
    const options: string[] = a.options ?? [];
    const correct: number[] = Array.isArray(a.correct) ? a.correct : [a.correct];
    const answer = node.type === 'gap' ? (a.answers ?? [])[0] ?? '' : node.type === 'dropgap' ? String(a.answer ?? '') : correct.map((i) => options[i]).filter(Boolean).join(', ');
    const radio = node.type === 'choice' && (a.display === 'radio' || a.display === 'truefalse' || a.display === 'tfng');
    if (radio)
      return (
        <span key={key} className="example-q radio" data-bk={key}>
          {!plainExamples.has(node) && <sup className="q-n">0</sup>}
          {options.map((o, i) => (
            <span key={i} className={'ex-opt' + (correct.includes(i) ? ' on' : '')}>
              <span className="ex-dot" aria-hidden="true" />
              {o}
            </span>
          ))}
          <span className="ex-tag">Example</span>
        </span>
      );
    return (
      <span key={key} className="example-q" data-bk={key} title="Example">
        {!plainExamples.has(node) && <sup className="q-n">0</sup>}
        <span className="ex-answer">{answer || '…'}</span>
        {a.stem && <span className="wf-stem">{a.stem}</span>}
      </span>
    );
  };
  // A whole question as an example: the same question, answered in blue pen and not marked.
  const exampleBlock = (node: JSONContent, key: string) => {
    const id = String(node.attrs?.id ?? '');
    const { content: c, key: k } = splitKey({ type: 'doc', content: [{ ...node, attrs: { ...node.attrs, example: false } }] });
    const writingEx = node.type === 'writing';
    return (
      <div key={key} data-bk={key} className="example-block">
        <span className="ex-tag">Example</span>
        <TaskRenderer content={c} responses={writingEx ? { [id]: String(node.attrs?.model ?? '') } : {}} revealed={writingEx ? null : k} teacher disabled classId={classId} asExample />
      </div>
    );
  };
  const revealChip = (node: JSONContent) => {
    const t = revealOf(node);
    return t ? <span className="reveal-ans">{t}</span> : null;
  };
  // Beside a gap, which never breaks: the shown answer may go to the next line, so a phone shows all of it.
  const lineChip = (node: JSONContent) => { const chip = revealChip(node); return chip && <><wbr />{chip}</>; };

  const resultText = (key: string, id: string, shown: string, right: boolean | null, fix?: string) => (
    <span key={key} className="gap-result" data-qid={id}>
      {num(id)}
      <Marked given={shown} right={right} fix={hidden(id) ? undefined : fix} />
    </span>
  );

  // Question renderers ----------------------------------------------------------------

  const gap = (node: JSONContent, key: string) => {
    const id = node.attrs!.id as string;
    const value = String(responses[id] ?? '');
    const entry = results?.[id];
    if (checkedId(id)) {
      const score = scoreQuestion(entry, value);
      const right = score.max === 0 ? null : score.got === score.max;
      return resultText(key, id, value, right, entry?.kind === 'gap' ? entry.answers[0] : undefined);
    }
    if (node.attrs?.letters && node.attrs?.pattern)
      return (
        <span key={key} className="gap-wrap lg-wrap" data-qid={id}>
          {num(id)}
          <LetterGap key={id + pf(id)} pattern={String(node.attrs.pattern)} value={value} disabled={disabled} label={called(id)} className={pf(id)} onChange={(v) => onChange?.(id, v)} />
          {lineChip(node)}
        </span>
      );
    return (
      <span key={key} className={'gap-wrap' + (wideGaps.has(id) ? ' cell-wide' : longGaps ? ' long' : '')} style={wideGaps.has(id) ? { width: `calc(100% - ${wideGaps.get(id)}em)` } : undefined} data-qid={id}>
        {num(id)}
        <GapInput key={id + pf(id)} className={pf(id)} aria-label={called(id)} value={value} disabled={disabled} onChange={(e) => onChange?.(id, e.target.value)} />
        {node.attrs?.stem && <span className="wf-stem">{node.attrs.stem}</span>}
        {lineChip(node)}
      </span>
    );
  };

  // How many chose an option, once a message’s answers are counted (messages/ask/tally.ts).
  const optionCount = (id: string, i: number) => {
    const t = tally?.[id], n = t?.n[i] ?? 0;
    return !t?.of || (t.who && !n) ? null : <span className="opt-n">{t.who ?? n}<span className="sr-only">{t.who ? ' chose this' : n === 1 ? ' person chose this' : ' people chose this'}</span></span>;
  };
  const optionState = (id: string, i: number, chosen: number[], correct: number[]) => {
    if (!checkedId(id)) return chosen.includes(i) ? 'on' : '';
    if (scoreQuestion(results?.[id], responses[id]).max === 0) return chosen.includes(i) ? 'on' : '';
    // The right answer a learner didn't choose is outlined in ink and says “The answer”; what they chose is filled in.
    // A teacher looking at the answers of a question nobody has answered sees them filled in.
    if (correct.includes(i) && (!hidden(id) || chosen.includes(i))) return chosen.includes(i) || (teacher && !chosen.length) ? 'right' : 'missed';
    return chosen.includes(i) ? 'wrong' : '';
  };

  // attrs: the element's own, for options with their marks (src/editor/richWords.ts).
  const choiceOptions = (id: string, options: string[], multi: boolean, display: string, attrs?: Record<string, unknown>, inLine = false) => {
    const raw = responses[id];
    const chosen: number[] = Array.isArray(raw) ? raw : isAnswered(raw) ? [Number(raw)] : [];
    const entry = results?.[id];
    const correct = entry?.kind === 'multi' ? entry.correct : entry?.kind === 'mcq' ? [entry.correct] : [];
    const toggle = (i: number) => {
      if (multi) onChange?.(id, chosen.includes(i) ? chosen.filter((x) => x !== i) : [...chosen, i].sort());
      else onChange?.(id, chosen.includes(i) ? '' : i); // clicking the chosen option again clears it
    };
    return options.map((o, i) =>
      o.trim() ? (
        <Fragment key={i + pf(id)}><label className={'opt ' + optionState(id, i, chosen, correct) + (tally?.[id]?.of ? ' is-counted' : '') + pf(id)} style={tally?.[id]?.of ? ({ '--share': tally[id].n[i] / tally[id].of } as React.CSSProperties) : undefined}>
          <input type={multi ? 'checkbox' : 'radio'} name={id} checked={chosen.includes(i)} disabled={lockedId(id)} onChange={() => {}} onClick={() => toggle(i)} />
          {display === 'radio' ? (
            <span className={multi ? 'radio square' : 'radio'} data-letter={LETTERS[i]} aria-hidden="true" />
          ) : (
            <span className={multi ? 'letter square' : 'letter'} aria-hidden="true">
              {LETTERS[i]}
            </span>
          )}
          <span data-opt="" data-pic={picOnly(o) ? '' : undefined}>
            <AttrWords attrs={attrs} field={`options.${i}`} text={o} classId={classId} />
            {checkedId(id) && optionState(id, i, chosen, correct) === 'right' && <span className="sr-only">{chosen.includes(i) ? ', right' : ', the right answer'}</span>}
            {checkedId(id) && optionState(id, i, chosen, correct) === 'wrong' && <span className="sr-only">, not right</span>}
          </span>
          {optionState(id, i, chosen, correct) === 'missed' && <TheAnswer inLine={inLine} />}
          {optionCount(id, i)}
        </label><FixSpot node={attrs?.fix as string | undefined} field={`options.${i}`} choice /></Fragment>
      ) : null,
    );
  };

  const choice = (node: JSONContent, key: string) => {
    const a = node.attrs!;
    const id = a.id as string;
    const options: string[] = a.options ?? [];
    const display = (a.display ?? 'letters') as string;
    const multi = !!a.multi;
    if (display === 'dropdown') {
      // Options in the line, separated by slashes; the chosen one is circled.
      const raw = responses[id];
      const chosen: number[] = Array.isArray(raw) ? raw : isAnswered(raw) ? [Number(raw)] : [];
      const entry = results?.[id];
      const correct = entry?.kind === 'multi' ? entry.correct : entry?.kind === 'mcq' ? [entry.correct] : [];
      const shown = options.map((o, i) => ({ o, i })).filter((x) => x.o.trim());
      const pick = (i: number) => {
        if (multi) onChange?.(id, chosen.includes(i) ? chosen.filter((x) => x !== i) : [...chosen, i].sort());
        else onChange?.(id, chosen.includes(i) ? '' : i);
      };
      return (
        <span key={key} className="slash-choice" data-qid={id} role={multi ? 'group' : 'radiogroup'} aria-label={called(id)} onKeyDown={multi ? undefined : radioKeys}>
          {num(id)}
          {shown.map(({ o, i }, k) => {
            const state = optionState(id, i, chosen, correct);
            const isOk = checkedId(id) && state === 'right' && chosen.includes(i);
            return (
              <span key={i}>
                {k > 0 && <span className="slash-sep" aria-hidden="true">/</span>}
                <button
                  type="button"
                  role={multi ? 'checkbox' : 'radio'}
                  aria-checked={chosen.includes(i)}
                  tabIndex={multi ? undefined : radioTab(chosen.includes(i), k === 0, shown.some((x) => chosen.includes(x.i)))}
                  key={i + pf(id)}
                  className={'slash-opt ' + state + pf(id)}
                  disabled={lockedId(id)}
                  onClick={() => pick(i)}
                >
                  <AttrWords attrs={a} field={`options.${i}`} text={o} classId={classId} />
                  {checkedId(id) && (state === 'missed' ? <TheAnswer inLine /> : state && <span className="sr-only">{state === 'wrong' ? ', not right' : chosen.includes(i) ? ', right' : ', the right answer'}</span>)}
                  {optionCount(id, i)}
                </button>
                {isOk && TICK}
              </span>
            );
          })}
          {revealChip(node)}
        </span>
      );
    }
    if (isTickBox(node)) return <span key={key} className="tick-choice" data-qid={id}>{choiceOptions(id, options, true, 'radio', a, true)}{revealChip(node)}</span>;
    if (display === 'radio')
      return (
        <span key={key} className="stacked-choice" data-qid={id} role={multi ? 'group' : 'radiogroup'} aria-label={`Question ${said(id)}`}>
          {!leadNum.has(id) && <span className="stack-num">{num(id)}</span>}
          <span className="stack">
            {choiceOptions(id, options, multi, display, a)}
            {revealChip(node)}
          </span>
        </span>
      );
    return (
      <span key={key} className={'inline-choice d-' + display} data-qid={id} role={multi ? 'group' : 'radiogroup'} aria-label={`Question ${said(id)}`}>
        {num(id)}
        {choiceOptions(id, options, multi, display, a, true)}
        {revealChip(node)}
      </span>
    );
  };

  const mcq = (node: JSONContent, key: string) => {
    const id = node.attrs!.id as string;
    return (
      <fieldset key={key} className="mcq-q" data-qid={node.attrs?.id}>
        <legend>
          {num(id)}
          <AttrWords attrs={node.attrs} field="prompt" text={String(node.attrs!.prompt ?? '')} classId={classId} /><FixSpot node={node} field="prompt" />
        </legend>
        <div className="opts">{choiceOptions(id, node.attrs!.options ?? [], !!node.attrs!.multi, 'letters', node.attrs)}</div>
        {revealChip(node)}
        {notesFor(node)}
      </fieldset>
    );
  };

  const match = (node: JSONContent, key: string) => {
    const a = node.attrs!;
    const id = a.id as string;
    const left: string[] = a.left ?? [];
    const right: string[] = a.right ?? [];
    const raw = responses[id];
    const chosen: number[] = Array.isArray(raw) ? raw : [];
    const entry = results?.[id];
    const map = entry?.kind === 'match' ? matchWant(entry, raw) : [];
    // The half that is picked goes with its words when the teacher adds a pair or takes one out.
    const heldNow = heldPair?.id === id ? heldAt(heldPair, heldPair.side === 'l' ? left : right) : null;
    const pair = heldPair && heldNow !== null ? { ...heldPair, i: heldNow } : null;
    const live = !checkedId(id) && !disabled;
    const setMatch = (li: number, rk: number) => {
      const next = [...chosen];
      while (next.length < left.length) next.push(-1);
      next[li] = next[li] === rk ? -1 : rk;
      onChange?.(id, next);
      setPair(null);
    };
    // On a phone the two halves may stand one under the other, by the lesson's look: the words say where.
    const under = (el: HTMLElement) => { const q = el.closest('.match-q'), l = q?.querySelector('.match-left'), r = q?.querySelector('.match-right'); return !!l && !!r && r.getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 2; };
    const pickLeft = (i: number, el: HTMLElement) => {
      if (!live) return;
      if (pair?.id === id && pair.side === 'r') return setMatch(i, pair.i);
      if ((chosen[i] ?? -1) >= 0 && !(pair?.id === id && pair.side === 'l' && pair.i === i)) {
        // Tapping a matched item clears it and lets the learner choose again.
        const next = [...chosen];
        next[i] = -1;
        onChange?.(id, next);
      }
      setPair(pair?.side === 'l' && pair.i === i ? null : { id, side: 'l', i, words: left[i] ?? '', under: under(el) });
    };
    const pickRight = (k: number, el: HTMLElement) => {
      if (!live) return;
      if (pair?.id === id && pair.side === 'l') return setMatch(pair.i, k);
      setPair(pair?.side === 'r' && pair.i === k ? null : { id, side: 'r', i: k, words: right[k] ?? '', under: under(el) });
    };
    // With a finger: an answer goes to a line, from the list or from another line, and back to the list. A line with no answer
    // goes to one. The letter goes at once, the rest after a moment's hold, so a quick move over the words still scrolls.
    const drag = (e: React.PointerEvent<HTMLElement>, side: 'l' | 'r', n: number) => {
      if (!live) return;
      const q = e.currentTarget.closest('.match-q'), k = side === 'r' ? n : chosen[n] ?? -1, placed = side === 'l' && k >= 0;
      carry(e, {
        hold: (e.target as Element).closest('.letter, .match-slot.filled') ? 0 : 200,
        onto: side === 'l' && !placed ? '.match-right > li' : placed ? '.match-left > li, .match-right' : '.match-left > li', within: q,
        of: placed ? q?.querySelectorAll('.match-right .match-item')[k] : null,
        start: () => setPair(null),
        drop: (to) => {
          if (!to) return;
          const next = left.map((_, i) => chosen[i] ?? -1), at = to.matches('li') ? [...to.parentElement!.children].indexOf(to) : -1;
          if (side === 'l') next[n] = placed ? -1 : at;
          if (side === 'r' || (placed && at >= 0)) next[at] = k;
          if (next.some((x, i) => x !== (chosen[i] ?? -1))) onChange?.(id, next);
        },
      });
    };
    const active = (side: 'l' | 'r', i: number) => pair?.id === id && pair.side === side && pair.i === i;
    const waiting = pair?.id === id;
    const done = checkedId(id);
    // After Check the meaning is under its words, so on a phone the list is only there for what no row shows.
    const shown = (i: number) => [chosen[i], !hidden(id) ? map[i] : -1].filter((x): x is number => x !== undefined && x >= 0);
    const allShown = done && right.every((_, k) => left.some((_l, i) => shown(i).includes(k)));
    const meaning = (k: number) => <span className="match-said"><span className="match-ltr">{LETTERS[k]}</span> <ListWords attrs={a} list="right" text={right[k] ?? ''} classId={classId} /></span>;
    return (
      <div key={key} className={'match-q' + (waiting ? ' waiting-' + pair!.side : '') + (done ? ' is-done' : '') + (allShown ? ' all-shown' : '')} data-qid={id} ref={mayCarry}>
        <ol className="match-left">
          {left.map((l, i) => {
            const c = chosen[i] ?? -1;
            const unkeyed = map[i] < 0 || map[i] === undefined;
            const ok = checkedId(id) && !unkeyed && c === map[i];
            return (
              <li key={i}>
                {num(id, i)}
                <button type="button" className={'match-item' + (active('l', i) ? ' active' : '')} data-pair={!checkedId(id) && c >= 0 ? i % 6 : undefined} disabled={!live} onPointerDown={(e) => drag(e, 'l', i)} onClick={(e) => pickLeft(i, e.currentTarget)}>
                  <span className="match-l" data-pic={picOnly(l) ? '' : undefined}><ListWords attrs={a} list="left" text={l} classId={classId} /></span>
                  {checkedId(id) ? (
                    <span className="gap-result">
                      <Marked given={c >= 0 ? meaning(c) : ''} right={unkeyed ? null : ok} fix={!hidden(id) && map[i] >= 0 ? meaning(map[i]) : undefined} />
                    </span>
                  ) : (
                    <span key={pf(id)} className={'match-slot' + (c >= 0 ? ' filled' : '') + pf(id)} aria-label={c >= 0 ? `Matched with ${LETTERS[c]}` : 'Not matched yet'}>
                      {c >= 0 ? LETTERS[c] : ''}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        <ul className="match-right">
          {right.map((r, k) => (
            <li key={k}>
              <button type="button" className={'match-item' + (active('r', k) ? ' active' : '') + (chosen.includes(k) && !checkedId(id) ? ' used' : '')} data-pair={chosen.includes(k) && !checkedId(id) ? chosen.indexOf(k) % 6 : undefined} disabled={!live} onPointerDown={(e) => drag(e, 'r', k)} onClick={(e) => pickRight(k, e.currentTarget)}>
                <span className="letter" aria-hidden="true">
                  {LETTERS[k]}
                </span>
                <span data-pic={picOnly(r) ? '' : undefined}><ListWords attrs={a} list="right" text={r} classId={classId} /></span>
              </button>
            </li>
          ))}
        </ul>
        {live && <span className="match-help" aria-live="polite">{waiting ? (pair!.side === 'l' ? (pair!.under ? 'Now choose its match below.' : 'Now choose its match on the right.') : pair!.under ? 'Now choose the item above.' : 'Now choose the item on the left.') : 'Tap an item, then tap its match.' + (byTouch() ? ' Or drag it.' : '')}</span>}
        {notesFor(node)}
        {revealChip(node) && <div className="match-reveal">{revealChip(node)}</div>}
      </div>
    );
  };

  const dropgap = (node: JSONContent, key: string) => {
    const id = node.attrs!.id as string;
    const value = isAnswered(responses[id]) ? String(responses[id]) : '';
    const entry = results?.[id];
    if (checkedId(id)) {
      const score = scoreQuestion(entry, value);
      return resultText(key, id, value, score.max === 0 ? null : score.got === score.max, entry?.kind === 'drop' ? entry.answer : undefined);
    }
    return (
      <span key={key} className="gap-wrap" data-qid={id}>
        {num(id)}
        <button
          type="button"
          key={id + pf(id)}
          className={'drop-slot' + (value ? ' filled' : '') + (picked ? ' ready' : '') + pf(id)}
          disabled={disabled}
          aria-label={value ? `Question ${said(id)}: ${value}. Tap to remove` : `Question ${said(id)}: empty. Pick a word, then tap here${nearby[id] ? `. ${nearby[id]}` : ''}`}
          onClick={() => {
            if (picked) {
              onChange?.(id, picked);
              setPicked(null);
            } else if (value) onChange?.(id, '');
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const w = e.dataTransfer.getData('text/plain');
            if (w) onChange?.(id, w);
            setPicked(null);
          }}
        >
          {value || ' '}
        </button>
        {lineChip(node)}
      </span>
    );
  };

  const wordbank = (node: JSONContent, key: string) => {
    // Always in alphabetical order, so the list is the same every time and on paper.
    const words: string[] = [...((node.attrs?.words ?? []) as string[])].sort((x, y) => x.localeCompare(y, undefined, { sensitivity: 'base' }));
    const remaining = [...placedWords];
    return (
      <div key={key} className="word-bank-row">
      <div className="word-bank one-look" role="group" aria-label="Words to use">
        {words.map((w, i) => {
          const usedAt = remaining.findIndex((p) => normalise(p) === normalise(w));
          const used = usedAt >= 0;
          if (used) remaining.splice(usedAt, 1);
          return (
            <button
              type="button"
              key={i}
              className={'bank-word' + (used ? ' used' : '') + (picked === w ? ' picked' : '') + (exampleWords.some((x) => normalise(x) === normalise(w)) ? ' in-example' : '')}
              disabled={locked || used}
              draggable={!locked && !used}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', w);
                e.dataTransfer.effectAllowed = 'move';
                // A clean pill as the drag image, without a white box around it.
                const ghost = document.createElement('span');
                ghost.className = 'drag-ghost';
                ghost.textContent = w;
                document.body.appendChild(ghost);
                e.dataTransfer.setDragImage(ghost, ghost.offsetWidth / 2, ghost.offsetHeight / 2);
                setPicked(w);
                window.setTimeout(() => ghost.remove(), 0);
              }}
              onDragEnd={() => setPicked(null)}
              onPointerDown={(e) => !locked && !used && carry(e, { onto: '.drop-slot:not(:disabled)', within: e.currentTarget.closest('.task-columns') ?? e.currentTarget.closest('.task-body'), start: () => setPicked(w), drop: (slot) => { const q = slot?.closest<HTMLElement>('[data-qid]')?.dataset.qid; if (q) onChange?.(q, w); setPicked(null); } })}
              onClick={() => setPicked(picked === w ? null : w)}
            >
              <ListWords attrs={node.attrs} list="word" text={w} classId={classId} />
            </button>
          );
        })}
      </div>
        {!locked && <span className="hint bank-hint">{picked ? 'Now tap a gap.' : 'Tap a word, then tap a gap. Or drag it.'}</span>}
      </div>
    );
  };

  const order = (node: JSONContent, key: string) => {
    const id = node.attrs!.id as string;
    const words: string[] = node.attrs?.words ?? [];
    const placed = isAnswered(responses[id]) ? splitWords(String(responses[id])) : [];
    const pool = [...words];
    for (const p of placed) {
      const k = pool.indexOf(p);
      if (k >= 0) pool.splice(k, 1);
    }
    const entry = results?.[id];
    if (checkedId(id)) {
      const score = scoreQuestion(entry, responses[id]);
      const ok = score.max > 0 && score.got === score.max;
      return (
        <div key={key} className="order-q" data-qid={id}>
          {num(id)}
          <Marked given={placed.join(' ')} right={score.max === 0 ? null : ok} fix={!hidden(id) && entry?.kind === 'order' ? entry.answer : undefined} says />
          {notesFor(node)}
        </div>
      );
    }
    return (
      <div key={key} className="order-q" data-qid={id}>
        <div className="order-line">
          {num(id)}
          {placed.length === 0 && <span className="order-empty">Tap the words in order</span>}
          {placed.map((w, i) => (
            <button key={i + pf(id)} type="button" className={'bank-word placed' + pf(id)} disabled={disabled} onClick={() => onChange?.(id, placed.filter((_, k) => k !== i).join(' '))}>
              {w}
            </button>
          ))}
        </div>
        {revealChip(node)}
        <div className="order-pool">
          {pool.map((w, i) => (
            <button key={i} type="button" className="bank-word" disabled={disabled} onClick={() => onChange?.(id, [...placed, w].join(' '))}>
              {w}
            </button>
          ))}
        </div>
      </div>
    );
  };

  // The teacher's mark and comment, under the writing or the files they are for.
  const markOf = (node: JSONContent, given = teacherMarks?.[node.attrs!.id as string]) => {
    const id = node.attrs!.id as string, said = splitFeedback(given?.comment), guide = guideOf(node.attrs);
    // Feedback in its parts: what went well, their marks against the guide, and one thing to try next.
    if (given && said) return (
      <div className="t-mark gfb">
        <span className="t-mark-head"><span className="eyebrow">{given.by ?? 'Your teacher'}</span></span>
        <FeedbackBand areas={node.attrs?.getsBack?.kind === 'areas' ? node.attrs.getsBack.areas : []} mark={guide && given.crit ? shortMark(guide, given.crit) : ''}>{said.well}</FeedbackBand>
        <TaskTip>{said.tip}</TaskTip>
        {guide && given.crit && <CriteriaList guide={guide} crit={given.crit} />}
        <TryNext>{said.next}</TryNext>
      </div>
    );
    return given && (given.score !== null || given.comment) && (
      <div className="t-mark">
        <span className="t-mark-head">
          <span className="eyebrow">{given.by ?? 'Your teacher'}</span>
          {!ungraded.has(id) && given.score !== null && (
            <span className="t-mark-score">
              {given.score} / {given.max ?? outOf(node.attrs)}
            </span>
          )}
        </span>
        {!ungraded.has(id) && criteriaOf(node.attrs) && given.crit && (
          <span className="t-rubric">
            {criteriaOf(node.attrs)!.map((c) => (
              <span key={c.name} className="t-rubric-row">
                <span>{c.name}</span>
                <span className="t-rubric-bar" aria-hidden="true">
                  <span style={{ width: `${((given.crit?.[c.name] ?? 0) / c.max) * 100}%` }} />
                </span>
                <strong>
                  {given.crit?.[c.name] ?? '–'} / {c.max}
                </strong>
              </span>
            ))}
          </span>
        )}
        {given.comment && <p>{given.comment}</p>}
      </div>
    );
  };

  // While a learner changes what they handed in, the mark and the notes belong to that version, not to the new words.
  const changing = (id: string) => !!versions?.[id]?.some((v) => v.current);
  const before = (node: JSONContent, files?: UploadAttrs) => { const id = node.attrs!.id as string; return versions?.[id]?.length ? <EarlierVersions of={id} versions={versions[id]} codes={writingReview?.codes ?? []} classId={classId ?? ''} files={files} mark={(m) => markOf(node, m)} /> : null; };
  // A training form as it was handed in before, with what the trainer wrote on it. While it is being changed it is the form itself.
  const formBefore = (node: JSONContent) => { const id = node.attrs!.id as string, old = (versions?.[id] ?? []).filter((v) => !v.current); return old.length ? <EarlierVersions of={id} versions={old} codes={[]} classId={classId ?? ''} mark={() => null} form={(v) => <TTBlock kind={(node.attrs?.kind ?? 'analysis') as TTKind} title={String(node.attrs?.title ?? '')} mode="complete" data={{}} value={v.response as unknown as Fields | undefined} def={node.attrs?.def ?? undefined} trainer={{ questions: trainerQuestions(node.attrs ?? {}), fields: v.mark?.fields }} old />} /> : null; };
  const stillThere = (id: string) => changing(id) && <p className="hint">Your teacher has the version you handed in. Hand in again to send the new one.</p>;

  const writing = (node: JSONContent, key: string) => {
    const id = node.attrs!.id as string;
    const raw = responses[id];
    const rich = !!node.attrs?.rich;
    const text = textOf(raw);
    const count = countWords(text);
    const min = node.attrs?.minWords as number | null;
    const max = node.attrs?.maxWords as number | null;
    const aim = min && max ? `${min}–${max} words` : min ? `at least ${min} words` : max ? `up to ${max} words` : '';
    const under = !!min && count < min;
    const over = !!max && count > max;
    const again = changing(id), corr = again ? undefined : writingReview?.corrections?.[id];
    const myAnns = (again ? [] : writingReview?.anns ?? []).filter((a) => a.target === 'answer' && a.qid === id);
    const fixing = corr?.status === 'open';
    const wLocked = lockedId(id) && !fixing, handedIn = checkedId(id) && !fixing;
    // While they write again, what they wrote last time opens beside it (under it on a phone), and only when they ask.
    const olds = versions?.[id] ?? [], beside = again && !wLocked, lastId = `last-${id}`, showLast = beside && lastOpen.includes(id);
    // What the teacher gave comes first. Their notes are written in the learner's own words, so a plain text isn't there a second time.
    const gaveBack = !again && handedIn && isMarked(teacherMarks?.[id]), inNotes = wLocked && handedIn && !rich && !corr && myAnns.length > 0;
    return (
      <div key={key} className="writing-q">
        {!leads.following.has(id) && num(id)}
        {(node.attrs?.genre || criteriaOf(node.attrs)) && (
          <span className="writing-meta">
            {node.attrs?.genre && <span className="writing-genre">{genreLabel(node.attrs.genre)}</span>}
            {!ungraded.has(id) && criteriaOf(node.attrs) && <span className="hint">Marked on {criteriaOf(node.attrs)!.map((c) => c.name.toLowerCase()).join(', ')}</span>}
          </span>
        )}
        {!beside ? before(node) : lastHelps(olds, text) && (
          <button type="button" className="btn small-btn wr-last-b" aria-expanded={showLast} aria-controls={showLast ? lastId : undefined} onClick={() => setLastOpen((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]))}>
            {hasComments(olds.at(-1)) ? 'Last time, with your teacher’s comments' : 'What you wrote last time'}<Chevron open={showLast} />
          </button>
        )}
        {gaveBack && markOf(node)}
        {(myAnns.length > 0 || corr) && (
          <div className="wr-review">
            <span className="eyebrow">
              {corr?.status === 'open' ? `${corr.by ?? 'Your teacher'} marked some things to correct` : corr?.status === 'resubmitted' ? 'Corrections sent. Your teacher will check them.' : corr?.status === 'approved' ? `${corr.by ?? 'Your teacher'} approved your corrections` : 'Your teacher’s notes'}
            </span>
            <AnswerMarkup of={id} text={corr?.before ?? text} anns={myAnns} codes={writingReview?.codes ?? []} />
            <CodeKey codes={writingReview?.codes ?? []} />
            {fixing && <span className="hint">Correct your writing in the box below. Then press “Send my corrections” at the bottom.</span>}
          </div>
        )}
        {!inNotes && <div className={'wr-now' + (showLast ? ' has-last' : '')} data-writes={id}>
        {rich ? (
          <RichAnswer
            value={raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as JSONContent) : null}
            onChange={(v) => onChange?.(id, v)}
            disabled={wLocked}
            spellcheck={!!node.attrs?.spellcheck}
            label={`Question ${said(id)}`}
          />
        ) : (
          <textarea
            aria-label={`Question ${said(id)}`}
            value={typeof raw === 'string' ? raw : text}
            disabled={wLocked}
            rows={8}
            spellCheck={!!node.attrs?.spellcheck}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize={node.attrs?.spellcheck ? 'sentences' : 'none'}
            onChange={(e) => onChange?.(id, e.target.value)}
            placeholder="Write your answer here"
          />
        )}
        {showLast && <WroteLastTime id={lastId} of={id} versions={olds} codes={writingReview?.codes ?? []} classId={classId ?? ''} mark={(m) => markOf(node, m)} />}
        </div>}
        <span className={'word-count' + (!handedIn && (under || over) ? ' off' : '')}>
          {count} {count === 1 ? 'word' : 'words'}
          {handedIn ? (writingReview && !isMarked(teacherMarks?.[id]) ? '. Your teacher has it.' : '') : <>{aim ? ` · ${aim}` : ''}{under ? ' · keep going' : over ? ' · too long' : ''}</>}
        </span>
        {again ? stillThere(id) : !gaveBack && markOf(node)}
      </div>
    );
  };

  // Hints and feedback for wrong answers, shown under the line they belong to.
  const notesFor = (node: JSONContent) => {
    if (!resultsIn && !revealedIn) return null;
    const ids: string[] = [];
    const collect = (x: JSONContent) => {
      if (x.attrs?.id && QTYPES.includes(x.type ?? '')) ids.push(x.attrs.id);
      x.content?.forEach(collect);
    };
    collect(node);
    // Checked, or shown by the teacher: the part of the recording with the answer.
    const heard = ids.flatMap((id) => { const at = (checkedNow(id) && resultsIn?.[id]?.heard) || revealedIn?.[id]?.heard, on = at && sounds.filter((s) => s.media === at.media).map((s) => inside(at, s.part)).find(Boolean); return on ? [{ id, at: { media: at.media, ...on } }] : []; });
    const hear = heard.length > 0 && <div className="hps">{heard.map(({ id, at }) => <HearPart key={id} at={at} taskId={boardMe?.taskId ?? taskId} teacher={!!teacher} said={said(id)} n={heard.length > 1 ? <sup className="q-num">{numbers[id]}</sup> : undefined} />)}</div>;
    const notes = !results ? [] : ids
      .map((id) => {
        const e = results[id];
        if (!e || scoreQuestion(e, responses[id]).got === scoreQuestion(e, responses[id]).max) return null;
        // Feedback written for the option the learner picked, otherwise the question's feedback.
        const r = responses[id];
        const optFb = e.kind === 'mcq' || e.kind === 'multi' ? e.optFb : undefined;
        const picks = optFb ? (Array.isArray(r) ? (r as number[]) : [Number(r)]).filter((x) => optFb[x]?.trim()) : [];
        const optText = !hideAnswers ? picks.map((x) => optFb?.[x]).join(' ') : '';
        const text = hideAnswers ? e.hint : optText || e.feedback;
        // The hint or feedback with its marks, when the teacher formatted it (src/editor/richWords.ts); feedback
        // for an option has its own (feedback.0, feedback.1…).
        if (optText) return { id, text: picks.map((x, n) => { const d = e.richWords?.[`feedback.${x}`]; return <Fragment key={x}>{n ? ' ' : ''}{d?.content?.length ? <RichInline nodes={inlineOf(d)} classId={classId} /> : optFb?.[x]}</Fragment>; }) };
        const marked = e.richWords?.[hideAnswers ? 'hint' : 'feedback'];
        return text ? { id, text: marked?.content?.length ? <RichInline nodes={inlineOf(marked)} classId={classId} /> : text } : null;
      })
      .filter(Boolean) as { id: string; text: ReactNode }[];
    if (!notes.length) return hear || null;
    return (<>
      <div className={'q-notes' + (hideAnswers ? ' hint' : '')}>
        {notes.map((nt) => (
          <span key={nt.id}>
            <sup className="q-num">{numbers[nt.id]}</sup>
            {hideAnswers ? 'Hint: ' : ''}
            {nt.text}
          </span>
        ))}
      </div>{hear}</>
    );
  };

  // An answer box on a PDF's page (src/pdf/answerBox.ts): the box is the page's, the words are the learner's.
  const answerOn = (node: JSONContent, size: number) => {
    const id = node.attrs!.id as string, raw = responses[id], value = textOf(raw), label = `Question ${said(id)}`;
    if (node.type === 'gap') {
      const entry = results?.[id], done = checkedId(id), score = done ? scoreQuestion(entry, value) : null, right = !score ? undefined : score.max === 0 ? null : score.got === score.max;
      return <AnswerField kind="gap" size={size} value={value} label={label + (right === true ? ', right' : right === false ? ', not right' : '')} disabled={disabled || lockedId(id)} right={right} mark={right ? TICK : null} fix={right === false && !hideAnswers && entry?.kind === 'gap' ? entry.answers[0] : undefined} shown={revealOf(node)} className={pf(id).trim()} onChange={(v) => onChange?.(id, v)} />;
    }
    const words = countWords(value), min = node.attrs?.minWords as number | null, max = node.attrs?.maxWords as number | null;
    const aim = min && max ? `${min}–${max} words` : min ? `at least ${min} words` : max ? `up to ${max} words` : '';
    return <AnswerField kind="writing" spell={!!node.attrs?.spellcheck} size={size} value={value} label={label} disabled={lockedId(id)} shown={revealOf(node)} className={pf(id).trim()} foot={aim && !lockedId(id) ? <span className="pdf-ans-aim">{words} {words === 1 ? 'word' : 'words'} · {aim}</span> : undefined} onChange={(v) => onChange?.(id, v)} />;
  };

  // Document --------------------------------------------------------------------------------

  // A cell of a table, dressed as its table says (src/lib/tableModel.ts).
  const tableCell = (node: JSONContent, key: string, c?: ResolvedCell) => {
    const Tag = node.type === 'tableHeader' ? 'th' : 'td';
    return (
      <Tag key={key} colSpan={c?.cs ?? node.attrs?.colspan ?? 1} rowSpan={c?.rs ?? node.attrs?.rowspan ?? 1} data-bg={c?.bg || undefined} style={c ? reactCss(cellCss(c)) : { backgroundColor: cellBg(node.attrs?.bg), textAlign: node.attrs?.align || undefined }}>
        {node.content?.map((x, i) => render(x, key + '.' + i))}
      </Tag>
    );
  };
  const renderInner = (node: JSONContent, key: string): ReactNode => {
    const kids = () => node.content?.map((c, i) => render(c, key + '.' + i));
    switch (node.type) {
      case 'cite': {
        const source = node.attrs?.src as Source | undefined;
        const number = source ? citationSources.findIndex((s) => (s.id || JSON.stringify(s)) === (source.id || JSON.stringify(source))) + 1 : 1;
        return <span key={key} className="cite" title={source?.title}>{source ? inText(source, citationStyle, node.attrs?.page, node.attrs?.narrative, number || 1) : '(source)'}</span>;
      }
      case 'refList':
        return <div key={key} className="reflist"><h2 className="reflist-h">{refsTitle(citationStyle)}</h2>{citationSources.map((source, i) => <p className="reflist-item" key={source.id || i}>{reference(source, citationStyle, i + 1).map((piece, j) => piece.i ? <i key={j}>{piece.t}</i> : <span key={j}>{piece.t}</span>)}</p>)}</div>;
      case 'doc':
        return <>{kids()}{docRefs && node === content && <ReadEnds refs={docRefs.refs} keys={docRefs.keys} />}</>;
      case 'aiLive':
        return liveMark(node.attrs, kids(), key);
      case 'toc':
        return docRefs ? <ReadList key={key} node={node} {...docRefs} /> : null;
      case 'crossRef':
        return docRefs ? <ReadXref key={key} node={node} {...docRefs} /> : <span key={key}>{String(node.attrs?.last ?? '')}</span>;
      case 'footnote':
        return docRefs ? <ReadNote key={key} node={node} refs={docRefs.refs} id={docRefs.keys.get(node)} /> : null;
      case 'indexEntry':
      case 'bookmark':
        return docRefs ? <span key={key} data-ref-id={docRefs.keys.get(node)} /> : null;
      case 'paragraph': {
        if (!docLook && photoLine(node)) return null; // the credits are at the end of the lesson (PictureCredits)
        // A question whose options are listed under it (multiple choice as a list, true or false…):
        // its number goes at the start of the question, as on paper, not beside the options.
        const { lead, follows } = paragraphLead(node, leads);
        if (lead) leadNum.add(lead);
        return (
          <div key={key} className={'para' + (lead ? ' q-lead' : '') + (follows ? ' q-follow' : '')} data-bk={key}>
            <p {...blockProps(node.attrs, docBoxes?.get(node))} data-ref-id={docRefs?.keys.get(node)} data-cap-kind={docRefs?.refs.caps.has(node) ? node.attrs?.cap : undefined} data-cap-label={docRefs?.refs.caps.has(node) ? docRefs.refs.caps.get(node) + '. ' : undefined}>{lead && num(lead)}{kids()}<FixSpot node={node} /></p>
            {notesFor(node)}
          </div>
        );
      }
      case 'heading':
        return (
          <h3 key={key} data-ref-id={docRefs?.keys.get(node)} data-bk={key} data-level={node.attrs?.level ?? 1} {...blockProps(node.attrs, docBoxes?.get(node))}>
            {docNums?.heads.has(node) && <span className="num">{docNums.heads.get(node)!.label}</span>}{kids()}<FixSpot node={node} />
            {notesFor(node)}
          </h3>
        );
      case 'bulletList':
        return <ul key={key} data-bullet={node.attrs?.bullet || undefined} className={bulletMark(node.attrs?.bullet) ? 'num-own' : undefined}>{bulletMark(node.attrs?.bullet) ? node.content?.map((li, i) => <li key={i} data-bk={`${key}-${i}`} data-num={bulletMark(node.attrs?.bullet)!}>{li.content?.map((c, j) => render(c, `${key}-${i}-${j}`))}</li>) : kids()}</ul>;
      case 'orderedList':
        if (docNums?.lists.has(node)) {
          const l = docNums.lists.get(node)!;
          return <ol key={key} type={l.drawn ? undefined : (node.attrs?.listType ?? '1')} start={l.start} className={l.drawn ? 'num-own' : undefined} style={l.drawn ? { ['--num-w' as string]: `${l.width}em` } : undefined}>{node.content?.map((li, i) => <li key={i} data-bk={`${key}-${i}`} data-num={l.drawn ? docNums.items.get(li)?.label : undefined}>{li.content?.map((c, j) => render(c, `${key}-${i}-${j}`))}</li>)}</ol>;
        }
        return (
          <ol key={key} type={(node.attrs?.listType ?? '1') as '1' | 'a' | 'A' | 'i' | 'I'} start={listStart.get(node) ?? node.attrs?.start ?? 1}>
            {kids()}
          </ol>
        );
      // A tick list of a Collab document, to read: the boxes as they are, as the editor draws them.
      case 'taskList':
        return <ul key={key} data-type="taskList">{kids()}</ul>;
      case 'taskItem':
        return <li key={key} data-bk={key} data-checked={!!node.attrs?.checked}><label><input type="checkbox" checked={!!node.attrs?.checked} disabled aria-label={node.attrs?.checked ? 'Done' : 'Not done'} /></label><div>{kids()}</div></li>;
      case 'listItem':
        return (
          <li key={key} data-bk={key}>
            {kids()}
          </li>
        );
      case 'table': {
        const t = resolveTable(node as TableLike);
        return (
          <div key={key} className="table-wrap-task" data-bk={key}>
            <table className={['task-table lines-' + t.lines, t.striped && !t.set ? 'striped' : '', tableClass(t)].filter(Boolean).join(' ')} style={reactCss(tableCss(t))}>
              {t.cols && <colgroup>{t.cols.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>}
              <tbody>{t.rows.map((r, i) => steady(node.content?.[i], `${key}.${i}`, <tr key={`${key}.${i}`} style={r.height ? { height: r.height } : undefined}>{r.cells.map((c, j) => steady(c.source as JSONContent, `${key}.${i}.${j}`, tableCell(c.source as JSONContent, `${key}.${i}.${j}`, c)))}</tr>))}</tbody>
            </table>
          </div>
        );
      }
      case 'tableRow':
        return <tr key={key}>{kids()}</tr>;
      case 'tableHeader':
      case 'tableCell':
        return tableCell(node, key);
      case 'pdfBlock': {
        const pages = (node.attrs?.pages ?? []) as PageSize[];
        const asked = (node.content ?? []).map(answerIn).filter((q): q is JSONContent => !!q), notes = asked.length ? notesFor({ type: 'doc', content: asked }) : null;
        // Writing the teacher has said something about: their notes, and the place to correct it, are under the page.
        const said2 = asked.filter((q) => q.type === 'writing' && (markOf(q) || versions?.[q.attrs!.id]?.length || writingReview?.corrections?.[q.attrs!.id] || writingReview?.anns.some((x) => x.target === 'answer' && x.qid === q.attrs!.id)));
        return (
          <div key={key} className={'pdf-block' + (hasAnswers(node) ? ' answers' : '')} data-bk={key}>
            <PhonePages lesson><PdfStack src={String(node.attrs?.src ?? '')} pics={node.attrs?.pics as string[] | undefined} classId={classId ?? ''} pages={pages} first={Number(node.attrs?.first) || 0} begins={Number(node.attrs?.begins) || 0}>
              <div className="pdf-layer">
                {(node.content ?? []).map((c, i) => {
                  const a = c.attrs ?? {};
                  const at = toStack(pages, Number(a.page) || 0, Number(a.x) || 0, Number(a.y) || 0);
                  if (c.type === 'pdfInk') return <InkSvg key={i} pages={pages} page={Number(a.page) || 0} pts={(a.pts ?? []) as [number, number][]} color={String(a.color ?? 'ink')} thick={Number(a.t) || 1} />;
                  if (c.type === 'pdfShape') return <ShapeSvg key={i} pages={pages} a={a as Parameters<typeof ShapeSvg>[0]['a']} />;
                  if (c.type === 'pdfMark') return <span key={i} className="pdf-mark" style={{ left: `${at.left}%`, top: `${at.top}%`, width: `${(Number(a.w) || 0) * 100}%`, height: `${(Number(a.h) || 0) * at.pageH}%`, background: MARK_COLORS.find((m) => m.k === a.color)?.bg ?? MARK_COLORS[0].bg }} />;
                  // The answer key is for teachers: learners never see it.
                  if (a.key && (!teacher || a.sealed)) return null;
                  const one = answerIn(c), look = { ...a, h: one ? Number(a.h) : null } as unknown as Parameters<typeof boxStyle>[0];
                  if (one) return (
                    <div key={i} className={boxClass(look)} style={boxStyle(look, pages)} data-qid={one.attrs!.id}>
                      {(notes || said2.includes(one)) && <sup className="q-num pdf-ans-n" aria-hidden="true">{numbers[one.attrs!.id]}</sup>}
                      {answerOn(one, answerSize(look, pages, one.type!))}
                    </div>
                  );
                  return (
                    <div key={i} className={boxClass(look)} style={boxStyle({ ...look, page: Number(a.page) || 0, x: Number(a.x) || 0, y: Number(a.y) || 0, w: Number(a.w) || 0.3 } as Parameters<typeof boxStyle>[0], pages)}>
                      {a.art ? <ArtBody a={a.art as Art} /> : null}
                      <div className="pdf-box-body">{c.content?.map((cc, j) => render(cc, key + '.' + i + '.' + j))}</div>
                    </div>
                  );
                })}
              </div>
              {onPdf?.(pages)}
            </PdfStack></PhonePages>
            {notes}
            {said2.map((q) => <Fragment key={q.attrs!.id}>{writing(q, `${key}-said-${q.attrs!.id}`)}</Fragment>)}
          </div>
        );
      }
      case 'textBox':
        if (emptyWordBox(node)) return null;
        return (
          <BoxMedia.Provider key={key} value={boxMedia}>
            <BoxFrame attrs={node.attrs as BoxAttrs} counts={countPieces(node.content)}>
              <ReadingContent node={node} k={key} render={render} />
            </BoxFrame>
          </BoxMedia.Provider>
        );
      case 'dialogue': {
        const sp: string[] = Array.isArray(node.attrs?.speakers) && node.attrs.speakers.length ? node.attrs.speakers : ['A', 'B'];
        return (
          <div key={key} data-bk={key} className={'dialogue layout-' + (node.attrs?.layout === 'side' ? 'side' : 'stacked') + ' n' + sp.length} style={speakerVars(sp)}>
            <div className="dlg-lines">{kids()}</div>
          </div>
        );
      }
      case 'dialogueLine':
        return (
          <div key={key} className="dl" data-who={Number(node.attrs?.who) || 0}>
            <span className="dl-who" />
            <div className="dl-text">{kids()}</div>
          </div>
        );
      case 'blockquote':
        return <blockquote key={key}>{kids()}</blockquote>;
      case 'hardBreak':
        return <br key={key} />;
      case 'horizontalRule':
        return <hr key={key} />;
      case 'picture': {
        const mk = String(node.attrs?.mark ?? '');
        let label = '';
        if (mk) {
          picCount[mk] = (picCount[mk] ?? 0) + 1;
          label = listLabel(picCount[mk], mk);
        }
        const pa = node.attrs ?? {};
        return <span key={key} className={'pic-rendered' + (pa.align === 'center' || pa.align === 'right' ? ' pic-align-' + pa.align : '')}><PicFrame w={Number(pa.w) || 0} h={Number(pa.h) || 0} src={String(pa.src ?? '')} alt={pa.alt || node.content?.map(c => c.text ?? '').join(' ') || ''} size={pa.size} label={label} classId={classId ?? ''} crop={pa.crop} ar={Number(pa.ar) || 0} filter={pa.filter} cover={coverOf(pa)} tags={Array.isArray(pa.tags) ? pa.tags : undefined} tagAttrs={pa} enlarge />{node.content?.length ? <span className="pic-caption has-text">{kids()}</span> : null}</span>;
      }
      case 'mergeField':
        return <span key={key}>{marks(fieldText(node), fieldMarks(node), classId)}</span>;
      case 'equation':
        return <span key={key} dangerouslySetInnerHTML={{ __html: readEquation(node.attrs ?? {}) }} />;
      case 'docShape':
        return <span key={key} dangerouslySetInnerHTML={{ __html: shapeHtml({ ...SHAPE_DEFAULT, ...node.attrs } as ShapeAttrs) }} />;
      case 'image':
        return node.attrs?.src ? <img key={key} data-bk={key} src={node.attrs.src} alt={node.attrs.alt ?? ''} className="task-img" /> : null;
      case 'text':
      {
        const link = node.marks?.find((m) => m.type === 'lessonLink');
        const inner = marks(node.text ?? '', node.marks,classId);
        if (!link) return <span key={key}>{inner}</span>;
        if (link.attrs?.kind === 'notebook')
          return (
            <button key={key} type="button" className="lesson-link nb-ln" disabled={!onOpenNotebook} title="Open in the notebook" onClick={() => onOpenNotebook?.(link.attrs?.entryId)}>
              {inner}
              {LINK_ICON}
            </button>
          );
        const tid = link.attrs?.taskId as string;
        const st = taskState?.(tid) ?? 'open';
        return (
          <button
            key={key}
            type="button"
            className={'lesson-link' + (st !== 'open' ? ' is-off' : '')}
            disabled={!onOpenTask || st === 'missing'}
            title={st === 'locked' ? 'Your teacher hasn’t opened this task yet' : st === 'missing' ? 'This task is no longer in the lesson' : 'Go to this task'}
            onClick={() => st === 'open' && onOpenTask?.(tid)}
          >
            {inner}
            {LINK_ICON}
          </button>
        );
      }
      case 'activityRef':
        return <ActivityRefShow key={key} attrs={node.attrs ?? {}} onOpen={onOpenTask && ((id: string) => (taskState?.(id) ?? 'open') === 'open' && onOpenTask(id))} />;
      case 'gap':
        return node.attrs?.example ? exampleOf(node, key) : gap(node, key);
      case 'choice':
        return node.attrs?.example ? exampleOf(node, key) : choice(node, key);
      case 'mcq':
        return node.attrs?.example ? exampleBlock(node, key) : mcq(node, key);
      case 'match':
        if (![...(node.attrs?.left ?? []), ...(node.attrs?.right ?? [])].some((x: string) => x.trim())) return <EmptyQuestion key={key} kind="match">{match(node, key)}</EmptyQuestion>;
        return node.attrs?.example ? exampleBlock(node, key) : match(node, key);
      case 'dropgap':
        return node.attrs?.example ? exampleOf(node, key) : dropgap(node, key);
      case 'wordbank':
        return wordbank(node, key);
      case 'order':
        if (!(node.attrs?.words ?? []).length) return <EmptyQuestion key={key} kind="order">{order(node, key)}</EmptyQuestion>;
        return node.attrs?.example ? exampleBlock(node, key) : order(node, key);
      case 'writing':
        return node.attrs?.example ? exampleBlock(node, key) : writing(node, key);
      case 'pq': {
        if (node.attrs?.example && node.attrs?.kind !== 'speaking') return exampleBlock(node, key);
        const id = node.attrs?.id as string;
        const res = results?.[id];
        const rev = revealed?.[id];
        return (
          <Fragment key={key + pf(id)}>
          <PackQuestion
            attrs={node.attrs}
            id={id}
            kind={node.attrs?.kind}
            data={node.attrs?.data ?? {}}
            value={responses[id]}
            onChange={(v) => onChange?.(id, v)}
            result={res?.kind === 'pack' ? res : null}
            revealed={!inPen(id) && rev?.kind === 'pack' ? rev : null}
            hideAnswers={hidden(id)}
            locked={lockedId(id)}
            num={num}
            classId={classId}
          />
          {notesFor(node)}
          </Fragment>
        );
      }
      case 'communicativeActivity':
        // One learner's answers: an activity keeps none here (its results are with the activity itself), so it is only named,
        // and a timer isn't there at all.
        if (work) return node.attrs?.kind === 'speaking' ? null : <div key={key} className="ca"><span className="eyebrow">{ACTIVITY_LABELS[configFromNode(node).kind]}</span>{node.attrs?.instruction && <p>{String(node.attrs.instruction)}</p>}</div>;
        // A timer is a tool: it runs where it is, for whoever starts it, and starts nothing for the class.
        if (node.attrs?.kind === 'speaking' && !node.attrs?.sealed) return <LocalTimer key={key} node={node} classId={classId} teacher={!!teacher} />;
        if (offlineActivity) return <LocalActivity key={key} node={node} classId={classId} renderItem={item => (item.content ?? []).map((child,n) => render(child,key+'.offline.'+item.id+'.'+n))} />;
        return <LiveActivity key={key} node={node} classId={classId} itemId={itemId} taskId={taskId} teacher={teacher} renderItem={item => (item.content ?? []).map((child, n) => render(child, key + '.activity.' + item.id + '.' + n))} />;
      case 'randomPick': {
        const id = node.attrs?.id as string;
        const cards = node.content ?? [];
        const together = sharedOn(node);
        const sp = shared?.[id];
        const canDraw = !checkedId(id) && (together ? !!onSharedDraw && (teacher || node.attrs?.whoDraws === 'anyone') : !!onChange);
        return (
          <PickStage
            key={key}
            mode={(node.attrs?.mode ?? 'cards') as 'cards' | 'wheel' | 'boxes'}
            look={(node.attrs?.look ?? 'graphite') as PickLook}
            motif={node.attrs?.motif}
            repeat={!!node.attrs?.repeat}
            titles={cards.map((c) => (c.attrs?.title as string) ?? '')}
            richTitle={(i) => { const d = cards[i]?.attrs?.titleDoc as JSONContent | null | undefined; return d?.content?.length ? <RichInline nodes={inlineOf(d)} classId={classId} /> : null; }}
            state={pickOf(node)}
            seq={together ? sp?.seq ?? 0 : undefined}
            drawnBy={together ? sp?.by : undefined}
            canDraw={canDraw}
            waitingText={together && !canDraw && !checkedId(id) ? 'Your teacher will draw for the class.' : undefined}
            onDraw={(next) => (together ? onSharedDraw?.(id, next, (sp?.seq ?? 0) + 1) : onChange?.(id, next as unknown as Response))}
            onReset={checkedId(id) ? undefined : together ? (onSharedReset && (teacher || node.attrs?.whoDraws === 'anyone') ? () => onSharedReset(id) : undefined) : onChange ? () => onChange(id, { h: [], b: [] } as unknown as Response) : undefined}
            resetAnytime={together && !!teacher}
            renderCard={(i) => (cards[i]?.content ?? []).map((c, k) => render(c, key + '.' + i + '.' + k))}
          />
        );
      }
      case 'reflect': {
        const id = node.attrs?.id as string;
        const items = (node.attrs?.items as RItem[]) ?? [];
        const got = node.attrs?.share ? (received ?? []).filter((f) => f.blockId === id) : [];
        return (
          <div key={key} className="rf-wrap">
          <ReflectBlock
            pairing={node.attrs?.pairing === 'teacher' ? 'teacher' : 'learners'}
            pairedWith={selfId ? (node.attrs?.pairs ?? {})[selfId] : undefined}
            about={node.attrs?.about === 'peer' ? 'peer' : 'self'}
            title={(node.attrs?.title as string) ?? ''}
            items={(node.attrs?.items as RItem[]) ?? []}
            value={responses[id] as unknown as ReflectAnswer | undefined}
            onChange={onChange ? (v) => onChange(id, v as unknown as Response) : undefined}
            disabled={lockedId(id)}
            classmates={classmates}
            selfId={selfId}
            attrs={node.attrs}
          />
          {got.map((f) => (
            <ReflectBlock key={f.from} about="peer" title="" items={items} value={{ ratings: f.ratings }} disabled readOnlyFrom={f.fromName.split(' ')[0]} attrs={node.attrs} />
          ))}
          </div>
        );
      }
      case 'reveal':
        return (
          <RevealBlock key={key} label={node.attrs?.label ? <AttrWords attrs={node.attrs} field="label" text={String(node.attrs.label)} classId={classId} /> : ''}>
            {kids()}
          </RevealBlock>
        );
      case 'subTask': {
        // Sub-tasks: each part starts with its own instruction band, like the task's, and shows once
        // it is open; the open part ends with a small button for the next one.
        const i = subs.indexOf(node);
        if (!subShown(subs, i, openSubs, (!!results && !checkedQuestionIds) || !!asExample || !!reviewAllParts)) return null;
        const partId = String(node.attrs?.id || `st${i}`);
        const partQs = questionIds(node, responses);
        const partChecked = checkedSubTasks?.includes(partId);
        const partScore = partQs.reduce((sum, q) => { const r = scoreQuestion(results?.[q.id], responses[q.id]); return { got: sum.got + r.got, max: sum.max + r.max }; }, { got: 0, max: 0 });
        return (
          <section key={key} data-bk={key} className="subtask">
            {/* The same band as the task's own instruction, with the part's letter. */}
            <div className="st-band">
              <b className="st-l">{subLetter(i)}</b>
              <p className="task-instr"><AttrWords attrs={node.attrs} field="instr" text={String(node.attrs?.instr ?? '')} classId={classId} /><FixSpot node={node} field="instr" /></p>
            </div>
            <div className="st-body">{kids()}</div>
            {(onCheckSubTask || checkedSubTasks) && partQs.length > 0 && <div className="st-check-row">
              {partChecked ? <span className="st-check-result" role="status">Part {subLetter(i)} checked{partScore.max > 0 ? ` · ${rightSay(partScore.got, partScore.max)}` : ' · your teacher has it'}</span> :
                <button type="button" className="btn primary" disabled={!!disabled || !!checkingSubTask || !partQs.some((q) => isAnswered(responses[q.id]))} onClick={() => onCheckSubTask?.(partId)}>{checkingSubTask === partId ? 'Checking…' : partQs.every((q) => q.type === 'writing' || q.type === 'reflect') ? `Hand in part ${subLetter(i)}` : `Check part ${subLetter(i)}`}</button>}
              {!partChecked && !partQs.some((q) => isAnswered(responses[q.id])) && <span className="hint">Answer a question in this part to check it.</span>}
            </div>}
            {!((!!results && !checkedQuestionIds) || !!asExample || !!reviewAllParts) && i + 1 < subs.length && !subShown(subs, i + 1, openSubs) && <NextSub subs={subs} i={i} />}
          </section>
        );
      }
      case 'offlineGame':
        return <p key={key} className="placeholder">This game isn’t available offline any more.</p>;
      case 'offlineMedia':
        return <OfflineMedia key={key} {...(node.attrs as Parameters<typeof OfflineMedia>[0])} />;
      case 'offlineNote':
        return <OfflineNote key={key} {...(node.attrs as Parameters<typeof OfflineNote>[0])} />;
      case 'classroomGame':
        return <p key={key} className="placeholder">Your teacher may start a game. You’ll see a Join button at the top of the lesson.</p>;
      case 'gameBlock':
        // The Game element is retired: a lesson that has one shows its questions as ordinary questions.
        return <div key={key} className="game-as-list">{kids()}</div>;
      case 'studioForm': {const a=node.attrs||{},f=studioDefinition(a.kind);return <section key={key} className="studio-form" id={'studio-form-'+a.id}><span className="studio-form-kicker">{f?.name}</span><h3>{a.title||f?.name}</h3>{f?.fields.map(([k,l])=><section key={k}><h4>{l}</h4><p className="studio-form-answer">{a.fields?.[k]||'Not recorded'}</p></section>)}{a.kind==='corpus'&&<><Concordance rows={concordanceRows(a.examples||[],a.fields?.query||'')} caption={'Kept examples · '+(a.fields?.query||'search phrase')}/>{a.examples?.map((e:any)=><p key={e.id}>{e.text} — {e.source} · {e.licence}</p>)}</>}</section>;}
      case 'investigation':
        return node.attrs?.embedId ? <InlineInvestigation key={key} embedId={String(node.attrs.embedId)} compact={!classId||classId.startsWith('chat:')} readOnly={!!teacher} retired/> : null;
      case 'collab':
        if (work) return node.attrs?.docKey && !docHandedIn(contentSaved) ? <TheirDoc key={key} doc={node.attrs as CollabAttrs} classId={classId ?? ''} /> : null;
        return node.attrs?.docKey ? (
          <div key={key} data-bk={key} className="task-collab">
            <CollabTask a={node.attrs as CollabAttrs} classId={classId ?? ''} teacher={teacher} selfId={selfId} classmates={classmates} itemId={itemId} taskId={taskId} />
          </div>
        ) : null;
      case 'upload': {
        const id = String(node.attrs?.id ?? '');
        if (node.attrs?.doc) return <DocHandIn key={key} doc={docIn(contentSaved)} classId={classId ?? ''} selfId={teacher ? undefined : selfId} value={responses[id] as unknown as UploadAnswer | undefined} onChange={onChange ? (v) => onChange(id, v as unknown as Response) : undefined} done={!!results || checkedId(id) || lockedId(id)} />;
        return (
          <div key={key} data-bk={key} className="task-upload">
            {before(node, node.attrs as UploadAttrs)}
            <UploadBox classId={classId ?? ''} itemId={boardMe?.itemId ?? itemId} keep={filesKept(versions?.[id] ?? [])} a={node.attrs as UploadAttrs} value={responses[id] as unknown as UploadAnswer | undefined} onChange={onChange ? (v) => onChange(id, v as unknown as Response) : undefined} disabled={lockedId(id)} />
            {changing(id) ? stillThere(id) : notSentUntil && isAnswered(responses[id]) ? <p className="hint">{notSentUntil === 'parts' ? 'Not handed in yet. Your teacher gets this when you’ve checked every part.' : `Not handed in yet. Press “${notSentUntil}” when you’re ready.`}</p> : markOf(node)}
          </div>
        );
      }
      case 'pronunciation': {
        const id = String(node.attrs?.id ?? '');
        return (
          <div key={key} data-bk={key} data-qid={id}>
            <SayActivity attrs={node.attrs ?? {}} classId={classId ?? ''} itemId={boardMe?.itemId ?? itemId} taskId={boardMe?.taskId ?? taskId} value={responses[id] as unknown as SayAnswer | undefined} onChange={onChange ? (v) => onChange(id, v as unknown as Response) : undefined}
              disabled={lockedId(id)} checked={!!results || checkedId(id)} mark={teacherMarks?.[id]} correction={writingReview?.corrections?.[id]} teacher={!!teacher} />
          </div>
        );
      }
      case 'speakingPractice':
        return <SpeakingActivity key={key} config={node.attrs as SpeakingConfig} classId={classId ?? ''} itemId={boardMe?.itemId ?? itemId} teacher={!!teacher} classmates={classmates} disabled={locked} />;
      case 'inlineMedia':
        return node.attrs?.media ? <span key={key} className={'inline-media im-' + (node.attrs.size || 'm')}><MediaPlayer inline classId={classId || node.attrs.space || ''} mediaId={String(node.attrs.media)} itemId={itemId} taskId={taskId} title={node.attrs.title} scriptMode={node.attrs.scriptMode || 'none'} plays={Number(node.attrs.plays) || 0} part={partOf(node.attrs)} teaching={teacher} pauses={pauseUse} caught={node.attrs.caught === true} mute={Array.isArray(node.attrs.mute) ? node.attrs.mute : []} /></span> : null;
      case 'media':
        return node.attrs?.media ? (
          <div key={key} data-bk={key} className="task-media">
            <MediaPlayer classId={classId ?? ''} mediaId={String(node.attrs.media)} itemId={itemId} taskId={taskId} title={node.attrs.title} scriptMode={node.attrs.scriptMode} plays={Number(node.attrs.plays) || 0} part={partOf(node.attrs)} teaching={teacher} pauses={pauseUse} caught={node.attrs.caught === true} mute={Array.isArray(node.attrs.mute) ? node.attrs.mute : []} below={node.attrs.notes && classId && training ? (e) => <MomentNotes itemId={itemId} taskId={taskId} classId={classId} noteKey={String(node.attrs!.media)} time={e.time} seek={(t) => (e.seek(t), e.play())} teacher={teacher} /> : undefined} />
          </div>
        ) : null;
      case 'linkCard':
        return <LinkCardView key={key} url={node.attrs?.url ?? ''} title={node.attrs?.title ?? ''} note={node.attrs?.note} attrs={node.attrs} />;
      case 'mention':
        return <MentionTag key={key} label={node.attrs?.label ?? ''} me={(teacher && node.attrs?.id === 'teacher') || (!!selfId && node.attrs?.id === selfId)} />;
      // A minigame: played, or what was answered in it. It never counts towards marks.
      case 'miniGame': {
        const id = String(node.attrs?.id ?? key);
        if (chatGame) return <div key={key} className="task-mini">{chatGame(node.attrs)}</div>;
        if (onThisScreen) return <div key={key} data-bk={key} className="task-mini"><MiniTask attrs={node.attrs} value={onThisScreen.responses[id]} onChange={(v) => onThisScreen.write(id, v as Response)} /></div>;
        return (
          <div key={key} data-qid={id} data-bk={key} className="task-mini">
            <MiniTask attrs={node.attrs} space={classId} value={responses[id]} onChange={onChange ? (v) => onChange(id, v as Response) : undefined} locked={lockedId(id) && (!!teacher || !onChange || !!results || checkedId(id))} still={!!reviewAllParts || lockedId(id)} />
          </div>
        );
      }
      case 'flashDeck':
        return <DeckPlayer key={key} deck={(node.attrs?.deck ?? null) as never} use={(node.attrs?.use ?? null) as never} deckKey={'n_' + String(node.attrs?.id ?? key)} classId={boardMe?.classId ?? classId} itemId={boardMe?.itemId ?? itemId} teacher={teacher || !!boardMe?.teacher} />;
      case 'askSurvey':
        return <LessonSurvey key={key} attrs={node.attrs as HeldSurvey} classId={boardMe?.classId ?? classId} itemId={boardMe?.itemId ?? itemId} teacher={!!boardMe?.teacher} me={boardMe && !boardMe.teacher ? { uid: boardMe.uid, learnerId: boardMe.selfId ?? '', name: boardMe.name } : undefined} />;
      case 'survey':
        return (
          <SurveyBlock
            key={key}
            attrs={node.attrs as never}
            classId={boardMe?.classId ?? classId}
            teacher={!!boardMe?.teacher}
            me={boardMe && !boardMe.teacher ? { uid: boardMe.uid, learnerId: boardMe.selfId ?? '', name: boardMe.name } : undefined}
            itemId={boardMe?.itemId}
            taskId={boardMe?.taskId}
            more={questionIds(content).length > 0}
          />
        );
      case 'bankLink':
        return <BankLinkCard key={key} bank={node.attrs?.bank ?? 'grammar'} title={node.attrs?.title} label={node.attrs?.label} onOpen={onOpenNotebook && node.attrs?.entryId ? () => onOpenNotebook(node.attrs!.entryId) : undefined} />;
      case 'storyboard':
        return null; // storyboards were removed
      case 'timeline':
        return <TimelineFigure key={key} a={node.attrs as TlAttrs} />;
      case 'picturePanels':
        return (
          <div key={key} data-bk={key}>
            <PanelsGrid attrs={node.attrs ?? {}}>
              {(node.content ?? []).map((p, i) => (
                <PanelFrame key={i} badge={String(p.attrs?.badge ?? '')} bubble={String(p.attrs?.bubble ?? '')} reply={!!p.attrs?.reply}>
                  {(p.content ?? []).map((k, j) => render(k, `${key}-${i}-${j}`))}
                </PanelFrame>
              ))}
            </PanelsGrid>
          </div>
        );
      case 'cueCards':
        return <CueCardsView key={key} attrs={node.attrs ?? {}} />;
      case 'calendar': {
        const id = node.attrs?.id as string;
        const res = results?.[id];
        const rev = revealed?.[id];
        const asQuestion = (node.attrs?.mode ?? 'read') !== 'read';
        return (
          <CalendarQuestion
            key={key + (asQuestion ? pf(id) : '')}
            attrs={node.attrs ?? {}}
            value={responses[id]}
            onChange={asQuestion ? (v) => onChange?.(id, v as never) : undefined}
            disabled={!asQuestion || lockedId(id)}
            result={res?.kind === 'calendar' ? res : rev?.kind === 'calendar' ? rev : null}
            hideAnswers={hidden(id)}
            me={boardMe}
            num={asQuestion ? num(id) : undefined}
            pair={{ classId: boardMe?.classId ?? classId, itemId: boardMe?.itemId ?? itemId, taskId: boardMe?.taskId ?? taskId, teacher: !!teacher || !!boardMe?.teacher }}
          />
        );
      }
      case 'clock': {
        const id = node.attrs?.id as string;
        const res = results?.[id];
        const rev = revealed?.[id];
        const asQuestion = node.attrs?.mode !== 'show';
        return (
          <ClockQuestion
            key={key + (asQuestion ? pf(id) : '')}
            attrs={node.attrs ?? {}}
            value={responses[id]}
            onChange={asQuestion ? (v) => onChange?.(id, v) : undefined}
            disabled={!asQuestion || lockedId(id)}
            result={res?.kind === 'clock' ? res : !inPen(id) && rev?.kind === 'clock' ? rev : null}
            revealed={res?.kind !== 'clock' && !inPen(id) && rev?.kind === 'clock'}
            hideAnswers={hidden(id)}
            num={asQuestion ? num(id) : undefined}
          />
        );
      }
      case 'chart':
      case 'map':
        return <FigureBlock key={key} figure={node.attrs?.figure} caption={node.attrs?.caption} attrs={node.attrs} />;
      case 'diagram': {
        const a = node.attrs as DgAttrs;
        const cells = node.content ?? [];
        const boxes = cells.map((c) => ({ id: (c.attrs?.id as string | null) ?? null, parent: (c.attrs?.parent as string | null) ?? null }));
        const places = cellStyles(a.kind as DgKind, boxes);
        return (
          <div key={key} data-bk={key}>
            <DiagramFrame a={a} n={cells.length} cells={boxes}>
              <div className="dg-cells">
                {cells.map((c, i) => (
                  <div key={i} className={'dg-cell c' + i + (i === 0 && (a.kind === 'mind' || a.kind === 'tree') ? ' main' : '')} style={places[i]}>
                    {c.attrs?.label ? <span className="dg-cell-label"><AttrWords attrs={c.attrs} field="label" text={String(c.attrs.label)} classId={classId} /></span> : null}
                    <div className="dg-cell-body">{(c.content ?? []).map((k, j) => render(k, `${key}-${i}-${j}`))}</div>
                  </div>
                ))}
              </div>
            </DiagramFrame>
          </div>
        );
      }
      case 'drawBoard':
        return (
          <div key={key} className="drawboard">
            <BoardTask a={node.attrs as BoardAttrs2} me={boardMe} classmates={classmates} />
          </div>
        );
      case 'board':
        return <Board key={key} attrs={node.attrs as BoardAttrs} me={boardMe} preview={!boardMe} />;
      case 'icon':
        return <Icon key={key} name={node.attrs?.name} />;
      case 'sym':
        return <Sym key={key} text={node.attrs?.text ?? '+'} shape={node.attrs?.shape ?? 'box'} tone={node.attrs?.tone ?? 'ink'} />;
      case 'ipa':
        return (
          <IpaText
            key={key}
            text={(node.attrs?.text as string) ?? ''}
            accent={(node.attrs?.accent ?? 'RP') as 'RP' | 'GA'}
            showAccent={!!node.attrs?.showAccent}
            listen={{ mode: (node.attrs?.listen ?? 'off') as 'off' | 'voice' | 'audio', say: node.attrs?.say, audioId: node.attrs?.audioId, classId }}
          />
        );
      case 'mediaBrief':
        // An asset the teacher has not made yet: learners see nothing in its place.
        return null;
      case 'stress':
        return <StressedWord key={key} syllables={(node.attrs?.syllables as string[]) ?? []} stressed={Number(node.attrs?.stressed ?? 0)} style={(node.attrs?.style ?? 'box') as 'box' | 'bold' | 'big'} />;
      case 'plink':
        return <Fragment key={key}>{marks(<LinkMark k={String(node.attrs?.k ?? 'link')} s={String(node.attrs?.s ?? 'under')} />, node.marks?.filter((m) => m.type === 'fontStyle'))}</Fragment>;
      case 'tt': {
        if (!training) return null;
        const id = node.attrs?.id as string, questions = trainerQuestions(node.attrs ?? {});
        return (
          <div key={key} className="tt-wrap" data-form={id}>
            <TTBlock kind={(node.attrs?.kind ?? 'analysis') as TTKind} title={String(node.attrs?.title ?? '')} mode={node.attrs?.mode === 'complete' ? 'complete' : 'model'} data={(node.attrs?.data ?? {}) as Record<string, string>} value={responses[id] as unknown as Fields | undefined} onChange={onChange && node.attrs?.mode === 'complete' ? (v) => onChange(id, v as unknown as Response) : undefined} disabled={lockedId(id)}  def={node.attrs?.def ?? undefined} attrs={node.attrs}
              trainer={questions.length ? { questions, fields: teacherMarks?.[id]?.fields, ...(trainerSet ? { set: (fields) => trainerSet(id, fields) } : {}) } : undefined} />
            {questions.length > 0 && <>{changing(id) && stillThere(id)}{formBefore(node)}</>}
          </div>
        );
      }
      case 'phonChart':
      case 'phonCard':
        return <PhonView key={key} type={node.type} a={(node.attrs ?? {}) as Record<string, unknown>} />;
      case 'docPageBreak':
        // In a lesson it is for paper only; a document shows where its pages end.
        return docLook && <div key={key} className="doc-page-break" role="separator" aria-label="Page break"><span>Page break</span></div>;
      case 'docSection':
        return <section key={key} className="doc-section" data-doc-section="" data-columns={Number(node.attrs?.columns) || 1} data-new-page={node.attrs?.newPage ? '' : undefined} data-header-id={node.attrs?.headerId ?? undefined} data-footer-id={node.attrs?.footerId ?? undefined} style={{ columnCount: Math.max(1, Math.min(3, Number(node.attrs?.columns) || 1)), columnGap: 24, columnSpan: 'all' }}>{kids()}</section>;
      case 'subst':
        return <SubstSlot key={key} options={(node.attrs?.options as string[]) ?? []} lines={node.attrs?.lines as SubstLines | undefined} />;
      case 'dictCut':
        return node.attrs?.word || Object.keys(node.attrs?.data ?? {}).length ? (
          <div key={key} className="dcut-wrap">
            <DictCutout space={classId} word={String(node.attrs?.word ?? '')} d={(node.attrs?.data ?? {}) as DefData} />
          </div>
        ) : null;
      case 'columnBreak':
        return null;
      default:
        return kids() ?? null;
    }
  };
  const render = (node:JSONContent,key:string):ReactNode => {
    // data-bk says where a part is; React knows it by a key that goes with it (lib/steadyKeys.ts).
    const inner=steady(node,key,renderInner(node,key));
    // A document's picture, box or shape that stands free on the page (src/collab/objects/placeFlow.ts).
    const result=!node.attrs?.place||inner===null?inner:steady(node,key,['picture','docShape'].includes(node.type??'')?<span key={key} data-place={JSON.stringify(node.attrs.place)}>{inner}</span>:<div key={key} data-place={JSON.stringify(node.attrs.place)}>{inner}</div>);
    if(!node.attrs?.spellingOverride||result===null)return result;
    return steady(node,key,['gap','choice','dropgap'].includes(node.type??'')
      ? <span key={key} data-spelling-question-override="true">{result}</span>
      : <div key={key} data-spelling-question-override="true">{result}</div>);
  };

  // Two columns on a narrow screen. A short text stands above its questions; otherwise each side is a tab.
  const sides = useMemo(() => {
    const top = content?.content ?? [], cut = top.findIndex((c) => c.type === 'columnBreak');
    if (cut < 0) return null;
    const ids = [top.slice(0, cut), top.slice(cut + 1)].map((s) => s.flatMap((n) => questionsIn(n)));
    return { ids, q: ids[1].length >= ids[0].length ? 1 : 0, short: layout !== 'media' && !ids[0].length && shortText(top.slice(0, cut)) };
  }, [content, layout]);
  const stacked = narrow && !!sides?.short, tabbed = narrow && !!sides && !sides.short;
  const seenSide = useRef<string>();
  const answeredThere = !!sides && sides.ids[sides.q].some((id) => isAnswered(responses[id]));
  if (tabbed && sides.ids[sides.q].length && (tab === sides.q || answeredThere)) seenSide.current = taskId ?? '';
  const unseen = tabbed && sides.ids[sides.q].length > 0 && seenSide.current !== (taskId ?? '');
  // Before the page is drawn: the button in the foot must never stand beside questions it no longer goes to.
  useLayoutEffect(() => {
    onSides?.(tabbed ? { unseen, at: tab, questions: () => setTab(sides.q), show: (id) => { const i = sides.ids.findIndex((l) => l.includes(id)); if (i >= 0) setTab(i); } } : null);
  }, [tabbed, unseen, tab, sides]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onSides?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!content) return <div className="task-body" />;

  // Two-column layout: split the top level at the first column break; each column scrolls on its own.
  const top = content.content ?? [];
  const at = top.findIndex((c) => c.type === 'columnBreak');
  if (at >= 0) {
    const left = top.slice(0, at);
    const right = top.slice(at + 1);
    if (stacked) {
      return <div className="task-body" onKeyDown={gapKeys} onFocus={gapHint} onPointerDown={gapHint} onClick={fingers ? openNearGap : undefined}>{left.map((c, i) => render(c, 'a' + i))}<div className="task-under">{right.map((c, i) => render(c, 'b' + i))}</div></div>;
    }
    if (narrow) {
      // Phones: the two columns become tabs, with a count of unanswered questions on the other tab.
      const ids = (list: JSONContent[]) => list.flatMap((n) => questionsIn(n));
      const open = (list: JSONContent[]) => ids(list).filter((id) => !isAnswered(responses[id])).length;
      const qL = ids(left).length;
      const qR = ids(right).length;
      const names = qR >= qL ? [layout === 'media' ? 'Media' : 'Text', 'Questions'] : ['Questions', layout === 'media' ? 'Media' : 'Text'];
      const counts = [open(left), open(right)];
      return (
        <div className="task-tabs">
          <div className="tt-bar" role="tablist">
            {names.map((n, i) => (
              <button key={n} type="button" role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
                {n}
                {tab !== i && counts[i] > 0 && !results && <span className="tt-count" aria-label={`${counts[i]} unanswered`}>{counts[i]}</span>}
              </button>
            ))}
          </div>
          <div className="task-body" onKeyDown={gapKeys} onFocus={gapHint} onPointerDown={gapHint} onClick={fingers ? openNearGap : undefined}>{(tab === 0 ? left : right).map((c, i) => render(c, (tab === 0 ? 'a' : 'b') + i))}</div>
        </div>
      );
    }
    return (
      <div className={'task-columns ' + (layout === 'two-wide' ? 'two-wide' : layout === 'media' ? 'media' : 'two') + (colScroll === 'together' ? ' together' : ' separate')}>
        <div className="task-body col" onKeyDown={gapKeys} onFocus={gapHint} onPointerDown={gapHint} onClick={fingers ? openNearGap : undefined}>{left.map((c, i) => render(c, 'a' + i))}</div>
        <div className="task-body col" onKeyDown={gapKeys} onFocus={gapHint} onPointerDown={gapHint} onClick={fingers ? openNearGap : undefined}>{right.map((c, i) => render(c, 'b' + i))}</div>
      </div>
    );
  }
  return <div className="task-body" onKeyDown={gapKeys} onFocus={gapHint} onPointerDown={gapHint} onClick={fingers ? openNearGap : undefined}>{render(content, 'r')}</div>;
}

// A reference to another activity or to a learner version, as learners and teachers see it.
function ActivityRefShow({ attrs, onOpen }: { attrs: Record<string, unknown>; onOpen?: (taskId: string) => void }) {
  const view = useRefView(attrs);
  const id = view.id;
  return <RefChip view={view} onClick={!view.version && !view.missing && id && onOpen ? () => onOpen(id) : undefined} />;
}

