import { resolveTable, documentTableCss, tableHtml, type ResolvedCell, type TableLike } from '../lib/tableModel';
import { cellWords, docxTable } from '../lib/tableDocx';
import { COLLAB_ACCENT, TIMELINE_CSS, paperFontsCss } from '../lib/paperPieces';
import { numberFootnotes, footnoteNumber } from './wordFeatures';
import { flowAttrs } from './paragraphFlow';
import { flowOf, leadsExercise } from './pagination';
import { stylesCss } from './documentLayout';
import { fieldMarks, fieldText, footerDistance, hasTabs, headerDistance, isEmptyRun, isNumbered, marginBoxesCss, NO_IDS, runKey, startOf, tabCells, type FieldKind, type RunIds, type Slot } from './running';
import { layPages, needsLogo, runCss, runPaper, type RunPaper } from './runningPaper';
export { needsLogo };
import { indentsOf } from './DocumentStructure';
import { capHtml, endsHtml, headNumHtml, listHtml, listTag, markHtml, needsPages, paperRefs, paperCss, paperBlock, paperNumbers, preparePaper, refHtml } from './word/paper';
import { hasExtras, hyphenCss, langOf, readWatermark } from './word/pageExtras';
import { extrasDocx, wordMark } from './word/extrasDocx';
import { fieldDocx, listDocx, planFields, wrapNote, wrapRef } from './word/fields';
import { boxDocx, headNumbering, numberingOf, wordIndent, planWord, wordList, wordNumbering, wordStyleOf, wordStyles } from './word/text';
import type { WsItem, WsTask } from '../lib/worksheet';
import {studioDefinition} from './studioForms';
import type { JSONContent } from '@tiptap/react';
import { textColor } from '../editor/TextColor';
import { highlightBg } from '../editor/Highlight';
import { pageMetrics, type Layout } from './documentLayout';
import { questionIds as questionsIn } from '../lib/questions';
import { inText, orderFor, piecesText, reference, refsTitle, type CiteStyle, type Piece, type Source } from '../lib/cite';

// Shared documents as files: a Word document, or a page to print or save as PDF. Suggestions
// are shown as if accepted; comments are left out. Citations and the reference list are written
// in the document's citation style, so an assignment can go straight to a tutor.

export type ExportOpts = { style: CiteStyle; font: string; size: number; spacing: number; title: boolean; pageNumbers: boolean; wordCount: boolean; answerKey?: boolean; layout?: Layout;
  // For headers and footers: whose document it is, and where its pictures are kept.
  author?: string; space?: string };
export const EXPORT_DEFAULT: ExportOpts = { style: 'apa', font: 'Arial', size: 12, spacing: 1.5, title: false, pageNumbers: true, wordCount: false, answerKey: true };
export const FONTS = ['Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Verdana'];

// A date chip as written text: Tue, 24 November 2026.
const chipDate = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }); };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cssString = (s: string) => JSON.stringify(s).replace(/</g, '\\3c ');
const layoutOptions = (o: ExportOpts): ExportOpts => o.layout ? { ...o, font: o.layout.font, size: o.layout.pt, spacing: o.layout.lineSpacing, pageNumbers: o.layout.pageNumbers } : o;
const worksheetNodes = new WeakMap<JSONContent, string>();
const answerKeyRows = new WeakMap<JSONContent, { n: string; text: string }[]>();
// A shared document can allow learner downloads without exposing its answer key.
export const exportForRole = (options: ExportOpts, teacher: boolean): ExportOpts => teacher ? options : { ...options, answerKey: false };
// The pieces of a document the print engine draws (questions, tables for tasks, timelines…), each as
// a task of its own, in order.
export async function printableTasks(json: JSONContent): Promise<[JSONContent, WsTask][]> {
  const { flattenTask } = await import('../lib/worksheet');
  const paperBlocks = new Set(['tt','dialogue','timeline','cueCards','picturePanels','chart','map','calendar','storyboard','diagram','pdfBlock','board','drawBoard','textBox','reveal','revealBox','randomPick','classroomGame','speakingPractice','investigation','bankLink','collab','upload','media','dictCut','linkCard','subTask','reflect','survey','wordbank','writing','match','order','pq','mcq']);
  const nativeInline = (n: JSONContent): boolean => ['gap','choice','dropgap','picture','inlineMedia','subst','phonChart','phonCard','icon','plink','mention','lessonLink'].includes(n.type || '') || !!n.content?.some(nativeInline);
  const printable: [JSONContent, WsTask][] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'studioForm') return;
    if (paperBlocks.has(n.type || '') || (['paragraph','heading'].includes(n.type || '') && (questionsIn(n).length || nativeInline(n))) || ['picture','phonChart','phonCard','inlineMedia'].includes(n.type || '')) {
      const task = flattenTask({ title: '', content: { type: 'doc', content: [n] } });
      printable.push([n,task]);
    } else n.content?.forEach(walk);
  };
  walk(json);
  return printable;
}
export async function prepareDocumentPrint(json: JSONContent, mediaSpace = '') {
  const [printable, { inlineWorksheetHtml }] = await Promise.all([printableTasks(json), import('../lib/worksheetHtml')]);
  const items: WsItem[] = printable.map(([,task]) => ({kind:'task',task}));
  const {sheetPictures,sheetSounds} = await import('../lib/sheetMedia');
  const [pictures,sounds] = mediaSpace ? await Promise.all([sheetPictures(mediaSpace,items),sheetSounds(mediaSpace,items,'#975f40',true)]) : [{},{}];
  for(const [node,task] of printable) worksheetNodes.set(node,inlineWorksheetHtml(task,pictures,sounds));
  answerKeyRows.set(json, answerRows(printable.map(([, t]) => t)));
}

// The answer key: made from the questions in the document, numbered in the order they appear, and
// printed on its own page at the end (unless it is switched off when downloading).
export function answerRows(tasks: WsTask[]) {
  const rows: { n: string; text: string }[] = [];
  let g = 0;
  for (const t of tasks) {
    for (const a of t.answers ?? []) {
      if (!a.text?.trim()) continue;
      const span = a.label?.match(/^(\d+)[–-](\d+)$/);
      if (span) {
        const count = Number(span[2]) - Number(span[1]) + 1;
        const first = g + 1;
        g += count;
        // “1 b, 2 a” in a matching task, renumbered to run on through the document.
        const text = a.text.replace(/(^|,\s*)(\d+)(?=\s)/g, (_m, sep, n) => sep + String(Number(n) - Number(span[1]) + first));
        rows.push({ n: `${first}–${g}`, text });
      } else rows.push({ n: String(++g), text: a.text });
    }
  }
  return rows;
}
// Tabs on paper reach to the same stops as on screen: measured in the print window before printing.
const tabScript = (tabs: number[]) => `(function(){var T=${JSON.stringify([...tabs].sort((p, q) => p - q))},S=48;function next(x){for(var i=0;i<T.length;i++)if(T[i]>x+1)return T[i];return (Math.floor(x/S)+1)*S;}var o=document.body.getBoundingClientRect().left,sp=[].slice.call(document.querySelectorAll('.doc-tab'));sp.forEach(function(s){s.style.display='inline-block';s.style.width='0px';});sp.forEach(function(s){var x=s.getBoundingClientRect().left-o;s.style.width=Math.max(4,next(x)-x)+'px';});})();`;
const keyRowsFor = (json: JSONContent) => answerKeyRows.get(json) ?? [];
const showKey = (json: JSONContent, o: ExportOpts) => o.answerKey !== false && keyRowsFor(json).length > 0;
const keyHtml = (json: JSONContent, o: ExportOpts) => showKey(json, o)
  ? `<section class="doc-key" style="break-before: page; page-break-before: always;"><h2>Answer key</h2><ol class="doc-key-list" style="list-style: none; padding: 0; margin: 0;">${keyRowsFor(json).map((r) => `<li style="display: flex; gap: 10pt; margin: 0 0 2.5mm; break-inside: avoid;"><b style="min-width: 3.2em; color: #66615b;">${esc(r.n)}</b><span>${esc(r.text)}</span></li>`).join('')}</ol></section>`
  : '';
