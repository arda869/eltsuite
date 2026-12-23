import type { JSONContent } from '@tiptap/react';
import { highlightBg } from '../editor/Highlight';
import { textColor } from '../editor/TextColor';

// Teacher's notes as they print (worksheetHtml.ts): the notes a teacher wrote, formatted or plain, turned
// into calm headings, numbered steps, an answers block and short boxes for extra ideas. Nothing is added,
// left out or reworded: this only reads the shape of what is there, so old notes need no changes.

type Line = { kind: 'head' | 'p'; html: string; text: string } | { kind: 'li'; html: string; text: string; n: number | null; deep: number } | { kind: 'other'; html: string; text: string };
type Role = 'plain' | 'answers' | 'aside';
export type NotePart = { role: Role; label: string; lines: Line[] };

const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const plain = (n?: JSONContent): string => (n ? (n.type === 'hardBreak' ? '\n' : n.text ?? '') + (n.content ?? []).map(plain).join('') : '');

const ANSWERS = /^(?:(?:suggested|possible|sample|model|example)\s+)?(?:answers?|answer key)$|^key$/i;
const ASIDE = /^(?:extra\b.*|extension|jigsaw|variations?|alternatives?|options?|optional|watch(?: out)? for|tips?|teaching tip|(?:fast|early|quick) finishers|mixed abilit(?:y|ies)|support|challenge|more support|more challenge|homework|follow[- ]?up|language note|culture note|cultural note|pronunciation note|teaching online|online|on screen|adapt(?:ation|ing).*|before you start)$/i;
// Words a teacher starts a line with to name a stage: "Lead in: …", "Task 2: …".
const STAGE = /^(?:aims?|objectives?|time|level|language|grammar|vocabulary|materials|preparation|prepare|before (?:class|the lesson)|procedure|steps|lead[- ]?in|warm[- ]?(?:up|er)|set(?:ting)?[- ]?up|introduction|presentation|practice|production|demonstration|monitor(?:ing)?|feedback|follow[- ]?up|wrap[- ]?up|round[- ]?up|pre-(?:reading|listening|task)|while-?(?:reading|listening)|post-(?:reading|listening|task)|(?:task|exercise|activity|part|stage|step|question)s? ?\d+(?: ?(?:and|to|,|–|-) ?\d+)?[a-z]?)$/i;
const isLabel = (s: string) => ANSWERS.test(s) || ASIDE.test(s) || STAGE.test(s);
const roleOf = (label: string): Role => (ANSWERS.test(label) ? 'answers' : ASIDE.test(label) ? 'aside' : 'plain');

type Other = (node: JSONContent) => string;
function inline(nodes: JSONContent[] | undefined, other: Other): string {
  return (nodes ?? []).map((n) => {
    if (n.type === 'hardBreak') return '<br>';
    // Something else in the line (a sound symbol, a stressed word): drawn as the worksheet draws it.
    if (n.type !== 'text') return n.content ? inline(n.content, other) : other({ type: 'paragraph', content: [n] }).replace(/^<p[^>]*>|<\/p>$/g, '');
    return (n.marks ?? []).reduce((html, m) => {
      if (m.type === 'bold') return `<b>${html}</b>`;
      if (m.type === 'italic') return `<i>${html}</i>`;
      if (m.type === 'underline') return `<u>${html}</u>`;
      if (m.type === 'strike') return `<s>${html}</s>`;
      if (m.type === 'textColor') return `<span style="color:${esc(textColor(m.attrs?.color) ?? 'inherit')}">${html}</span>`;
      if (m.type === 'highlight') return `<span style="background:${esc(highlightBg(m.attrs?.color))}">${html}</span>`;
      return html;
    }, esc(n.text ?? ''));
  }).join('');
}

