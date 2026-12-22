import type { HubActivity, HubCollection } from './catalog';
import { coverMarkup } from '../components/Covers';
import { lessonStyleOf } from '../lib/lessonStyle';
import { publishedTasks } from './resourceTasks';
import { flattenWithSections, type Density, type Paper } from '../lib/worksheet';
import { worksheetHtml } from '../lib/worksheetHtml';
import { worksheetPdf } from '../lib/pdfMake';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { openPdf } from '../pdf/pdfData';
import { drawTextLayer, pdfPageWords } from '../lib/pdfText';
import type { JSONContent } from '@tiptap/react';

type Options = { activity: HubActivity; collection?: HubCollection; learnerIds: string[]; teacherIds: string[]; copies: number; paper: 'a4' | 'letter'; colour: 'colour' | 'mono' };
const textOf = (node: JSONContent): string => node.text ?? (node.content ?? []).map(child => textOf(child) + (['paragraph', 'heading', 'listItem', 'tableRow'].includes(child.type ?? '') ? '\n' : '')).join('');

/** The worksheet's rows and print options, as Print in Classes makes them. */
async function sheetParts({ activity, collection, keyIds, paper, colour, density = 'cozy' }: { activity: HubActivity; collection?: HubCollection; keyIds: string[]; paper: 'a4' | 'letter'; colour: 'colour' | 'mono'; density?: Density }) {
  const tasks = publishedTasks(activity, new Set(keyIds)).filter(task => !task.hidden);
  const style = lessonStyleOf(activity);
  const rows = flattenWithSections(tasks, new Set(tasks.map((_, index) => index)), style);
  const accent = collection?.paperAccent || collection?.accent || '#a06b50';
  const [media, sounds] = await Promise.all([
    sheetPictures('', rows),
    sheetSounds('', rows, accent),
  ]);
  const size = (paper === 'a4' ? 'A4' : 'Letter') as Paper;
  const defaultCover = await coverMarkup('preset:waves', '');
  const base = {
    lessonStyle: style, header: true, mono: colour === 'mono', key: false, notes: false, qr: false,
    paper: size, columns: 1 as const, density, size: 'standard' as const, clear: false, exam: false, marks: false,
    accent, collectionName: collection?.title, cover: collection?.headerImage ? `<img src="${collection.headerImage.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)}" alt="">` : defaultCover, className: 'Resource Hub', level: activity.level, origin: location.origin, media, sounds,
  };
  return { rows, base, size };
}

/** The learner pages of a Hub activity as printed worksheet HTML (Cozy or Dense), or null when it has no learner task. */
export async function learnerSheetHtml(activity: HubActivity, collection: HubCollection | undefined, density: Density = 'cozy'): Promise<string | null> {
  const learnerIds = (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => section.id);
  if (!learnerIds.length) return null;
  const { rows, base } = await sheetParts({ activity, collection, keyIds: learnerIds, paper: 'a4', colour: 'colour', density });
  return rows.length ? worksheetHtml(activity.title, rows, base) : null;
}

/** A Resource Hub lesson uses the same worksheet renderer and PDF capture as Print in Classes. */
export async function makeResourceLessonPdf({ activity, collection, learnerIds, teacherIds, copies, paper, colour }: Options): Promise<Uint8Array> {
  if (!learnerIds.length && !teacherIds.length) throw new Error('Choose at least one section.');
  if (!Number.isInteger(copies) || copies < 1 || copies > 30) throw new Error('Choose 1–30 learner copies.');
  // Teacher pages on their own still need the learner tasks for the answer key.
  const learnerOnly = learnerIds.length > 0;
  const keyIds = learnerOnly ? learnerIds : (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => section.id);
  const { rows, base, size } = await sheetParts({ activity, collection, keyIds, paper, colour });
  const learner = learnerOnly && rows.length ? await worksheetPdf(worksheetHtml(activity.title, rows, base), size) : null;
  if (learner && copies === 1 && !teacherIds.length) return learner;

  // Keep copies and the optional teacher key as separate sheets, in the same order as Classes.
  const authoredNotes = (activity.editorSections ?? []).filter(section => section.audience === 'teacher' && teacherIds.includes(section.id)).map(section => {
    const manual = { ...section.content, content: (section.content.content ?? []).filter(node => node.attrs?.hubGeneratedAnswer !== true) };
    const body = [section.instructions.trim(), textOf(manual).trim()].filter(Boolean).join('\n');
    return body ? [section.title, body].filter(Boolean).join('\n') : '';
  }).filter(Boolean).join('\n\n');
  let notesPlaced = false;
  const teacherRows: typeof rows = rows.map(row => {
    if (row.kind !== 'task') return row;
    const notes = !notesPlaced ? [row.task.notes, authoredNotes].filter(Boolean).join('\n\n') : row.task.notes;
    notesPlaced = true;
    return { ...row, task: { ...row.task, notes } };
  });
  // Teacher guidance with no learner task still prints.
  if (!notesPlaced && authoredNotes) teacherRows.push({ kind: 'task', task: { title: 'Teacher notes', blocks: [], answers: [], marks: 0, notes: authoredNotes } });
  const teacherHtml = teacherIds.length ? worksheetHtml(activity.title, teacherRows, { ...base, key: true, notes: true }) : '';
  const keyMarkup = teacherHtml.match(/<template id="u-key">([\s\S]*?)<\/template>/)?.[1] ?? '';
  const teacherOnly = keyMarkup.trim() ? teacherHtml
    .replace(/<template id="u-main">[\s\S]*?<\/template>/, '<template id="u-main"></template>')
    .replace(/<template id="cards">[\s\S]*?<\/template>/, '<template id="cards"></template>')
    .replace(/<template id="activity-pages">[\s\S]*?<\/template>/, '<template id="activity-pages"></template>') : '';
  const teacher = teacherOnly ? await worksheetPdf(teacherOnly, size) : null;
  if (!learner && !teacher) throw new Error('These sections have nothing to print yet.');
  if (!learner) return teacher!;
  if (copies === 1 && !teacher) return learner;
  const { jsPDF } = await import('jspdf');
  const out = new jsPDF({ unit: 'mm', format: size.toLowerCase(), compress: true });
  const addPages = async (bytes: Uint8Array, repetitions: number, first: boolean) => {
    const document = await openPdf(bytes);
    try {
      for (let copy = 0; copy < repetitions; copy++) for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('The printable page could not be drawn.');
        await page.render({ canvasContext: context, viewport } as Parameters<typeof page.render>[0]).promise;
        if (!first) out.addPage();
        first = false;
        out.addImage(canvas.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, out.internal.pageSize.getWidth(), out.internal.pageSize.getHeight());
        // The page's words, kept as hidden text over its picture so the PDF stays searchable.
        drawTextLayer(out, await pdfPageWords(page, viewport), { ml: 0, mt: 0, k: out.internal.pageSize.getWidth() / canvas.width, from: 0, unitPt: 72 / 25.4 });
      }
    } finally { await document.destroy(); }
    return first;
  };
  let first = await addPages(learner, copies, true);
  if (teacher) first = await addPages(teacher, 1, first);
  return new Uint8Array(out.output('arraybuffer'));
}