const hex = (c?: string) => {
  const v = textColor(c) ?? '';
  return v.startsWith('#') ? v : c === 'accent' ? '#b8744e' : '';
};

// Words in the document, without the reference list (as assignments count them).
export function documentStats(json: JSONContent) {
  let paragraphs = 0;
  const textOf = (n: JSONContent): string => {
    if (n.type === 'refList' || n.marks?.some((m) => m.type === 'suggestDel')) return '';
    if (n.type === 'text') return n.text ?? '';
    if (n.type === 'cite') return ' citation reference ';
    if (n.type === 'inlineMedia' && n.attrs?.media) return `<span>[Video: ${esc(String(n.attrs.title || 'Video'))}]</span>`;
  if (n.type === 'hardBreak') return '\n';
    const text = (n.content ?? []).map(textOf).join('');
    if (n.type === 'paragraph' || n.type === 'heading') { if (text.trim()) paragraphs++; return text + '\n'; }
    return text;
  };
  const text = textOf(json).trim();
  const words = (text.match(/[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu) ?? []).length;
  return { words, characters: Array.from(text).length, charactersNoSpaces: Array.from(text.replace(/\s/g, '')).length, paragraphs, readingMinutes: Math.ceil(words / 200) };
}
export const wordCount = (json: JSONContent): number => documentStats(json).words;
function cited(json: JSONContent, style: CiteStyle): Source[] {
  const m = new Map<string, Source>();
  const walk = (x: JSONContent) => {
    const k = x.attrs?.src && (x.attrs.src.id || JSON.stringify(x.attrs.src));
    if (x.type === 'cite' && k && !m.has(k)) m.set(k, x.attrs!.src as Source);
    x.content?.forEach(walk);
  };
  walk(json);
  return orderFor([...m.values()], style);
}
// For numbered styles: each source's number, set for the document being written out.
let nums = new Map<string, number>();
const numberAll = (json: JSONContent, style: CiteStyle, layout?: Layout) => { preparePaper(json, layout); nums = new Map(cited(json, style).map((s, i) => [s.id || JSON.stringify(s), i + 1])); numberFootnotes(json); markLeads(json); };
const numOf = (s: Source) => nums.get(s.id || JSON.stringify(s)) ?? 1;

function inlineHtml(n: JSONContent, o: ExportOpts): string {
  if (n.type === 'text') {
    const marks = n.marks ?? [];
    if (marks.some((m) => m.type === 'suggestDel')) return '';
    let out = esc(n.text ?? '');
    for (const m of marks) {
      if (m.type === 'bold') out = `<strong>${out}</strong>`;
      else if (m.type === 'italic') out = `<em>${out}</em>`;
      else if (m.type === 'underline') out = `<u>${out}</u>`;
      else if (m.type === 'strike') out = `<s>${out}</s>`;
      else if (m.type === 'superscript') out = `<sup>${out}</sup>`;
      else if (m.type === 'subscript') out = `<sub>${out}</sub>`;
      else if (m.type === 'textColor' && hex(m.attrs?.color)) out = `<span style="color:${hex(m.attrs?.color)}">${out}</span>`;
      else if (m.type === 'highlight') out = `<mark style="background:${highlightBg(m.attrs?.color)}">${out}</mark>`;
      else if (m.type === 'fontStyle' && (m.attrs?.family || m.attrs?.pt)) out = `<span style="${m.attrs?.family ? `font-family:'${esc(String(m.attrs.family))}';` : ''}${m.attrs?.pt ? `font-size:${Number(m.attrs.pt)}pt;` : ''}">${out}</span>`;
      else if (m.type === 'definition') {
        const d = m.attrs?.data ?? {};
        out = `<span class="defw">${out}</span>${d.meaning ? `<span class="defn"> (${esc(String(d.meaning))})</span>` : ''}`;
      }
    }
    return out;
  }
  if (n.type === 'inlineMedia' && n.attrs?.media) return `<span>[Video: ${esc(String(n.attrs.title || 'Video'))}]</span>`;
  if (n.type === 'mention') return '@'+esc(String(n.attrs?.label || n.attrs?.name || 'colleague'));
  if (n.type === 'lessonLink') return esc(String(n.attrs?.title || n.attrs?.label || 'Linked activity'));
  if (n.type === 'hardBreak') return '<br>';
  if (n.type === 'docTab') return '<span class="doc-tab" style="white-space:pre">\t</span>';
  if (n.type === 'dateChip') return esc(chipDate(String(n.attrs?.date ?? '')));
  if (n.type === 'personChip') return '@' + esc(String(n.attrs?.name ?? ''));
  const ref = refHtml(n); // word/paper
  if (ref !== null) return ref;
  if (n.type === 'cite' && n.attrs?.src) return esc(inText(n.attrs.src, o.style, n.attrs.page, n.attrs.narrative, numOf(n.attrs.src)));
  if (n.type === 'ipa') return `<span class="ipa">/${esc(String(n.attrs?.text ?? ''))}/</span>`;
  if (n.type === 'stress') {
    const syl: string[] = n.attrs?.syllables ?? [];
    return syl.map((s, i) => (i === Number(n.attrs?.stressed ?? 0) ? `<b class="st">${esc(s)}</b>` : esc(s))).join('');
  }
  if (n.type === 'sym') return `<span class="sym">${esc(String(n.attrs?.text ?? ''))}</span>`;
  if (n.type === 'image' && n.attrs?.src) return `<img src="${esc(n.attrs.src)}" alt="${esc(n.attrs.alt ?? '')}"${n.attrs.runW ? ` style="width:${Number(n.attrs.runW)}px;height:${Number(n.attrs.runH)}px"` : ''}>`;
  return (n.content ?? []).map((c) => inlineHtml(c, o)).join('');
}
const align = paperBlock; // word/paper
// Short paragraphs that introduce the table, list, picture or task after them (pagination.ts):
// they keep with it in print and in both downloads, as they do on screen.
const leads = new WeakSet<JSONContent>();
const plainText = (n: JSONContent): string => (n.text ?? '') + (n.content ?? []).map(plainText).join('');
function markLeads(n: JSONContent) {
  const kids = n.content ?? [];
  kids.forEach((c, i) => { if (leadsExercise(c.type ?? '', c.attrs, plainText(c), kids[i + 1]?.type)) leads.add(c); if (c.type !== 'paragraph' && c.type !== 'text') markLeads(c); });
}
const flowAttrsOf = (n: JSONContent) => (leads.has(n) ? { ...n.attrs, keepNext: true } : n.attrs);
// A table on paper. One from before tables had styles keeps the plain grid it has always printed with, unless
// its lines or stripes were chosen; every other prints as it looks on the page.
export function paperTable(n: JSONContent) {
  const a = n.attrs ?? {}, asSeen = a.look || a.fit || a.striped || (a.lines ?? 'all') !== 'all';
  return resolveTable((asSeen ? { ...n, attrs: { ...a, padY: a.padY ?? 7 } } : n) as TableLike);
}
// A timeline in a printed or downloaded document: drawn as the worksheet draws it, in the document's accent
// (Collab's own colour) and in our typefaces.
const paperPieceCss = () => `${paperFontsCss(typeof location === 'undefined' ? '' : location.origin)} .doc-worksheet { --accent: ${COLLAB_ACCENT}; } ${TIMELINE_CSS} .tl svg { display: block; width: 100%; height: auto; overflow: visible; }`;
// What the plain exporter writes itself; anything else (text boxes, timelines, sound cards,
// pronunciation marks) is printed as it looks on screen.
const PLAIN_BLOCKS = new Set(['paragraph', 'heading', 'toc', 'footnote', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'blockquote', 'table', 'tableRow', 'tableHeader', 'tableCell', 'image', 'refList', 'horizontalRule', 'text', 'hardBreak', 'cite', 'ipa', 'stress', 'sym', 'docPageBreak', 'docTab', 'docSection', 'dateChip', 'personChip', 'bookmark', 'crossRef', 'indexEntry']);
const PLAIN_MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'textColor', 'highlight', 'definition', 'suggestIns', 'suggestDel', 'comment', 'link']);
export function plainOnly(n: JSONContent): boolean {
  if (!PLAIN_BLOCKS.has(n.type ?? '')) return false;
  if ((n.marks ?? []).some((m) => !PLAIN_MARKS.has(m.type))) return false;
  return (n.content ?? []).every(plainOnly);
}
// Footnotes, numbered, after the text (the numbers in the text match).
function notesHtml(doc: JSONContent) {
  const list = numberFootnotes(doc);
  return list.length ? `<section class="notes" style="margin-top:8mm;border-top:.5pt solid #999;padding-top:3mm;font-size:.85em"><p><b>Notes</b></p>${list.map((f) => `<p style="margin:0 0 1.5mm"><sup>${f.n}</sup> ${esc(f.text)}</p>`).join('')}</section>` : '';
}
function blockHtml(n: JSONContent, o: ExportOpts, doc: JSONContent, live?: Element[]): string {
  if (worksheetNodes.has(n)) return worksheetNodes.get(n)!;
  if (n.type === 'doc' && live) return (n.content ?? []).map((c, i) => (worksheetNodes.has(c) || c.type === 'docSection' || c.type === 'studioForm' || plainOnly(c) || !live[i] ? blockHtml(c, o, doc) : `<div class="live doc cd-doc"><div class="ProseMirror">${cleanLive(live[i])}</div></div>`)).join('');
  const kids = () => (n.content ?? []).map((c) => blockHtml(c, o, doc)).join('');
  const inl = () => (n.content ?? []).map((c) => inlineHtml(c, o)).join('');
  switch (n.type) {
    case 'doc':
      return kids();
    case 'toc':
      return listHtml(n); // word/paper
    case 'studioForm': {const a=n.attrs||{},f=studioDefinition(a.kind),ref=a.kind==='reading'?(a.reference?.title?piecesText(reference(a.reference as Source,o.style)):a.fields?.source||''):'';return '<section><h2>'+esc(String(a.title||f?.name||'Studio form'))+'</h2>'+(a.kind==='reading'?'<h3>Reference</h3><p>'+esc(String(ref))+'</p>':'')+(f?.fields||[]).map(([key,label])=>'<h3>'+esc(label)+'</h3><p>'+esc(String(a.fields?.[key]||'')).replaceAll('\n','<br>')+'</p>').join('')+(a.examples||[]).map((e:any)=>'<blockquote>'+esc(String(e.text||''))+'</blockquote><p>'+esc([e.source,e.location,e.licence].filter(Boolean).join(' · '))+'</p>').join('')+'</section>';}
    case 'docPageBreak':
      return '<div data-doc-page-break="" class="doc-page-break"></div>';
    case 'docSection':
      return `<section data-doc-section="" ${n.attrs?.orientation ? `data-orient="${n.attrs.orientation === 'landscape' ? 'landscape' : 'portrait'}"` : ''} ${n.attrs?.newPage ? 'data-new-page=""' : ''}${(['header', 'footer'] as const).map((k) => (n.attrs?.[k + 'Id'] ? ` data-${k}-id="${esc(String(n.attrs[k + 'Id']))}"` : '')).join('')} style="column-count:${Math.max(1, Math.min(3, Number(n.attrs?.columns) || 1))};column-gap:18pt;column-span:all;${n.attrs?.newPage ? 'break-before:page' : ''}">${kids()}</section>`;
    case 'paragraph':
      return `<p${align(n)}${flowAttrs('paragraph', flowAttrsOf(n))}>${capHtml(n)}${inl() || '&nbsp;'}</p>`;
    case 'heading': {
      const l = Math.min(6, Math.max(1, Number(n.attrs?.level ?? 2)));
      const h = o.layout ? l : Math.min(6, l + 1); // on its own page a document's headings keep their levels, and its styles
      return `<h${h}${align(n)}${flowAttrs('heading', n.attrs)}>${headNumHtml(n)}${inl()}</h${h}>`;
    }
    case 'bulletList':
      return `${listTag(n)}${kids()}</ul>`;
    case 'orderedList':
      return `${listTag(n)}${kids()}</ol>`;
    case 'listItem':
      return `<li>${markHtml(n)}${kids()}</li>`;
    case 'taskList':
      return `<ul style="list-style:none">${kids()}</ul>`;
    case 'taskItem':
      return `<li class="doc-check">${n.attrs?.checked ? '☑' : '☐'} <div>${kids()}</div></li>`;
    case 'blockquote':
      return `<blockquote>${kids()}</blockquote>`;
    case 'table':
      // Heading rows go in <thead>, so a printed table repeats them on each page it reaches.
      return tableHtml(paperTable(n), (c) => ((c as JSONContent).content ?? []).map((x) => blockHtml(x, o, doc)).join(''), { accent: COLLAB_ACCENT, head: true });
    case 'image':
      return inlineHtml(n, o);
    case 'horizontalRule':
      return '<hr>';
    case 'refList':
      return `<h2 class="refs-h">${refsTitle(o.style)}</h2>${cited(doc, o.style)
        .map((s, i) => `<p class="ref">${reference(s, o.style, i + 1).map((p) => (p.i ? `<i>${esc(p.t)}</i>` : esc(p.t))).join('')}</p>`)
        .join('')}`;
    default:
      return (n.content ?? []).map((c) => (c.type === 'text' ? inlineHtml(c, o) : blockHtml(c, o, doc))).join('');
  }
}

