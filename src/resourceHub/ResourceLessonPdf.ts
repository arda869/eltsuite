import { versionLetter } from '../lib/identity';
import type { HubActivity, HubCollection } from './catalog';
import { coverMarkup } from '../components/Covers';
import { lessonStyleOf } from '../lib/lessonStyle';
import { learnersIn, publishedTasks, teacherSectionNotes } from './resourceTasks';
import { generatedAnswerLinesForSection } from './hubAnswerKey';
import { mediumOf } from './hubFactsCore';
import { hasAnswers } from '../lib/teacherNotes';
import { flattenWithSections, type Density, type Paper, type TeacherGuide } from '../lib/worksheet';
import { sheetAccent } from '../lib/collectionHeader';
import { allVersionsAndNotesHtml, allVersionsHtml, worksheetHtml } from '../lib/worksheetHtml';
import { worksheetPdf } from '../lib/pdfMake';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { openPdf } from '../pdf/pdfData';
import { drawTextLayer, pdfPageWords } from '../lib/pdfText';

type Options = { activity: HubActivity; collection?: HubCollection; learnerIds: string[]; teacherIds: string[]; copies: number; paper: 'a4' | 'letter'; colour: 'colour' | 'mono'; density?: Density };

/** What the styles of an activity's printed pages depend on. */
export const hubSheetLook = (activity: HubActivity, collection: HubCollection | undefined, density: Density = 'cozy', paper: 'a4' | 'letter' = 'a4') => ({
  lessonStyle: lessonStyleOf(activity), header: true, key: false, notes: false, qr: false, paper: (paper === 'a4' ? 'A4' : 'Letter') as Paper,
  columns: 1 as const, density, size: 'standard' as const, clear: false, exam: false, marks: false, accent: sheetAccent(collection, activity.level),
});

/** The worksheet's rows and print options, as Print in Classes makes them. */
async function sheetParts({ activity, collection, keyIds, paper, colour, density = 'cozy' }: { activity: HubActivity; collection?: HubCollection; keyIds: string[]; paper: 'a4' | 'letter'; colour: 'colour' | 'mono'; density?: Density }) {
  const tasks = publishedTasks(activity, new Set(keyIds)).filter(task => !task.hidden);
  const style = lessonStyleOf(activity);
  const rows = flattenWithSections(tasks, new Set(tasks.map((_, index) => index)), style);
  const look = hubSheetLook(activity, collection, density, paper);
  const [media, sounds] = await Promise.all([
    sheetPictures('', rows),
    sheetSounds('', rows, look.accent),
  ]);
  const defaultCover = await coverMarkup('preset:waves', '');
  const base = {
    ...look, mono: colour === 'mono',
    collectionName: collection?.title, cover: collection?.headerImage ? `<img src="${collection.headerImage.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)}" alt="">` : defaultCover, className: 'Resource Hub', fromHub: true, level: activity.level, origin: location.origin, media, sounds,
  };
  return { rows, base, size: look.paper };
}

type Rows = Awaited<ReturnType<typeof sheetParts>>['rows'];
/** The learners' sheets. When tasks come in versions (A and B), each learner has a whole sheet of their own with their
 * letter in its heading, so partners never see each other's side. */
const sheetsOf = (activity: HubActivity, rows: Rows) => learnersIn(activity)
  .map(learner => ({ letter: versionLetter(learner) || learner, own: rows.some(row => row.kind === 'task' && row.task.variant === learner), items: rows.filter(row => row.kind !== 'task' || !row.task.family || !row.task.variant || row.task.variant === learner) }))
  // A learner none of whose own tasks were chosen has no sheet.
  .filter(sheet => sheet.own);
type Base = Awaited<ReturnType<typeof sheetParts>>['base'] & { ownBrand?: boolean };
const learnerPages = (activity: HubActivity, rows: Rows, look: Base) => {
  const sheets = sheetsOf(activity, rows);
  return sheets.length ? allVersionsHtml(activity.title, sheets, look) : worksheetHtml(activity.title, rows, look);
};

