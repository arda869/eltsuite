import { newCommunicativeActivity, newCuePair } from '../../communicative/newActivity';
import { MAZE_SIZES, makeMaze, mazeSettingsOf } from '../../communicative/maze';
import { MINI_GAMES, MINI_SETTINGS, type MiniKind } from '../../minigames/model';
import { field, halvesOf, nameKey, optionsOf, signs, unbullet } from './syntax';
import { linesOf, optionAt, paragraph } from './formsQuestions';
import { at, put } from './put';
import type { Attrs, Form, Item, Node, Reader, Setting, Writer } from './types';

// Activities and games: everything made of cards, squares or a list of words. One line for each card.

const textOf = (nodes: Node[] = []): string => nodes.map((n) => n.text ?? (n.type === 'hardBreak' ? ' ' : textOf(n.content))).join(' ').replace(/\s+/g, ' ').trim();
const emptyCard = (card: Node) => !textOf(card.content) && !(card.content ?? []).some((n) => n.type !== 'paragraph' || n.content?.length);

// What goes after “=” on a card’s line: the card it goes with, its own words, its answers…
type Second = 'match' | 'words' | 'options' | 'taboo' | 'clue' | 'call' | 'snap' | null;
const SECOND_AT: Record<string, string> = { match: 'match', options: 'options', taboo: 'taboo', clue: 'clue', call: 'call', snap: 'options' };

/** One line as a card. Its title is its words, unless the kind gives a card a title of its own. */
export function readCard(line: string, second: Second, settings: Setting[], r: Reader, id = true): Node {
  const attrs: Attrs = { title: '', ...(id ? { activityItemId: r.id() } : {}) }, main = r.settings(line, [{ n: 'title', p: '__title', t: 'text' }, ...settings], attrs);
  const [a, b] = second ? halvesOf(main) : [main, null], own = second === 'words';
  const content = own ? r.line(b ?? a) : r.line(a);
  if (own) attrs.title = b === null ? '' : field(a);
  else {
    attrs.title = textOf(content);
    if (b !== null && second) put(attrs, SECOND_AT[second], ['options', 'taboo', 'snap'].includes(second) ? (second === 'taboo' && !b.includes('/') ? b.split(/,/) : optionsOf(b)).map(field).filter(Boolean) : field(b));
  }
  if (attrs.__title !== undefined) attrs.title = attrs.__title;
  delete attrs.__title;
  return { type: 'pickCard', attrs, content: content.length ? content : [{ type: 'paragraph' }] };
}
export function writeCard(card: Node, second: Second, settings: Setting[], w: Writer): string {
  const a = card.attrs ?? {}, title = String(a.title ?? '').trim(), blank = emptyCard(card), words = w.line(card.content);
  const after = second && second !== 'words' ? at(a, SECOND_AT[second]) : undefined, end = after === undefined || after === null || after === '' || (Array.isArray(after) && !after.length) ? '' : ` = ${Array.isArray(after) ? w.list(after) : w.field(after)}`;
  const rest = w.settings(a, { cardType: 'character', required: true, fieldKind: 'short', move: 2 }, settings);
  if (second === 'words') return `${title ? `${w.field(title)} = ` : ''}${blank ? '' : words}${rest}`;
  if (blank) return `${w.field(title)}${end}${rest}`;
  return `${words}${end}${title && title.replace(/\s+/g, ' ') !== textOf(card.content) ? `; title: ${w.field(title)}` : ''}${rest}`;
}