// A header or footer as it prints, its fields already filled in. Tabs set the line in three parts.
// A document's own text as its Pages view shows it (.pg-text in styles.css), so a page ends at the same line on
// screen, in print and in the PDF.
const pageTextCss = (scope: string) => `${scope} p{margin:0 0 10px}${scope} :is(h1,h2,h3):not(.doc-title){font-weight:600;text-align:left}${scope} h1:not(.doc-title){font-size:2em;line-height:1.25;margin:1.1em 0 .35em}${scope} h2:not(.refs-h){font-size:1.5em;line-height:1.3;margin:1em 0 .3em}${scope} h3{font-size:1.2em;line-height:1.35;margin:.9em 0 .3em}${scope} :is(ul,ol){margin:0 0 .7em;padding-left:1.4em}${scope} blockquote{margin:8px 0;padding-left:14px;border-left:2px solid #c9c5be}${scope} hr{height:0;border:0;border-top:1px solid #a9a49d;margin:22px 0}${scope} table{font-size:inherit;margin:14px 0 18px}${scope} :is(td,th){padding:7px 8px}${scope} :is(td,th) p{margin:0}${scope} .doc-check{list-style:none;padding-left:0;display:flex;gap:.6em}${scope} ul:has(> .doc-check){padding-left:2px}${scope} > :first-child:not(.doc-title){margin-top:0}`;
export const runningHtml = (json: JSONContent, o: ExportOpts) => (json.content ?? []).map((b) => (hasTabs(b) ? `<div class="run-tabs">${tabCells(b).map((c) => `<div>${(c.content ?? []).map((x) => inlineHtml(x, o)).join('')}</div>`).join('')}</div>` : blockHtml(b, o, json))).join('');

