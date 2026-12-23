// What someone is pointing at in a task, named so that another screen can find the same thing: screens differ
// in size, text size and layout, so a place in pixels says nothing. One way for every question and activity; a
// new element needs no code here.
//
// The name has four parts, `room|part|thing|word`:
//   room   the group's room of a communicative activity (data-point-room), so two rooms never answer to one name
//   part   the nearest question (data-qid) or block of the task (data-bk)
//   thing  what is there: a control, a square, a cell. Named by its class and a short hash of its words, so a
//          shuffled list still finds the right one, and a screen without those words finds nothing. A thing
//          with no words (a card face down, a die, a gap) is named by its place among its like. Where the words
//          differ from person to person (a crossword's letters), data-point on the element names it.
//   word   in running text, the word
// Words are never sent, only the hash, and nothing at all is sent from what only one learner may see:
//   .ca-private        a role, a secret word, a learner's own picture: nobody's pointing leaves it or enters it
//   data-point-own     a choice that is hidden from the others (a survey, a bid): a learner's pointing stays
//                      on their own screen; the teacher can point there

export type Pointed = { k: string; x?: number; y?: number };
export type Found = { el: Element; /** The word, in running text. */ word?: Range };

const THING = 'button, a[href], summary, select, input, textarea, label, td, th, [contenteditable=true], [draggable], [data-sq], [data-square], [data-point], '
  + ['button', 'radio', 'checkbox', 'option', 'slider', 'switch', 'tab', 'gridcell', 'link', 'textbox', 'combobox'].map((r) => `[role=${r}]`).join(', ');
const PICTURE = 'img, svg, canvas, video, iframe, [role=img]';
const PART = '[data-qid], [data-bk]';
const ROOM = '[data-point-room]';
const HIDDEN = '.ca-private, .teacher-banner, .sync-banner, .ann-layer, [data-point-none]';
/** Words that aren't part of what a thing says: for screen readers only, or typed by a learner. */
const NOT_WORDS = '.sr-only, textarea, select, [contenteditable=true], style, script';
const MOST_WORDS = 14; // a table cell with more is running text
export const LONGEST = 200;

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

function textNodes(el: Element): Text[] {
  const out: Text[] = [], walk = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    const skip = n.parentElement?.closest(NOT_WORDS);
    if (!(skip && el.contains(skip))) out.push(n);
  }
  return out;
}
const wordsOf = (el: Element) => (el.matches(NOT_WORDS) ? '' : textNodes(el).map((n) => n.data).join(' ').replace(/\s+/g, ' ').trim());
const labelOf = (el: Element) => el.getAttribute('aria-label') || el.getAttribute('alt') || el.querySelector('img[alt]')?.getAttribute('alt') || '';
const classOf = (el: Element) => (el.getAttribute('class') ?? '').trim().split(/\s+/)[0] || el.getAttribute('type') || '';
const inline = (el: Element) => getComputedStyle(el).display.startsWith('inline') || getComputedStyle(el).display === 'contents';

const partName = (el: Element | null) => (!el ? '' : el.hasAttribute('data-qid') ? `q${el.getAttribute('data-qid')}` : `b${el.getAttribute('data-bk')}`);
const roomOf = (el: Element) => el.closest(ROOM);
/** The parts of this name in the same room, in order. */
const partsNamed = (root: Element, room: Element | null, name: string) => {
  const attr = name[0] === 'q' ? 'data-qid' : 'data-bk';
  return [...(room ?? root).querySelectorAll(`[${attr}="${CSS.escape(name.slice(1))}"]`)].filter((p) => roomOf(p) === room && !p.closest(HIDDEN));
};
/** Things of one kind that belong to this part, and not to a part inside it. */
const alike = (host: Element, part: Element | null, room: Element | null, tag: string, test: (el: Element) => boolean) =>
  [...host.querySelectorAll(tag)].filter((x) => (x.closest(PART) === part || x === part) && roomOf(x) === room && !x.closest(HIDDEN) && test(x));