/** Drops the first `n` letters of a line's inline nodes, keeping the marks of what is left. */
function dropLetters(nodes: JSONContent[] | undefined, n: number): JSONContent[] {
  const out: JSONContent[] = [];
  for (const node of nodes ?? []) {
    if (!n || node.type !== 'text') { out.push(node); continue; }
    const text = node.text ?? '';
    if (text.length <= n) { n -= text.length; continue; }
    out.push({ ...node, text: text.slice(n) }); n = 0;
  }
  return out;
}

// The line now starts its own sentence.
const capital = (s: string) => s.replace(/^((?:<[^>]+>)*)(\p{Ll})/u, (_m, tags: string, c: string) => tags + c.toUpperCase());

/** One typed line: a heading, a stage with its words after it, a numbered or bulleted line, or a paragraph. */
function lineOf(nodes: JSONContent[], other: Other): Line[] {
  const text = nodes.map(plain).join('').trim();
  if (!text) return [];
  const lead = nodes.map(plain).join('').length - nodes.map(plain).join('').trimStart().length;
  const kept = dropLetters(nodes, lead);
  const number = text.match(/^(\d{1,2})[.)]\s+(?=\S)/), bullet = text.match(/^[-•*–]\s+(?=\S)/);
  if (number || bullet) { const skip = (number ?? bullet)![0].length; return [{ kind: 'li', html: inline(dropLetters(kept, skip), other), text: text.slice(skip), n: number ? Number(number[1]) : null, deep: 0 }]; }
  const bare = text.replace(/\s*:$/, '');
  if (!text.includes('\n') && (isLabel(bare) || (/[^\s]:$/.test(text) && text.split(/\s+/).length <= 5))) return [{ kind: 'head', html: esc(bare), text: bare }];
  const stage = text.match(/^([^:\n]{2,40}):\s+(?=\S)/);
  if (stage && isLabel(stage[1].trim())) {
    const rest = dropLetters(kept, stage[0].length), body = text.slice(stage[0].length);
    if (roleOf(stage[1].trim()) !== 'plain') return [{ kind: 'head', html: esc(stage[1].trim()), text: stage[1].trim() }, { kind: 'p', html: capital(inline(rest, other)), text: body }, { kind: 'head', html: '', text: '' }];
    return [{ kind: 'p', html: `<b class="tn-run">${esc(stage[1].trim())}:</b> ${inline(rest, other)}`, text }];
  }
  return [{ kind: 'p', html: inline(kept, other), text }];
}

function linesOf(doc: JSONContent, other: Other): Line[] {
  const out: Line[] = [];
  const list = (node: JSONContent, deep: number) => {
    let n = Number(node.attrs?.start) || 1;
    for (const item of node.content ?? []) {
      let first = true;
      for (const child of item.content ?? []) {
        if (child.type === 'bulletList' || child.type === 'orderedList') { list(child, deep + 1); continue; }
        const html = child.type === 'paragraph' ? inline(child.content, other) : other(child);
        if (!html) continue;
        if (first) out.push({ kind: 'li', html, text: plain(child), n: node.type === 'orderedList' ? n : null, deep });
        else { const last = out.at(-1)!; last.html += `<br>${html}`; last.text += '\n' + plain(child); }
        first = false;
      }
      n++;
    }
  };
  for (const node of doc.content ?? []) {
    if (node.type === 'heading') { const text = plain(node).trim(); if (text) out.push({ kind: 'head', html: esc(text.replace(/\s*:$/, '')), text: text.replace(/\s*:$/, '') }); }
    else if (node.type === 'bulletList' || node.type === 'orderedList') list(node, 0);
    else if (node.type === 'paragraph') out.push(...lineOf(node.content ?? [], other));
    else { const html = other(node); if (html) out.push({ kind: 'other', html, text: plain(node) }); }
  }
  return out;
}

const fromText = (text: string): JSONContent => ({ type: 'doc', content: text.split('\n').filter((l) => l.trim()).map((l) => ({ type: 'paragraph', content: [{ type: 'text', text: l.trim() }] })) });

