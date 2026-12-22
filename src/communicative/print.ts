import { neighbours, openKey } from './maze';
import { passLines } from './passWrite';
import { snapGroup, snapQuestion, snapRule } from './snap';
import { counterCols, counterCount, counterLabel, counterLines, counterRules } from './counters';
import { solvedTiles, tileGrid, turned } from './tiles';
import { BOARD_RULE, mazeStart, mazeFinish, bingoCards, boardMoverOf, dominoTiles, plainText, shuffled, type ActivityConfig, type ActivityItem, type Participant } from './model';
import { printPairActivity } from './pairPrint';
import { printBoard, roadLines, squareInside } from './boardPrint';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
// cutout: cards to cut out. letter: whose half it is (A, B). teacher: it prints only with the teacher's notes.
// Which page a piece prints on is in paperKinds.ts. How a game works prints only with the teacher's notes.
export type ActivityPrintPiece = { html: string; cutout: boolean; label: string; letter?: string; teacher?: boolean };
// sheet: the activity has a page of its own, so it is spacious and fills the page. Without it, it is compact, like the
// other tasks of the lesson.
export type ActivityPrintOptions = { cards?: number; seed?: number; renderItem?: (item: ActivityItem) => string; media?: Record<string, { data: string }>; mono?: boolean; sheet?: boolean; words?: (item: ActivityItem, key: string) => string };
const source = (src: string, o: ActivityPrintOptions) => o.media?.[src]?.data ?? (/^(https?:|data:image\/)/.test(src) ? src : '');
const picture = (item: ActivityItem, o: ActivityPrintOptions) => {
  const src = item.picture && ((o.mono && item.picture.bw && source(item.picture.bw, o)) || source(item.picture.src, o));
  return src ? `<img class="pa-picture${item.picture?.layout && item.picture.layout !== 'above' ? ` pl-${item.picture.layout}` : ''}" src="${esc(src)}" alt="${esc(item.picture?.alt)}" style="object-fit:${item.picture?.fit === 'contain' ? 'contain' : 'cover'};object-position:${esc(item.picture?.position || '50% 50%')}">` : '';
};
const text = (item: ActivityItem, o: ActivityPrintOptions) => o.renderItem?.(item) || esc(plainText(item.content) || item.title);
// A field's words with their marks when the card has them (src/communicative/richFields.ts), else the plain words.
const words = (item: ActivityItem, o: ActivityPrintOptions, key: string, plain: unknown) => o.words?.(item, key) || esc(plain);
const useful = (value?: string, item?: ActivityItem, o?: ActivityPrintOptions) => value?.trim() ? `<div class="pa-useful"><b>Useful language</b>${value.split('\n').filter(Boolean).map((x, n) => `<span>${item && o && item.useful === value ? words(item, o, `useful.${n}`, x) : esc(x)}</span>`).join('')}</div>` : '';
// A card: its face, with a round-cornered line, inside the straight cut lines of the grid.
const card = (content: string, cls = '') => `<article class="cut-card ${cls}"><div class="pa-face">${content}</div></article>`;
// tall: how high a card may grow, in mm, to fill its page.
const grid = (cards: string[], cols: number, tall = 60) => `<div class="pa-cut-grid" data-max="${tall}" style="--pa-cols:${cols}">${cards.join('')}</div>`;
const section = (html: string, place: string) => `<div class="pa-activity${place}">${html}</div>`;
// A big arrow into the maze at Start and out of it at Finish, at the side of the maze the square is on.
function mazeArrow(end: 'Start' | 'Finish' | '', i: number, cols: number, rows: number) {
  if (!end) return '';
  const x = i % cols, y = Math.floor(i / cols), out = end === 'Finish';
  const at = { left: x === 0, right: x === cols - 1, top: y === 0, bottom: y === rows - 1 };
  const side = (out ? ['right', 'bottom', 'left', 'top'] as const : ['left', 'top', 'right', 'bottom'] as const).find(k => at[k]);
  if (!side) return '';
  const turn = { left: 0, top: 90, right: 180, bottom: 270 }[side] + (out ? 180 : 0);
  return `<i class="pa-mz-arrow ${side}" aria-hidden="true"><svg viewBox="0 0 24 24" style="transform:rotate(${turn}deg)"><path d="M2 8.500h10V3.500L22 12l-10 8.500v-5H2Z"/></svg></i>`;
}
const mazeFrame = (cells: string[], cols: number, rows: number, cls: string) => `<div class="pa-maze-frame"><div class="${cls}" style="--maze-cols:${cols};--maze-rows:${rows}">${cells.join('')}</div></div>`;
// A maze with walls: walls drawn in ink, gaps where learners can pass, closed squares crossed out.
// The way out is never marked on the learners' page.
function walledMaze(c: ActivityConfig, o: ActivityPrintOptions) {
  const m = c.settings.maze!, open = new Set(m.open ?? []), item = (id: string | null) => c.items.find(i => i.id === id);
  const wall = (a: number, b: number) => b < 0 || m.cells[a] === null && m.cells[b] === null ? false : !open.has(openKey(a, b));
  const squares = m.cells.map((id, i) => {
    const [up, , , left] = neighbours(i, m.rows, m.cols), x = i % m.cols, y = Math.floor(i / m.cols);
    // Each square draws its top and left sides (and the outside edge), so every wall is drawn once.
    const sides = [up < 0 || wall(i, up) ? 'w-t' : 'o-t', left < 0 || wall(i, left) ? 'w-l' : 'o-l', x === m.cols - 1 ? 'w-r' : '', y === m.rows - 1 ? 'w-b' : ''].filter(Boolean).join(' ');
    const it = item(id);
    if (!it) return `<div class="pa-mz pa-mz-closed ${sides}"></div>`;
    const end = id === mazeStart(c) ? 'Start' : id === mazeFinish(c) ? 'Finish' : '';
    const facing = end === 'Start' && m.kind === 'sounds' ? `<i class="pa-mz-facing h${m.heading ?? 0}" aria-hidden="true"></i>` : '';
    return `<div class="pa-mz ${sides}">${mazeArrow(end, i, m.cols, m.rows)}${end ? `<b>${end}</b>` : ''}${facing}<span>${picture(it, o)}${text(it, o)}</span></div>`;
  });
  // The sounds are the code of the puzzle, so learners need them on the page.
  return `${mazeFrame(squares, m.cols, m.rows, 'pa-maze-walled')}${m.kind === 'sounds' ? '<p class="pa-soft">/j/ turn left · /w/ go straight on · /r/ turn right</p>' : ''}`;
}
// The things to write on in Guess my answers: our own set of paper shapes, drawn as outlines in a 66 × 46 box.
// Each has a clear place to write; n is where its number stands.
const PAPER_SHAPES: { art: string; n: [number, number]; tilt: number }[] = [
  { art: '<path d="M4 4H62V34L53 43H4Z"/><path d="M62 34H53V43"/>', n: [10, 10], tilt: -2 }, // a note
  { art: '<rect x="2" y="4" width="62" height="39" rx="2"/><path class="q" d="M2 14H64"/>', n: [8.5, 9], tilt: 1.5 }, // a card
  { art: '<path d="M2 23.5 15 4H63V43H15Z"/><circle cx="11" cy="23.5" r="2.4"/><path class="q" d="M9.5 22Q-1 12 5 2"/>', n: [21, 11], tilt: -1.5 }, // a tag
  { art: '<rect x="3" y="6" width="60" height="37" rx="2"/><path d="M3 14H63"/><path class="b" d="M11 2.500V9M22 2.500V9M33 2.500V9M44 2.500V9M55 2.500V9"/>', n: [9.5, 20.5], tilt: 1.5 }, // a pad
  { art: '<ellipse cx="33" cy="23.5" rx="31" ry="20.5"/><ellipse class="q" cx="33" cy="23.5" rx="28.4" ry="18"/>', n: [11, 10], tilt: 0 }, // a round label
  { art: '<path d="M3 4H63V39L58 43 53 39 48 43 43 39 38 43 33 39 28 43 23 39 18 43 13 39 8 43 3 39Z"/>', n: [9, 10], tilt: -1.5 }, // a torn slip
  { art: '<path d="M2 5H64V18a5.5 5.5 0 0 0 0 11V42H2V29a5.5 5.5 0 0 0 0-11Z"/><path class="q" d="M55 7V40"/>', n: [8.5, 11], tilt: 1.5 }, // a ticket
  { art: '<rect x="2" y="4" width="62" height="39" rx="2"/><path d="M2.6 5 33 16 63.4 5"/>', n: [8.5, 18], tilt: -1.5 }, // an envelope
];
/** What to write, as a short thing (“a place you’d love to visit”), whatever words the teacher started with. */
const thingToWrite = (title: string) => title.trim().replace(/^(please\s+)?write\s+(down\s+)?/i, '').replace(/[.]\s*$/, '');
function chunks<T>(items: T[], size: number): T[][] { return Array.from({ length: Math.ceil(items.length / size) }, (_, n) => items.slice(n * size, (n + 1) * size)); }
export function printActivity(c: ActivityConfig, o: ActivityPrintOptions = {}): ActivityPrintPiece[] {
  let seed = o.seed ?? 8191;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // No instruction inside the activity: the teacher writes any words above it, in the task.
  const piece = (html: string, label: string, cutout = false): ActivityPrintPiece => ({ html: section(html, cutout ? '' : o.sheet ? ' pa-sheet' : ' pa-in').replace('pa-activity', `pa-activity${o.mono ? ' pa-mono' : ''}`), label, cutout });
  // How the activity works, for the teacher's notes only.
  const how = (...steps: string[]): ActivityPrintPiece => ({ ...piece(`<div class="pa-how"><span class="tnotes-h">How to play</span><ol>${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`, 'How to play'), teacher: true });
  const sheet = !!o.sheet;
  switch (c.kind) {
    case 'board': {
      const mover = boardMoverOf(c.settings.mover);
      const board = printBoard(c, sheet, item => `${picture(item, o)}<span>${words(item, o, '', item.title || plainText(item.content))}</span>`);
      return [piece(board, 'Board game'),
        how(mover === 'coin' ? 'Each group needs a coin to flip, and another coin or a small object for each learner as a counter.' : 'Each group needs a die, and a coin or a small object for each learner as a counter.', BOARD_RULE[mover], 'Learners answer the question on their square. The first to reach Finish wins.')];
    }
    case 'bingo': {
      const count = Math.max(1, Math.min(100, o.cards ?? c.settings.printCards ?? 12));
      const people: Participant[] = Array.from({ length: count }, (_, n) => ({ id: String(n), name: `Card ${n + 1}` }));
      const cards = bingoCards(c, people, random), size = c.settings.gridSize ?? 4;
      const word = Math.max(0, ...c.items.flatMap(item => (item.title || plainText(item.content)).split(/\s+/).map(w => w.length)));
      // Three cards across only when every word fits its square: a word is never broken.
      const perCol = size === 3 && word <= 5 ? 3 : 2;
      // With “each card in its own colour”, the cards take turns through the palette.
      const TINTS = ['#c8764a', '#3d7fc1', '#3f8a5c', '#8a4fa3', '#c99a1e', '#5b6b7a', '#e07a5f'];
      const page = piece(grid(people.map((p, n) => card(`<div class="pa-bingo-head" ${c.settings.randomColours ? `style="--accent-ink:${TINTS[n % TINTS.length]};--accent:${TINTS[n % TINTS.length]}"` : ''}><b>Bingo</b><span>${esc(p.name)}</span></div><div class="pa-bingo-grid" style="grid-template-columns:repeat(${size},1fr);--pa-n:${size};--pa-word:${Math.max(4, word)}">${cards[p.id].map(id => { const item = c.items.find(i => i.id === id); return `<span>${id === '__free__' ? 'Free' : item ? picture(item, o) + text(item, o) : ''}</span>`; }).join('')}</div>`, `pa-bingo pa-bingo-${size}` + (c.settings.randomColours ? ` pa-tint pa-tint-${n % 7}` : ''))), perCol, 120), 'Bingo cards', true);
      // The words to call, in an order to call them in, for the teacher's notes only.
      const calls = `<div class="pa-caller"><span class="tnotes-h">Words to call</span><p class="pa-pair-rule">Already mixed up. Tick each one when you call it.</p><ol>${shuffled(c.items, random).map(item => `<li class="pa-caller-strip"><i class="pa-tick-box"></i>${picture(item, o)}<span>${text(item, o)}</span>${item.call?.trim() && item.call !== (plainText(item.content) || item.title) ? `<small>${words(item, o, 'call', item.call)}</small>` : ''}</li>`).join('')}</ol></div>`;
      return [page, { ...piece(calls, 'Words to call'), teacher: true }];
    }
    case 'dominoes': {
      const half = (id: string, title: string, pic: ActivityItem['picture'], cls: string) => `<span class="${cls}">${picture({ id, title, picture: pic }, o)}<span>${esc(title)}</span></span>`;
      return [piece(grid(shuffled(dominoTiles(c.items), random).map(tile => card(`${half(tile.id, tile.left, tile.leftPicture, 'pa-dom-a')}<i class="pa-dom-bar"></i>${half(tile.id, tile.right, tile.rightPicture, 'pa-dom-b')}`, 'pa-dom')), 2, 46), 'Dominoes', true)];
    }
    case 'memory': {
      const face = (item: ActivityItem, side: 'a' | 'b') => side === 'a' ? picture(item, o) + `<span>${text(item, o)}</span>` : picture({ ...item, picture: item.matchPicture }, o) + `<span>${words(item, o, 'match', item.match)}</span>`;
      // Two groups: each has its own letters and line, so the two piles never get mixed.
      if (c.settings.memoryLayout === 'two') return (['a', 'b'] as const).map((side, n) => piece(`<h3 class="pa-group">Group ${n ? 'B' : 'A'}</h3>${grid(shuffled(c.items, random).map(item => card(face(item, side), `pa-memory pa-word pa-of-${side}`)), 4, 48)}`, 'Pelmanism cards', true));
      return [piece(grid(shuffled(c.items.flatMap(item => [{ item, side: 'a' as const }, { item, side: 'b' as const }]), random).map(({ item, side }) => card(face(item, side), 'pa-memory pa-word pa-of-a')), 4, 48), 'Pelmanism cards', true)];
    }
    case 'strips':
      return [piece(grid(shuffled(c.items, random).map(item => card(`${picture(item, o)}<span>${text(item, o)}</span>`, 'pa-strip')), 1, 24), 'Story strips', true)];
    case 'cue': {
      // A role card: what kind of card it is, its name and a letter in a ring, then what the teacher wrote.
      const kinds: Record<string, string> = { secret: 'Secret objective', opinion: 'Opinion', problem: 'Problem', character: 'Character' };
      if (!sheet) {
        // In the lesson: one card for everyone, or short boxes to choose from.
        const box = (item: ActivityItem, n: number) => `<div class="pa-card">${c.items.length > 1 ? `<b class="pa-letter">${String.fromCharCode(65 + n % 26)}</b>` : ''}<div>${item.title.trim() ? `<h3>${words(item, o, 'title', item.title)}</h3>` : ''}${picture(item, o)}<div class="pa-role-text">${text(item, o) === esc(item.title) ? '' : text(item, o)}</div>${useful(item.useful || (n ? '' : c.settings.useful), item, o)}</div></div>`;
        return [piece(`${c.items.length > 1 ? '<p class="pa-choose">Choose a card.</p>' : ''}${c.items.map(box).join('')}`, 'Cue cards')];
      }
      return [piece(grid(c.items.map((item, n) => card(`<header class="pa-role-head"><svg class="pa-arcs" viewBox="0 0 60 28" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">${[13, 17, 21, 25].map(r => `<circle cx="44" cy="${n % 2 ? 0 : 28}" r="${r}"/>`).join('')}</svg><div><small>${esc(kinds[item.cardType ?? 'character'] ?? item.cardType)}</small><h3>${words(item, o, 'title', item.title)}</h3></div><b class="pa-letter">${String.fromCharCode(65 + n % 26)}</b></header><div class="pa-role-body">${picture(item, o)}<div class="pa-role-text">${text(item, o) === esc(item.title) ? '' : text(item, o)}</div>${useful(item.useful || c.settings.useful, item, o)}</div>`, 'pa-cue')), 2, 126), 'Cue cards', true)];
    }
    case 'taboo':
      return [piece(grid(c.items.map(item => card(`<h3>${words(item, o, '', item.title)}</h3>${picture(item, o)}<div class="pa-taboo-words"><span class="pa-label">Don’t say</span>${(item.taboo ?? []).map((word, n) => `<span>${words(item, o, `taboo.${n}`, word)}</span>`).join('')}</div>`, 'pa-taboo')), 2, 66), 'Taboo cards', true)];
    case 'speaking': {
      // On paper a timer is one small line: what it is and how long.
      const t = c.settings.seconds ?? 60, m = Math.floor(t / 60), sec = t % 60;
      const long = c.settings.timerDirection === 'up' ? 'counting up' : [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', sec ? `${sec} seconds` : ''].filter(Boolean).join(' ');
      return [piece(`<p class="pa-timer-line"><span class="pa-label">Timer</span> ${esc(long)}</p>`, 'Timer')];
    }
    case 'findSomeone': {
      // On a sheet, nine prompts or fewer are name badges, three across. In the lesson, and with more, they are rows.
      const prompt = (item: ActivityItem) => words(item, o, '', item.title).replace(/^((?:\s|<[^>]+>)*)find someone who\s*(?:…|\.\.\.)?\s*/i, '$1');
      const once = c.settings.nameOnce ? '<p class="pa-soft">Use each name once.</p>' : '';
      if (sheet && c.items.length <= 9) return [piece(`<div class="pa-badges">${c.items.map((item, n) => `<section class="pa-badge"><header><i></i><b>${n + 1}</b><small>Find someone who …</small></header><div>${picture(item, o)}<p class="pa-badge-prompt">${prompt(item)}</p>${item.question ? `<p class="pa-badge-ask">${words(item, o, 'question', item.question)}</p>` : ''}<p class="pa-badge-name"><span>Name</span></p>${item.followUp ? `<p class="pa-badge-more">${esc(item.followUp)}</p>` : ''}<p class="pa-badge-line"></p></div></section>`).join('')}</div>${once}${useful(c.settings.useful)}`, 'Find someone who')];
      return [piece(`<table class="pa-table pa-fsw" style="--pa-rows:${c.items.length}"><thead><tr><th></th><th>Find someone who …</th><th>Name</th>${sheet || c.items.some(i => i.followUp) ? '<th>More</th>' : ''}</tr></thead><tbody>${c.items.map((item, n) => `<tr><td class="n">${n + 1}</td><td>${picture(item, o)}${prompt(item)}${item.question ? `<small>${words(item, o, 'question', item.question)}</small>` : ''}</td><td class="write"></td>${sheet || c.items.some(i => i.followUp) ? `<td class="write">${item.followUp ? `<small>${esc(item.followUp)}</small>` : ''}</td>` : ''}</tr>`).join('')}</tbody></table>${once}${useful(c.settings.useful)}`, 'Find someone who')];
    }
    case 'survey': {
      // Five people as badges with a line for a name, then a card for each question. A ring for each person
      // has their number in it, so a tick is easy to place far down the page or on the next.
      const FIVE = [1, 2, 3, 4, 5];
      const people = `<div class="pa-people"><b>People I asked</b>${FIVE.map(n => `<div class="pa-person"><b>${n}</b><i></i></div>`).join('')}</div>`;
      const cardOf = (item: ActivityItem, n: number) => `<section class="pa-ask"><header>${c.items.length > 1 ? `<b class="pa-ask-n">${n + 1}</b>` : ''}<div>${picture(item, o)}${words(item, o, '', item.title)}</div></header>${(item.options ?? []).map((option, at) => `<div class="pa-ask-row"><span>${words(item, o, `options.${at}`, option)}</span>${FIVE.map(x => `<i>${x}</i>`).join('')}</div>`).join('')}${sheet ? '<p class="pa-ask-most">Most people<i></i></p>' : ''}</section>`;
      const cards = c.items.map(cardOf);
      // In the lesson a long one goes on to the next page between two questions; on a worksheet, to another page.
      const rows = c.items.map(item => 1.6 + (item.options ?? []).reduce((sum, option) => sum + (option.length > 40 ? 1.6 : 1), 0) + Math.floor(item.title.length / 72) + (item.picture?.src ? 5 : 0));
      if (!sheet) return rows.reduce((a, b) => a + b, 0) <= 30 ? [piece(people + cards.join(''), 'Survey')] : cards.map((card, n) => piece((n ? '' : people) + card, 'Survey'));
      const pages: number[][] = [[]];
      let used = 0;
      rows.forEach((n, at) => { if (used && used + n + 2.2 > (pages.length === 1 ? 27 : 30)) { pages.push([]); used = 0; } pages[pages.length - 1].push(at); used += n + 2.2; });
      const air = (page: number[]) => Math.min(12.4, 8.4 * 27 / page.reduce((n, at) => n + rows[at] + 2.2, 0)).toFixed(1);
      return pages.map(page => piece(`${people}<div class="pa-asks" style="--pa-row:${air(page)}mm">${page.map(at => cards[at]).join('')}</div>`, 'Survey'));
    }
    case 'ranking': {
      // The ideas once, each with a box for its place. A Diamond 9 stands beside them, to write their letters in.
      const diamond = c.settings.layout === 'diamond' ? `<div class="pa-diamond">${[1, 2, 3, 2, 1].map(length => `<div>${'<span></span>'.repeat(length)}</div>`).join('')}</div>` : '';
      const ideas = `<ol class="pa-rank">${shuffled(c.items, random).map((item, n) => `<li>${diamond ? `<b>${String.fromCharCode(65 + n)}</b>` : '<i class="pa-rank-box"></i>'}<span>${picture(item, o)}${text(item, o)}</span></li>`).join('')}</ol>`;
      return [piece(`${diamond ? `<div class="pa-rank-diamond">${ideas}${diamond}</div>` : ideas}${useful(c.settings.useful)}`, 'Ranking')];
    }
    case 'opinion':
      return [piece(c.items.map((item, n) => `<div class="pa-opinion"><p class="pa-opinion-s">${c.items.length > 1 ? `<b class="n">${n + 1}</b>` : ''}<span>${picture(item, o)}${words(item, o, '', item.title)}</span></p><div class="pa-opinion-scale"><span>${esc(c.settings.lowLabel || 'Strongly disagree')}</span><div class="pa-opinion-line">${'<i></i>'.repeat(5)}</div><span>${esc(c.settings.highLabel || 'Strongly agree')}</span></div>${c.settings.askReason ? `<p class="pa-opinion-why">Because<i></i></p>${sheet ? '<p class="pa-opinion-why"><i></i></p>' : ''}` : ''}</div>`).join(''), 'Opinion line')];
    case 'guessChart': {
      // What to write, then one thing on paper for each answer. On a sheet the list folds back out of sight. There can
      // be any number: the shapes come round again, and whole rows of them go on to the next page.
      const total = c.items.length;
      const across = sheet ? (total <= 6 ? 2 : total <= 12 ? 3 : 4) : total <= 5 ? total : total <= 8 ? 4 : total <= 10 ? 5 : 6;
      const ring = sheet ? (across > 3 ? 4.8 : 4) : across > 4 ? 6.8 : 5; // round its number: never too small to read
      const thing = (n: number) => { const sh = PAPER_SHAPES[n % PAPER_SHAPES.length]; return `<svg viewBox="-1 -1 68 48" style="transform:rotate(${sh.tilt}deg)" aria-hidden="true">${sh.art}<circle class="num" cx="${sh.n[0]}" cy="${sh.n[1]}" r="${ring}"/><text x="${sh.n[0]}" y="${(sh.n[1] + ring * .42).toFixed(2)}" style="font-size:${(ring * (ring > 5 ? 1.1 : 1)).toFixed(1)}px">${n + 1}</text></svg>`; };
      const things = (from: number, to: number, more = false) => `<div class="pa-things${more ? ' more' : ''}">${c.items.slice(from, to).map((_, n) => thing(from + n)).join('')}</div>`;
      const steps = (from: number, to: number) => `<ol class="pa-chart-steps">${c.items.slice(from, to).map((item, n) => `<li><b class="n">${from + n + 1}</b><span>${esc(thingToWrite(item.title))}</span></li>`).join('')}</ol>`;
      const chart = (html: string) => piece(`<div class="pa-chart" style="--pa-across:${across}">${html}</div>`, 'Guess my answers');
      const pages: ActivityPrintPiece[] = [];
      if (sheet) {
        const row = total <= 6 ? 64 : total <= 12 ? 46 : 36;
        const list = c.items.reduce((mm, item) => mm + Math.ceil(thingToWrite(item.title).length / 36) * 7, 0) / 2 + 16;
        let at = Math.min(total, Math.max(1, Math.floor((240 - list) / row)) * across);
        pages.push(chart(`${steps(0, total)}<div class="pa-foldline"><span>Fold</span></div>${things(0, at)}`));
        for (const rows = Math.floor(240 / row) * across; at < total; at += rows) pages.push(chart(things(at, at + rows, true)));
      } else if (total <= 18) pages.push(chart(steps(0, total) + things(0, total)));
      else {
        for (let at = 0; at < total; at += 20) pages.push(chart(steps(at, at + 20)));
        for (let at = 0; at < total; at += across) pages.push(chart(things(at, at + across, true)));
      }
      return [...pages,
        how('Learners write one or two words on each thing, not in the list.', sheet ? 'They fold the list back along the line and swap sheets with a partner.' : 'They cover the list with a book and show a partner their answers.', 'The partner chooses an answer, guesses what it is about, and asks one more question.')];
    }
    case 'languageMaze': {
      if (c.settings.maze) return [piece(walledMaze(c, o), 'Language maze'), how(c.settings.maze.kind === 'sounds' ? 'Learners say each phrase. The sound that links the words tells them the way: /j/ turn left, /w/ straight on, /r/ turn right. At Start, they face the way the small arrow points.' : 'Learners draw a line from Start to Finish through the gaps in the walls. They can go up, down, left or right.')];
      const cols = c.settings.mazeCols ?? 5, rows = Math.ceil(c.items.length / cols);
      return [piece(mazeFrame(c.items.map((item, i) => { const end = item.id === mazeStart(c) ? 'Start' : item.id === mazeFinish(c) ? 'Finish' : ''; return `<div>${mazeArrow(end, i, cols, rows)}${end ? `<b>${end}</b>` : ''}<span>${picture(item, o)}${text(item, o)}</span></div>`; }), cols, rows, 'pa-maze'), 'Language maze'),
        how(`Learners draw a path through touching squares${c.settings.mazeDiagonal ? ', corner to corner too' : ': up, down, left or right'}.`)];
    }
    case 'logicGrid':
      return [piece(`<div class="pa-logic" style="--pa-n:${(c.settings.logicColumns ?? []).length + 1};--pa-word:${Math.max(4, ...[...(c.settings.logicColumns ?? []), ...(c.settings.logicRows ?? [])].flatMap(w => w.split(/\s+/).map(x => x.length)))}"><div class="pa-logic-grid"><table class="pa-table"><thead><tr><th></th>${(c.settings.logicColumns ?? []).map(col => `<th scope="col">${esc(col)}</th>`).join('')}</tr></thead><tbody>${(c.settings.logicRows ?? []).map(row => `<tr><th scope="row">${esc(row)}</th>${(c.settings.logicColumns ?? []).map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table><p class="pa-soft">× no · ● yes</p></div><ol class="pa-clues">${c.items.map((item, n) => `<li><b class="n">${n + 1}</b><span>${picture(item, o)}${text(item, o)}</span></li>`).join('')}</ol></div>`, 'Logic grid')];
    case 'formFill':
      return chunks(c.items, c.settings.formColumns === 2 ? 10 : 6).map(items => piece(`${c.settings.formTitle ? `<h3 class="pa-form-title">${esc(c.settings.formTitle)}</h3>` : ''}<div class="pa-form" style="--form-cols:${c.settings.formColumns ?? 1}">${items.map(item => {
        const kind = item.fieldKind ?? 'short';
        const field = kind === 'tick' || kind === 'choice' ? `<div class="pa-form-options">${(item.options ?? []).map((option, n) => `<span><i class="pa-tick-box ${kind === 'choice' ? 'round' : ''}"></i>${words(item, o, `options.${n}`, option)}</span>`).join('')}</div>` : kind === 'rating' ? `<div class="pa-form-options">${[1, 2, 3, 4, 5].map(n => `<span class="pa-rating">${n}</span>`).join('')}</div>` : `<div class="pa-form-answer ${kind === 'long' ? 'long' : ''}">${kind === 'date' ? '<span>DD / MM / YYYY</span>' : ''}</div>`;
        return `<div class="pa-form-field ${item.fullWidth || kind === 'long' ? 'full' : ''}">${picture(item, o)}<b>${words(item, o, '', item.title)}${item.required === false ? ' (optional)' : ''}</b>${item.question ? `<small>${words(item, o, 'question', item.question)}</small>` : ''}${field}</div>`;
      }).join('')}</div>`, c.settings.formTitle || 'Form completion'));
    case 'passWrite': {
      // For each opening line, numbered lines to write on. On a sheet there is a fold between them.
      const count = passLines(c), rows = !sheet || count > 8 ? 1 : 2;
      const starters = c.items.map(item => item.title.trim()).filter(Boolean);
      const story = (starter: string) => `<div class="pa-pass">${starter ? `<p class="pa-pass-starter">${esc(starter)}</p>` : ''}${Array.from({ length: count }, (_, n) => `${sheet && (n || starter) ? '<div class="pa-foldline"><span>Fold</span></div>' : ''}<div class="pa-pass-band"><b class="n">${n + 1}</b><span class="pa-pass-lines">${'<i></i>'.repeat(rows)}</span></div>`).join('')}</div>`;
      return [...(starters.length ? starters : ['']).map(starter => piece(story(starter), 'Pass and write')),
        how('Learners read the last line and write the next one.', sheet ? 'They fold the paper back so that only their line shows, then pass it on.' : 'They cover the lines above it, then pass it on.')];
    }
    case 'tiles': {
      // Square tiles with a word on each edge, mixed up and turned, to cut out. The outside edges stay blank.
      const { cols, rows } = tileGrid(c), solved = solvedTiles(c);
      const tiles = shuffled(solved, random).map(edges => turned(edges, Math.floor(random() * 4)));
      const tile = (edges: string[]) => card(edges.map((word, side) => `<span class="pa-tile-edge pa-e${side}">${esc(word)}</span>`).join(''), 'pa-tile');
      return [piece(`<div class="pa-tiles" style="--pa-across:${cols};--pa-down:${rows}">${grid(tiles.map(tile), cols, 0)}</div>`, 'Four-sided tiles', true)];
    }
    case 'snap': {
      const cards = shuffled(c.items.flatMap(item => snapGroup(item)), random).map(word => card(`<span>${esc(word)}</span>`, 'pa-snap-card pa-word pa-of-a'));
      return [piece(grid(cards, 4, 48), 'Snap cards', true),
        how('Deal the cards face down. Learners take turns to turn one over onto the pile.', `${snapQuestion(c)} The first to say “Snap” wins the pile.`, snapRule(c))];
    }
    case 'counters': {
      // The same squares and roads as a board game, joined the way the teacher joined them.
      const cols = counterCols(c), rows = Math.ceil(c.items.length / cols), W = cols * 40, tall = sheet ? Math.max(20, Math.min(34, (W * 0.58) / rows)) : Math.max(20, Math.min(30, (W * 0.62) / rows)), H = rows * tall;
      const at = (n: number) => ({ x: (n % cols) * 40 + 20, y: (Math.floor(n / cols) + 0.5) * tall });
      const index = new Map(c.items.map((item, n) => [item.id, n]));
      const lines = counterLines(c).map(([a, b]) => { const p = at(index.get(a)!), q = at(index.get(b)!); return `M${p.x} ${p.y}L${q.x} ${q.y}`; }).join('');
      const spaces = c.items.map((item, n) => { const p = at(n); return `<div class="pa-ct-space pa-sq${item.special ? ` special ${esc(item.special)}` : ''}" style="left:${((p.x - 17.5) / W * 100).toFixed(3)}%;top:${((p.y - tall / 2 + 2.6) / H * 100).toFixed(3)}%;width:${(35 / W * 100).toFixed(3)}%;height:${((tall - 5.2) / H * 100).toFixed(3)}%">${squareInside(item, n, `${picture(item, o)}<span>${words(item, o, '', counterLabel(item) || plainText(item.content))}</span>`)}</div>`; }).join('');
      const board = `<div class="pa-ct${sheet ? ' is-sheet' : ''}" style="aspect-ratio:${W}/${H.toFixed(2)};--pa-ct-ratio:${(W / H).toFixed(4)};--pa-ct-font:${sheet ? 15 : 10.4}pt">${roadLines(lines, W, H)}${spaces}</div>`;
      return [piece(`<div class="pa-ct-page">${board}</div>`, 'Counters on a board'),
        how(counterCount(c) > 1 ? `Each learner needs ${counterCount(c)} coins or small objects as counters.` : 'Each learner needs a coin or a small object as a counter.', ...counterRules(c))];
    }
    case 'spot':
      // A sheet for each learner, with one picture. Each is whole: never cut, never beside the other's picture.
      return (c.settings.versions ?? []).map((v, n) => ({ ...piece(`<section class="pa-version"><div class="pa-version-frame"><img class="pa-version-picture" src="${esc(source(v.picture.src, o))}" alt="${esc(v.picture.alt)}" style="width:100%;height:100%;max-width:none;max-height:none;margin:0;object-fit:${v.picture.fit === 'contain' ? 'contain' : 'cover'};object-position:${esc(v.picture.position || '50% 50%')}"></div></section>`, 'Spot the difference'), letter: String.fromCharCode(65 + n) }));
    default:
      return printPairActivity(c, o, { piece, card, grid, picture, text, how, shuffle: items => shuffled(items, random) });
  }
}
