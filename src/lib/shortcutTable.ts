// Every keyboard shortcut in ELT Suite, in one list. The keys themselves (lib/shortcuts.ts: pressed), the lists that G
// and N open, Settings, the ? panel, the tips on buttons and the menus all read it, so none of them can disagree.
//
// The rules (test/shortcuts.test.mjs checks them):
// – The same thing has the same key in every app.
// – Ctrl (⌘ on a Mac) only with keys every computer already has, and Ctrl+K. A key the browser uses is never taken,
//   unless it is in KEPT.
// – Never Ctrl+Alt: it types letters on Turkish, Polish, French and German keyboards.
// – A letter alone works only where nobody is writing, never with a window open over the page, and one switch in
//   Settings turns them all off. Shift and a letter is for what the class can see or hear.
// – Learners have no letters, except in flashcards, games and players.

export type PlaceId = 'everywhere' | 'start' | 'calendar' | 'files' | 'writing' | 'lesson' | 'paper' | 'collab' | 'marking' | 'teaching' | 'calls'
  | 'quizHost' | 'pdf' | 'pdfShow' | 'notebook' | 'media' | 'player' | 'flashcards' | 'flashset' | 'games' | 'chats';
export type Shortcut = {
  places: PlaceId[];
  label: string;
  /** Any one of these. On a Mac, `mac` where the keys are others. */
  keys: string[];
  mac?: string[];
  /** Keys that work too and are not worth a line. */
  also?: string[];
  /** Learners have it too. */
  all?: true;
  /** Something the class sees or hears: Shift and a letter, or a key that can only show less. */
  toClass?: 'more' | 'less';
  /** Typed in the text, or a key the browser and the menus work themselves: listed, never run from here. */
  listed?: true;
};