// A block as it is on screen, without the editing controls.
function cleanLive(el: Element): string {
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll('button, .block-handle, .line-add, [data-no-print], .ProseMirror-widget, .collaboration-cursor__caret').forEach((x) => x.remove());
  c.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
  // The Pages view's own spacing (pages.tsx) is for the screen; print breaks its own pages.
  [c, ...c.querySelectorAll<HTMLElement>('.pg-push, .pg-row-push, .pg-split')].forEach((x) => { x.classList.remove('pg-push', 'pg-row-push', 'pg-split'); for (const k of ['--pg-margin', '--pg-pad', '--pg-split-h', '--pg-split-shape']) x.style.removeProperty(k); });
  return c.outerHTML;
}
const appStyles = () =>
  Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map((x) => x.outerHTML)
    .join('');

export async function printDoc(json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT, liveRoot?: Element | null) {
  // Open synchronously so browser popup blocking does not consume the user's click.
  const w = window.open('', '_blank');
  if (!w) return;
  await writePages(w, json, title, o, liveRoot);
  if (!w.closed && w.document.documentElement.id === 'laid') w.setTimeout(() => w.print(), 50);
}
// Writes the document into a window as it prints, its pages laid out when they have to be.
async function writePages(w: Window, json: JSONContent, title: string, o: ExportOpts, liveRoot?: Element | null) {
  await prepareDocumentPrint(json);
  o = layoutOptions(o);
  numberAll(json, o.style, o.layout);
  const live = liveRoot ? Array.from(liveRoot.children) : undefined;
  const needsApp = !!live && (json.content ?? []).some((c) => !plainOnly(c));
  const metrics = o.layout ? pageMetrics(o.layout) : null;
  const words = wordCount(json);
  // Its headers and footers, on every page. The logo is only ever the organisation's own.
  const paper = o.layout ? await runPaper(o.layout, { title, author: o.author, space: o.space }) : null, heads = !!paper && Object.keys(paper.running).length > 0;
  // Laid out here first when it has headers or the text gives page numbers (word/paper).
  const textHtml = `${blockHtml(json, o, json, live)}${endsHtml()}${keyHtml(json, o)}${notesHtml(json)}`, laid = heads || (!!paper && (needsPages(textHtml) || hasExtras(o.layout)));
  w.document.write(`<!doctype html><html${langOf(o.layout) ? ` lang="${langOf(o.layout)}"` : ''}><head><meta charset="utf-8"><title>${esc(title || 'Document')}</title>${needsApp ? `<base href="${location.origin}/">${appStyles()}` : ''}
<style>
html, body { background: ${o.layout?.pageColour && /^#[0-9a-f]{6}$/i.test(o.layout.pageColour) ? o.layout.pageColour : '#fff'} !important; min-height: 0 !important; display: block !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.live { margin: 0 0 3mm; } .live .ProseMirror { min-height: 0 !important; font: inherit; } .live * { break-inside: avoid; }
${heads ? runCss(`${cssString(o.font)}, Arial, sans-serif`, o.size) : ''}
</style>
<style id="native-pages">
@page { size: ${metrics ? `${metrics.css} ${o.layout!.orientation}` : 'A4'}; margin: ${metrics ? `${metrics.m.top / 96}in ${metrics.m.right / 96}in ${metrics.m.bottom / 96}in ${metrics.m.left / 96}in` : '25mm'}; ${o.layout ? '' : `@top-center { content: none; } @bottom-center { content: ${o.pageNumbers ? 'counter(page)' : 'none'}; }`} }
${paper ? marginBoxesCss({ ...paper.layout, running: paper.running }, paper.ctx, (c) => textColor(c) ?? c) : ''}
${paper && isNumbered(paper.running) ? `@page:first { counter-reset: page ${startOf(paper.layout)}; }` : ''}
${metrics ? `@page landscape { size: ${metrics.css} landscape; } @page portrait { size: ${metrics.css} portrait; } section[data-orient="landscape"] { page: landscape; break-before: page; } section[data-orient="portrait"] { page: portrait; break-before: page; }` : ''}
</style>
<style>
body { font: ${o.size}pt/${o.spacing} ${cssString(o.font)}, ${o.layout ? 'Georgia, serif' : 'Arial, sans-serif'}; color: #111; margin: 0; column-count: ${o.layout?.columns ?? 1}; column-gap: 18pt; }
.doc-page-break { break-before: page; height:0 !important; min-height:0; } .doc-page-break span { display:none; }
${paperPieceCss()}
.doc-worksheet .blank { display:inline-block; border-bottom:1px solid #333; min-width:3em; height:1em; vertical-align:baseline; } .doc-worksheet .qn { margin-right:.5em; } .doc-worksheet .stack { display:flex; gap:1em; flex-wrap:wrap; } .doc-worksheet .line { display:block; height:1.5em; border-bottom:1px solid #777; }
h1 { font-size: ${o.size + 6}pt; margin: 0 0 6mm; text-align: center; } h2 { font-size: ${o.size + 3}pt; margin: 6mm 0 2mm; } h3 { font-size: ${o.size + 1}pt; margin: 5mm 0 2mm; } h4 { font-size: ${o.size}pt; font-style: italic; margin: 4mm 0 2mm; }
p { margin: 0 0 3mm; } ul, ol { margin: 0 0 3mm; padding-left: 8mm; } blockquote { margin: 0 0 3mm 10mm; }
table { border-collapse: collapse; width: 100%; margin: 3mm 0; } td, th { border: .5pt solid #666; padding: 1.5mm 2mm; vertical-align: top; text-align: left; } th { background: #f0f0f0; }
${o.layout?.hyphenate ? hyphenCss('body') : ''}
${o.layout ? pageTextCss('body') : ''}
${paperCss('body')}
${stylesCss(o.layout?.styles, 'body', (c) => textColor(c) ?? c, { paragraphs: !o.layout })}
${documentTableCss('table')} td p, th p { margin: 0; } img { max-width: 100%; }
/* Line and page breaks (pagination.ts): the same rules as the Pages view and the downloads. */
p, h1, h2, h3, h4, h5, h6, li, blockquote, tr, img, .doc-worksheet { break-inside: avoid; }
p[data-keep-lines="false"] { break-inside: auto; orphans: 2; widows: 2; }
p[data-keep-lines="false"][data-widow="false"] { orphans: 1; widows: 1; }
h1, h2, h3, h4, h5, h6, [data-keep-next="true"] { break-after: avoid; }
[data-keep-next="false"] { break-after: auto; }
[data-break-before="true"] { break-before: page; }
thead { display: table-header-group; } thead tr:last-child { break-after: avoid; }
.ref { padding-left: 12.7mm; text-indent: -12.7mm; } .ipa { font-family: 'Lucida Sans Unicode', 'Segoe UI', sans-serif; }
.defn { color: #666; } .wc { color: #555; font-size: ${o.size - 1}pt; margin-top: 8mm; }
</style></head><body>${o.title ? `<h1 class="doc-title">${esc(title || 'Document')}</h1>` : ''}${textHtml}${o.wordCount ? `<p class="wc">Word count: ${words} (without the reference list)</p>` : ''}
<script>${tabScript(o.layout?.tabs ?? [])}${laid ? '' : `setTimeout(() => print(), ${needsApp ? 900 : 300});`}</script></body></html>`);
  w.document.close();
  // With headers and footers, the pages are laid out here first, as in the Pages view.
  if (!paper || !laid || !w.document.body) return;
  await new Promise((r) => setTimeout(r, needsApp ? 900 : 100));
  try { await layPages(w, paper, (j) => runningHtml(j, o)); } catch (e) { console.error(e); }
  // It prints once its pages are ready.
  w.document.documentElement.id = 'laid';
}
// The page numbers a document's contents, index and references give, as it prints: for the Word file.
async function paperPages(json: JSONContent, title: string, o: ExportOpts): Promise<Map<string, string>> {
  numberAll(json, o.style, o.layout);
  if (!o.layout || !needsPages(blockHtml(json, o, json))) return new Map();
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:900px;border:0;visibility:hidden';
  document.body.append(frame);
  try {
    await writePages(frame.contentWindow!, json, title, o);
    return new Map([...frame.contentDocument!.querySelectorAll<HTMLElement>('[data-pages-for]')].map((h) => [h.dataset.pagesFor!, h.textContent ?? '']));
  } catch (e) { console.error(e); return new Map(); } finally { frame.remove(); }
}