/** The learner pages of a Hub activity as printed worksheet HTML (Cozy or Dense; for `everyone` without the organisation’s own logo and colour), or null when it has no learner task. */
export async function learnerSheetHtml(activity: HubActivity, collection: HubCollection | undefined, density: Density = 'cozy', everyone = false): Promise<string | null> {
  const learnerIds = (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => section.id);
  if (!learnerIds.length) return null;
  const { rows, base } = await sheetParts({ activity, collection, keyIds: learnerIds, paper: 'a4', colour: 'colour', density });
  return rows.length ? learnerPages(activity, rows, everyone ? { ...base, ownBrand: false } : base) : null;
}

const PREPARE: Record<string, string> = { 'No prep': 'Nothing to prepare.', 'Print and cut': 'Print the pages and cut out the cards.', Print: 'Print the pages.' };
/** What the activity says about itself, for the top of its teacher's notes. */
function guideOf(activity: HubActivity): TeacherGuide {
  const facts: [string, string][] = [['Level', activity.level], ['Time', activity.minutes > 0 ? `${activity.minutes} minutes` : ''], ['Who', activity.interaction], ['Use it on', mediumOf(activity)]];
  return {
    about: activity.description || '', facts: facts.filter(([, value]) => value),
    aim: activity.aim || activity.summary || '', language: activity.focus || '', prepare: PREPARE[activity.prep] ?? '', leadIn: activity.leadIn || '',
  };
}
const GENERIC = /^(?:teacher(?:’|')?s?(?:’|')? ?(?:notes|guide)|notes|teaching notes)$/i;

/** The teacher's pages of a Hub activity: the page the Preview window shows and the page Download PDF
 * prints are this same document. `notes` false leaves only the answers. Null when there is nothing on them. */
export async function teacherSheetHtml(activity: HubActivity, collection: HubCollection | undefined, { notes = true, lesson = false, teacherIds, learnerIds, paper = 'a4', colour = 'colour', density = 'cozy' }: { notes?: boolean; /** With the learners' pages before them. */ lesson?: boolean; teacherIds?: string[]; learnerIds?: string[]; paper?: 'a4' | 'letter'; colour?: 'colour' | 'mono'; density?: Density } = {}): Promise<string | null> {
  const sections = activity.editorSections ?? [];
  const keyIds = learnerIds ?? sections.filter(section => section.audience === 'learner').map(section => section.id);
  const chosen = { ...activity, editorSections: sections.filter(section => section.audience === 'learner' || !teacherIds || teacherIds.includes(section.id)) };
  const { rows, base } = await sheetParts({ activity: chosen, collection, keyIds, paper, colour, density });
  const own = new Set(keyIds.map(id => id + '-notes'));
  const guide = guideOf(activity);
  const loose = chosen.editorSections.filter(section => section.audience === 'teacher' && !own.has(section.id)).flatMap(section => {
    const said = teacherSectionNotes(section);
    return said ? [{ ...said, title: GENERIC.test(section.title.trim()) ? '' : section.title.trim(), key: section.kind === 'answer-key' }] : [];
  });
  guide.intro = loose.filter(item => !item.key); guide.answers = loose.filter(item => item.key);
  const sheets = lesson ? sheetsOf(activity, rows) : [];
  const html = sheets.length ? allVersionsAndNotesHtml(activity.title, sheets, rows, { ...base, key: true, notes, guide })
    : worksheetHtml(activity.title, rows, { ...base, key: true, notes, ...(lesson ? {} : { lesson: false, sheets: [] }), guide });
  return !lesson && /<template id="u-key">\s*<\/template>/.test(html) ? null : html;
}

/** The pages chosen in the print window, as one document to look at: the learners' pages, then the teacher's. */
export async function packSheetHtml(activity: HubActivity, collection: HubCollection | undefined, { learnerIds, teacherIds, colour, density }: { learnerIds: string[]; teacherIds: string[]; colour: 'colour' | 'mono'; density: Density }): Promise<string> {
  const every = (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => section.id);
  if (teacherIds.length) return (await teacherSheetHtml(activity, collection, { teacherIds, learnerIds: learnerIds.length ? learnerIds : every, colour, density, lesson: learnerIds.length > 0 })) ?? '';
  const { rows, base } = await sheetParts({ activity, collection, keyIds: learnerIds, paper: 'a4', colour, density });
  return learnerPages(activity, rows, base);
}

