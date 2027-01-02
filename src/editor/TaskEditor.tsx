import { PictureWords } from '../messages/pictureWords';
import { closeHistory } from '@tiptap/pm/history';
import { tidyMail } from './mailText';
import { Predict } from '../predict/ghost';
import { onPhone } from '../lib/useMedia';
import type { Writer } from '../predict/live';
import { AddIcon } from './AddIcon';
import { later } from '../components/later';
import { Toast } from '../components/Window';
import { PageBreak } from '../collab/DocumentStructure';
import { dropSourceNumbers } from '../lib/olNumbers';
import { CommunicativeActivity, ActivityCardAttributes, COMMUNICATIVE_INSERTS, CUE_PAIR_INSERT } from '../communicative/ActivityEditor';
import { ACTIVITY_LABELS, RETIRED_KINDS } from '../communicative/model';
import { ElementRichWords } from './richWords';
import { PairCardAttributes } from '../communicative/PairActivitySettings';
import { GameNode } from '../quiz/LegacyGameNode';
import { GameBlock } from '../quiz/GameBlockNode';
import { InvestigationNode } from '../linguistics/InvestigationNode';
import { SpeakingBlock, newSpeaking } from './SpeakingNode';
import { PronunciationBlock, newPronunciation } from './PronunciationNode';
import { auth } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import type { SuiteScriptTypes } from '../lib/suiteScript';
import { isOldScript, readOldScript } from '../lib/oldScript';
import { asText, hasElement, pasteAnswer, pastePlain } from './plainPaste';
import { Extension } from '@tiptap/core';
import {QUESTION_TYPES} from '../lib/questions';
import { heardOf } from '../lib/recordingPart';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, TextSelection, type Selection } from '@tiptap/pm/state';
import { tell } from '../lib/ask';
import { createPortal } from 'react-dom';
import { keyHint } from '../lib/keys';
import { keyFor } from '../lib/shortcuts';
import { newTimeline, TimelineNode } from './Timeline';
import { ChartNode, drawNow, MapNode, newChart, newMap } from './FigureNodes';
import { CalendarNode, newCalendar } from './CalendarNode';
import { ClockNode, newClock } from './ClockNode';
import { CueCardsNode, newCueCards } from './CueCards';
import { MediaBriefNode } from './MediaBrief';
import { newPicturePanels, PicturePanelNode, PicturePanelsNode } from './PicturePanels';
import { DG, DG_KINDS, DiagramCell, DiagramNode, newDiagram } from './Diagram';
import { TableHandles } from './TableHandles';
import { BlockHandles } from './BlockMenu';
import { ElementBar, hasElementBar } from './ElementBar';
import './elementsText';
import './elementsMore';
import { MarkClicks, useMarkPanels } from './markClicks';
import { clipHtml, freshIds, readClip, type Clip } from '../lib/clip';
import { carryMedia, remap } from '../lib/fullcopy';
import { getHTMLFromFragment } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLook } from '../typing/later';
import { useSmoothTyping } from '../typing/smooth';
import { rowOwner, setRowField, setRowOwner, useRowField, useRowVersion, useToolRow, type RowField } from './toolRow';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { AskHere } from './askHere';
import Image from '@tiptap/extension-image';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { TABLE_NODES } from './tableKit';
import { insertTable } from './tableOps';
import { TableTool } from './TablePicker';
import { Choice, Gap, Mcq, newChoice, newGap } from './nodes';
import { FreshIds, jsonClip } from './clipboard';
import { PasteAfter } from './pasteAfter';
import { TableInsert } from './TableInsert';
import { Definition, DefinitionPop } from './Definition';
import { Stress, newStress } from './Stress';
import { ProsodyTool } from './Prosody';
import { LANG_MARKS } from './langMarks';
import { newPhonCard, newPhonChart } from './Phonemes';
import { TTNode, newTT, newTTCustom, useTrainingClass } from '../training/Training';
import { favAdds, noteAdd, noteSlash, recentAdds, topSlash } from '../lib/slashUse';
import { useToolGate } from '../lib/toolbarPrefs';
import { composing } from '../lib/keys';
import { useEditorKeys } from './editorKeys';
import { cleanPastedHTML } from './pasteClean';
import { installPopKeys } from './popKeys';

installPopKeys();
import { DictCut } from './DictCut';
import { Ipa, newIpa, type Accent } from './Ipa';
import { Reflect, newReflect } from './Reflect';
import { RevealBox, newReveal } from './Reveal';
import { SubTask, newSubTask } from './SubTask';
import { RemovedStoryboard } from './RemovedNode';
import { LinkCard } from './LinkCard';
import { ADD_MEDIA, askForMedia, MediaBlock, InlineMedia, newInlineMedia, newMedia } from './MediaNode';
import type { MediaTab, Picked } from '../media/MediaDialog';
import { useMaker } from '../media/make/maker';
import { UploadBlock, newUpload } from './UploadNode';
import { CollabBlock, newCollab } from './CollabNode';
import { BLOCKS } from './coursebook';
import Link from '@tiptap/extension-link';
import OrderedList from '@tiptap/extension-ordered-list';
import ListItem from '@tiptap/extension-list-item';
import { DialogueLine, DialogueNode, insertDialogue } from './Dialogue';
import { EditorContextMenu } from './ContextMenu';
import { Picture, PictureDialog, addPictureFiles } from './Picture';
import { EditorClassContext, type EditorClass } from './context';
import { Highlight, HighlightTool } from './Highlight';
import { greyWords, HeadingSigns } from './formatKeys';
import { ToolButton } from '../components/ToolButton';
import { useHeldHeight } from '../components/heldHeight';
import { Glyph } from '../components/CommandIcons';
import { ADD_TIP, commandTip } from '../lib/editorCommands';
import { TextColor, TextColorTool } from './TextColor';
import { IconNode } from './Icons';
import { EmojiPicker, EmojiTool } from '../emoji/EmojiPicker';
import { ToolSheet } from '../components/phone/ToolSheet';
import { EmojiText, insertEmoji } from '../emoji/EmojiText';
import { SymNode, SymbolTool } from './Symbols';
import { BoardNode, newBoard } from './BoardNode';
import { DrawBoardNode, newDrawBoard } from './DrawBoard';
import { newPack, PackNode } from './PackNode';
import { AskSurveyNode, newAskSurvey } from './AskSurveyNode';
import { newScoredSurvey, newSurvey, SurveyNode } from './SurveyNode';
import { FlashDeckNode, newFlashDeck } from './FlashDeckNode';
import { MiniGameNode, newMiniGame } from './MiniGameNode';
import { MINI_GAMES } from '../minigames/model';
import { INLINE, inlineKind, type InlineKind } from '../flash/deck';
import { BankLinkNode } from './BankLink';
import type { PackKind } from '../lib/pack';
import { Mention, MentionMenu, useMentionMenu } from './Mention';
import { LessonLink, LINK_LABEL, LinkPop, type LinkPlace } from './LessonLink';
import { ActivityRefNode } from './ActivityRef';
import { PickCard, RandomPick, newRandomPick } from './RandomPick';
import { boxForLesson, READ_NAMES, READ_STYLES, TextBox, newTextBox, readingBox } from './TextBox';
import { BoxLine, TextBoxPart } from './ReadingPart';
import { ColumnBreak, DropGap, Match, Order, WordBank, Writing, newColumnBreak, newDropGap, newMatch, newOrder, newWordBank, newWriting } from './blocks';
import { addLine, addName, cardOfKey, everyday, isStartAs, suggestFor, type AddGroupId, type AddHost } from './addCatalogue';
import { searchAdds } from './addSearch';
import { PDF_NODES, setPdfQuestions } from '../pdf/PdfNodes';
import { openMenu } from '../components/ContextMenu';
import { currentOrg, useAppOn } from '../lib/admin';
import { PdfPick } from '../pdf/PdfPick';
import { leaveSelectedNode } from './insertAfter';
import { canUseWords, clearSlash, holdWordsForSlash, leaveSelection, NO_WORD, questionFromWords, runAdd, selectedWords, takeWord, wordsHeld } from './fromWords';
import { openElementSettings } from './elementKinds';
import { elementTab } from './elementTabCore';
import { showToast } from '../components/Window';
import { commandsFor, usePasteThings } from '../things/paste';
import { presetMaker } from './startAs';
import { upgradeOldChoices } from './oldChoice';
import { QuestionNumbering } from './questionNumbering';
import { useQuickUnmount } from './quickUnmount';
import './lesson-editor-shell.css';
import { saidOr } from '../lib/saidOr';
const InsertGallery = later(() => import('./InsertGallery').then((m) => m.InsertGallery));
const OwnAiWindow = later(() => import('./OwnAiWindow').then((m) => m.OwnAiWindow));
const MediaDialog = later(() => import('../media/MediaDialog').then((m) => m.MediaDialog));

// A way to start an element (src/editor/startAs.ts): the one builder for it.
const preset = (key: string) => presetMaker(key)!();

// Adds a drag-and-drop gap, and a word bank above the paragraph if the task has none yet.
function insertDropGap(e: Editor) {
  let hasBank = false;
  e.state.doc.descendants((n) => {
    if (n.type.name === 'wordbank') hasBank = true;
  });
  e.chain().focus().insertContent(newDropGap()).run();
  if (!hasBank) {
    const pos = e.state.selection.$from.before(1);
    e.chain().insertContentAt(pos, newWordBank()).run();
  }
}

export type Cmd = { key: string; label: string; hint: string; /** Its line for somebody who writes for themselves, in place of the one that tells a teacher what learners do. */ own?: string; group: 'Questions' | 'Text' | 'Blocks' | 'More' | 'Basic' | 'Media' | 'Writing' | 'Language' | 'Training'; run: (e: Editor) => void };

// Adds an element and chooses it, so its settings, where it is filled in, open by themselves.
function addChosen(e: Editor, node: { type: string; attrs: Record<string, unknown> }) {
  const from = e.state.selection.from;
  e.chain().focus().insertContent([node, { type: 'paragraph' }]).run();
  let at = -1;
  e.state.doc.nodesBetween(Math.max(0, from - 2), Math.min(e.state.doc.content.size, from + 4), (n, pos) => {
    if (at < 0 && n.type.name === node.type) at = pos;
    return at < 0;
  });
  if (at >= 0) e.chain().setNodeSelection(at).run();
}
// Runs what Add chose, then shows the new item's settings in the pane at the right, where there is one. The cursor
// stays where the command put it: in an item with writing of its own (writeInNew), else after the item.
function addAndShow(e: Editor, c: Cmd) {
  const before = e.state.doc;
  c.run(e);
  const { doc, selection } = e.state;
  if (doc === before) return;
  // In a long task the new item can be under the fold: it comes into view.
  const show = (pos: number) => window.setTimeout(() => { const dom = e.isDestroyed ? null : e.view.nodeDOM(pos); if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'nearest' }); }, 60);
  if (selection instanceof NodeSelection) { show(selection.from); return; }
  const from = before.content.findDiffStart(doc.content);
  if (from === null) return;
  let at = -1;
  doc.nodesBetween(from, Math.max(from, Math.min(selection.to, doc.content.size)), (n, pos) => {
    if (at < 0 && pos >= from && hasElementBar(n.type.name)) at = pos;
    return at < 0;
  });
  if (at < 0) return;
  show(at);
  if (elementTab().host) openElementSettings(e, at);
  // A phone has no pane: the item is chosen, so its bar has its settings, and one that is filled in there opens them.
  else if (onPhone() && NodeSelection.isSelectable(doc.nodeAt(at)!)) { e.commands.setNodeSelection(at); window.setTimeout(() => { if (!e.isDestroyed && /in the settings/.test(e.view.nodeDOM(at)?.textContent ?? '')) openElementSettings(e, at); }, 300); }
}
const FLASHDECK_CMD: Cmd = { key: 'flashdeck', label: inlineKind('flashdeck')!.label, hint: inlineKind('flashdeck')!.hint, group: 'Questions', run: (e) => e.chain().focus().insertContent([newFlashDeck(), { type: 'paragraph' }]).run() };
const flashPreset = (k: InlineKind): Cmd => ({ ...FLASHDECK_CMD, key: k.key, label: k.label, hint: k.hint, run: (e) => e.chain().focus().insertContent([newFlashDeck(k.key), { type: 'paragraph' }]).run() });

const miniCmd = (g: (typeof MINI_GAMES)[number]): Cmd => ({ ...FLASHDECK_CMD, key: 'mini-' + g.k, label: g.name, hint: g.line, run: (e) => addChosen(e, newMiniGame(g.k)) });

const BLOCK_CMDS: Cmd[] = BLOCKS.map((b) => ({ key: 'b-' + b.key, label: b.label, hint: b.hint, group: 'Blocks', run: (e) => e.chain().focus().insertContent([...b.make().map((n) => boxForLesson(e, n)), { type: 'paragraph' }]).run() }));

