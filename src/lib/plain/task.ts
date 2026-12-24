import { INFO, TASK_SETTINGS } from './formsTask';
import { PlainReader, settled, withIds, type ReadOptions } from './read';
import { sameContent } from './same';
import { HOLDER, OPEN, field, protect, signs } from './syntax';
import type { Attrs, Node, Note } from './types';
import { writeBlocks, writeInline, writeTaskSettings } from './write';

// Whole tasks as plain text:
//
//   # Booking a hotel room
//   Complete the conversation.
//
//   I’d like to make a {gap: booking}, please.
//
// The title comes after #, the instruction is the line under it, and the content starts after a blank line.

export type PlainTask = {
  title: string; instructions: Node[]; content: Node[]; notes: Node[];
  label?: string; /** A, B, Easier or any other name. */ version?: string;
  kind?: 'section'; hidden?: boolean; locked?: boolean; layout?: string; afterCheck?: string; showScore?: boolean; colScroll?: string; /** How it is done when it is taught live. */ interaction?: string;
};
export type ReadTasks = { tasks: PlainTask[]; notes: Note[]; /** How many elements there are. */ made: number; near: boolean };

const TITLE = /^ {0,3}#(?!#)\s*(\S.*?)\s*#*\s*$/, SECOND = /^ {0,3}##(?!#)\s*(\S.*?)\s*#*\s*$/, LINE = /^\s*(?:-{3,}|(?:\*\s*){3,}|_{3,})\s*$/;
const BYE = /^\s*(?:let me know|would you like|if you(?:’|')?d like|if you would like|i can also|feel free|want me to|do you want me|shall i|hope this helps|enjoy the lesson|tell me if)\b/i;
const LISTED = /^\s*(?:[-*•]\s|\d{1,3}[.)]\s|>|\||#)/;
/** Whether a text has titles, so it holds whole tasks and not a piece of one. */
export const hasTitles = (text: string) => text.split('\n').some((l) => TITLE.test(l));

/** What an AI chat writes around a task: the words before and after its code block are for the teacher, not learners. */
function unfenced(text: string): { text: string; left: boolean } {
  const lines = text.split('\n'), marks = lines.flatMap((l, i) => (/^\s*(?:```|~~~)/.test(l) ? [i] : []));
  if (!marks.length) return { text, left: false };
  const inside = lines.map((_, i) => { const before = marks.filter((m) => m < i).length; return !marks.includes(i) && before % 2 === 1; });
  const task = (l: string) => TITLE.test(l) || /\{[^{}\n]{2,}/.test(l);
  if (!lines.some((l, i) => inside[i] && task(l)) || lines.some((l, i) => !inside[i] && !marks.includes(i) && task(l))) return { text, left: false };
  return { text: lines.map((l, i) => (inside[i] ? l : '')).join('\n'), left: lines.some((l, i) => !inside[i] && !marks.includes(i) && l.trim()) };
}

/** Every task in a text. Without a title, the text is one task with no title. */
export function readTasks(given: string, opts: ReadOptions = {}): ReadTasks {
  const { text, left } = unfenced(protect(given)), r = new PlainReader(opts), lines = r.hide(text).split('\n');
  // Where each line was in the text as it was pasted: an element on several lines is one line here.
  const at: number[] = []; let n = 1;
  for (const l of lines) { at.push(n); n += 1 + [...l.matchAll(new RegExp(HOLDER.source, 'g'))].reduce((sum, m) => sum + r.typedAt(Number(m[1])).split('\n').length - 1, 0); }
  const first = lines.findIndex((l) => TITLE.test(l)), ones = lines.filter((l) => TITLE.test(l)).length, twos = lines.filter((l) => SECOND.test(l)).length;
  // One # over several ##: the # is the lesson’s title.
  const whole = ones === 1 && twos > 1 && !lines.slice(first + 1, lines.findIndex((l) => SECOND.test(l))).some((l) => l.includes(OPEN)) && lines.findIndex((l) => SECOND.test(l)) > first;
  const title = whole || !ones ? SECOND : TITLE;
  if (whole) r.note(at[first], `“${signs(TITLE.exec(lines[first])![1])}” is the title of the lesson, so it isn’t a task.`);
  const parts: { title: string; rows: string[] }[] = [{ title: '', rows: [] }];
  lines.forEach((l, i) => { if (whole && i === first) return; const m = title.exec(l); if (m) parts.push({ title: m[1], rows: [] }); else parts[parts.length - 1].rows.push(l); });
  const before = parts.shift()!, start = before.rows.filter((l) => l.trim());
  if (start.some((l) => l.includes(OPEN)) || !parts.length) parts.unshift(before);
  else if (start.length && !start.every((l) => LINE.test(l))) r.note(at[lines.indexOf(start[0])], 'The words before the first title aren’t in the task.');
  if (left) r.note(1, 'The words around the code block aren’t in the task.');
  const tasks = parts.map((p, i) => oneTask(r, p.title, p.rows, i === parts.length - 1)).filter((t) => t.title || t.content.length || t.instructions.length);
  return { tasks, notes: r.notes.sort((a, b) => a.line - b.line), made: r.made, near: r.unknownNames.some((x) => x.near) };
}

function oneTask(r: PlainReader, title: string, given: string[], last: boolean): PlainTask {
  const task: PlainTask = { title: field(title.replace(/^(?:task|activity|exercise)\s*\d*\s*[:.–-]\s+(?=\S)/i, '').replace(/^\*\*(.*)\*\*$/, '$1')), instructions: [], content: [], notes: [] };
  let rows = [...given], none = false;
  const cut = () => { while (rows.length && (!rows[0].trim() || LINE.test(rows[0]))) rows.shift(); while (rows.length && (!rows[rows.length - 1].trim() || LINE.test(rows[rows.length - 1]))) rows.pop(); };
  // What is said about the task, on lines of its own.
  rows = rows.flatMap((l) => {
    const all = [...l.matchAll(new RegExp(HOLDER.source, 'g'))];
    if (!all.length || !all.some((m) => r.formAt(Number(m[1])).type.startsWith(INFO))) return [l];
    let rest = l;
    for (const m of all) {
      if (!r.formAt(Number(m[1])).type.startsWith(INFO)) continue;
      for (const { type, attrs = {} } of r.inline(m[0])) if (type === INFO) { const { notes, noInstruction, as: _a, line: _l, nothing: _n, ...more } = attrs as Attrs; if (notes) task.notes.push(...notes); if (noInstruction) none = true; Object.assign(task, more); }
      rest = rest.replace(m[0], '');
    }
    return rest.trim() ? [rest] : ['\ue002'];
  });
  const under = rows.findIndex((l) => l !== '\ue002');
  const close = under >= 0 && !!rows[under].trim();
  // A line that only spoke about the task goes, with one blank line beside it.
  rows = rows.filter((l, i) => !(l === '' && rows[i - 1] === '\ue002' && rows[i - 2] === '')).filter((l) => l !== '\ue002');
  cut();
  if (last) {
    const end = rows.map((l, i) => (!l.trim() || LINE.test(l) ? i : -1)).filter((i) => i >= 0).pop() ?? -1;
    if (end >= 0 && BYE.test(rows[end + 1] ?? '')) { r.note(1, 'The last lines are words for you, so they aren’t in the task.'); rows = rows.slice(0, end); cut(); }
  }
  if (title && !none) {
    const plain = (l: string) => !!l.trim() && !LISTED.test(l) && !LINE.test(l) && !hasQuestion(r, l);
    let n = 0;
    while (n < rows.length && plain(rows[n])) n++;
    const chars = rows.slice(0, n).join('').length, more = rows.slice(n).some((l) => l.trim());
    // Straight under the title: the instruction. After a blank line: only when it stands alone, and is short.
    if (n && (close ? n <= 4 && chars <= 500 : n === 1 && chars <= 200 && more && !rows[n].trim())) {
      task.instructions = rows.slice(0, n).flatMap((l) => r.blocks([l.replace(/^\s*(\*\*)?\s*instructions?\s*:?\s*\1?\s*:\s*\1?\s*/i, '')])).filter((b) => b.content?.length);
      rows = rows.slice(n);
      while (rows.length && !rows[0].trim()) rows.shift();
    }
  }
  const content = r.blocks(rows).filter((b) => b.type !== INFO);
  task.content = withIds(settled(content), r.id);
  task.instructions = withIds(task.instructions, r.id);
  task.notes = withIds(task.notes, r.id);
  return task;
}
/** Whether a line holds something to answer, not only words. */
function hasQuestion(r: PlainReader, line: string): boolean {
  return [...line.matchAll(new RegExp(HOLDER.source, 'g'))].some((m) => !/^(mark:|icon|sym|ipa|stress|hardBreak|plink)/.test(r.formAt(Number(m[1])).type));
}

const blankDoc = (nodes: Node[] | undefined) => !nodes?.some((n) => n.type !== 'paragraph' || n.content?.length);
/** A whole task as text: title, instruction, what is said about it, content and notes. */
export function writeTask(t: PlainTask): string {
  const settings = writeTaskSettings(t as unknown as Attrs, TASK_SETTINGS);
  const about = [t.version ? `{version: ${writeInline([{ type: 'text', text: t.version }])}}` : '', t.label ? `{label: ${writeInline([{ type: 'text', text: t.label }])}}` : '', settings ? `{task: ${settings}}` : ''].filter(Boolean).join(' ');
  const lines = blankDoc(t.instructions) ? [] : t.instructions.filter((b) => b.content?.length).map((b) => writeBlocks([b]));
  const content = blankDoc(t.content) ? '' : writeBlocks(trimmedBlocks(t.content)), notes = blankDoc(t.notes) ? '' : writeBlocks(trimmedBlocks(t.notes));
  const text = (none: boolean) => [[`# ${writeInline([{ type: 'text', text: t.title.replace(/\s+/g, ' ').trim() || 'Task' }])}`, ...lines, ...(none ? ['{no instruction}'] : []), ...(about ? [about] : [])].join('\n'), content, notes ? `{teacher’s notes:\n${notes}\n}` : ''].filter(Boolean).join('\n\n');
  // Without an instruction, a short first line could be taken for one.
  if (!lines.length && content) { const back = readTasks(text(false), { kept: () => null }).tasks[0]; if (!back || !blankDoc(back.instructions)) return text(true); }
  return text(false);
}
export const writeTasks = (tasks: PlainTask[]) => tasks.map(writeTask).join('\n\n\n');
function trimmedBlocks(nodes: Node[]): Node[] {
  const out = [...nodes];
  while (out.length && blankDoc([out[0]])) out.shift();
  while (out.length && blankDoc([out[out.length - 1]])) out.pop();
  return out;
}
export const sameTask = (a: PlainTask, b: PlainTask) => a.title === b.title && (['instructions', 'content', 'notes'] as const).every((k) => sameContent(a[k], b[k])) && (['label', 'version', 'kind', 'hidden', 'locked', 'layout', 'afterCheck', 'showScore', 'colScroll', 'interaction'] as const).every((k) => (a[k] || undefined) === (b[k] || undefined) || a[k] === b[k]);

/** Versions written one after another are one set, until a name comes again or a task has none. */
export function versionSets(tasks: Pick<PlainTask, 'version'>[]): number[][] {
  const sets: number[][] = [];
  let now: number[] = [];
  const end = () => { if (now.length) sets.push(now); now = []; };
  tasks.forEach((t, i) => { if (!t.version) { end(); return; } if (now.some((k) => tasks[k].version === t.version)) end(); now.push(i); });
  end();
  return sets.filter((s) => s.length > 1);
}