// ---- Settings, in the words of the settings panel
const S = (n: string, p: string, t: Setting['t'], more: Partial<Setting> = {}): Setting => ({ n, p: 'settings.' + p, t, ...more });
const COMMON: Setting[] = [
  { n: 'instruction', also: ['how to play'], p: 'instruction', t: 'text' },
  S('colours', 'colours', { 'class colour': 'class', coral: 'coral', ocean: 'ocean', forest: 'forest', plum: 'plum', sunshine: 'sunshine', slate: 'slate' }, { also: ['colour'] }),
  S('teams', 'teamScoring', 'flag', { also: ['play in teams'] }),
  S('useful language', 'useful', 'text'),
  S('no right answer', 'noCorrectAnswer', 'flag'),
  S('turn order', 'turnOrder', { 'set order': 'fixed', random: 'random' }),
  S('computer players', 'computers', 'number'),
];
const seconds = (p: string, n = 'seconds'): Setting => ({ n, also: ['time', 'time limit', 'timer'], p, t: 'number', read: (t) => secondsOf(t), bare: true, write: (v) => (v % 60 ? `${v} seconds` : v === 60 ? '1 minute' : `${v / 60} minutes`) });
/** “90 seconds”, “2 minutes” or “1:30” in seconds. */
export function secondsOf(text: string): number | undefined {
  const t = signs(text), clock = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(t), m = /^\s*(\d+(?:[.,]\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m)?\s*$/i.exec(t);
  return clock ? Number(clock[1]) * 60 + Number(clock[2]) : m ? Math.round(Number(m[1].replace(',', '.')) * (/^m/i.test(m[2] ?? '') ? 60 : 1)) : undefined;
}
const SQUARE: Setting = {
  n: 'square', p: 'special', t: 'text', bare: true,
  read: (t, a) => { const key = nameKey(t), back = /^(?:go |move )?back(?: (\d+))?(?: squares?| spaces?)?$/.exec(key); if (back) { a.move = Number(back[1] ?? 2); return 'back'; } return ({ start: 'start', finish: 'finish', end: 'finish', 'miss a turn': 'miss', miss: 'miss', 'miss a go': 'miss', 'roll again': 'again', again: 'again', 'go again': 'again' } as Attrs)[key]; },
  write: (v, a) => (v === 'back' ? `go back ${a.move ?? 2}` : ({ start: 'start', finish: 'finish', miss: 'miss a turn', again: 'roll again' } as Attrs)[v]),
};
const CARD_TYPE: Setting = { n: 'kind of card', also: ['type'], p: 'cardType', t: { character: 'character', information: 'information', secret: 'secret', opinion: 'opinion', problem: 'problem', evidence: 'evidence', role: 'role' }, bare: true };
const GRID: Setting[] = [
  S('sentences', 'gridPattern', { 'people and verbs': 'verbs', comparatives: 'compare', 'words that go together': 'collocation', 'prepositions of place': 'place', 'just the headings': 'own' }, { also: ['pattern'] }),
  S('tense', 'gridTense', { 'present simple': 'present', 'present continuous': 'continuous', 'past simple': 'past', 'past continuous': 'pastContinuous', 'present perfect': 'perfect', 'going to': 'goingTo', will: 'will', can: 'can', should: 'should', 'have to': 'haveTo', 'used to': 'used' }),
  S('form', 'gridForm', { positive: 'yes', negative: 'not', questions: 'ask' }), S('frame', 'gridFrame', 'text'), S('top heading first', 'gridTopFirst', 'flag'),
  S('minutes', 'gridMinutes', 'number'), S('turns', 'gridTurns', 'number'), S('squares each way', 'gridSquares', 'number'), S('ships each', 'gridShips', 'number'), S('another turn after a hit', 'gridAgain', 'flag'),
];

type Kind = {
  kind: string; n: string; also?: string[]; main?: Setting; settings?: Setting[]; second?: Second; card?: Setting[]; base?: () => Node; is?: Form['is'];
  read?: (it: Item, node: Node, r: Reader) => void; write?: (node: Node, w: Writer) => { main?: string; lines?: string[]; after?: string }; eg: string; tell?: string;
};
const ANSWER = { 'short answer': 'short', 'long answer': 'long', 'tick boxes': 'tick', 'choose one': 'choice', rating: 'rating', date: 'date' };
const cardsOf = (it: Item, x: Kind, r: Reader) => linesOf(it).map((l) => readCard(l, x.second ?? null, x.card ?? [], r));
const activity = (x: Kind): Form => {
  const form: Form = {
    n: x.n, also: x.also, type: 'communicativeActivity', is: x.is ?? ((a) => a.kind === x.kind), eg: x.eg, tell: x.tell, main: x.main,
    base: x.base ?? (() => newCommunicativeActivity(x.kind as Parameters<typeof newCommunicativeActivity>[0]) as Node),
    settings: [...(x.main ? [x.main] : []), ...(x.settings ?? []), ...COMMON],
    read: (it, node, r) => {
      if (x.read) return x.read(it, node, r);
      const cards = cardsOf(it, x, r);
      if (cards.length) node.content = cards;
    },
    write: (node, w) => {
      if (x.write) return x.write(node, w);
      const lines = (node.content ?? []).map((c) => writeCard(c, x.second ?? null, x.card ?? [], w));
      return lines.some(Boolean) ? { lines } : {};
    },
  };
  return form;
};

// A path starts and ends by itself: Start and Finish are only written when they say something else.
const plainEnd = (card: Node | undefined, special: 'start' | 'finish') => card?.attrs?.special === special && nameKey(card.attrs.title ?? '') === special && emptyCard(card);
const path = (x: Kind): Kind => ({
  ...x,
  read: (it, node, r) => {
    const cards = cardsOf(it, x, r);
    if (!cards.length) return;
    const end = (special: 'start' | 'finish', card?: Node) => { if (card && !card.attrs!.special && nameKey(card.attrs!.title) === special) card.attrs!.special = special; return cards.some((c) => c.attrs!.special === special); };
    for (const c of cards) if (c.attrs!.special === 'start' || c.attrs!.special === 'finish') { if (nameKey(c.attrs!.title) === c.attrs!.special) c.content = [{ type: 'paragraph' }]; }
    const ends = (special: 'start' | 'finish'): Node => ({ type: 'pickCard', attrs: { title: special === 'start' ? 'Start' : 'Finish', activityItemId: r.id(), special }, content: [{ type: 'paragraph' }] });
    if (!end('start', cards[0])) cards.unshift(ends('start')); else if (nameKey(cards[0].attrs!.title) === 'start') cards[0] = ends('start');
    if (!end('finish', cards[cards.length - 1])) cards.push(ends('finish')); else if (nameKey(cards[cards.length - 1].attrs!.title) === 'finish') cards[cards.length - 1] = ends('finish');
    node.content = cards;
  },
  write: (node, w) => { const all = node.content ?? []; return { lines: all.filter((c, i) => !(i === 0 && plainEnd(c, 'start')) && !(i === all.length - 1 && plainEnd(c, 'finish'))).map((c) => writeCard(c, null, [SQUARE], w)) }; },
});
const down = /^\s*(?:down the side|down|side|rows?)\s*[:=]\s*/i, across = /^\s*(?:across the top|across|top|columns?)\s*[:=]\s*/i;
const grid = (x: Kind): Kind => ({
  ...x, settings: GRID,
  read: (it, node, r) => {
    const rows = linesOf(it), side = rows.find((l) => down.test(l)), top = rows.find((l) => across.test(l));
    if (!side && !top) return;
    const a = optionsOf((side ?? '').replace(down, '')).map(field), b = optionsOf((top ?? '').replace(across, '')).map(field);
    node.content = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ type: 'pickCard', attrs: { title: a[i] ?? '', match: b[i] ?? '', activityItemId: r.id() }, content: [paragraph(a[i] ?? '')] }));
  },
  write: (node, w) => { const cards = node.content ?? [], cut = (all: string[]) => { while (all.length && !all[all.length - 1]) all.pop(); return all; }; return { lines: [`down: ${w.list(cut(cards.map((c) => c.attrs?.title ?? '')))}`, `across: ${w.list(cut(cards.map((c) => c.attrs?.match ?? '')))}`] }; },
});

