import { printMaze } from './mazePrint';
import { passLines } from './passWrite';
import { snapGroup, snapQuestion, snapRule } from './snap';
import { gridWords } from './gridgame/game';
import { paperPictures, printSecret, printShips } from './gridgame/gridPrint';
import { FISH_HERE, fishHow, fishQuestion, fishSets, fishWords, setsInPlay } from './goFish';
import { fishArt } from './fishPictures';
import { counterCols, counterCount, counterLabel, counterLines, counterRules } from './counters';
import { solvedTiles, tileGrid, turned } from './tiles';
import { BOARD_RULE, bingoCards, boardMoverOf, dominoTiles, plainText, shuffled, type ActivityConfig, type ActivityItem, type Participant } from './model';
import { printPairActivity } from './pairPrint';
import { roadLines } from './boardPlan';
import { printBoard, squareInside } from './boardPrint';
import { PAPER_SHAPES, thingToWrite } from './paperShapes';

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
      // Too few words for different cards: the page says so, where the cards would be.
      const need = (c.settings.gridSize ?? 4) ** 2 + 1;
      if (c.items.length < need) return [piece(`<p class="pa-pair-rule">These Bingo cards need at least ${need} words. There ${c.items.length === 1 ? 'is' : 'are'} ${c.items.length} now.</p>`, 'Bingo cards')];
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
      const kinds: Record<string, string> = { information: 'Information', secret: 'Secret objective', opinion: 'Opinion', problem: 'Problem', character: 'Character' };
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
      return [piece(c.items.map((item, n) => `<div class="pa-opinion"><p class="pa-opinion-s">${c.items.length > 1 ? `<b class="n">${n + 1}</b>` : ''}<span>${picture(item, o)}${words(item, o, '', item.title)}</span></p><div class="pa-opinion-scale"><span>${esc(c.settings.lowLabel || 'Strongly disagree')}</span><div class="pa-opinion-line">${'<i></i>'.repeat(5)}</div><span>${esc(c.settings.highLabel || 'Strongly agree')}</span></div>${c.settings.askReason ? `<p class="pa-opinion-why">Because<i></i></p>${'<p class="pa-opinion-why"><i></i></p>'.repeat(sheet ? Math.max(1, Math.min(8, Math.floor((212 / c.items.length - 32) / 9.4) - 1)) : 0)}` : ''}</div>`).join(''), 'Opinion line')];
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
        how('Learners write one or two words on each thing, not in the list.', sheet ? 'They fold the list back along the line and swap sheets with a partner.' : 'They cover the list with a book and show a partner their answers.', 'The partner chooses an answer, guesses what the writer meant, and asks one more question.')];
    }
    case 'languageMaze': {
      const drawn = piece(printMaze(c, sheet, item => `<span>${picture(item, o)}${text(item, o)}</span>`), 'Language maze');
      if (c.settings.maze) return [drawn, how(c.settings.maze.kind === 'sounds' ? 'Learners say each phrase. The sound that links the words shows them the way: /j/ turn left, /w/ straight on, /r/ turn right. At Start, they face the way the small arrow points.' : 'Learners draw a line from Start to Finish through the doorways. They can go up, down, left or right.')];
      return [drawn, how(`Learners draw a path through touching squares${c.settings.mazeDiagonal ? ', corner to corner too' : ': up, down, left or right'}.`)];
    }
    case 'logicGrid':
      return [piece(`<div class="pa-logic" style="--pa-cell:${Math.max(12, Math.min(26, (208 - c.items.length * 12) / ((c.settings.logicRows ?? []).length + 1))).toFixed(1)}mm;--pa-n:${(c.settings.logicColumns ?? []).length + 1};--pa-word:${Math.max(4, ...[...(c.settings.logicColumns ?? []), ...(c.settings.logicRows ?? [])].flatMap(w => w.split(/\s+/).map(x => x.length)))}"><div class="pa-logic-grid"><table class="pa-table"><thead><tr><th></th>${(c.settings.logicColumns ?? []).map(col => `<th scope="col">${esc(col)}</th>`).join('')}</tr></thead><tbody>${(c.settings.logicRows ?? []).map(row => `<tr><th scope="row">${esc(row)}</th>${(c.settings.logicColumns ?? []).map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table><p class="pa-soft">× no · ● yes</p></div><ol class="pa-clues">${c.items.map((item, n) => `<li><b class="n">${n + 1}</b><span>${picture(item, o)}${text(item, o)}</span></li>`).join('')}</ol></div>`, 'Logic grid')];
    case 'formFill':
      return chunks(c.items, c.settings.formColumns === 2 ? 10 : 6).map(items => {
        // On a sheet, the room that is left goes to the long answers, as more lines to write on.
        const two = c.settings.formColumns === 2, longs = items.filter(item => item.fieldKind === 'long').length;
        const alone = items.filter(item => item.fullWidth && item.fieldKind !== 'long').length, short = alone + Math.ceil((items.length - longs - alone) / (two ? 2 : 1));
        const lines = Math.max(3, Math.min(14, Math.floor((212 - short * 33 - longs * 14) / (longs || 1) / 9)));
        return piece(`${c.settings.formTitle ? `<h3 class="pa-form-title">${esc(c.settings.formTitle)}</h3>` : ''}<div class="pa-form" style="--pa-lines:${lines};--form-cols:${c.settings.formColumns ?? 1}">${items.map(item => {
        const kind = item.fieldKind ?? 'short';
        const field = kind === 'tick' || kind === 'choice' ? `<div class="pa-form-options">${(item.options ?? []).map((option, n) => `<span><i class="pa-tick-box ${kind === 'choice' ? 'round' : ''}"></i>${words(item, o, `options.${n}`, option)}</span>`).join('')}</div>` : kind === 'rating' ? `<div class="pa-form-options">${[1, 2, 3, 4, 5].map(n => `<span class="pa-rating">${n}</span>`).join('')}</div>` : `<div class="pa-form-answer ${kind === 'long' ? 'long' : ''}">${kind === 'date' ? '<span>DD / MM / YYYY</span>' : ''}</div>`;
        return `<div class="pa-form-field ${item.fullWidth || kind === 'long' ? 'full' : ''}">${picture(item, o)}<b>${words(item, o, '', item.title)}${item.required === false ? ' (optional)' : ''}</b>${item.question ? `<small>${words(item, o, 'question', item.question)}</small>` : ''}${field}</div>`;
      }).join('')}</div>`, c.settings.formTitle || 'Form completion');
      });
    case 'passWrite': {
      // For each opening line, numbered lines to write on. On a sheet there is a fold between them.
      const count = passLines(c), rows = sheet ? Math.max(1, Math.min(6, Math.floor((216 / count - 6) / 9))) : 1;
      const starters = c.items.map(item => item.title.trim()).filter(Boolean);
      const story = (starter: string) => `<div class="pa-pass">${starter ? `<p class="pa-pass-starter">${esc(starter)}</p>` : ''}${Array.from({ length: count }, (_, n) => `${sheet && (n || starter) ? '<div class="pa-foldline"><span>Fold</span></div>' : ''}<div class="pa-pass-band"><b class="n">${n + 1}</b><span class="pa-pass-lines">${'<i></i>'.repeat(rows)}</span></div>`).join('')}</div>`;
      return [...(starters.length ? starters : ['']).map(starter => piece(story(starter), 'Pass and write')),
        how('Learners read the last line and write the next one.', sheet ? 'They fold the paper back to show only their line, then pass it on.' : 'They cover the lines above it, then pass it on.')];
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
    case 'goFish': {
      // A row for each family, so a family can be left out when fewer play. Each card: one big picture, and under it the
      // three that go with it. No words, so learners remember them; a card with no picture shows its word.
      const sets = fishSets(c.items), drawn = (i: ActivityItem) => { const art = fishArt(i); return (art && picture({ ...i, picture: { ...art, layout: 'above', alt: '' } }, o)) || `<b>${esc(i.title)}</b>`; };
      const cards = sets.flatMap(set => set.cards.map(item => card(`<div class="pa-fish-main">${drawn(item)}${c.settings.fishLabels && fishArt(item) ? `<b>${esc(item.title)}</b>` : ''}</div><div class="pa-fish-rest">${set.cards.filter(x => x.id !== item.id).map(x => `<span>${drawn(x)}</span>`).join('')}</div>`, 'pa-fish')));
      const w = fishWords(c), one = c.items.find(i => fishHow(i) === 'one'), some = c.items.find(i => i.title.trim() && fishHow(i) !== 'one'), said = [one, some].flatMap(i => (i ? [`“${fishQuestion(c, i)}”`] : [])).join(' or ');
      const deals = [3, 4, 5].map(n => [n, setsInPlay(n, sets.length)]).filter(([, n]) => n), by = [...new Set(deals.map(([, n]) => n))];
      const people = (n: number) => { const x = deals.filter(d => d[1] === n).map(d => d[0]); return x.length > 1 ? `${x.slice(0, -1).join(', ')} or ${x.at(-1)}` : `${x[0]}`; };
      return [piece(grid(cards, 4, 56), 'Go fish cards', true),
        how(`Cut out the cards. Each row is a family of four. ${by.map(n => `For ${people(n)} players, use ${n} families.`).join(' ')}`,
          'Mix the cards up and deal them all, face down. Nobody shows their cards.',
          `On your turn, ask one person for one of the small pictures on your cards${said ? `: ${said}` : ''}. They answer “${w.yes}” or “${w.no}”`,
          `If they have it, ask “Can I have it, please?” or “Can I have them, please?” They say “${FISH_HERE}” and give you the card. Then give them one of yours, so everyone keeps the same number.`,
          'One question a turn. Then it’s the turn of the person on the left.', 'The first to hold a whole family of four wins the round. Put it on the table, then deal again.')];
    }
    case 'ships':
      return [piece(printShips(c, sheet), 'Battleships'),
        how('Learners work in pairs. Each needs one worksheet and doesn’t show it.', `They draw their ships on “My ships”, along the squares${gridWords(c).not.length ? ', not touching a crossed square' : ''}. Ships can go across or down.`,
          'Take turns. Say the full sentence for a square. If the English isn’t right, try once more.', 'The other learner looks at their sea and answers. Mark a miss with a circle and a hit with a cross on “Their ships”.', 'The first to sink all the ships wins.')];
    case 'secretPicture': {
      const two = paperPictures(c, random);
      return [...(['A', 'B'] as const).map((letter, n) => ({ ...piece(printSecret(c, two?.[n] ?? null, letter), 'Secret picture'), letter })),
        how('Learners work in pairs and don’t show each other their half.', 'Take turns to say the next point of your picture. The other learner marks it on “Their picture” and joins it to the last one.', 'Guess at any time. If you’re wrong, you miss a turn.', ...(two && !c.settings.gridDraw ? [`Learner A has ${two[0].name}. Learner B has ${two[1].name}.`] : []))];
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
