import { isMac, keyLabel, typingIn } from './keys';
import { comboOf, covered, placeNow } from './shortcuts';
import { SHORTCUTS, keysOf, type PlaceId, type ShortcutId } from './shortcutTable';

// Keys that worked until the shortcuts were made anew. For 60 days, pressing one says once where its action is now.
// A key the browser uses has gone straight back to it, so it isn't here. Nothing is ever taken from the browser or the page.
const UNTIL = Date.UTC(2027, 1, 26);
type Old = { at: PlaceId[] | 'all'; key: string; say: string };
const button = (at: PlaceId[], keys: Record<string, string>): Old[] => Object.entries(keys).map(([key, say]) => ({ at, key, say }));
export const OLD_KEYS: Old[] = [
  { at: 'all', key: 'Mod+/', say: 'Press ? to see the shortcuts, when you’re not writing.' },
  { at: 'all', key: 'Alt+/', say: 'Search the menus is in the menus at the top.' },
  { at: 'all', key: 'Mod+\\', say: 'Clear text formatting is in the Format menu.' },
  { at: ['start', 'chats'], key: '/', say: `Press ${keyLabel('Mod+K')} to search everything, or click the find box.` },
  { at: ['lesson'], key: 'Mod+Alt+N', say: 'Press N in the task list to add a task.' },
  { at: ['lesson'], key: 'Mod+Alt+P', say: 'Paper view is in the View menu.' },
  { at: ['collab', 'lesson', 'pdf', 'marking'], key: 'Mod+Alt+M', say: 'To comment, press the button beside the words you choose.' },
  { at: ['collab'], key: 'Mod+Alt+F', say: 'Footnote is in the Insert menu.' },
  { at: ['collab'], key: 'Mod+Alt+D', say: 'Endnote is in the Insert menu.' },
  ...button(['teaching'], {
    R: 'Hold Shift and press R to show the next answer.', S: 'Follow me is a button in the bar now.', L: 'Lock is a button beside the task now.',
    C: 'The class panel has a button in the bar.', N: 'Teacher’s notes open with their button now.', T: 'The timer is a button in the bar now.',
    A: 'Tell your class is a button now, in Class tools.', 'Shift+H': 'Hide the task with its button now.',
  }),
  ...button(['calendar'], {
    C: 'Press N to add something to the Calendar.', J: 'Press → for the next one.', K: 'Press ← for the one before.', P: 'Press ← for the one before.',
    E: 'Open the session and press Edit.', 3: '3 days is in the list of views.', A: 'Schedule is in the list of views.',
  }),
  ...button(['media'], {
    'Mod+B': 'Press S to split.', T: 'Add a script line from the Add menu.', G: 'Add silence from the Add menu.', F: 'Drag the corner of a clip to fade it.', L: 'Loop has a button beside Play.',
    M: 'Mute a track with its button.', Z: 'Zoom to the selection has a button beside the zoom.', C: 'Add a caption from the Add menu.',
    ',': 'Press ← to go back 1 second.', '.': 'Press → to go on 1 second.', '[': 'Press ← to go back 1 second.', ']': 'Press → to go on 1 second.',
  }),
  ...button(['pdf'], { W: 'Edit text is in the Tools list now.', S: 'Shapes are in the Add button.' }),
  ...button(['flashcards'], { S: 'Star a card with its button.' }),
  ...button(['writing', 'collab', 'lesson'], isMac ? {} : { 'Mod+.': 'Superscript is in the Format menu.', 'Mod+,': 'Subscript is in the Format menu.', 'Mod+Shift+Backspace': 'Remove a row with the × at its end.' }),
  ...button(['notebook'], { 'Alt+P': 'The pointer has a button in the toolbar.' }),
];
const seenKey = 'll.keys.told';
const seen = (): string[] => { try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; } };
export const toldOnce = (key: string): boolean => {
  const list = seen();
  if (list.includes(key)) return true;
  try { localStorage.setItem(seenKey, JSON.stringify([...list, key])); } catch { /* it may come again */ }
  return false;
};
/** What to say about this key press, or nothing. */
export function oldKey(e: KeyboardEvent, now = Date.now()): string {
  if (now > UNTIL || e.defaultPrevented || e.repeat) return '';
  const combo = comboOf(e);
  if (!combo) return '';
  const alone = !/Mod\+|Alt\+|Ctrl\+/.test(combo), at = placeNow();
  if (alone && (typingIn(e.target) || typingIn(document.activeElement) || covered() || (e.target as Element | null)?.closest?.('[role="menu"], [role="listbox"]'))) return '';
  const old = OLD_KEYS.find((o) => o.key === combo && (o.at === 'all' || o.at.some((x) => at.includes(x))));
  // The key does something else here now.
  if (!old || (Object.keys(SHORTCUTS) as ShortcutId[]).some((id) => SHORTCUTS[id].places.some((x) => at.includes(x)) && keysOf(id, isMac).includes(combo))) return '';
  return toldOnce((old.at === 'all' ? 'all' : old.at[0]) + ' ' + old.key) ? '' : old.say;
}
