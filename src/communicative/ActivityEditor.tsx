import { tapWords } from '../lib/tapWords';
import { wokeCardField } from './CardEditor';
import { markStep } from '../start/steps';
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { Window } from '../components/Window';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, type Selection } from '@tiptap/pm/state';
import { markEditPoint } from './editPoint';
import { newId } from '../lib/tasks';
import { useEditorClass } from '../editor/context';
import { ActivityStage } from './ActivityStage';
import { ActivityPaperPreview } from './PaperPreview';
import { type GridChange } from './ItemGrid';
import { applyGridAt, fishRename, setPictureAt } from './activityEdits';
import { ACTIVITY_LABELS, VERSIONED_KINDS, OFFERED_KINDS, configFromNode, isBlankMaze, plainText, sameActivityPictureFrame, validateActivity, type ActivityKind, type ActivitySettings, type ActivityItem } from './model';
import { MazeMaker, mazeDraftOf, type MazeDraft } from './MazeMaker';
import { mazeSettingsOf } from './maze';
import { configForLearner, initialActivity, stateForLearner, transition, withRoll, type ActivityAction } from './state';
import type { JSONContent } from '@tiptap/react';
import { mergeHubIdea, ownItems, useHubIdeas, type HubIdea } from './hubIdeas';
import { HubIdeasButton, HubIdeasDrawer } from './HubIdeas';
import { recordResourceMetric } from '../resourceHub/usageMetrics';
import { hasItemWords, isSummaryKind, itemNoun } from './summary';
import { PAIR_DEFAULTS } from './PairActivitySettings';
import { newCommunicativeActivity, newCuePair } from './newActivity';
export { newCommunicativeActivity };
import { savedSettings } from './way';
import { useActivityHalf, useTaskInteraction } from './wayContext';
import { BoardTyping } from './BoardTyping';
import { ActivityTyping } from './ActivityTyping';
import { choosePart, onActivityAsk, setIdeaCount, useChosenPart } from './activityParts';

export const ActivityCardAttributes = Extension.create({
  name: 'activityCardAttributes',
  addGlobalAttributes() {
    return [{ types: ['pickCard'], attributes: {
      activityItemId: { default: null }, match: { default: '' }, call: { default: '' }, useful: { default: '' }, taboo: { default: [] },
      picture: { default: null }, matchPicture: { default: null }, cardType: { default: 'character' }, special: { default: null }, move: { default: 2 }, rich: { default: null },
      question: { default: '' }, followUp: { default: '' }, options: { default: [] }, fieldKind: { default: 'short' }, howMany: { default: '' }, accepted: { default: [] }, required: { default: true }, fullWidth: { default: false },
    } }];
  },
});
const defaults: Record<ActivityKind, string> = {
  board: 'Take turns. Roll the die or flip the coin, then answer the question on your square.', bingo: 'Listen to the calls. Mark the matching squares on your card.',
  dominoes: 'Put the tiles in a chain. Match each word to its meaning.', memory: 'Take turns. Turn over two cards and find a pair.',
  strips: 'Put the story in the correct order.', cue: 'Read your card. Keep your information hidden and talk to your partner.',
  survey: 'Answer the questions. Then describe the class’s results.', findSomeone: 'Ask your classmates. Add a name for each yes answer.',
  ranking: 'Discuss the items. Agree an order with your group.', opinion: 'Choose a place on the line. Be ready to give a reason.',
  spot: 'Keep your picture hidden. Describe it to your partner and find the differences.', taboo: 'Describe the word. Do not say any of the words underneath.',
  speaking: 'Talk about the prompt. Your partner listens and asks a question.',
  languageMaze: 'Find a path from Start to Finish through the correct language.', logicGrid: 'Read the clues. Mark the grid to work out the matches.', formFill: 'Complete the form with the information requested.',
  guessChart: 'Write your answers in the shapes. Then swap charts with your partner and guess what their answers are about.',
  ...PAIR_DEFAULTS,
  passWrite: 'Read the last line. Write the next one, then pass the story on.', tiles: 'Move and turn the tiles until every touching edge makes a pair.',
  goFish: 'Ask one person for something you need. Give them one of your cards. Get all four that go together to win.',
  ships: 'Choose a square and say its full sentence to fire. Find all their ships.', secretPicture: 'Say the points of your picture. Mark the points you hear. What is their picture?',
  snap: 'Watch the cards turn over. When two cards match, be the first to tap Snap.', counters: 'Choose a counter and a space. Use the language on the space. Your group decides if the counter moves.',
};