const ALL_COMMANDS: Cmd[] = [
  ...COMMUNICATIVE_INSERTS,
  CUE_PAIR_INSERT,
  { key: 'gap', label: 'Gap fill', hint: 'A blank inside a sentence', group: 'Questions', run: (e) => e.chain().focus().insertContent(newGap()).run() },
  { key: 'lettergap', label: 'Letter gaps', hint: 'One line per letter, for a word or a whole sentence', group: 'Questions', run: (e) => e.chain().focus().insertContent(preset('lettergap')).run() },
  { key: 'wordform', label: 'Word formation', hint: 'A gap with the stem word in capitals beside it', group: 'Questions', run: (e) => e.chain().focus().insertContent(preset('wordform')).run() },
  { key: 'radio', label: 'Multiple choice, as a list', hint: 'Options under the sentence', group: 'Questions', run: (e) => e.chain().focus().insertContent(newChoice('radio')).run() },
  { key: 'dropdown', label: 'Multiple choice in line', hint: 'go / goes / going · learners circle one', group: 'Questions', run: (e) => e.chain().focus().insertContent(newChoice('dropdown')).run() },
  { key: 'truefalse', label: 'True or false', hint: 'True / False inside the sentence', group: 'Questions', run: (e) => e.chain().focus().insertContent(preset('truefalse')).run() },
  { key: 'notgiven', label: 'True, false or not given', hint: 'For reading tasks', group: 'Questions', run: (e) => e.chain().focus().insertContent(preset('notgiven')).run() },
  { key: 'match', label: 'Matching', hint: 'Match items on the left to the right', group: 'Questions', run: (e) => e.chain().focus().insertContent([newMatch(), { type: 'paragraph' }]).run() },
  { key: 'drop', label: 'Drag-and-drop gap', hint: 'A gap filled from the word bank', group: 'Questions', run: (e) => insertDropGap(e) },
  {
    key: 'bank',
    label: 'Word bank',
    hint: 'The words for drag-and-drop gaps',
    group: 'Questions',
    run: (e) => {
      // One word bank holds the words of every drag-and-drop gap in the task, so a second one would
      // only repeat them: go to the one that is there instead.
      let at = -1;
      e.state.doc.descendants((n, pos) => {
        if (at < 0 && n.type.name === 'wordbank') at = pos;
      });
      if (at >= 0) {
        e.chain().focus().setNodeSelection(at).scrollIntoView().run();
        const dom = e.view.nodeDOM(at) as HTMLElement | null;
        dom?.classList.add('flash');
        window.setTimeout(() => dom?.classList.remove('flash'), 1200);
        return;
      }
      e.chain().focus().insertContent([newWordBank(), { type: 'paragraph' }]).run();
    },
  },
  { key: 'order', label: 'Word order', hint: 'Put the words in the right order', group: 'Questions', run: (e) => e.chain().focus().insertContent([newOrder(), { type: 'paragraph' }]).run() },
  { key: 'collab', label: 'Shared document', hint: 'A document the class writes together, with live suggestions and comments', group: 'Questions', run: (e) => e.chain().focus().insertContent([newCollab(), { type: 'paragraph' }]).run() },
  { key: 'upload', label: 'File upload', hint: 'Learners hand in files: documents, photos, sound or video', group: 'Questions', run: (e) => e.chain().focus().insertContent([newUpload(), { type: 'paragraph' }]).run() },
  { key: 'writing', label: 'Long answer', hint: 'Writing with a word count; you mark it', group: 'Questions', run: (e) => e.chain().focus().insertContent([newWriting(), { type: 'paragraph' }]).run() },
  { key: 'reflect', label: 'Self-reflection', hint: 'Learners rate how they did: stars, faces, scales, can-do lists', group: 'Questions', run: (e) => e.chain().focus().insertContent([newReflect('self'), { type: 'paragraph' }]).run() },
  { key: 'peer', label: 'Peer feedback', hint: 'Learners choose a classmate and rate how they did', group: 'Questions', run: (e) => e.chain().focus().insertContent([newReflect('peer'), { type: 'paragraph' }]).run() },
  { key: 'board', label: 'Message board', hint: 'Learners post messages the whole class sees', group: 'Questions', run: (e) => e.chain().focus().insertContent([newBoard('board'), { type: 'paragraph' }]).run() },
  { key: 'postits', label: 'Post-it wall', hint: 'Learners stick notes on a shared wall', group: 'Questions', run: (e) => e.chain().focus().insertContent([newBoard('postits'), { type: 'paragraph' }]).run() },
  { key: 'dialogue', label: 'Dialogue', hint: 'A and B (or names), one line under the other or side by side; gaps and choices work inside', group: 'Text', run: (e) => insertDialogue(e) },
...DG_KINDS.map((k): Cmd => ({ key: 'dg-' + k, label: DG[k].label, hint: DG[k].hint, group: 'Text', run: (e) => e.chain().focus().insertContent([newDiagram(k), { type: 'paragraph' }]).run() })),
    { key: 'cuecards', label: 'Cue cards', hint: 'Speaking prompts on cards: a topic, points to talk about and a last line, laid out or as a deck', group: 'Text', run: (e) => e.chain().focus().insertContent([newCueCards(), { type: 'paragraph' }]).run() },
    { key: 'panels', label: 'Picture panels', hint: 'Pictures in a row, each with a time badge and what is said: gaps and choices go under the pictures', group: 'Text', run: (e) => e.chain().focus().insertContent([newPicturePanels('panels'), { type: 'paragraph' }]).run() },
    { key: 'panels-bubbles', label: 'Speech bubbles', hint: 'Pictures with a speech bubble each and a “You” line for the learner’s reply', group: 'Text', run: (e) => e.chain().focus().insertContent([newPicturePanels('bubbles'), { type: 'paragraph' }]).run() },
    { key: 'timeline', label: 'Timeline', hint: 'A tense timeline: events, actions in progress, periods, arrows and labels', group: 'Text', run: (e) => e.chain().focus().insertContent([newTimeline(), { type: 'paragraph' }]).run() },
    { key: 'chart', label: 'Chart', hint: 'A bar chart, line graph, pie chart or table from your own figures', group: 'Text', run: (e) => e.chain().focus().insertContent([drawNow(newChart()), { type: 'paragraph' }]).run() },
    { key: 'map', label: 'Map', hint: 'A plan of a town, a building or a room, with roads, places, symbols and labels', group: 'Text', run: (e) => e.chain().focus().insertContent([drawNow(newMap()), { type: 'paragraph' }]).run() },
    { key: 'calendar', label: 'Calendar', hint: 'A day, a week or a month to read and talk about, with real dates or an undated week', group: 'Text', run: (e) => e.chain().focus().insertContent([newCalendar(), { type: 'paragraph' }]).run() },
    { key: 'calendar-q', label: 'Calendar question', hint: 'Learners fill in times on a calendar, or add their own events: arrange a meeting, plan a week', group: 'Questions', run: (e) => e.chain().focus().insertContent([preset('calendar-q'), { type: 'paragraph' }]).run() },
    { key: 'calendar-pair', label: 'Find a time together', hint: 'Two learners each see only their own week. They ask and answer, then agree the one time they are both free', group: 'Questions', run: (e) => e.chain().focus().insertContent([preset('calendar-pair'), { type: 'paragraph' }]).run() },
    { key: 'clock', label: 'Set the time', hint: 'Learners move the hands of a clock to show a time. The hour hand moves with the minutes', group: 'Questions', run: (e) => e.chain().focus().insertContent([newClock('set'), { type: 'paragraph' }]).run() },
    { key: 'clock-show', label: 'Clock', hint: 'An analogue clock that shows a time, to read and discuss', group: 'Text', run: (e) => e.chain().focus().insertContent([newClock('show'), { type: 'paragraph' }]).run() },
  { key: 'drawboard', label: 'Board', hint: 'A live drawing board: draw, write and add pictures', group: 'Blocks', run: (e) => e.chain().focus().insertContent([newDrawBoard(), { type: 'paragraph' }]).run() },
  { key: 'pq-fix', label: 'Find and fix the mistake', hint: 'Learners tap the wrong word, then correct it', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('fix' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-categorise', label: 'Categorise', hint: 'Sort words into labelled columns', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('categorise' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-transform', label: 'Key word transformation', hint: 'Rewrite a sentence using a given word', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('transform' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-highlight', label: 'Highlight', hint: 'Select correct words or phrases in a text or dialogue script', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('highlight' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-sentences', label: 'Order sentences', hint: 'Put sentences or paragraphs in order', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('sentences' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-label', label: 'Label the image', hint: 'Drag labels onto points on a picture', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('label' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-odd', label: 'Odd one out', hint: 'Choose the odd one out', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('odd' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-gapped', label: 'Gapped text', hint: 'Put removed sentences back into a text', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('gapped' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-matching', label: 'Multiple matching', hint: 'Match statements to texts A, B, C, D', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('matching' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-speaking', label: 'Speaking prompt', hint: 'A prompt card with photos, questions and a timer', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('speaking' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-dictation', label: 'Dictation', hint: 'Learners hear a sentence and type it; marked word by word', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('dictation' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-pairs', label: 'Minimal pairs', hint: 'Hear a word, pick it: ship / sheep', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('pairs' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-crossword', label: 'Crossword', hint: 'Made from words and clues', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('crossword' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-wordsearch', label: 'Word search', hint: 'Find the words that match the clues', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('wordsearch' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'pq-snake', label: 'Word snake', hint: 'Find the hidden words in a long line of letters that winds across the page', group: 'Questions', run: (e) => e.chain().focus().insertContent([newPack('snake' as PackKind), { type: 'paragraph' }]).run() },
  { key: 'survey', label: 'Survey', hint: 'Ratings, faces, choices, ranking or open answers, anonymous if you like', group: 'Questions', run: (e) => e.chain().focus().insertContent([newSurvey(), { type: 'paragraph' }]).run() },
  { key: 'survey-scored', label: 'Scored questionnaire', hint: 'Answers have points, and each score range has a description. Nothing is marked wrong', group: 'Questions', run: (e) => e.chain().focus().insertContent([newScoredSurvey(), { type: 'paragraph' }]).run() },
  { key: 'survey-file', label: 'A survey from Surveys', hint: 'Ask a survey you made in the Surveys app. Its answers and dashboard are there', group: 'Text', run: (e) => e.chain().focus().insertContent([newAskSurvey(), { type: 'paragraph' }]).run() },
  // Flashcards: the element (src/flash/deck.ts), then the same element started with one way to use the
  // cards (INLINE). Import makes the element; the teacher can change its ways.
  FLASHDECK_CMD,
  ...INLINE.filter((k) => k.key !== 'flashdeck').map(flashPreset),
  // Minigames: one entry for each game there is (src/minigames/model.ts). They are the same element.
  ...MINI_GAMES.map(miniCmd),
  { key: 'drawcard', label: 'Draw a card', hint: 'Learners draw a random card from a pile', group: 'Questions', run: (e) => e.chain().focus().insertContent([newRandomPick('cards'), { type: 'paragraph' }]).run() },
  { key: 'wheel', label: 'Spin the wheel', hint: 'The same cards on a wheel learners spin', group: 'Questions', run: (e) => e.chain().focus().insertContent([newRandomPick('wheel'), { type: 'paragraph' }]).run() },
  { key: 'boxes', label: 'Open a box', hint: 'The same cards hidden in boxes learners open', group: 'Questions', run: (e) => e.chain().focus().insertContent([newRandomPick('boxes'), { type: 'paragraph' }]).run() },
  { key: 'subtask', label: 'Sub-task (a, b, c)', hint: 'A part of the task with its own instruction. Learners open the next part when they’re ready', group: 'Text', run: (e) => {
      // Add it, then put the cursor inside it, ready to type.
      const from = e.state.selection.from;
      e.chain().focus().insertContent([newSubTask(), { type: 'paragraph' }]).run();
      let at = -1;
      e.state.doc.nodesBetween(Math.max(0, from - 2), Math.min(e.state.doc.content.size, from + 6), (n, pos) => {
        if (at < 0 && n.type.name === 'subTask') at = pos;
        return at < 0;
      });
      if (at >= 0) e.chain().focus().setTextSelection(at + 2).run();
    } },
  { key: 'reveal', label: 'Reveal box', hint: 'Hidden until a learner opens it: hints, answers', group: 'Text', run: (e) => e.chain().focus().insertContent([newReveal(), { type: 'paragraph' }]).run() },
  { key: 'speaking', label: 'AI conversation', hint: 'A private AI conversation for each learner, with lesson-focused feedback', group: 'Text', run: (e) => e.chain().focus().insertContent([newSpeaking(e), { type: 'paragraph' }]).run() },
  { key: 'pronunciation', label: 'Pronunciation', hint: 'Learners listen, record, then record again after your feedback', group: 'Text', run: (e) => e.chain().focus().insertContent([newPronunciation(), { type: 'paragraph' }]).run() },
  { key: 'inline-video', label: 'Video in line', hint: 'A video inside text, a table, a dialogue or another element', group: 'Text', run: e => e.chain().focus().insertContent(newInlineMedia()).run() },
  { key: 'media', label: 'Sound or video', hint: 'Record, upload or link, with a karaoke script', group: 'Text', run: (e) => { if (!askForMedia(e)) e.chain().focus().insertContent([newMedia(), { type: 'paragraph' }]).run(); } },
  { key: 'pdf', label: 'PDF', hint: 'Pages of a PDF with text boxes, gaps and highlights', group: 'Text', run: (e) => void window.dispatchEvent(new CustomEvent('ll:add-pdf', { detail: e })) },
  { key: 'linkcard', label: 'Link card', hint: 'A YouTube video, audio file or web page', group: 'Text', run: (e) => e.chain().focus().insertContent([{ type: 'linkCard', attrs: { url: '', title: '', note: '' } }, { type: 'paragraph' }]).run() },
  { key: 'pagebreak', label: 'Page break', hint: 'On paper, the next item starts on a new page', group: 'Text', run: (e) => e.chain().focus().insertContent([{ type: 'docPageBreak' }, { type: 'paragraph' }]).run() },
  { key: 'column', label: 'Next column', hint: 'Start the second column (two-column layout)', group: 'Text', run: (e) => e.chain().focus().insertContent([newColumnBreak(), { type: 'paragraph' }]).run() },
  { key: 'textbox', label: 'Reading text', hint: 'A sheet of paper with a torn edge: letters, stories and articles', group: 'Text', run: (e) => e.chain().focus().insertContent([newTextBox('paper'), { type: 'paragraph' }]).run() },
  ...READ_STYLES.map((style): Cmd => ({ key: 'read-' + style, label: READ_NAMES[style], hint: '', group: 'Text', run: (e) => e.chain().focus().insertContent([boxForLesson(e, readingBox(style)), { type: 'paragraph' }]).run() })),
  { key: 'info', label: 'Information box', hint: 'Grammar rules, tips, useful language', group: 'Text', run: (e) => e.chain().focus().insertContent([boxForLesson(e, newTextBox('info', 'sand', 'Grammar', '!')), { type: 'paragraph' }]).run() },
  {
    key: 'stress',
    label: 'Word stress',
    hint: 'A word with its stressed syllable marked',
    group: 'Text',
    run: (e) => {
      let last: string | undefined;
      e.state.doc.descendants((n) => {
        if (n.type.name === 'stress') last = n.attrs.style;
      });
      e.chain().focus().insertContent(newStress((last as 'box' | 'bold' | 'big') ?? 'box')).run();
    },
  },
  {
    key: 'ipa',
    label: 'IPA transcription',
    hint: 'Phonemic symbols, British or American',
    group: 'Text',
    run: (e) => {
      let last: Accent | undefined;
      e.state.doc.descendants((n) => {
        if (n.type.name === 'ipa') last = n.attrs.accent;
      });
      e.chain().focus().insertContent(newIpa(last ?? 'RP')).run();
    },
  },
  { key: 'dictcut', label: 'Definition card', hint: 'A standalone word or phrase with a learner-level meaning and examples', group: 'Text', run: (e) => {
      // Added and selected: its bar shows, and its Settings (the definition panel) open by themselves.
      addChosen(e, { type: 'dictCut', attrs: { word: '', data: {} } });
    } },
  { key: 'tt-analysis', label: 'Language analysis', hint: 'Meaning, form, pronunciation, concept questions, problems and solutions', group: 'Text', run: (e) => e.chain().focus().insertContent([newTT('analysis'), { type: 'paragraph' }]).run() },
  { key:'tt-rehearsal',label:'Microteaching rehearsal',hint:'Rehearse, observe, give feedback and try again',group:'Text',run:e=>e.chain().focus().insertContent([newTT('rehearsal'),{type:'paragraph'}]).run() },
  { key:'tt-exam',label:'Exam practice debrief',hint:'Task demands, pacing, evidence and what to practise next',group:'Text',run:e=>e.chain().focus().insertContent([newTT('exam'),{type:'paragraph'}]).run() },
  { key: 'tt-observe', label: 'Observation form', hint: 'Watch a lesson: criteria, evidence, strengths and action points', group: 'Text', run: (e) => e.chain().focus().insertContent([newTT('observe'), { type: 'paragraph' }]).run() },
  { key:'tt-reflection',label:'Reflective inquiry',hint:'Evidence, interpretation, a change and follow-up',group:'Text',run:e=>e.chain().focus().insertContent([newTT('reflection'),{type:'paragraph'}]).run() },
  { key: 'tt-plan', label: 'Lesson plan', hint: 'Aims, assumptions and stages, from a framework', group: 'Text', run: (e) => e.chain().focus().insertContent([newTT('plan'), { type: 'paragraph' }]).run() },
  {
    key: 'tt-org',
    label: 'Your organisation’s forms',
    hint: 'Observation, feedback and planning forms your organisation made',
    group: 'Text',
    run: (e) => {
      const forms = Object.values(currentOrg()?.ttForms ?? {});
      if (!forms.length) return void tell('Your organisation hasn’t added any forms. Its admins can add them in Organisation admin.');
      const at = e.view.coordsAtPos(e.state.selection.from);
      openMenu({ clientX: at.left, clientY: at.bottom + 4, preventDefault() {}, stopPropagation() {} } as unknown as MouseEvent, forms.map((f) => ({ label: f.name, hint: f.about, icon: '', onClick: () => e.chain().focus().insertContent([newTTCustom(f), { type: 'paragraph' }]).run() })));
    },
  },
  { key: 'tt-loop', label: 'Loop input: step back', hint: 'What you’ve just modelled, and why. Trainees open the note afterwards', group: 'Text', run: (e) => e.chain().focus().insertContent([newTT('loop'), { type: 'paragraph' }]).run() },
  { key: 'phonchart', label: 'Phonemic chart', hint: 'The sounds of English, British or American; tap to hear', group: 'Text', run: (e) => e.chain().focus().insertContent([{ type: 'paragraph', content: [newPhonChart()] }, { type: 'paragraph' }]).run() },
  { key: 'phoncard', label: 'Sound card', hint: 'One sound, in its colour, with an example word', group: 'Text', run: (e) => e.chain().focus().insertContent(newPhonCard('sound')).run() },
  { key: 'phonhow', label: 'How a sound is made', hint: 'Place and manner, or tongue and lips, for one sound', group: 'Text', run: (e) => e.chain().focus().insertContent(newPhonCard('how')).run() },
  { key: 'subst', label: 'Substitution slot', hint: 'Words that can go in one place, stacked between two lines', group: 'Text', run: (e) => e.chain().focus().insertContent({ type: 'subst', attrs: { options: [] } }).run() },
  { key: 'heading', label: 'Heading', hint: 'A small heading inside the task', group: 'Text', run: (e) => e.chain().focus().setNode('heading', { level: 3 }).run() },
  { key: 'list', label: 'Bulleted list', hint: 'A simple list', group: 'Text', run: (e) => e.chain().focus().toggleBulletList().run() },
  { key: 'numbered', label: 'Numbered list', hint: 'A list with numbers', group: 'Text', run: (e) => e.chain().focus().toggleOrderedList().run() },
  {
    key: 'image',
    label: 'Picture',
    hint: 'Upload pictures or make one with AI; label them 1, 2, 3 or a, b, c',
    group: 'Text',
    run: (e) => void window.dispatchEvent(new CustomEvent('ll:add-picture', { detail: e })),
  },
  { key: 'table', label: 'Table', hint: '3 × 3, with a header row', group: 'Text', run: (e) => insertTable(e) },
  { key: 'quote', label: 'Quote', hint: 'Set a passage apart', group: 'Text', run: (e) => e.chain().focus().toggleBlockquote().run() },
  ...BLOCK_CMDS,
];
// Every way of adding (the Add window, /, the question list) makes its question from the selected words
// when it can (fromWords.ts), and adds after a selected part or words, never in their place, when it can't.
// No longer offered in the menus: the older Cue cards element (Cue cards is now the communicative activity).
// Lessons that hold one still open, play and print, and pasted text still reads it.
const NOT_OFFERED = new Set(['cuecards']);
/** The app that makes what a command adds: while it is off, the command isn't offered. What is in a task already stays. */
const appOfCommand = (key: string) => (key.startsWith('mini-') ? 'minigames' : ({ collab: 'collab', pdf: 'pdf', 'survey-file': 'surveys' } as Record<string, string>)[key]);
export const COMMANDS: Cmd[] = ALL_COMMANDS.map((c) => ({ ...c, run: (e: Editor) => runAdd(e, c.key, c.run) }));
// The names come from the same registry as the teacher's insertion menu.
commandsFor('lesson', () => COMMANDS);
const suiteCommandLabel = (key: string) => COMMANDS.find(command => command.key === key)?.label;
export const SUITE_TYPES: SuiteScriptTypes = Object.fromEntries([
  ['gap', 'gap'], ['gap:letters', 'lettergap'], ['gap:stem', 'wordform'],
  ['choice:radio', 'radio'], ['choice:dropdown', 'dropdown'], ['choice:truefalse', 'truefalse'], ['choice:notgiven', 'notgiven'],
  ['match', 'match'], ['dropgap', 'drop'], ['wordbank', 'bank'], ['order', 'order'],
  ['writing', 'writing'], ['collab', 'collab'], ['upload', 'upload'], ['survey', 'survey'], ['survey:scored', 'survey-scored'],
  ['clock:set', 'clock'], ['clock:show', 'clock-show'], ['reflect:self', 'reflect'], ['reflect:peer', 'peer'], ['board:board', 'board'], ['board:postits', 'postits'],
  ...COMMUNICATIVE_INSERTS.map(command => [`communicativeActivity:${command.key.slice('activity-'.length)}`, command.key]),
  ...COMMANDS.filter(command => command.key.startsWith('pq-')).map(command => [`pq:${command.key.slice(3)}`, command.key]),
].map(([nodeType, commandKey]) => [nodeType, suiteCommandLabel(commandKey)]).filter((entry): entry is [string, string] => !!entry[1])
  // Kept for older lessons: an activity that is no longer offered still reads.
  .concat(RETIRED_KINDS.map(kind => [`communicativeActivity:${kind}`, ACTIVITY_LABELS[kind]] as [string, string])));
// The questions that can sit on a PDF page, in a box of their own.
export const PDF_Q_KEYS = ['gap', 'lettergap', 'wordform', 'radio', 'dropdown', 'truefalse', 'notgiven', 'match', 'drop', 'order', 'writing'];
setPdfQuestions(PDF_Q_KEYS.map((k) => COMMANDS.find((c) => c.key === k)).filter((c): c is Cmd => !!c).map((c) => ({ ...c, label: addName(c.key, c.label) })));

// Writing that is not a task (an email): only text tools, no questions or task elements.
const MORE: Cmd = { key: '__more', label: 'Everything you can add…', hint: 'Opens the Add window, with pictures and search', group: 'More', run: () => {} };
// The names and lines teachers see come from the Add window's catalogue (addCatalogue.ts); the
// command labels stay as they are, because text in the older form (oldScript.ts) reads them.
const shownAs = (c: Cmd): Cmd => (cardOfKey(c.key) ? { ...c, label: addName(c.key, c.label), hint: c.own ?? addLine(c.key, c.hint) } : c);
// The order of the groups in every / menu (lessons show Questions, Text, Blocks; documents Basic to Training).
const GROUP_RANK: Cmd['group'][] = ['Basic', 'Media', 'Writing', 'Language', 'Questions', 'Text', 'Blocks', 'Training', 'More'];
const TEXT_ONLY = ['inline-video', 'stress', 'ipa', 'subst', 'phonchart', 'phoncard', 'phonhow', 'heading', 'list', 'numbered', 'quote', 'table', 'textbox', ...READ_STYLES.map((s) => 'read-' + s), 'info', 'dialogue'];
export function useSlash(editor: Editor | null, extra: Cmd[] = [], textOnly = false, training = false, only?: (c: Cmd) => boolean, onAll?: (query: string) => void, host: AddHost = 'lesson') {
  const [state, setState] = useState<{ query: string; from: number; to: number; top: number; left: number; above: number } | null>(null);
  const [index, setIndex] = useState(0);
  const [all, setAll] = useState(false);
  const startRef = useRef(-1);
  const dismissed = useRef(-1);

  // “/” over selected words keeps them, to make the question from. In messages it is only a character.
  useEffect(() => (editor && !textOnly ? holdWordsForSlash(editor) : undefined), [editor, textOnly]);

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { from, empty } = editor.state.selection;
      if (!empty) return setState(null);
      const $from = editor.state.selection.$from;
      const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
      const m = before.match(/(?:^|\s)\/([\p{L}\p{N} -]{0,20})$/iu);
      if (!m) return (dismissed.current = -1), setState(null);
      const start = from - m[1].length - 1;
      // Closed with Escape: it stays closed for this "/", until a new one is typed.
      if (dismissed.current === start) return setState(null);
      const coords = editor.view.coordsAtPos(start); // by the /, so the menu stays put while you type
      // Screen positions: the menu is drawn on the page itself, so a scrolling chat box or a
      // zoomed task can't cut it off.
      // A new / starts with the short list again.
      if (startRef.current !== start) {
        startRef.current = start;
        setAll(false);
      }
      setState({ query: m[1].toLowerCase(), from: start, to: from, top: coords.bottom, left: coords.left, above: coords.top });
      setIndex(0);
    };
    editor.on('transaction', update);
    return () => {
      editor.off('transaction', update);
    };
  }, [editor]);

  const items = useMemo(
    () => {
      if (!state || !editor) return [];
      let hasColumns = false;
      editor.state.doc.descendants((n) => {
        if (n.type.name === 'columnBreak') hasColumns = true;
      });
      const nested = editor.state.selection.$from.depth > 1; // inside a list, table or box
      // Inside a communicative activity's card (a bingo square, a board square, a cue card…): only what fits
      // in a card — gaps and choices, pictures, a list, phonetics and the grammar and pronunciation marks.
      const $sel = editor.state.selection.$from;
      let inActivity = false;
      for (let d = 1; d <= $sel.depth; d++) if ($sel.node(d).type.name === 'communicativeActivity') inActivity = true;
      const fit = (only ? extra.filter(only) : [...COMMANDS, ...extra]).filter((c) => !NOT_OFFERED.has(c.key)).filter((c) => training || !c.key.startsWith('tt-')).filter((c) => !textOnly || TEXT_ONLY.includes(c.key)).filter((c) => !(c.key === 'column' && (hasColumns || nested)) && !(['drawcard', 'wheel', 'boxes', 'board', 'postits', 'reveal', 'linkcard', 'dictcut'].includes(c.key) && nested) && !(c.group === 'Blocks' && nested));
      const CARD_KEYS = ['gap', 'lettergap', 'wordform', 'dropdown', 'drop', 'truefalse', 'subst', 'phonchart', 'phoncard', 'phonhow', 'stress', 'ipa', 'list', 'numbered', 'image', 'picture', 'linkcard'];
      if (inActivity) fit.splice(0, fit.length, ...fit.filter((c) => CARD_KEYS.includes(c.key) || c.key.startsWith('b-') || c.group === 'Language'));
      const q = state.query.trim();
      // In the order the menu shows them (by group), so the arrow keys go down the list as seen.
      const shown = (l: Cmd[]) => l.map((c, i) => [c, i] as const).sort((a, b) => GROUP_RANK.indexOf(a[0].group) - GROUP_RANK.indexOf(b[0].group) || a[1] - b[1]).map(([c]) => c);
      const byKey = new Map(fit.map((c) => [c.key, c] as const));
      // Ways to start another entry (Gap: word formation) are found by search and offered in the element's bar.
      if (all) return shown(fit.filter((c) => !isStartAs(c.key))).map(shownAs);
      if (q) {
        // The same search as the Add window: teachers' words, best first.
        // (only what has every word: the menu goes away when what is typed names nothing).
        const search = searchAdds(q, { has: (k) => byKey.has(k) });
        const hits = (search.nearest ? [] : search.hits).flatMap((h) => (h.type === 'card' && byKey.has(h.key) ? [byKey.get(h.key)!] : []));
        // Things the catalogue doesn't hold (a PDF's own tools) are found by their names, and anything by its key.
        const rest = fit.filter((c) => !hits.includes(c) && (c.key.toLowerCase().includes(q) || (!cardOfKey(c.key) && c.label.toLowerCase().includes(q))));
        const exact = fit.filter((c) => c.key.toLowerCase() === q);
        const found = [...exact, ...hits, ...rest].filter((c, i, l) => l.indexOf(c) === i).slice(0, 12).map(shownAs);
        return found.length ? [...found, MORE] : [];
      }
      // Just "/": favourites, then what was used last, then the everyday things; then the window.
      if (fit.length <= 4) return shown(fit).map(shownAs);
      const start = [...favAdds(), ...recentAdds(), ...topSlash(fit, 3).map((c) => c.key), ...everyday(host).map((c) => c.kinds.find((x) => byKey.has(x.key))?.key ?? '')]
        .filter((k, i, l) => k && byKey.has(k) && l.indexOf(k) === i)
        .slice(0, 8);
      return [...start.map((k) => shownAs(byKey.get(k)!)), MORE];
    },
    [state, editor, extra, textOnly, all, training, only, host],
  );

  const choose = (c: Cmd) => {
    if (!editor || !state) return;
    if (c.key === MORE.key) {
      if (!onAll) {
        setAll(true);
        setIndex(0);
        return;
      }
      // The typed word goes with it, into the window's search.
      clearSlash(editor, state.from, state.to);
      setState(null);
      onAll(state.query);
      return;
    }
    noteSlash(c.key);
    noteAdd(c.key);
    clearSlash(editor, state.from, state.to);
    addAndShow(editor, c);
    setState(null);
  };

  return { state: items.length ? state : null, items, index, setIndex, choose, close: () => { if (editor && state && wordsHeld(editor)) clearSlash(editor, state.from, state.to); else dismissed.current = state?.from ?? -1; setState(null); },
    // The Add window opened over the menu: the menu goes, and so does the “/” that opened it.
    leave: () => { if (!editor || !state || !items.length) return; clearSlash(editor, state.from, state.to); setState(null); } };
}

const ICON = (d: React.ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
    {d}
  </svg>
);

// The Add window's Go to rows in a lesson: the Notes pane, Add a task and AI open in the lesson
// (LessonEditor listens for ll:add-goto); symbols, emoji and definitions are this toolbar's own.
function lessonGoTo(editor: Editor, close: () => void, definition: () => void) {
  const tool = (label: string) => () => { close(); window.setTimeout(() => editor.view.dom.closest('.task-editor')?.querySelector<HTMLButtonElement>(`.toolbar button[aria-label="${label}"]`)?.click(), 0); };
  const lesson = (id: string) => () => { close(); window.dispatchEvent(new CustomEvent('ll:add-goto', { detail: id })); };
  return [
    { id: 'teacher-s-notes', run: lesson('teacher-s-notes') },
    { id: 'a-new-task', run: lesson('a-new-task') },
    { id: 'make-a-task-with-ai', run: lesson('make-a-task-with-ai') },
    { id: 'symbols-and-grammar-labels', run: tool('Grammar') },
    { id: 'emoji', run: tool('Emoji') },
    { id: 'definition-for-a-word', run: () => { close(); if (takeWord(editor)) definition(); else showToast(NO_WORD); } },
  ];
}
// What the task already holds, for Suggested here.
function addPlaceSuggest(editor: Editor, has: (k: string) => boolean) {
  const nodes = new Set<string>();
  editor.state.doc.descendants((n) => { nodes.add(n.type.name); });
  return suggestFor({ nodes }, has);
}
// Why a thing can't go where the cursor is (the same rules as the "/" menu), or null.
function blockedHere(editor: Editor, key: string): string | null {
  const $from = editor.state.selection.$from;
  let inTable = false, inActivity = false, inBox = false;
  // The paragraph the cursor is in is not a box: only what holds it counts.
  const last = $from.parent.isTextblock ? $from.depth - 1 : $from.depth;
  for (let d = 1; d <= last; d++) {
    const name = $from.node(d).type.name;
    if (name === 'table') inTable = true;
    else if (name === 'communicativeActivity') inActivity = true;
    else if (name !== 'bulletList' && name !== 'orderedList' && name !== 'listItem') inBox = true;
  }
  if (!inTable && !inActivity && !inBox) return null;
  if (key === 'column' || ['drawcard', 'wheel', 'boxes', 'board', 'postits', 'reveal', 'linkcard', 'dictcut'].includes(key) || key.startsWith('b-')) {
    if (inTable) return 'This can’t go inside a table.';
    if (inActivity) return 'This can’t go inside an activity’s card.';
    return 'This can’t go inside a box.';
  }
  return null;
}

// A block from "+ Add…" goes after the bullet list (or, for big blocks, after the box) the cursor is in,
// rather than inside a bullet point.
const INLINE_KEYS = ['subst', 'phonchart', 'phoncard', 'phonhow', 'dialogue', 'gap', 'lettergap', 'wordform', 'dropdown', 'drop', 'stress', 'ipa', 'heading', 'list', 'numbered', 'quote'];
export const TOP_ONLY = ['pdf', 'chart', 'map', 'calendar', 'clock', 'clock-show', 'cuecards', 'panels', 'panels-bubbles', 'calendar-q', 'calendar-pair', 'tt-analysis', 'tt-plan', 'tt-observe', 'tt-loop', 'tt-rehearsal', 'tt-exam', 'tt-reflection', 'tt-org', 'column', 'dictcut', 'drawcard', 'wheel', 'boxes', 'board', 'postits', 'reveal', 'linkcard', 'drawboard', 'media', 'upload', 'pronunciation', 'collab', 'timeline', 'storyboard', ...DG_KINDS.map((k) => 'dg-' + k), ...MINI_GAMES.map((g) => 'mini-' + g.k)];
export function placeForBlock(e: Editor, c: { key: string; group: string }) {
  leaveSelectedNode(e);
  if (INLINE_KEYS.includes(c.key) || (canUseWords(c.key) && selectedWords(e))) return;
  const { $from } = e.state.selection;
  let target = 0;
  for (let d = 1; d <= $from.depth; d++) {
    const name = $from.node(d).type.name;
    if (name === 'bulletList' || name === 'orderedList') {
      target = d;
      break;
    }
  }
  if (!target && (TOP_ONLY.includes(c.key) || c.group === 'Blocks') && $from.depth > 1) target = 1;
  if (!target) return;
  const after = $from.after(target);
  e.chain().insertContentAt(after, { type: 'paragraph' }).setTextSelection(after + 1).run();
}

export type TaskEditorApi = { editor: Editor; gallery: (start?: AddGroupId) => void; add: (key: string) => void; link: () => void; definition: () => void; tool: (label: string) => void };
// The face of each toolbar button, for the toolbar settings, which show the same bar.
export const TOOL_FACE: Record<string, React.ReactNode> = {
  bold: <Glyph icon="bold" />,
  italic: <Glyph icon="italic" />,
  underline: <Glyph icon="underline" />,
  strike: <Glyph icon="strike" />,
  heading: <Glyph icon="heading" />,
  bullets: <Glyph icon="bulletList" />,
  numbers: <Glyph icon="numberedList" />,
  table: <Glyph icon="table" />,
  definition: <Glyph icon="definition" />,
  link: <Glyph icon="link" />,
  // Questions opens a list, as Add opens its window: a word and the drawn chevron.
  add: ICON(<><rect x="1.5" y="1.5" width="5" height="5" rx="1.2" /><rect x="9.5" y="1.5" width="5" height="5" rx="1.2" /><rect x="1.5" y="9.5" width="5" height="5" rx="1.2" /><path d="M12 9.5v5M9.5 12h5" /></>),
};
// A toolbar button: its name for screen readers, and a tip with its shortcut if it has one.
const BTN = (label: string, active: boolean, onClick: () => void, text: React.ReactNode, tip = label) => (
  <ToolButton key={label} label={label} tip={tip} on={active} onClick={onClick}>{text}</ToolButton>
);

// Older plain images become pictures, which have settings, crop and resizing.
function withPictures(n: JSONContent): JSONContent {
  if (!n.content) return n;
  return { ...n, content: n.content.map((c) => (c.type === 'image' && c.attrs?.src ? { type: 'paragraph', content: [{ type: 'picture', attrs: { src: c.attrs.src, alt: c.attrs.alt ?? '', size: 'm' } }] } : withPictures(c))) };
}

// The task always ends with an empty line, so there is somewhere to click and type after the last box or question.
// The text comes with it (`withLastLine`), so nothing below it moves once the task is open.
const withLastLine = (n: JSONContent): JSONContent => {
  const last = n?.type === 'doc' ? n.content?.[n.content.length - 1] : undefined;
  return !last || (last.type === 'paragraph' && !last.content?.length) ? n : { ...n, content: [...n.content!, { type: 'paragraph' }] };
};
export const TrailingLine = Extension.create({
  name: 'trailingLine',
  onCreate() {
    const { state, view } = this.editor;
    const last = state.doc.lastChild;
    if (!last || last.type.name !== 'paragraph' || last.content.size) view.dispatch(state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create()).setMeta('addToHistory', false));
  },
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('trailingLine'),
        appendTransaction: (_trs, _old, state) => {
          const last = state.doc.lastChild;
          if (last && last.type.name === 'paragraph' && last.content.size === 0) return null;
          return state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph.create()).setMeta('addToHistory', false);
        },
        props: {
          // The space beside and under a question that stands on its own, with its options in a list, belongs to the next line: words typed there never join its line.
          handleClick(view, _pos, e) {
            // By the line that was clicked: where the place nearest to an empty space is counted from, before or after the question, varies.
            const dom = e.target as HTMLElement;
            if (dom.tagName !== 'P' || dom.parentElement !== view.dom) return false;
            const $at = view.state.doc.resolve(view.posAtDOM(dom, 0)), line = $at.parent, asked = line.firstChild, list = asked && view.nodeDOM($at.start());
            if (line.childCount !== 1 || asked?.type.name !== 'choice' || asked.attrs.display !== 'radio' || !(list instanceof HTMLElement) || e.clientY < list.getBoundingClientRect().top) return false;
            const after = $at.after(), next = view.state.doc.nodeAt(after), tr = view.state.tr;
            if (!next?.isTextblock || next.content.size) tr.insert(after, view.state.schema.nodes.paragraph.create());
            view.dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
            return true;
          },
        },
        // The line can be seen under what was just added, and a click anywhere empty under it in the card is a click on it:
        // what is typed next always has a place.
        view: (view) => {
          // Found when they are needed: the editor is made before it is on the page.
          const boxOf = () => view.dom.closest<HTMLElement>('.frame-body');
          const show = (most: number) => { const box = boxOf(), line = view.dom.lastElementChild; if (box && line) box.scrollTop += Math.max(0, Math.min(line.getBoundingClientRect().bottom + 8 - box.getBoundingClientRect().bottom, most)); };
          const down = (e: MouseEvent) => {
            const box = boxOf(), at = e.target as HTMLElement;
            if (!box || e.button || e.defaultPrevented || !view.editable || !box.closest('.frame-inner')?.contains(at) || !at.matches('.frame-inner, .frame-body, .lesson-task-surface, .lesson-task-surface__editor, .task-editor, .editor-host, .frame-foot, .task-line')) return;
            const line = view.dom.lastElementChild;
            if (!line || e.clientY < Math.min(box.getBoundingClientRect().bottom, line.getBoundingClientRect().bottom)) return;
            e.preventDefault();
            view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc))); view.focus(); show(Infinity);
          };
          document.addEventListener('mousedown', down);
          return {
            update(v, was) {
              const { doc, selection } = v.state, n = doc.childCount;
              if (doc === was.doc || n < 2 || !v.hasFocus() || selection.$from.index(0) !== n - 2) return;
              // Something other than words was added just above the last line: a question, a picture, a box.
              const things = (d: typeof doc) => { let k = 0; if (d.childCount > n - 2) d.child(n - 2).descendants((x) => { if (!x.isText) k++; }); return k; };
              if (things(doc) <= things(was.doc)) return;
              // Put on a page of a PDF that was there already: the page stays where it is, for the next place on it.
              if (doc.child(n - 2).type.name === 'pdfBlock' && was.doc.childCount > n - 2 && was.doc.child(n - 2).type.name === 'pdfBlock') return;
              // Once it is drawn, which a busy device does a moment later.
              const here = () => {
                if (v.isDestroyed || v.state.selection.$from.index(0) !== v.state.doc.childCount - 2) return;
                const now = v.state.doc, box = boxOf(), made = v.nodeDOM(now.content.size - now.lastChild!.nodeSize - now.child(now.childCount - 2).nodeSize);
                if (box && made instanceof HTMLElement) show(made.getBoundingClientRect().top - box.getBoundingClientRect().top - 8);
              };
              setTimeout(here, 80); setTimeout(here, 400);
            },
            destroy: () => document.removeEventListener('mousedown', down),
          };
        },
      }),
    ];
  },
});

