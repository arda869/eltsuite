import { useEffect, useRef, useState } from 'react';
import { keyLabel, typingIn } from '../lib/keys';
import { COMMANDS, fullScreenOnly, useKeys } from '../lib/shortcuts';
import { useAuth } from '../lib/auth';
import { onPeople } from './messagesList';
import { Window } from './Window';

// One "Keyboard shortcuts" panel for the whole app: ? (when not typing) or Ctrl+/ (⌘/ on a Mac)
// anywhere. It lists what works where, with the keys of this computer, and opens on the place
// you are in. Mounted once, by AskHost. openShortcuts() opens it from a menu.

type Row = [keys: string[], what: string];
type Place = { id: string; title: string; note?: string; rows: Row[] };

// The Calendar's own keys. Its ? (pages/timetable/Pop.tsx) lists them on their own.
export const CALENDAR_KEYS: Row[] = [
  [['T'], 'Today'],
  [['J', 'N'], 'Next day, week or month'],
  [['K', 'P'], 'The one before'],
  [['D'], 'Day view'],
  [['3'], '3-day view'],
  [['W'], 'Week view'],
  [['M'], 'Month view'],
  [['A'], 'Schedule view'],
  [['C'], 'Add a class or meeting'],
  [['E'], 'Edit the open session'],
  [['Delete', 'Backspace'], 'Take out the open session'],
  [['Esc'], 'Close'],
  [['?'], 'These shortcuts'],
];

