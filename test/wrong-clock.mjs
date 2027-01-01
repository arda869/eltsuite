// A learner whose device has the wrong clock (three hours ahead, or fifty minutes behind) has the same exam time,
// lesson, timer and messages as everybody else: the server's clock counts, not the device's.
// Run against the test server: BASE_URL.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { demoReady } from './demo-ready.mjs';
const B = process.env.BASE_URL || 'http://127.0.0.1:5199', MIN = 60_000;
const b = await chromium.launch(), ctx = await b.newContext();
let bad = 0;
const step = async (name, f) => { try { await f(); console.log('✓', name); } catch (e) { bad++; console.log('✗', name, '\n   ', e.message.split('\n').slice(0, 6).join('\n    ')); } };
try {
  const t = await ctx.newPage(), demo = await demoReady(t, B + '/dev.html?seed&as=teacher');
  t.setDefaultTimeout(15000);
  // An exam of an hour, a lesson being taught, its timer and a message sent now.
  const exam = await t.evaluate(async ([c, itemId]) => {
    const { addItem } = await import('/src/lib/classes.ts'), { addTask } = await import('/src/lib/tasks.ts'), { setLive } = await import('/src/lib/live.ts'), { postAnnouncement } = await import('/src/lib/announce.ts');
    const { updateDoc, doc } = await import('/test/mock/firestore.ts');
    const id = await addItem(c, null, 'Clock exam', 90, 'exam');
    await updateDoc(doc({}, `classes/${c}/items/${id}`), { type: 'exam', exam: { minutes: 60 }, hidden: false }); // the teacher has shown it
    await addTask(c, id, 0, 'Part one', { title: 'Part one', instructions: 'Write the word.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'She ' }, { type: 'gap', attrs: { id: 'g1', answers: ['went'] } }, { type: 'text', text: ' home.' }] }] } });
    await setLive(c, { teaching: true, itemId, taskId: '', teacherName: 'Teacher', timer: { endsAt: Date.now() + 5 * 60_000, total: 300 } });
    await postAnnouncement(c, { text: 'Bring your books on Friday.', to: 'all', chime: false });
    await postAnnouncement(c, { text: 'The results are in.', to: 'all', chime: false, sendAt: Date.now() + 60 * 60_000 });
    return id;
  }, [demo.classId, demo.itemId]);
  const run = (uid) => t.evaluate(([id, uid]) => JSON.parse(localStorage.mockfs)[Object.keys(JSON.parse(localStorage.mockfs)).find((k) => k.endsWith(`/examRuns/i_${id}_${uid}`))], [exam, uid]);

  for (const [name, off, says] of [['Mia', 180 * MIN, 'three hours ahead'], ['Leo', -50 * MIN, 'fifty minutes behind']]) {
    const p = await ctx.newPage(); p.setDefaultTimeout(15000);
    await p.addInitScript((off) => {
      sessionStorage.setItem('mockServerSkew', String(-off));
      const Real = Date;
      window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + off); } static now() { return Real.now() + off; } };
    }, off);
    await p.goto(`${B}/dev.html?as=${name}`); await p.waitForFunction(() => window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    const uid = await p.evaluate(() => sessionStorage.getItem('mockuid'));
    await step(`${says}: the lesson is live and the message is there`, async () => {
      await p.goto(B + '/');
      await p.getByText('Bring your books on Friday.').first().waitFor();
      assert.equal(await p.getByText('The results are in.').count(), 0, 'a message for later is shown already');
      await p.locator('.live-card .live-dot').first().waitFor();
    });
    await step(`${says}: the lesson’s timer has the same time left`, async () => {
      await p.goto(`${B}/learn/${demo.itemId}`);
      const text = await p.locator('.timer-card').first().getAttribute('aria-label');
      assert.match(text, /^[34] minutes/, text);
    });
    await step(`${says}: the exam has its whole hour, and isn’t handed in`, async () => {
      await p.goto(`${B}/learn/${exam}`);
      await p.getByRole('button', { name: 'Start the exam' }).click();
      await p.locator('.exam-clock').waitFor();
      await p.waitForTimeout(3500);
      assert.match(await p.locator('.exam-clock').innerText(), /59:\d\d/);
      await p.locator('.task-frame input').first().fill('went');
      await p.reload(); await p.locator('.exam-clock').waitFor(); await p.waitForTimeout(3500);
      assert.match(await p.locator('.exam-clock').innerText(), /59:\d\d/);
      assert.equal(await p.locator('.task-frame input').first().inputValue(), 'went');
      assert.ok(!(await run(uid)).submittedMs, 'the exam was handed in');
    });
    await step(`${says}: when the server’s hour is over it is handed in by itself`, async () => {
      await t.evaluate((id) => { const fs = JSON.parse(localStorage.mockfs); for (const k in fs) if (k.includes('/examRuns/i_' + id) && !fs[k].submittedMs) fs[k].startMs = Date.now() - 60 * 60_000 + 6000; localStorage.mockfs = JSON.stringify(fs); }, exam);
      await p.reload();
      await p.getByText('Your time is up, so we handed in your exam.').waitFor(); await p.getByRole('heading', { level: 1, name: /^Your exam is handed in, / }).waitFor(); await p.getByRole('button', { name: 'Look at the tasks again' }).click();
      await p.getByText(/^Handed in\./).waitFor();
      const r = await run(uid); assert.ok(r.submittedMs >= r.startMs + 60 * MIN && r.submittedMs < r.startMs + 61 * MIN, JSON.stringify(r));
    });
    await p.close();
  }
} finally { await b.close(); }
console.log(bad ? `${bad} steps failed.` : 'A wrong clock changes nothing.'); process.exitCode = bad ? 1 : 0;