function ActivityEditorView({ node, editor, getPos, updateAttributes }: NodeViewProps) {
  useEffect(() => { if (editor.isEditable) markStep('activity'); }, [editor]);
  // The way the task is done (Teach live → Interaction) decides who plays; the activity only follows it.
  const c = configFromNode(node.toJSON(), useTaskInteraction());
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
    const away = (e: MouseEvent) => { const t = e.target as HTMLElement; if (e.timeStamp >= since && wrap.current && !wokeCardField(e) && !wrap.current.contains(t) && !t.closest('.hub-ideas-back, .sel-list, .pick-over, .ctx-menu, [role=menu], .dialog, .wn-back, .undo-toast-wrap, .el-win, .el-rail, .el-strip')) setActive(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [active]);
  // Make a maze: open at once for a maze just added from the menu.
  const [making, setMaking] = useState<MazeDraft | null>(() => c.kind === 'languageMaze' && MAKE_MAZE_NOW.has(c.id) ? mazeDraftOf(c) : null);
  useEffect(() => { MAKE_MAZE_NOW.delete(c.id); }, [c.id]);
  const blankMaze = isBlankMaze(c);
  const [error, setError] = useState('');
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
  const people = [{ id: 'preview-a', name: 'Learner A' }, { id: 'preview-b', name: 'Learner B' }];
  const half = useActivityHalf();
  const chosenPart = useChosenPart(c.id);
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
  // The item grid writes straight into the cards: new cards first (at the end, or before Finish on a board),
  // then each changed cell. Everything is one step, so one undo takes it back.
  const applyGrid = (changes: GridChange[], add: number) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    applyGridAt(editor, pos, c.kind, changes, add);
    setPreview(false);
  };
  // A card's picture: its own, in place of one it held in its text from before.
  const setPicture = (n: number, key: 'picture' | 'matchPicture', picture: ActivityItem['picture']) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number') return;
    setPictureAt(editor, pos, n, key, picture);
    setPreview(false);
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
    if (!replaceActivity(merged.node)) { setUsed(null); setIdeaError('We couldn’t add that idea. Your activity is as it was. Try again, or choose another idea.'); return; }
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    const after = JSON.stringify(typeof pos === 'number' ? editor.state.doc.nodeAt(pos)?.toJSON() ?? null : null);
    const from = `${adapted ? 'your adapted version of ' : ''}“${idea.title}”${/[.?!…]$/.test(idea.title) ? '' : '.'}`;
    const mine = merged.replaced ? ` ${merged.replaced === 1 ? 'It replaced' : 'They replaced'} your ${itemNoun(c.kind, merged.replaced)}. You can undo this.`
      : merged.kept ? ` Your ${itemNoun(c.kind, merged.kept)} ${merged.kept === 1 ? 'is' : 'are'} after them.` : '';
    const pictures = merged.pictures ? ' Its pictures stay in the Resource Hub, so add your own.' : '';
    setIdeaError('');
    setUsed({ before, after, text: `Added ${itemNoun(c.kind, merged.added)} from ${from}${mine}${pictures}` });
    recordResourceMetric(idea.activityId, adapted ? 'adapt' : 'copy');
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('.ca-hub-used .btn')?.focus());
  };
  // The ideas button is on the activity in the older form, and in the settings on the right when it is typed on.
  const toIdeasButton = () => (ideasButton.current ?? document.querySelector<HTMLElement>('.el-win .ca-panel-ideas'))?.focus();
  const undoIdea = () => {
    if (!used || !replaceActivity(used.before)) return;
    setUsed(null); setPreview(false);
    // It stays the chosen item, so its settings stay on the right.
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos === 'number') editor.commands.setNodeSelection(pos);
    requestAnimationFrame(toIdeasButton);
  };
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
  const previewWin = previewOpen && <Window title={`Preview: ${ACTIVITY_LABELS[c.kind]}`} size="xl" steady contained className="ca-preview-win" onClose={() => setPreviewOpen(false)}><div className="ca-editor-preview"><div className="ca-preview-bar"><span className="seg small-seg" role="radiogroup" aria-label="Preview"><button type="button" role="radio" aria-checked={!onPaper} className={!onPaper ? 'on' : ''} onClick={() => setOnPaper(false)}>On screen</button><button type="button" role="radio" aria-checked={onPaper} className={onPaper ? 'on' : ''} onClick={() => setOnPaper(true)}>On paper</button></span>{preview && previewState ? <span className="ca-view-as" role="radiogroup" aria-label="View the preview as">{[{ id: 'teacher', name: 'Teacher view' }, ...people.map(p => ({ id: p.id, name: `As ${p.name}` }))].map(v => <button key={v.id} type="button" role="radio" aria-checked={previewRole === v.id} className={previewRole === v.id ? 'on' : ''} onClick={() => setPreviewRole(v.id)}>{v.name}</button>)}</span> : null}{!onPaper && <button className="btn primary small-btn" type="button" onClick={startPreview}>{preview ? 'Start again' : 'Try the activity'}</button>}</div>{issues.length > 0 && <details className="ca-validation" role="status"><summary>{issues.length === 1 ? 'One thing to finish before you can start' : `${issues.length} things to finish before you can start`}</summary><ul>{issues.map((issue, n) => <li key={n}>{issue.message}</li>)}</ul></details>}{error && <p role="alert">{error}</p>}{onPaper && <ActivityPaperPreview node={node.toJSON()} classId={classId} />}{!onPaper && preview && previewState && <div className="ca-preview-screen"><ActivityStage classId={classId} teacher={previewRole === 'teacher'} config={previewRole === 'teacher' ? c : configForLearner(c, previewState, previewRole)} state={previewRole === 'teacher' ? previewState : stateForLearner(c, previewState, previewRole)} selfId={previewRole} send={previewAction} error={error} progressHere /></div>}</div></Window>;
  // Every kind is edited on its own look, as a learner sees it: its words are typed where they are
  // (ActivityTyping), and the rest is in its tab at the right (ActivityPanel).
  // The tab's buttons: the try-out, the paper view and Hub ideas open here.
  const ideaCount = ideas?.length ?? 0;
  useEffect(() => { setIdeaCount(c.id, ideaCount); }, [c.id, ideaCount]);
  useEffect(() => onActivityAsk((what, ed, at) => { if (ed !== editor || typeof getPos !== 'function' || getPos() !== at) return; if (what === 'ideas') setIdeasOpen(true); else if (what === 'maze') setMaking(mazeDraftOf(configFromNode(editor.state.doc.nodeAt(at)!.toJSON()))); else { setOnPaper(what === 'paper'); setPreviewOpen(true); } }), [c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A board game (its parts are squares, on a board of its own shape): the board as learners see it, typed on square by
  // square; who plays, its size, shape, colour and rules are in the edit window (BoardPanel).
  if (c.kind === 'board') {
    const select = () => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number' && !(editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos)) editor.commands.setNodeSelection(pos); };
    return <NodeViewWrapper ref={wrap} className={`ca ca-editor-node block-node ca-editing-board ca-cards-hidden ca-board-typed ${active ? 'is-typing' : ''}`} onMouseDown={(e: React.MouseEvent) => { if (!active && wrap.current?.contains(e.target as HTMLElement)) { if ((e.target as HTMLElement).closest('.ca-board-typing')) { e.preventDefault(); markEditPoint(e.clientX, e.clientY); } setActive(true); select(); } }}>
      <div contentEditable={false}>
        <RestGuard fallback={<p className="hint">{ACTIVITY_LABELS.board}: {issues[0]?.message ?? tapWords('Click to edit.')}</p>}>
          <BoardTyping c={c} people={people} classId={classId} active={active && editor.isEditable} wake={editor.isEditable ? () => setActive(true) : undefined} select={select}
            onText={(n, v) => applyGrid([{ row: n, key: 'title', value: v, doc: { type: 'doc', content: [v ? { type: 'paragraph', content: [{ type: 'text', text: v }] } : { type: 'paragraph' }] } }], 0)}
            onSquare={(n, patch) => itemAttrs(n, patch)} onPicture={(n, picture) => setPicture(n, 'picture', picture)} />
        </RestGuard>
        {issues.length > 0 && <p className="hint ca-rest-missing">Still to do: {issues[0].message}</p>}
        {active && editor.isEditable && <div className="ca-board-foot"><HubIdeasButton count={ideas?.length ?? 0} buttonRef={ideasButton} onOpen={() => setIdeasOpen(true)} /></div>}
        {used && <p className="ca-hub-used" role="status"><span>{used.text}</span><button type="button" className="btn small-btn" onClick={undoIdea}>Undo</button></p>}
        {ideaError && <p className="ca-hub-used ca-hub-failed" role="alert"><span>{ideaError}</span></p>}
        {ideasOpen && ideas && <HubIdeasDrawer kind={c.kind} ideas={ideas} own={ownItems(node.toJSON()).length} classId={classId} lessonId={lessonId} onUse={applyIdea} onClose={() => { setIdeasOpen(false); toIdeasButton(); }} />}
        {previewWin}
      </div>
      <NodeViewContent className="pick-cards ca-rich-items" />
    </NodeViewWrapper>;
  }
  const select = () => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number' && !(editor.state.selection instanceof NodeSelection && editor.state.selection.from === pos)) editor.commands.setNodeSelection(pos); };
  const plain = (v: string): JSONContent => ({ type: 'doc', content: [v ? { type: 'paragraph', content: [{ type: 'text', text: v }] } : { type: 'paragraph' }] });
  return <NodeViewWrapper ref={wrap} data-half={half && VERSIONED_KINDS.includes(c.kind) ? half : undefined} className={`ca ca-editor-node block-node ca-editing-${c.kind} ca-cards-hidden ca-typed ${active ? 'is-typing' : ''}`} onMouseDown={(e: React.MouseEvent) => { if (!active && wrap.current?.contains(e.target as HTMLElement)) { setActive(true); select(); } }}
    // A click anywhere on the activity chooses it, so its edit window opens: also the first click, before the lesson has the cursor.
    onClick={(e: React.MouseEvent) => { const t = e.target as HTMLElement, pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos !== 'number' || !t.closest('.ca-typing') || t.closest('button, textarea, input')) return; const sel = editor.state.selection; /* The activity itself, never a cursor in its cards, which are not on show: typing there would be lost from sight. */ if (!editor.isFocused || !(sel instanceof NodeSelection && sel.from === pos)) editor.chain().focus(undefined, { scrollIntoView: false }).setNodeSelection(pos).run(); }}>
    <div contentEditable={false}>
      <RestGuard fallback={<p className="hint">{ACTIVITY_LABELS[c.kind]}: {issues[0]?.message ?? tapWords('Click to edit.')}</p>}>
        <ActivityTyping c={c} half={half && VERSIONED_KINDS.includes(c.kind) ? half : undefined} classId={classId} active={editor.isEditable} chosen={chosenPart} select={() => { setActive(true); select(); }}
          onChoose={part => choosePart(c.id, part)} onWhole={settings}
          onText={(part, v) => applyGrid(c.kind === 'goFish' && part.key === 'match' ? fishRename(c.items, part.row, v) : [{ row: part.row, key: part.key, value: v, ...(part.key === 'title' || part.key === 'text' ? { doc: plain(v) } : {}) }], 0)} />
      </RestGuard>
      {issues.length > 0 && <p className="hint ca-rest-missing">Still to do: {(blankMaze && issues.find(x => x.field === 'maze') || issues[0]).message}</p>}
      {used && <p className="ca-hub-used" role="status"><span>{used.text}</span><button type="button" className="btn small-btn" onClick={undoIdea}>Undo</button></p>}
      {ideaError && <p className="ca-hub-used ca-hub-failed" role="alert"><span>{ideaError}</span></p>}
      {ideasOpen && ideas && <HubIdeasDrawer kind={c.kind} ideas={ideas} own={ownItems(node.toJSON()).length} classId={classId} lessonId={lessonId} onUse={applyIdea} onClose={() => { setIdeasOpen(false); toIdeasButton(); }} />}
      {previewWin}
      {making && <MazeMaker start={making} mode={blankMaze ? 'new' : c.settings.maze ? 'change' : 'older'} onAdd={d => { applyMaze(d); setMaking(null); setActive(true); }} onCancel={() => setMaking(null)} />}
    </div>
    <NodeViewContent className="pick-cards ca-rich-items" />
  </NodeViewWrapper>;
}