type Run = { text: string; footnote?: number; /** word/text */ node?: JSONContent; superScript?: boolean; subScript?: boolean; bold?: boolean; italics?: boolean; underline?: object; strike?: boolean; color?: string; shading?: object; font?: string; size?: number; field?: FieldKind; image?: JSONContent['attrs'] };
// Words with their bold, colour and size, as Word writes them.
function marked(r: Run, marks: NonNullable<JSONContent['marks']>): Run {
  for (const m of marks) {
    if (m.type === 'bold') r.bold = true;
    else if (m.type === 'italic') r.italics = true;
    else if (m.type === 'underline') r.underline = {};
    else if (m.type === 'strike') r.strike = true;
    else if (m.type === 'superscript') r.superScript = true;
    else if (m.type === 'subscript') r.subScript = true;
    else if (m.type === 'fontStyle') { if (m.attrs?.family) r.font = m.attrs.family; if (m.attrs?.pt) r.size = Number(m.attrs.pt) * 2; }
    else if (m.type === 'textColor' && hex(m.attrs?.color)) r.color = hex(m.attrs?.color).slice(1);
    else if (m.type === 'highlight') r.shading = { type: 'clear', color: 'auto', fill: highlightBg(m.attrs?.color).slice(1) };
  }
  return r;
}
function runsOf(nodes: JSONContent[] | undefined, o: ExportOpts, out: Run[] = []): Run[] {
  for (const n of nodes ?? []) {
    if (n.type === 'text') {
      const marks = n.marks ?? [];
      if (marks.some((m) => m.type === 'suggestDel')) continue;
      const r = marked({ text: n.text ?? '' }, marks);
      out.push(r);
      const def = marks.find((m) => m.type === 'definition')?.attrs?.data;
      if (def?.meaning) out.push({ text: ` (${def.meaning})`, color: '666666' });
    } else if (n.type === 'runField') out.push(marked({ text: '', field: n.attrs?.kind as FieldKind }, fieldMarks(n)));
    else if (n.type === 'cite' && n.attrs?.src) out.push({ text: inText(n.attrs.src, o.style, n.attrs.page, n.attrs.narrative, numOf(n.attrs.src)) });
    else if (n.type === 'ipa') out.push({ text: `/${n.attrs?.text ?? ''}/`, font: 'Segoe UI' });
    else if (n.type === 'stress') (n.attrs?.syllables ?? []).forEach((s: string, i: number) => out.push(i === Number(n.attrs?.stressed ?? 0) ? { text: s, bold: true, underline: {} } : { text: s }));
    else if (n.type === 'image' && n.attrs?.runW) out.push({ text: '', image: n.attrs });
    else if (n.type === 'sym') out.push({ text: ` ${n.attrs?.text ?? ''} `, bold: true });
    else if (n.type === 'hardBreak') out.push({ text: '\n' });
    else if (n.type === 'docTab') out.push({ text: '\t' });
    else if (n.type === 'dateChip') out.push({ text: chipDate(String(n.attrs?.date ?? '')) });
    else if (n.type === 'personChip') out.push({ text: '@' + String(n.attrs?.name ?? ''), bold: true });
    else if (n.type === 'bookmark' || n.type === 'crossRef' || n.type === 'indexEntry') out.push({ text: '', node: n }); // word/text
    else if (n.type === 'footnote') { if (footnoteNumber(n)) out.push({ text: '', footnote: footnoteNumber(n), node: n }); else out.push({ text: paperRefs.notes.get(n)?.label ?? '', superScript: true }); }
    else runsOf(n.content, o, out);
  }
  return out;
}