const own = (el: Element) => { for (const a of ['data-point', 'data-sq', 'data-square']) if (el.hasAttribute(a)) return `[${a}="${CSS.escape(el.getAttribute(a)!)}"]`; return ''; };

function thingName(el: Element, host: Element, part: Element | null, room: Element | null, asPlace: boolean): string {
  const mark = own(el);
  if (mark) return `=${mark}~${alike(host, part, room, mark, () => true).indexOf(el)}`;
  const tag = el.tagName.toLowerCase(), words = asPlace ? '' : wordsOf(el);
  if (words) return `${tag}.${classOf(el)}#${hash(words)}~${alike(host, part, room, tag, (x) => classOf(x) === classOf(el) && wordsOf(x) === words).indexOf(el)}`;
  const same = alike(host, part, room, tag, (x) => classOf(x) === classOf(el) && (asPlace || !wordsOf(x)));
  return `${tag}.${classOf(el)}:${asPlace ? '' : hash(labelOf(el))}~${same.indexOf(el)}/${same.length}`;
}

/** The word under the pointer in a block of running text, as its number and a short hash of it. */
function wordsIn(block: Element) {
  const out: { node: Text; from: number; to: number }[] = [];
  for (const node of textNodes(block)) for (const m of node.data.matchAll(/\S+/g)) out.push({ node, from: m.index, to: m.index + m[0].length });
  return out;
}
const rangeOf = (w: { node: Text; from: number; to: number }) => { const r = w.node.ownerDocument.createRange(); r.setStart(w.node, w.from); r.setEnd(w.node, w.to); return r; };
const wordHash = (w: { node: Text; from: number; to: number }) => hash(w.node.data.slice(w.from, w.to)).slice(0, 4);
function caretAt(doc: Document, x: number, y: number): { node: Node; at: number } | null {
  const d = doc as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const p = d.caretPositionFromPoint?.(x, y);
  if (p) return { node: p.offsetNode, at: p.offset };
  const r = d.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, at: r.startOffset } : null;
}
/** The block of running text this is in. */
function blockOf(node: Node, root: Element): Element {
  let block = node.parentElement!;
  while (block !== root && !block.matches(PART) && inline(block) && block.parentElement) block = block.parentElement;
  return block;
}
const inside = (r: DOMRect, x: number, y: number) => x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1;

/** The control, square or cell this belongs to, if any. */
export function thingOf(target: Element, root: Element): Element | null {
  let el = target.closest('[data-point]') ?? target.closest(THING);
  if (el && !root.contains(el)) el = null;
  if (el?.matches('input[type=radio], input[type=checkbox]')) el = el.closest('label') ?? el;
  // A piece of a control (its icon, a word inside) is the control; a label round a text box is not one thing with it.
  if (el?.matches('td, th') && (wordsOf(el).split(' ').length > MOST_WORDS || el.querySelector('p + p, img, video'))) el = null;
  return el;
}

/** The name of something on this screen; null when it has none. */
function nameOf(el: Element, root: Element, asPlace: boolean, more = ''): string | null {
  const room = roomOf(el), part = el.closest(PART), at = part && roomOf(part) === room && root.contains(part) ? part : null;
  const host = at ?? room ?? root, partAt = at ? `${partName(at)}~${partsNamed(root, room, partName(at)).indexOf(at)}` : '';
  const k = `${room ? hash(room.getAttribute('data-point-room')!) : ''}|${partAt}|${el === host ? '' : thingName(el, host, at ?? part, room, asPlace)}|${more}`;
  // Not counted among its like: part of something hidden, so it has no name.
  return k.length <= LONGEST && !k.includes('~-1') ? k : null;
}