// The text tools, in their order: [key, tool, off]. `field`: the cursor is in an element's own text or
// the instruction (the lesson's row acts on it), so the tools that can't apply there are off.
type ToolAction = { open: boolean; run: () => void };
type FormatOpts = { field: boolean; fieldTools?: RowField['tools']; textOnly: boolean; idle?: boolean; definition?: () => void; link?: () => void; add: ToolAction };
export function formatTools(editor: Editor, o: FormatOpts): [string, React.ReactNode, boolean][] {
  const f = o.field;
  // The teacher's notes hold headings, lists and links to web pages besides the marks, and none of the language tools.
  const notes = f && o.fieldTools === 'notes';
  const line = f && !notes;
  const words = !f || o.fieldTools === 'all' || o.fieldTools === 'words' || o.fieldTools === 'card';
  const linked = editor.isActive('lessonLink') || editor.isActive('link');
  const list: [string, React.ReactNode, boolean][] = [
    ['bold', BTN('Bold', editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), TOOL_FACE.bold, commandTip('bold')), false],
    ['italic', BTN('Italic', editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), TOOL_FACE.italic, commandTip('italic')), false],
    ['underline', BTN('Underline', editor.isActive('underline'), () => editor.chain().focus().toggleUnderline().run(), TOOL_FACE.underline, commandTip('underline')), false],
    ['strike', BTN('Strikethrough', editor.isActive('strike'), () => editor.chain().focus().toggleStrike().run(), TOOL_FACE.strike, commandTip('strike')), false],
    ['color', <TextColorTool key="c" editor={editor} />, false],
    ['highlight', <HighlightTool key="h" editor={editor} />, false],
    ['heading', BTN('Heading', !line && editor.isActive('heading'), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), TOOL_FACE.heading, commandTip('heading3', 'Heading')), line],
    ['bullets', BTN('Bulleted list', !line && editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), TOOL_FACE.bullets, commandTip('bulletList')), line],
    ['numbers', BTN('Numbered list', !line && editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), TOOL_FACE.numbers, commandTip('numberedList')), line],
    ['link', BTN(linked ? 'Change the link' : LINK_LABEL, linked, () => o.link?.(), TOOL_FACE.link, commandTip('link', 'Link')), !(words || notes) || !o.link],
    ['table', <TableTool key="table" editor={editor} />, f],
    ['definition', BTN(editor.isActive('definition') ? 'Edit the definition' : 'Add a definition to the selected word', editor.isActive('definition'), () => o.definition?.(), TOOL_FACE.definition, 'Definition: select a word, then add its meaning'), !words || !o.definition],
    ['sep', <span key="sep" className="tool-sep" />, false],
    ['pron', <ProsodyTool key="p" editor={editor} />, notes],
    ['symbols', <SymbolTool key="s" editor={editor} />, notes],
    ['icons', <EmojiTool key="i" editor={editor} />, false],
    ...(!o.textOnly ? ([['add', (
      <button key="add" type="button" className="tool tb-add tb-box" aria-haspopup="dialog" aria-expanded={o.add.open} data-tip={ADD_TIP} onMouseDown={(e) => e.preventDefault()} onClick={o.add.run}>
        <Glyph icon="add" size={14} />
        Add to task
      </button>
    // It adds to the task wherever the teacher is writing, so a press straight from the instruction works too.
    ), false]] as [string, React.ReactNode, boolean][]) : []),
  ];
  return o.idle ? list.map(([k, n]) => [k, n, true]) : list;
}