const kinds: Kind[] = [
  path({
    kind: 'board', n: 'board game', also: ['board', 'boardgame', 'roll and move', 'race game'], card: [SQUARE],
    main: S('shape', 'boardStyle', { 'winding path': 'snake', 'circular ring': 'ring', ring: 'ring', circle: 'ring', path: 'snake', 'snakes and ladders': 'ladders' }, { bare: true, always: true }),
    settings: [S('coin instead of a die', 'mover', { coin: 'coin', die: 'die' }, { also: ['move with', 'mover'] }), S('in the middle', 'boardCentre', 'text', { also: ['centre', 'middle'] })],
    eg: '{board game: winding path\nYour favourite meal\nA place you have never been to\nSomething you have lost\nYour best friend; go back 2\nA film you have seen twice\nThe best present you have had; roll again\nA sport you have tried\nA country you have visited\n}',
    tell: 'a square on each line. Start and Finish add themselves. Or circular ring, or snakes and ladders. “; go back 2”, “; miss a turn” and “; roll again” work on a square',
  }),
  path({ kind: 'counters', n: 'counters on a board', also: ['counters'], card: [SQUARE], settings: [
    S('columns', 'counterCols', 'number'), S('on a taken space', 'counterOccupied', { wait: 'block', share: 'share', 'send it back': 'bump' }), S('win', 'counterWin', { 'reach the finish': 'finish', 'all counters home': 'all', points: 'points' }),
    S('points to win', 'counterPoints', 'number'), S('counters each', 'counterCount', 'number'), S('who accepts a move', 'counterAccept', { 'most of the group': 'most', everyone: 'all', teacher: 'teacher' }), S('spaces join', 'counterLinks', { 'side by side': 'touching', 'also at the corners': 'diagonal', 'own lines': 'own' }),
  ], eg: '{counters on a board:\nalways\nusually\noften\nsometimes\nnever\n}', tell: 'a space on each line' }),
  { kind: 'bingo', n: 'bingo', also: ['bingo cards', 'bingo game'], second: 'call', settings: [S('card size', 'gridSize', 'number', { read: (t) => { const n = Number(/\d/.exec(signs(t))?.[0]); return [3, 4, 5].includes(n) ? n : undefined; }, write: (v) => `${v} × ${v}` }), S('free middle square', 'freeCentre', 'flag'), S('to win', 'winRule', { 'one line': 'line', 'two lines': 'twoLines', 'full card': 'full' }), S('learners see', 'learnerCalls', { nothing: 'none', 'the last call': 'current', 'all the calls': 'list' }), S('printed cards', 'printCards', 'number'), S('each card in its own colour', 'randomColours', 'flag')], eg: '{bingo; card size: 3 × 3\nairport = Planes leave from here.\nbeach\nbridge\ncastle\ncinema\nfarm\nforest\ngarden\nhospital\nisland\n}', tell: 'a word on each line, with what you call out after = if it isn’t the word. More words than squares: at least 10, 17 or 26' },
  { kind: 'dominoes', n: 'dominoes', also: ['domino', 'domino game'], second: 'match', settings: [S('play', 'dominoPlay', { 'put all the tiles in order': 'chain', 'take turns': 'hands', 'as a team': 'team', 'on your own': 'solo' })], eg: '{dominoes:\nhot = cold\nearly = late\nnoisy = quiet\n}', tell: 'a pair on each line' },
  { kind: 'tiles', n: 'four-sided tiles', also: ['tiles', 'four sided dominoes'], second: 'match', settings: [S('rows', 'tileRows', 'number'), S('columns', 'tileCols', 'number')], eg: '{four-sided tiles; rows: 2; columns: 2\ngo = went\nsee = saw\nbuy = bought\ntake = took\n}', tell: 'a pair on each line: 4 pairs for 2 × 2, 12 for 3 × 3' },
  { kind: 'memory', n: 'pelmanism', also: ['memory', 'memory game', 'matching pairs', 'pairs game', 'find the pairs'], second: 'match', settings: [S('in two groups', 'memoryLayout', { yes: 'two', no: 'single' })], eg: '{pelmanism:\ngo = went\nsee = saw\nbuy = bought\n}', tell: 'a pair on each line' },
  { kind: 'snap', n: 'snap', second: 'snap', settings: [S('a wrong call', 'snapPenalty', { 'costs a card': 'card', 'means a wait': 'wait', 'costs nothing': 'none' }), S('question', 'snapQuestion', 'text')], eg: '{snap:\nbig = large\nhappy = glad\nstart = begin\n}', tell: 'cards that match on each line, with = after the first and / between the rest' },
  { kind: 'strips', n: 'put a story in order', also: ['strip story', 'story in order', 'order the story', 'strips'], eg: '{put a story in order:\nWe arrived at the station at eight.\nOur train was late, so we had a coffee.\nWhen we came back, the train was leaving.\n}', tell: 'in the right order' },
  { kind: 'cue', n: 'information gap', also: ['info gap'], is: (a, node) => a.kind === 'cue' && (node.content ?? []).length > 1 && node.content!.every((c) => c.attrs?.cardType === 'information'), base: newCuePair as () => Node, second: 'words', card: [{ n: 'useful language', p: 'useful', t: 'text' }], eg: '{information gap:\nThe film = It starts at 7.30. Find out where it is.\nThe cinema = It’s the Star, next to the station. Find out when the film starts.\n}', tell: 'a card for each learner in a pair, with what the other one doesn’t know',
    read: (it, node, r) => { const cards = linesOf(it).map((l) => readCard(l, 'words', [{ n: 'useful language', p: 'useful', t: 'text' }, CARD_TYPE], r)); for (const c of cards) c.attrs!.cardType ??= 'information'; if (cards.length) node.content = cards; } },
  {
    kind: 'cue', n: 'cue cards', also: ['cue card', 'role cards', 'role play cards', 'role play', 'roleplay', 'roles'], second: 'words', card: [{ n: 'useful language', also: ['useful', 'useful phrases'], p: 'useful', t: 'text' }, CARD_TYPE],
    eg: '{cue cards:\nHotel guest = Your room is noisy. Ask for another one.; useful language: I’m afraid… // Could I…?\nReceptionist = The hotel is nearly full. Offer the guest something else.\n}', tell: 'a card on each line: its title, then what it says. One card is the same for everyone. With more, each learner in a group gets a different one',
  },
  { kind: 'survey', n: 'class survey', also: ['communicative survey', 'ask the class'], second: 'options', eg: '{class survey:\nHow do you get to class? = I walk / By bus / By car\nHow often do you cook? = Every day / Sometimes / Never\n}', tell: 'a question on each line, then its answers' },
  { kind: 'findSomeone', n: 'find someone who', also: ['find someone who has'], card: [{ n: 'question', p: 'question', t: 'text' }, { n: 'follow-up', also: ['follow up question', 'followup'], p: 'followUp', t: 'text' }], settings: [S('layout', 'layout', { list: 'list', grid: 'grid' }), S('each name once', 'nameOnce', 'flag'), S('show the follow-up question', 'showFollowUp', 'flag')], eg: '{find someone who:\nhas been to another country; question: Have you ever been to another country?; follow-up: Where did you go?\ngot up before seven today\ncan play an instrument\nhas a pet\ncooked last weekend\nis going out this evening\n}', tell: '6 to 16 lines, each finishing “Find someone who…”' },
  { kind: 'ranking', n: 'ranking', also: ['rank', 'rank by opinion', 'put in order of importance', 'diamond ranking', 'diamond 9'], settings: [S('layout', 'layout', { 'ranked list': 'list', 'diamond 9': 'diamond', grid: 'grid' }), S('ask for a reason', 'askReason', 'flag')], eg: '{ranking:\nGood friends\nFree time\nAn interesting job\nGood health\n}', tell: '4 to 12 things' },
  { kind: 'opinion', n: 'opinion line', also: ['opinions', 'agree or disagree', 'opinion'], settings: [S('at one end', 'lowLabel', 'text', { also: ['left'] }), S('at the other end', 'highLabel', 'text', { also: ['right'] }), S('learners see other pins', 'pinsVisible', { 'when you reveal them': 'reveal', 'after their own': 'after', always: 'always' }), S('pins can move', 'pinMove', 'flag'), S('ask for a reason', 'askReason', 'flag')], eg: '{opinion line; at one end: I disagree; at the other end: I agree\nIt’s better to live in a city than in a village.\n}', tell: 'a statement on each line' },
  { kind: 'spot', n: 'spot the difference', also: ['find the differences'], eg: '{spot the difference}', tell: 'The teacher adds the two pictures' },
  { kind: 'taboo', n: 'taboo', also: ['taboo cards', 'forbidden words'], second: 'taboo', settings: [seconds('settings.seconds', 'seconds for each turn'), S('keep score', 'scoring', 'flag')], eg: '{taboo:\nbeach = sea / sand / sun\ndoctor = ill / hospital / medicine\n}', tell: 'the word on each line, then up to five words learners can’t say' },
  {
    kind: 'speaking', n: 'timer', also: ['stopwatch', 'countdown', 'speaking timer'], main: seconds('settings.seconds'),
    settings: [S('count up', 'timerDirection', 'flag', { read: () => 'up', write: (v) => (v === 'up' ? '' : null) }), S('for', 'timerFor', { 'the class': 'class', 'each learner': 'individual', 'each group': 'group' }), S('small, in the line', 'timerSize', 'flag', { read: () => 'inline', write: (v) => (v === 'inline' ? '' : null), also: ['in the line', 'small'] })],
    eg: '{timer: 2 minutes}',
  },
  { kind: 'guessChart', n: 'guess my answers', also: ['guess the answers', 'guess what'], eg: '{guess my answers:\nthe name of a food you don’t like\na place you want to visit\nthe last film you saw\nsomething you do every Sunday\n}', tell: 'at least 4 things to write' },
  {
    kind: 'languageMaze', n: 'language maze', also: ['maze', 'word maze'],
    settings: [{ n: 'way out', also: ['path', 'correct path', 'right path', 'correct'], p: '__path', t: 'list' }, { n: 'wrong turns', also: ['wrong', 'distractors'], p: '__wrong', t: 'list' }, { n: 'size', p: '__size', t: { small: 'small', medium: 'medium', large: 'large' }, bare: true }, { n: 'layout', p: '__seed', t: 'number' }],
    read: (it, node, r) => {
      const a = node.attrs!, { __path: route = [], __wrong: wrong = [], __size, __seed } = a as Attrs;
      for (const k of ['__path', '__wrong', '__size', '__seed']) delete a[k];
      if (!route.length) return;
      const all = [...route, ...wrong].map((title: string) => ({ type: 'pickCard', attrs: { title, activityItemId: r.id() }, content: [paragraph(title)] })), ids = all.map((c) => c.attrs.activityItemId);
      const fit = MAZE_SIZES.find((s) => s.id === __size) ?? MAZE_SIZES.find((s) => s.rows * s.cols >= all.length * 1.5) ?? MAZE_SIZES[2];
      node.content = all;
      for (let seed = __seed ?? 1; seed < (__seed ?? 1) + 12; seed++) {
        try { a.settings = { ...a.settings, ...mazeSettingsOf({ ...makeMaze({ kind: 'words', rows: fit.rows, cols: fit.cols, path: ids.slice(0, route.length), wrong: ids.slice(route.length) }, seed), kind: 'words', seed }) }; return; } catch { /* another layout */ }
      }
      a.settings = { ...a.settings, mazePath: ids.slice(0, route.length), mazeStart: ids[0], mazeFinish: ids[route.length - 1] };
      r.note(it.line, 'We couldn’t fit this maze. Use a larger size, or fewer wrong turns. Its words are here.');
    },
    write: (node, w) => {
      const s = node.attrs?.settings ?? {}, m = s.maze, title = (id: string) => (node.content ?? []).find((c) => c.attrs?.activityItemId === id)?.attrs?.title ?? '';
      const route = (s.mazePath ?? []) as string[], wrong = (node.content ?? []).map((c) => c.attrs?.activityItemId).filter((id: string) => !route.includes(id));
      if (!route.length) return { lines: [] };
      const size = m && MAZE_SIZES.find((x) => x.rows === m.rows && x.cols === m.cols);
      return { main: `;${size ? ` ${size.id};` : ''} way out: ${w.list(route.map(title))}${wrong.length ? `; wrong turns: ${w.list(wrong.map(title))}` : ''}${m ? `; layout: ${m.seed}` : ''}` };
    },
    eg: '{language maze; way out: I / have / never / been / there; wrong turns: am / did / went / gone}', tell: 'the words on the way out in order, then words that lead nowhere',
  },
  {
    kind: 'logicGrid', n: 'logic grid', also: ['logic puzzle'],
    settings: [{ n: 'answers', also: ['answer', 'solution'], p: '__answers', t: 'text', read: (t) => t }, S('rows', 'logicRows', 'list'), S('columns', 'logicColumns', 'list')],
    read: (it, node, r) => {
      const a = node.attrs!, s = a.settings, given = a.__answers as string | undefined; delete a.__answers;
      const pairs = given === undefined ? [] : optionsOf(given).map((x) => halvesOf(x).map((y) => field(y ?? '')));
      if (pairs.length && !it.set.has('settings.logicRows')) s.logicRows = pairs.map(([x]) => x);
      if (pairs.length && !it.set.has('settings.logicColumns')) s.logicColumns = [...new Set(pairs.map(([, y]) => y))].sort();
      if (pairs.length) s.logicSolution = (s.logicRows as string[]).map((x) => { const p = pairs.find(([n]) => nameKey(n) === nameKey(x)); return p ? optionAt(s.logicColumns, p[1]) : -1; });
      else if (it.set.size) s.logicSolution = [];
      const cards = linesOf(it).map((l) => readCard(l, null, [], r));
      if (cards.length) node.content = cards;
    },
    write: (node, w) => {
      const s = node.attrs?.settings ?? {}, rows = s.logicRows ?? [], cols = s.logicColumns ?? [], key = s.logicSolution ?? [];
      const said = key.map((k: number) => cols[k] ?? ''), usual = [...new Set(said)].sort(), more = (n: string, all: string[]) => `; ${n}: ${w.list(all)}`;
      return { done: ['settings.logicRows', 'settings.logicColumns'], main: key.length ? `; answers: ${rows.map((x: string, i: number) => `${w.field(x)} = ${w.field(said[i])}`).join(' / ')}${JSON.stringify(usual) === JSON.stringify(cols) ? '' : more('columns', cols)}` : rows.length || cols.length ? more('rows', rows) + more('columns', cols) : '', lines: (node.content ?? []).map((c) => writeCard(c, null, [], w)) };
    },
    eg: '{logic grid; answers: Ana = juice / Ben = coffee / Carla = tea\nAna doesn’t like hot drinks.\nBen never drinks tea.\nCarla doesn’t have the coffee.\n}', tell: 'the answers, then a clue on each line',
  },
  {
    kind: 'formFill', n: 'fill in a form', also: ['form', 'real world form completion', 'form completion', 'form filling', 'complete the form'], second: 'options', main: { n: 'title', p: 'settings.formTitle', t: 'text' }, settings: [S('columns', 'formColumns', 'number')],
    card: [
      { n: 'kind of answer', p: 'fieldKind', t: ANSWER, bare: true, write: (v, a) => (v === 'choice' && a.options?.length ? null : Object.entries(ANSWER).find(([, x]) => x === v)?.[0] ?? null) },
      { n: 'answers', also: ['answer', 'correct'], p: 'accepted', t: 'list' }, { n: 'optional', p: 'required', t: 'flag', read: () => false, write: (v) => (v === false ? '' : null) }, { n: 'full width', p: 'fullWidth', t: 'flag' }, { n: 'information', p: 'question', t: 'text' },
    ],
    read: (it, node, r) => { const x = kinds.find((k) => k.kind === 'formFill')!, cards = linesOf(it).map((l) => readCard(l, 'options', x.card!, r)); for (const c of cards) if (c.attrs!.options?.length && !c.attrs!.fieldKind) c.attrs!.fieldKind = 'choice'; if (cards.length) node.content = cards; },
    eg: '{fill in a form: Join the library\nFirst name\nDate of birth; date\nHow did you hear about us? = From a friend / Online / At school\nWhy do you want to join?; long answer\n}', tell: 'a box on each line, with its choices after =',
  },
  { kind: 'passWrite', n: 'pass and write', also: ['chain story', 'pass the story', 'collaborative story'], settings: [S('lines', 'passLines', 'number')], eg: '{pass and write; lines: 6\nThe door was open when we arrived.\n}', tell: 'a first line for each story' },
  {
    kind: 'goFish', n: 'go fish', also: ['happy families', 'families'], settings: [S('question', 'fishForm', { 'do you have': 'do', 'have you got': 'got' }), S('look at the pictures first', 'fishLook', 'flag'), S('words on the cards', 'fishLabels', 'flag')],
    read: (it, node, r) => { const cards = linesOf(it).flatMap((l) => { const [family, all] = halvesOf(l); return optionsOf(all ?? family).map((x) => { const title = field(x); return { type: 'pickCard', attrs: { title, match: all === null ? '' : field(family), activityItemId: r.id() }, content: [paragraph(title)] }; }); }); if (cards.length) node.content = cards; },
    write: (node, w) => { const rows: [string, string[]][] = []; for (const c of node.content ?? []) { const family = c.attrs?.match ?? '', last = rows[rows.length - 1]; if (last?.[0] === family) last[1].push(c.attrs?.title ?? ''); else rows.push([family, [c.attrs?.title ?? '']]); } return { lines: rows.map(([f, all]) => `${w.field(f)} = ${w.list(all)}`) }; },
    eg: '{go fish:\nFruit = orange / lemon / grapes / pears\nDrinks = water / milk / coffee / juice\nVegetables = onion / carrots / mushrooms / potatoes\nSnacks = sandwich / nuts / chocolate / crisps\n}', tell: 'four cards in each family',
  },
  grid({ kind: 'ships', n: 'battleships', also: ['battleship'], eg: '{battleships; tense: past simple\ndown: I / you / he / she / we / they\nacross: play tennis / cook dinner / go swimming / read books / watch films / have lunch\n}', tell: 'the headings of the grid. Learners make a sentence from two of them' }),
  grid({ kind: 'secretPicture', n: 'secret picture', also: ['draw the secret picture'], eg: '{secret picture}' }),
  { kind: 'sealedBids', n: 'sealed bids', also: ['grammar auction', 'sentence auction', 'auction'], card: [{ n: 'is it right', p: 'verdict', t: { correct: 'correct', right: 'correct', incorrect: 'incorrect', wrong: 'incorrect' }, bare: true, write: (v, a) => (v === 'incorrect' && a.correction ? null : v) }, { n: 'correction', also: ['correct sentence', 'corrected'], p: 'correction', t: 'text' }, { n: 'note', also: ['reason', 'why'], p: 'note', t: 'text' }], settings: [S('points for each team', 'budget', 'number', { also: ['budget', 'points'] }), S('budget sheets to print', 'printCards', 'number')], eg: '{sealed bids:\nI have lived here for five years.; correct\nShe don’t like coffee.; correction: She doesn’t like coffee.\n}', tell: 'a sentence on each line, right or wrong',
    read: (it, node, r) => { const x = kinds.find((k) => k.kind === 'sealedBids')!, cards = linesOf(it).map((l) => readCard(l, null, x.card!, r)); for (const c of cards) if (c.attrs!.correction && !c.attrs!.verdict) c.attrs!.verdict = 'incorrect'; if (cards.length) node.content = cards; } },
  { kind: 'compareAccounts', n: 'compare two accounts', also: ['compare accounts', 'two accounts'], eg: '{compare two accounts:\nWhere were you last Saturday?\nWhat time did you get there?\nWho was with you?\n}', tell: 'questions both learners answer alone, then compare' },
  { kind: 'findPartner', n: 'find your partner', also: ['find your other half', 'mingle and match'], second: 'match', eg: '{find your partner:\nIf it rains, = we’ll stay at home.\nWhen I was young, = I lived in a small village.\n}', tell: 'two halves on each line' },
  { kind: 'backToBoard', n: 'back to the board', also: ['hot seat', 'back to board'], settings: [S('a new guesser', 'guesserChange', { 'after each word': 'each', 'when the teacher says': 'teacher' }), seconds('settings.seconds')], eg: '{back to the board:\nbirthday\nkitchen\npassport\n}', tell: 'a word on each line' },
  { kind: 'pairedCrossword', n: 'paired crossword', also: ['crossword in pairs', 'half crossword'], second: 'clue', eg: '{paired crossword:\nairport = Planes leave from here.\nkitchen = You cook in this room.\nticket = You need one to get on a train.\n}', tell: 'a word and its clue on each line' },
  // No longer in the Add window, but still in some lessons.
  { kind: 'hangman', n: 'hangman', second: 'clue', settings: [S('lives', 'lives', 'number')], eg: '{hangman:\nairport = Planes leave from here.\n}' },
  { kind: 'caseConference', n: 'case conference', second: 'words', card: [CARD_TYPE], settings: [S('question', 'caseQuestion', 'text'), S('decisions', 'caseOptions', 'list')], eg: '{case conference:\nEvidence = The shop closed at six.; evidence\nThe manager = You were at home.; role\n}' },
];
const RETIRED = new Set(['hangman', 'case conference']);
export const isRetired = (name: string) => RETIRED.has(name);