// If an unfinished activity can't be drawn yet, the at-rest look falls back to its note instead of breaking the task.
class RestGuard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const isChosen = (sel: Selection) => sel instanceof NodeSelection && sel.node.type.name === 'communicativeActivity';
export const CommunicativeActivity = Node.create({
  name: 'communicativeActivity', group: 'block', content: 'pickCard+', defining: true, isolating: true, draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'cue' }, sealed: { default: false }, instruction: { default: '' }, settings: { default: {} } }),
  parseHTML: () => [{ tag: 'div[data-communicative-activity]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-communicative-activity': '' }), 0],
  addNodeView: () => ReactNodeViewRenderer(ActivityEditorView),
  // A chosen activity is typed on in its own boxes. Keys pressed with no box open never write over it or the task.
  addProseMirrorPlugins: () => [new Plugin({ props: {
    handleTextInput: (view) => isChosen(view.state.selection),
    handleKeyDown: (view, e) => { if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'a' || !isChosen(view.state.selection)) return false; e.preventDefault(); return true; },
  } })],
});
// An activity added from the menu opens ready to edit, over its example. The board is typed on as it is.
const EDIT_NOW = new Set<string>();
// A language maze added from the menu opens Make a maze straight away.
const MAKE_MAZE_NOW = new Set<string>();
/** Puts a new activity in the task, open to edit. */
// What was just added is brought into sight: the cursor goes after it, and a tall activity would start below the page.
function showAdded(e: NodeViewProps['editor'], id: string) {
  window.setTimeout(() => {
    if (e.isDestroyed) return;
    let at = -1;
    e.state.doc.descendants((n, pos) => { if (at < 0 && n.type.name === 'communicativeActivity' && n.attrs.id === id) at = pos; return at < 0; });
    const box = at < 0 ? null : e.view.nodeDOM(at);
    if (box instanceof HTMLElement) box.scrollIntoView({ block: 'nearest' });
  }, 80);
}
function addActivity(e: NodeViewProps['editor'], kind: ActivityKind, node: ReturnType<typeof newCommunicativeActivity>) {showAdded(e,node.attrs.id);if(kind==='languageMaze')MAKE_MAZE_NOW.add(node.attrs.id);if(kind!=='board')EDIT_NOW.add(node.attrs.id);const sel=e.state.selection;/* A chosen activity (its edit window is open) is never replaced: the new one goes after it. */if(sel instanceof NodeSelection&&sel.node.type.name==='communicativeActivity')return e.chain().focus().insertContentAt(sel.to,[node,{type:'paragraph'}]).run();const {$from}=sel;for(let depth=1;depth<=$from.depth;depth++)if($from.node(depth).type.name==='communicativeActivity')return e.chain().focus().insertContentAt($from.after(depth),[node,{type:'paragraph'}]).run();return e.chain().focus().insertContent([node,{type:'paragraph'}]).run();}
export const COMMUNICATIVE_INSERTS = OFFERED_KINDS.map(kind => ({ key: `activity-${kind}`, label: ACTIVITY_LABELS[kind], hint: defaults[kind], group: 'Blocks' as const, run: (e: NodeViewProps['editor']) => addActivity(e, kind, newCommunicativeActivity(kind)) }));
/** Cue cards that start as a pair, for an information gap: Learner A's and Learner B's cards hold different facts. */
export const CUE_PAIR_INSERT = { key: 'activity-cue-pair', label: 'Information gap', hint: 'Two cue cards. Learner A and Learner B each have different information', group: 'Blocks' as const, run: (e: NodeViewProps['editor']) => addActivity(e, 'cue', newCuePair()) };
