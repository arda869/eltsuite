// Copying with a slow database: the window closes at once and the copy goes on in the panel, wherever the teacher goes.
// Open leads to it, a failure says so with Try again, and there is never half a copy. Used by test/smoke.mjs.
import assert from 'node:assert/strict';

export async function copyGoesOn(s, base) {
  const p = s.p, c = s.demo.classId, SLOW = 500;
  const slow = (ms) => p.evaluate((ms) => sessionStorage.setItem('mockfs-lag', String(ms)), ms);
  const fail = (path) => p.evaluate((path) => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'batch', path, count: 1, delay: 300, code: 'unavailable' }])), path);
  const row = (state) => p.locator(`.fj li[data-state="${state}"]`);
  /** The lessons under a class with how many tasks each has, a lesson that isn't there but has tasks too. */
  const inClass = (id) => p.evaluate((id) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), at = `classes/${id}/items/`, out = {};
    for (const k of Object.keys(fs)) if (k.startsWith(at)) { const [item, sub, , ...more] = k.slice(at.length).split('/'); out[item] ??= { title: fs[at + item]?.title ?? 'NOT THERE', tasks: 0 }; if (sub === 'tasks' && !more.length) out[item].tasks++; }
    return Object.values(out).map((x) => `${x.title}: ${x.tasks}`).sort();
  }, id);
  // Until the dialog is gone: how long the teacher looked at it after pressing.
  const closesFast = async (win, press) => { const t = await p.evaluate(() => performance.now()); await press(); await win.waitFor({ state: 'detached' }); return (await p.evaluate(() => performance.now())) - t; };

  await p.evaluate((c) => {
    const fs = JSON.parse(localStorage.getItem('mockfs')); for (const k of Object.keys(fs)) if (/^classes\/[^/]+$/.test(k) && k !== 'classes/' + c) delete fs[k];
    fs['classes/tuesday'] = { ...fs['classes/' + c], name: 'Tuesday group', code: 'ONLY01' };
    const text = (x) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: x }] }] });
    fs[`classes/${c}/items/ten`] = { title: 'Ten tasks', type: 'lesson', order: 50, hidden: false, locked: false, taskCount: 10 };
    for (let i = 0; i < 10; i++) fs[`classes/${c}/items/ten/tasks/n${i}`] = { kind: 'task', title: `Part ${i + 1}`, instructions: '', content: text(`Words ${i + 1}.`), order: i, hidden: false, locked: false };
    fs[`classes/${c}/items/mine`] = { title: 'My lesson', type: 'practice', order: 51, hidden: false, locked: false, taskCount: 0 };
    fs['shares/lena1'] = { owner: 't-lena', ownerName: 'Lena Park', kind: 'lesson', title: 'Talking about travel', mode: 'people', people: ['teacher1'], src: {}, item: { type: 'lesson' }, count: 2, at: Date.now(), updated: Date.now() };
    for (const i of [0, 1]) fs[`shares/lena1/tasks/t${i}`] = { order: i, key: {}, data: { kind: 'task', title: `Trip ${i + 1}`, instructions: '', content: text(`Trip words ${i + 1}.`) } };
    localStorage.setItem('mockfs', JSON.stringify(fs));
  }, c);

  // A lesson to another class. The teacher is somewhere else before it is done, and Open leads to the whole of it.
  const copyLesson = async () => {
    await slow(0); await p.goto(`${base}/class/${c}/lesson/ten`); await p.locator('.task-row').nth(9).waitFor();
    await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menuitem', { name: 'Copy to another class…' }).click();
    const win = p.getByRole('dialog', { name: 'Copy to' }); await win.getByText('Copy to Tuesday group').waitFor(); return win;
  };
  let win = await copyLesson(); await slow(SLOW); let took = await closesFast(win, () => win.getByRole('button', { name: 'Copy', exact: true }).click());
  await row('going').getByText('Ten tasks').waitFor(); assert.ok(!(await inClass('tuesday')).some((x) => x.startsWith('Ten tasks')), `the window waited for the copy (${took} ms)`);
  await p.locator('.topbar').getByRole('link').first().click(); await p.waitForURL((u) => !u.pathname.includes('/lesson/'));
  await row('done').getByText('In Tuesday group, hidden from learners until you show it').waitFor(); assert.deepEqual(await inClass('tuesday'), ['Ten tasks: 10']);
  await slow(0); await row('done').getByRole('button', { name: 'Open Ten tasks' }).click(); await p.waitForURL(/\/class\/tuesday\/lesson\//); await p.locator('.task-row').nth(9).waitFor();

  // It stops half way: it says which task and that there is no copy, and there is none. Try again makes one, whole.
  win = await copyLesson(); await slow(60); await fail('classes/tuesday/items'); await win.getByRole('button', { name: 'Copy', exact: true }).click();
  await row('failed').getByText(/^We couldn’t copy “Part \d+”, so there is no copy yet\. The original hasn’t changed\. Check your connection and try again\.$/).waitFor();
  assert.deepEqual(await inClass('tuesday'), ['Ten tasks: 10'], 'half a copy was left');
  await p.waitForTimeout(700); await row('failed').getByRole('button', { name: 'Try Ten tasks again' }).click(); await row('done').waitFor(); assert.deepEqual(await inClass('tuesday'), ['Ten tasks: 10', 'Ten tasks: 10']);
  assert.equal(s.errors.length, 1, s.errors.join('\n')); assert.match(s.errors.pop(), /A copy was not made NotCopied/); // the one made to fail

  // Tasks from another lesson: they come in at the end, in their order, and the first is opened if the teacher waited for it.
  const fromTen = async () => {
    const w = p.getByRole('dialog', { name: 'From another lesson' }); await w.waitFor(); await w.getByRole('button', { name: 'Lesson', exact: false }).last().click();
    await p.getByRole('option', { name: /Ten tasks/ }).click(); await w.getByText('Part 2', { exact: true }).waitFor(); for (const n of ['Part 2', 'Part 5']) await w.locator('.it-row').filter({ hasText: n }).getByRole('checkbox').check(); return w;
  };
  // Self-practice opens with its first task ready, and this is one of the ways to start it.
  await slow(0); await p.goto(`${base}/class/${c}/lesson/mine`); await p.getByRole('group', { name: /^Ways to start this/ }).getByRole('button', { name: /^From another lesson/ }).click(); win = await fromTen(); await slow(SLOW);
  await closesFast(win, () => win.getByRole('button', { name: 'Copy 2 tasks' }).click()); assert.ok(!(await inClass(c)).includes('My lesson: 2'), 'the window waited for the tasks');
  await row('done').getByText('In “My lesson”').waitFor(); await p.waitForFunction(() => document.querySelector('.frame-head input.task-title')?.value === 'Part 2');
  assert.deepEqual(await p.locator('.task-row').evaluateAll((l) => l.map((x) => x.textContent.match(/Part \d/)?.[0])), ['Part 2', 'Part 5']);

  // What a colleague shared, into a class and into My Files.
  const share = async (where) => {
    await slow(0); await p.goto(`${base}/s/lena1`); await p.getByRole('button', { name: 'Make a copy', exact: true }).click(); const w = p.getByRole('dialog', { name: 'Make a copy' }); await w.getByRole('button', { name: where }).click();
    if (/class/.test(String(where))) await w.getByText(/Copy to Tuesday group|Copy to Demo class/).waitFor(); await slow(SLOW); await closesFast(w, () => w.getByRole('button', { name: 'Copy', exact: true }).click()); assert.match(p.url(), /\/s\/lena1/); await row('going').waitFor(); await row('done').waitFor(); await slow(0);
    await row('done').getByRole('button', { name: 'Open Talking about travel' }).click(); await p.waitForURL((u) => !u.pathname.startsWith('/s/')); await p.locator('.task-row').nth(1).waitFor(); assert.match(await p.locator('.task-list').innerText(), /Trip 1[\s\S]*Trip 2/); return p.url();
  };
  assert.match(await share(/A class/), /\/class\/[^/]+\/lesson\//); assert.match(await share(/My Files/), /\/doc\//);
}
