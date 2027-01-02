import { collection, getDocs, query, where } from 'firebase/firestore';
import { downloadZip, type ArchiveItem } from './archive';
import type { ClassDoc, Item } from './classes';
import { allTeacherClasses } from './coteach';
import { withExamMarks, type ExamMarks } from './examResults';
import { db } from './firebase';
import { download } from './fileJobs';
import { CantDownload } from './uploadPlan';
import { isWork } from './itemKind';
import { classLessonFiles, sharedDocFiles, type OutFile } from './folderExport';
import { markingAgain } from './markingAgain';
import { asAnswers, FIRST_COUNTS, itemResult, nowPct, statusText } from './reports';
import { xlsxOf, type Report } from './reportFiles';
import type { SharedDoc } from './sharedDocs';
import { withSurveyWork } from './surveyWork';
import type { AnswerDoc } from './tasks';
import { tr } from './terms';
import { theme, type ThemeKey } from './themes';

// Everything a teacher has made, in one .zip, for before they delete their account or for safe keeping: their files, and
// for each class, archived ones too, its lessons as worksheets and a spreadsheet of its learners' marks.

const dirName = (s: string) => s.replace(/\//g, '-').trim() || 'Class';

/** Each learner's result in each lesson, as in Reports. Null when nobody has done anything. */
async function marksOf(c: ClassDoc, items: Item[]): Promise<Report | null> {
  // Work that is being marked again has an old score until that is done: most often a few seconds.
  for (let n = 0; n < 20 && items.some((i) => markingAgain(i)); n++) {
    await new Promise((go) => setTimeout(go, 1500));
    items = (await getDocs(collection(db, 'classes', c.id, 'items'))).docs.map((d) => ({ id: d.id, ...d.data() }) as Item);
  }
  if (items.some((i) => markingAgain(i))) throw Error('The work is still being marked again');
  const all = <T,>(name: string) => getDocs(collection(db, 'classes', c.id, name)).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
  const [learners, answers, marks, surveys] = await Promise.all([all<{ authUid: string; id: string; displayName: string }>('learners'), all<AnswerDoc>('answers'), all<ExamMarks>('examMarks'), all<Parameters<typeof withSurveyWork>[1][number]>('surveyResponses').catch(() => [])]);
  const done = withSurveyWork(withExamMarks(asAnswers(answers), marks), surveys);
  const list = items.filter((i) => isWork(i) && done.some((a) => a.itemId === i.id)).sort((a, b) => a.order - b.order);
  if (!list.length) return null;
  const rows = learners.sort((a, b) => a.displayName.localeCompare(b.displayName)).map((l) => {
    const mine = done.filter((a) => a.learnerUid === l.authUid);
    return list.map((i) => itemResult(i, mine, l.id));
  });
  return {
    title: 'Marks', context: c.name, columns: [tr('Learner'), ...list.map((i) => i.title)],
    rows: rows.map((rs, n) => [learners[n].displayName, ...rs.map((r, k) => (r.pct === null ? statusText(r, list[k]) : `${r.pct}%${r.first ? `, now ${nowPct(r)}%` : ''}${r.late ? ' late' : ''}`))]),
    note: rows.some((rs) => rs.some((r) => r.first)) ? FIRST_COUNTS : undefined,
  };
}

export const downloadMyWork = (uid: string) => download('My work.zip', async (at) => {
  at(undefined, 'Looking for your files and classes…');
  const [files, docs, classes] = await Promise.all([
    getDocs(collection(db, 'users', uid, 'archive')), getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', uid))), allTeacherClasses(uid),
  ]);
  const items = files.docs.map((d) => ({ name: 'Untitled', createdAt: 0, size: 0, tags: [], ...d.data(), folder: `My Files${d.data().folder ? '/' + d.data().folder : ''}`, id: d.id }) as unknown as ArchiveItem).filter((i) => !i.deletedAt);
  const mine = docs.docs.map((d) => ({ id: d.id, ...d.data() }) as SharedDoc).filter((d) => !d.deletedAt && !d.tidied && d.kind !== 'game');
  const made: { folder: string; name: string; data: Uint8Array }[] = [], missed: string[] = [], jobs: { folder: string; name: string; run: () => Promise<OutFile[]> }[] = [];
  for (const d of mine) jobs.push({ folder: `My Files${d.path ? '/' + d.path : ''}`, name: d.title, run: () => sharedDocFiles(d) });
  const names = new Map<string, number>();
  for (const c of classes.filter((x) => x.status !== 'deleted')) {
    // Two classes can have one name, an archived one and this year's.
    const named = dirName(c.name), n = (names.get(named) ?? 0) + 1; names.set(named, n);
    const folder = `${c.status === 'archived' ? 'Archived classes' : 'Classes'}/${named}${n > 1 ? ` (${n})` : ''}`, col = (name: string) => getDocs(collection(db, 'classes', c.id, name));
    const [lessons, topics] = await Promise.all([col('items'), col('topics')]), topic = new Map(topics.docs.map((t) => [t.id, dirName(String(t.data().name ?? 'Topic'))]));
    const list = lessons.docs.map((d) => ({ id: d.id, ...d.data() }) as Item);
    for (const i of list) if ((i.type as string) !== 'material' && i.taskCount !== 0) jobs.push({ folder: folder + (i.topicId && topic.has(i.topicId) ? '/' + topic.get(i.topicId) : ''), name: `${c.name}: ${i.title}`, run: () => classLessonFiles({ classId: c.id, itemId: i.id, title: i.title }) });
    jobs.push({ folder, name: `${c.name}: the marks`, run: async () => { const r = await marksOf(c, list); return r ? [{ name: 'Marks.xlsx', data: new Uint8Array(await xlsxOf(r, theme(c.themeColor as ThemeKey).accent)) }] : []; } });
  }
  const of = jobs.length + items.length, say = (n: number) => at(of ? n / of : undefined, `${n} of ${of} ready`);
  for (const [n, job] of jobs.entries()) {
    say(n);
    // One that can't be read doesn't keep the rest from the teacher. It is named in the download.
    try { made.push(...(await job.run()).map((f) => ({ folder: job.folder, name: f.name, data: f.data }))); } catch (e) { console.error(e); missed.push(job.name); }
  }
  if (!made.length && !items.length) throw new CantDownload(missed.length ? 'We couldn’t read your work just now. Check your connection and try again.' : 'There’s nothing to download yet. Your lessons and files go in here when you make some.');
  if (missed.length) made.push({ folder: '', name: 'Not in this download.txt', data: new TextEncoder().encode(`We couldn’t read these. Open them in ELT Suite and download them there.\n\n${missed.join('\n')}\n`) });
  await downloadZip(items, 'My work', '', (d) => say(jobs.length + d), [], made);
  if (missed.length) at(1, `${missed.length === 1 ? '1 file isn’t' : `${missed.length} files aren’t`} in it. Their names are in “Not in this download”.`);
});
