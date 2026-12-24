import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { plainText, type ActivityItem, type ActivityKind, type ActivityPicture } from './model';
import { pairGridColumns } from './PairActivitySettings';
import { fieldDoc, mainWords, ownTitle } from './richFields';
import { CardField } from './CardEditor';

// The items of an activity as a small spreadsheet: type, press Tab to move on, Enter to go down, and paste
// straight from Excel or Google Sheets (many rows and columns at once). Select several cells with Shift or by
// dragging, then copy them or press Delete to clear them. Drag a row by its number to move it (or press
// Alt with the up or down arrow).

export type GridColumn = {
  key: string; label: string; width?: string; placeholder?: string;
  options?: { value: string; label: string }[];
  get: (item: ActivityItem) => string;
  /** The card editor in the cell: 'card' can hold a picture, 'words' holds words and marks. */
  rich?: 'card' | 'words';
  /** The cell's words with their marks (null when plain). */
  doc?: (item: ActivityItem) => JSONContent | null;
  /** Where a 'card' cell keeps its picture. */
  picture?: 'picture' | 'matchPicture';
};
/** doc: the words with their marks; null when plain; left out when only plain words came (a paste). */
export type GridChange = { row: number; key: string; value: string; doc?: JSONContent | null };

const titleOf = (i: ActivityItem) => i.title ?? '';
const text = (key: string, label: string, placeholder = '', width = '1fr'): GridColumn => ({ key, label, placeholder, width, get: i => String((i as Record<string, unknown>)[key] ?? '') });
const SPECIALS = [{ value: '', label: 'Ordinary square' }, { value: 'start', label: 'Start' }, { value: 'finish', label: 'Finish' }, { value: 'again', label: 'Roll again' }, { value: 'back', label: 'Go back' }, { value: 'miss', label: 'Miss a turn' }];
const CARD_TYPES = [{ value: 'character', label: 'Character' }, { value: 'information', label: 'Information' }, { value: 'secret', label: 'Secret objective' }, { value: 'opinion', label: 'Opinion prompt' }, { value: 'problem', label: 'Problem' }];

export function gridColumns(kind: ActivityKind): GridColumn[] {
  const main = (label: string, placeholder: string): GridColumn => ({ key: 'title', label, placeholder, width: '1.4fr', get: titleOf });
  switch (kind) {
    case 'board': return [main('Square', 'What learners talk about'), { key: 'special', label: 'Special', width: '170px', options: SPECIALS, get: i => i.special ?? '' }, { ...text('move', 'Back by', '2', '90px'), get: i => i.special === 'back' ? String(i.move ?? 2) : '' }];
    case 'bingo': return [main('Word', 'On the cards'), text('call', 'Call (optional)', 'What the caller says', '1.6fr')];
    case 'dominoes': case 'memory': return [main('Card', 'First half'), text('match', 'Matching half', 'Second half')];
    case 'strips': return [main('Strip', 'In the correct order')];
    case 'cue': return [main('Card title', 'A hotel guest'), { key: 'cardType', label: 'Type', width: '160px', options: CARD_TYPES, get: i => i.cardType ?? 'character' }, { key: 'text', label: 'Card text', width: '2fr', placeholder: 'What it says', get: i => plainText(i.content) }, { key: 'useful', label: 'Useful language', width: '1.2fr', placeholder: 'Phrases to use', get: i => (i.useful ?? '').split('\n').filter(Boolean).join(' · ') }];
    case 'survey': return [main('Question', 'What learners ask'), { key: 'options', label: 'Answers', width: '1.6fr', placeholder: 'Separated by ;', get: i => (i.options ?? []).join('; ') }];
    case 'findSomeone': return [main('Find someone who…', 'has been to Japan.'), text('question', 'Question', 'Have you ever been to Japan?'), text('followUp', 'Follow-up', 'When did you go?')];
    case 'ranking': return [main('Item', 'Something to rank')];
    case 'languageMaze': return [main('Cell', 'A word or phrase, in grid order')];
    case 'logicGrid': return [main('Clue', 'A clue learners use to deduce a match')];
    case 'formFill': return [main('Field label', 'For example: First name'), { key: 'fieldKind', label: 'Type', width: '150px', options: [{ value: 'short', label: 'Short answer' }, { value: 'long', label: 'Long answer' }, { value: 'tick', label: 'Tick boxes' }, { value: 'choice', label: 'Choose one' }, { value: 'rating', label: 'Rating' }, { value: 'date', label: 'Date' }], get: i => i.fieldKind ?? 'short' }, { key: 'options', label: 'Options', placeholder: 'Separated by ;', get: i => (i.options ?? []).join('; ') }, { key: 'accepted', label: 'Answer key (optional)', placeholder: 'Alternatives separated by |', get: i => (i.accepted ?? []).join(' | ') }];
    case 'guessChart': return [main('Write…', 'the name of a food you’re trying to cut down on')];
    case 'opinion': return [main('Statement', 'Something to agree or disagree with')];
    case 'passWrite': return [main('Opening line (optional)', 'The door was open when we arrived.')];
    case 'tiles': return [main('Word', 'go'), text('match', 'Matching word', 'went')];
    case 'snap': return [main('Card', 'look after'), { key: 'options', label: 'Cards that match it', width: '1.6fr', placeholder: 'take care of; mind', get: i => (i.options ?? []).join('; ') }];
    case 'ships': return [main('Down the side', 'She'), text('match', 'Along the top', 'play tennis')];
    case 'secretPicture': return [main('Up the side', 'A'), text('match', 'Along the bottom', '1')];
    case 'goFish': return [main('Word', 'an apple'), text('match', 'Family', 'Fruit')];
    case 'counters': return [main('Space', 'The language learners use there'), { key: 'special', label: 'Start or Finish', width: '150px', options: [{ value: '', label: 'Ordinary space' }, { value: 'start', label: 'Start' }, { value: 'finish', label: 'Finish' }], get: i => i.special === 'start' || i.special === 'finish' ? i.special : '' }];
    case 'speaking': return [{ key: 'title', label: 'Prompt title', placeholder: 'Optional, for example: Your last holiday', width: '1fr', get: titleOf }, { key: 'text', label: 'Prompt', width: '2fr', placeholder: 'What learners talk about', get: i => plainText(i.content) }];
    case 'taboo': return [main('Word', 'The word to describe'), { key: 'taboo', label: 'Taboo words', width: '1.6fr', placeholder: 'Up to five, separated by ,', get: i => (i.taboo ?? []).join(', ') }];
    default: return pairGridColumns(kind);
  }
}