const PLACES: Place[] = [
  {
    id: 'writing',
    title: 'Writing',
    note: 'Lessons, documents, notes, Reading Journal notes and messages.',
    rows: [
      [['Mod+B'], 'Bold'],
      [['Mod+I'], 'Italic'],
      [['Mod+U'], 'Underline'],
      [['Mod+Shift+S'], 'Strikethrough'],
      [['Mod+Shift+H'], 'Highlight'],
      [['Mod+\\'], 'Clear text formatting'],
      [['Mod+Alt+0'], 'Normal text'],
      [['Mod+Alt+1', 'Mod+Alt+2', 'Mod+Alt+3'], 'Heading 1, 2 or 3 (a lesson’s Heading is Heading 3)'],
      [['Mod+Shift+8'], 'Bulleted list'],
      [['Mod+Shift+7'], 'Numbered list'],
      [['Tab', 'Shift+Tab'], 'Indent or outdent a list item'],
      [['Alt+F10'], 'From a field in the settings to its formatting bar, then the arrow keys. Esc goes back'],
      [['Shift+Enter'], 'New line in the same paragraph'],
      [['Mod+Z'], 'Undo'],
      [['Mod+Shift+Z', 'Mod+Y'], 'Redo'],
      [['Mod+Shift+V'], 'Paste as plain text'],
      [['Mod+K'], 'Link the selected words (lessons and documents)'],
      [['Mod+F'], 'Find and replace (lessons and documents)'],
      [['Mod+H'], 'Replace (lessons and documents)'],
      [['Mod+Enter'], 'Page break (lessons and documents)'],
      [['Alt+Up', 'Alt+Down'], 'Move the paragraph or box up or down (lessons and documents)'],
    ],
  },
  {
    id: 'insert',
    title: 'Adding and tagging',
    rows: [
      [['/'], 'Add a question, list, picture or box, then type to find it'],
      [['Mod+Alt+N'], 'Add an empty task after the one you’re in (lessons)'],
      [['@'], 'Tag someone'],
      [['Up', 'Down'], 'Move in the list'],
      [['Enter'], 'Choose'],
      [['Tab'], 'Next box in a list of pairs, words or options, then a new row'],
      [['Right'], 'At the end of a row, go to its buttons'],
      [['Mod+Shift+Backspace'], 'Remove the row you’re typing in'],
      [['Esc'], 'Close the list'],
    ],
  },
  {
    id: 'messages',
    title: 'Messages and comments',
    rows: [
      [['Enter'], 'Send or post: messages, discussions, boards and comments (in Messages unless you turned it off in Settings)'],
      [['Shift+Enter'], 'New line'],
      [['Mod+Enter'], 'Send a message with formatting on'],
    ],
  },
  {
    id: 'teaching',
    title: 'Teaching a lesson',
    note: 'While teaching, when you’re not typing.',
    rows: [
      [['Left', 'Right'], 'Previous or next task (the class moves too when Follow me is on)'],
      [['S'], 'Follow me: learners move with you, or stop'],
      [['R'], 'Show the next answer (again at the end to hide)'],
      [['Shift+R'], 'Show the answers, or hide them'],
      [['H'], 'Hide the answers again'],
      [['Shift+H'], 'Hide or show this task'],
      [['L'], 'Lock or unlock this task'],
      [['C'], 'Show or hide the class panel'],
      [['N'], 'Teacher’s notes'],
      [['T'], 'Start a timer, or stop it'],
      [['A'], 'Tell your class'],
      [['F'], 'Full screen, or back'],
      [['Mod+Shift+P'], 'See it as a learner'],
      [['Esc'], 'Leave As a learner'],
    ],
  },
  {
    id: 'menus',
    title: 'Menus and drop-downs',
    rows: [
      [['Up', 'Down'], 'Move'],
      [['Home', 'End'], 'First or last'],
      [['Enter'], 'Choose'],
      [['Esc'], 'Close, and go back to where you were'],
      [['A–Z'], 'Jump to an item, or type to find in long lists'],
    ],
  },
  { id: 'calendar', title: 'Calendar', note: 'On the Calendar, when you’re not typing.', rows: CALENDAR_KEYS.slice(0, -2) },
  {
    id: 'calls',
    title: 'Calls',
    note: 'When you’re not typing.',
    rows: [
      [['Mod+D'], 'Microphone on or off'],
      [['Mod+E'], 'Camera on or off'],
    ],
  },
  {
    id: 'sound',
    title: 'Media Editor',
    note: 'Press ? in the Media Editor for all of its keys.',
    rows: [
      [['Space'], 'Play or pause'],
      [['Mod+Z'], 'Undo'],
      [['Mod+B'], 'Split at the playhead'],
      [['Mod+S'], 'Save'],
    ],
  },
  {
    id: 'documents',
    title: 'Collab documents',
    rows: [
      [['Mod+Alt+M'], 'Comment on the selected words'],
      [['Tab'], 'Go to the next tab stop (at the start of a line: indent the paragraph)'],
      [['Shift+Tab'], 'Back a tab stop'],
      [['Mod+K'], 'Link the selected words'],
    ],
  },
  {
    id: 'paper',
    title: 'Lessons on paper',
    note: 'The breaks work in the Paper view, with a task selected and not while typing in it.',
    rows: [
      [['Mod+Alt+P'], 'Paper view, or back to the screen'],
      [['Mod+Shift+Enter'], 'Start the task in the next column'],
      [['Mod+Enter'], 'Start the task on a new page'],
    ],
  },
  {
    id: 'video',
    title: 'Videos',
    note: 'With the video selected. Press ? on a video for the full list.',
    rows: [
      [['Space', 'K'], 'Play or pause'],
      [['J', 'L'], 'Back or on 10 seconds'],
      [['Left', 'Right'], 'Back or on 5 seconds'],
      [['C'], 'Captions on or off'],
      [['H'], 'Hide or show the picture'],
      [['M'], 'Sound on or off'],
      [['A', 'B'], 'Mark the start and end of a loop'],
      [['F'], 'Full screen'],
    ],
  },
  {
    id: 'flashcards',
    title: 'Studying flashcards',
    rows: [
      [['Space'], 'Turn the card over'],
      [['1', 'Left'], 'Still learning'],
      [['2', 'Right'], 'I know it'],
      [['1', '2', '3', '4'], 'Choose an answer in Practise'],
      [['Enter'], 'Check, or go on'],
    ],
  },
  {
    id: 'everywhere',
    title: 'Everywhere',
    rows: [
      [['?', 'Mod+/'], 'Show these shortcuts'],
      [['Esc'], 'Close the menu or window on top'],
    ],
  },
];

// The shortcuts teachers can change, with their own keys.
function changeable(keys: Record<string, string>): Place[] {
  const rows = (g: string) => COMMANDS.filter((c) => c.group === g).map((c): Row => [[keys[c.id] || c.def], (g === 'Go to' ? `Go to ${c.label}` : g === 'Make' ? `Make ${c.label.replace(/^A new/, 'a new')}` : c.label) + (fullScreenOnly(keys[c.id] || c.def) ? ' (in full screen)' : '')]);
  return [
    { id: 'go', title: 'Going places', note: 'Press the keys one after the other, on start pages and lists. They don’t work inside a lesson, a document or a file. Change them in Settings.', rows: [...rows('Go to'), ...rows('Everywhere')] },
    { id: 'make', title: 'Making things', note: 'Press the keys one after the other, on start pages and lists.', rows: rows('Make') },
  ];
}