const T = <K extends string>(t: Record<K, Shortcut>) => t;
export const SHORTCUTS = T({
  // Everywhere
  search: { places: ['everywhere'], label: 'Search', keys: ['Mod+K'], all: true },
  shortcuts: { places: ['everywhere'], label: 'The shortcuts for this place', keys: ['?'], all: true },
  close: { places: ['everywhere'], label: 'Close or go back', keys: ['Esc'], all: true, listed: true },
  // Start pages and lists
  go: { places: ['start'], label: 'Go to…', keys: ['G'] },
  make: { places: ['start', 'lesson'], label: 'New…', keys: ['N'] },
  move: { places: ['files'], label: 'Move from file to file', keys: ['Up', 'Down', 'Left', 'Right'], listed: true },
  choose: { places: ['files'], label: 'Choose a file', keys: ['Space'], listed: true },
  open: { places: ['files'], label: 'Open it', keys: ['Enter'], listed: true },
  all: { places: ['files'], label: 'Choose all', keys: ['Mod+A'] },
  rename: { places: ['files'], label: 'Rename', keys: ['F2'] },
  remove: { places: ['files', 'calendar', 'media'], label: 'Delete', keys: ['Delete'], also: ['Backspace'] },
  cut: { places: ['files', 'media'], label: 'Cut, to move it', keys: ['Mod+X'] },
  paste: { places: ['files', 'media'], label: 'Paste here', keys: ['Mod+V'] },
  // Calendar
  today: { places: ['calendar'], label: 'Today', keys: ['T'] },
  day: { places: ['calendar'], label: 'Day', keys: ['D'] },
  week: { places: ['calendar'], label: 'Week', keys: ['W'] },
  month: { places: ['calendar'], label: 'Month', keys: ['M'] },
  // Writing
  bold: { places: ['writing'], label: 'Bold', keys: ['Mod+B'], all: true, listed: true },
  italic: { places: ['writing'], label: 'Italic', keys: ['Mod+I'], all: true, listed: true },
  underline: { places: ['writing'], label: 'Underline', keys: ['Mod+U'], all: true, listed: true },
  link: { places: ['writing'], label: 'Link the chosen words', keys: ['Mod+K'], all: true },
  undo: { places: ['writing', 'pdf', 'notebook', 'media'], label: 'Undo', keys: ['Mod+Z'], all: true },
  redo: { places: ['writing', 'pdf', 'notebook', 'media'], label: 'Redo', keys: ['Mod+Shift+Z', 'Mod+Y'], mac: ['Mod+Shift+Z'], all: true },
  pastePlain: { places: ['writing'], label: 'Paste without formatting', keys: ['Mod+Shift+V'], all: true, listed: true },
  numbered: { places: ['writing'], label: 'Numbered list', keys: ['Mod+Shift+7'], all: true, listed: true },
  bulleted: { places: ['writing'], label: 'Bulleted list', keys: ['Mod+Shift+8'], all: true, listed: true },
  checklist: { places: ['writing'], label: 'Checklist', keys: ['Mod+Shift+9'], all: true, listed: true },
  heading: { places: ['writing'], label: 'Make the line a heading (at the start of the line)', keys: ['# Space'], listed: true },
  add: { places: ['writing'], label: 'Add anything', keys: ['/'], listed: true },
  tag: { places: ['writing'], label: 'Tag someone', keys: ['@'], all: true, listed: true },
  indent: { places: ['writing'], label: 'Indent', keys: ['Tab'], all: true, listed: true },
  outdent: { places: ['writing'], label: 'Less indent', keys: ['Shift+Tab'], all: true, listed: true },
  newLine: { places: ['writing', 'chats'], label: 'New line', keys: ['Shift+Enter'], all: true, listed: true },
  moveUp: { places: ['writing', 'flashset', 'pdf'], label: 'Move up', keys: ['Alt+Up'], mac: ['Ctrl+Mod+Up'], all: true },
  moveDown: { places: ['writing', 'flashset', 'pdf'], label: 'Move down', keys: ['Alt+Down'], mac: ['Ctrl+Mod+Down'], all: true },
  toBar: { places: ['writing'], label: 'From a field in the settings to its formatting bar', keys: ['Alt+F10'], listed: true },
  // Files
  save: { places: ['lesson', 'collab', 'pdf', 'notebook', 'flashset', 'media'], label: 'Save now', keys: ['Mod+S'], all: true },
  print: { places: ['lesson', 'collab', 'pdf', 'notebook'], label: 'Print', keys: ['Mod+P'], all: true },
  find: { places: ['lesson', 'collab', 'pdf', 'notebook'], label: 'Find (press again for the browser’s own)', keys: ['Mod+F'], all: true },
  pageBreak: { places: ['collab', 'paper'], label: 'Page break', keys: ['Mod+Enter'], all: true },
  columnBreak: { places: ['paper'], label: 'Start the task in the next column', keys: ['Mod+Shift+Enter'] },
  comment: { places: ['marking', 'pdf'], label: 'Comment on the chosen words', keys: ['C'] },
  // In class
  next: { places: ['teaching', 'pdfShow'], label: 'Next', keys: ['Right', 'PageDown'] },
  quizNext: { places: ['quizHost'], label: 'Go on, between questions', keys: ['Right', 'PageDown', 'Space', 'Enter'] },
  previous: { places: ['teaching', 'pdfShow'], label: 'Previous', keys: ['Left', 'PageUp'] },
  nextAnswer: { places: ['teaching', 'pdfShow', 'quizHost'], label: 'Show the next answer', keys: ['Shift+R'], toClass: 'more' },
  hideAnswers: { places: ['teaching', 'pdfShow'], label: 'Hide the answers', keys: ['H'], toClass: 'less' },
  fullScreen: { places: ['teaching', 'player'], label: 'Full screen', keys: ['F'], all: true },
  mute: { places: ['calls'], label: 'Microphone off', keys: ['Shift+M'], toClass: 'less' },
  camera: { places: ['calls'], label: 'Camera on or off', keys: ['Shift+V'], toClass: 'more' },
  before: { places: ['calendar', 'flashcards'], label: 'Previous', keys: ['Left'], all: true },
  after: { places: ['calendar', 'flashcards'], label: 'Next', keys: ['Right'], all: true },
  // Recordings and videos
  play: { places: ['media', 'player'], label: 'Play or pause', keys: ['Space'], all: true },
  back: { places: ['media', 'player'], label: 'Back', keys: ['Left'], all: true },
  on: { places: ['media', 'player'], label: 'On', keys: ['Right'], all: true },
  backMore: { places: ['media'], label: 'Back 5 seconds', keys: ['Shift+Left'] },
  onMore: { places: ['media'], label: 'Forward 5 seconds', keys: ['Shift+Right'] },
  // Without these nobody could cut to the tenth of a second with the keyboard alone.
  backTenth: { places: ['media'], label: 'Back a tenth of a second', keys: [','] },
  onTenth: { places: ['media'], label: 'Forward a tenth of a second', keys: ['.'] },
  toStart: { places: ['media', 'player'], label: 'To the start', keys: ['Home'], all: true },
  toEnd: { places: ['media', 'player'], label: 'To the end', keys: ['End'], all: true },
  louder: { places: ['player'], label: 'Louder', keys: ['Up'], all: true },
  quieter: { places: ['player'], label: 'Quieter', keys: ['Down'], all: true },
  record: { places: ['media'], label: 'Record, or stop', keys: ['R'] },
  split: { places: ['media'], label: 'Split', keys: ['S'] },
  duplicate: { places: ['media'], label: 'Duplicate', keys: ['D'] },
  marker: { places: ['media'], label: 'Marker (recordings)', keys: ['P'] },
  partStart: { places: ['media'], label: 'The part starts here', keys: ['I'] },
  partEnd: { places: ['media'], label: 'The part ends here', keys: ['O'] },
  playPart: { places: ['media'], label: 'Play the part', keys: ['Shift+Space'] },
  wholePart: { places: ['media'], label: 'Choose everything', keys: ['Mod+A'] },
  copyClip: { places: ['media'], label: 'Copy', keys: ['Mod+C'] },
  closeGap: { places: ['media'], label: 'Delete and close the gap', keys: ['Shift+Delete'], also: ['Shift+Backspace'] },
  zoomIn: { places: ['media'], label: 'Zoom in', keys: ['+'], also: ['='] },
  zoomOut: { places: ['media'], label: 'Zoom out', keys: ['-'] },
  zoomAll: { places: ['media'], label: 'Show everything', keys: ['0'] },
  // PDF
  pdfSelect: { places: ['pdf'], label: 'Select', keys: ['V'] },
  pdfHighlight: { places: ['pdf'], label: 'Highlight', keys: ['H'] },
  pdfDraw: { places: ['pdf'], label: 'Draw', keys: ['D'] },
  pdfText: { places: ['pdf'], label: 'Text box', keys: ['T'] },
  pdfErase: { places: ['pdf'], label: 'Eraser', keys: ['E'] },
  // Flashcards and games
  turn: { places: ['flashcards'], label: 'Turn the card', keys: ['Space'], all: true },
  answer: { places: ['flashcards'], label: 'Choose an answer', keys: ['1', '2', '3', '4'], all: true },
  gameAnswer: { places: ['games'], label: 'Choose an answer', keys: ['1–9'], all: true, listed: true },
  gameMove: { places: ['games'], label: 'Move', keys: ['Up', 'Down', 'Left', 'Right'], all: true, listed: true },
  gamePress: { places: ['games'], label: 'Press', keys: ['Enter'], all: true, listed: true },
  // Chats
  send: { places: ['chats'], label: 'Send', keys: ['Enter'], all: true, listed: true },
  sendAlways: { places: ['chats'], label: 'Send, with formatting on', keys: ['Mod+Enter'], all: true, listed: true },
});
export type ShortcutId = keyof typeof SHORTCUTS;

