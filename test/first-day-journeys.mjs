// What a new teacher found on their first day: a fourth option that was lost, a first press that did nothing, an
// account with no name, a guide that missed a finished step, and a learner who joined at an old task.
import { typeAhead } from './typing-ahead.mjs';
const need = (ok, what) => { if (!ok) throw new Error(what); };

export const firstDayJourneys = ({ session, BASE }) => {
  const learner = async (s, name = 'Mia') => {
    const m = await s.ctx.newPage();
    await m.goto(`${BASE}/dev.html?as=${name}`);
    await m.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    return m;
  };
  const fs = (p, change, arg) => p.evaluate(([body, arg]) => { const f = JSON.parse(localStorage.mockfs); const out = new Function('f', 'arg', body)(f, arg); localStorage.mockfs = JSON.stringify(f); return out; }, [change, arg]);
  const live = (p, c) => p.evaluate((c) => JSON.parse(localStorage.mockfs)[`classes/${c}/live/state`], c);
  const end = async (p) => { await p.getByRole('button', { name: 'End the lesson', exact: true }).first().click(); await p.getByRole('dialog').getByRole('button', { name: 'End the lesson' }).click({ timeout: 2500 }).catch(() => {}); await p.locator('.tb-sync').waitFor({ state: 'detached' }); };

  return {
    'First day: options typed quickly all stay, and one press on a circle marks the right answer': async (b) => {
      const s = await session(b), { p } = s;
      await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
      const ed = p.locator('.ProseMirror[aria-label="Task"]');
      await p.locator('.task-insert').last().locator('summary').click();
      await p.getByRole('dialog', { name: 'Add a task' }).getByRole('button', { name: 'New task', exact: true }).click();
      await p.locator('.task-title, [aria-label="Task title"]').first().waitFor();
      await p.waitForFunction(() => { const e = document.querySelector('.ProseMirror[aria-label="Task"]'); return e && !e.textContent.trim(); });
      await ed.click(); await p.keyboard.type('Who was late?'); await p.keyboard.press('Enter');
      await p.keyboard.type('/multiple', { delay: 30 }); await p.getByRole('option').first().waitFor(); await p.keyboard.press('Enter');
      const q = p.locator('.choice-node').last(); await q.locator('.is-editing, .c-opt').first().waitFor(); await p.waitForTimeout(600);
      for (const [i, w] of ['Elif', 'Hana', 'Pablo', 'Omar'].entries()) { if (i) await typeAhead(p, 'Enter', ...w); else await p.keyboard.type(w); }
      await p.waitForFunction(() => [...document.querySelectorAll('.choice-node')].at(-1).querySelectorAll('.c-opt').length === 4 && /Elif[\s\S]*Hana[\s\S]*Pablo[\s\S]*Omar/.test([...document.querySelectorAll('.choice-node')].at(-1).textContent), null, { timeout: 5000 })
        .catch(async () => { throw Error('Options lost: ' + JSON.stringify(await q.locator('.c-opt').allInnerTexts())); });
      await ed.locator('p', { hasText: 'Who was late?' }).first().click(); await p.waitForTimeout(400);
      await q.locator('.c-radio').nth(1).click();
      await q.locator('.c-opt.right', { hasText: 'Hana' }).waitFor({ timeout: 3000 }).catch(() => { throw Error('One press on the circle didn’t mark the right answer'); });
      // True or false, which is on the page at rest as well.
      await p.locator('.task-list').getByText('Notice the rule').first().click();
      const tf = p.locator('.choice-node').filter({ hasText: 'True' }).last(); await tf.locator('.c-radio').first().waitFor();
      const at = await tf.locator('.c-opt').evaluateAll((o) => o.findIndex((x) => x.classList.contains('right'))), to = at === 0 ? 1 : 0;
      await tf.locator('.c-radio').nth(to).click();
      await p.waitForFunction((to) => { const n = [...document.querySelectorAll('.choice-node')].filter((x) => /True/.test(x.textContent)).at(-1); return n?.querySelectorAll('.c-opt')[to]?.classList.contains('right'); }, to, { timeout: 3000 }).catch(() => { throw Error('One press on True or False didn’t mark it'); });
      return s;
    },
    'First day: a teacher with no name is asked on Home, and nobody sees a part of their email': async (b) => {
      const s = await session(b), { p } = s, C = `classes/${s.demo.classId}`;
      await p.evaluate(() => { const a = JSON.parse(localStorage.mockauth); a.teacher1.displayName = ''; a.teacher1.email = 'elif.kaya@example.com'; localStorage.mockauth = JSON.stringify(a); });
      await fs(p, `f['users/teacher1'] = { ...f['users/teacher1'], displayName: '' }; f[arg].teacherName = '';`, C);
      await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
      await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await p.locator('.tb-sync').waitFor();
      need((await live(p, s.demo.classId)).teacherName === 'Your teacher', 'The live lesson calls a nameless teacher ' + (await live(p, s.demo.classId)).teacherName);
      const m = await learner(s);
      await m.goto(`${BASE}/learn/${s.demo.itemId}`); await m.locator('.sync-banner').waitFor();
      need(!/elif|kaya/i.test(await m.locator('body').innerText()), 'A learner sees a part of their teacher’s email');
      await m.close(); await p.goto(BASE);
      const line = p.getByRole('region', { name: 'Your name' }); await line.getByRole('button', { name: 'Add your name' }).click();
      await p.keyboard.type('Elif Kaya'); await p.keyboard.press('Enter'); await line.waitFor({ state: 'detached' });
      return s;
    },
    'First day: the guide ticks a step as it is done, says the next one, and covers nothing': async (b) => {
      const s = await session(b), { p } = s;
      await fs(p, `for (const k in f) { if (/^classes\\/[^/]+$/.test(k) && f[k].name === 'Demo class') { f[k].name = 'B1 Evening'; f[k].learnerCount = 0; delete f[k].demo; } if (/\\/learners\\//.test(k)) delete f[k]; } f['users/teacher1'].start = { done: { class: 1 } };`);
      await p.goto(BASE); await p.getByRole('button', { name: 'All steps', exact: true }).click(); await p.getByRole('button', { name: /^(2\s*)?Add a learner/ }).click();
      const guide = p.getByRole('complementary', { name: 'Guide: Add a learner' }); await guide.waitFor();
      await p.getByRole('dialog', { name: 'Add learners' }).getByRole('textbox').fill('Hana Sato\nPablo Ruiz');
      await p.getByRole('button', { name: 'Add 2 learners' }).click();
      await p.locator('.gs-guide.ok').getByText('Next: send the learners’ link').waitFor();
      await p.getByRole('button', { name: 'Done', exact: true }).click();
      // It is a line in the page: nothing is under it.
      await p.getByRole('complementary', { name: 'Guide: Send the learners’ link' }).waitFor({ timeout: 10000 });
      const over = await p.evaluate(() => { const g = document.querySelector('.gs-guide').getBoundingClientRect(); return [...document.querySelectorAll('button, a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('.gs-guide') && r.left < g.right && r.right > g.left && r.top < g.bottom - 1 && r.bottom > g.top + 1; }).map((e) => e.textContent.trim()); });
      need(!over.length, 'The guide covers ' + over.join(', '));
      await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await p.locator('.task-list .task-row').first().waitFor();
      need(!(await p.locator('.gs-guide').count()), 'The guide is over a lesson');
      return s;
    },
    'First day: Join opens the task the teacher is on, and Follow me starts on and is remembered for the class': async (b) => {
      const s = await session(b), { p } = s, url = `${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`, follow = p.locator('.tb-sync');
      const start = async () => { await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await follow.waitFor(); };
      await p.goto(url); await start();
      await p.getByRole('button', { name: 'Follow me', exact: true, pressed: true }).getByText('Follow me: on').waitFor();
      const m = await learner(s); await m.goto(`${BASE}/learn/${s.demo.itemId}`); await m.locator('.sync-banner').waitFor();
      const title = (t) => m.locator('.task-title').filter({ hasText: t }).waitFor({ timeout: 25000 }).catch(async () => { throw Error(`The learner is on “${await m.locator('.task-title').first().innerText()}”, not “${t}”`); });
      await p.locator('.task-list').getByText('Practice').first().click(); await title('Practice');
      // Off: they stay, and the next lesson of this class starts with it off.
      await follow.click(); await follow.getByText('Follow me: off').waitFor();
      await p.locator('.task-list').getByText('Notice the rule').first().click(); await m.locator('.teacher-banner').waitFor(); await title('Practice');
      await end(p); await start(); await follow.getByText('Follow me: off').waitFor(); need(!(await live(p, s.demo.classId)).sync, 'Follow me came back on by itself');
      // Somebody who was on another task joins again, at the teacher's.
      await p.locator('.task-list').getByText('Complete the email').first().click(); await m.goto(BASE);
      await m.locator('.live-card').getByRole('link', { name: /^Join/ }).click(); await title('Complete the email');
      await m.reload(); await title('Complete the email');
      // On again, and remembered.
      await follow.click(); await end(p); await start(); await follow.getByText('Follow me: on').waitFor();
      await m.close(); return s;
    },
    'The end of a lesson: what learners answered is the teacher’s without Hand in, counted the same everywhere, and a learner goes on': async (b) => {
      const s = await session(b), { p } = s, C = `classes/${s.demo.classId}`;
      await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`);
      await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await p.locator('.tb-sync').waitFor();
      const m = await learner(s); await m.goto(`${BASE}/learn/${s.demo.itemId}`); await m.locator('.sync-banner').waitFor();
      const at = async (task) => { await p.locator('.task-list').getByText(task).first().click(); await m.locator('.task-title').filter({ hasText: task }).waitFor({ timeout: 25000 }); };
      await at('Notice the rule'); await m.locator('.gap-input').first().fill('have been');
      // In the middle of a sentence when the teacher ends the lesson: nothing stops them, and the last words go too.
      await at('Your experiences'); const text = m.locator('textarea').first(); await text.fill('I have climbed'); await end(p);
      await text.click(); await m.keyboard.press('End'); await m.keyboard.type(' a mountain.');
      await m.locator('.over-banner').getByRole('button', { name: 'Leave the lesson' }).click();
      await m.getByRole('heading', { name: 'The lesson is over, Mia' }).waitFor();
      const say = await m.locator('.le-say').innerText(); need(/2 of \d tasks are done\.\s+Your answers were sent to your teacher\./.test(say), 'The end of the lesson says: ' + say);
      need(await m.locator('.le-todo').getByText('Sent to your teacher').count() === 2, 'The two tasks don’t say that they were sent');
      if (process.env.PICTURES) await m.screenshot({ path: process.env.PICTURES + 'a-learner-end.png' });
      const mine = () => fs(p, `return Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith(arg + '/answers/')).map(([, a]) => [a.taskId, a]))`, C);
      const text5 = Object.values(await mine()).find((a) => /mountain/.test(JSON.stringify(a.handedIn ?? {}))); need(text5 && text5.waiting && !text5.checked && !text5.attempts, 'The writing isn’t with the teacher: ' + JSON.stringify(text5));
      // The teacher: To mark has the writing, and Results the same count.
      await p.goto(`${BASE}/class/${s.demo.classId}?tab=reports`); await p.getByRole('tab', { name: /^To mark/ }).click(); await p.getByText('I have climbed a mountain.').waitFor();
      if (process.env.PICTURES) await p.screenshot({ path: process.env.PICTURES + 'a-to-mark.png' });
      await m.goto(BASE); await m.getByText(/2 of \d tasks/).first().waitFor();
      // Mia finishes the gaps and checks them herself: her newest answers count, as a first try.
      await m.goto(`${BASE}/learn/${s.demo.itemId}`); await m.locator('.task-list').getByText('Notice the rule').first().click(); await m.locator('.task-title').filter({ hasText: 'Notice the rule' }).waitFor();
      need(await m.locator('.gap-input').first().inputValue() === 'have been', 'Her answer isn’t there to go on with');
      await m.locator('.gap-input').nth(1).fill('has never seen'); await m.getByRole('button', { name: 'Check answers' }).click(); await m.getByRole('button', { name: 'Check now' }).click(); await m.locator('.gap-result, .result-ok, .is-right').first().waitFor({ timeout: 15000 }).catch(() => {});
      await m.waitForFunction((C) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, a]) => k.startsWith(C + '/answers/') && a.checked && a.attempts === 1 && !a.takenIn && !a.handedIn), C, { timeout: 15000 });
      await m.close(); return s;
    },
  };
};
