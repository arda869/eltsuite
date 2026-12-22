import { changeWithUndo } from '../editor/rowKeys';
import { wokeCardField } from './CardEditor';
import { markStep } from '../start/steps';
import {savePrivateActivityPicture,copyPrivateActivityPicture} from './privatePictures';
import { NSelect } from '../components/Select';
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection } from '@tiptap/pm/state';
import { Grip } from '../editor/nodes';
import { Chevron } from '../components/Chevron';
import { newId } from '../lib/tasks';
import { PictureField, preparePicture, useImageSrc } from '../editor/PackNode';
import { useEditorClass } from '../editor/context';
import { ResponseSettings } from './ResponseSettings';
import { ActivityStage } from './ActivityStage';
import { moveChild } from './moveChild';
import { ActivityPaperPreview } from './PaperPreview';
import { ItemGrid, gridColumns, richColumns, type GridChange } from './ItemGrid';
import { ItemCards } from './ItemCards';
import { mainWords, ownTitle } from './richFields';
import { ACTIVITY_LABELS, VERSIONED_KINDS, OFFERED_KINDS, RETIRED_KINDS, RETIRED_NOTE, versionLetter, BOARD_RULE, BOARD_SQUARES, boardSquares, boardMoverOf, configFromNode, isBlankMaze, plainText, sameActivityPictureFrame, validateActivity, type ActivityKind, type ActivitySettings, type ActivityItem, ACTIVITY_COLOURS, boardStyleOf } from './model';
import { withExample } from './examples';
import { MazeMaker, mazeDraftOf, mazeSummary, type MazeDraft } from './MazeMaker';
import { MazePicture } from './MazeBoard';
import { mazeSettingsOf } from './maze';
import { configForLearner, initialActivity, stateForLearner, transition, withRoll, type ActivityAction } from './state';
import type { JSONContent } from '@tiptap/react';
import { mergeHubIdea, ownItems, useHubIdeas, type HubIdea } from './hubIdeas';
import { HubIdeasButton, HubIdeasDrawer } from './HubIdeas';
import { recordResourceMetric } from '../resourceHub/usageMetrics';
import { SummaryBody, SummaryHeader } from './ActivitySummary';
import { hasItemWords, isSummaryKind, itemNoun, readyLine } from './summary';
import { PAIR_KINDS, isPairKind } from './pairModel';
import { PAIR_DEFAULTS, PairActivitySettings, PairItemSettings, pairNewActivity } from './PairActivitySettings';
import { deleteWithUndo } from '../editor/deleteWithUndo';
import { BAR_EDITORS } from '../editor/elementKinds';
import { BOARD_SHAPES, resizeBoardAt } from './BoardPanel';
import { DOMINO_PLAYS, savedSettings, wayOfSettings } from './way';
import { useActivityHalf, useTaskInteraction } from './wayContext';
import { DOMINO_PLAY_NAME, DOMINO_PLAY_WHAT, TEAMS_LABEL } from './wayWords';
import { BoardTyping } from './BoardTyping';

export const ActivityCardAttributes = Extension.create({
  name: 'activityCardAttributes',
  addGlobalAttributes() {
    return [{ types: ['pickCard'], attributes: {
      activityItemId: { default: null }, match: { default: '' }, call: { default: '' }, useful: { default: '' }, taboo: { default: [] },
      picture: { default: null }, matchPicture: { default: null }, cardType: { default: 'character' }, special: { default: null }, move: { default: 2 }, rich: { default: null },
      question: { default: '' }, followUp: { default: '' }, options: { default: [] }, fieldKind: { default: 'short' }, accepted: { default: [] }, required: { default: true }, fullWidth: { default: false },
    } }];
  },
});
// Kinds with extra settings on each card. Text and pictures go in the cards themselves (type / for a picture).
// Bingo's calls are in the grid, so it has nothing more for each card.
const PER_ITEM: ActivityKind[] = ['board', 'dominoes', 'memory', 'cue', 'taboo', 'survey', 'findSomeone', 'formFill', ...PAIR_KINDS];
const defaults: Record<ActivityKind, string> = {
  board: 'Take turns. Roll the die or flip the coin, then answer the question on your square.', bingo: 'Listen to the calls. Mark the matching squares on your card.',
  dominoes: 'Put the tiles in a chain. Match each word to its meaning.', memory: 'Take turns. Turn over two cards and find a pair.',
  strips: 'Put the story in the correct order.', cue: 'Read your card. Keep your information hidden and talk to your partner.',
  survey: 'Ask your classmates. Record their answers and describe the results.', findSomeone: 'Ask your classmates. Add a name for each yes answer.',
  ranking: 'Discuss the items. Agree an order with your group.', opinion: 'Choose a place on the line. Be ready to give a reason.',
  spot: 'Keep your picture hidden. Describe it to your partner and find the differences.', taboo: 'Describe the word. Do not say any of the words underneath.',
  speaking: 'Talk about the prompt. Your partner listens and asks a question.',
  languageMaze: 'Find a path from Start to Finish through the correct language.', logicGrid: 'Read the clues. Mark the grid to work out the matches.', formFill: 'Complete the form with the information requested.',
  guessChart: 'Write your answers in the shapes. Then swap charts with your partner and guess what their answers are about.',
  ...PAIR_DEFAULTS,
  passWrite: 'Read the last line. Write the next one, then pass the story on.', tiles: 'Move and turn the tiles until every touching edge makes a pair.',
  snap: 'Watch the cards turn over. When two cards match, be the first to tap Snap.', counters: 'Choose a counter and a space. Use the language on the space. Your group decides if the counter moves.',
};
// A new board starts filled, so teachers see a game they can play and type over its squares.
const BOARD_EXAMPLE: [string, Record<string, unknown>?][] = [
  ['Your favourite food'], ['Something you did last weekend'], ['A place you’d like to visit'], ['Your best friend', { special: 'back', move: 2 }],
  ['A film you liked'], ['Your morning routine'], ['Something you can’t do yet', { special: 'miss' }], ['A good day you remember'],
  ['Your dream job'], ['Something new you’d like to learn', { special: 'again' }],
];
function boardExample(ids: string[]): JSONContent[] {
  const square = (n: number, title: string, more: Record<string, unknown> = {}): JSONContent => ({ type: 'pickCard', attrs: { title, activityItemId: ids[n], ...more }, content: [title && !more.special?.toString().match(/start|finish/) ? { type: 'paragraph', content: [{ type: 'text', text: title }] } : { type: 'paragraph' }] });
  return [square(0, 'Start', { special: 'start' }), ...BOARD_EXAMPLE.map(([t, more], n) => square(n + 1, t, more)), square(ids.length - 1, 'Finish', { special: 'finish' })];
}
export function newCommunicativeActivity(kind: ActivityKind) {
  const count = kind === 'snap' ? 4 : kind === 'counters' ? 12 : kind === 'tiles' ? 12 : kind === 'passWrite' ? 1 : kind === 'languageMaze' ? 1 : kind === 'formFill' ? 4 : kind === 'spot' ? 2 : kind === 'board' ? 12 : kind === 'bingo' ? 18 : kind === 'findSomeone' || kind === 'guessChart' ? 6 : kind === 'ranking' ? 4 : ['opinion', 'speaking', 'cue'].includes(kind) ? 1 : 3;
  // No ready-made instruction: teachers write their own. The suggestion shows as a placeholder.
  const ids = Array.from({ length: count }, () => newId());
  return withExample(kind, pairNewActivity(kind, { type: 'communicativeActivity', attrs: { id: newId(), kind, instruction: '', settings: { ...(kind === 'formFill' ? { formColumns: 2 } : {}), ...(kind === 'passWrite' ? { passLines: 6 } : {}), ...(kind === 'tiles' ? { tileRows: 3, tileCols: 3 } : {}), ...(kind === 'snap' ? { snapPenalty: 'card' } : {}), ...(kind === 'counters' ? { counterCols: 4, counterLinks: 'touching', counterOccupied: 'block', counterWin: 'finish', counterCount: 1, counterAccept: 'most' } : {}), gridSize: 4, boardStyle: 'snake', seconds: 60, scoring: true, showNames: true, showCalls: false, nameOnce: false, layout: 'list', noCorrectAnswer: ['ranking', 'opinion', 'cue', 'survey', 'findSomeone', 'speaking', 'passWrite'].includes(kind) } }, content: (kind as string) === 'board' ? boardExample(ids) : Array.from({ length: count }, (_, n) => ({ type: 'pickCard', attrs: { title: (kind === 'board' || kind === 'counters') && n === 0 ? 'Start' : (kind === 'board' || kind === 'counters') && n === count - 1 ? 'Finish' : '', activityItemId: ids[n], ...((kind === 'board' || kind === 'counters') && (n === 0 || n === count - 1) ? { special: n === 0 ? 'start' : 'finish' } : {}) }, content: [{ type: 'paragraph' }] })) }));
}