// The question window's bar: the five things a question needs, then the rest of the text tools behind the arrow.
const ASK_FIRST = ['bold', 'italic', 'underline', 'picture', 'sound'], ASK_REST = ['strike', 'color', 'highlight', 'link', 'definition', 'sep', 'pron', 'symbols', 'icons'];
function askTools(tools: [string, React.ReactNode, boolean][], editor: Editor, teacher: boolean): [string, React.ReactNode, boolean][] {
  const own: [string, React.ReactNode, boolean][] = [
    ['picture', BTN('Picture', false, () => void window.dispatchEvent(new CustomEvent('ll:add-picture', { detail: editor })), <Glyph icon="picture" />), false],
    ...(teacher ? [['sound', BTN('Sound', false, () => void askForMedia(editor), <Glyph icon="sound" />), false] as [string, React.ReactNode, boolean]] : []),
  ];
  const all = [...tools, ...own];
  return [...ASK_FIRST, ...ASK_REST].flatMap((k) => all.filter(([x]) => x === k));
}

// The tools where the teacher keeps them: on the bar, or behind the › arrow. A tool that can't apply
// here is disabled (a fieldset disables everything in it), never hidden.
function ToolSlots({ tools, place, moreOpen, setMoreOpen }: { tools: [string, React.ReactNode, boolean][]; place: (k: string) => string; moreOpen: boolean; setMoreOpen: (f: (v: boolean) => boolean) => void }) {
  const more = tools.filter(([k]) => place(k) === 'more');
  const slot = ([k, n, off]: [string, React.ReactNode, boolean], extra = false) => off
    ? <fieldset key={k} className={'tb-slot tb-off' + (extra ? ' tb-extra' : '')} disabled>{n}</fieldset>
    : <span key={k} className={'tb-slot' + (extra ? ' tb-extra' : '')}>{n}</span>;
  return (
    <>
      {/* Each tool keeps its place in the order, so with the arrow open + Add is still the last. */}
      {tools.map((t) => (place(t[0]) === 'show' ? slot(t) : place(t[0]) === 'more' && moreOpen ? slot(t, true) : null))}
      {more.length > 0 && (
        <button type="button" className={'tool tb-more-arrow' + (moreOpen ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} aria-label={moreOpen ? 'Fewer tools' : 'More tools'} data-tip={moreOpen ? `Fewer tools: hide ${more.length === 1 ? 'the extra tool' : `the ${more.length} extra tools`}` : `More tools: ${more.length} more`}>
          <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
            <path d={moreOpen ? 'M7.5 3l-3 3 3 3' : 'M4.5 3l3 3-3 3'} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {!moreOpen && <span className="tb-more-n">{more.length}</span>}
        </button>
      )}
    </>
  );
}

// The tools a teacher keeps behind the arrow (Settings): opening them is remembered on this device.
function useMoreOpen(): [boolean, (f: (v: boolean) => boolean) => void] {
  const [moreOpen, setMoreOpenState] = useState(() => {
    try {
      return localStorage.getItem('ll.tb.more') === '1';
    } catch {
      return false;
    }
  });
  const setMoreOpen = (f: (v: boolean) => boolean) =>
    setMoreOpenState((v) => {
      const n = f(v);
      try {
        localStorage.setItem('ll.tb.more', n ? '1' : '0');
      } catch {
        /* fine */
      }
      return n;
    });
  return [moreOpen, setMoreOpen];
}

// The lesson's row with no task being edited: the same tools, in the same places, all disabled.
export function IdleToolRow() {
  const editor = useEditor({ extensions: [StarterKit, Underline, Highlight, TextColor], content: '', editable: false });
  const place = useToolGate();
  const [moreOpen, setMoreOpen] = useMoreOpen();
  useRowVersion();
  // A task editor's own bar is in the row: this stand-in goes.
  if (!editor || rowOwner()) return null;
  const none = { open: false, run: () => {} };
  return (
    <div className="toolbar tb-compact tb-idle" role="toolbar" aria-label="Formatting" aria-orientation="horizontal" aria-disabled="true" data-tip="Choose a task first. Then you can use its text tools.">
      <ToolSlots tools={formatTools(editor, { field: false, textOnly: false, idle: true, add: none })} place={place} moreOpen={moreOpen} setMoreOpen={setMoreOpen} />
    </div>
  );
}

// The toolbar is one stop for Tab: ← → Home End move between its tools (as in Google Docs),
// Enter or Space uses one, Escape goes back to the text. A tool's panel (colours, symbols,
// pronunciation) gets the keys while it is open: arrows move in it, Escape closes it.
const TB_TOOL = ':scope > .tb-slot > button, :scope > .tb-slot > * > button.tool, :scope > button.tool, :scope > .tb-more-tools';
function toolbarTools(bar: HTMLElement) {
  return Array.from(bar.querySelectorAll<HTMLElement>(TB_TOOL)).filter((b) => b.offsetParent !== null && getComputedStyle(b).visibility !== 'hidden');
}
function toolbarFocus(e: React.FocusEvent<HTMLDivElement>) {
  const bar = e.currentTarget;
  const tools = toolbarTools(bar);
  if (!tools.includes(e.target as HTMLElement)) return;
  tools.forEach((b) => ((b.tabIndex = b === e.target ? 0 : -1), (b.dataset.tbStop = b === e.target ? '1' : '')));
}
function toolbarClick(e: React.MouseEvent<HTMLDivElement>) {
  // From the keyboard (no pointer): a panel that opens gets the focus.
  if (e.detail !== 0) return;
  const slot = (e.target as HTMLElement).closest('.tb-slot');
  window.setTimeout(() => slot?.querySelector<HTMLElement>('.hl-pop button, .hl-pop input')?.focus(), 0);
}
function toolbarKeys(e: React.KeyboardEvent<HTMLDivElement>, editor: Editor) {
  const bar = e.currentTarget;
  const t = e.target as HTMLElement;
  if (t.tagName === 'INPUT' && e.key !== 'Escape') return; // "Start at" and other boxes type normally
  const pop = t.closest('.hl-pop');
  if (pop) {
    const btns = Array.from(pop.querySelectorAll<HTMLElement>('button:not([disabled]), input'));
    const i = btns.indexOf(t);
    const go = (j: number) => (e.preventDefault(), e.stopPropagation(), btns[(j + btns.length) % btns.length]?.focus());
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const tool = pop.closest('.tb-slot')?.querySelector<HTMLElement>('button');
      tool?.click();
      tool?.focus();
    }
    return;
  }
  const tools = toolbarTools(bar);
  const i = tools.indexOf(t);
  if (i < 0) return;
  const go = (j: number) => {
    e.preventDefault();
    const b = tools[Math.max(0, Math.min(tools.length - 1, j))];
    tools.forEach((x) => ((x.tabIndex = x === b ? 0 : -1), (x.dataset.tbStop = x === b ? '1' : '')));
    b.focus();
  };
  if (e.key === 'ArrowRight') go(i + 1 >= tools.length ? 0 : i + 1);
  else if (e.key === 'ArrowLeft') go(i - 1 < 0 ? tools.length - 1 : i - 1);
  else if (e.key === 'Home') go(0);
  else if (e.key === 'End') go(tools.length - 1);
  else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    editor.commands.focus();
  }
}