/** What is at this place of the screen, or null when there is nothing to name or nobody else may know. */
export function pointAt(target: Element, x: number, y: number, root: Element, teacher: boolean): Pointed | null {
  if (!root.contains(target) || target.closest(HIDDEN) || (!teacher && target.closest('[data-point-own]'))) return null;
  const name = (el: Element, asPlace: boolean, more?: string) => nameOf(el, root, asPlace, more);
  const thing = thingOf(target, root);
  if (thing) { const k = name(thing, false); return k ? { k } : null; }
  const place = (el: Element): Pointed | null => {
    const r = el.getBoundingClientRect(), k = name(el, true);
    const at = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 50) / 50;
    return k && r.width && r.height ? { k, x: at((x - r.left) / r.width), y: at((y - r.top) / r.height) } : null;
  };
  // A picture: the place in it. (An icon in running text is not one.)
  let picture = target.closest(PICTURE);
  while (picture?.parentElement?.closest('svg')) picture = picture.parentElement.closest('svg');
  if (picture && root.contains(picture) && picture.getBoundingClientRect().width > 40) return place(picture);
  // Running text: the word.
  const caret = caretAt(target.ownerDocument, x, y);
  if (caret?.node.nodeType === 3 && target.contains(caret.node)) {
    const block = blockOf(caret.node, root);
    if (block !== root) {
      const all = wordsIn(block), i = all.findIndex((w) => w.node === caret.node && caret.at >= w.from && caret.at <= w.to);
      if (i >= 0 && [...rangeOf(all[i]).getClientRects()].some((r) => inside(r, x, y))) { const k = name(block, false, `${i}.${wordHash(all[i])}`); if (k) return { k }; }
    }
  }
  // Between things: the place in the nearest block.
  let block: Element | null = target;
  while (block && block !== root && !block.matches(PART) && (inline(block) || !classOf(block))) block = block.parentElement;
  // The whole task is no place: on another screen it is laid out another way.
  return !block || block === root || !root.contains(block) || block.matches('.task-body, .frame-body, .frame-head') ? null : place(block);
}

/** How much of a name standing here would lie on words, a picture or another control: 0 when it is clear. */
export function covers(box: { left: number; top: number; width: number; height: number }, root: Element): number {
  const doc = root.ownerDocument;
  let on = 0;
  for (const fx of [0.02, 0.35, 0.68, 0.98]) for (const fy of [0.15, 0.5, 0.85]) {
    const x = box.left + fx * box.width, y = box.top + fy * box.height, el = doc.elementFromPoint(x, y);
    if (!el || !root.contains(el) || el.closest(PICTURE)) { on += 2; continue; }
    if (thingOf(el, root)) on++;
    const caret = caretAt(doc, x, y);
    if (caret?.node.nodeType !== 3) continue;
    const r = doc.createRange(); r.selectNodeContents(caret.node);
    if ([...r.getClientRects()].some((w) => inside(w, x, y))) on += 3;
  }
  return on;
}