// The organisation's logo at the top of every page, only when the document asks for it.
// Downloads from Collab carry no ELT Suite branding or credit line. See lib/brand.ts.
export type BrandMark = { png: Uint8Array; w: number; h: number; name: string };
export async function downloadDocx(json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT) {
  const { orgMark } = await import('../lib/brand');
  const blob = await docxBlob(json, title, o, needsLogo(o.layout) ? await orgMark().catch(() => null) : null);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(title || 'Document').replace(/[^\w\- ]+/g, '').trim() || 'Document'}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function docxBlob(json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT, brand: BrandMark | null = null): Promise<Blob> {
  o = layoutOptions(o);
  await prepareDocumentPrint(json);
  const pageNumbers = await paperPages(json, title, o); // word/text
  numberAll(json, o.style, o.layout);
  planFields(json, pageNumbers); // word/text
  planWord(json, paperNumbers, o.layout); // word/text
  const D = await import('docx');
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, ImageRun } = D;
  const sz = o.size * 2;
  const line = Math.round(o.spacing * 240);
  const al = (n: JSONContent) => ({ center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }[n.attrs?.textAlign as string] ?? undefined);
  const run = (r: Run, extra: Record<string, unknown> = {}) => (r.footnote ? wrapNote(D, r.node!, new D.FootnoteReferenceRun(r.footnote) as never) : r.node ? fieldDocx(D, r.node) : r.text === '\t' ? new TextRun({ children: [new D.Tab()], font: r.font ?? o.font, size: r.size ?? sz } as never) : new TextRun({ ...r, font: r.font ?? o.font, size: r.size ?? sz, ...extra } as never));
  // The tab stops set on the ruler, in twentieths of a point.
  const tabStops = (o.layout?.tabs ?? []).map((t) => ({ type: D.TabStopType.LEFT, position: Math.round(t * 15) }));
  const para = (runs: Run[], opts: Record<string, unknown> = {}, n?: JSONContent) => new Paragraph({ spacing: { after: 160, line }, ...(tabStops.length ? { tabStops } : {}), ...opts, children: (n ? wrapRef(D, n, runs.map((r) => run(r)) as never) : runs.map((r) => run(r))) as never });
  // Line and page breaks, as Word keeps them: the same rules as the Pages view, Print and the PDF.
  const flowDocx = (type: string, attrs?: Record<string, unknown>) => { const f = flowOf(type, attrs); return { ...(f.keepNext ? { keepNext: true } : {}), ...(f.keepLines ? { keepLines: true } : {}), widowControl: f.widowControl, ...(f.breakBefore ? { pageBreakBefore: true } : {}) }; };
  // A paragraph's indents (px) in twips: the left edge, the first line or a hanging indent, the right edge.
  const indentOf = (n: JSONContent) => { const i = indentsOf(n.attrs); return i.left || i.first || i.right ? { indent: { left: Math.round(i.left * 15), right: Math.round(i.right * 15), ...(i.first < 0 ? { hanging: Math.round(-i.first * 15) } : i.first > 0 ? { firstLine: Math.round(i.first * 15) } : {}) } } : {}; };
  // A paragraph in a named style (word/text): the style says how it looks, and only what was set on its words is written on them.
  const inStyle = (n: JSONContent, more: object = {}) => new Paragraph({ ...headNumbering(n), ...more, style: wordStyleOf(n, o.layout?.styles), ...(al(n) ? { alignment: al(n) } : {}), ...indentOf(n), ...boxDocx(D, n), ...flowDocx(n.type!, flowAttrsOf(n)), children: wrapRef(D, n, runsOf(n.content, o).map((r) => (r.node ? run(r) : r.text === '\t' ? new TextRun({ children: [new D.Tab()] }) : new TextRun({ ...r } as never))) as never) as never });
  type Block = InstanceType<typeof Paragraph> | InstanceType<typeof D.Table>;
  let out: Block[] = [];
  const sectionParts: { children: Block[]; columns: number; newPage: boolean; orient?: string | null; ids: RunIds }[] = [];
  let ids = NO_IDS;
  let orient: string | null = null;
  let columns = o.layout?.columns ?? 1;
  let newPage = true;
  const finishSection = () => { if (out.length) sectionParts.push({ children: out, columns, newPage, orient, ids }); out = []; };
  if (o.title) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 320 }, heading: HeadingLevel.TITLE, children: [new TextRun({ text: title || 'Document', bold: true, font: o.font, size: sz + 12 })] }));
  const img = async (src: string) => {
    if (!src.startsWith('data:image/')) return null;
    const bytes = Uint8Array.from(atob(src.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
    const dims = await new Promise<{ w: number; h: number }>((res) => {
      const i = new Image();
      i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
      i.onerror = () => res({ w: 600, h: 400 });
      i.src = src;
    });
    const w = Math.min(560, dims.w);
    return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new ImageRun({ type: src.startsWith('data:image/png') ? 'png' : 'jpg', data: bytes, transformation: { width: w, height: Math.round((dims.h / dims.w) * w) } } as never)] });
  };
  // A heading row keeps with the row after it, so a table never starts with its headings alone.
  const cellParas = (c: JSONContent, look: ResolvedCell, keep = false) => {
    const w = cellWords(look, COLLAB_ACCENT), list = (c.content ?? []).map((p) => new Paragraph({ spacing: { after: 0, line: 260 }, ...(keep ? { keepNext: true } : {}), alignment: al(p) ?? w.align, children: runsOf(p.content, o).map((r) => run({ ...r, ...(look.head || w.bold ? { bold: true } : {}), ...(w.color && !r.color ? { color: w.color } : {}) }, { size: sz - 2 })) }));
    return list.length ? list : [new Paragraph({ children: [] })];
  };
  const walk = async (n: JSONContent, list?: { kind: 'bullet' | 'number'; i: number }) => {
    if (worksheetNodes.has(n)) {
      // Its printed look as a picture, so nothing is lost in Word; the words alone if that fails.
      const { paperPng } = await import('./paperImage');
      const m = o.layout ? pageMetrics(o.layout) : null;
      const width = m ? Math.round(Math.min(m.w, m.h) - m.m.left - m.m.right) : 600;
      const pic = await paperPng(worksheetNodes.get(n)!, o.font, Math.max(240, width)).catch(() => null);
      if (pic) {
        out.push(new Paragraph({ spacing: { after: 160 }, children: [new ImageRun({ type: 'png', data: pic.png, transformation: { width: Math.round(pic.w), height: Math.round(pic.h) } } as never)] }));
        return;
      }
      const html = new DOMParser().parseFromString(worksheetNodes.get(n)!, 'text/html');
      html.querySelectorAll('.blank').forEach((el) => { el.textContent = ' __________ '; });
      const text = (html.body.textContent ?? '').trim();
      out.push(para([{ text }]));
      return;
    }
    switch (n.type) {
      case 'doc':
        for (const c of n.content ?? []) await walk(c);
        return;
      case 'paragraph':
        if (!list && wordStyleOf(n, o.layout?.styles)) { out.push(inStyle(n)); return; } // word/text
        out.push(para(list?.kind === 'number' ? [{ text: `${list.i}. ` }, ...runsOf(n.content, o)] : runsOf(n.content, o), { alignment: al(n), ...indentOf(n), ...boxDocx(D, n), ...flowDocx('paragraph', flowAttrsOf(n)), ...(list?.kind === 'bullet' ? { bullet: { level: 0 } } : {}) }, n));
        return;
      case 'studioForm': {const a=n.attrs||{},f=studioDefinition(a.kind);out.push(para([{text:String(a.title||f?.name||'Studio form'),bold:true}]));if(a.kind==='reading'){out.push(para([{text:'Reference',bold:true}]));out.push(para([{text:String(a.reference?.title?piecesText(reference(a.reference as Source,o.style)):a.fields?.source||'')}]));}for(const [key,label] of f?.fields||[]){out.push(para([{text:label,bold:true}]));out.push(para([{text:String(a.fields?.[key]||'')}]));}for(const e of a.examples||[])out.push(para([{text:[e.text,e.source,e.location,e.licence].filter(Boolean).join(' · ')}]));return;}
      case 'docPageBreak':
        out.push(new Paragraph({ pageBreakBefore: true, children: [] }));
        return;
      case 'docSection': {
        finishSection();
        columns = Math.max(1, Math.min(3, Number(n.attrs?.columns) || 1));
        newPage = !!n.attrs?.newPage;
        orient = (n.attrs?.orientation as string | null) ?? null;
        const before = ids;
        ids = { header: n.attrs?.headerId ?? ids.header, footer: n.attrs?.footerId ?? ids.footer };
        for (const child of n.content ?? []) await walk(child);
        finishSection();
        orient = null;
        ids = before;
        columns = o.layout?.columns ?? 1;
        newPage = false;
        return; }
      case 'toc':
        out.push(...listDocx(D, n, { font: o.font, size: sz, room: Math.round((o.layout ? pageMetrics(o.layout).w - pageMetrics(o.layout).m.left - pageMetrics(o.layout).m.right : 604) * 15) })); // word/text
        return;
      case 'heading': {
        if (wordStyleOf(n, o.layout?.styles)) { out.push(inStyle(n)); return; } // word/text
        const l = Number(n.attrs?.level ?? 2);
        out.push(new Paragraph({ ...headNumbering(n), heading: l === 1 ? HeadingLevel.HEADING_1 : l === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3, alignment: al(n), spacing: { before: 240, after: 120 }, ...flowDocx('heading', n.attrs), ...boxDocx(D, n), children: wrapRef(D, n, runsOf(n.content, o).map((r) => run({ ...r, bold: true }, { size: sz + (l === 1 ? 6 : l === 2 ? 3 : 1), color: '000000', italics: l === 3 || r.italics })) as never) as never }));
        return;
      }
      case 'bulletList':
      case 'orderedList': {
        if (wordList(n)) { for (const li of n.content ?? []) for (const [j, c] of (li.content ?? []).entries()) { if (c.type === 'paragraph') { const st = wordStyleOf(c, o.layout?.styles); out.push(st ? inStyle(c, j ? {} : { numbering: numberingOf(li) }) : para(runsOf(c.content, o), { alignment: al(c), ...boxDocx(D, c, false), ...flowDocx('paragraph', flowAttrsOf(c)), ...(j ? { indent: { left: wordIndent(li) } } : { numbering: numberingOf(li) }) }, c)); } else await walk(c); } return; } // word/text
        let i = 0;
        for (const li of n.content ?? []) {
          i++;
          for (const c of li.content ?? []) await walk(c, { kind: n.type === 'bulletList' ? 'bullet' : 'number', i });
        }
        return;
      }
      case 'blockquote':
        for (const c of n.content ?? []) out.push(para(runsOf(c.content, o), { indent: { left: 720 } }));
        return;
      case 'taskList':
        for (const li of n.content ?? []) out.push(para([{ text: li.attrs?.checked ? '☑ ' : '☐ ' }, ...runsOf((li.content ?? [])[0]?.content, o)]));
        return;
      case 'horizontalRule':
        out.push(new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, children: [] }));
        return;
      case 'table': {
        // Heading rows repeat at the top of each page (Table → Repeat heading rows); no row splits across two pages.
        const t = paperTable(n), b = { style: BorderStyle.SINGLE, size: 4, color: '777777' }, m = o.layout ? pageMetrics(o.layout) : null;
        out.push(docxTable(D, t, {
          accent: COLLAB_ACCENT, room: m ? m.w - m.m.left - m.m.right : 604, headFill: 'F0F0F0', margins: { top: 60, bottom: 60, left: 100, right: 100 },
          borders: { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b },
          children: (c, ri) => cellParas(c.source as JSONContent, c, ri < t.heads),
        }), new Paragraph({ spacing: { after: 120 }, ...(o.layout?.lineNumbers ? { suppressLineNumbers: true } : {}), children: [] }));
        return;
      }
      case 'image': {
        const p = await img(String(n.attrs?.src ?? ''));
        if (p) out.push(p);
        return;
      }
      case 'refList':
        out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 360, after: 160 }, pageBreakBefore: false, children: [new TextRun({ text: refsTitle(o.style), bold: true, font: o.font, size: sz + 6, color: '000000' })] }));
        for (const [i, s] of cited(json, o.style).entries()) out.push(new Paragraph({ spacing: { after: 160, line }, indent: { left: 720, hanging: 720 }, children: reference(s, o.style, i + 1).map((p: Piece) => new TextRun({ text: p.t, italics: !!p.i, font: o.font, size: sz })) }));
        return;
      default:
        for (const c of n.content ?? []) await walk(c, list);
    }
  };
  await walk(json);
  for (const e of paperRefs.end) out.push(para([{ text: e.label, superScript: true }, { text: ' ' + e.text }])); // endnotes until the merge with word-files, which writes Word’s own
  if (showKey(json, o)) {
    out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: 'Answer key', bold: true, font: o.font, size: sz + 3, color: '000000' })] }));
    for (const r of keyRowsFor(json)) out.push(new Paragraph({ spacing: { after: 100, line }, indent: { left: 900, hanging: 900 }, children: [new TextRun({ text: r.n + '\t', bold: true, font: o.font, size: sz, color: '66615B' }), new TextRun({ text: r.text, font: o.font, size: sz })] }));
  }
  if (o.wordCount) out.push(new Paragraph({ spacing: { before: 360 }, children: [new TextRun({ text: `Word count: ${wordCount(json)} (without the reference list)`, font: o.font, size: sz - 2, color: '555555' })] }));
  finishSection();
  const metrics = o.layout ? pageMetrics(o.layout) : null;
  const notes = numberFootnotes(json);
  const paper = o.layout ? await runPaper(o.layout, { title, author: o.author, space: o.space, logo: brand }) : null;
  const parts = sectionParts.length ? sectionParts : [{ children: [], columns: 1, newPage: true, ids: NO_IDS }];
  const heads = await wordRunning(D, paper, o, brand, parts);
  const numbers = paper && isNumbered(paper.running) ? { formatType: { n: D.NumberFormat.DECIMAL, a: D.NumberFormat.LOWER_LETTER, A: D.NumberFormat.UPPER_LETTER, i: D.NumberFormat.LOWER_ROMAN, I: D.NumberFormat.UPPER_ROMAN }[paper.layout.numberFormat ?? 'n'] } : null;
  const extras = extrasDocx(D, o.layout); // word/page extras: a border, line numbers, hyphens, the language
  const doc = new Document({ ...extras.settings,
    title: title || 'Document', ...(o.author ? { creator: o.author } : {}), ...(o.layout?.evenDifferent ? { evenAndOddHeaderAndFooters: true } : {}),
    ...(notes.length ? { footnotes: Object.fromEntries(notes.map((f) => [f.n, { children: [new Paragraph({ children: [new TextRun({ text: f.text, font: o.font, size: sz - 4 })] })] }])) } : {}),
    styles: { default: { document: { run: { font: o.font, size: sz, ...extras.run } } }, paragraphStyles: wordStyles(D, o, o.layout, hex) }, ...wordNumbering(D), // word/text
    sections: parts.map((part, i) => ({ properties: { ...extras.section, type: part.newPage ? D.SectionType.NEXT_PAGE : D.SectionType.CONTINUOUS, column: { count: part.columns, space: 360 }, page: { ...extras.page, ...(metrics ? { size: { width: Math.round(Math.min(metrics.w, metrics.h) * 15), height: Math.round(Math.max(metrics.w, metrics.h) * 15), orientation: (part.orient ?? o.layout!.orientation) === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT } } : {}), margin: { top: metrics ? Math.round(metrics.m.top * 15) : 1440, bottom: metrics ? Math.round(metrics.m.bottom * 15) : 1440, left: metrics ? Math.round(metrics.m.left * 15) : 1440, right: metrics ? Math.round(metrics.m.right * 15) : 1440, ...(o.layout ? { header: Math.round(headerDistance(o.layout) * 15), footer: Math.round(footerDistance(o.layout) * 15) } : {}) }, ...(numbers ? { pageNumbers: { ...numbers, ...(i === 0 ? { start: startOf(paper!.layout) } : {}) } } : {}) }, ...(i === 0 && o.layout?.firstDifferent ? { titlePage: true } : {}) }, ...heads[i], children: part.children })),
  });
  return Packer.toBlob(doc);
}