/** Which teacher's pages an activity has. */
export function teacherPagesOf(activity: HubActivity): { notes: boolean; answers: boolean } {
  const sections = activity.editorSections ?? [], teacher = sections.filter(section => section.audience === 'teacher');
  return {
    notes: !!activity.leadIn || teacher.some(section => section.kind !== 'answer-key' && !!teacherSectionNotes(section)),
    answers: sections.some(section => section.audience === 'learner' && generatedAnswerLinesForSection(section).length > 0)
      || teacher.some(section => { const said = teacherSectionNotes(section); return !!said && (section.kind === 'answer-key' || hasAnswers(said)); }),
  };
}

/** A Resource Hub lesson uses the same worksheet renderer and PDF capture as Print in Classes. */
export async function makeResourceLessonPdf({ activity, collection, learnerIds, teacherIds, copies, paper, colour, density = 'cozy' }: Options): Promise<Uint8Array> {
  if (!learnerIds.length && !teacherIds.length) throw new Error('Choose at least one section.');
  if (!Number.isInteger(copies) || copies < 1 || copies > 30) throw new Error('Choose 1–30 learner copies.');
  // Teacher pages on their own still need the learner tasks for the answer key.
  const learnerOnly = learnerIds.length > 0;
  const keyIds = learnerOnly ? learnerIds : (activity.editorSections ?? []).filter(section => section.audience === 'learner').map(section => section.id);
  const { rows, base, size } = await sheetParts({ activity, collection, keyIds, paper, colour, density });
  const learner = learnerOnly && rows.length ? await worksheetPdf(learnerPages(activity, rows, base), size) : null;
  if (learner && copies === 1 && !teacherIds.length) return learner;

  // Keep copies and the optional teacher's notes as separate sheets, in the same order as Classes.
  const teacherHtml = teacherIds.length ? await teacherSheetHtml(activity, collection, { teacherIds, learnerIds: keyIds, paper, colour, density }) : null;
  const teacher = teacherHtml ? await worksheetPdf(teacherHtml, size) : null;
  if (!learner && !teacher) throw new Error('These sections have nothing to print yet.');
  if (!learner) return teacher!;
  if (copies === 1 && !teacher) return learner;
  const { jsPDF } = await import('jspdf');
  let out = null as InstanceType<typeof jsPDF> | null;
  const addPages = async (bytes: Uint8Array, repetitions: number) => {
    const document = await openPdf(bytes);
    try {
      for (let copy = 0; copy < repetitions; copy++) for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
        const page = await document.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = window.document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('We couldn’t make the printable page.');
        await page.render({ canvasContext: context, viewport } as Parameters<typeof page.render>[0]).promise;
        // Each page keeps its direction: a board stays a landscape page.
        const direction = viewport.width > viewport.height ? 'landscape' : 'portrait';
        if (out) out.addPage(size.toLowerCase(), direction);
        else out = new jsPDF({ unit: 'mm', format: size.toLowerCase(), orientation: direction, compress: true });
        out.addImage(canvas.toDataURL('image/jpeg', .9), 'JPEG', 0, 0, out.internal.pageSize.getWidth(), out.internal.pageSize.getHeight());
        // The page's words, kept as hidden text over its picture so the PDF stays searchable.
        drawTextLayer(out, await pdfPageWords(page, viewport), { ml: 0, mt: 0, k: out.internal.pageSize.getWidth() / canvas.width, from: 0, unitPt: 72 / 25.4 });
      }
    } finally { await document.destroy(); }
  };
  await addPages(learner, copies);
  if (teacher) await addPages(teacher, 1);
  return new Uint8Array(out!.output('arraybuffer'));
}