// What is copied is what was chosen: words from a table cell, a box or a picture's description, without the table, box or
// picture around them. Its first and last lines stay open, so words go into a sentence rather than onto lines of their own.
function copied(sel: Selection): Slice {
  if (!(sel instanceof TextSelection)) return new Slice(sel.content().content, 0, 0);
  const { $from, $to } = sel, doc = $from.doc;
  let d = $from.sharedDepth($to.pos);
  // As far out as it has to go to stand in a task by itself: rows need their table, list items their list.
  let content = Fragment.empty;
  for (; ; d--) {
    content = $from.node(d).slice($from.pos - $from.start(d), $to.pos - $from.start(d)).content;
    if ($from.node(d).inlineContent) {
      const line = Fragment.from($from.node(d).copy(content));
      content = doc.type.contentMatch.matchFragment(line) ? line : Fragment.from(doc.type.schema.nodes.paragraph.create(null, content));
      break;
    }
    if (!d || doc.type.contentMatch.matchFragment(content)) break;
  }
  const line = (n: PMNode | null) => (n?.isTextblock && !n.type.spec.isolating ? 1 : 0);
  return new Slice(content, line(content.firstChild), line(content.lastChild));
}

// Ctrl+Shift+V pastes the text as it is, brackets and all.
const textOnlyPaste = (view: EditorView) => { const input = (view as unknown as { input?: { shiftKey?: boolean; lastKeyCode?: number } }).input; return !!input?.shiftKey && input.lastKeyCode !== 45; };