export const PLACES: Record<PlaceId, { title: string; note?: string }> = {
  everywhere: { title: 'Everywhere' },
  start: { title: 'Start pages and lists', note: 'G and N open a list. Press a letter from the list, or choose with the arrows.' },
  calendar: { title: 'Calendar' },
  files: { title: 'My Files' },
  writing: { title: 'Writing' },
  lesson: { title: 'A lesson', note: 'N works with the keyboard in the task list.' },
  paper: { title: 'Paper view', note: 'With a task chosen, while you’re not writing.' },
  collab: { title: 'Collab documents', note: 'To comment, choose some words and press the button beside them.' },
  marking: { title: 'Marking' },
  teaching: { title: 'Teaching', note: 'Follow me, the lock, the timer and the rest are buttons, so you can’t set them off by accident with a key.' },
  calls: { title: 'Calls', note: 'The microphone key only turns the microphone off. To turn it on, use the button.' },
  quizHost: { title: 'Running a quiz', note: 'While a question is open, only Shift+R shows the answer.' },
  pdf: { title: 'PDF files' },
  pdfShow: { title: 'Showing a PDF in class', note: 'A clicker’s next button turns the page and never shows an answer.' },
  notebook: { title: 'Class notebook' },
  media: { title: 'Media Editor', note: '← → move 1 second, or move a clip or a marker you reached with Tab.' },
  player: { title: 'Videos', note: 'With the video chosen. ← → move 5 seconds.' },
  flashcards: { title: 'Studying flashcards', note: 'When you sort cards, 1 is Still learning and 2 is I know it.' },
  flashset: { title: 'A flashcard set' },
  games: { title: 'Games', note: 'A game says so when it has keys of its own.' },
  chats: { title: 'Chats and comments' },
};

