import { tell } from '../lib/ask';
import { inWords } from '../../functions/emoji/teaching.js';
import { emojiHtml } from '../emoji/pictures';
import { resolveTable, documentTableCss, tableHtml, type ResolvedCell, type TableLike } from '../lib/tableModel';
import { cellWords, docxTable } from '../lib/tableDocx';
import { wordFont } from './pageFonts';
import { COLLAB_ACCENT, TIMELINE_CSS, paperFontsCss } from '../lib/paperPieces';
import { numberFootnotes } from './wordFeatures';
import { flowAttrs } from './paragraphFlow';
import { flowOf, leadsExercise } from './pagination';
import { stylesCss } from './documentLayout';
import { fieldMarks, fieldText, footerDistance, hasTabs, headerDistance, isEmptyRun, isNumbered, marginBoxesCss, NO_IDS, runKey, startOf, tabCells, type FieldKind, type RunIds, type Slot } from './running';
import { equationCss } from './math/equationCss';
import { equationHtml } from './math/mathml';
import { omml } from './math/omml';
import { fieldName, fieldText as mergeText } from './merge/fill';
import { fieldParts } from './merge/word';
import { prepareThings, rawXml, swapThings, thingBoxCss, thingHtml, thingsCss, wordThings } from './word/things';
import { layPages, needsLogo, runCss, runPaper, type RunPaper } from './runningPaper';
export { needsLogo };
import { indentsOf } from './DocumentStructure';
import { capHtml, endsHtml, headNumHtml, listHtml, listTag, markHtml, needsPages, paperCss, paperBlock, paperNumbers, preparePaper, refHtml } from './word/paper';
import { hasExtras, hyphenCss, langOf, readWatermark } from './word/pageExtras';
import { extrasDocx, wordMark } from './word/extrasDocx';
import { fieldDocx, listDocx, planFields, wrapNote, wrapRef } from './word/fields';
import { boxDocx, headNumbering, numberingOf, planWord, wordList, wordNumbering, wordStyleOf, wordStyles } from './word/text';
import type { WsItem, WsTask } from '../lib/worksheet';
import { creditLines, CREDITS_TITLE, creditsIn, creditText } from '../lib/pictureCredits';
import type { Thread } from './Comments';
import { boxMark, finishWord, WHOLE, type Commented, type Finish } from './word/finish';
import { wordPicture, wordsAndPictures, type WordPicture } from './word/pictures';
import { BOX_TONES } from '../editor/TextBox';
import {studioDefinition} from './studioForms';
import type { JSONContent } from '@tiptap/react';
import { textColor } from '../editor/TextColor';
import { highlightBg } from '../editor/Highlight';
import { pageMetrics, type Layout } from './documentLayout';
import { questionIds as questionsIn } from '../lib/questions';
import { inText, orderFor, piecesText, reference, refsTitle, type CiteStyle, type Piece, type Source } from '../lib/cite';

// Shared documents as files: a Word document, or a page to print or save as PDF. Suggestions
// are shown as if accepted and comments are left out, unless a Word download keeps them (`review`). Citations and the reference list are written
// in the document's citation style, so an assignment can go straight to a tutor.

export type ExportOpts = { style: CiteStyle; font: string; size: number; spacing: number; title: boolean; pageNumbers: boolean; wordCount: boolean; answerKey?: boolean; layout?: Layout;
  // For headers and footers: whose document it is, and where its pictures are kept.
  author?: string; space?: string;
  // In a Word document: the comments and suggestions to keep, for someone who may see them. Without it the file is a
  // clean copy, with suggestions as if accepted and no comments.
  review?: { threads: Record<string, Thread> } };
export const EXPORT_DEFAULT: ExportOpts = { style: 'apa', font: 'Arial', size: 12, spacing: 1.5, title: false, pageNumbers: true, wordCount: false, answerKey: true };
export const FONTS = ['Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Verdana'];