// Word's own headers and footers, for each section: real fields (page numbers, the date, the title and
// the author update in Word), a middle and a right tab, the first and even pages their own, and
// pictures. A section that keeps the one before says nothing, so Word links them.
async function wordRunning(D: typeof import('docx'), paper: RunPaper | null, o: ExportOpts, brand: BrandMark | null, parts: { orient?: string | null; ids: RunIds }[]) {
  const { Paragraph, TextRun, ImageRun, Table, AlignmentType, BorderStyle, Header, Footer, PageNumber } = D;
  const line = 300, none = { headers: undefined as object | undefined, footers: undefined as object | undefined };
  // The brand on a file from a folder download, when the document has no logo of its own in the header.
  const branded = brand && !needsLogo(o.layout) ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new ImageRun({ data: brand.png, transformation: { width: Math.round((brand.w / brand.h) * 28), height: 28 }, type: 'png' } as never)] })] : [];
  if (!paper) return parts.map((_, i) => (i ? none : { headers: branded.length ? { default: new Header({ children: branded }) } : undefined, footers: o.pageNumbers ? { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: o.font, size: o.size * 2 - 2 })] })] }) } : undefined }));
  const { layout, running, ctx } = paper, m = pageMetrics(layout);
  const look = (r: Run) => { const { text: _t, field: _f, image: _i, footnote: _n, ...rest } = r; void _t; void _f; void _i; void _n; return { ...rest, font: r.font ?? o.font, size: r.size ?? o.size * 2 }; };
  const picture = async (a: NonNullable<Run['image']>) => {
    if (!a.src) return null;
    const data = new Uint8Array(await (await fetch(String(a.src))).arrayBuffer());
    return new ImageRun({ type: data[0] === 0x89 ? 'png' : 'jpg', data, transformation: { width: Number(a.runW) || 200, height: Number(a.runH) || 100 }, ...(a.alt ? { altText: { title: String(a.alt), name: String(a.alt), description: String(a.alt) } } : {}) } as never);
  };
  const fieldRuns = (code: string, shown: string, r: Run) => {
    const mark = (type: string) => new D.BuilderElement<{ type: string }>({ name: 'w:fldChar', attributes: { type: { key: 'w:fldCharType', value: type } } });
    const instr = new D.BuilderElement<{ space: string }>({ name: 'w:instrText', attributes: { space: { key: 'xml:space', value: 'preserve' } } });
    (instr as unknown as { root: unknown[] }).root.push(` ${code} `);
    return [new TextRun({ ...look(r), children: [mark('begin') as never] } as never), new TextRun({ ...look(r), children: [instr as never] } as never), new TextRun({ ...look(r), children: [mark('separate') as never] } as never), new TextRun({ ...look(r), text: shown } as never), new TextRun({ ...look(r), children: [mark('end') as never] } as never)];
  };
  const CODE: Partial<Record<FieldKind, string>> = { page: 'PAGE', pages: 'NUMPAGES', date: 'DATE \\@ "d MMMM yyyy"', title: 'TITLE', author: 'AUTHOR' };
  const runs = async (nodes: JSONContent[] | undefined, ink?: string) => {
    const out = [];
    for (const r of runsOf(nodes, o).map((x) => (ink && !x.color ? { ...x, color: ink } : x))) {
      if (r.field === 'logo') { if (paper.png && ctx.logo) out.push(new ImageRun({ type: 'png', data: paper.png, transformation: { width: Math.round((ctx.logo.w / ctx.logo.h) * 28), height: 28 } } as never)); }
      else if (r.field) out.push(...fieldRuns(CODE[r.field]!, fieldText(r.field, layout, 0, 1, ctx), r));
      else if (r.image) { const p = await picture(r.image); if (p) out.push(p); }
      else if (r.text === '\t') out.push(new TextRun({ ...look(r), children: [new D.Tab()] } as never));
      else if (r.text === '\n') out.push(new TextRun({ ...look(r), break: 1 } as never));
      else out.push(new TextRun({ ...look(r), text: r.text } as never));
    }
    return out;
  };
  const alignOf = (n: JSONContent) => ({ center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED })[n.attrs?.textAlign as 'center'];
  type Item = InstanceType<typeof Paragraph> | InstanceType<typeof Table>;
  type Words = ReturnType<typeof cellWords>;
  const build = async (n: JSONContent, width: number, bullet = false, cell?: Words): Promise<Item[]> => {
    if (n.type === 'image') { const p = await picture(n.attrs ?? {}); return p ? [new Paragraph({ children: [p] })] : []; }
    if (n.type === 'horizontalRule') return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, children: [] })];
    if (n.type === 'table') {
      const t = paperTable(n), b = { style: BorderStyle.SINGLE, size: 4, color: '777777' }, inside = new Map<ResolvedCell, Item[]>();
      for (const c of t.rows.flatMap((r) => r.cells)) {
        const words = cellWords(c, COLLAB_ACCENT), kids: Item[] = [];
        for (const k of (c.source as JSONContent).content ?? []) kids.push(...(await build(k, width, false, { ...words, bold: words.bold || c.head })));
        inside.set(c, kids.length ? kids : [new Paragraph({ children: [] })]);
      }
      return t.rows.length ? [docxTable(D, t, { accent: COLLAB_ACCENT, room: width / 15, headFill: 'F0F0F0', margins: { top: 60, bottom: 60, left: 100, right: 100 }, borders: { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b }, children: (c) => inside.get(c)! })] : [];
    }
    if (n.type !== 'paragraph' && n.type !== 'heading') { const all: Item[] = []; for (const c of n.content ?? []) all.push(...(await build(c, width, bullet || n.type === 'bulletList', cell))); return all; }
    const strong = cell?.bold || n.type === 'heading', content = strong ? (n.content ?? []).map((c) => (c.type === 'text' ? { ...c, marks: [...(c.marks ?? []), { type: 'bold' }] } : c)) : n.content;
    return [new Paragraph({ spacing: { after: 0, line }, alignment: hasTabs(n) ? undefined : alignOf(n) ?? cell?.align, ...(bullet ? { bullet: { level: 0 } } : {}), ...(hasTabs(n) ? { tabStops: [{ type: D.TabStopType.CENTER, position: Math.round(width / 2) }, { type: D.TabStopType.RIGHT, position: Math.round(width) }] } : {}), children: await runs(content, cell?.color) })];
  };
  const mark = readWatermark(layout.watermark), any = !!mark || !!branded.length || Object.values(running).some((j) => !isEmptyRun(j));
  const slots = (part: 'header' | 'footer'): [string, Slot][] => [['default', part], ...(layout.firstDifferent ? [['first', `${part}First`] as [string, Slot]] : []), ...(layout.evenDifferent ? [['even', `${part}Even`] as [string, Slot]] : [])];
  const out: (typeof none)[] = [];
  let last = '';
  for (const part of parts) {
    const wide = (part.orient ?? layout.orientation) === 'landscape' ? Math.max(m.w, m.h) : Math.min(m.w, m.h), width = (wide - m.m.left - m.m.right) * 15, same = JSON.stringify([part.ids, width]);
    if (!any || same === last) { out.push(none); continue; }
    last = same;
    const draw = await wordMark(D, layout, paper.mark, wide, wide === m.w ? m.h : m.w); // word/page extras
    const make = async (which: 'header' | 'footer') => {
      const all: Record<string, object> = {};
      for (const [k, slot] of slots(which)) {
        const kids: Item[] = which === 'header' ? [...branded] : [];
        for (const b of running[runKey(slot, part.ids[which])]?.content ?? []) kids.push(...(await build(b, width)));
        // Word wants a paragraph last, and shows the section before when there is nothing at all.
        if (!kids.length || kids[kids.length - 1] instanceof Table) kids.push(new Paragraph({ children: [] }));
        if (draw && which === 'header') (kids.find((x) => x instanceof Paragraph) as InstanceType<typeof Paragraph>).addChildElement(draw() as never);
        all[k] = which === 'header' ? new Header({ children: kids }) : new Footer({ children: kids });
      }
      return all;
    };
    out.push({ headers: await make('header'), footers: await make('footer') });
  }
  return out;
}