// Learners see what they can use: writing, messages, calls, videos and practising.
const LEARNER_PLACES = ['writing', 'messages', 'menus', 'calls', 'video', 'flashcards', 'everywhere'];
const bare = (rows: Row[]) => rows.map(([k, what]): Row => [k, what.replace(/ \((a lesson|lessons|in Messages).*\)$/, '')]);
const forLearners = PLACES.filter((p) => LEARNER_PLACES.includes(p.id)).map((p): Place => ({ ...p, ...(p.id === 'writing' ? { note: 'Documents, notes and messages.' } : {}), rows: bare(p.rows) }));

// A page can say which place to open on: <html data-keys="teaching">.
function hereFirst(): string {
  const set = document.documentElement.dataset.keys;
  if (set && PLACES.some((x) => x.id === set)) return set;
  const p = window.location.pathname;
  if (p.includes('/lesson/')) return 'writing';
  if (onPeople(p)) return 'messages';
  if (p.startsWith('/doc/')) return 'documents';
  if (p === '/timetable') return 'calendar';
  return 'go';
}

// The menus of the editor that is open (a lesson or a Collab document), with their shortcuts as the
// menus show them: the panel lists them first, so it shows the same entries as the menus.
type MenuGroup = { title: string; rows: [hint: string, what: string][] };
let menuGroups: (() => MenuGroup[]) | null = null;
export function setMenuShortcuts(groups: (() => MenuGroup[]) | null) {
  menuGroups = groups;
}

let opener: ((place?: string) => void) | null = null;
export function openShortcuts(place?: string) {
  opener?.(place);
}

export function ShortcutsHost() {
  const [open, setOpen] = useState<string | null>(null);
  const keys = useKeys();
  const learner = useAuth().profile?.role === 'learner';
  const back = useRef<HTMLElement | null>(null);
  useEffect(() => {
    opener = (place) => {
      back.current = document.activeElement as HTMLElement | null;
      setOpen(place ?? hereFirst());
    };
    const key = (e: KeyboardEvent) => {
      // A place with keys of its own (the sound editor) answers first.
      if (e.defaultPrevented) return;
      const mod = e.metaKey || e.ctrlKey;
      const slash = mod && !e.altKey && (e.key === '/' || e.code === 'Slash');
      const question = e.key === '?' && !mod && !e.altKey && !typingIn(e.target);
      if (!slash && !question) return;
      e.preventDefault();
      setOpen((o) => {
        if (o) return null;
        back.current = document.activeElement as HTMLElement | null;
        return hereFirst();
      });
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      opener = null;
    };
  }, []);
  const close = () => {
    setOpen(null);
    const el = back.current;
    back.current = null;
    window.setTimeout(() => el?.isConnected && el.focus({ preventScroll: true }), 0);
  };
  if (!open) return null;
  const menus: Place[] = (menuGroups?.() ?? []).filter((g) => g.rows.length).map((g) => ({ id: 'menu-' + g.title, title: g.title, rows: g.rows.map(([hint, what]): Row => [[hint], what]) }));
  const all = learner ? forLearners : [...changeable(keys), ...PLACES];
  const first = all.find((p) => p.id === open);
  const order = menus.length && (open === 'menus' || open === 'writing' || open === 'documents') ? [...menus, ...all] : first ? [first, ...all.filter((p) => p !== first)] : all;
  return (
    <Window steady title="Keyboard shortcuts" size="xl" className="sc-panel" initial="window" onClose={close}
      headActions={!learner && <a className="btn link small-btn" href="/settings#set-keyboard-shortcuts" onClick={() => setOpen(null)}>Change shortcuts</a>}>
        <div className="sc-cols" tabIndex={0} aria-label="Shortcuts by place">
          {order.map((p) => (
            <section key={p.id} className="sc-place" aria-labelledby={'sc-' + p.id}>
              <h3 id={'sc-' + p.id}>{p.title}</h3>
              {p.note && <p className="hint">{p.note}</p>}
              <dl>
                {p.rows.map(([keys, what]) => (
                  <div key={what} className="sc-row">
                    <dt>
                      {keys.map((k, i) => (
                        <span key={k} className="sc-keys">
                          {i > 0 && <span className="sc-or">or</span>}
                          {k.split(' ').map((x, j) => <span key={j}>{j > 0 && <span className="sc-or">then</span>}<kbd>{keyLabel(x)}</kbd></span>)}
                        </span>
                      ))}
                    </dt>
                    <dd>{what}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
    </Window>
  );
}