// The keys that can work at the same moment on one screen. Writing is its own: letters wait while someone writes.
export const SCREENS: Record<string, PlaceId[]> = {
  'a start page': ['everywhere', 'start'], Calendar: ['everywhere', 'start', 'calendar'], 'My Files': ['everywhere', 'start', 'files'],
  'a lesson': ['everywhere', 'lesson', 'paper'], 'a document': ['everywhere', 'collab'], marking: ['everywhere', 'marking'],
  teaching: ['everywhere', 'teaching', 'calls'], quiz: ['everywhere', 'quizHost'], 'a PDF': ['everywhere', 'pdf'], 'a PDF in class': ['everywhere', 'pdfShow', 'calls'],
  notebook: ['everywhere', 'notebook', 'calls'], 'Media Editor': ['everywhere', 'media'], 'a video': ['everywhere', 'player'], flashcards: ['everywhere', 'flashcards'],
  'a flashcard set': ['everywhere', 'flashset'], games: ['everywhere', 'games'],
};

// ------------------------------------------------------------ keys that aren't ours

// What browsers and computers use: Chrome, Edge, Firefox and Safari, on Windows, ChromeOS and Linux.
const letters = (mods: string, list: string) => [...list].map((x) => mods + x);
const BOTH = [
  ...letters('Mod+', 'BDEFGHIJKLMNOPQRSTUW'), ...letters('Mod+Shift+', 'ABCDEGHIJKLMNOPQRSTUWXY'), ...letters('Mod+', '123456789'),
  'Mod+Tab', 'Mod+Shift+Tab', 'Mod+Shift+Delete', 'Mod++', 'Mod+=', 'Mod+-', 'Mod+0', 'Alt+Left', 'Alt+Right', 'Alt+Home', 'Alt+F4', 'Alt+D',
  'F1', 'F3', 'F5', 'F6', 'F7', 'F11', 'F12',
];
// And only a Mac: history, settings, clear browsing data, hide and minimise.
const ON_MAC = ['Mod+Y', 'Mod+,', 'Mod+Shift+Backspace', 'Mod+[', 'Mod+]', 'Mod+/'];
const BROWSER = new Set(BOTH), BROWSER_MAC = new Set([...BOTH, ...ON_MAC]);
/** The browser keys ELT Suite takes, each only where it does the same thing better. Nothing else is taken. */
export const KEPT = new Set(['Mod+K', 'Mod+S', 'Mod+P', 'Mod+F', 'Mod+B', 'Mod+I', 'Mod+U']);
export const isBrowserKey = (combo: string, mac: boolean) => (mac ? BROWSER_MAC : BROWSER).has(combo) || /(^|\+)Mod\+(Ctrl\+)?Alt\+/.test(combo);
export const leftToBrowser = (combo: string, mac: boolean) => isBrowserKey(combo, mac) && !KEPT.has(combo);

// ------------------------------------------------------------ reading a key