// A date chip as written text: Tue, 24 November 2026.
const chipDate = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }); };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cssString = (s: string) => JSON.stringify(s).replace(/</g, '\\3c ');
const layoutOptions = (o: ExportOpts): ExportOpts => o.layout ? { ...o, font: o.layout.font, size: o.layout.pt, spacing: o.layout.lineSpacing, pageNumbers: o.layout.pageNumbers } : o;
// A Word file names fonts the other person has too (pageFonts.ts).
const wordFonts = (o: ExportOpts): ExportOpts => ({ ...o, font: wordFont(o.font), ...(o.layout ? { layout: { ...o.layout, font: wordFont(o.layout.font), ...(o.layout.styles ? { styles: Object.fromEntries(Object.entries(o.layout.styles).map(([k, s]) => [k, s?.family ? { ...s, family: wordFont(s.family) } : s])) } : {}) } } : {}) });
const worksheetNodes = new WeakMap<JSONContent, string>();
const answerKeyRows = new WeakMap<JSONContent, { n: string; text: string }[]>();
// A shared document can allow learner downloads without exposing its answer key.
// Comments and suggestions go only to people who can comment (mayReview): someone who can only read gets a clean copy.
export const exportForRole = (options: ExportOpts, teacher: boolean, mayReview = teacher): ExportOpts => ({ ...options, ...(teacher ? {} : { answerKey: false }), review: mayReview ? options.review : undefined });
// The pieces of a document the print engine draws (questions, tables for tasks, timelines…), each as
// a task of its own, in order.
export async function printableTasks(json: JSONContent): Promise<[JSONContent, WsTask][]> {
  const { flattenTask } = await import('../lib/worksheet');
  const paperBlocks = new Set(['tt','dialogue','timeline','cueCards','picturePanels','chart','map','calendar','storyboard','diagram','pdfBlock','board','drawBoard','textBox','reveal','revealBox','randomPick','classroomGame','speakingPractice','pronunciation','investigation','bankLink','collab','upload','media','dictCut','linkCard','subTask','reflect','survey','wordbank','writing','match','order','pq','mcq']);
  const nativeInline = (n: JSONContent): boolean => ['gap','choice','dropgap','picture','inlineMedia','subst','phonChart','phonCard','icon','plink','mention','lessonLink'].includes(n.type || '') || !!n.content?.some(nativeInline);
  const printable: [JSONContent, WsTask][] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'studioForm') return;
    if (paperBlocks.has(n.type || '') || (['paragraph','heading'].includes(n.type || '') && (questionsIn(n).length || nativeInline(n))) || ['picture','phonChart','phonCard','inlineMedia'].includes(n.type || '')) {
      const task = flattenTask({ title: '', openBoxes: true, content: { type: 'doc', content: [n] } });
      printable.push([n,task]);
    } else n.content?.forEach(walk);
  };
  walk(json);
  return printable;
}
const isCredit = (n: JSONContent) => !!n.attrs?.pictureCredit;
/** Who made the pictures: the last lines of the text, in small print, in every copy of a document. */
export function endWithCredits(json: JSONContent) {
  if (json.content?.some(isCredit)) return;
  const lines = creditLines(creditsIn(json, { lines: false }));
  if (!lines.length) return;
  const small = [{ type: 'fontStyle', attrs: { pt: 8 } }, { type: 'textColor', attrs: { color: '#66615b' } }], p = (text: string, bold = false): JSONContent => ({ type: 'paragraph', attrs: { pictureCredit: true }, content: [{ type: 'text', text, marks: [...(bold ? [{ type: 'bold' }] : []), ...small] }] });
  json.content = [...(json.content ?? []), { type: 'horizontalRule', attrs: { pictureCredit: true } }, p(CREDITS_TITLE, true), ...lines.map((l) => p(creditText(l)))];
}
export async function prepareDocumentPrint(json: JSONContent, mediaSpace = '', thingSpace = mediaSpace) {
  endWithCredits(json);
  await prepareThings(json, thingSpace); // things that stand free on the page, and shapes (word/things.ts)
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
    if (n.type === 'refList' || isCredit(n) || n.marks?.some((m) => m.type === 'suggestDel')) return '';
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
  if (n.type === 'mergeField') return inlineHtml({ type: 'text', text: mergeText(n), marks: fieldMarks(n) }, o);
  if (n.type === 'equation' && fieldMarks(n).some((m) => m.type === 'suggestDel')) return '';
  if (n.type === 'equation') return ((c) => (c ? `<span style="color:${c}">${equationHtml(n.attrs ?? {})}</span>` : equationHtml(n.attrs ?? {})))(textColor(fieldMarks(n).find((m) => m.type === 'textColor')?.attrs?.color));
  if (n.type === 'placedThing') return thingHtml(n);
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
const PLAIN_BLOCKS = new Set(['equation', 'mergeField', 'paragraph', 'heading', 'toc', 'footnote', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'blockquote', 'table', 'tableRow', 'tableHeader', 'tableCell', 'image', 'refList', 'horizontalRule', 'text', 'hardBreak', 'cite', 'ipa', 'stress', 'sym', 'docPageBreak', 'placedThing', 'placedBox', 'docTab', 'docSection', 'dateChip', 'personChip', 'bookmark', 'crossRef', 'indexEntry']);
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
  if (n.type === 'doc' && live) return (n.content ?? []).map((c, i) => (worksheetNodes.has(c) || c.type === 'docSection' || c.type === 'studioForm' || plainOnly(c) || !live[i] ? blockHtml(c, o, doc) : `<div class="live doc cd-doc"><div class="ProseMirror">${cleanLive(live[i], c)}</div></div>`)).join('');
  const kids = () => (n.content ?? []).map((c) => blockHtml(c, o, doc)).join('');
  const inl = () => (n.content ?? []).map((c) => inlineHtml(c, o)).join('');
  switch (n.type) {
    case 'doc':
      return kids();
    case 'placedBox':
    case 'placedThing':
      return thingHtml(n);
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
const pageTextCss = (scope: string) => `${scope} p{margin:0 0 10px}${scope} :is(h1,h2,h3):not(.doc-title){font-family:inherit;font-weight:500;text-align:left}${scope} h3:not(.doc-title){font-weight:600}${scope} h1:not(.doc-title){font-size:2em;line-height:1.25;margin:1.1em 0 .35em}${scope} h2:not(.refs-h){font-size:1.5em;line-height:1.3;margin:1em 0 .3em}${scope} h3{font-size:1.2em;line-height:1.35;margin:.9em 0 .3em}${scope} :is(ul,ol){margin:0 0 .7em;padding-left:1.4em}${scope} blockquote{margin:8px 0;padding-left:14px;border-left:2px solid #c9c5be}${scope} hr{height:0;border:0;border-top:1px solid #a9a49d;margin:22px 0}${scope} table{font-size:inherit;margin:14px 0 18px}${scope} :is(td,th){padding:7px 8px}${scope} :is(td,th) p{margin:0}${scope} .doc-check{list-style:none;padding-left:0;display:flex;gap:.6em}${scope} ul:has(> .doc-check){padding-left:2px}${scope} > :first-child:not(.doc-title){margin-top:0}`;
export const runningHtml = (json: JSONContent, o: ExportOpts) => (json.content ?? []).map((b) => (hasTabs(b) ? `<div class="run-tabs">${tabCells(b).map((c) => `<div>${(c.content ?? []).map((x) => inlineHtml(x, o)).join('')}</div>`).join('')}</div>` : blockHtml(b, o, json))).join('');

// A block as it is on screen, without the editing controls.
function cleanLive(el: Element, block?: JSONContent): string {
  const c = el.cloneNode(true) as HTMLElement;
  swapThings(c, block);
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
  if (!w) return void tell('Your browser stopped the page to print from opening. Allow pop-ups for ELT Suite, then print again.');
  // A long document takes a while to lay out: the new page says so instead of staying empty.
  if (w.document.body) {
    w.document.title = 'Getting it ready to print…';
    w.document.body.innerHTML = '<p role="status" style="font:16px/1.5 system-ui,sans-serif;color:#66615b;text-align:center;margin:30vh 24px 0">Getting it ready to print…</p>';
  }
  // The words are on the page before the work starts.
  await new Promise((r) => setTimeout(r, 30));
  try { await writePages(w, json, title, o, liveRoot); } catch (e) {
    console.error(e);
    w.close();
    return void tell('We couldn’t get it ready to print just now. Try again. Your document is still here.');
  }
  if (!w.closed && w.document?.documentElement?.id === 'laid') w.setTimeout(() => w.print(), 50);
}
// Writes the document into a window as it prints, its pages laid out when they have to be.
async function writePages(w: Window, json: JSONContent, title: string, o: ExportOpts, liveRoot?: Element | null) {
  await prepareDocumentPrint(json, '', o.space);
  const things = JSON.stringify(json).includes('"placed'), boxCss = things ? await thingBoxCss() : '';
  o = layoutOptions(o);
  numberAll(json, o.style, o.layout);
  const live = liveRoot ? Array.from(liveRoot.children) : undefined;
  const needsApp = !!live && (json.content ?? []).some((c) => !plainOnly(c));
  const metrics = o.layout ? pageMetrics(o.layout) : null;
  const words = wordCount(json);
  // Its headers and footers, on every page. The logo is only ever the organisation's own.
  const paper = o.layout ? await runPaper(o.layout, { title, author: o.author, space: o.space }) : null, heads = !!paper && Object.keys(paper.running).length > 0;
  // Laid out here first when it has headers or the text gives page numbers (word/paper).
  const textHtml = emojiHtml(`${blockHtml(json, o, json, live)}${endsHtml()}${keyHtml(json, o)}${notesHtml(json)}`), laid = heads || (!!paper && (things || needsPages(textHtml) || hasExtras(o.layout)));
  w.document.write(`<!doctype html><html${langOf(o.layout) ? ` lang="${langOf(o.layout)}"` : ''}><head><meta charset="utf-8"><title>${esc(inWords(title) || 'Document')}</title>${needsApp ? `<base href="${location.origin}/">${appStyles()}` : ''}
<style>
html, body { background: ${o.layout?.pageColour && /^#[0-9a-f]{6}$/i.test(o.layout.pageColour) ? o.layout.pageColour : '#fff'} !important; min-height: 0 !important; display: block !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.live { margin: 0 0 3mm; } .live .ProseMirror { min-height: 0 !important; font: inherit; } .live * { break-inside: avoid; }
${JSON.stringify(json).includes('"equation"') ? equationCss() : ''}
${things ? thingsCss() + boxCss : ''}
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
  try { await layPages(w, paper, (j) => emojiHtml(runningHtml(j, o))); } catch (e) { console.error(e); }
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

type Run = { text: string; footnote?: number; /** word/text */ node?: JSONContent; superScript?: boolean; subScript?: boolean; bold?: boolean; italics?: boolean; underline?: object; strike?: boolean; color?: string; shading?: object; font?: string; size?: number; field?: FieldKind; image?: JSONContent['attrs'];
  endnote?: number; picture?: WordPicture; link?: string; change?: { del: boolean; by: string; block: boolean }; comments?: number[]; thing?: JSONContent; math?: JSONContent; merge?: string };
// Words with their bold, colour and size, as Word writes them.
function marked(r: Run, marks: NonNullable<JSONContent['marks']>): Run {
  for (const m of marks) {
    if (m.type === 'bold') r.bold = true;
    else if (m.type === 'italic') r.italics = true;
    else if (m.type === 'underline') r.underline = {};
    else if (m.type === 'strike') r.strike = true;
    else if (m.type === 'superscript') r.superScript = true;
    else if (m.type === 'subscript') r.subScript = true;
    else if (m.type === 'fontStyle') { if (m.attrs?.family) r.font = wordFont(m.attrs.family); if (m.attrs?.pt) r.size = Number(m.attrs.pt) * 2; }
    else if (m.type === 'textColor' && hex(m.attrs?.color)) r.color = hex(m.attrs?.color).slice(1);
    else if (m.type === 'highlight') r.shading = { type: 'clear', color: 'auto', fill: highlightBg(m.attrs?.color).slice(1) };
  }
  return r;
}
// For the Word file being written: its notes and pictures, and the comments kept in it by their numbers.
let word = { notes: new WeakMap<JSONContent, { end: boolean; id: number }>(), pics: new WeakMap<JSONContent, WordPicture>(), threads: [] as string[] };
// Links, and in a download that keeps them, whose suggestion the words are and which comments are on them.
function reviewed(r: Run, marks: NonNullable<JSONContent['marks']>, o: ExportOpts) {
  for (const m of marks) {
    if (m.type === 'link' && /^(https?:\/\/|mailto:)/i.test(String(m.attrs?.href))) r.link = String(m.attrs!.href);
    else if (o.review && (m.type === 'suggestIns' || m.type === 'suggestDel')) r.change = { del: m.type === 'suggestDel', by: String(m.attrs?.name || 'Someone'), block: !!m.attrs?.block };
    else if (m.type === 'comment' && o.review?.threads[m.attrs?.id] && !o.review.threads[m.attrs!.id].resolved) {
      const id = String(m.attrs!.id);
      if (!word.threads.includes(id)) word.threads.push(id);
      r.comments = [...(r.comments ?? []), word.threads.indexOf(id)];
    }
  }
}
function runsOf(nodes: JSONContent[] | undefined, o: ExportOpts, out: Run[] = []): Run[] {
  for (const n of nodes ?? []) {
    if (!o.review && n.marks?.some((m) => m.type === 'suggestDel')) continue;
    const from = out.length;
    if (n.type === 'text') {
      const marks = n.marks ?? [];
      const r = marked({ text: n.text ?? '' }, marks);
      out.push(r);
      const def = marks.find((m) => m.type === 'definition')?.attrs?.data;
      if (def?.meaning) out.push({ text: ` (${def.meaning})`, color: '666666' });
    } else if (n.type === 'runField') out.push(marked({ text: '', field: n.attrs?.kind as FieldKind }, fieldMarks(n)));
    else if (n.type === 'cite' && n.attrs?.src) out.push({ text: inText(n.attrs.src, o.style, n.attrs.page, n.attrs.narrative, numOf(n.attrs.src)) });
    else if (n.type === 'ipa') out.push({ text: `/${n.attrs?.text ?? ''}/`, font: 'Segoe UI' });
    else if (n.type === 'stress') (n.attrs?.syllables ?? []).forEach((s: string, i: number) => out.push(i === Number(n.attrs?.stressed ?? 0) ? { text: s, bold: true, underline: {} } : { text: s }));
    else if (word.pics.has(n)) out.push({ text: '', picture: word.pics.get(n) });
    else if (n.type === 'image' && n.attrs?.runW) out.push({ text: '', image: n.attrs });
    else if (n.type === 'sym') out.push({ text: ` ${n.attrs?.text ?? ''} `, bold: true });
    else if ((n.type === 'mergeField' || n.type === 'equation') && fieldMarks(n).some((m) => m.type === 'suggestDel')) continue;
    else if (n.type === 'mergeField') out.push(marked({ text: mergeText(n), merge: fieldName(n) }, fieldMarks(n)));
    else if (n.type === 'equation') out.push(marked({ text: '', math: n }, fieldMarks(n)));
    else if (n.type === 'placedThing' || n.type === 'placedBox') out.push({ text: '', thing: n });
    else if (n.type === 'hardBreak') out.push({ text: '\n' });
    else if (n.type === 'docTab') out.push({ text: '\t' });
    else if (n.type === 'dateChip') out.push({ text: chipDate(String(n.attrs?.date ?? '')) });
    else if (n.type === 'personChip') out.push({ text: '@' + String(n.attrs?.name ?? ''), bold: true });
    else if (n.type === 'bookmark' || n.type === 'crossRef' || n.type === 'indexEntry') out.push({ text: '', node: n }); // word/text
    else if (n.type === 'footnote') { const f = word.notes.get(n); if (f) out.push(f.end ? { text: '', endnote: f.id, node: n } : { text: '', footnote: f.id, node: n }); }
    else runsOf(n.content, o, out);
    if (n.marks?.length) for (const r of out.slice(from)) reviewed(r, n.marks, o);
  }
  return out;
}

// The organisation's logo at the top of every page, only when the document asks for it.
// Downloads from Collab carry no ELT Suite branding or credit line. See lib/brand.ts.
export type BrandMark = { png: Uint8Array; w: number; h: number; name: string };
export async function downloadDocx(json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT, password = '') {
  const { orgMark } = await import('../lib/brand');
  const made = await docxBlob(json, title, o, needsLogo(o.layout) ? await orgMark().catch(() => null) : null);
  const blob = password ? await (await import('./word/office')).lockWord(new Uint8Array(await made.arrayBuffer()), password) : made;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${(title || 'Document').replace(/[^\w\- ]+/g, '').trim() || 'Document'}.docx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function docxBlob(json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT, brand: BrandMark | null = null): Promise<Blob> {
  o = wordFonts(layoutOptions(o));
  await prepareDocumentPrint(json, '', o.space);
  const pageNumbers = await paperPages(json, title, o); // word/text
  numberAll(json, o.style, o.layout);
  planFields(json, pageNumbers); // word/text
  planWord(json, paperNumbers, o.layout); // word/text
  const D = await import('docx');
  // Things that stand free, and shapes: a box goes in the paragraph after it (word/things.ts).
  const things = await wordThings(D, json, o, (nodes) => runsOf(nodes, o));
  let boxes: JSONContent[] = [];
  const textOf = (n: JSONContent): Run[] => [...takeBoxes(), ...runsOf(n.content, o)];
  const takeBoxes = () => { const all = boxes.map((thing): Run => ({ text: '', thing })); boxes = []; return all; };
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, ImageRun } = D;
  const sz = o.size * 2;
  const line = Math.round(o.spacing * 240);
  const al = (n: JSONContent) => ({ center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }[n.attrs?.textAlign as string] ?? undefined);
  // Its notes and pictures, ready before the words are written.
  const finish: Finish = { comments: [], endnotes: [], boxes: [] }, footnotes: string[] = [], pages = o.layout ? pageMetrics(o.layout) : null, pageRoom = pages ? Math.round((o.layout!.orientation === 'landscape' ? Math.max(pages.w, pages.h) : Math.min(pages.w, pages.h)) - pages.m.left - pages.m.right) : 604;
  word = { notes: new WeakMap(), pics: new WeakMap(), threads: [] };
  const ready = async (n: JSONContent) => {
    if (n.type === 'footnote') { const end = n.attrs?.kind === 'end', list = end ? finish.endnotes : footnotes; list.push(String(n.attrs?.text ?? '')); word.notes.set(n, { end, id: list.length }); }
    if (wordsAndPictures(n)) {
      const pics = await Promise.all(n.content!.filter((c) => c.type === 'picture').map(async (c) => [c, await wordPicture(c, pageRoom)] as const));
      if (pics.every(([, p]) => p)) { worksheetNodes.delete(n); for (const [c, p] of pics) word.pics.set(c, p!); }
    }
    for (const c of n.content ?? []) await ready(c);
  };
  await ready(json);
  const own = (r: Run) => { const { text: _t, footnote: _f, endnote: _e, picture: _p, link: _l, change: _c, comments: _m, field: _d, image: _i, node: _o, thing: _g, math: _h, merge: _j, ...rest } = r; void [_o, _g, _h, _j, _t, _f, _e, _p, _l, _c, _m, _d, _i]; return rest; };
  const run = (r: Run, extra: Record<string, unknown> = {}) => {
    if (r.thing) return (things.get(r.thing) as InstanceType<typeof TextRun> | undefined) ?? new TextRun('');
    if (r.math) return rawXml(D, omml(String(r.math.attrs?.source ?? ''), !!r.math.attrs?.display, { pt: r.size ? r.size / 2 : undefined, colour: r.color })) as unknown as InstanceType<typeof TextRun>;
    if (r.footnote) return wrapNote(D, r.node!, new D.FootnoteReferenceRun(r.footnote) as never);
    if (r.endnote) return wrapNote(D, r.node!, new TextRun({ superScript: true, children: [new D.BuilderElement<{ id: number }>({ name: 'w:endnoteReference', attributes: { id: { key: 'w:id', value: r.endnote } } })] } as never) as never);
    if (r.node) return fieldDocx(D, r.node); // word/text
    if (r.picture) return new ImageRun({ type: r.picture.type, data: r.picture.data, transformation: { width: r.picture.w, height: r.picture.h }, altText: { title: '', name: 'Picture', description: r.picture.alt } } as never);
    const look = { font: r.font ?? o.font, size: r.size ?? sz, ...(r.link ? { color: '0563C1', underline: {} } : {}), ...own(r), ...extra, ...(r.font ? { font: r.font } : {}), ...(r.size ? { size: r.size } : {}) };
    const words = r.merge ? { children: fieldParts(D, r.merge) } : r.text === '\t' ? { children: [new D.Tab()] } : r.text === '\n' ? { break: 1 } : { text: r.text };
    if (!r.change) return new TextRun({ ...look, ...words } as never);
    return new (r.change.del ? D.DeletedTextRun : D.InsertedTextRun)({ ...look, ...words, id: (r.change.block ? WHOLE : 10000) + changes++, author: r.change.by } as never);
  };
  let changes = 0;
  // Words as Word writes them, with their links and the marks of their comments (each run marked; finishWord joins them).
  const words = (list: Run[], extra: Record<string, unknown> = {}) => {
    const all: { link?: string; kids: unknown[] }[] = [];
    for (const r of list) {
      const kids = [...(r.comments ?? []).map((c) => new D.CommentRangeStart(c)), run(r, extra), ...(r.comments ?? []).flatMap((c) => [new D.CommentRangeEnd(c), new TextRun({ children: [new D.CommentReference(c)] })])], last = all[all.length - 1];
      if (last && r.link && last.link === r.link) last.kids.push(...kids); else all.push({ link: r.link, kids });
    }
    return all.flatMap((x) => (x.link ? [new D.ExternalHyperlink({ link: x.link, children: x.kids as never })] : x.kids)) as InstanceType<typeof TextRun>[];
  };
  // The tab stops set on the ruler, in twentieths of a point.
  const tabStops = (o.layout?.tabs ?? []).map((t) => ({ type: D.TabStopType.LEFT, position: Math.round(t * 15) }));
  const para = (runs: Run[], opts: Record<string, unknown> = {}) => new Paragraph({ spacing: { after: 160, line }, ...(tabStops.length ? { tabStops } : {}), ...opts, children: words(runs) });
  // Line and page breaks, as Word keeps them: the same rules as the Pages view, Print and the PDF.
  const flowDocx = (type: string, attrs?: Record<string, unknown>) => { const f = flowOf(type, attrs); return { ...(f.keepNext ? { keepNext: true } : {}), ...(f.keepLines ? { keepLines: true } : {}), widowControl: f.widowControl, ...(f.breakBefore ? { pageBreakBefore: true } : {}) }; };
  // A paragraph's indents (px) in twips: the left edge, the first line or a hanging indent, the right edge.
  const indentOf = (n: JSONContent) => { const i = indentsOf(n.attrs); return i.left || i.first || i.right ? { indent: { left: Math.round(i.left * 15), right: Math.round(i.right * 15), ...(i.first < 0 ? { hanging: Math.round(-i.first * 15) } : i.first > 0 ? { firstLine: Math.round(i.first * 15) } : {}) } } : {}; };
  // A paragraph in a named style (word/text): the style says how it looks, and only what was set on its words is written on them.
  const inStyle = (n: JSONContent, more: object = {}) => new Paragraph({ ...headNumbering(n), ...more, style: wordStyleOf(n, o.layout?.styles), ...(al(n) ? { alignment: al(n) } : {}), ...indentOf(n), ...boxDocx(D, n), ...flowDocx(n.type!, flowAttrsOf(n)), children: wrapRef(D, n, words(textOf(n), { font: undefined, size: undefined }) as never) as never });
  type Block = InstanceType<typeof Paragraph> | InstanceType<typeof D.Table>;
  const sectionRoom = (turned: string | null) => (pages ? Math.round(((turned ?? o.layout!.orientation) === 'landscape' ? Math.max(pages.w, pages.h) : Math.min(pages.w, pages.h)) - pages.m.left - pages.m.right) : 604);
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
  // Where a paragraph stands: in a list (its first paragraph has the bullet or number), a quote, a cell or a tick list.
  // A heading row keeps with the row after it, so a table never starts with its headings alone.
  type At = { list?: { ref: string; level: number; first: boolean }; indent?: number; quote?: boolean; lead?: Run[]; cell?: { look: Record<string, unknown>; color?: string; bold: boolean; align?: unknown; keep: boolean }; room: number; boxed?: boolean };
  const HEADS: Record<number, [size: number, before: number, after: number]> = { 1: [2, 1.1, 0.35], 2: [1.5, 1, 0.3], 3: [1.2, 0.9, 0.3] }; // as the page draws them (.pg-text)
  const headStyle = (l: number) => { const st = o.layout?.styles?.[('h' + l) as 'h1'], pt = Number(st?.pt) || o.size * HEADS[l][0]; return { pt, run: { font: st?.family || o.font, size: Math.round(pt * 2), bold: st?.bold ?? true, color: st?.color && hex(st.color) ? hex(st.color).slice(1) : 'auto' }, paragraph: { spacing: { before: Math.round(pt * HEADS[l][1] * 20), after: Math.round(pt * HEADS[l][2] * 20) } } }; };
  // Everything a paragraph is written with, in one place, from its own settings and where it stands.
  const paraOpts = (n: JSONContent, at: At): Record<string, unknown> => {
    const a = n.attrs ?? {}, level = n.type === 'heading' ? Math.min(3, Math.max(1, Number(a.level ?? 2))) : 0, given = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 20) : undefined);
    const base = at.cell ? { after: 0, line: o.layout ? line : 260 } : level ? (o.layout ? { ...headStyle(level).paragraph.spacing, line } : { before: 240, after: 120 }) : { after: 160, line };
    const before = given(a.spaceBefore), after = given(a.spaceAfter), lines = Number(a.lineHeight), left = at.list ? 720 * (at.list.level + 1) : at.indent ?? 0, indent = indentOf(n).indent;
    return {
      ...(level ? { heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3 } : at.quote ? { style: 'IntenseQuote' } : {}),
      spacing: { ...base, ...(before !== undefined ? { before } : {}), ...(after !== undefined ? { after } : {}), ...(lines > 0 ? { line: Math.round(lines * 240) } : {}) },
      alignment: al(n) ?? at.cell?.align, ...flowDocx(level ? 'heading' : 'paragraph', level ? a : flowAttrsOf(n)), ...(at.cell?.keep ? { keepNext: true } : {}), ...(tabStops.length && !at.cell && !level ? { tabStops } : {}),
      ...(at.list?.first ? { numbering: { reference: at.list.ref, level: at.list.level } } : left ? { indent: { left: left + (indent?.left ?? 0), ...(at.lead ? { hanging: 360 } : {}) } } : at.quote ? { indent: { left: 720 + (indent?.left ?? 0) } } : indent ? { indent } : {}),
      ...(level ? headNumbering(n) : {}), ...boxDocx(D, n, !at.cell && !at.list && !left && !at.quote), // word/text
    };
  };
  const lists: { reference: string; levels: object[] }[] = [];
  const listRef = (n: JSONContent, level: number) => {
    const reference = 'list' + lists.length, kind = String(n.attrs?.listType ?? '1');
    const L = D.LevelFormat, format = n.type === 'bulletList' ? L.BULLET : { a: L.LOWER_LETTER, A: L.UPPER_LETTER, i: L.LOWER_ROMAN, I: L.UPPER_ROMAN }[kind] ?? L.DECIMAL;
    lists.push({ reference, levels: Array.from({ length: level + 1 }, (_, i) => ({ level: i, format, text: n.type === 'bulletList' ? ['•', '◦', '▪'][Math.min(2, i)] : `%${i + 1}.`, start: Math.max(0, Number(n.attrs?.start ?? 1) || 1), alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } } })) });
    return reference;
  };
  // What `nodes` come to, on their own: for a cell, or a box.
  const inside = async (nodes: JSONContent[] | undefined, at: At) => { const kept = out; out = []; try { for (const c of nodes ?? []) await walk(c, at); return out; } finally { out = kept; } };
  const plainBox = (n: JSONContent) => { const a = n.attrs ?? {}; return (a.style ?? 'box') === 'box' && !a.label && !a.meta && (a.numbering ?? 'none') === 'none' && (a.width ?? 'full') === 'full' && !JSON.stringify(n.content ?? []).includes('"footnote"'); };
  const walk = async (n: JSONContent, at: At): Promise<void> => {
    if (n.type === 'textBox' && !at.boxed && plainBox(n)) {
      // A box of words is a text box in Word, as tall as it is on paper.
      const pic = worksheetNodes.has(n) ? await import('./paperImage').then(({ paperPng }) => paperPng(worksheetNodes.get(n)!, o.font, at.room)).catch(() => null) : null;
      const i = finish.boxes.push({ w: at.room, h: Math.max(40, Math.round(pic?.h ?? 30 + plainText(n).length / 3)), fill: (BOX_TONES.find((t) => t.key === n.attrs?.tone)?.bg ?? '#f4f4f3').slice(1).toUpperCase() }) - 1;
      out.push(new Paragraph(boxMark(i)), ...(await inside(n.content, { room: at.room - 32, boxed: true })), new Paragraph(boxMark(i, true)));
      return;
    }
    if (worksheetNodes.has(n)) {
      // Its printed look as a picture, so nothing is lost in Word; the words alone if that fails.
      const { paperPng } = await import('./paperImage');
      const m = o.layout ? pageMetrics(o.layout) : null;
      const width = at.cell || at.boxed ? at.room : m ? Math.round(Math.min(m.w, m.h) - m.m.left - m.m.right) : 600;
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
        for (const c of n.content ?? []) await walk(c, at);
        return;
      case 'paragraph':
        if (!at.cell && wordStyleOf(n, o.layout?.styles)) { out.push(inStyle(n, at.list?.first ? { numbering: { reference: at.list.ref, level: at.list.level } } : {})); return; } // word/text
        out.push(new Paragraph({ ...paraOpts(n, at), children: wrapRef(D, n, at.cell ? words([...(at.lead ?? []), ...textOf(n)].map((r) => ({ ...r, ...(at.cell!.bold ? { bold: true } : {}), ...(at.cell!.color && !r.color ? { color: at.cell!.color } : {}) })), at.cell.look) : words([...(at.lead ?? []), ...textOf(n)]) as never) as never }));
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
        for (const child of n.content ?? []) await walk(child, { room: Math.max(200, Math.round((sectionRoom(orient) - 24 * (columns - 1)) / columns)) });
        finishSection();
        orient = null;
        ids = before;
        columns = o.layout?.columns ?? 1;
        newPage = false;
        return; }
      case 'placedBox':
        boxes.push(n);
        return;
      case 'toc':
        out.push(...listDocx(D, n, { font: o.font, size: sz, room: Math.round((o.layout ? pageMetrics(o.layout).w - pageMetrics(o.layout).m.left - pageMetrics(o.layout).m.right : 604) * 15) })); // word/text
        return;
      case 'heading': {
        if (wordStyleOf(n, o.layout?.styles)) { out.push(inStyle(n)); return; } // word/text
        const l = Math.min(3, Math.max(1, Number(n.attrs?.level ?? 2)));
        // With pages of its own a document's headings look as they do there (its styles); without, as they always have.
        out.push(new Paragraph({ ...paraOpts(n, at), children: wrapRef(D, n, (o.layout ? words(textOf(n), { font: undefined, size: undefined }) : words(textOf(n).map((r) => ({ ...r, bold: true, italics: l === 3 || r.italics })), { size: sz + (l === 1 ? 6 : l === 2 ? 3 : 1), color: '000000' })) as never) as never }));
        return;
      }
      case 'bulletList':
      case 'orderedList': {
        const level = Math.min(8, at.list ? at.list.level + 1 : 0), ref = wordList(n) ? '' : listRef(n, level); // word/text: a list with numbers or bullets of its own
        for (const li of n.content ?? []) {
          const kids = li.content ?? [];
          if (!['paragraph', 'heading'].includes(kids[0]?.type ?? '') || worksheetNodes.has(kids[0])) out.push(new Paragraph({ ...paraOpts({ type: 'paragraph' }, { ...at, list: { ref: numberingOf(li)?.reference ?? ref, level, first: true } }), children: [] }));
          const mine = numberingOf(li); // word/text
          for (const [i, c] of kids.entries()) await walk(c, { ...at, indent: undefined, lead: undefined, list: { ref: mine?.reference ?? ref, level: mine?.level ?? level, first: !i } });
        }
        return;
      }
      case 'blockquote':
        for (const c of n.content ?? []) await walk(c, { ...at, quote: true });
        return;
      case 'taskList': {
        const left = (at.list ? 720 * (at.list.level + 1) : at.indent ?? 0) + 360;
        for (const li of n.content ?? []) for (const [i, c] of (li.content ?? []).entries()) await walk(c, { ...at, list: undefined, indent: left, lead: i ? undefined : [{ text: li.attrs?.checked ? '☑ ' : '☐ ' }] });
        return; }
      case 'horizontalRule':
        out.push(new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '999999', space: 1 } }, children: [] }));
        return;
      case 'table': {
        // Heading rows repeat at the top of each page (Table → Repeat heading rows); no row splits across two pages.
        const t = paperTable(n), b = { style: BorderStyle.SINGLE, size: 4, color: '777777' }, cells = new Map<ResolvedCell, Block[]>(), full = t.fit === 'fixed' ? Math.min(t.width!, at.room) : at.room;
        for (const [ri, r] of t.rows.entries()) for (const c of r.cells) {
          const w = cellWords(c, COLLAB_ACCENT), wide = t.cols ? (t.cols.slice(c.c, c.c + c.cs).reduce((x, y) => x + y, 0) / 100) * full : full / Math.max(1, r.cells.length);
          const kids = await inside((c.source as JSONContent).content, { boxed: at.boxed, room: Math.max(40, Math.round(wide - 16)), cell: { look: o.layout ? {} : { size: sz - 2 }, color: w.color, bold: c.head || w.bold, align: w.align, keep: ri < t.heads } });
          // Word wants a paragraph last in a cell.
          if (!kids.length || kids[kids.length - 1] instanceof D.Table) kids.push(new Paragraph({ children: [] }));
          cells.set(c, kids);
        }
        // Columns nobody has set are equal, and said so in the file: programs guess otherwise.
        const across = Math.max(1, ...t.rows.flatMap((r) => r.cells.map((c) => c.c + c.cs)));
        out.push(docxTable(D, t.cols ? t : { ...t, cols: Array.from({ length: across }, () => 100 / across) }, {
          accent: COLLAB_ACCENT, room: at.room, headFill: 'F0F0F0', margins: { top: 60, bottom: 60, left: 100, right: 100 },
          borders: { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b },
          children: (c) => cells.get(c)!,
        }), new Paragraph({ style: 'AfterTable', spacing: { after: at.cell ? 0 : 120 }, ...(o.layout?.lineNumbers ? { suppressLineNumbers: true } : {}), children: [] }));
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
        for (const c of n.content ?? []) await walk(c, at);
    }
  };
  await walk(json, { room: Math.max(200, Math.round((pageRoom - 24 * (columns - 1)) / columns)) });
  if (boxes.length) out.push(para(takeBoxes()));
  if (showKey(json, o)) {
    out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, pageBreakBefore: true, spacing: { after: 200 }, children: [new TextRun({ text: 'Answer key', bold: true, font: o.font, size: sz + 3, color: '000000' })] }));
    for (const r of keyRowsFor(json)) out.push(new Paragraph({ spacing: { after: 100, line }, indent: { left: 900, hanging: 900 }, children: [new TextRun({ text: r.n + '\t', bold: true, font: o.font, size: sz, color: '66615B' }), new TextRun({ text: r.text, font: o.font, size: sz })] }));
  }
  if (o.wordCount) out.push(new Paragraph({ spacing: { before: 360 }, children: [new TextRun({ text: `Word count: ${wordCount(json)} (without the reference list)`, font: o.font, size: sz - 2, color: '555555' })] }));
  finishSection();
  const metrics = o.layout ? pageMetrics(o.layout) : null;
  const paper = o.layout ? await runPaper(o.layout, { title, author: o.author, space: o.space, logo: brand }) : null;
  const parts = sectionParts.length ? sectionParts : [{ children: [], columns: 1, newPage: true, ids: NO_IDS }];
  const heads = await wordRunning(D, paper, o, brand, parts);
  const numbers = paper && isNumbered(paper.running) ? { formatType: { n: D.NumberFormat.DECIMAL, a: D.NumberFormat.LOWER_LETTER, A: D.NumberFormat.UPPER_LETTER, i: D.NumberFormat.LOWER_ROMAN, I: D.NumberFormat.UPPER_ROMAN }[paper.layout.numberFormat ?? 'n'] } : null;
  const body = o.layout?.styles?.p;
  const extras = extrasDocx(D, o.layout), ours = wordNumbering(D).numbering?.config ?? []; // word/page extras: a border, line numbers, hyphens, the language
  const doc = new Document({ ...extras.settings,
    title: title || 'Document', ...(o.author ? { creator: o.author } : {}), ...(o.layout?.evenDifferent ? { evenAndOddHeaderAndFooters: true } : {}),
    ...(footnotes.length ? { footnotes: Object.fromEntries(footnotes.map((text, i) => [i + 1, { children: text.split('\n').map((t) => new Paragraph({ children: [new TextRun({ text: t, font: o.font, size: sz - 4 })] })) }])) } : {}),
    ...(o.layout?.pageColour && /^#[0-9a-f]{6}$/i.test(o.layout.pageColour) ? { background: { color: o.layout.pageColour.slice(1).toUpperCase() } } : {}),
    ...(lists.length + ours.length ? { numbering: { config: [...lists, ...ours] as never } } : {}),
    styles: {
      default: { document: { run: { font: body?.family || o.font, size: Math.round((Number(body?.pt) || o.size) * 2), ...(body?.color && hex(body.color) ? { color: hex(body.color).slice(1) } : {}), ...(body?.bold ? { bold: true } : {}), ...extras.run }, ...(o.layout ? { paragraph: { spacing: { after: 160, line } } } : {}) }, ...(o.layout ? { heading1: headStyle(1), heading2: headStyle(2), heading3: headStyle(3) } : {}) },
      paragraphStyles: [...wordStyles(D, o, o.layout, hex), { id: 'IntenseQuote', name: 'Intense Quote', basedOn: 'Normal', next: 'Normal', quickFormat: true, paragraph: { indent: { left: 720 } } }, { id: 'AfterTable', name: 'After table', basedOn: 'Normal' }, { id: 'TOCHeading', name: 'TOC Heading', basedOn: 'Normal', next: 'Normal' }, ...[1, 2, 3].map((i) => ({ id: 'TOC' + i, name: 'toc ' + i, basedOn: 'Normal', next: 'Normal' }))],
    },
    sections: parts.map((part, i) => ({ properties: { ...extras.section, type: part.newPage ? D.SectionType.NEXT_PAGE : D.SectionType.CONTINUOUS, column: { count: part.columns, space: 360 }, page: { ...extras.page, ...(metrics ? { size: { width: Math.round(Math.min(metrics.w, metrics.h) * 15), height: Math.round(Math.max(metrics.w, metrics.h) * 15), orientation: (part.orient ?? o.layout!.orientation) === 'landscape' ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT } } : {}), margin: { top: metrics ? Math.round(metrics.m.top * 15) : 1440, bottom: metrics ? Math.round(metrics.m.bottom * 15) : 1440, left: metrics ? Math.round(metrics.m.left * 15) : 1440, right: metrics ? Math.round(metrics.m.right * 15) : 1440, ...(o.layout ? { header: Math.round(headerDistance(o.layout) * 15), footer: Math.round(footerDistance(o.layout) * 15) } : {}) }, ...(numbers ? { pageNumbers: { ...numbers, ...(i === 0 ? { start: startOf(paper!.layout) } : {}) } } : {}) }, ...(i === 0 && o.layout?.firstDifferent ? { titlePage: true } : {}) }, ...heads[i], children: part.children })),
  });
  const said = (m: Thread | NonNullable<Thread['r']>[string]) => ({ name: m.name || 'Someone', text: m.text ?? '', at: m.at || Date.now() });
  finish.comments = word.threads.map((id): Commented => { const t = o.review!.threads[id]; return { ...said(t), replies: Object.values(t.r ?? {}).sort((x, y) => x.at - y.at).map(said) }; });
  return finishWord(await Packer.toBlob(doc), finish);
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
  const look = (r: Run) => { const { text: _t, field: _f, image: _i, footnote: _n, endnote: _e, picture: _p, link: _l, change: _c, comments: _m, node: _o, ...rest } = r; void [_o, _t, _f, _i, _n, _e, _p, _l, _c, _m]; return { ...rest, font: r.font ?? o.font, size: r.size ?? o.size * 2 }; };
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

/** Each block of a text as it prints, one by one: a note in a class notebook (src/notebook/printHtml.ts). */
export async function blockPieces(json: JSONContent, space: string): Promise<string[]> {
  await prepareDocumentPrint(json, space);
  numberAll(json, EXPORT_DEFAULT.style);
  return (json.content ?? []).map((n) => { const html = blockHtml(n, EXPORT_DEFAULT, json); return n.type === 'heading' ? html.replace(/^<h(\d)|h(\d)>$/g, (_m, a, b) => (a ? `<h${a - 1}` : `h${b - 1}>`)) : html; });
}

// The document as a page of HTML, for the PDF in a folder download.
export const docBodyHtml = (json: JSONContent, title: string, o: ExportOpts = EXPORT_DEFAULT) => {
  o = layoutOptions(o);
  numberAll(json, o.style, o.layout);
  const style = `font-family:${cssString(o.font)}${o.layout ? ', Georgia, serif' : ''};font-size:${o.size}pt;line-height:${o.spacing};column-count:${o.layout?.columns ?? 1};column-gap:18pt`;
  return `<style>${JSON.stringify(json).includes('"equation"') ? equationCss() : ''}${thingsCss()}${o.layout?.hyphenate ? hyphenCss('.doc-export') : ''}${o.layout ? pageTextCss('.pdfx .doc-export') : ''}${paperCss('.pdfx')}${stylesCss(o.layout?.styles, '.pdfx .doc-export', (c) => textColor(c) ?? c, { paragraphs: !o.layout })}${paperPieceCss()}.doc-worksheet .blank{display:inline-block;border-bottom:1px solid #333;min-width:3em;height:1em}.doc-worksheet .qn{margin-right:.5em}.doc-worksheet .stack{display:flex;gap:1em;flex-wrap:wrap}.doc-worksheet .line{display:block;height:1.5em;border-bottom:1px solid #777}.doc-page-break{height:0!important;min-height:0}.doc-page-break span{display:none}:where(.pdfx .doc-export) th{color:#66615b}</style><div class="doc-export" style="${style.replace(/"/g, '&quot;')}">${o.title ? `<h1 class="doc-title">${esc(title || 'Document')}</h1>` : ''}${blockHtml(json, o, json)}${endsHtml()}${keyHtml(json, o)}${notesHtml(json)}</div>`;
};