export function TaskEditor({ row = false, upgradeOld = false, content, onChange, places = [], classmates = [], classId = '', lessonId = '', taskContext = '', taskTitle = '', lessonTitle = '', test, games, onNotebook, onFlashcards, placeholder, handles = true, compact = false, textOnly = false, asking = false, enterHint, label = 'Task', onTasks, onApi, paperKeys = false, predict }: { /** The teacher’s own words, with predictive typing (src/predict). null when nothing is predicted. */ predict?: () => Writer | null; /** A lesson task: its bar is the lesson's one row of tools, under the menus. */ row?: boolean; /** The lesson's menus use the open task's editor and its tools through this. */ onApi?: (api: TaskEditorApi | null) => void; /** A lesson task: Ctrl+Enter puts in a page break (paper). */ paperKeys?: boolean; /** A lesson opened for editing: older multiple-choice blocks become today's (oldChoice.ts). */ upgradeOld?: boolean; label?: string; enterHint?: 'send' | 'enter' | 'done'; /** One question by itself (the question window of Messages): its settings stay at the right, and the bar has only what a question needs. */ asking?: boolean; textOnly?: boolean; compact?: boolean; handles?: boolean; placeholder?: string; content: JSONContent; onChange: (c: JSONContent) => void; places?: LinkPlace[]; classmates?: { id: string; name: string }[]; classId?: string; lessonId?: string; taskContext?: string; taskTitle?: string; lessonTitle?: string; /** The word for the test or exam the task is in. */ test?: 'test' | 'exam'; games?: EditorClass['games']; onNotebook?: (word: string, sentence: string) => void; /** Make flashcards from the selection: its words, the selected part of the task and the paragraph it is in. */ onFlashcards?: (sel: { text: string; slice: JSONContent; block: JSONContent; near: number }) => void; /** Whole tasks pasted here (a # title and what is under it). True when the lesson takes them. */ onTasks?: (text: string, html: string) => boolean }) {
  // “Use your own AI” from the right-click menu: a lesson opens its own window; elsewhere it opens for this text.
  const [ownAi, setOwnAi] = useState(false);
  const [copyToast, setCopyToast] = useState('');
  const teacherRef = useRef(false);
  teacherRef.current = useAuth().profile?.role === 'teacher';
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const tasksRef = useRef(onTasks);
  tasksRef.current = onTasks;
  const predictRef = useRef(predict);
  predictRef.current = predict;

  const editor = useEditor({
    extensions: [
      Extension.create({name:'questionSpellingOverride',addGlobalAttributes(){return [{types:[...QUESTION_TYPES],attributes:{spellingOverride:{default:false,parseHTML:(el:HTMLElement)=>el.hasAttribute('data-spelling-override'),renderHTML:(attrs:Record<string,unknown>)=>attrs.spellingOverride?{'data-spelling-override':''}:{}}}}];}}),
      Extension.create({name:'questionNoCorrectAnswer',addGlobalAttributes(){return [{types:[...QUESTION_TYPES],attributes:{noCorrectAnswer:{default:false,parseHTML:(el:HTMLElement)=>el.hasAttribute('data-no-correct-answer'),renderHTML:(attrs:Record<string,unknown>)=>attrs.noCorrectAnswer?{'data-no-correct-answer':''}:{}}}}];}}),
      // Where its answer is said (src/lib/recordingPart.ts).
      Extension.create({ name: 'questionHeard', addGlobalAttributes: () => [{ types: [...QUESTION_TYPES], attributes: { heard: { default: null, parseHTML: (el: HTMLElement) => { try { return heardOf(JSON.parse(el.getAttribute('data-heard') ?? 'null')); } catch { return null; } }, renderHTML: (a: Record<string, unknown>) => (a.heard ? { 'data-heard': JSON.stringify(a.heard) } : {}) } } }] }),
      StarterKit.configure({ heading: { levels: [3] }, orderedList: false, listItem: false }),
      HeadingSigns,
      // A list item may start with a dialogue (1. A: … B: …) as well as a paragraph.
      ListItem.extend({ content: '(paragraph | dialogue) block*' }),
      OrderedList.extend({
        addAttributes() {
          return {
            ...this.parent?.(),
            listType: { default: '1', parseHTML: (el: HTMLElement) => el.getAttribute('type') || '1', renderHTML: (a: { listType: string }) => ({ type: a.listType }) },
          };
        },
      }),
      Underline,
      ...TABLE_NODES,
      Image,
      Picture,
      ...(classId.startsWith('chat:') ? [PictureWords] : []),
      jsonClip(Gap, 'span', 'data-gap'),
      jsonClip(Mcq, 'div', 'data-mcq'),
      jsonClip(Choice, 'span', 'data-choice'),
      jsonClip(DropGap, 'span', 'data-dropgap'),
      jsonClip(WordBank, 'div', 'data-wordbank'),
      jsonClip(Match, 'div', 'data-match'),
      jsonClip(Order, 'div', 'data-order'),
      jsonClip(Writing, 'div', 'data-writing'),
      jsonClip(PackNode, 'div', 'data-pq'),
      jsonClip(SurveyNode, 'div', 'data-survey'),
      jsonClip(AskSurveyNode, 'div', 'data-ask-survey'),
      jsonClip(FlashDeckNode, 'div', 'data-flash-deck'),
      jsonClip(MiniGameNode, 'div', 'data-mini-game'),
      BankLinkNode,
      ColumnBreak,
      TextBox,
      TextBoxPart,
      BoxLine,
      RandomPick,
      PickCard,
      ActivityCardAttributes,
      ElementRichWords,
      PairCardAttributes,
      jsonClip(CommunicativeActivity, 'div', 'data-communicative-activity').extend({renderHTML:({node})=>['div',{'data-communicative-activity':'','data-attrs':JSON.stringify(node.attrs)},0]}),
      Definition,
      Highlight,
      TextColor,
      IconNode,
      EmojiText,
      ...(predict ? [Predict.configure({ writer: () => (teacherRef.current ? predictRef.current?.() ?? null : null) })] : []),
      SymNode,
      BoardNode,
      DrawBoardNode,
      jsonClip(TimelineNode, 'div', 'data-timeline'),
      jsonClip(ChartNode, 'div', 'data-chart-figure'),
      jsonClip(MapNode, 'div', 'data-map-figure'),
      jsonClip(CalendarNode, 'div', 'data-calendar'),
      jsonClip(ClockNode, 'div', 'data-clock'),
      jsonClip(CueCardsNode, 'div', 'data-cue-cards'),
      jsonClip(MediaBriefNode, 'span', 'data-media-brief'),
      PicturePanelsNode,
      PicturePanelNode,
      DiagramNode,
      DiagramCell,
      DialogueNode,
      DialogueLine,
      Mention,
      MarkClicks,
      QuestionNumbering,
      ...(handles ? [TrailingLine] : []),
      RevealBox,
      SubTask,
      RemovedStoryboard,
      paperKeys ? PageBreak.extend({ addKeyboardShortcuts() { return { 'Mod-Enter': () => this.editor.chain().focus().insertContent([{ type: 'docPageBreak' }, { type: 'paragraph' }]).run() }; } }) : PageBreak,
      ...PDF_NODES,
      LinkCard,
      MediaBlock,
      InlineMedia,
      SpeakingBlock,
      PronunciationBlock,
      UploadBlock,
      CollabBlock,
      InvestigationNode,
      GameNode,
      GameBlock,
      Link.configure({ openOnClick: false, autolink: true, protocols: ['https'], HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' } }),
      Stress,
      ...LANG_MARKS,
      DictCut,
      TTNode,
      Ipa,
      LessonLink,
      ActivityRefNode,
      jsonClip(Reflect, 'div', 'data-reflect'),
      FreshIds,
      PasteAfter,
      AskHere,
      Placeholder.configure({ showOnlyCurrent: !asking, placeholder: greyWords(placeholder ?? (onPhone() ? 'Write the task. Tap + for a question, list or picture.' : 'Write the task. Type / for a question, list or picture.')) }),
    ],
    content: (handles ? withLastLine : (n: JSONContent) => n)(withPictures(dropSourceNumbers(upgradeOld ? upgradeOldChoices(content) : content))),
    onUpdate: ({ editor }) => changeRef.current(editor.getJSON()),
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': label, ...(enterHint ? { enterkeyhint: enterHint } : {}) },
      // Word and Outlook: real lists and paragraphs, without Office markup or empty lines.
      transformPastedHTML: cleanPastedHTML,
      // Paste or drop pictures straight into the task: they are uploaded to the class.
      handlePaste: (view, e) => {
        const plain = e.clipboardData?.getData('text/plain') ?? '';
        const html = e.clipboardData?.getData('text/html') ?? '';
        const clip = readClip(html);
        // A whole task, or several: the lesson puts them in.
        if (teacherRef.current && !clip && plain && !textOnlyPaste(view) && tasksRef.current?.(plain, html)) { e.preventDefault(); return true; }
        if (teacherRef.current && isOldScript(plain)) {
          e.preventDefault();
          void readOldScript(plain, SUITE_TYPES, classRef.current).then((content) => {
            content.forEach((item) => view.state.schema.nodeFromJSON(item).check());
            return pasteClip({ v: 1, space: '', content });
          }).catch((error) => void tell(`We couldn’t paste that here. ${saidOr(error, 'Try again.')}`));
          return true;
        }
        // Elements copied from a message or another task: with answers, pictures and sounds.
        if (clip) {
          e.preventDefault();
          void pasteClip(clip);
          return true;
        }
        // Text with elements in curly brackets, from an AI chat or from “Copy as text”.
        if (teacherRef.current && editorRef.current && !textOnlyPaste(view) && pastePlain(editorRef.current, plain, html, { space: classRef.current, message: classRef.current.startsWith('chat:') })) { e.preventDefault(); return true; }
        // Plain text from an email: as it came, then tidied as a step of its own, so one Undo brings back what was pasted.
        if (teacherRef.current && plain && !html && !e.clipboardData?.files.length && !(view as unknown as { input?: { shiftKey?: boolean } }).input?.shiftKey && !textOnlyPaste(view) && pasteMail(view, plain)) { e.preventDefault(); return true; }
        // Cells copied from a spreadsheet come with a picture of themselves: the table is what was meant.
        if (/<table[\s>]/i.test(html)) return false;
        const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (!files.length || !classRef.current) return false;
        pastePictures(files);
        return true;
      },
      handleDOMEvents: {
        copy: (view, e) => copyOut(view, e as ClipboardEvent, false),
        cut: (view, e) => copyOut(view, e as ClipboardEvent, true),
      },
      handleDrop: (view, e) => {
        const files = Array.from((e as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (!files.length || !classRef.current) return false;
        e.preventDefault();
        // Where they are let go, not where the cursor was.
        pastePictures(files, view.posAtCoords({ left: (e as DragEvent).clientX, top: (e as DragEvent).clientY })?.pos);
        return true;
      },
    },
  });
  useLook(editor);
  useSmoothTyping(editor);
  const classRef = useRef(classId);
  classRef.current = classId;
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;
  // Copy: the usual, plus the elements as JSON with where their media live.
  function copyOut(view: EditorView, e: ClipboardEvent, cut: boolean) {
    const sel = view.state.selection;
    if (sel.empty || !e.clipboardData) return false;
    const slice = copied(sel);
    const ed = editorRef.current;
    if (!ed) return false;
    const html = getHTMLFromFragment(slice.content, ed.schema);
    const json = (slice.content.toJSON() ?? []) as JSONContent[];
    // Elements are written so that they paste back; words alone are copied as they always were.
    const text = teacherRef.current && hasElement(json) ? asText(json, classRef.current) : slice.content.textBetween(0, slice.content.size, '\n', ' ');
    e.clipboardData.setData('text/html', clipHtml({ v: 1, space: classRef.current, content: json, open: [slice.openStart, slice.openEnd] }, html, text));
    e.clipboardData.setData('text/plain', text);
    e.preventDefault();
    if (cut) view.dispatch(view.state.tr.deleteSelection());
    return true;
  }
  async function pasteClip(clip: Clip) {
    const ed = editorRef.current;
    if (!ed) return;
    let content = clip.content;
    const to = classRef.current;
    if (to && clip.space && clip.space !== to) {
      try {
        const map = await carryMedia(clip.space, to, [content]);
        content = remap(content, map) as JSONContent[];
      } catch {
        void tell('We couldn’t copy the recording in this selection. Your task is as it was. Try again.');
        return;
      }
    }
    if (!clip.open || !(clip.open[0] || clip.open[1])) return void ed.chain().focus().insertContent(content.map(freshIds)).run();
    ed.chain().focus().command(({ tr, state }) => { tr.replaceSelection(new Slice(Fragment.fromJSON(state.schema, content.map(freshIds)), ...clip.open!)).scrollIntoView(); return true; }).run();
  }
  function pasteMail(view: EditorView, plain: string) {
    const blocks = tidyMail(plain), { bulletList, listItem, paragraph } = view.state.schema.nodes;
    if (!blocks || !bulletList || !listItem) return false;
    const from = view.state.selection.from;
    if (!view.pasteText(plain)) return false;
    const words = (t: string) => paragraph.create(null, view.state.schema.text(t));
    const nodes = blocks.map((b) => ('list' in b ? bulletList.create(null, b.list.map((t) => listItem.create(null, words(t)))) : words(b.text)));
    const open = (b: (typeof blocks)[number]) => ('list' in b ? 0 : 1), tr = closeHistory(view.state.tr);
    tr.replaceRange(from, view.state.selection.to, new Slice(Fragment.from(nodes), open(blocks[0]), open(blocks[blocks.length - 1])));
    view.dispatch(tr.scrollIntoView());
    return true;
  }
  const pastePictures = (files: File[], at?: number) => { if (editorRef.current) addPictureFiles(editorRef.current, classRef.current, files, { at }); };
  async function copyText() {
    const ed = editorRef.current;
    if (!ed) return;
    const content = ed.state.selection.empty ? (ed.getJSON().content ?? []) : (ed.state.selection.content().content.toJSON() as JSONContent[]);
    try {
      await navigator.clipboard.writeText(asText(content, classRef.current));
      setCopyToast('Copied as text.');
    } catch { void tell('Your browser didn’t let us copy. Allow clipboard access for this site and try again.'); }
  }
  useEffect(() => {
    if (!editor) return;
    const copy = () => { if (teacherRef.current && editor.isFocused) void copyText(); };
    window.addEventListener('ll:copy-as-text', copy);
    return () => window.removeEventListener('ll:copy-as-text', copy);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picOpen, setPicOpen] = useState(false);
  useQuickUnmount(editor);
  const [pdfOpen, setPdfOpen] = useState(false);
  // Only the box that asked opens the window: a chat and a lesson, or two chats, can be on the page together.
  useEffect(() => {
    const open = (e: Event) => (e as CustomEvent).detail === editorRef.current && setPdfOpen(true);
    window.addEventListener('ll:add-pdf', open);
    return () => window.removeEventListener('ll:add-pdf', open);
  }, []);
  // Sound or video, as with pictures and PDFs: choose it first, then the player goes in.
  const [mediaOpen, setMediaOpen] = useState<MediaTab | null>(null);
  // One made with AI (Make a listening, Make a song) can take a while: it goes where the cursor is when it is added.
  const mediaPlace = classId || `user:${auth.currentUser?.uid ?? ''}`, mediaInto = classId.startsWith('chat:') ? 'message' : 'task';
  const putMedia = (p: Picked) => {
    const editor = editorRef.current; // the one there is now: a listening can take minutes to make
    if (!editor || editor.isDestroyed) return;
    leaveSelection(editor);
    const media = newMedia();
    editor.chain().focus().insertContent([{ ...media, attrs: { ...media.attrs, media: p.mediaId, archiveId: p.archiveId, kind: p.kind, title: p.title, space: classId ? '' : `user:${auth.currentUser?.uid ?? ''}` } }, { type: 'paragraph' }]).run();
  };
  const make = useMaker({ classId: mediaPlace, lessonId, into: mediaInto, onPick: putMedia });
  useEffect(() => {
    const open = (event: Event) => {
      const asked = (event as CustomEvent<{ editor: Editor; tab: MediaTab }>).detail;
      if (!editor || asked.editor !== editor || !(classId || auth.currentUser)) return;
      event.preventDefault();
      setMediaOpen(asked.tab);
    };
    window.addEventListener(ADD_MEDIA, open);
    return () => window.removeEventListener(ADD_MEDIA, open);
  }, [editor, classId]);
  useEffect(() => {
    const open = (e: Event) => (e as CustomEvent).detail === editorRef.current && setPicOpen(true);
    window.addEventListener('ll:add-picture', open);
    return () => window.removeEventListener('ll:add-picture', open);
  }, []);

  const training = useTrainingClass(classId);
  // A custom predicate filters the supplied catalogue, so retain the standard commands too.
  const addHost: AddHost = classId.startsWith('chat:') ? 'message' : 'lesson';
  const [gallery, setGallery] = useState<null | { start?: AddGroupId; query?: string }>(null);
  // Something copied with “Copy to paste later”, or a link to it (things/paste.ts).
  const uid = auth.currentUser?.uid ?? '';
  usePasteThings(editor, () => (teacherRef.current && !textOnly && classId && uid ? { host: addHost, space: classId, uid, topOnly: (k) => TOP_ONLY.includes(k), task: lessonId ? { classId, itemId: lessonId } : undefined } : null));
  // “Question…” in a message's + menu opens the Add window at its questions.
  useEffect(() => {
    const open = (e: Event) => { const d = (e as CustomEvent<{ editor: Editor; start: AddGroupId }>).detail; if (d.editor === editorRef.current) setGallery({ start: d.start }); };
    window.addEventListener('ll:add-open', open);
    return () => window.removeEventListener('ll:add-open', open);
  }, []);
  useEffect(() => { if (gallery) slash.leave(); }, [gallery]); // eslint-disable-line react-hooks/exhaustive-deps
  const appOn = useAppOn(), offered = (c: Cmd) => (!classId.startsWith('chat:') || !/^(activity-|survey-file$)/.test(c.key)) && (!appOfCommand(c.key) || appOn(appOfCommand(c.key)));
  const slash = useSlash(editor, COMMANDS, textOnly, training, offered, (query) => setGallery({ query }), addHost);
  const toolPlace = useToolGate();
  const [moreOpen, setMoreOpen] = useMoreOpen(), [askMore, setAskMore] = useState(false);
  // A lesson task: its bar is the lesson's row of tools (src/editor/toolRow.ts).
  const rowHost = useToolRow();
  const inRow = row && !!rowHost;
  const rowNow = useRowField();
  const field = inRow ? rowNow : null;
  const boxRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!inRow || !editor) return;
    const box = boxRef.current;
    setRowOwner(box);
    // Back in the task's own text, the row acts on the task again.
    const mine = () => setRowField(null);
    editor.on('focus', mine);
    return () => {
      editor.off('focus', mine);
      if (rowOwner() === box) setRowOwner(null);
    };
  }, [inRow, editor]);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [defOpen, setDefOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [toolSheet, setToolSheet] = useState(''); // on a phone, what a tool of the toolbar opens
  const mention = useMentionMenu(editor, classmates, !classId.startsWith('chat:'));
  useMarkPanels(editor, setDefOpen, setLinkOpen);
  // Editor shortcuts: ⌘K link, Alt+↑/↓ move the current block (the same in shared documents).
  useEditorKeys(editor, () => {
    if (!editor || (editor.state.selection.empty && !editor.isActive('lessonLink') && !editor.isActive('link'))) return false;
    setLinkOpen(true);
    return true;
  });
  const classCtx = useMemo(() => ({ classmates, classId, lessonId, taskContext, taskTitle, lessonTitle, games, asking, test }), [classmates, classId, lessonId, taskContext, taskTitle, lessonTitle, games, asking, test]);

  // The lesson's menus reach this task's text and its toolbar's own windows (Add, link, definition, the tools' panels).
  const apiRef = useRef<TaskEditorApi | null>(null);
  apiRef.current = editor ? {
    editor,
    gallery: (start) => setGallery(start ? { start } : {}),
    add: (key) => { const c = COMMANDS.find((x) => x.key === key); if (!c) return; placeForBlock(editor, c); addAndShow(editor, c); },
    link: () => setLinkOpen(true),
    definition: () => { if (takeWord(editor)) setDefOpen(true); else showToast(NO_WORD); },
    tool: (label) => {
      if (onPhone() && ['Pronunciation', 'Grammar', 'Emoji'].includes(label)) return setToolSheet(label);
      const find = () => tbRef.current?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
      const hit = find();
      if (hit) return hit.click();
      // A tool kept behind the arrow: show the extra tools, then use it.
      setMoreOpen(() => true);
      window.setTimeout(() => find()?.click(), 30);
    },
  } : null;
  useEffect(() => {
    if (!onApi) return;
    onApi(apiRef.current && { ...apiRef.current, gallery: (s) => apiRef.current?.gallery(s), add: (k) => apiRef.current?.add(k), link: () => apiRef.current?.link(), definition: () => apiRef.current?.definition(), tool: (l) => apiRef.current?.tool(l) });
    return () => onApi(null);
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  // A narrow toolbar (in a chat): the tools that fit, and an arrow that opens the rest on new lines.
  const tbRef = useRef<HTMLDivElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsOver, setToolsOver] = useState(false);
  useEffect(() => {
    const el = tbRef.current;
    if (!compact || !el) return;
    const check = () => {
      const r = el.getBoundingClientRect();
      const kids = Array.from(el.children).filter((k) => !(k as HTMLElement).classList.contains('tb-more-tools')) as HTMLElement[];
      kids.forEach((k) => (k.style.visibility = ''));
      // A slot has no box of its own (display: contents): measure the tool in it.
      const box = (k: HTMLElement) => ((getComputedStyle(k).display === 'contents' ? k.firstElementChild : k) as HTMLElement | null)?.getBoundingClientRect();
      const rows = kids.map(box).filter((b): b is DOMRect => !!b && b.width > 0);
      // A tool is on a second row when it starts below the bottom of the first row's shortest thing
      // (a separator is shorter than a tool and sits lower, but is still on the first row).
      const firstBottom = rows.length ? Math.min(...rows.map((b) => b.bottom)) : r.bottom;
      const over = kids.filter((k) => {
        const b = box(k);
        return !!b && b.width > 0 && (b.right > r.right - 32 || b.top >= firstBottom);
      });
      setToolsOver(over.length > 0);
      // Closed: a tool that only partly fits is hidden, so the row ends cleanly at the arrow.
      if (!toolsOpen) over.forEach((k) => (k.style.visibility = 'hidden'));
    };
    // It measures first when the page has been laid out, and again whenever the row changes size.
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [compact, editor, toolsOpen]);
  // One Tab stop for the whole toolbar: the tool used last, or the first. It has to measure the tools, so it waits until
  // the page is still: a task opens, and words appear, before it.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const bar = tbRef.current;
      const tools = bar ? toolbarTools(bar) : [];
      const keep = tools.find((b) => b.tabIndex === 0 && b === document.activeElement) ?? tools.find((b) => b.dataset.tbStop === '1') ?? tools[0];
      tools.forEach((b) => {
        b.tabIndex = b === keep ? 0 : -1;
        b.dataset.tbStop = b === keep ? '1' : '';
      });
    }, 150);
    return () => window.clearTimeout(t);
  });
  if (!editor) return null;
  // In a lesson the bar is the lesson's one row of tools. While an element's own text or the
  // instruction has the cursor, the row acts on it (src/editor/toolRow.ts).
  const ed = field?.editor ?? editor;
  const fieldDefinition = field ? field.definition : undefined;
  const fieldLink = field ? field.link : undefined;
  const allTools = formatTools(ed, {
    field: !!field,
    textOnly,
    fieldTools: field?.tools,
    definition: field ? fieldDefinition : () => {
      if (takeWord(editor)) setDefOpen(true); else showToast(NO_WORD);
    },
    link: field ? fieldLink : () => setLinkOpen(true),
    add: { open: !!gallery, run: () => setGallery({}) },
  });
  const tools = asking ? askTools(allTools, editor, teacherRef.current) : allTools;
  const toolbar = (
    <div ref={tbRef} className={'toolbar' + (compact ? ' tb-compact' + (toolsOpen ? ' open' : '') : '') + (field ? ' tb-field' : '')} role="toolbar" aria-label="Formatting" aria-orientation="horizontal" onKeyDown={(e) => toolbarKeys(e, ed)} onClickCapture={(e) => toolbarClick(e)} onFocus={(e) => toolbarFocus(e)}>
      <ToolSlots tools={tools} place={asking ? (k) => (toolPlace(k) === 'hide' ? 'hide' : ASK_FIRST.includes(k) ? 'show' : 'more') : toolPlace} moreOpen={asking ? askMore : moreOpen} setMoreOpen={asking ? setAskMore : setMoreOpen} />
      {compact && (toolsOver || toolsOpen) && (
        <button type="button" className={'tb-more-tools' + (toolsOpen ? ' on' : '')} onMouseDown={(e) => e.preventDefault()} onClick={() => setToolsOpen((v) => !v)} aria-expanded={toolsOpen} aria-label={toolsOpen ? 'Fewer tools' : 'All the tools'} data-tip={toolsOpen ? 'Fewer tools' : 'All the tools'}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
    </div>
  );

  return (
    <EditorClassContext.Provider value={classCtx}>
    <div ref={boxRef} className={'task-editor' + (handles ? ' with-handles' : '')}>
      {inRow && rowHost ? createPortal(toolbar, rowHost) : toolbar}
      {picOpen && editor && <PictureDialog editor={editor} classId={classId} onClose={() => setPicOpen(false)} />}
      {pdfOpen && editor && <PdfPick classId={classId} onClose={() => setPdfOpen(false)} onPick={(n) => (setPdfOpen(false), leaveSelection(editor), editor.chain().focus().insertContent([n, { type: 'paragraph' }]).run())} />}
      {mediaOpen && editor && <MediaDialog classId={mediaPlace} tab={mediaOpen} into={mediaInto} onClose={() => setMediaOpen(null)} onPick={(p) => { setMediaOpen(null); putMedia(p); }} onMake={make} />}
      {gallery && (
        <InsertGallery
          commands={COMMANDS.filter(offered).filter((c) => training || !c.key.startsWith('tt-'))}
          host={addHost}
          start={gallery.start}
          query={gallery.query}
          where={addHost === 'message' ? 'The answer is added at your cursor.' : taskTitle ? `The new item is added at your cursor, in “${taskTitle}”.` : 'The answer is added at your cursor.'}
          goto={addHost === 'lesson' ? lessonGoTo(editor, () => setGallery(null), () => setDefOpen(true)) : []}
          suggest={addPlaceSuggest(editor, (k) => COMMANDS.some((c) => c.key === k))}
          blocked={(k) => blockedHere(editor, k)}
          own={teacherRef.current && classId && addHost === 'lesson' ? { space: classId, place: (game) => {
            setGallery(null);
            const c = { ...miniCmd(MINI_GAMES.find((g) => g.k === game.game)!), run: (e: Editor) => runAdd(e, 'mini-' + game.game, (x) => addChosen(x, newMiniGame(game.game, game))) };
            window.setTimeout(() => { if (editor.isDestroyed) return; placeForBlock(editor, c); addAndShow(editor, c); }, 0);
          } } : undefined}
          onClose={() => setGallery(null)}
          onPick={(key) => {
            setGallery(null);
            const c = COMMANDS.find((x) => x.key === key);
            if (c)
              window.setTimeout(() => {
                placeForBlock(editor, c);
                addAndShow(editor, c);
              }, 0);
          }}
        />
      )}
      <div className="editor-host" ref={setHost}>
        <EditorContent editor={editor} className="doc" />
        <TableInsert editor={editor} host={host} />
        {handles && <BlockHandles editor={editor} host={host} space={classId} elements={hasElementBar} />}
        {/* A training note has no pane, but its elements have the same bar and settings. Messages and plain fields hold only text and questions. */}
        {(handles || asking || (!textOnly && !classId.startsWith('chat:'))) && <ElementBar editor={editor} host={host} space={classId} hold={asking} />}
        {handles && <TableHandles editor={editor} host={host} />}
        <DefinitionPop editor={editor} open={defOpen} onClose={() => setDefOpen(false)} />
        <MentionMenu menu={mention} />
        {toolSheet === 'Pronunciation' && <ProsodyTool editor={editor} sheet={() => setToolSheet('')} />}
        {toolSheet === 'Grammar' && <SymbolTool editor={editor} sheet={() => setToolSheet('')} />}
        {toolSheet === 'Emoji' && <ToolSheet editor={editor} title="Emoji" className="emoji-sheet" onClose={() => setToolSheet('')}><EmojiPicker onPick={(emoji) => { insertEmoji(editor, emoji); setToolSheet(''); }} /></ToolSheet>}
        <LinkPop editor={editor} open={linkOpen} onClose={() => setLinkOpen(false)} places={places} />
        <EditorContextMenu
          editor={editor}
          host={host}
          onDefinition={() => setDefOpen(true)}
          onLink={() => setLinkOpen(true)}
          extra={teacherRef.current ? [
            ...(!textOnly ? [{ label: 'Add…', icon: 'plus', run: () => { setDefOpen(false); setLinkOpen(false); setGallery({}); }, more: true }] : []),
            { label: 'Copy as text', icon: 'copyall', hint: keyHint(keyFor('copy-suite-script')), run: () => void copyText(), more: true },
            ...(!classId.startsWith('chat:') ? [{ label: 'Use your own AI…', icon: 'ai', run: () => { setDefOpen(false); setLinkOpen(false); if (window.dispatchEvent(new CustomEvent('ll:own-ai', { cancelable: true }))) setOwnAi(true); }, more: true }] : []),
          ] : []}
          actions={{
            gap: () => questionFromWords(editor, 'gap'),
            drop: () => questionFromWords(editor, 'drop'),
            choice: () => questionFromWords(editor, 'dropdown'),
            stress: () => questionFromWords(editor, 'stress'),
            ipa: () => {
              let last: Accent | undefined;
              editor.state.doc.descendants((n) => {
                if (n.type.name === 'ipa') last = n.attrs.accent;
              });
              editor.chain().focus().insertContent([{ type: 'text', text: ' ' }, newIpa(last ?? 'RP')]).run();
            },
            notebook: onNotebook,
            flashcards: onFlashcards ? (t) => {
              const sel = editor.state.selection;
              onFlashcards({ text: t, slice: { type: 'doc', content: (sel.content().content.toJSON() as JSONContent[] | null) ?? [] }, block: sel.$from.parent.toJSON() as JSONContent, near: editor.state.doc.textBetween(sel.$from.start(), sel.from, ' ').length });
            } : undefined,
          }}
        />
        {!editor.view.dom.closest('.text-only') && <SlashMenu editor={editor} slash={slash} />}
      </div>
      {copyToast && <Toast message={copyToast} onDismiss={() => setCopyToast('')} />}
      {ownAi && <OwnAiWindow
        options={[{ send: 'text', label: 'This text', detail: taskTitle || 'What you’re writing now' }, { send: 'nothing', label: 'Nothing', detail: 'For new text' }]}
        load={async () => asText(editor.getJSON().content ?? [], classRef.current)}
        onUse={(answer, send) => pasteAnswer(editor, answer.text, { space: classRef.current, types: SUITE_TYPES, replace: send === 'text' })}
        onClose={() => setOwnAi(false)}
      />}
    </div>
    </EditorClassContext.Provider>
  );
}

type Slash = ReturnType<typeof useSlash>;
// The "/" menu: arrows to move, Enter to choose, Esc to close.
export function SlashMenu({ editor, slash, groups }: { editor: Editor; slash: Slash; groups?: { k: Cmd['group']; label: string }[] }) {
  // The mouse only takes over when it really moves, not when the list scrolls under a still pointer.
  const mouse = useRef(false);
  useEffect(() => {
    if (!slash.state) return;
    const n = slash.items.length;
    const onKey = (e: KeyboardEvent) => {
      if (!slash.state || composing(e)) return;
      const go = (i: number) => (e.preventDefault(), e.stopPropagation(), (mouse.current = false), slash.setIndex(((i % n) + n) % n));
      if (e.key === 'ArrowDown') go(slash.index + 1);
      else if (e.key === 'ArrowUp') go(slash.index - 1);
      else if (e.key === 'PageDown') go(Math.min(n - 1, slash.index + 6));
      else if (e.key === 'PageUp') go(Math.max(0, slash.index - 6));
      else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        slash.choose(slash.items[slash.index]);
      } else if (e.key === 'Escape') {
        // Only the menu closes, not the window the editor is in.
        e.preventDefault();
        e.stopPropagation();
        slash.close();
      }
    };
    const dom = editor.view.dom;
    dom.addEventListener('keydown', onKey, true);
    return () => dom.removeEventListener('keydown', onKey, true);
  }, [editor, slash]);
  // Screen readers: the editor points at the highlighted choice.
  useEffect(() => {
    const dom = editor.view.dom;
    if (!slash.state) {
      if (dom.getAttribute('aria-activedescendant')?.startsWith('slash-')) dom.removeAttribute('aria-activedescendant');
      return;
    }
    dom.setAttribute('aria-activedescendant', 'slash-o-' + slash.index);
  }, [editor, slash.state, slash.index]);

  const slashRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    slashRef.current?.querySelector('.slash-item.on')?.scrollIntoView({ block: 'nearest' });
  }, [slash.index, slash.state]);
  useHeldHeight(slashRef, slash.state && slash.state.from + 1);

  if (!slash.state) return null;
  return createPortal(
          <div ref={slashRef} id="slash-list" className={'slash slash-float' + (window.innerHeight - slash.state.top < 320 && slash.state.above > 320 ? ' up' : '')} role="listbox" aria-label="Insert" onMouseMove={() => (mouse.current = true)} style={window.innerHeight - slash.state.top < 320 && slash.state.above > 320 ? { bottom: Math.max(8, window.innerHeight - slash.state.above + 6), left: Math.max(8, Math.min(slash.state.left - 8, window.innerWidth - 368)) } : { top: Math.max(8, Math.min(slash.state.top + 6, window.innerHeight - Math.min(380, window.innerHeight / 2) - 8)), left: Math.max(8, Math.min(slash.state.left - 8, window.innerWidth - 368)) }}>
            {(slash.items.some((c) => c.key === '__more') ? (['Top', 'More'] as const) : (groups ? groups.map((x) => x.k) : (['Questions', 'Text', 'Blocks'] as const))).map((g) => {
              const list = g === 'Top' ? slash.items.filter((c) => c.key !== '__more') : slash.items.filter((c) => c.group === g);
              if (!list.length) return null;
              return (
                <div key={g}>
                  {g !== 'More' && <span className="slash-group">{groups?.find((x) => x.k === g)?.label ?? (g === 'Blocks' ? 'Lesson boxes' : g === 'Top' ? (slash.state?.query.trim() ? 'Matches' : 'Start here') : g)}</span>}
                  {list.map((c) => {
                    const i = slash.items.indexOf(c);
                    return (
                      <div
                        key={c.key}
                        id={'slash-o-' + i}
                        data-tip={c.hint}
                        role="option"
                        aria-selected={i === slash.index}
                        className={'slash-item' + (i === slash.index ? ' on' : '') + (c.key === '__more' ? ' slash-more' : '')}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          slash.choose(c);
                        }}
                        onMouseMove={() => mouse.current && i !== slash.index && slash.setIndex(i)}
                      >
                        <AddIcon of={c.key} />
                        <strong>{c.label}</strong>
                        <span className="slash-hint">{c.hint}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>,
          document.body,
        );
}