// ---- Draw a card, spin the wheel, open a box
const pick = (mode: string, n: string, also: string[]): Form => ({
  n, also, type: 'randomPick', is: (a) => (a.mode ?? 'cards') === mode,
  base: () => ({ type: 'randomPick', attrs: { mode }, content: Array.from({ length: 3 }, () => ({ type: 'pickCard', attrs: { title: '' }, content: [{ type: 'paragraph' }] })) }),
  settings: [
    { n: 'the same card can come again', also: ['put it back', 'repeat', 'again'], p: 'repeat', t: 'flag' }, { n: 'whole class', also: ['together'], p: 'play', t: 'flag', read: () => 'class', write: (v) => (v === 'class' ? '' : null) },
    { n: 'any learner can draw', p: 'whoDraws', t: 'flag', read: () => 'anyone', write: (v) => (v === 'anyone' ? '' : null) }, { n: 'colour', p: 'look', t: 'text' }, { n: 'pattern', p: 'motif', t: 'text' },
  ],
  read: (it, node, r) => { const cards = linesOf(it).map((l) => readCard(l, 'words', [], r, false)); if (cards.length) node.content = cards; },
  write: (node, w) => ({ lines: (node.content ?? []).map((c) => writeCard(c, 'words', [], w)) }),
  eg: `{${n}:\nTell us about your last holiday.\nWhat would you do with a free day?\nDescribe your perfect weekend.\n}`, tell: mode === 'cards' ? 'a card on each line' : 'one on each line',
});