/** The same thing on this screen, or null when it isn't here. */
export function findPointed(k: string, root: Element): Found | null {
  const [roomName, partAt, thing, word] = k.split('|');
  if (word === undefined) return null;
  const room = roomName ? [...root.querySelectorAll(ROOM)].find((r) => hash(r.getAttribute('data-point-room')!) === roomName) ?? null : null;
  if (roomName && !room) return null;
  const [partId, partN] = splitLast(partAt), part = partId ? partsNamed(root, room, partId)[partN] ?? null : null;
  if (partId && !part) return null;
  const host = part ?? room ?? root;
  // With no part of its own in the room, a thing belongs to the block the whole activity is in.
  const within = part ?? room?.closest(PART) ?? null;
  let el: Element | undefined = part ?? room ?? undefined;
  if (thing) {
    const m = /^(?:=(\[.+\])|([a-z0-9-]+)\.([^:#]*)(?:#([a-z0-9]+)|:([a-z0-9]*)))~(\d+)(?:\/(\d+))?$/i.exec(thing);
    if (!m) return null;
    const [, mark, tag, cls, said, label, at, of] = m, n = Number(at);
    if (mark) el = alike(host, within, room, mark, () => true)[n];
    else if (said) el = alike(host, within, room, tag, (x) => { const w = classOf(x) === cls && wordsOf(x); return !!w && hash(w) === said; })[n];
    else {
      const same = alike(host, within, room, tag, (x) => classOf(x) === cls && (!label || !wordsOf(x)));
      // The same number of them on both screens, or the very one by its label: never a guess.
      el = same.length === Number(of) ? same[n] : label && label !== hash('') ? same.find((x) => hash(labelOf(x)) === label) : undefined;
    }
  }
  if (!el || el.closest(HIDDEN)) return null;
  if (!word) return { el };
  const [i, h] = word.split('.'), all = wordsIn(el), at = Number(i);
  const near = all.map((w, j) => ({ w, d: Math.abs(j - at) })).filter(({ w }) => wordHash(w) === h).sort((a, b) => a.d - b.d)[0];
  return near ? { el, word: rangeOf(near.w) } : null;
}
function splitLast(s: string): [string, number] { const i = s.lastIndexOf('~'); return i < 0 ? ['', 0] : [s.slice(0, i), Number(s.slice(i + 1))]; }

/** Selected words, by their first and last word: k and to are names of words, a and b the places in them. */
export type Selected = { k: string; to: string; a: number; b: number };

/** The parts of the text nodes in a range that are words on the screen. */
function piecesOf(range: Range): { node: Text; from: number; to: number }[] {
  const top = range.commonAncestorContainer, within = top.nodeType === 1 ? (top as Element) : top.parentElement!;
  return textNodes(within).filter((n) => range.intersectsNode(n)).map((node) => {
    const from = node === range.startContainer ? range.startOffset : 0, to = node === range.endContainer ? range.endOffset : node.data.length, text = node.data.slice(from, to);
    return { node, from: from + (text.length - text.trimStart().length), to: to - (text.length - text.trimEnd().length) };
  }).filter((p) => p.to > p.from);
}

/** What is selected in the task, or null when nothing is, or nobody else may know. What someone selects in a box they type in is theirs. */
export function selectedIn(sel: Selection | null, root: Element, teacher: boolean): Selected | null {
  if (!sel?.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0), secret = HIDDEN + (teacher ? '' : ', [data-point-own]');
  if (!range.intersectsNode(root)) return null;
  const pieces = piecesOf(range).filter((p) => root.contains(p.node) && !p.node.parentElement!.closest(secret) && p.node.parentElement!.getClientRects().length);
  const name = (node: Text, at: number) => {
    const block = blockOf(node, root), all = wordsIn(block), i = all.findIndex((w) => w.node === node && at >= w.from && at < w.to), k = i < 0 || block === root ? null : nameOf(block, root, false, `${i}.${wordHash(all[i])}`);
    return k && { k, at: at - all[i].from };
  };
  if (!pieces.length) return null;
  const first = pieces[0], last = pieces[pieces.length - 1], from = name(first.node, first.from), to = name(last.node, last.to - 1);
  return from && to ? { k: from.k, to: to.k, a: from.at, b: to.at + 1 } : null;
}

/** The same words on this screen, or null when they aren't here. */
export function findSelected(s: Selected, root: Element): Range | null {
  const from = findPointed(s.k, root)?.word, to = findPointed(s.to, root)?.word;
  if (!from || !to) return null;
  const range = root.ownerDocument.createRange(), at = (r: Range, n: number) => Math.min(r.endOffset, r.startOffset + n);
  range.setStart(from.startContainer, at(from, s.a)); range.setEnd(to.startContainer, at(to, s.b));
  return range.collapsed ? null : range;
}

/** Where its words are on the screen: one box for each line. */
export function rectsOf(range: Range): Line[] {
  const lines: Line[] = [];
  for (const p of piecesOf(range)) {
    if (p.node.parentElement!.closest(HIDDEN)) continue;
    for (const r of rangeOf(p).getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const line = lines[lines.length - 1], mid = (r.top + r.bottom) / 2;
      if (line && mid > line.top && mid < line.bottom && r.left - line.right < 12 && r.left >= line.left) { line.right = Math.max(line.right, r.right); line.top = Math.min(line.top, r.top); line.bottom = Math.max(line.bottom, r.bottom); }
      else lines.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  }
  return lines;
}
type Line = { left: number; top: number; right: number; bottom: number };
