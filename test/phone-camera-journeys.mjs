// “Take a picture with your phone” in Import a task: a computer and a phone (two tabs of one browser, whose camera is a
// drawing of a page), a code that has expired, and a phone on its own.
import assert from 'node:assert/strict';

const camera = () => {
  if (!navigator.mediaDevices) return;
  navigator.mediaDevices.getUserMedia = async () => {
    const no = localStorage.getItem('test.camera');
    if (no) throw new DOMException('no', no);
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 1080; c.height = 1920;
    const draw = () => { x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 1080, 1920); x.fillStyle = '#222'; x.font = '48px serif'; for (let i = 1; i < 20; i++) x.fillText(`${i}. We ______ (visit) my aunt on Saturday.`, 80, i * 90); };
    draw(); const t = setInterval(draw, 100), s = c.captureStream(15);
    window.__cameras = (window.__cameras ?? 0) + 1;
    s.getTracks().forEach((k) => { const stop = k.stop.bind(k); k.stop = () => { if (k.readyState === 'live') window.__cameras--; clearInterval(t); stop(); }; });
    return s;
  };
};
// Everything pressed on a phone has room for a finger, and nothing is off the screen, once a window has finished opening.
const fits = (p, root) => p.evaluate(async (root) => (await Promise.all(document.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {}))), [...document.querySelectorAll(`${root} button`)].filter((b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden').map((b) => [b.textContent.trim() || b.getAttribute('aria-label'), b.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5 || r.left < 0 || r.right > innerWidth + 0.5).map(([t, r]) => `${t}: ${Math.round(r.width)}×${Math.round(r.height)} at ${Math.round(r.left)}`)), root);

export const phoneCameraJourneys = ({ session, BASE, axe }) => {
  const begin = async (b) => {
    const s = await session(b);
    await s.ctx.addInitScript(camera);
    await s.p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot', 'teacher1'), { enabled: true }); });
    return s;
  };
  const openImport = async ({ p, demo }) => {
    await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
    await p.locator('.task-editor').waitFor({ timeout: 40000 });
    await p.locator('.task-insert').last().locator('summary').click();
    await p.getByRole('tab', { name: 'Import a task' }).click();
    const d = p.getByRole('dialog', { name: 'Import a task' });
    await d.waitFor();
    return d;
  };
  const codeOf = (p) => p.evaluate(() => sessionStorage.getItem('mock.phoneCode'));
  const saved = (p) => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mockfs'))).filter((k) => k.startsWith('phonePictures/')));
  const button = (at, name) => at.getByRole('button', { name, exact: true });

  return {
    'Import a task: a phone sends two pictures to the computer': async (b) => {
      const s = await begin(b), { p, ctx } = s;
      await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'pushTokens', 't1'), { uid: 'teacher1', key: 'teacher1', device: 'iPhone' }); });
      const d = await openImport(s), size = () => d.evaluate((e) => [e.offsetWidth, e.offsetHeight].join()), was = await size();
      await button(d, 'Take a picture with your phone').click();
      await d.getByText('Look at your phone').waitFor();
      await d.locator('.mi-phone-qr svg').waitFor();
      assert.equal(await size(), was, 'the window keeps its size');
      await button(d, 'Send again').click(); await d.getByText('Sent again.').waitFor();
      await axe(p, 'Import a task: look at your phone');

      // The phone may use the camera already, so the camera opens without another press.
      await ctx.grantPermissions(['camera']);
      const q = await ctx.newPage(); await q.setViewportSize({ width: 390, height: 844 });
      await q.goto(`${BASE}/camera#${await codeOf(p)}`);
      const take = q.getByRole('button', { name: 'Take the picture' });
      await q.getByText('Fit the whole page in the picture').waitFor();
      await d.getByText('Your phone’s camera is open. Pictures appear here.').waitFor();
      assert.equal(await size(), was);
      assert.deepEqual(await fits(q, '.cam'), []);
      assert.equal(await button(q, 'Done').isDisabled(), true);
      await axe(q, 'Camera on a phone');
      await take.click(); await q.getByText('The picture is on your computer').waitFor();
      await d.locator('.mi-shot img').first().waitFor();
      const side = await d.locator('.mi-shot img').first().evaluate(async (i) => (await i.decode(), Math.max(i.naturalWidth, i.naturalHeight)));
      assert.ok(side <= 1536, 'the phone makes the picture smaller first');

      // The connection goes: the picture waits, and is sent once.
      await q.evaluate(() => localStorage.setItem('mock.phoneDown', '1'));
      await take.click(); await q.getByText('We couldn’t send the picture.').waitFor();
      assert.equal(await button(q, 'Done').isDisabled(), true);
      await q.evaluate(() => localStorage.removeItem('mock.phoneDown'));
      await button(q, 'Send again').click();
      await d.locator('.mi-shot img').nth(1).waitFor();
      await button(q, 'Done').click();
      await q.getByText('The pictures are on your computer').waitFor();
      assert.equal(await q.evaluate(() => window.__cameras), 0, 'the camera is off again');

      // The computer goes on as with pictures from a file, and nothing stays on the server.
      await button(d, 'Choose a file').waitFor();
      assert.equal(await d.locator('.mi-shot img').count(), 2);
      await p.waitForFunction(() => !Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => k.startsWith('phonePictures/')));
      await d.getByRole('button', { name: 'Remove screenshot or picture 2' }).click();
      await d.getByRole('button', { name: 'Next: mark the part' }).click();
      await d.getByText('Select the part you need').first().waitFor();
      const permit = d.getByRole('checkbox', { name: 'I have permission to use and adapt these materials.' });
      assert.equal(await permit.isChecked(), false, 'only the teacher ticks the permission');
      await permit.check(); await d.getByRole('button', { name: 'Make the task' }).click();
      // The task comes first: one line, what is about this task, then the task.
      await d.getByText('Compare the task with your page. Learners can’t see the task until you show it.').waitFor({ timeout: 60000 });
      const fold = d.locator('details').filter({ hasText: 'What to check' }).last();
      assert.equal(await fold.evaluate((e) => e.open), false);
      assert.equal(await d.getByText('Check every question, answer, table and instruction.').isVisible(), false);
      const top = await d.locator('.mi-main:not([hidden])').evaluate((e) => e.querySelector('.mi-native-preview .task-content, .mi-native-preview .hint').getBoundingClientRect().top - e.getBoundingClientRect().top);
      assert.ok(top < 420, `the task is near the top (${Math.round(top)})`);
      const add = d.getByRole('button', { name: 'Add to the lesson' }), checked = d.getByRole('checkbox', { name: /I’ve checked the content/ });
      assert.equal(await checked.isChecked(), false); assert.equal(await add.isDisabled(), true);
      await axe(p, 'Import a task: check the task');
      await q.reload(); await q.getByText('This code has expired').waitFor();
      return s;
    },
    'Import a task: a code that has expired, and a phone without notifications': async (b) => {
      const s = await begin(b), { p, ctx } = s;
      await p.evaluate(() => localStorage.setItem('mock.phoneMinutes', '0.3'));
      const d = await openImport(s);
      await button(d, 'Take a picture with your phone').click();
      await d.getByText('Scan the code with your phone').waitFor(); await d.locator('.mi-phone-qr svg').waitFor();
      assert.equal(await button(d, 'Send again').count(), 0);
      const code = await codeOf(p), q = await ctx.newPage(); await q.setViewportSize({ width: 390, height: 844 });
      await q.goto(`${BASE}/camera#${code}`);
      // The phone has to ask about the camera, which needs a press.
      await button(q, 'Open the camera').waitFor(); assert.equal(await q.evaluate(() => window.__cameras ?? 0), 0);
      // Both say so by themselves when the time is up.
      await q.getByText('This code has expired').waitFor({ timeout: 20000 });
      await q.getByText('A code works for 10 minutes').waitFor();
      await d.getByText('The code has expired').waitFor({ timeout: 20000 });
      assert.equal(await d.locator('.mi-phone-qr svg path[d]').count() > 0 && await d.getByRole('img', { name: 'A code to scan with your phone' }).count(), 0, 'an old code isn’t shown');
      await p.evaluate(() => localStorage.removeItem('mock.phoneMinutes'));
      await button(d, 'Get a new code').click(); await d.getByRole('img', { name: 'A code to scan with your phone' }).waitFor();
      assert.notEqual(await codeOf(p), code);
      await button(d, 'Cancel').click(); await button(d, 'Choose a file').waitFor();
      await p.waitForFunction(() => !Object.keys(JSON.parse(localStorage.getItem('mockfs'))).some((k) => k.startsWith('phonePictures/')));
      assert.deepEqual(await saved(p), []);
      await q.goto(`${BASE}/dev.html?none`); await q.goto(`${BASE}/camera`); await q.getByText('This code has expired').waitFor();
      return s;
    },
    'Import a task: a phone on its own takes a picture and makes the task': async (b) => {
      const s = await begin(b), { p, demo } = s;
      await p.setViewportSize({ width: 390, height: 844 });
      await p.goto(`${BASE}/class/${demo.classId}/lesson/${demo.itemId}`);
      const more = p.getByRole('button', { name: /^More/ }).first(), row = p.getByRole('menuitem', { name: /^Take a picture to import a task…/ });
      await more.waitFor({ timeout: 40000 }); await more.click(); await row.waitFor();
      await p.getByRole('dialog', { name: 'More' }).evaluate((s) => Promise.all(s.getAnimations().map((a) => a.finished))); // a sheet on a phone: measured once it has risen
      // The sheet is on the screen, and so is the row. It is longer than the screen: it says so until its last row is reached.
      const sheet = p.getByRole('dialog', { name: 'More' }), rows = sheet.getByRole('menuitem'), mark = sheet.locator('.pho-more');
      const on = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; });
      const pressable = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(at) && r.bottom <= innerHeight; });
      const shows = (want) => mark.evaluate((e, want) => { const seen = getComputedStyle(e, '::before').opacity; return e.hasAttribute('data-more') === want && seen === (want ? '1' : '0'); }, want);
      const settles = async (want, say) => { for (let i = 0; i < 40; i++) { if (await shows(want)) return; await p.waitForTimeout(100); } assert.fail(say); };
      assert.ok(await on(sheet), 'the menu is on the screen'); assert.ok(await pressable(row), 'the row for a picture is on the screen');
      assert.ok(await sheet.evaluate((e) => e.scrollHeight > e.clientHeight + 1), 'the menu is short now: look at this check again');
      await settles(true, 'nothing says that the menu goes on');
      await sheet.evaluate((e) => e.scrollTo(0, e.scrollHeight)); await settles(false, 'at its end the menu still says that it goes on'); assert.ok(await pressable(rows.last()), 'the last row can’t be reached');
      await sheet.evaluate((e) => e.scrollTo(0, 0));
      // The browser says no: the reason, and a picture chosen instead.
      await p.evaluate(() => localStorage.setItem('test.camera', 'NotAllowedError'));
      await row.click(); await p.getByText('We couldn’t open the camera').waitFor();
      assert.deepEqual(await fits(p, '.cam'), []);
      await p.getByLabel('Choose a picture').last().setInputFiles('test/fixtures/import-shapes.jpg');
      await p.getByRole('img', { name: '1 picture taken' }).waitFor();
      await button(p, 'Done').click();
      const d = p.getByRole('dialog', { name: 'Import a task' }); await d.getByAltText('Picture 1').waitFor();
      await p.evaluate(() => localStorage.removeItem('test.camera'));
      await button(d, 'Take another').click(); await p.getByText('Fit the whole page in the picture').waitFor();
      await p.getByRole('button', { name: 'Take the picture' }).click(); await p.getByRole('img', { name: '2 pictures taken' }).waitFor();
      await button(p, 'Done').click(); await d.getByAltText('Picture 2').waitFor();
      assert.equal(await p.evaluate(() => window.__cameras), 0, 'the camera is off again');
      assert.deepEqual(await fits(p, '.mi-win .mi-shots, .mi-win .wn-foot'.split(',')[0]), []);
      await axe(p, 'Import a task on a phone');
      await d.getByRole('button', { name: 'Remove picture 1' }).click();
      const make = d.getByRole('button', { name: /Make the task/ });
      assert.equal(await make.isDisabled(), true, 'permission comes first');
      await d.getByRole('radio', { name: 'Mark one part' }).click(); await d.getByText('Select the part you need').waitFor();
      await d.getByRole('radio', { name: 'The whole page' }).click();
      const permit = d.getByRole('checkbox', { name: /I have permission/ });
      assert.equal(await permit.isChecked(), false, 'only the teacher ticks the permission');
      await permit.check(); await make.click();
      await d.getByRole('checkbox', { name: /I’ve checked the content/ }).check({ timeout: 60000 });
      assert.equal(await d.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), true, 'nothing runs off the side');
      await d.getByRole('button', { name: /Add to the lesson/ }).click();
      // The checks changed something: the teacher looks once more, as on a computer.
      const again = d.getByRole('button', { name: 'Confirm and add' }); await again.waitFor({ timeout: 30000 });
      await d.getByRole('checkbox', { name: /I’ve checked the content/ }).check(); await again.click();
      const said = p.getByText(/^The task is in your lesson/); await said.waitFor({ timeout: 30000 });
      await p.waitForTimeout(400);
      // It comes with Undo, which takes the task out again.
      const clear = await said.evaluate((e) => { const t = e.closest('.undo-toast').getBoundingClientRect(), f = document.querySelector('.frame-foot').getBoundingClientRect(); return [t.bottom, f.top, t.left, innerWidth - t.right].map(Math.round); });
      assert.ok(clear[0] <= clear[1] && clear[2] >= 0 && clear[3] >= 0, `the message is above the bar: ${clear}`);
      await d.waitFor({ state: 'detached', timeout: 30000 });
      return s;
    },
  };
};