// ---- Minigames
const QUIZ_EG = 'is / are / am / be = She … at home.\nwent / goes / gone / going = We … to the beach yesterday.\nmuch / many / few / lots = How … milk is there?';
const MINI_EG: Partial<Record<MiniKind, [string, string]>> = {
  bridge: ['kitchen = You cook in this room.\nwindow = You open it to let air in.', 'learners spell the word'], popup: ['kitchen = You cook in this room.\nwindow = You open it to let air in.\ngarden = Flowers grow here.', 'a word and its clue: at least 3'],
  sort: ['apple = fruit\ncarrot = vegetable\npear = fruit\nonion = vegetable', 'a word, then its group: two to four groups'], track: ['is / are / am = She … at home.\ngo / goes = They … to school.', 'the right answer first, then wrong ones, then the question'],
  ladder: [QUIZ_EG, 'the right answer first, then up to three wrong ones, then the question: at least 3, ten is best'], double: [QUIZ_EG, 'the right answer first, then up to three wrong ones, then the question: at least 3'],
  safari: ['ship = sheep\nlive = leave', 'the word learners hear, then a similar one'], drums: ['banana = ba-NA-na\nphotographer = pho-TO-gra-pher', 'a word, then its syllables with the strong one in capitals'],
  potato: ['Things in a kitchen = a spoon\nCold places = Iceland', 'a topic, and an answer if you like'], train: ['I have never been to Spain.\nShe is going to call you later.', 'a sentence on each line'],
  bugs: ['She goes to work by bus. = She go to work by bus.\nI’m good at maths. = I’m good in maths.', 'the right sentence, then the same with a mistake'], echo: ['We met at the station.\nIt was raining all day.', 'a sentence on each line'],
  noughts: ['What’s the past of “go”? = went\nWhat’s the opposite of “late”? = early', 'a question and its answer: 9 is best'], odd: ['ham / *cup / egg = You can’t eat it.\nbus / train / *road = It doesn’t move.', 'a set with a star before the odd one, then the reason'],
  missing: ['pen\nkeys\nwatch\nphone\ncup\nbook', 'at least 6 things'],
};
const M = (n: string, p: string, t: Setting['t'], more: Partial<Setting> = {}): Setting => ({ n, p: 'mini.settings.' + p, t, ...more });
const miniSettings: Setting[] = [
  M('seconds', 'time', 'number', { read: (t) => secondsOf(t), also: ['time'] }), M('lives', 'lives', 'number'), M('mixed up', 'shuffle', 'flag', { also: ['shuffle'] }), M('sound', 'sound', 'flag'), M('hurry', 'rush', 'flag'),
  M('level', 'level', { easy: 0, fair: 1, hard: 2 }), M('squares across', 'size', 'number'), M('in a row to win', 'row', 'number'), M('a wrong answer gives the square away', 'give', 'flag'), M('games', 'best', 'number'),
  M('seconds for each', 'each', 'number'), M('reason', 'why', { 'not asked': 0, choose: 1, say: 2 }), M('the computer plays too', 'computer', 'flag'), M('rounds', 'rounds', 'number'), M('answer by', 'by', { choosing: 0, typing: 1, saying: 2 }),
  M('frame', 'frame', 'text'), M('pace', 'pace', { calm: 0, normal: 1, fast: 2 }), M('things on the tracks', 'blocks', { none: 0, some: 1, many: 2 }), M('keep capitals', 'capitals', 'flag'), M('learners can keep the money', 'keep', 'flag'), M('plays', 'plays', 'number'), M('things on the tray', 'things', 'number'), M('seconds to look', 'see', 'number'), M('what happens', 'change', 'number'),
  { n: 'look', p: 'mini.look', t: { 'young learners': 'young', 'older learners': 'adult' } }, { n: 'final scores', p: 'final', t: 'flag' }, { n: 'done as an example', p: 'example', t: 'flag' },
];
// Some games keep several words in one: they are written with “/”, as everywhere else.
const MINI_SIGN: Partial<Record<MiniKind, string>> = { track: ' | ', ladder: ' | ', double: ' | ', odd: ', ' };
const mini = (k: MiniKind, name: string): Form => {
  const n = k === 'odd' ? 'odd one out game' : name.toLowerCase(), [eg, tell] = MINI_EG[k] ?? MINI_EG.popup!;
  return {
    n, also: k === 'odd' ? [] : [`${n} game`], type: 'miniGame', is: (a) => a.mini?.game === k, main: { n: 'title', p: 'mini.title', t: 'text' }, settings: miniSettings,
    base: () => ({ type: 'miniGame', attrs: { mini: { game: k, title: '', items: Array.from({ length: 4 }, () => ({ w: '', c: '' })), settings: { ...MINI_SETTINGS } }, board: false } }),
    read: (it, node) => {
      const a = node.attrs!, lines = (it.body ?? []).map(unbullet).filter(Boolean);
      // On one line there is no title: “{word bridge: kitchen = You cook here. | window = You open it.}”
      const rows = lines.length ? lines : it.set.has('mini.title') && String(a.mini.title).includes('=') ? String(a.mini.title).split(' | ') : [];
      if (!lines.length && rows.length) a.mini.title = '';
      if (rows.length) a.mini.items = rows.map((l) => { const [w, c] = halvesOf(l); const sign = MINI_SIGN[k], many = sign && !w.includes(sign.trim()) ? optionsOf(w).map(field) : []; return { w: many.length > 1 ? many.join(sign) : field(w), c: field(c ?? '') }; });
    },
    write: (node, w) => ({ lines: (node.attrs?.mini?.items ?? []).map((x: Attrs) => { const sign = MINI_SIGN[k], many = sign ? String(x.w ?? '').split(sign) : []; const word = many.length > 1 ? w.list(many) : w.field(x.w); return x.c ? `${word} = ${w.field(x.c)}` : word; }) }),
    eg: `{${n}:\n${eg}\n}`, tell,
  };
};