// For slides: one text box as HTML, in the default style.
export const textHtml = (json: JSONContent) => blockHtml(json, EXPORT_DEFAULT, json);

// The document as a page of HTML, for the PDF in a folder download.
export const docBodyHtml = (json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT) => {
  o = layoutOptions(o);
  numberAll(json, o.style, o.layout);
  const style = `font-family:${cssString(o.font)}${o.layout ? ', Georgia, serif' : ''};font-size:${o.size}pt;line-height:${o.spacing};column-count:${o.layout?.columns ?? 1};column-gap:18pt`;
  return `<style>${o.layout?.hyphenate ? hyphenCss('.doc-export') : ''}${o.layout ? pageTextCss('.pdfx .doc-export') : ''}${paperCss('.pdfx')}${stylesCss(o.layout?.styles, '.pdfx .doc-export', (c) => textColor(c) ?? c, { paragraphs: !o.layout })}${paperPieceCss()}.doc-worksheet .blank{display:inline-block;border-bottom:1px solid #333;min-width:3em;height:1em}.doc-worksheet .qn{margin-right:.5em}.doc-worksheet .stack{display:flex;gap:1em;flex-wrap:wrap}.doc-worksheet .line{display:block;height:1.5em;border-bottom:1px solid #777}.doc-page-break{height:0!important;min-height:0}.doc-page-break span{display:none}</style><div class="doc-export" style="${style.replace(/"/g, '&quot;')}">${o.title ? `<h1 class="doc-title">${esc(title || 'Document')}</h1>` : ''}${blockHtml(json, o, json)}${endsHtml()}${keyHtml(json, o)}${notesHtml(json)}</div>`;
};