/** The notes in parts, each under its heading: plain parts, answers, and boxes for extra ideas. */
export function noteParts(notes: { text?: string; doc?: JSONContent | null }, other: Other = (n) => (plain(n).trim() ? `<p>${esc(plain(n))}</p>` : '')): NotePart[] {
  const doc = notes.doc?.type === 'doc' && plain(notes.doc).trim() ? notes.doc : fromText(notes.text ?? '');
  const parts: NotePart[] = [{ role: 'plain', label: '', lines: [] }];
  for (const line of linesOf(doc, other)) {
    if (line.kind === 'head') parts.push({ role: roleOf(line.text), label: line.text, lines: [] });
    else parts.at(-1)!.lines.push(line);
  }
  return parts.filter((p, i) => p.lines.length || (p.label && parts[i + 1]?.label));
}

/** Whether the notes themselves hold an answer (an “Answer” or “Answers” heading). */
export const hasAnswers = (notes: { text?: string; doc?: JSONContent | null }) => noteParts(notes).some((p) => p.role === 'answers');

const lineHtml = (l: Line) => (l.kind === 'li'
  ? `<div class="tn-li${l.deep ? ' deep' : ''}${l.n === null ? ' dot' : ''}"><b>${l.n ?? ''}</b><p>${l.html}</p></div>`
  : l.kind === 'other' ? l.html : `<p>${l.html}</p>`);
export const linesHtml = (lines: Line[]) => lines.map(lineHtml).join('');

const LIFT: [RegExp, 'language' | 'prepare'][] = [[/^language$/i, 'language'], [/^(?:preparation|prepare|materials|before class|before the lesson)$/i, 'prepare']];
/** The parts that belong at the top of the page (what to prepare, the language), taken out of the notes. */
export function liftParts(parts: NotePart[]): { rest: NotePart[]; language: Line[]; prepare: Line[] } {
  const out = { rest: [] as NotePart[], language: [] as Line[], prepare: [] as Line[] };
  for (const p of parts) { const to = LIFT.find(([re]) => re.test(p.label))?.[1]; if (to) out[to].push(...p.lines); else out.rest.push(p); }
  return out;
}

/** Lines that say which task they are about (“Task 2: …”), by task number; the others stay. */
export function byTask(parts: NotePart[], known: Set<number>): { rest: NotePart[]; tasks: Map<number, Line[]> } {
  const tasks = new Map<number, Line[]>(), re = /^(?:task|exercise|activity) ?(\d+):\s+/i;
  const rest = parts.map((p) => ({ ...p, lines: p.lines.filter((l) => {
    const n = l.kind === 'p' ? Number(l.text.match(re)?.[1]) : 0;
    if (!n || !known.has(n)) return true;
    const html = capital(l.html.replace(/^<b class="tn-run">[^<]*<\/b> /, ''));
    tasks.set(n, [...(tasks.get(n) ?? []), { kind: 'p', html, text: l.text.replace(re, '') }]);
    return false;
  }) })).filter((p) => p.lines.length || p.label);
  return { rest, tasks };
}

/** The parts as blocks for the page: a heading stays with what comes first under it, a box stays whole,
 *  and every step is a block of its own, so columns fill evenly and no step is cut in two. */
export function partBlocks(p: NotePart): string[] {
  if (!p.lines.length && !p.label) return [];
  if (p.role === 'aside') return [`<div class="tn-aside"><span class="tn-label">${esc(p.label)}</span>${linesHtml(p.lines)}</div>`];
  if (p.role === 'answers') return [`<div class="tn-answers"><span class="tn-label">${esc(p.label)}</span>${linesHtml(p.lines)}</div>`];
  const head = p.label ? `<h3 class="tn-h">${esc(p.label)}</h3>` : '';
  if (!p.lines.length) return [head];
  return p.lines.map((l, i) => (i ? '' : head) + lineHtml(l));
}