// ---- Flashcards
const WAYS: Attrs = { flip: 'flashcards', 'turn over': 'flashcards', match: 'match', 'choose then write': 'learn', learn: 'learn', write: 'write', 'listen and write': 'spell', spell: 'spell', test: 'test', review: 'review' };
const DECK: [string, string[], string[], Attrs?][] = [
  ['turn the cards over', ['flip the cards', 'flip cards'], ['flashcards']], ['match the cards', [], ['match']], ['choose, then write', [], ['learn']], ['write the word', [], ['write']], ['listen and write', [], ['spell']], ['flashcards test', ['flashcard test'], ['test']],
  ['flashcards race', ['flashcard race'], ['flashcards', 'match'], { who: 'class', race: true }], ['flashcards', ['flash cards', 'flashcard set', 'vocabulary cards'], ['flashcards', 'match']],
];
const wordField = (deck: Attrs, side: 'front' | 'back') => (deck.cfg?.[side] ?? []).find((id: string) => (deck.cfg.fields ?? []).find((f: Attrs) => f.id === id)?.type === 'text') ?? (side === 'front' ? 'word' : 'meaning');
const flash = ([n, also, ways, more]: (typeof DECK)[number]): Form => ({
  n, also, type: 'flashDeck', is: (a) => !!a.use?.race === !!more?.race && (n === 'flashcards' || more ? true : JSON.stringify(a.use?.ways) === JSON.stringify(ways)),
  base: () => ({ type: 'flashDeck', attrs: { deck: null, use: { ways: [...ways], who: 'individual', ask: 'back', ...more } } }),
  settings: [
    { n: 'ways', also: ['way', 'how'], p: 'use.ways', t: 'list', read: (t) => { const all = optionsOf(t).map((x) => WAYS[nameKey(x)]).filter(Boolean); return all.length ? all : undefined; }, write: (v: string[]) => v.map((x) => ({ flashcards: 'flip', match: 'match', learn: 'learn', write: 'write', spell: 'spell', test: 'test', review: 'review' } as Attrs)[x]).join(' / ') },
    { n: 'for', p: 'use.who', t: { 'whole class': 'class', 'pairs or groups': 'groups', 'each learner': 'individual' } }, { n: 'show first', p: 'use.ask', t: { back: 'back', front: 'front' } },
  ],
  read: (it, node, r) => {
    const rows = it.body?.some((l) => l.trim()) ? it.body.map(unbullet).filter(Boolean) : it.main.includes('=') ? linesOf(it) : [];
    if (!rows.length) return;
    node.attrs!.deck = { setId: '', title: it.body && it.main ? field(it.main) : 'Flashcards', cfg: { fields: [{ id: 'word', name: 'Front', type: 'text' }, { id: 'meaning', name: 'Back', type: 'text' }], front: ['word'], back: ['meaning'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' } },
      cards: rows.map((l, order) => { const [word, meaning] = halvesOf(l); return { id: r.id(), order, f: { word: field(word), meaning: field(meaning ?? '') } }; }), copiedAt: 0 };
  },
  write: (node, w) => { const d = node.attrs?.deck as Attrs | null; if (!d) return {}; const a = wordField(d, 'front'), b = wordField(d, 'back'); return { main: d.title && d.title !== 'Flashcards' ? w.field(d.title) : '', lines: (d.cards ?? []).map((c: Attrs) => `${w.field(c.f?.[a])} = ${w.field(c.f?.[b])}`) }; },
  eg: `{${n}:\nreluctant = not wanting to do something\nremote = far away from towns\n}`, tell: 'a word and its meaning on each line',
});

export const cardForms: Form[] = [
  ...kinds.map(activity),
  pick('cards', 'draw a card', ['random cards', 'pick a card', 'random pick', 'prompt cards']), pick('wheel', 'spin the wheel', ['wheel', 'spinner']), pick('boxes', 'open a box', ['open the box', 'mystery boxes', 'boxes']),
  ...MINI_GAMES.map((g) => mini(g.k, g.name)),
  ...DECK.map(flash),
];
