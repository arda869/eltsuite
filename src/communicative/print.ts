import { neighbours, openKey } from './maze';
import { passLines } from './passWrite';
import { snapGroup, snapQuestion, snapRule } from './snap';
import { counterCols, counterCount, counterLabel, counterLines, counterRules } from './counters';
import { solvedTiles, tileGrid, turned } from './tiles';
import { ACTIVITY_LABELS, BOARD_RULE, BOARD_H, BOARD_W, FREE_BOARDS, chartBurst, chartInstruction, chartSpots, boardSpots, ringSector, boardSpecialLabel, boardSpecialIcon, mazeStart, mazeFinish, bingoCards, boardArt, boardLayout, boardMoverOf, boardStyleOf, dominoTiles, plainText, shuffled, type ActivityConfig, type ActivityItem, type Participant } from './model';
import { printPairActivity } from './pairPrint';
import { COIN_COUNTER } from './paperKinds';
import { startFinishLine } from './startFinish';

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
// cutout: cards to cut out. letter: whose half it is (A, B). teacher: it prints only with the teacher's notes.
// Which page a piece prints on is in paperKinds.ts.
export type ActivityPrintPiece = { html: string; cutout: boolean; label: string; letter?: string; teacher?: boolean };
export type ActivityPrintOptions = { cards?: number; seed?: number; renderItem?: (item: ActivityItem) => string; media?: Record<string, { data: string }>; mono?: boolean; landscape?: boolean; words?: (item: ActivityItem, key: string) => string };
const source = (src: string, o: ActivityPrintOptions) => o.media?.[src]?.data ?? (/^(https?:|data:image\/)/.test(src) ? src : '');
const picture = (item: ActivityItem, o: ActivityPrintOptions) => {
  const src = item.picture && ((o.mono && item.picture.bw && source(item.picture.bw, o)) || source(item.picture.src, o));
  return src ? `<img class="pa-picture${item.picture?.layout && item.picture.layout !== 'above' ? ` pl-${item.picture.layout}` : ''}" src="${esc(src)}" alt="${esc(item.picture?.alt)}" style="object-fit:${item.picture?.fit === 'contain' ? 'contain' : 'cover'};object-position:${esc(item.picture?.position || '50% 50%')}">` : '';
};
const text = (item: ActivityItem, o: ActivityPrintOptions) => o.renderItem?.(item) || esc(plainText(item.content) || item.title);
// A field's words with their marks when the card has them (src/communicative/richFields.ts), else the plain words.
const words = (item: ActivityItem, o: ActivityPrintOptions, key: string, plain: unknown) => o.words?.(item, key) || esc(plain);
// Start and Finish (option A): a dashed starting line and an arrow, or a chequered strip, with the big word
// and a small line under it. Accent colour only; black and white prints it in ink.
const startFinish = (item: ActivityItem) => `<span class="pa-sf">${item.special === 'start' ? '<i class="pa-sf-line"></i><svg class="pa-sf-arrow" viewBox="0 0 40 20" aria-hidden="true"><path d="M2 10h33M27 3l8 7-8 7"/></svg>' : '<i class="pa-sf-chequer"></i>'}<b class="pa-sf-word">${item.special === 'start' ? 'Start' : 'Finish'}</b><small class="pa-sf-small">${esc(startFinishLine(item))}</small></span>`;
const isEnd = (item: ActivityItem) => item.special === 'start' || item.special === 'finish';
const square = (item: ActivityItem, o: ActivityPrintOptions) => isEnd(item) ? startFinish(item) : `${picture(item, o)}${item.special ? `<i class="pa-special-icon">${boardSpecialIcon(item)}</i>` : ''}<span>${item.special ? esc(boardSpecialLabel(item)) : words(item, o, '', item.title || plainText(item.content))}</span>`;
const useful = (value?: string, item?: ActivityItem, o?: ActivityPrintOptions) => value?.trim() ? `<div class="pa-useful"><b>Useful language</b>${value.split('\n').filter(Boolean).map((x, n) => `<span>${item && o && item.useful === value ? words(item, o, `useful.${n}`, x) : esc(x)}</span>`).join('')}</div>` : '';
const card = (content: string, cls = '', label = '') => `<article class="cut-card ${cls}">${label ? `<span class="pa-label">${esc(label)}</span>` : ''}${content}</article>`;
const grid = (cards: string[], cols: number) => `<div class="pa-cut-grid" style="--pa-cols:${cols}">${cards.join('')}</div>`;
const section = (lead: string, html: string) => `<div class="pa-activity">${lead.trim() ? `<p class="pa-lead">${esc(lead)}</p>` : ''}${html}</div>`;
function dieNet() {
  const faces=[{x:30,y:5,n:2},{x:5,y:30,n:3},{x:30,y:30,n:1},{x:55,y:30,n:4},{x:30,y:55,n:5},{x:30,y:80,n:6}];
  const pips: Record<number,number[]>={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
  const tiles=faces.map(f=>`<rect x="${f.x}" y="${f.y}" width="25" height="25" fill="white" stroke="#555" stroke-dasharray="1 1"/>${pips[f.n].map(p=>`<circle cx="${f.x+6+(p%3)*6.5}" cy="${f.y+6+Math.floor(p/3)*6.5}" r="1.8" fill="#222"/>`).join('')}`).join('');
  const tabs=['30,5 34,1 51,1 55,5','5,30 1,34 1,51 5,55','5,30 9,26 26,26 30,30','55,30 59,26 76,26 80,30','80,30 84,34 84,51 80,55','30,55 26,59 26,76 30,80','55,55 59,59 59,76 55,80','30,80 26,84 26,101 30,105','55,80 59,84 59,101 55,105','30,105 34,109 51,109 55,105'];
  return `<div class="pa-die"><h3>A die to make</h3><p>Cut around the outside. Fold the dotted lines. Glue the tabs inside.</p><svg role="img" aria-label="A net for a six-sided die, with glue tabs" viewBox="0 0 86 111" style="width:86mm;height:111mm">${tabs.map(points=>`<polygon points="${points}" fill="#eee" stroke="#555" stroke-width=".3"/>`).join('')}${tiles}</svg></div>`;
}
// A maze with walls, as on the print trial: walls drawn in ink, gaps where learners can pass, closed squares
// in grey, Start and Finish named. The way out is never marked on the learners' page.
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
    return `<div class="pa-mz ${sides}">${end ? `<b>${end}</b>` : ''}${facing}<span>${picture(it, o)}${text(it, o)}</span></div>`;
  }).join('');
  const how = m.kind === 'sounds'
    ? 'Say each phrase. The sound that links the words tells you the way: /j/ turn left, /w/ straight on, /r/ turn right. At Start, face the way the arrow points.'
    : 'Draw a line from Start to Finish through the gaps in the walls. You can go up, down, left or right.';
  return `<div class="pa-maze-walled" style="--maze-cols:${m.cols};--maze-rows:${m.rows}">${squares}</div><p class="pa-soft">${esc(how)}</p>`;
}
function chunks<T>(items: T[], size: number): T[][] { return Array.from({ length: Math.ceil(items.length / size) }, (_, n) => items.slice(n * size, (n + 1) * size)); }
// A winding path that fills its board: as many squares in a row as fill the last row best;
// that row's squares are wider if they must be. No empty corner is left in the frame.
function pathLayout(count: number, wide: boolean) {
  const want = boardLayout(count, 'snake', wide);
  // The best number of squares in a row: near the usual one, with a last row that is full or nearly so.
  const cost = (n: number) => { const last = count % n || n; return Math.abs(n - want.cols) + (1 - last / n) * 4; };
  const cols = [want.cols - 2, want.cols - 1, want.cols, want.cols + 1, want.cols + 2].filter(n => n > 1 && n <= count).sort((a, b) => cost(a) - cost(b))[0] ?? want.cols, rows = Math.ceil(count / cols), last = count - (rows - 1) * cols;
  const at = (n: number) => {
    const row = Math.floor(n / cols), size = row === rows - 1 ? last : cols, wide = row === rows - 1 ? cols : last, k = n % cols;
    return `grid-row:${rows - row};grid-column:${(row % 2 === 0 ? k : size - 1 - k) * wide + 1} / span ${wide}`;
  };
  return { cols, rows, tracks: cols * last, at };
}
export function printActivity(c: ActivityConfig, o: ActivityPrintOptions = {}): ActivityPrintPiece[] {
  let seed = o.seed ?? 8191;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // No instruction inside the activity: the teacher writes any words above it, in the task.
  const piece = (html: string, label: string, cutout = false): ActivityPrintPiece => ({ html: section('', html).replace('pa-activity', `pa-activity${o.mono ? ' pa-mono' : ''}`), label, cutout });
  const itemCards = (items: ActivityItem[], cls: string, perPage: number, cols: number, render: (item: ActivityItem, n: number) => string) => chunks(items.map((item, n) => card(render(item, n), cls)), perPage).map(cards => piece(grid(cards, cols), ACTIVITY_LABELS[c.kind], true));
  switch (c.kind) {
    case 'board': {
      const style = boardStyleOf(c.settings.boardStyle);
      const { cols, rows, cells } = boardLayout(c.items.length, style, !!o.landscape); // on a landscape page a big board spreads sideways
      const art = boardArt(c.items.length, style);
      const path = style === 'snake' ? pathLayout(c.items.length, !!o.landscape) : null;
      const at = path?.at ?? ((n: number) => `grid-row:${cells[n].row};grid-column:${cells[n].col}`);
      // A free board (race track, ring of bubbles, squares round the edge): drawn to the same plan as on screen,
      // with the question in the middle.
      const free = FREE_BOARDS.includes(style);
      const spots = free ? boardSpots(c.items.length, style) : [];
      const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
      const under = style === 'ring' ? `<svg class="pa-free-under" viewBox="0 0 ${BOARD_W} ${BOARD_H}" preserveAspectRatio="none">${c.items.map((item, n) => `<path d="${ringSector(n, c.items.length)}" class="pa-sector ${esc(item.special || '')}"/>`).join('')}<path class="pa-direction" d="M415 12Q480 -2 550 12m-13-10 13 10-16 5"/></svg>` : style === 'track' ? `<svg class="pa-free-under" viewBox="0 0 ${BOARD_W} ${BOARD_H}" preserveAspectRatio="none"><rect class="pa-lane" x="11" y="51" width="978" height="578" rx="289"/><rect class="pa-infield" x="129" y="169" width="742" height="342" rx="171"/></svg>` : style === 'circles' ? `<svg class="pa-free-under" viewBox="0 0 ${BOARD_W} ${BOARD_H}" preserveAspectRatio="none"><ellipse class="pa-ring" cx="500" cy="340" rx="400" ry="250"/></svg>` : '';
      const freeBoard = `<div class="pa-free pa-free-${style}" style="--pa-board-font:${c.items.length > 30 ? '9' : c.items.length > 16 ? '10.4' : '12'}pt">${under}${style === 'border' ? `<svg class="pa-route-arrows" viewBox="0 0 ${BOARD_W} ${BOARD_H}" preserveAspectRatio="none">${spots.slice(0, -1).map((sp, n) => { const next = spots[n + 1], angle = Math.atan2(next.y - sp.y, next.x - sp.x) * 180 / Math.PI; return `<path d="M-6-4 1 0-6 4M-10 0H1" transform="translate(${(sp.x + next.x) / 2} ${(sp.y + next.y) / 2}) rotate(${angle})"/>`; }).join('')}</svg>` : ''}${c.settings.boardCentre ? `<div class="pa-free-centre ${style === 'circles' ? 'bubble' : ''}">${esc(c.settings.boardCentre)}</div>` : ''}${spots.map((sp, n) => { const item = c.items[n]; return item ? `<div class="pa-sq pa-free-sq ${sp.round ? 'round' : ''} ${item.special ? 'special' : ''} ${esc(item.special || '')}" style="left:${pct(sp.x - sp.w / 2, BOARD_W)};top:${pct(sp.y - sp.h / 2, BOARD_H)};width:${pct(sp.w, BOARD_W)};height:${pct(sp.h, BOARD_H)}${sp.angle ? `;transform:rotate(${sp.angle.toFixed(1)}deg)` : ''}"><div class="pa-up"${(((sp.angle % 360) + 360) % 360) > 95 && (((sp.angle % 360) + 360) % 360) < 265 ? ' style="transform:rotate(180deg)"' : ''}><b class="n">${n + 1}</b><i class="pa-counter-slot"></i>${square(item, o)}</div></div>` : ''; }).join('')}</div>`;
      const board = free ? freeBoard : `<div class="pa-board pa-board-${style}" style="grid-template-columns:repeat(${path?.tracks ?? cols},minmax(0,1fr));grid-template-rows:repeat(${path?.rows ?? rows},minmax(0,1fr));--pa-cols-n:${path?.cols ?? cols};--pa-rows-n:${path?.rows ?? rows};--pa-board-font:${c.items.length > 36 ? '9.6' : c.items.length > 16 ? '12' : '14'}pt">${style === 'spiral' ? `<div class="pa-board-art">${art}</div>` : ''}${c.items.map((item, n) => `<div class="pa-sq ${item.special ? 'special' : ''} ${esc(item.special || '')}" style="${at(n)}"><b class="n">${n + 1}</b><i class="pa-counter-slot"></i>${square(item, o)}</div>`).join('')}${style === 'ladders' ? `<div class="pa-board-art">${art}</div>` : ''}</div>`;
      // The board fills a landscape page. How to move, and what to use as a counter, are printed under it, so
      // the rules travel with the paper. No counters to cut out: learners use a coin.
      const mover = boardMoverOf(c.settings.mover);
      const rule = `<p class="pa-board-rule"><b>${mover === 'coin' ? 'Coin' : 'Die'}</b> ${esc(BOARD_RULE[mover])} ${mover === 'coin' ? 'Use another coin as your counter.' : COIN_COUNTER}</p>`;
      return [piece(`<div class="pa-board-page">${board}${rule}</div>`, 'Board game'), ...(mover === 'die' && c.settings.printDie ? [piece(dieNet(),'Die net',true)] : [])];
    }
    case 'bingo': {
      const count = Math.max(1, Math.min(100, o.cards ?? c.settings.printCards ?? 12));
      const people: Participant[] = Array.from({ length: count }, (_, n) => ({ id: String(n), name: `Card ${n + 1}` }));
      const cards = bingoCards(c, people, random), size = c.settings.gridSize ?? 4;
      // As many cards on a page as stay readable: small grids and short words fit more.
      const longest = Math.max(0, ...c.items.map(item => (item.title || plainText(item.content)).length));
      const pictures = c.items.some(item => item.picture?.src);
      const word = Math.max(0, ...c.items.flatMap(item => (item.title || plainText(item.content)).split(/\s+/).map(w => w.length)));
      // Three cards across only when every word fits its square: a word is never broken.
      const perCol = size === 3 && word <= 5 ? 3 : 2;
      const perPage = size === 3 ? (pictures || longest > 18 || perCol === 2 ? 6 : 9) : size === 4 ? (pictures || longest > 22 ? 4 : 6) : (longest > 14 || pictures ? 2 : 4);
      // With “each card in its own colour”, the cards take turns through the palette.
      const TINTS = ['#c8764a', '#3d7fc1', '#3f8a5c', '#8a4fa3', '#c99a1e', '#5b6b7a', '#e07a5f'];
      const pages = chunks(people.map((p, n) => card(`<div class="pa-bingo-head" ${c.settings.randomColours ? `style="--accent-ink:${TINTS[n % TINTS.length]};--accent:${TINTS[n % TINTS.length]}"` : ''}><b>Bingo</b><span>${esc(p.name)}</span></div><div class="pa-bingo-grid" style="grid-template-columns:repeat(${size},1fr);--pa-n:${size};--pa-word:${Math.max(4, word)}">${cards[p.id].map(id => { const item = c.items.find(i => i.id === id); return `<span>${id === '__free__' ? 'Free' : item ? picture(item, o) + text(item, o) : ''}</span>`; }).join('')}</div>`, 'pa-bingo' + (c.settings.randomColours ? ` pa-tint pa-tint-${n % 7}` : ''))), perPage).map(group => piece(grid(group, perCol), 'Bingo cards', true));
      // The words to call, in an order to call them in, for the teacher's notes only.
      const calls = `<div class="pa-caller"><span class="tnotes-h">Words to call</span><p class="pa-pair-rule">Already mixed up. Tick each one when you call it.</p><ol>${shuffled(c.items, random).map(item => `<li class="pa-caller-strip"><i class="pa-tick-box"></i>${picture(item, o)}<span>${text(item, o)}</span>${item.call?.trim() && item.call !== (plainText(item.content) || item.title) ? `<small>${words(item, o, 'call', item.call)}</small>` : ''}</li>`).join('')}</ol></div>`;
      return [...pages, { ...piece(calls, 'Words to call'), teacher: true }];
    }
    case 'dominoes': {
      const tiles = shuffled(dominoTiles(c.items), random);
      return chunks(tiles, 12).map(group => piece(grid(group.map(tile => card(`<span>${picture({id:tile.id,title:tile.left,picture:tile.leftPicture},o)}${esc(tile.left)}</span><span>${picture({id:tile.id,title:tile.right,picture:tile.rightPicture},o)}${esc(tile.right)}</span>`, 'pa-dom')), 2), 'Dominoes', true));
    }
    case 'memory': {
      const groups = c.settings.memoryLayout === 'two' ? (['a', 'b'] as const).map(side => shuffled(c.items, random).map(item => ({ item, side }))) : [shuffled(c.items.flatMap(item => [{ item, side: 'a' }, { item, side: 'b' }]), random)];
      return groups.flatMap((halves, n) => chunks(halves, 16).map(group => piece(`${c.settings.memoryLayout === 'two' ? `<h3>Group ${n === 0 ? 'A' : 'B'}</h3>` : ''}${grid(group.map(({ item, side }) => card(side === 'a' ? picture(item, o) + text(item, o) : picture({ ...item, picture: item.matchPicture }, o) + words(item, o, 'match', item.match), 'pa-memory')), 4)}`, 'Pelmanism cards', true)));
    }
    case 'strips':
      return chunks(shuffled(c.items, random), 10).map(group => piece(grid(group.map(item => card(`${picture(item, o)}<span>${text(item, o)}</span>`, 'pa-strip')), 1), 'Story strips', true));
    case 'cue':
      return itemCards(c.items, 'pa-cue', 4, 2, item => `<span class="pa-role">${esc(item.cardType === 'secret' ? 'Secret objective' : item.cardType || 'Character')}</span><h3>${words(item, o, 'title', item.title)}</h3>${picture(item, o)}<div>${text(item, o)}</div>${useful(item.useful || c.settings.useful, item, o)}`);
    case 'taboo':
      return itemCards(c.items, 'pa-taboo', 8, 2, item => `<h3>${words(item, o, '', item.title)}</h3>${picture(item, o)}<div class="pa-taboo-words"><span class="pa-label">Do not say</span>${(item.taboo ?? []).map((word, n) => `<span>${words(item, o, `taboo.${n}`, word)}</span>`).join('')}</div>`);
    case 'speaking': {
      // On paper a timer is one small line: what it is and how long.
      const t = c.settings.seconds ?? 60, m = Math.floor(t / 60), sec = t % 60;
      const long = c.settings.timerDirection === 'up' ? 'counting up' : [m ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', sec ? `${sec} seconds` : ''].filter(Boolean).join(' ');
      return [piece(`<p class="pa-timer-line"><span class="pa-label">Timer</span> ${esc(long)}</p>`, 'Timer')];
    }
    case 'findSomeone':
      return [piece(`<table class="pa-fsw" style="--pa-row-height:${c.items.length > 10 ? '9' : '15.5'}mm"><thead><tr><th>Find someone who…</th><th>Name</th>${c.settings.showFollowUp ? '<th>One extra detail</th>' : ''}</tr></thead><tbody>${c.items.map(item => `<tr><td>${picture(item, o)}${words(item, o, '', item.title)}${item.question ? `<small>${words(item, o, 'question', item.question)}</small>` : ''}</td><td class="write"></td>${c.settings.showFollowUp ? '<td class="write"></td>' : ''}</tr>`).join('')}</tbody></table>${c.settings.nameOnce ? '<p class="pa-soft">Use each name once.</p>' : ''}${useful(c.settings.useful)}`, 'Find someone who')];
    case 'survey':
      return c.items.map(item => piece(`<h3>${picture(item, o)}${words(item, o, '', item.title)}</h3><table class="pa-survey"><thead><tr><th>Answer</th>${Array.from({ length: 5 }, () => '<th><span>Name</span><i></i></th>').join('')}</tr></thead><tbody>${(item.options ?? []).map((option, n) => `<tr><th scope="row">${words(item, o, `options.${n}`, option)}</th>${Array.from({ length: 5 }, () => '<td><i class="pa-tick-box"></i></td>').join('')}</tr>`).join('')}</tbody></table>`, 'Survey'));
    case 'ranking': {
      // The ideas once, each with a box for its place. A Diamond 9 stands beside them, to write their letters in.
      const diamond = c.settings.layout === 'diamond' ? `<div class="pa-diamond">${[1, 2, 3, 2, 1].map(length => `<div>${'<span></span>'.repeat(length)}</div>`).join('')}</div>` : '';
      const ideas = `<ol class="pa-rank">${shuffled(c.items, random).map((item, n) => `<li>${diamond ? `<b>${String.fromCharCode(65 + n)}</b>` : '<i class="pa-rank-box"></i>'}<span>${picture(item, o)}${text(item, o)}</span></li>`).join('')}</ol>`;
      return [piece(`${diamond ? `<div class="pa-rank-diamond">${ideas}${diamond}</div>` : ideas}${useful(c.settings.useful)}`, 'Ranking')];
    }
    case 'opinion':
      return c.items.map(item => piece(`<div class="pa-opinion"><p>${picture(item, o)}${words(item, o, '', item.title)}</p><div class="pa-opinion-line">${Array.from({ length: 5 }, () => '<i></i>').join('')}</div><div class="pa-opinion-labels"><span>${esc(c.settings.lowLabel || 'Strongly disagree')}</span><span>${esc(c.settings.highLabel || 'Strongly agree')}</span></div><p>Because <span class="pa-answer-line"></span></p></div>`, 'Opinion line'));
    case 'guessChart': {
      // The instructions, then the chart: numbered shapes round a starburst with the question in it.
      const spots = chartSpots(c.items.length);
      const shape = (sp: { x: number; y: number; shape: string }) => sp.shape === 'circle' ? `<circle cx="${sp.x}" cy="${sp.y}" r="62"/>` : sp.shape === 'square' ? `<rect x="${sp.x - 58}" y="${sp.y - 58}" width="116" height="116"/>` : `<path d="M${sp.x} ${sp.y - 70}L${sp.x + 70} ${sp.y + 52}L${sp.x - 70} ${sp.y + 52}Z"/>`;
      const chart = `<svg class="pa-chart" viewBox="0 0 1000 640" aria-hidden="true"><path class="pa-chart-burst" d="${chartBurst()}"/><text x="500" y="314" class="pa-chart-q">Why did you</text><text x="500" y="346" class="pa-chart-q">write…?</text><g class="pa-chart-shapes">${spots.map(shape).join('')}</g>${spots.map((sp, n) => `<text x="${sp.x + (sp.shape === 'triangle' ? 0 : 44)}" y="${sp.y - (sp.shape === 'triangle' ? 32 : 40)}" class="pa-chart-n">${n + 1}</text>`).join('')}</svg>`;
      return [piece(`<ol class="pa-chart-steps">${c.items.map((item, n) => `<li>${esc(chartInstruction(n, item.title))}</li>`).join('')}</ol><p class="pa-chart-then">Swap charts with your partner. Guess what each answer is about, then ask: “Why did you write…?”</p>${chart}`, 'Guess my answers')];
    }
    case 'languageMaze':
      if (c.settings.maze) return [piece(walledMaze(c, o), 'Language maze')];
      return [piece(`<div class="pa-maze" style="--maze-cols:${c.settings.mazeCols ?? 5};--maze-rows:${Math.ceil(c.items.length / (c.settings.mazeCols ?? 5))}">${c.items.map(item => `<div>${item.id === mazeStart(c) || item.id === mazeFinish(c) ? `<b>${item.id === mazeStart(c) ? 'Start' : 'Finish'}</b>` : ''}<span>${picture(item, o)}${text(item, o)}</span></div>`).join('')}</div><p class="pa-soft">Draw a path through touching cells${c.settings.mazeDiagonal ? ', including diagonals' : ' above, below, left or right'}.</p>`, 'Language maze')];
    case 'logicGrid':
      return [piece(`<div class="pa-logic" style="--pa-n:${(c.settings.logicColumns ?? []).length + 1};--pa-word:${Math.max(4, ...[...(c.settings.logicColumns ?? []), ...(c.settings.logicRows ?? [])].flatMap(w => w.split(/\s+/).map(x => x.length)))}"><table><thead><tr><th></th>${(c.settings.logicColumns ?? []).map(col => `<th scope="col">${esc(col)}</th>`).join('')}</tr></thead><tbody>${(c.settings.logicRows ?? []).map(row => `<tr><th scope="row">${esc(row)}</th>${(c.settings.logicColumns ?? []).map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table><div><h3>Clues</h3><ol>${c.items.map(item => `<li>${picture(item, o)}${text(item, o)}</li>`).join('')}</ol></div></div><p class="pa-soft">Mark × for no and ● for yes.</p>`, 'Logic grid')];
    case 'formFill':
      return chunks(c.items, c.settings.formColumns === 2 ? 10 : 6).map(items => piece(`${c.settings.formTitle ? `<h3 class="pa-form-title">${esc(c.settings.formTitle)}</h3>` : ''}<div class="pa-form" style="--form-cols:${c.settings.formColumns ?? 1}">${items.map(item => {
        const kind = item.fieldKind ?? 'short';
        const field = kind === 'tick' || kind === 'choice' ? `<div class="pa-form-options">${(item.options ?? []).map((option, n) => `<span><i class="pa-tick-box ${kind === 'choice' ? 'round' : ''}"></i>${words(item, o, `options.${n}`, option)}</span>`).join('')}</div>` : kind === 'rating' ? `<div class="pa-form-options">${[1, 2, 3, 4, 5].map(n => `<span class="pa-rating">${n}</span>`).join('')}</div>` : `<div class="pa-form-answer ${kind === 'long' ? 'long' : ''}">${kind === 'date' ? '<span>DD / MM / YYYY</span>' : ''}</div>`;
        return `<div class="pa-form-field ${item.fullWidth || kind === 'long' ? 'full' : ''}">${picture(item, o)}<b>${words(item, o, '', item.title)}${item.required === false ? ' (optional)' : ''}</b>${item.question ? `<small>${words(item, o, 'question', item.question)}</small>` : ''}${field}</div>`;
      }).join('')}</div>`, c.settings.formTitle || 'Form completion'));
    case 'passWrite': {
      // A folded-paper sheet for each opening line: numbered writing bands with a fold line between them.
      const count = passLines(c), rows = count > 8 ? 1 : 2;
      const starters = c.items.map(item => item.title.trim()).filter(Boolean);
      const sheet = (starter: string) => `<div class="pa-pass" style="--pa-pass-rows:${rows}"><p class="pa-pass-how"><b class="pa-label">Pass and write</b> Read the last line. Write the next one. Fold the paper back so only your line shows, then pass it on.</p>${starter ? `<p class="pa-pass-starter">${esc(starter)}</p>` : ''}${Array.from({ length: count }, (_, n) => `${n || starter ? '<div class="pa-fold" aria-hidden="true"><span>Fold</span></div>' : ''}<div class="pa-pass-band"><b>${n + 1}</b><span class="pa-pass-lines">${'<i></i>'.repeat(rows)}</span></div>`).join('')}</div>`;
      return (starters.length ? starters : ['']).map(starter => piece(sheet(starter), 'Pass and write'));
    }
    case 'tiles': {
      // Square tiles with a word on each edge, mixed up and turned, to cut out. The outside edges stay blank.
      const { cols } = tileGrid(c), solved = solvedTiles(c);
      const tiles = shuffled(solved, random).map(edges => turned(edges, Math.floor(random() * 4)));
      const tile = (edges: string[]) => card(`<span class="pa-tile-face">${edges.map((word, side) => `<span class="pa-tile-edge pa-e${side}">${esc(word)}</span>`).join('')}</span>`, 'pa-tile');
      return chunks(tiles, cols * 4).map(group => piece(`<div class="pa-tiles" style="--pa-tile:${cols > 3 ? 42 : 52}mm">${grid(group.map(tile), cols)}</div>`, 'Four-sided tiles', true));
    }
    case 'snap': {
      // One card for each word, mixed up, to cut out. The rules go on the first sheet, so they travel with the cards.
      const cards = shuffled(c.items.flatMap(item => snapGroup(item)), random).map(word => card(`<span>${esc(word)}</span>`, 'pa-snap-card'));
      const how = `<p class="pa-pass-how"><b class="pa-label">Snap</b> Deal the cards face down. Take turns to turn one over onto the pile. ${esc(snapQuestion(c))} The first to say “Snap” wins the pile. ${esc(snapRule(c))}</p>`;
      return chunks(cards, 20).map((group, n) => piece(`${n === 0 ? how : ''}${grid(group, 4)}`, 'Snap cards', true));
    }
    case 'counters': {
      // The board on a landscape page, with its lines, and the rules under it. Learners use coins as counters.
      const cols = counterCols(c), rows = Math.ceil(c.items.length / cols);
      const W = cols * 40, H = rows * 28, at = (n: number) => ({ x: (n % cols) * 40 + 20, y: Math.floor(n / cols) * 28 + 14 });
      const index = new Map(c.items.map((item, n) => [item.id, n]));
      const lines = counterLines(c).map(([a, b]) => { const p = at(index.get(a)!), q = at(index.get(b)!); return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`; }).join('');
      const spaces = c.items.map((item, n) => { const p = at(n); return `<div class="pa-ct-space ${item.special ? 'special' : ''}" style="left:${((p.x - 17) / W * 100).toFixed(3)}%;top:${((p.y - 11) / H * 100).toFixed(3)}%;width:${(34 / W * 100).toFixed(3)}%;height:${(22 / H * 100).toFixed(3)}%"><b class="n">${n + 1}</b>${picture(item, o)}<span>${item.special ? esc(counterLabel(item)) : words(item, o, '', counterLabel(item) || plainText(item.content))}</span></div>`; }).join('');
      const board = `<div class="pa-ct" style="aspect-ratio:${W}/${H};--pa-ct-ratio:${(W / H).toFixed(4)};--pa-ct-font:${c.items.length > 20 ? '10.4' : c.items.length > 12 ? '12' : '14'}pt"><svg class="pa-ct-lines" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${spaces}</div>`;
      const rules = `<ol class="pa-ct-rules">${[counterCount(c) > 1 ? `Use ${counterCount(c)} coins as your counters.` : COIN_COUNTER, ...counterRules(c)].map(rule => `<li>${esc(rule)}</li>`).join('')}</ol>`;
      return [piece(`<div class="pa-ct-page">${board}${rules}</div>`, 'Counters on a board')];
    }
    case 'spot': {
      const versions = c.settings.versions ?? [];
      // A sheet for each learner, with one picture. Each is whole: never cut, never beside the other's picture.
      return versions.map((v, n) => { const letter = String.fromCharCode(65 + n); return { ...piece(`<section class="pa-version"><span class="pa-role"><b>${letter}</b>${esc(v.name)}</span><div class="pa-version-frame"><img class="pa-version-picture" src="${esc(source(v.picture.src, o))}" alt="${esc(v.picture.alt)}" style="width:100%;height:100%;max-width:none;max-height:none;margin:0;object-fit:${v.picture.fit === 'contain' ? 'contain' : 'cover'};object-position:${esc(v.picture.position || '50% 50%')}"></div><p>Describe your picture. Keep it hidden from your partner.</p></section>`, 'Spot the difference'), letter }; });
    }
    default:
      return printPairActivity(c, o, { piece, card, grid, picture, text, shuffle: items => shuffled(items, random) });
  }
}
