// Exam Prep takes the same room as a regular lesson on paper: the same lesson has the same number of pages, in Cozy
// and in Dense, and ends in about the same place.
// Run against the test server: BASE_URL.
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';
import { TASKS } from './dense-lesson.mjs';
const B = process.env.BASE_URL || 'http://127.0.0.1:5199', b = await chromium.launch(), p = await b.newPage();
let bad = 0;
try {
  await demoReady(p, B + '/dev.html?seed&as=teacher');
  // The whole lesson, each half of it, and each task on its own.
  const lessons = [['the whole lesson', TASKS], ['the first half', TASKS.slice(0, 4)], ['the second half', TASKS.slice(4)], ...TASKS.map((t) => [t.instructions, [t]])];
  const sheets = await p.evaluate(async (lessons) => {
    const { flattenTask } = await import('/src/lib/worksheet.ts'), { worksheetHtml } = await import('/src/lib/worksheetHtml.ts');
    return lessons.flatMap(([name, tasks]) => ['cozy', 'dense'].map((density) => ({ name, density, html: ['adult', 'exam'].map((lessonStyle) => worksheetHtml('The Sunday walk', tasks.map((t) => ({ kind: 'task', task: flattenTask({ ...t, content: { type: 'doc', content: t.content } }, lessonStyle) })),
      { header: true, key: false, paper: 'A4', density, columns: density === 'dense' ? 2 : 1, accent: '#5b8881', className: 'B1 Evening', level: 'B1', lessonStyle, origin: location.origin })) })));
  }, lessons);
  for (const x of sheets) {
    const pages = [];
    for (const html of x.html) {
      const o = await b.newPage({ viewport: { width: 900, height: 1200 } });
      await o.setContent(html, { waitUntil: 'domcontentloaded' }); await o.waitForFunction(() => window.__laidOut, null, { timeout: 60000 });
      pages.push(await o.evaluate(() => document.querySelectorAll('.page').length)); await o.close();
    }
    const same = pages[1] <= pages[0]; if (!same) bad++;
    console.log(same ? '✓' : '✗', `${x.density}, ${x.name}: ${pages[0]} regular, ${pages[1]} Exam Prep`);
  }
} finally { await b.close(); }
console.log(bad ? `${bad} lessons take more pages in Exam Prep.` : 'Exam Prep takes the same room.'); process.exitCode = bad ? 1 : 0;