// A black-and-white version of a card's picture, used when the cards print in black and white.
function ActivityBwPicture({ bw, onChange }: { bw: string; onChange: (bw: string) => void }) {
  const { classId } = useEditorClass();
  const [state, setState] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const add = async (file?: File) => {
    if (!file) return;
    setState('Uploading…');
    try { onChange(await savePrivateActivityPicture(classId, await preparePicture(file))); setState(''); }
    catch { setState('We couldn’t add that picture. Try again. The colour picture is still here.'); }
  };
  return <span className="ca-bw-row"><span>Black-and-white print</span>{bw ? <><span className="hint">Added. Used when you print in black and white.</span><button type="button" className="btn small-btn" onClick={() => input.current?.click()}>Change</button><button type="button" className="btn link small" onClick={() => onChange('')}>Remove</button></> : <button type="button" className="btn small-btn" disabled={state === 'Uploading…'} onClick={() => input.current?.click()}>Add a black-and-white version</button>}{state && <span className={state.endsWith('…') ? 'hint' : 'error small'} role="status">{state}</span>}<input ref={input} type="file" accept="image/*" hidden onChange={e => (void add(e.target.files?.[0]), (e.target.value = ''))} /></span>;
}

function ActivityPicturePicker({item, onChange}: {item: ActivityItem; onChange: (picture: ActivityItem['picture']) => void}) {
  const {classId} = useEditorClass();
  const [uploading, setUploading] = useState(false), [error, setError] = useState('');
  const src = useImageSrc(classId, item.picture?.src ?? '');
  const position = (item.picture?.position ?? '50% 50%').split(' ').map(v => Number.parseFloat(v));
  const upload = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    if (!classId) {setError('Save the lesson in a class before adding a picture.');return;}
    setUploading(true);setError('');
    try {onChange({src:await savePrivateActivityPicture(classId,await preparePicture(file)),alt:item.picture?.alt ?? '',fit:'cover'});} catch {setError('We couldn’t add the picture. Try again.');} finally {setUploading(false);}
  };
  return <div className="ca-picture-field" tabIndex={0} aria-label={`Picture for ${item.title || 'this item'}`} onDragOver={e => {if (e.dataTransfer.types.includes('Files'))e.preventDefault();}} onDrop={e => {const file=Array.from(e.dataTransfer.files).find(f=>f.type.startsWith('image/'));if(file){e.preventDefault();e.stopPropagation();void upload(file);}}} onPaste={e => {const file=Array.from(e.clipboardData.files).find(f=>f.type.startsWith('image/'));if(file){e.preventDefault();e.stopPropagation();void upload(file);}}}>
    <PictureField savePicture={async file=>savePrivateActivityPicture(classId,await preparePicture(file))} pickPicture={item=>copyPrivateActivityPicture(classId,item)} value={item.picture?.src ?? ''} onChange={value=>onChange(value?{...item.picture,src:value,alt:item.picture?.alt ?? ''}:undefined)} />
    <p className="hint">{uploading?'Adding your picture…':'Upload, paste or drop a picture here.'}</p>{error&&<p role="alert" className="ca-error">{error}</p>}
    {src&&<><div className="ca-crop-preview"><img src={src} alt={item.picture?.alt ?? ''} style={{objectFit:item.picture?.fit ?? 'cover',objectPosition:item.picture?.position ?? '50% 50%'}} /></div>{item.picture?.fit !== 'contain'&&<div className="ca-crop-controls">{['Horizontal framing','Vertical framing'].map((label,n)=><label key={label}>{label}<input type="range" min="0" max="100" aria-label={label} value={position[n] ?? 50} onChange={e=>{const next=[...position];next[n]=Number(e.target.value);onChange({...item.picture!,position:next.map(v=>v+'%').join(' ')});}} /></label>)}</div>}</>}
  </div>;
}

/** What one item is called: “square 6”, “card 2”. */
const itemNounOne = (kind: ActivityKind) => kind === 'board' ? 'square' : kind === 'counters' ? 'space' : kind === 'findSomeone' ? 'prompt' : kind === 'survey' || kind === 'compareAccounts' ? 'question' : kind === 'strips' ? 'strip' : kind === 'speaking' ? 'prompt' : kind === 'languageMaze' ? 'square' : kind === 'logicGrid' ? 'clue' : kind === 'formFill' ? 'field' : kind === 'opinion' || kind === 'sealedBids' ? 'sentence' : kind === 'ranking' ? 'item' : 'card';
const GRID_ICON = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>;
const ROWS_ICON = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>;
/** Cards or Table: two views of the same items. */
export function ViewSwitch({ view, onView }: { view: 'cards' | 'table'; onView: (v: 'cards' | 'table') => void }) {
  return <span className="seg small-seg ca-view-switch" role="radiogroup" aria-label="Show the items as">{([['cards', 'Cards', GRID_ICON], ['table', 'Table', ROWS_ICON]] as const).map(([k, label, icon]) => <button key={k} type="button" role="radio" aria-checked={view === k} className={view === k ? 'on' : ''} onClick={() => onView(k)}>{icon}{label}</button>)}</span>;
}