// Which cells use the card editor, and what each holds (src/communicative/richFields.ts). Answer keys,
// numbers and choices stay as they are: the app checks those letter by letter.
const WORDS_MAIN: string[] = ['languageMaze', 'backToBoard', 'formFill', 'tiles'];
const PAIRED = ['dominoes', 'memory', 'findPartner'];
export function richColumns(kind: ActivityKind | 'pick', cols: GridColumn[]): GridColumn[] {
  if (kind === 'ships' || kind === 'secretPicture') return cols; // headings are plain words: sentences are made from them
  return cols.map((col): GridColumn => {
    if (col.options || col.rich || col.key === 'move' || col.key === 'accepted') return col;
    if (col.key === 'title') {
      if (kind === 'hangman' || kind === 'pairedCrossword') return col; // the word is the answer
      if (ownTitle(kind) || kind === 'caseConference') return { ...col, rich: 'words', doc: i => fieldDoc(i, 'title') };
      const words = WORDS_MAIN.includes(kind);
      return { ...col, rich: words ? 'words' : 'card', ...(words ? {} : { picture: 'picture' as const }), get: i => mainWords(i).text, doc: i => mainWords(i).doc };
    }
    if (col.key === 'text') return { ...col, rich: 'card', picture: 'picture', get: i => mainWords(i, true).text, doc: i => mainWords(i, true).doc };
    if (kind === 'goFish' && col.key === 'match') return col; // a family's name is the same words on its four cards
    if (col.key === 'match' && PAIRED.includes(kind)) return { ...col, rich: 'card', picture: 'matchPicture', doc: i => fieldDoc(i, 'match') };
    return { ...col, rich: 'words', doc: i => fieldDoc(i, col.key) };
  });
}
/** The picture a card cell shows: its own, or one kept in the card's text from before. */
export const cellPicture = (col: GridColumn, item?: ActivityItem): ActivityPicture | undefined => !item || !col.picture ? undefined : col.picture === 'matchPicture' ? item.matchPicture ?? undefined : mainWords(item, col.key === 'text').picture;
/** Start and Finish take words only. */
export const cellTools = (col: GridColumn, item?: ActivityItem) => col.rich === 'card' && (item?.special === 'start' || item?.special === 'finish') ? 'words' as const : col.rich;

