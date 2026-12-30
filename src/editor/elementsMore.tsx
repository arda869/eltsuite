import { later } from '../components/later';
import { FIXED_KINDS, isTypedKind } from '../communicative/activityParts';
import { askDesk, hasDesk } from '../devices/ask';
import { tr } from '../lib/terms';
import { elementAct, registerElement, type BarChoice } from './elementKinds';
import { addPartLabel, askActivity, choosePart, mazeOwnsItems } from '../communicative/activityParts';
import { BOARD_SHAPES, boardCount, boardSettingsWith, resizeBoardAt } from '../communicative/BoardPanel';
import { addFishSet, applyGridAt } from '../communicative/activityEdits';
import { FISH_SETS, fishSets } from '../communicative/goFish';
import { gridColumns } from '../communicative/ItemGrid';
import { boardStyleOf, configFromNode, isBlankMaze, type BoardStyle } from '../communicative/model';
import { PICK_MODES, RandomPickPanel } from './RandomPick';
import { ACTIVITY_LABELS, type ActivityKind } from '../communicative/model';

const CommunicativePanel = later(() => import('../communicative/ActivityPanel').then((m) => m.CommunicativePanel), true);

// Elements whose own files belong to other work in progress: they get the shared bar from here, so
// their insides stay as they are.

registerElement('randomPick', {
  name: 'Random pick',
  within: true,
  choices: ({ node, update, pos }) => [
    { type: 'seg', label: 'Show as', quick: true, value: String(node.attrs.mode ?? 'cards'), options: PICK_MODES.map((m) => ({ value: m.key, label: m.label })), set: (v) => update({ mode: v }) },
    { type: 'button', label: 'Edit the cards', quick: true, tip: 'Open the cards below to edit them and add pictures and questions', run: () => elementAct(pos, 'cards') },
  ],
  Panel: RandomPickPanel,
  // A new pack has nothing on its cards yet: its settings open, where the cards are typed.
  empty: (node) => !node.textContent.trim() && node.content.content.every((c) => !String(c.attrs.title ?? '').trim()),
});

registerElement('communicativeActivity', {
  name: (n) => ACTIVITY_LABELS[n.attrs.kind as ActivityKind] ?? 'Communicative activity',
  within: true,
  // An activity's words are typed on the activity itself; the rest is in its tab. The two used most are
  // on its small bar too: a board's next square and its shape; for the others one more card, and As a learner.
  placesChoices: true,
  choices: ({ editor, node, pos, update }) => {
    const kind = node.attrs.kind as ActivityKind;
    const rest: BarChoice[] = [
      ...(hasDesk() ? [{ type: 'button' as const, label: tr('As a learner'), quick: kind !== 'board', tip: 'Learner A and Learner B, on a device each. Nothing is saved', run: () => askDesk({ roles: 2, at: String(node.attrs.id ?? '') }) }] : []),
      { type: 'button', label: 'See it on paper', run: () => askActivity(editor, pos, 'paper') },
    ];
    if (kind === 'board') {
      const { count, max } = boardCount(node);
      return [
        { type: 'button', label: 'Add a square', quick: true, disabled: count >= max, run: () => void resizeBoardAt(editor, pos, node, count + 1) },
        { type: 'select', label: 'Shape', quick: true, value: boardStyleOf(configFromNode(node.toJSON()).settings.boardStyle), options: BOARD_SHAPES.map(([value, label]) => ({ value, label })), set: (v) => update({ settings: boardSettingsWith(node, { boardStyle: v as BoardStyle }) }) },
        ...rest,
      ];
    }
    if (!isTypedKind(kind)) return [];
    if (FIXED_KINDS.includes(kind)) return rest;
    const c = configFromNode(node.toJSON());
    // A maze is made, and made again, in Make a maze.
    if (kind === 'languageMaze' && mazeOwnsItems(c)) return [{ type: 'button', label: isBlankMaze(c) ? 'Make the maze' : 'Change the maze', quick: true, run: () => askActivity(editor, pos, 'maze') }, ...rest];
    // Go fish grows by whole families of four cards.
    if (kind === 'goFish') return [
      { type: 'button', label: addPartLabel(kind), quick: true, disabled: fishSets(c.items).length >= FISH_SETS.max, run: () => choosePart(c.id, { row: addFishSet(editor, pos, c.items), key: 'match' }) },
      ...rest,
    ];
    return [
      { type: 'button', label: addPartLabel(kind), quick: true, run: () => { applyGridAt(editor, pos, kind, [], 1); choosePart(c.id, { row: c.items.length, key: gridColumns(kind)[0]?.key ?? 'title' }); } },
      ...rest,
    ];
  },
  Panel: CommunicativePanel,
  hasPanel: (n) => n.attrs.kind === 'board' || isTypedKind(n.attrs.kind as ActivityKind),
});