function ActivityEditorView({ node, editor, getPos, updateAttributes, deleteNode }: NodeViewProps) {
  useEffect(() => { if (editor.isEditable) markStep('activity'); }, [editor]);
  // The way the task is done (Teach live → Interaction) decides who plays; the activity only follows it.
  const c = configFromNode(node.toJSON(), useTaskInteraction());
  const way = wayOfSettings(c.kind, c.settings);
  const [preview, setPreview] = useState(false);
  const [onPaper, setOnPaper] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Clicked away, the activity looks as it will when you teach it; click it to edit again.
  // Find someone who, surveys and cue cards keep their words in each card's title, so they rest once any item has some (tracker 4.07).
  const summary = isSummaryKind(c.kind);
  const [active, setActive] = useState(() => EDIT_NOW.has(c.id) || (summary ? !hasItemWords(c) : !node.textContent.trim()));
  // It stays open until the teacher leaves it, even if the page draws the lesson again.
  useEffect(() => { if (!active) EDIT_NOW.delete(c.id); }, [active, c.id]);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active) return;
    // A resting card field turns into its editor on mousedown and marks the press (`wokeCardField`): its words are gone by now, but it is not a click away.
    // The press that added it (a row of the “/” menu) isn't a click away either: it began before this was listening.
    const since = performance.now();
    const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (e.timeStamp >= since && wrap.current && !wokeCardField(e) && !wrap.current.contains(t) && !t.closest('.ca-preview-back, .hub-ideas-back, .sel-list, .ctx-menu, [role=menu], .scrim, .dialog, .wn-back, .undo-toast-wrap, .el-win, .el-rail, .el-strip')) setActive(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [active]);
  // Make a maze: open at once for a maze just added from the menu.
  const [making, setMaking] = useState<MazeDraft | null>(() => c.kind === 'languageMaze' && MAKE_MAZE_NOW.has(c.id) ? mazeDraftOf(c) : null);
  useEffect(() => { MAKE_MAZE_NOW.delete(c.id); }, [c.id]);
  const blankMaze = isBlankMaze(c), mazeOwnsItems = c.kind === 'languageMaze' && (!!c.settings.maze || blankMaze);
  const [differencePosition, setDifferencePosition] = useState({x:50,y:50});
  const [error, setError] = useState('');
  // The items as cards or as a table: two views of the same items, with the same card editor.
  const [view, setView] = useState<'cards' | 'table'>(() => { try { return localStorage.getItem('ca.itemView') === 'cards' ? 'cards' : 'table'; } catch { return 'table'; } });
  const showView = (v: 'cards' | 'table') => { setView(v); try { localStorage.setItem('ca.itemView', v); } catch { /* fine */ } };
  const showCards = view === 'cards';
  const [previewState, setPreviewState] = useState<ReturnType<typeof initialActivity> | null>(null);
  const [previewRole, setPreviewRole] = useState('teacher');
  const { classId, lessonId } = useEditorClass();
  // Ideas from the Resource Hub (tracker 4.03): Hub activities of the same kind, used or adapted in place.
  const ideas = useHubIdeas(c.kind, editor.isEditable);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [used, setUsed] = useState<{ text: string; before: JSONContent; after: string } | null>(null);
  const [ideaError, setIdeaError] = useState('');
  const ideasButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!active) { setUsed(null); setIdeaError(''); } }, [active]);
  // Undo is offered only while the activity is as the idea left it: after another edit it would take that edit too.
  const nowJson = used ? JSON.stringify(node.toJSON()) : '';
  useEffect(() => { if (used && nowJson !== used.after && nowJson !== JSON.stringify(used.before)) setUsed(null); }, [nowJson]); // eslint-disable-line react-hooks/exhaustive-deps
  const spotPictureB = c.settings.versions?.[1]?.picture;
  const pictureB = useImageSrc(classId, spotPictureB?.src ?? '');
  const spotPictureA = c.kind === 'spot' ? c.items[0]?.picture : undefined;
  const pictureA = useImageSrc(classId, spotPictureA?.src ?? '');
  const people = [{ id: 'preview-a', name: 'Learner A' }, { id: 'preview-b', name: 'Learner B' }];
  const half = useActivityHalf();
  const settings = (patch: Partial<ActivitySettings>) => { updateAttributes({ settings: savedSettings({ ...c.settings, ...patch }, { ...node.attrs.settings, ...patch }) }); setPreview(false); };
  const cardAt = (n: number) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return null;
    let at: number | null = null; node.forEach((_child, offset, i) => { if (i === n) at = pos + 1 + offset; }); return at;
  };
  const itemAttrs = (n: number, patch: Record<string, unknown>) => {
    const at = cardAt(n); if (at === null) return;
    const frameChanged = c.kind === 'spot' && n < 2 && 'picture' in patch && !sameActivityPictureFrame(patch.picture as ActivityItem['picture'], c.items[n].picture);
    editor.commands.command(({ tr }) => {
      tr.setNodeMarkup(at, undefined, { ...node.child(n).attrs, ...patch });
      if (frameChanged) {
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        const changed = typeof pos === 'number' ? tr.doc.nodeAt(pos) : null;
        if (changed && typeof pos === 'number') tr.setNodeMarkup(pos, undefined, { ...changed.attrs, settings: savedSettings({ ...configFromNode(changed.toJSON()).settings, differences: [] }, changed.attrs.settings) });
      }
      return true;
    }); setPreview(false);
  };
  const add = (items = [{ title: '' }]) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    editor.chain().focus().insertContentAt(pos + node.nodeSize - 1, items.map(i => ({ type: 'pickCard', attrs: { ...i, activityItemId: newId() }, content: [{ type: 'paragraph' }] }))).run();
    setPreview(false);
  };
  const resizeBoard = (count: number) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    const wrong = resizeBoardAt(editor, pos, node, count);
    setError(wrong); if (!wrong) { editor.commands.focus(); setPreview(false); }
  };
  // The item grid writes straight into the cards: new cards first (at the end, or before Finish on a board),
  // then each changed cell. Everything is one step, so one undo takes it back.
  const applyGrid = (changes: GridChange[], add: number) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    editor.commands.command(({ tr, state }) => {
      const { pickCard, paragraph } = state.schema.nodes;
      const here = () => tr.doc.nodeAt(pos);
      const childAt = (n: number) => { const parent = here(); if (!parent || n >= parent.childCount) return null; let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; return { at, node: parent.child(n) }; };
      if (add > 0) {
        const parent = here(); if (!parent) return false;
        const index = c.kind === 'board' ? Math.max(0, parent.childCount - 1) : parent.childCount;
        const at = index < parent.childCount ? childAt(index)!.at : pos + parent.nodeSize - 1;
        tr.insert(at, Array.from({ length: add }, () => pickCard.create({ activityItemId: newId(), title: '' }, paragraph.create())));
      }
      // A card's words go in place of the words it had; a picture or question it holds from before stays.
      const ownName = ownTitle(c.kind) || c.kind === 'caseConference';
      const para = (v: string): JSONContent => v ? { type: 'paragraph', content: [{ type: 'text', text: v }] } : { type: 'paragraph' };
      const hasWords = (n: PMNode) => !!mainWords({ title: '', content: n.toJSON().content }, true).text;
      for (const ch of [...changes].sort((a, b) => b.row - a.row)) {
        const card = childAt(ch.row); if (!card) continue;
        const attrs = { ...card.node.attrs }, v = ch.value;
        const rich = { ...(attrs.rich ?? {}) } as Record<string, JSONContent>;
        let words: JSONContent[] | null = null;
        if (ch.key === 'title') {
          if (ownName) { if (ch.doc) rich.title = ch.doc; else delete rich.title; }
          else if (ch.doc) words = ch.doc.content ?? [para(v)];
          else if (hasWords(card.node) || !attrs.title) words = [para('')];
          attrs.title = v;
        }
        else if (ch.key === 'special') { attrs.special = v || null; if (v === 'back' && !attrs.move) attrs.move = 2; }
        else if (ch.key === 'move') attrs.move = Math.max(1, Math.min(99, Number.parseInt(v, 10) || 2));
        else if (ch.key === 'accepted') attrs.accepted = v.split('|').map(x => x.trim()).filter(Boolean);
        else if (ch.key === 'options') attrs.options = v.split(/;|\n/).map(x => x.trim()).filter(Boolean);
        else if (ch.key === 'taboo') attrs.taboo = v.split(/,|;|\n/).map(x => x.trim()).filter(Boolean).slice(0, 5);
        else if (ch.key === 'useful') attrs.useful = v.split(/\s*·\s*|\n/).map(x => x.trim()).filter(Boolean).join('\n');
        else if (ch.key === 'text') words = ch.doc?.content ?? [para(v)];
        else attrs[ch.key] = v;
        if (!['title', 'text', 'special', 'move', 'accepted'].includes(ch.key)) { if (ch.doc) rich[ch.key] = ch.doc; else delete rich[ch.key]; }
        attrs.rich = Object.keys(rich).length ? rich : null;
        tr.setNodeMarkup(card.at, undefined, attrs);
        if (words) {
          const fresh = childAt(ch.row)!, kept = mainWords({ title: '', content: fresh.node.toJSON().content }, true);
          const next = [...words, ...(kept.inContent ? [kept.inContent] : []), ...kept.rest];
          try { tr.replaceWith(fresh.at + 1, fresh.at + fresh.node.nodeSize - 1, next.map(n => state.schema.nodeFromJSON(n))); }
          catch { tr.replaceWith(fresh.at + 1, fresh.at + fresh.node.nodeSize - 1, paragraph.create(null, v ? state.schema.text(v) : null)); }
        }
      }
      return true;
    });
    setPreview(false);
  };
  // A card's picture: its own, in place of one it held in its text from before.
  const setPicture = (n: number, key: 'picture' | 'matchPicture', picture: ActivityItem['picture']) => {
    const at = cardAt(n); if (at === null) return;
    editor.commands.command(({ tr, state }) => {
      const card = tr.doc.nodeAt(at); if (!card) return false;
      tr.setNodeMarkup(at, undefined, { ...card.attrs, [key]: picture ?? null });
      const json = card.toJSON().content as JSONContent[] | undefined, old = key === 'picture' ? mainWords({ title: '', content: json }, true).inContent : undefined;
      if (old && json) {
        const next = json.filter(x => x !== old);
        tr.replaceWith(at + 1, at + card.nodeSize - 1, (next.length ? next : [{ type: 'paragraph' }]).map(x => state.schema.nodeFromJSON(x)));
      }
      return true;
    });
    setPreview(false);
  };
  const removeRows = (rows: number[]) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    const keep = Math.max(c.kind === 'board' ? 12 : 1, 1);
    const drop = [...new Set(rows)].filter(n => c.kind !== 'board' || n > 0 && n < c.items.length - 1).sort((a, b) => b - a).slice(0, Math.max(0, c.items.length - keep));
    if (!drop.length) { setError(c.kind === 'board' ? 'A board needs at least 12 squares.' : 'Keep at least one item.'); return; }
    editor.commands.command(({ tr }) => {
      for (const n of drop) { const parent = tr.doc.nodeAt(pos); if (!parent || n >= parent.childCount) continue; let at = pos + 1; for (let i = 0; i < n; i++) at += parent.child(i).nodeSize; tr.delete(at, at + parent.child(n).nodeSize); }
      return true;
    });
    setPreview(false); setError('');
  };
  // Puts a whole activity (its settings and cards) in place of this one, as one step: one undo takes it back.
  const replaceActivity = (json: JSONContent) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return false;
    try {
      return editor.commands.command(({ tr, state }) => {
        const current = tr.doc.nodeAt(pos); if (!current || current.type.name !== 'communicativeActivity') return false;
        tr.replaceWith(pos + 1, pos + current.nodeSize - 1, (json.content ?? []).map(card => state.schema.nodeFromJSON(card)));
        tr.setNodeMarkup(pos, undefined, { ...current.attrs, ...json.attrs, id: current.attrs.id, kind: current.attrs.kind });
        return true;
      });
    } catch { return false; }
  };
  const applyIdea = (idea: HubIdea, ideaNode: JSONContent, adapted: boolean) => {
    const before = node.toJSON();
    const merged = mergeHubIdea(before, ideaNode, newId);
    setIdeasOpen(false); setActive(true); setPreview(false); setError('');
    if (!replaceActivity(merged.node)) { setUsed(null); setIdeaError('We couldn’t add that idea just now. Your activity is as it was. Try again, or choose another idea.'); return; }
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    const after = JSON.stringify(typeof pos === 'number' ? editor.state.doc.nodeAt(pos)?.toJSON() ?? null : null);
    const from = `${adapted ? 'your adapted version of ' : ''}“${idea.title}”${/[.?!…]$/.test(idea.title) ? '' : '.'}`;
    const mine = merged.replaced ? ` ${merged.replaced === 1 ? 'It took' : 'They took'} the place of your ${itemNoun(c.kind, merged.replaced)}. Undo puts ${merged.replaced === 1 ? 'it' : 'them'} back.`
      : merged.kept ? ` Your ${itemNoun(c.kind, merged.kept)} ${merged.kept === 1 ? 'is' : 'are'} after them.` : '';
    const pictures = merged.pictures ? ' Its pictures stay in the Resource Hub, so add your own.' : '';
    setIdeaError('');
    setUsed({ before, after, text: `Added ${itemNoun(c.kind, merged.added)} from ${from}${mine}${pictures}` });
    recordResourceMetric(idea.activityId, adapted ? 'adapt' : 'copy');
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('.ca-hub-used .btn')?.focus());
  };
  const undoIdea = () => { if (used && replaceActivity(used.before)) { setUsed(null); setPreview(false); ideasButton.current?.focus(); } };
  // The made maze replaces the cards in one step (one undo): a card keeps its pictures and formatting while its word is the same.
  const applyMaze = (d: MazeDraft) => {
    const layout = d.layout, pos = typeof getPos === 'function' ? getPos() : undefined;
    if (!layout || typeof pos !== 'number') return;
    const words = new Map([...d.path, ...d.wrong].map(w => [w.id, w.text.trim()]));
    editor.commands.command(({ tr, state }) => {
      const here = tr.doc.nodeAt(pos); if (!here) return false;
      const { pickCard, paragraph } = state.schema.nodes, before = new Map<string, PMNode>();
      here.forEach((card, _offset, n) => before.set(String(card.attrs.activityItemId ?? `${here.attrs.id}:${n}`), card));
      const cards = layout.cells.filter((id): id is string => !!id).map(id => {
        const was = before.get(id), title = words.get(id) ?? '';
        if (was && String(was.attrs.title || plainText(was.toJSON().content)) === title) return was.attrs.activityItemId ? was : pickCard.create({ ...was.attrs, activityItemId: id }, was.content);
        return pickCard.create({ ...(was?.attrs ?? {}), activityItemId: id, title }, paragraph.create());
      });
      const next: ActivitySettings = { ...savedSettings(configFromNode(here.toJSON()).settings, here.attrs.settings), ...mazeSettingsOf({ ...layout, kind: d.kind, heading: d.heading, seed: d.seed }) };
      delete next.mazeDiagonal;
      tr.replaceWith(pos + 1, pos + here.nodeSize - 1, cards);
      tr.setNodeMarkup(pos, undefined, { ...here.attrs, settings: next });
      return true;
    });
    setPreview(false); setError('');
  };
  const markDifference=(x:number,y:number)=>settings({differences:[...c.settings.differences??[],{id:newId(),x,y,radius:5,label:`Difference ${(c.settings.differences?.length??0)+1}`}]});
  const issues = validateActivity(c);
  const startPreview = () => {
    if (issues.length) { setError(issues[0].message); return; }
    try { setPreviewState(transition(c, initialActivity(c, people), { type: 'start' }, { id: 'teacher', teacher: true }, Date.now())); setError(''); setPreview(true); } catch (e) { setError((e as Error).message); }
  };
  const previewAction = (a: ActivityAction) => {
    if (!previewState) return;
    const actual = a.type === 'roll' ? withRoll(c, a, n => Math.floor(Math.random() * n)) : a.type === 'call' && !a.itemId ? { ...a, itemId: c.items.find(i => !previewState.called.includes(i.id))?.id ?? '' } : a;
    try { setPreviewState(transition(c, previewState, actual, { id: previewRole, teacher: previewRole === 'teacher' }, Date.now())); setError(''); } catch (e) { setError((e as Error).message); }
  };
  // Away from the activity it keeps its picture, even before every part is filled in; what's missing is named under it.
  const teachLook = !active && !summary ? (() => { try { return initialActivity(c, people); } catch { return null; } })() : null;
  // Learner A's or learner B's half, chosen in the task's version switcher: what that learner sees once it starts.
  const halfId = half === 'B' ? 'preview-b' : 'preview-a';
  const halfLook = teachLook && half && VERSIONED_KINDS.includes(c.kind) ? (() => { try { const run = transition(c, teachLook, { type: 'start' }, { id: 'teacher', teacher: true }, Date.now()); return { c: configForLearner(c, run, halfId), s: stateForLearner(c, run, halfId) }; } catch { return null; } })() : null;
  // The items, as a grid. Find someone who, surveys and cue cards put them first while editing (board 10, 2).
  const colours = <div className="ca-setting ca-colour-setting"><span>Colours</span><span className="ca-swatches" role="radiogroup" aria-label="Colours">{ACTIVITY_COLOURS.map(o => <button key={o.v} type="button" role="radio" aria-checked={(c.settings.colours ?? 'class') === o.v} aria-label={o.label} title={o.label} className={`ca-swatch ca-pal-${o.v} ${(c.settings.colours ?? 'class') === o.v ? 'on' : ''}`} onClick={() => settings({ colours: o.v })} />)}</span></div>;
  // Cue cards start as one card, the same for everyone. Added versions are lettered like a task's versions.
  const minItems = c.kind === 'board' ? 12 : 1;
  // A card with no title is called by its words elsewhere; here an empty title stays empty, with the words in their own column.
  const gridItems = ownTitle(c.kind) ? c.items.map((item, n) => ({ ...item, title: String(node.child(n).attrs.title ?? '') })) : c.items;
  const gridBlock = gridColumns(c.kind).length > 0 && !mazeOwnsItems && <div className="ca-grid-wrap" contentEditable={false}><div className="ca-grid-head"><b>{c.kind === 'board' ? 'Squares' : c.kind === 'findSomeone' ? 'Prompts' : c.kind === 'survey' ? 'Questions' : c.kind === 'cue' ? 'Cards' : ['dominoes', 'memory', 'findPartner', 'tiles'].includes(c.kind) ? 'Pairs' : c.kind === 'passWrite' ? 'Opening lines' : c.kind === 'snap' ? 'Groups of matching cards' : c.kind === 'counters' ? 'Spaces, in reading order' : c.kind === 'strips' ? 'Strips, in the correct order' : 'Items'}</b><span className="hint">{c.kind === 'cue' ? (c.items.length > 1 ? `Versions ${c.items.map((_, n) => versionLetter(n)).join(', ')}: each learner in a group gets a different card.` : 'One card, the same for everyone. Add a version and each learner in a group gets a different card.') : itemNoun(c.kind, c.items.length)}</span>{c.kind === 'languageMaze' && <button type="button" className="btn small-btn" onClick={() => setMaking(mazeDraftOf(c))}>Make a new maze in three steps</button>}{c.kind === 'cue' && !showCards && <button type="button" className="btn small-btn" onClick={() => add()}>Add a version</button>}<ViewSwitch view={view} onView={showView} /></div>{showCards
    ? <ItemCards columns={richColumns(c.kind, gridColumns(c.kind))} items={gridItems} noun={itemNounOne(c.kind)} onChange={(row, key, value, doc) => applyGrid([{ row, key, value, doc }], 0)} onPicture={setPicture} onRemove={n => changeWithUndo(editor, 'Card removed.', () => removeRows([n]))} removable={c.items.length > minItems} letters={c.kind === 'cue' && c.items.length > 1} fixed={n => c.kind === 'board' && (n === 0 || n === c.items.length - 1)} addLabel={c.kind === 'cue' ? 'Add a version' : `Add a ${itemNounOne(c.kind)}`} canAdd={c.kind !== 'board' || c.items.length < boardSquares(c.settings.boardStyle).max} onAdd={() => c.kind === 'board' ? resizeBoard(c.items.length + 1) : add()} />
    : <ItemGrid kind={c.kind} items={gridItems} noun={itemNounOne(c.kind)} maxRows={c.kind === 'board' ? 48 : 200} minRows={minItems} letters={c.kind === 'cue' && c.items.length > 1} onChange={applyGrid} onRemove={rows => changeWithUndo(editor, rows.length > 1 ? 'Rows removed.' : 'Row removed.', () => removeRows(rows))} onPicture={setPicture} onMove={(from, to) => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number') { moveChild(editor, pos, from, to); setPreview(false); } }} />}</div>;
  // A board game in an editor with the edit window: the board as learners see it, typed on square by
  // square; who plays, its size, shape, colour and rules are in the edit window (BoardPanel).
  if (c.kind === 'board' && BAR_EDITORS.has(editor)) {
    const select = () => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number' && !(editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos)) editor.commands.setNodeSelection(pos); };
    return <NodeViewWrapper ref={wrap} className={`ca ca-editor-node block-node ca-editing-board ca-cards-hidden ca-board-typed ${active ? 'is-typing' : ''}`} onMouseDown={(e: React.MouseEvent) => { if (!active && wrap.current?.contains(e.target as HTMLElement)) setActive(true); }}>
      <div contentEditable={false}>
        <RestGuard fallback={<p className="hint">{ACTIVITY_LABELS.board}: {issues[0]?.message ?? 'Click to edit.'}</p>}>
          <BoardTyping c={c} people={people} classId={classId} active={active && editor.isEditable} select={select}
            onText={(n, v) => applyGrid([{ row: n, key: 'title', value: v, doc: { type: 'doc', content: [v ? { type: 'paragraph', content: [{ type: 'text', text: v }] } : { type: 'paragraph' }] } }], 0)}
            onSquare={(n, patch) => itemAttrs(n, patch)} onPicture={(n, picture) => setPicture(n, 'picture', picture)} />
        </RestGuard>
        {issues.length > 0 && <p className="hint ca-rest-missing">Still to do: {issues[0].message}</p>}
        {active && editor.isEditable && <div className="ca-board-foot"><HubIdeasButton count={ideas?.length ?? 0} buttonRef={ideasButton} onOpen={() => setIdeasOpen(true)} /></div>}
        {used && <p className="ca-hub-used" role="status"><span>{used.text}</span><button type="button" className="btn small-btn" onClick={undoIdea}>Undo</button></p>}
        {ideaError && <p className="ca-hub-used ca-hub-failed" role="alert"><span>{ideaError}</span></p>}
        {ideasOpen && ideas && <HubIdeasDrawer kind={c.kind} ideas={ideas} own={ownItems(node.toJSON()).length} classId={classId} lessonId={lessonId} onUse={applyIdea} onClose={() => { setIdeasOpen(false); ideasButton.current?.focus(); }} />}
      </div>
      <NodeViewContent className="pick-cards ca-rich-items" />
    </NodeViewWrapper>;
  }
  return <NodeViewWrapper ref={wrap} data-half={half && VERSIONED_KINDS.includes(c.kind) ? half : undefined} className={`ca ca-editor-node block-node ca-editing-${c.kind} ${summary ? 'ca-sum-kind' : ''} ${gridColumns(c.kind).length ? 'ca-cards-hidden' : ''} ${active ? '' : 'ca-at-rest'}`} onMouseDown={(e: React.MouseEvent) => { if (!active && wrap.current?.contains(e.target as HTMLElement)) setActive(true); }}>
    {!active && (summary ? <div className="ca-rest ca-sum" contentEditable={false}><SummaryBody c={c} classId={classId} ideas={ideas?.length ?? 0} editable={editor.isEditable} /></div> : <div className="ca-rest" contentEditable={false}>{(() => { const note = <p className="hint">{ACTIVITY_LABELS[c.kind]}: {issues[0]?.message ?? 'Click to edit.'}</p>; return teachLook ? <RestGuard fallback={note}><div className="ca-rest-stage" data-half={halfLook ? half : undefined} {...{ inert: '' }}>{halfLook ? <ActivityStage classId={classId} teacher={false} config={halfLook.c} state={halfLook.s} selfId={halfId} send={() => {}} /> : <ActivityStage classId={classId} teacher config={c} state={teachLook} selfId="teacher" send={() => {}} />}</div>{issues.length > 0 && <p className="hint ca-rest-missing">Still to do: {issues[0].message}</p>}</RestGuard> : note; })()}<span className="ca-rest-edit">Click to edit</span></div>)}
    {summary ? <SummaryHeader c={c} issues={issues} active={active} editor={editor} getPos={getPos} ideas={editor.isEditable && <HubIdeasButton count={ideas?.length ?? 0} buttonRef={ideasButton} onOpen={() => setIdeasOpen(true)} />} onPreview={paper => { setOnPaper(paper); setPreviewOpen(true); }} onEdit={() => setActive(true)} onDone={() => setActive(false)} onRemove={deleteNode} />
     : <div className="mcq-tools" contentEditable={false}><Grip editor={editor} getPos={getPos} /><span className="block-label">{ACTIVITY_LABELS[c.kind]}</span>{editor.isEditable && <HubIdeasButton count={ideas?.length ?? 0} buttonRef={ideasButton} onOpen={() => setIdeasOpen(true)} />}<button type="button" className="btn small-btn" onClick={() => deleteWithUndo(deleteNode, editor)}>Delete</button></div>}
    {RETIRED_KINDS.includes(c.kind) && <p className="hint ca-retired" role="note" contentEditable={false}>{RETIRED_NOTE}</p>}
    {used && <p className="ca-hub-used" role="status" contentEditable={false}><span>{used.text}</span><button type="button" className="btn small-btn" onClick={undoIdea}>Undo</button></p>}
    {ideaError && <p className="ca-hub-used ca-hub-failed" role="alert" contentEditable={false}><span>{ideaError}</span></p>}
    {ideasOpen && ideas && <HubIdeasDrawer kind={c.kind} ideas={ideas} own={ownItems(node.toJSON()).length} classId={classId} lessonId={lessonId} onUse={applyIdea} onClose={() => { setIdeasOpen(false); ideasButton.current?.focus(); }} />}
    {summary && active && gridBlock}
    <div className={'ca-editor' + (onPaper ? ' on-paper' : '')} contentEditable={false}>
      {summary && <div className="ca-sum-section">Settings</div>}
      <div className="ca-editor-side">
        {!summary && colours}
        {isPairKind(c.kind) && <PairActivitySettings config={c} update={settings}/>}
        {c.kind === 'board' && <><label className="ca-setting">Number of squares<input key={c.items.length} type="number" min={boardSquares(c.settings.boardStyle).min} max={boardSquares(c.settings.boardStyle).max} defaultValue={c.items.length} onBlur={e=>resizeBoard(Number(e.target.value))}/><small>{boardSquares(c.settings.boardStyle).min} to {boardSquares(c.settings.boardStyle).max} squares for this style, including Start and Finish.</small></label><label className="ca-setting">Board style<NSelect value={boardStyleOf(c.settings.boardStyle)} onChange={e => settings({ boardStyle: e.target.value as ActivitySettings['boardStyle'] })}>{BOARD_SHAPES.map(([v, l]) => <option key={v} value={v}>{l} ({BOARD_SQUARES[v].min}–{BOARD_SQUARES[v].max} squares)</option>)}</NSelect></label>{boardStyleOf(c.settings.boardStyle) === 'ring' && <label className="ca-setting">In the middle of the board<input defaultValue={c.settings.boardCentre ?? ''} maxLength={60} placeholder="For example: Tell us about…" onBlur={e => settings({ boardCentre: e.target.value.trim() || undefined })} /><small>A question or topic everyone can see, such as “Do you…?” or “Speak for 30 seconds”.</small></label>}<label className="ca-setting">How learners move<NSelect value={boardMoverOf(c.settings.mover)} onChange={e => settings({ mover: e.target.value as ActivitySettings['mover'] })}><option value="die">Roll a die (1 to 6)</option><option value="coin">Flip a coin (1 or 2 squares)</option></NSelect><small>{BOARD_RULE[boardMoverOf(c.settings.mover)]} Learners see this beside the board.</small></label><label className="ca-setting">Turn order<NSelect value={c.settings.turnOrder ?? 'fixed'} onChange={e => settings({ turnOrder: e.target.value as ActivitySettings['turnOrder'] })}><option value="fixed">Set order</option><option value="random">Random</option></NSelect></label></>}
        {c.kind === 'memory' && <label className="ca-setting">Card layout<NSelect value={c.settings.memoryLayout ?? 'single'} onChange={e => settings({ memoryLayout: e.target.value as 'single' | 'two' })}><option value="single">One grid</option><option value="two">Two groups</option></NSelect><small>In two groups, turn over one card from each group.</small></label>}
        {['memory','taboo'].includes(c.kind)&&<label className="ca-setting">Turn order<NSelect value={c.settings.turnOrder??'fixed'} onChange={e=>settings({turnOrder:e.target.value as 'fixed'|'random'})}><option value="fixed">Set order</option><option value="random">Random</option></NSelect></label>}
        {['board','memory','taboo'].includes(c.kind)&&way==='class'&&<label className="ca-switch"><input type="checkbox" checked={!!c.settings.teamScoring} onChange={e=>settings({teamScoring:e.target.checked})}/>{TEAMS_LABEL}</label>}
        {c.kind==='findSomeone'&&<label className="ca-setting">Layout<NSelect value={c.settings.layout??'list'} onChange={e=>settings({layout:e.target.value as 'list'|'grid'})}><option value="list">List</option><option value="grid">Grid</option></NSelect></label>}
        {summary && colours}
        {c.kind === 'dominoes' && <label className="ca-setting">How to play<NSelect value={c.settings.dominoPlay ?? 'chain'} onChange={e => settings({ dominoPlay: e.target.value as 'chain' | 'hands' | 'team' | 'solo' })}>{DOMINO_PLAYS[way].map(play => <option key={play} value={play}>{DOMINO_PLAY_NAME[way === 'own' ? 'own' : 'groups'][play]}</option>)}</NSelect><small>{DOMINO_PLAY_WHAT[way === 'own' ? 'own' : 'groups'][c.settings.dominoPlay ?? 'chain']}</small></label>}
        {c.kind === 'bingo' && <label className="ca-switch"><input type="checkbox" checked={!!c.settings.randomColours} onChange={e => settings({ randomColours: e.target.checked })} />Each card in its own colour</label>}
        {c.kind === 'bingo' && <label className="ca-setting">Number of printed cards<input type="number" min="1" max="100" value={c.settings.printCards ?? 12} onChange={e=>settings({printCards:Number(e.target.value)})}/></label>}
        {c.kind === 'bingo' && <><label className="ca-setting">Card size<NSelect value={c.settings.gridSize ?? 4} onChange={e => settings({ gridSize: Number(e.target.value) as 3 | 4 | 5, freeCentre: false })}>{[3, 4, 5].map(n => <option value={n} key={n}>{n} × {n}</option>)}</NSelect></label><label className="ca-switch"><input type="checkbox" checked={!!c.settings.freeCentre} onChange={e => settings({ freeCentre: e.target.checked })} />Free centre square</label><label className="ca-setting">Calls visible to learners<NSelect value={c.settings.learnerCalls ?? (c.settings.showCalls ? 'current' : 'none')} onChange={e => settings({ learnerCalls: e.target.value as ActivitySettings['learnerCalls'] })}><option value="none">Hide calls</option><option value="current">Current call only</option><option value="list">Calls so far only</option></NSelect></label><label className="ca-setting">Win rule<NSelect value={c.settings.winRule ?? 'line'} onChange={e => settings({ winRule: e.target.value as ActivitySettings['winRule'] })}><option value="line">One line</option><option value="twoLines">Two lines</option><option value="full">Full card</option></NSelect></label></>}
        {c.kind === 'taboo' && <label className="ca-setting">Seconds per turn<input type="number" min={15} max="180" value={c.settings.seconds ?? 60} onChange={e => settings({ seconds: Number(e.target.value) })} /></label>}
        {c.kind === 'speaking' && <><label className="ca-setting">Counts<NSelect value={c.settings.timerDirection ?? 'down'} onChange={e => settings({ timerDirection: e.target.value as 'down' | 'up' })}><option value="down">Down</option><option value="up">Up</option></NSelect></label>{c.settings.timerDirection !== 'up' && <label className="ca-setting">Count down from<span className="ca-time-input"><input type="number" min={0} max={60} aria-label="Minutes" value={Math.floor((c.settings.seconds ?? 60) / 60)} onChange={e => settings({ seconds: Math.max(0, Number(e.target.value)) * 60 + (c.settings.seconds ?? 60) % 60 })} /><span>min</span><input type="number" min={0} max={59} aria-label="Seconds" value={(c.settings.seconds ?? 60) % 60} onChange={e => settings({ seconds: Math.floor((c.settings.seconds ?? 60) / 60) * 60 + Math.min(59, Math.max(0, Number(e.target.value))) })} /><span>sec</span></span></label>}<label className="ca-setting">Timer size<NSelect value={c.settings.timerSize ?? 'large'} onChange={e => settings({ timerSize: e.target.value as 'large' | 'inline' })}><option value="large">Large</option><option value="inline">One line</option></NSelect></label></>}
        {c.kind === 'taboo' && <label className="ca-switch"><input type="checkbox" checked={c.settings.scoring !== false} onChange={e => settings({ scoring: e.target.checked })} />Keep score</label>}
        {['strips', 'ranking'].includes(c.kind) && <label className="ca-setting">Order and rank<NSelect value={c.kind} onChange={e => { updateAttributes({ kind: e.target.value, settings: savedSettings({ ...c.settings, noCorrectAnswer: e.target.value === 'ranking', layout: 'list' }, node.attrs.settings) }); setPreview(false); }}><option value="strips">Right order</option><option value="ranking">Group ranking</option></NSelect></label>}
        {!mazeOwnsItems && <ResponseSettings config={c} update={settings} />}
        {c.kind === 'ranking' && <label className="ca-setting">Layout<NSelect value={c.settings.layout ?? 'list'} onChange={e => settings({ layout: e.target.value as ActivitySettings['layout'] })}><option value="list">Ranked list</option><option value="diamond">Diamond 9</option></NSelect></label>}
        {c.kind === 'findSomeone' && <><label className="ca-switch"><input type="checkbox" checked={!!c.settings.nameOnce} onChange={e => settings({ nameOnce: e.target.checked })} />Use each name once</label><label className="ca-switch"><input type="checkbox" checked={!!c.settings.showFollowUp} onChange={e => settings({ showFollowUp: e.target.checked })} />Ask for one extra detail</label></>}
        {c.kind === 'opinion' && <><label className="ca-setting">Learners see other pins<NSelect value={c.settings.pinsVisible ?? 'reveal'} onChange={e => settings({ pinsVisible: e.target.value as 'reveal' | 'after' | 'always' })}><option value="reveal">When you reveal them</option><option value="after">After they save their own pin</option><option value="always">All the time</option></NSelect></label><label className="ca-setting">After saving, learners can<NSelect value={c.settings.pinMove === false ? 'no' : 'yes'} onChange={e => settings({ pinMove: e.target.value === 'yes' })}><option value="yes">Move their pin</option><option value="no">Not move their pin</option></NSelect></label><label className="ca-setting">Left label<input value={c.settings.lowLabel ?? ''} placeholder="Strongly disagree" onChange={e => settings({ lowLabel: e.target.value })} /></label><label className="ca-setting">Right label<input value={c.settings.highLabel ?? ''} placeholder="Strongly agree" onChange={e => settings({ highLabel: e.target.value })} /></label><label className="ca-switch"><input type="checkbox" checked={c.settings.showNames !== false} onChange={e => settings({ showNames: e.target.checked })} />Show names after revealing</label><label className="ca-switch"><input type="checkbox" checked={!!c.settings.askReason} onChange={e => settings({ askReason: e.target.checked })} />Ask for a reason</label></>}
        {['ranking', 'cue', 'findSomeone'].includes(c.kind) && <label className="ca-setting">Useful language (optional)<textarea rows={3} value={c.settings.useful ?? ''} onChange={e => settings({ useful: e.target.value })} /></label>}
      </div>
      {!summary && <div className="ca-preview-open">
        <button type="button" className="btn" onClick={() => (setOnPaper(false), setPreviewOpen(true))}>Preview on screen</button>
        <button type="button" className="btn" onClick={() => (setOnPaper(true), setPreviewOpen(true))}>Preview on paper</button>
        {issues.length > 0 && <span className="hint">{issues.length === 1 ? 'One thing to finish' : `${issues.length} things to finish`} before you can start.</span>}
      </div>}
      {previewOpen && createPortal(<div className="ca-preview-back" role="presentation" onMouseDown={e => e.target === e.currentTarget && setPreviewOpen(false)}><div className="ca-preview-win" role="dialog" aria-modal="true" aria-label={`Preview: ${ACTIVITY_LABELS[c.kind]}`}><header className="ca-preview-win-head"><b>{ACTIVITY_LABELS[c.kind]}</b><span className="hint">Preview</span><button type="button" className="btn small-btn" onClick={() => setPreviewOpen(false)}>Close</button></header><div className="ca-editor-preview"><div className="ca-preview-bar"><span className="seg small-seg" role="radiogroup" aria-label="Preview"><button type="button" role="radio" aria-checked={!onPaper} className={!onPaper ? 'on' : ''} onClick={() => setOnPaper(false)}>On screen</button><button type="button" role="radio" aria-checked={onPaper} className={onPaper ? 'on' : ''} onClick={() => setOnPaper(true)}>On paper</button></span>{preview && previewState ? <span className="ca-view-as" role="radiogroup" aria-label="View the preview as">{[{ id: 'teacher', name: 'Teacher view' }, ...people.map(p => ({ id: p.id, name: `As ${p.name}` }))].map(v => <button key={v.id} type="button" role="radio" aria-checked={previewRole === v.id} className={previewRole === v.id ? 'on' : ''} onClick={() => setPreviewRole(v.id)}>{v.name}</button>)}</span> : !onPaper && <span className="hint">Type / in a card to add a picture.</span>}{!onPaper && <button className="btn primary small-btn" type="button" onClick={startPreview}>{preview ? 'Start again' : 'Try the activity'}</button>}</div>{issues.length > 0 && <details className="ca-validation" role="status"><summary>{issues.length === 1 ? 'One thing to finish before you can start' : `${issues.length} things to finish before you can start`}</summary><ul>{issues.map((issue, n) => <li key={n}>{issue.message}</li>)}</ul></details>}{error && <p role="alert">{error}</p>}{onPaper && <ActivityPaperPreview node={node.toJSON()} classId={classId} />}{!onPaper && preview && previewState && <div className="ca-preview-screen"><ActivityStage classId={classId} teacher={previewRole === 'teacher'} config={previewRole === 'teacher' ? c : configForLearner(c, previewState, previewRole)} state={previewRole === 'teacher' ? previewState : stateForLearner(c, previewState, previewRole)} selfId={previewRole} send={previewAction} error={error} progressHere /></div>}</div></div></div>, document.body)}
    </div>
    {mazeOwnsItems && <div className="ca-grid-wrap ca-maze-made" contentEditable={false}>
      <div className="ca-grid-head"><b>The maze</b><span className="hint">{blankMaze ? 'No maze yet' : mazeSummary(c)}</span><button type="button" className={`btn small-btn ${blankMaze ? 'primary' : ''}`} onClick={() => setMaking(mazeDraftOf(c))}>{blankMaze ? 'Make the maze' : 'Change the maze'}</button></div>
      {blankMaze ? <p className="hint ca-maze-empty">Make it in three steps: choose the kind and size, type the way out and the wrong turns, then check it. Learners find the way with arrows. On paper, they draw it.</p> : <MazePicture c={c} className="ca-mz-key" />}
    </div>}
    {making && <MazeMaker start={making} mode={blankMaze ? 'new' : c.settings.maze ? 'change' : 'older'} onAdd={d => { applyMaze(d); setMaking(null); setActive(true); }} onCancel={() => setMaking(null)} />}
    {!summary && gridBlock}
    {(summary ? active : showCards || c.kind === 'spot') && (PER_ITEM.includes(c.kind) || c.kind === 'spot' || (c.kind !== 'bingo' && c.items.some(i => i.picture?.src))) && <MoreFold on={summary} kind={c.kind}><div className="ca-item-settings" contentEditable={false}><p className="ca-item-settings-head">{c.kind === 'board' ? 'Special squares' : ['dominoes', 'memory', 'findPartner'].includes(c.kind) ? 'Pairs: each card and the half it matches' : c.kind === 'spot' ? (half ? `Learner ${half}’s picture` : 'The two pictures') : 'More for each card'}</p>{c.items.map((item, n) => c.kind === 'spot' && half && n < 2 && n !== (half === 'B' ? 1 : 0) ? null : <details key={item.id} className="ca-item" open={['dominoes', 'memory', 'findPartner'].includes(c.kind) && !item.match?.trim() && !item.matchPicture?.src}><summary>{c.kind === 'board' ? 'Square' : ['dominoes', 'memory', 'findPartner'].includes(c.kind) ? 'Pair' : c.kind === 'spot' ? 'Picture' : 'Card'} {c.kind === 'spot' ? versionLetter(n) : n + 1}{item.title ? ` · ${item.title}` : ''}{item.match ? ` = ${item.match}` : ''}{item.special ? ` · ${item.special === 'back' ? 'Go back' : item.special === 'miss' ? 'Miss a turn' : item.special === 'again' ? 'Roll again' : item.special === 'start' ? 'Start' : 'Finish'}` : ''}</summary>
      {c.kind === 'spot' && <ActivityPicturePicker item={item} onChange={picture => itemAttrs(n, {picture: picture ?? null})} />}
      {item.picture?.src && <><label>Picture description<input value={item.picture.alt} onChange={e => itemAttrs(n, { picture: { ...item.picture, alt: e.target.value } })} /></label><button type="button" className="btn small-btn" onClick={() => itemAttrs(n, { picture: null })}>Remove this picture</button><label>Fit<NSelect value={item.picture.fit ?? 'cover'} onChange={e => itemAttrs(n, { picture: { ...item.picture, fit: e.target.value } })}><option value="cover">Fill the frame</option><option value="contain">Show the whole picture</option></NSelect></label><ActivityBwPicture bw={item.picture.bw ?? ''} onChange={bw => itemAttrs(n, { picture: { ...item.picture, bw } })} /></>}
      {['dominoes', 'memory', 'findPartner'].includes(c.kind) && <><label>Matching half<input value={item.match ?? ''} onChange={e => itemAttrs(n, { match: e.target.value })} /></label><ActivityPicturePicker item={{...item,title:'Matching half',picture:item.matchPicture}} onChange={picture=>itemAttrs(n,{matchPicture:picture??null})}/>{item.matchPicture?.src&&<label>Matching picture description<input value={item.matchPicture.alt} onChange={e=>itemAttrs(n,{matchPicture:{...item.matchPicture,alt:e.target.value}})}/></label>}</>}
      {c.kind === 'bingo' && <label>Call (optional)<input value={item.call ?? ''} placeholder="The caller reads the item if this is blank" onChange={e => itemAttrs(n, { call: e.target.value })} /></label>}
      {c.kind === 'cue' && <><label>Card type<NSelect value={item.cardType ?? 'character'} onChange={e => itemAttrs(n, { cardType: e.target.value })}><option value="character">Character or persona</option><option value="secret">Secret objective</option><option value="opinion">Opinion prompt</option><option value="problem">Problem scenario</option></NSelect></label><label>Useful language (optional)<textarea value={item.useful ?? ''} onChange={e => itemAttrs(n, { useful: e.target.value })} /></label></>}
      {c.kind === 'board' && <><label>Special square<NSelect value={item.special ?? ''} onChange={e => itemAttrs(n, { special: e.target.value || null })}><option value="">Ordinary square</option><option value="start">Start</option><option value="finish">Finish</option><option value="back">Go back</option><option value="miss">Miss a turn</option><option value="again">Roll again</option></NSelect></label>{item.special === 'back' && <label>Squares to move back<input type="number" min="1" max="48" value={item.move ?? 2} onChange={e => itemAttrs(n, { move: Number(e.target.value) })} /></label>}</>}
      {c.kind === 'taboo' && <label>Taboo words (up to five)<input value={(item.taboo ?? []).join(', ')} onChange={e => itemAttrs(n, { taboo: e.target.value.split(',').map(w => w.trim()).filter(Boolean) })} /></label>}
      {c.kind === 'formFill' && <><label className="ca-switch"><input type="checkbox" checked={item.required !== false} onChange={e => itemAttrs(n, { required: e.target.checked })} />Required field</label><label className="ca-switch"><input type="checkbox" checked={!!item.fullWidth} onChange={e => itemAttrs(n, { fullWidth: e.target.checked })} />Use the full width</label><label>Hint (optional)<input value={item.question ?? ''} onChange={e => itemAttrs(n, { question: e.target.value })} /></label></>}
      {c.kind === 'survey' && <label>Possible answers (one per line)<textarea value={(item.options ?? []).join('\n')} onChange={e => itemAttrs(n, { options: e.target.value.split('\n') })} /></label>}
      <PairItemSettings c={c} item={item} set={patch => itemAttrs(n, patch)} />
      {c.kind === 'findSomeone' && <><label>Question form (optional)<input value={item.question ?? ''} onChange={e => itemAttrs(n, { question: e.target.value })} /></label><label>Follow-up question (optional)<input value={item.followUp ?? ''} onChange={e => itemAttrs(n, { followUp: e.target.value })} /></label></>}
    </details>)}</div></MoreFold>}
    {c.kind === 'spot' && <div className="ca-spot-mark" contentEditable={false}>
      <div className="ca-spot-mark-head"><b>Mark the differences</b><span className="hint">{pictureB ? 'Click picture B wherever it is different. Click a ring to remove it.' : 'Add picture A and picture B above first.'}</span><span className="ca-spot-count">{c.settings.differences?.length ?? 0} marked</span></div>
      {pictureB && <div className="ca-spot-pair">
        <figure><figcaption>Picture A</figcaption><div className="ca-spot ca-spot-ref">{pictureA && <img src={pictureA} alt={spotPictureA?.alt || 'Picture A'} style={{width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',margin:0,objectFit:spotPictureA?.fit ?? 'cover',objectPosition:spotPictureA?.position ?? '50% 50%'}} />}{c.settings.differences?.map((d, i) => <span key={d.id} className="ca-ring ghost" style={{ left: `${d.x}%`, top: `${d.y}%` }} aria-hidden="true">{i + 1}</span>)}</div></figure>
        <figure><figcaption>Picture B · click to mark</figcaption><div className="ca-spot ca-spot-editor" onClick={e => { const r = e.currentTarget.getBoundingClientRect(); markDifference(100 * (e.clientX-r.left)/r.width,100*(e.clientY-r.top)/r.height); }}><img src={pictureB} alt={spotPictureB?.alt || 'Picture B'} style={{width:'100%',height:'100%',maxWidth:'none',maxHeight:'none',margin:0,objectFit:spotPictureB?.fit ?? 'cover',objectPosition:spotPictureB?.position ?? '50% 50%'}} />{c.settings.differences?.map((d, i) => <button key={d.id} type="button" className="ca-ring" style={{ left: `${d.x}%`, top: `${d.y}%` }} aria-label={`Remove ${d.label}`} onClick={e => { e.stopPropagation(); settings({ differences: c.settings.differences?.filter(x => x.id !== d.id) }); }}>{i + 1}</button>)}</div></figure>
      </div>}
      {!!c.settings.differences?.length && <ol className="ca-spot-list">{c.settings.differences.map((d, i) => <li key={d.id}><span className="ca-spot-n">{i + 1}</span><input value={d.label} aria-label={`Name of difference ${i + 1}`} onChange={e => settings({ differences: c.settings.differences?.map(x => x.id === d.id ? { ...x, label: e.target.value } : x) })} /><button type="button" className="btn small-btn" onClick={() => settings({ differences: c.settings.differences?.filter(x => x.id !== d.id) })}>Remove</button></li>)}</ol>}
      {pictureB && <details className="ca-spot-keys"><summary>Mark a point with the keyboard</summary><div className="ca-crop-controls">{(['x','y'] as const).map((axis,n)=><label key={axis}>{n===0?'Across':'Down'}<input type="range" min="0" max="100" value={differencePosition[axis]} onChange={e=>setDifferencePosition({...differencePosition,[axis]:Number(e.target.value)})}/></label>)}<button className="btn" type="button" onClick={()=>markDifference(differencePosition.x,differencePosition.y)}>Mark this point</button></div></details>}
    </div>}
    <NodeViewContent className="pick-cards ca-rich-items" />
    <div contentEditable={false} hidden={mazeOwnsItems || (gridColumns(c.kind).length > 0 && (c.kind !== 'board' || showCards))}><button className="btn dashed" type="button" disabled={c.kind==='board'&&c.items.length>=boardSquares(c.settings.boardStyle).max} onClick={() => c.kind==='board'?resizeBoard(c.items.length+1):add()}>Add item</button>{c.kind==='board'&&c.items.length>=boardSquares(c.settings.boardStyle).max&&<p className="hint">This board style can have up to {boardSquares(c.settings.boardStyle).max} squares.</p>}</div>
    {summary && active && (() => { const line = readyLine(c, issues); return <p className="ca-sum-ready" contentEditable={false}><span className={line.ready ? 'ok' : 'warm'}>{line.ready ? 'Ready to start' : 'Still to do'}</span>{line.text}</p>; })()}
  </NodeViewWrapper>;
}

const MORE_HINT: Partial<Record<ActivityKind, string>> = { findSomeone: 'Question form and follow-up question, one card at a time', survey: 'Possible answers, one card at a time', cue: 'Card type, useful language and pictures, one card at a time' };
// Per-card settings stay folded until they're needed (board 10, 5). Other kinds show them as before.
function MoreFold({ on, kind, children }: { on: boolean; kind: ActivityKind; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return <details className="ca-more-fold" contentEditable={false}><summary><Chevron side />More for each card<span className="hint">{MORE_HINT[kind]}</span></summary>{children}</details>;
}

// If an unfinished activity can't be drawn yet, the at-rest look falls back to its note instead of breaking the task.
class RestGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export const CommunicativeActivity = Node.create({
  name: 'communicativeActivity', group: 'block', content: 'pickCard+', defining: true, isolating: true, draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'cue' }, sealed: { default: false }, instruction: { default: '' }, settings: { default: {} } }),
  parseHTML: () => [{ tag: 'div[data-communicative-activity]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-communicative-activity': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(ActivityEditorView),
});
// An activity added from the menu opens ready to edit, over its example. The board is typed on as it is.
const EDIT_NOW = new Set<string>();
// A language maze added from the menu opens Make a maze straight away.
const MAKE_MAZE_NOW = new Set<string>();
export const COMMUNICATIVE_INSERTS = OFFERED_KINDS.map(kind => ({ key: `activity-${kind}`, label: ACTIVITY_LABELS[kind], hint: defaults[kind], group: 'Blocks' as const, run: (e: NodeViewProps['editor']) => {const node=newCommunicativeActivity(kind);if(kind==='languageMaze')MAKE_MAZE_NOW.add(node.attrs.id);if(kind!=='board')EDIT_NOW.add(node.attrs.id);const {$from}=e.state.selection;for(let depth=1;depth<=$from.depth;depth++)if($from.node(depth).type.name==='communicativeActivity')return e.chain().focus().insertContentAt($from.after(depth),[node,{type:'paragraph'}]).run();return e.chain().focus().insertContent([node,{type:'paragraph'}]).run();} }));