// Clipboard text from a spreadsheet: tab-separated cells, rows on new lines, quoted cells may hold new lines.
export function parseSheet(raw: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  const s = raw.replace(/\r\n?/g, '\n');
  for (let n = 0; n < s.length; n++) {
    const ch = s[n];
    if (quoted) { if (ch === '"' && s[n + 1] === '"') { cell += '"'; n++; } else if (ch === '"') quoted = false; else cell += ch; continue; }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === '\t') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim()));
}
const sheetText = (rows: string[][]) => rows.map(r => r.map(c => /[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join('\t')).join('\n');

type Cell = { r: number; c: number };
export function ItemGrid({ kind, columns, items, onChange, maxRows = 200, minRows = 1, onRemove, onMove, label = 'Items', noun = 'row', onPicture, letters = false }: {
  kind?: ActivityKind; columns?: GridColumn[]; items: ActivityItem[]; maxRows?: number; minRows?: number;
  /** Rows are versions (cue cards): A, B, C in place of 1, 2, 3. */ letters?: boolean;
  onChange: (changes: GridChange[], addRows: number) => void; onRemove: (rows: number[]) => void;
  /** Move a row to another place. Without it, rows can't be moved. */
  onMove?: (from: number, to: number) => void; label?: string;
  /** What a row is called in messages (“Picture pasted into square 6”). */
  noun?: string;
  /** A card cell's picture changed. */
  onPicture?: (row: number, key: 'picture' | 'matchPicture', picture: ActivityPicture | undefined) => void;
}) {
  const cols = columns ?? (kind ? richColumns(kind, gridColumns(kind)) : []);
  const [dragRow, setDragRow] = useState<number | null>(null), [dropAt, setDropAt] = useState<number | null>(null);
  const [focus, setFocus] = useState<Cell | null>(null), [anchor, setAnchor] = useState<Cell | null>(null);
  const [dragging, setDragging] = useState(false);
  // Cells with words when the table opens (a lesson opened again) wait to make their editors until they come near
  // the screen, so a task with many activities opens quickly. Empty cells and rows added later make theirs at once.
  const opening = useRef(true); useEffect(() => { opening.current = false; }, []);
  const grid = useRef<HTMLDivElement>(null), want = useRef<(Cell & { after?: number }) | null>(null);
  const extending = useRef(false);
  const rows = items.length, board = kind === 'board', canAdd = rows < maxRows;
  const total = rows + (canAdd ? 1 : 0); // the last row is always an empty row to type into
  const sel = focus && anchor ? { r0: Math.min(focus.r, anchor.r), r1: Math.max(focus.r, anchor.r), c0: Math.min(focus.c, anchor.c), c1: Math.max(focus.c, anchor.c) } : null;
  const many = !!sel && (sel.r0 !== sel.r1 || sel.c0 !== sel.c1);
  const inSel = (r: number, c: number) => !!sel && r >= sel.r0 && r <= sel.r1 && c >= sel.c0 && c <= sel.c1;
  const el = (cell: Cell) => grid.current?.querySelector<HTMLElement>(`[data-cell="${cell.r}:${cell.c}"]`);
  // A card cell (an editor, not an input): the caret goes to the end of its words, or they are all chosen.
  const caretIn = (target: HTMLElement, all: boolean) => {
    const range = document.createRange(); range.selectNodeContents(target); if (!all) range.collapse(false);
    const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
  };
  const go = (cell: Cell, extend = false) => {
    const next = { r: Math.max(0, Math.min(total - 1, cell.r)), c: Math.max(0, Math.min(cols.length - 1, cell.c)) };
    setFocus(next); if (!extend) setAnchor(next);
    extending.current = extend;
    const target = el(next); if (target) { target.focus(); if (target instanceof HTMLInputElement) target.select(); else if (target.isContentEditable) caretIn(target, true); } else want.current = next;
  };
  // A new row appears after typing in the empty row: keep the caret where the teacher was typing.
  useLayoutEffect(() => {
    const cell = want.current; if (!cell) return;
    // Wait for the new row itself: before it comes, the row there is another one, about to move.
    if (cell.after !== undefined && rows <= cell.after) return;
    const put = (target: HTMLElement) => { target.focus(); if (target instanceof HTMLInputElement) { const end = target.value.length; target.setSelectionRange(end, end); } else if (target.isContentEditable) caretIn(target, false); };
    const target = el(cell); if (!target) return;
    want.current = null; put(target);
    // A new row's card editor can be set up again just after it first appears (React's development checks
    // do this): if the focus fell to the page, give it back.
    for (const wait of [0, 60, 200]) setTimeout(() => { if (document.activeElement && document.activeElement !== document.body) return; const again = el(cell); if (again) put(again); }, wait);
  });
  useEffect(() => { const up = () => setDragging(false); window.addEventListener('mouseup', up); return () => window.removeEventListener('mouseup', up); }, []);

  // New rows go at the end; on a board they go before Finish, so pasted squares never replace it.
  const write = (changes: GridChange[], paste = false) => {
    const limit = board && paste ? rows - 1 : rows;
    const needed = Math.max(0, ...changes.map(ch => ch.row + 1)) - limit;
    const add = Math.max(0, Math.min(needed, maxRows - rows));
    const kept = changes.filter(ch => ch.row < limit + add);
    if (kept.length) onChange(kept, add);
  };
  const set = (r: number, c: number, value: string, doc?: JSONContent | null) => {
    if (r >= rows && !value) return;
    const newBoardSquare = board && r >= rows;
    if (r >= rows) want.current = { r: newBoardSquare ? rows - 1 : r, c, after: rows };
    write([{ row: newBoardSquare ? rows - 1 : r, key: cols[c].key, value, ...(doc !== undefined ? { doc } : {}) }], newBoardSquare);
  };
  const clear = () => {
    if (!sel) return; const changes: GridChange[] = [];
    for (let r = sel.r0; r <= Math.min(sel.r1, rows - 1); r++) for (let c = sel.c0; c <= sel.c1; c++) if (!cols[c].options) changes.push({ row: r, key: cols[c].key, value: '' });
    write(changes);
  };
  const onPaste = (e: ClipboardEvent, r: number, c: number) => {
    const data = parseSheet(e.clipboardData.getData('text/plain'));
    if (data.length <= 1 && (data[0]?.length ?? 0) <= 1 && !many) return; // one cell: the browser pastes it as usual
    e.preventDefault();
    const start = many && sel ? { r: sel.r0, c: sel.c0 } : { r: board && r >= rows ? rows - 1 : r, c };
    const changes: GridChange[] = [];
    data.forEach((line, dr) => line.forEach((value, dc) => { const col = cols[start.c + dc]; if (col) changes.push({ row: start.r + dr, key: col.key, value: col.options ? (col.options.find(o => o.label.toLowerCase() === value.toLowerCase() || o.value === value.toLowerCase())?.value ?? col.options[0].value) : value }); }));
    write(changes, true);
    const end = { r: Math.min(start.r + data.length - 1, maxRows - 1), c: Math.min(start.c + Math.max(...data.map(l => l.length)) - 1, cols.length - 1) };
    setAnchor({ r: start.r, c: start.c }); setFocus(end);
  };
  const onCopy = (e: ClipboardEvent) => {
    if (!many || !sel) return;
    e.preventDefault();
    const out: string[][] = [];
    for (let r = sel.r0; r <= Math.min(sel.r1, rows - 1); r++) out.push(cols.slice(sel.c0, sel.c1 + 1).map(col => { const v = col.get(items[r]); return col.options?.find(o => o.value === v)?.label ?? v; }));
    e.clipboardData.setData('text/plain', sheetText(out));
  };
  // The same keys in every cell, an input, a choice or a card editor. Returns true when the key was used.
  type Keys = { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean; preventDefault: () => void };
  const keys = (e: Keys, r: number, c: number, at: { start: boolean; end: boolean; empty: boolean; select: boolean }): boolean => {
    const stop = () => { e.preventDefault(); return true; };
    if (e.key === 'Tab') { const back = e.shiftKey; const n = r * cols.length + c + (back ? -1 : 1); if (n < 0 || n >= total * cols.length) return false; go({ r: Math.floor(n / cols.length), c: n % cols.length }); return stop(); }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && onMove && r < rows && !fixed(r)) { const to = Math.max(lo, Math.min(hi, r + (e.key === 'ArrowUp' ? -1 : 1))); if (to !== r) { move(r, to); go({ r: to, c }); } return stop(); }
    if (e.key === 'Enter') { go({ r: r + (e.shiftKey ? -1 : 1), c }); return stop(); }
    if (e.key === 'ArrowDown' && !(at.select && e.altKey)) { if (at.select && !e.shiftKey) return false; e.shiftKey ? go({ r: (focus?.r ?? r) + 1, c: focus?.c ?? c }, true) : go({ r: r + 1, c }); return stop(); }
    if (e.key === 'ArrowUp') { if (at.select && !e.shiftKey) return false; e.shiftKey ? go({ r: (focus?.r ?? r) - 1, c: focus?.c ?? c }, true) : go({ r: r - 1, c }); return stop(); }
    if (e.key === 'ArrowLeft' && (at.start || e.shiftKey && many)) { if (e.shiftKey) { go({ r: focus?.r ?? r, c: (focus?.c ?? c) - 1 }, true); return stop(); } if (c > 0) { go({ r, c: c - 1 }); return stop(); } return false; }
    if (e.key === 'ArrowRight' && (at.end || e.shiftKey && many)) { if (e.shiftKey) { go({ r: focus?.r ?? r, c: (focus?.c ?? c) + 1 }, true); return stop(); } if (c < cols.length - 1) { go({ r, c: c + 1 }); return stop(); } return false; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && many) { clear(); return stop(); }
    if (e.key === 'Escape' && many) { setAnchor({ r, c }); setFocus({ r, c }); return stop(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && at.empty) { setAnchor({ r: 0, c: 0 }); setFocus({ r: Math.max(0, rows - 1), c: cols.length - 1 }); return stop(); }
    return false;
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>, r: number, c: number) => {
    const input = e.currentTarget instanceof HTMLInputElement ? e.currentTarget : null;
    keys(e, r, c, { start: !input || (input.selectionStart === 0 && input.selectionEnd === 0), end: !input || (input.selectionStart === input.value.length && input.selectionEnd === input.value.length), empty: !input?.value, select: e.currentTarget instanceof HTMLSelectElement });
  };
  const onEditorKey = (e: globalThis.KeyboardEvent, ed: Editor, r: number, c: number) => {
    const { from, to, empty } = ed.state.selection, size = ed.state.doc.content.size;
    return keys(e, r, c, { start: empty && from <= 1, end: empty && to >= size - 1, empty: ed.isEmpty, select: false });
  };
  const down = (e: MouseEvent, r: number, c: number) => { if ((e.target as HTMLElement).closest('.instr-bar, .cf-pic-bar, .cf-addpic')) return; if (e.shiftKey && focus) { e.preventDefault(); extending.current = true; setFocus({ r, c }); e.currentTarget.querySelector<HTMLElement>('input, select, [data-cell]')?.focus(); return; } setAnchor({ r, c }); setFocus({ r, c }); setDragging(true); };
  const enter = (r: number, c: number) => { if (dragging) { setFocus({ r, c }); window.getSelection()?.removeAllRanges(); } };
  const removable = rows > minRows;
  // A board's Start and Finish stay where they are; every other row can move between them.
  const fixed = (r: number) => board && (r === 0 || r === rows - 1);
  const lo = board ? 1 : 0, hi = board ? rows - 2 : rows - 1;
  const move = (from: number, to: number) => { const t = Math.max(lo, Math.min(hi, to)); if (onMove && !fixed(from) && t !== from) { onMove(from, t); want.current = null; } };
  if (!cols.length) return null;
  return <div className="ig" ref={grid} onCopy={onCopy} role="grid" aria-label={label} aria-rowcount={total + 1} style={{ ['--ig-cols' as string]: `42px ${cols.map(c => c.width ?? '1fr').join(' ')} 34px` }}>
    <div className="ig-row ig-head" role="row"><span className="ig-n" role="columnheader" aria-label="Row" />{cols.map(col => <span key={col.key} className="ig-h" role="columnheader">{col.label}</span>)}<span role="columnheader" aria-label="Row actions" /></div>
    {Array.from({ length: total }, (_, r) => {
      const item = items[r], ghost = !item;
      const canDrag = !!onMove && !!item && !fixed(r);
      return <div key={item?.id ?? `new-${rows}`} className={`ig-row ${ghost ? 'ig-ghost' : ''} ${focus?.r === r ? 'ig-on' : ''} ${dragRow === r ? 'ig-dragging' : ''} ${dropAt === r && dragRow !== null && dragRow !== r ? (dragRow < r ? 'ig-drop-after' : 'ig-drop-before') : ''}`} role="row"
        onDragOver={onMove && dragRow !== null && item && r >= lo && r <= hi ? (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropAt !== r) setDropAt(r); } : undefined}
        onDrop={onMove && dragRow !== null ? (e) => { e.preventDefault(); move(dragRow, r); setDragRow(null); setDropAt(null); } : undefined}>
        <span className={`ig-n ${canDrag ? 'ig-grab' : ''}`} role="rowheader" draggable={canDrag || undefined} title={canDrag ? 'Drag to move this row' : undefined}
          onDragStart={canDrag ? (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(r + 1)); setDragRow(r); } : undefined}
          onDragEnd={canDrag ? () => { setDragRow(null); setDropAt(null); } : undefined}>{ghost ? '+' : <><span className="ig-num">{letters ? String.fromCharCode(65 + (r % 26)) : r + 1}</span>{canDrag && <svg className="ig-grip" width="10" height="14" viewBox="0 0 10 14" aria-hidden="true"><circle cx="3" cy="3" r="1.2" /><circle cx="7" cy="3" r="1.2" /><circle cx="3" cy="7" r="1.2" /><circle cx="7" cy="7" r="1.2" /><circle cx="3" cy="11" r="1.2" /><circle cx="7" cy="11" r="1.2" /></svg>}</>}</span>
        {cols.map((col, c) => {
          const value = item ? col.get(item) : '';
          const cls = `ig-cell ${inSel(r, c) && many ? 'ig-sel' : ''} ${focus?.r === r && focus.c === c ? 'ig-focus' : ''} ${col.options ? 'ig-pick' : ''}`;
          const common = { 'data-cell': `${r}:${c}`, 'aria-label': `${col.label}, row ${r + 1}`, onKeyDown: (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => onKey(e, r, c), onFocus: () => { const keep = extending.current || dragging; extending.current = false; if (!(focus?.r === r && focus.c === c)) { setFocus({ r, c }); if (!keep) setAnchor({ r, c }); } } };
          const tools = cellTools(col, item), place = `${noun} ${r + 1}`;
          return <span key={col.key} className={cls + (tools ? ' ig-rich' : '')} role="gridcell" onMouseDown={e => down(e, r, c)} onMouseEnter={() => enter(r, c)}
            onPasteCapture={tools ? e => { if (!Array.from(e.clipboardData.files).some(f => f.type.startsWith('image/'))) onPaste(e, r, c); } : undefined}>
            {col.options ? <select {...common} value={value} disabled={ghost} onChange={e => set(r, c, e.target.value)}>{col.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              : tools ? <CardField compact lazy={opening.current && !!value.trim()} tools={tools} name={place} label={`${col.label}, row ${r + 1}`} placeholder={r === 0 || ghost || (letters && r < 2) ? col.placeholder : ''} doc={item ? col.doc?.(item) ?? null : null} text={value}
                  fieldAttrs={{ 'data-cell': `${r}:${c}` }} onFocus={common.onFocus} onKey={(e, ed) => onEditorKey(e, ed, r, c)}
                  onChange={(doc, text) => set(r, c, text, doc)}
                  picture={tools === 'card' ? cellPicture(col, item) : undefined}
                  onPicture={tools === 'card' && col.picture && onPicture && item ? p => onPicture(r, col.picture!, p) : undefined} />
              : <CellInput {...common} value={value} placeholder={r === 0 || ghost || (letters && r < 2) ? col.placeholder : ''} disabled={col.key === 'move' && item?.special !== 'back'} onValue={v => set(r, c, v)} onPaste={e => onPaste(e, r, c)} />}
          </span>;
        })}
        <span role="gridcell" className="ig-action">{item && removable && !(board && (r === 0 || r === rows - 1)) ? <button type="button" className="ig-x" aria-label={`Remove row ${r + 1}`} title="Remove this row" tabIndex={-1} onClick={() => onRemove(many && sel && r >= sel.r0 && r <= sel.r1 ? Array.from({ length: Math.min(sel.r1, rows - 2) - Math.max(sel.r0, board ? 1 : 0) + 1 }, (_, n) => Math.max(sel.r0, board ? 1 : 0) + n) : [r])}>×</button> : null}</span>
      </div>;
    })}
  </div>;
}

// Keeps the caret steady while the change goes through the editor.
function CellInput({ value, onValue, ...rest }: { value: string; onValue: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & Record<string, unknown>) {
  const [draft, setDraft] = useState(value); const ref = useRef<HTMLInputElement>(null), lastSent = useRef<string | null>(null);
  useEffect(() => { if (document.activeElement !== ref.current || lastSent.current !== value) setDraft(value); lastSent.current = null; }, [value]);
  return <input ref={ref} {...rest} value={document.activeElement === ref.current ? draft : value} onChange={e => { lastSent.current = e.target.value; setDraft(e.target.value); onValue(e.target.value); }} onBlur={() => setDraft(value)} />;
}