type Press = { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; isComposing?: boolean; keyCode?: number; getModifierState?: (k: string) => boolean };
const ALONE = new Set(['Control', 'Meta', 'Shift', 'Alt', 'AltGraph', 'CapsLock', 'Dead', 'Unidentified', 'Process', 'Compose']);
const NAMES: Record<string, string> = { ' ': 'Space', Escape: 'Esc', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
const OURS = new Set([...'?+-=/@#']);
/**
 * A key press as a combo: "Mod+Shift+Z", "G", "Shift+R", "?". Letters are the ones printed on the person's own keyboard.
 * Where those aren't Latin (Greek, Cyrillic, Arabic), it is the key in that place. Nothing while a word is being
 * composed, and nothing with AltGr, which types.
 */
export function comboFrom(e: Press, mac: boolean): string {
  if (!e.key || ALONE.has(e.key) || e.isComposing || e.keyCode === 229 || e.getModifierState?.('AltGraph')) return '';
  const code = e.code ?? '', one = [...e.key].length === 1 && e.key !== ' ', mod = mac ? e.metaKey : e.ctrlKey, with_ = mod || e.altKey || (mac && e.ctrlKey);
  let k = NAMES[e.key] ?? e.key, shift = e.shiftKey;
  if (one) {
    const place = /^(?:Key([A-Z])|Digit(\d))$/.exec(code), up = e.key === 'ı' || e.key === 'İ' ? 'I' : e.key.toUpperCase();
    if (/^[A-Z]$/.test(up)) k = up;
    else if (/^\d$/.test(e.key)) shift = shift && with_; // Shift types the numbers on a French keyboard
    else if (place?.[2] && (with_ || !OURS.has(e.key))) k = place[2];
    else if (/\p{L}/u.test(e.key) && !/\p{Script=Latin}/u.test(e.key) && place?.[1]) k = place[1];
    else { k = e.key === '؟' ? '?' : up; shift = false; }
    if (/^\d$/.test(e.key)) k = e.key;
  }
  return [mac && e.ctrlKey && 'Ctrl', mod && 'Mod', !mac && e.metaKey && 'Win', e.altKey && 'Alt', shift && 'Shift', k].filter(Boolean).join('+');
}
export const keysOf = (id: ShortcutId, mac: boolean): string[] => { const s: Shortcut = SHORTCUTS[id]; return (mac && s.mac) || s.keys; };
/** Is this key press the shortcut? For a page with no account behind it; everywhere else, `pressed` in lib/shortcuts.ts. */
export const isKey = (e: Press, id: ShortcutId, mac: boolean) => { const c = comboFrom(e, mac), s: Shortcut = SHORTCUTS[id]; return !!c && (keysOf(id, mac).includes(c) || !!s.also?.includes(c)); };
/** A letter, a number or a sign pressed alone or with Shift: what the switch in Settings turns off. */
export const isLetterKey = (combo: string) => /^(Shift\+)?[^+\s]$|^\+$/.test(combo);

// ------------------------------------------------------------ G and N, and the keys people have chosen

export type CmdId = 'go-home' | 'go-classes' | 'go-files' | 'go-messages' | 'go-timetable' | 'go-hub' | 'go-collab' | 'go-recordings' | 'go-settings'
  | 'new-doc' | 'new-lesson' | 'new-recording' | 'new-video' | 'search' | 'copy-suite-script';
// def: what a teacher's own keys are kept in (users/{uid}.keys), "G H" for a letter in the list G opens, "Mod+K" for a combination.
// The ids and this form are from before the lists, so what people saved still works, also in a page opened before.
export type Cmd = { id: CmdId; group: 'Go to' | 'New' | 'Everywhere'; label: string; def: string; to?: string; make?: 'doc' | 'lesson'; icon?: string; /** It isn't offered while this app is off. */ app?: string };
export const COMMANDS: Cmd[] = [
  { id: 'go-home', group: 'Go to', label: 'Home', def: 'G H', to: '/' },
  { id: 'go-classes', group: 'Go to', label: 'Classes', def: 'G C', to: '/classes', app: 'classes' },
  { id: 'go-files', group: 'Go to', label: 'My Files', def: 'G F', to: '/my-files', app: 'files' },
  { id: 'go-messages', group: 'Go to', label: 'People', def: 'G P', to: '/people' },
  { id: 'go-timetable', group: 'Go to', label: 'Calendar', def: 'G T', to: '/timetable', app: 'timetable' },
  { id: 'go-hub', group: 'Go to', label: 'Resource Hub', def: 'G R', to: '/resource-hub', app: 'resourcehub' },
  { id: 'go-collab', group: 'Go to', label: 'Collab documents', def: 'G D', to: '/collab', app: 'collab' },
  { id: 'go-recordings', group: 'Go to', label: 'Media Editor', def: 'G M', to: '/media', app: 'media' },
  { id: 'go-settings', group: 'Go to', label: 'Settings', def: 'G S', to: '/settings' },
  { id: 'new-doc', group: 'New', label: 'Collab document', def: 'N D', make: 'doc', app: 'collab' },
  { id: 'new-lesson', group: 'New', label: 'Lesson', def: 'N L', make: 'lesson', app: 'lessons' },
  { id: 'new-recording', group: 'New', label: 'Recording', def: 'N R', to: '/media/recording/new', app: 'media' },
  { id: 'new-video', group: 'New', label: 'Video', def: 'N V', to: '/media/video/new', app: 'media' },
  { id: 'search', group: 'Everywhere', label: 'Search', def: 'Mod+K' },
  // The name is the one a teacher’s own keys are saved under, so it stays. It has no key until they choose one.
  { id: 'copy-suite-script', group: 'Everywhere', label: 'Copy as text', def: '' },
];
const TAKEN = (mac: boolean) => new Set((Object.keys(SHORTCUTS) as ShortcutId[]).filter((id) => id !== 'search').flatMap((id) => keysOf(id, mac)));
/** Why a combination can't be somebody's own key. */
export function whyNot(combo: string, mac: boolean, search = false): '' | 'browser' | 'letter' | 'typing' | 'ours' {
  if (search && combo === 'Mod+K') return '';
  if (/(^|\+)Ctrl\+(Mod\+)?Alt\+|(^|\+)Mod\+Alt\+/.test(combo)) return 'typing';
  if (isBrowserKey(combo, mac)) return 'browser';
  if (!/(^|\+)(Mod|Alt|Ctrl)\+/.test(combo) && !/^(Shift\+)?F\d+$/.test(combo)) return 'letter';
  return TAKEN(mac).has(combo) || /^Mod\+(Shift\+)?[ACVXYZ]$/.test(combo) ? 'ours' : '';
}
/** What somebody's saved keys mean now: a letter for each line of the two lists, combinations of their own, and any that stopped. */
export function choices(saved: Record<string, string>, mac: boolean) {
  const letter = {} as Record<CmdId, string>, combo: Partial<Record<CmdId, string>> = {}, stopped: { id: CmdId; key: string }[] = [];
  for (const c of COMMANDS) {
    const mine = typeof saved[c.id] === 'string' ? saved[c.id] : '', [first, second] = mine.split(' ');
    if (!mine) continue;
    if (second) { if (c.group !== 'Everywhere' && /^[A-Z0-9]$/.test(second)) letter[c.id] = second; else stopped.push({ id: c.id, key: mine }); }
    else if (first && whyNot(first, mac, c.id === 'search')) stopped.push({ id: c.id, key: first });
    else combo[c.id] = first;
  }
  for (const group of ['Go to', 'New'] as const) {
    const list = COMMANDS.filter((c) => c.group === group), used = new Set<string>();
    // Two on one letter: the first keeps it, and what the person chose comes before what we chose.
    for (const c of list) if (letter[c.id]) { if (used.has(letter[c.id])) delete (letter as Record<string, string>)[c.id]; else used.add(letter[c.id]); }
    for (const c of list) if (!letter[c.id]) {
      const own = c.def.split(' ')[1], free = [own, ...c.label.toUpperCase().replace(/[^A-Z]/g, ''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((x) => !used.has(x))!;
      letter[c.id] = free; used.add(free);
    }
  }
  if (!combo.search) combo.search = 'Mod+K';
  return { letter, combo, stopped };
}
