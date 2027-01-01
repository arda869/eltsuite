// Listening scripts that sit close together, the class video that stays through every tab of the live pane,
// and Dense on screen (src/lessons/density.css).
import { seedDense } from './dense-lesson.mjs';
const need = (ok, what) => { if (!ok) throw new Error(what); };

export const lessonLiveJourneys = ({ session, axe, BASE, out }) => ({
  'Listening scripts: lines sit close, every line can be pressed, and the one being read is marked and in view': async (b) => {
    const s = await session(b, { as: 'Mia' }), { p } = s;
    for (const style of ['adult', 'young', 'exam']) {
      await seedDense(p, s.demo, { style, only: ['d5'] });
      await p.goto(`${BASE}/learn/dense-lesson`);
      await p.getByRole('button', { name: 'Show the script' }).click();
      const line = p.locator('.kl-line');
      await line.nth(8).click(); // near the end, so the box has to scroll
      await p.waitForFunction(() => document.querySelectorAll('.kl-line')[8].classList.contains('now'));
      await p.waitForFunction(() => { const k = document.querySelector('.kl'), r = k.querySelector('.now').getBoundingClientRect(), a = k.getBoundingClientRect(); return k.scrollTop > 0 && r.top >= a.top - 1 && r.bottom <= a.bottom + 1; }, null, { timeout: 5000 }).catch(() => { throw Error(`${style}: the line being read is not in view`); });
      const m = await line.evaluateAll((rows) => { const r = rows.map((x) => x.getBoundingClientRect()), c = getComputedStyle(rows[0]); return { gaps: r.slice(1).map((x, i) => x.top - r[i].bottom), one: Math.min(...r.map((x) => x.height)), size: parseFloat(c.fontSize), line: parseFloat(c.lineHeight), names: new Set(rows.map((x) => Math.round(x.querySelector('.kl-who').getBoundingClientRect().left))).size, tint: getComputedStyle(document.querySelector('.kl-line.now')).backgroundColor }; });
      need(m.gaps.every((g) => Math.abs(g) < 1), `${style}: there is empty space between the lines (${m.gaps.map(Math.round)})`);
      need(m.one >= 24 && m.line / m.size < 1.5 && m.size >= 16, `${style}: a line is ${m.one}px high, ${m.size}px text on ${m.line}px`);
      need(m.names === 1 && !/, 0\)$/.test(m.tint), `${style}: names should line up and the line being read should be marked`);
    }
    await axe(p, 'Listening script', out);
    return s;
  },
  'Class video: it stays above every tab while teaching live, folds without stopping, and is the same picture throughout': async (b) => {
    const s = await session(b), { p } = s, C = 'classes/' + s.demo.classId;
    await p.setViewportSize({ width: 1280, height: 640 });
    await seedDense(p, s.demo, { only: ['d3', 'd4'] });
    const people = await p.evaluate((C) => {
      const fs = JSON.parse(localStorage.mockfs); Object.assign(fs[C], { video: { url: 'mock:/class', room: 'class', at: 1 } });
      localStorage.mockfs = JSON.stringify(fs); localStorage.setItem('ll.callNoise', '0');
      return Object.entries(fs).filter(([k]) => k.startsWith(C + '/learners/')).map(([k, v]) => [v.displayName, k.split('/').pop()]);
    }, C);
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/dense-lesson?task=d3`);
    await p.locator('.task-list .task-row').first().waitFor();
    await p.locator('.mode-btn').click();
    const live = p.getByRole('menuitemradio', { name: /Teaching/ }); if (await live.count()) await live.click();
    await p.getByRole('dialog', { name: 'Start teaching' }).getByRole('button', { name: 'Start without video' }).click();
    await p.locator('.live-panel').waitFor();
    need(!(await p.locator('.cv').count()), 'There is a class video before there is a call');
    await p.getByRole('button', { name: 'Start video', exact: true }).click();
    await p.locator('.rm-host .cv').waitFor();
    await p.evaluate((people) => {
      const m = JSON.parse(localStorage.mockcalls || '{}'); m['mock:/class'] ??= {};
      people.forEach(([name, key], i) => (m['mock:/class']['s-' + key] = { name, userData: { key, role: 'learner' }, audio: i === 0, video: true, at: Date.now() }));
      localStorage.setItem('mockcalls', JSON.stringify(m)); window.dispatchEvent(new StorageEvent('storage', { key: 'mockcalls', newValue: localStorage.mockcalls }));
    }, people);
    await p.waitForFunction((n) => { const v = [...document.querySelectorAll('.cv video')]; return v.length >= n && v.every((x) => !x.paused); }, people.length);
    await p.evaluate(() => { window.__v = [...document.querySelectorAll('.cv video')]; window.__stops = 0; for (const v of window.__v) for (const e of ['pause', 'emptied']) v.addEventListener(e, () => window.__stops++); });
    const steady = async (when, { folded = false } = {}) => {
      await p.waitForTimeout(150);
      const m = await p.evaluate(() => {
        const box = (sel) => document.querySelector(sel)?.getBoundingClientRect(), now = [...document.querySelectorAll('.cv video')], cv = box('.cv'), body = box('.rm-body') ?? box('.el-tabbed');
        return { same: now.length === window.__v.length && now.every((v, i) => v === window.__v[i]), playing: now.every((v) => !v.paused), stops: window.__stops, joins: window.__callStats.joins.length, leaves: window.__callStats.leaves.length, pictures: now[0].getBoundingClientRect().height, cv: cv && [cv.top, cv.bottom], body: [body.top, body.bottom], low: innerHeight, floating: document.querySelectorAll('.ks').length };
      });
      need(m.same, `${when}: the pictures were drawn again`);
      need(m.playing && !m.stops && m.joins === 1 && !m.leaves, `${when}: the video or the call stopped (${JSON.stringify(m)})`);
      need(folded ? m.pictures === 0 : m.pictures > 30, `${when}: the pictures should be ${folded ? 'folded away' : 'showing'}`);
      need(m.cv[1] <= m.body[0] + 1 && m.body[1] <= m.low + 1 && m.body[1] - m.body[0] > 110, `${when}: the tab has no room of its own under the video (${JSON.stringify(m)})`);
      need(!m.floating, `${when}: the call is in its floating window as well`);
    };
    const pane = p.locator('.rm-pane'), fold = p.getByRole('button', { name: /^Class video/ });
    for (const t of ['Groups', 'Task', 'Tools', 'People']) { await pane.getByRole('tab', { name: t, exact: true }).click(); await steady(t); }
    await fold.click(); need(await fold.getAttribute('aria-expanded') === 'false', 'The header doesn’t say it is folded');
    need(/\d+ here|is speaking/.test(await fold.innerText()), 'The folded header doesn’t say who is here');
    await steady('Folded', { folded: true });
    const mic = p.locator('.cv-head').getByRole('button', { name: /your microphone/ }), was = await mic.getAttribute('aria-label');
    need((await mic.boundingBox()).height >= 30, 'The microphone button is too small'); await mic.click();
    await p.waitForFunction((was) => document.querySelector('.cv-head .rm-ctl button').getAttribute('aria-label') !== was, was);
    for (const t of ['Groups', 'Task', 'Tools']) { await pane.getByRole('tab', { name: t, exact: true }).click(); await steady(t + ', folded', { folded: true }); }
    await axe(p, 'Class video: folded', out);
    // Editing during the lesson: the settings' tabs come in under the same pictures.
    await fold.click();
    await p.locator('.task-frame').getByRole('button', { name: 'Edit the lesson', exact: true }).click();
    await p.locator('.task-side.folds .cv').waitFor(); await steady('Editing');
    await p.locator('.ProseMirror .match-q, .ProseMirror .node-match, .ProseMirror .ar-rest').first().click();
    const el = p.locator('.el-tabs [role="tab"]').nth(1);
    await el.waitFor(); await el.click(); await steady('The element’s tab');
    await axe(p, 'Class video: editing', out);
    await p.getByRole('button', { name: 'Done editing', exact: true }).click();
    await p.locator('.rm-host .cv').waitFor(); await steady('Teaching again');
    // The choice is kept on this device.
    await fold.click();
    need(await p.evaluate(() => localStorage.getItem('ll.classVideoFolded')) === '1', 'The fold isn’t remembered');
    return s;
  },
  'Dense on screen: everything in a task sits closer, chosen in the View menu, and Cozy stays as it was': async (b) => {
    const s = await session(b), { p } = s, only = ['d1', 'd3', 'd6', 'd7'];
    const open = async (id) => { const row = p.locator('.task-list .task-row').nth(only.indexOf(id)); if (!/(^| )on( |$)/.test(await row.getAttribute('class'))) await row.click(); /* a lesson opens on the task it was left on */ await p.locator('.frame-body .ProseMirror > *, .frame-body .task-body > *').filter({ visible: true }).first().waitFor(); await p.mouse.move(2, 2); await p.waitForTimeout(400); };
    // Where each thing in the task sits, its text size and the space it carries.
    const look = () => p.evaluate(() => {
      for (const x of document.getAnimations()) try { x.finish(); } catch { x.cancel(); } // things that come in with a bounce have landed
      const f = document.querySelector('main.task-frame'), top = f.getBoundingClientRect().top, body = f.querySelector('.frame-body');
      const all = [...f.querySelectorAll('.frame-head, .frame-head *, .frame-body *')].filter((e) => !e.closest('svg') && e.getClientRects().length);
      const text = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
      return { density: f.dataset.density, space: getComputedStyle(f).getPropertyValue('--dn-space'), height: Math.max(...[...[...body.querySelectorAll('.ProseMirror, .task-body')].find((e) => e.offsetParent).children].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect().bottom)) + body.scrollTop - top,
        sizes: text.map((e) => getComputedStyle(e).fontSize).join(), smallest: Math.min(...text.map((e) => parseFloat(getComputedStyle(e).fontSize))),
        sig: all.map((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), c.padding, c.margin, c.lineHeight].join(' '); }).join('|') };
    });
    const choose = async (name) => {
      await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'View', exact: true }).click();
      await p.getByRole('menu', { name: 'View', exact: true }).getByRole('menuitem', { name: 'Density', exact: true }).click();
      const row = p.getByRole('menuitemradio', { name: new RegExp('^' + name) }); await row.waitFor();
      if (name === 'Dense') { need(/less space on screen/i.test(await row.innerText()), 'Dense doesn’t say what it does'); await axe(p, 'View menu: Density', out); }
      await row.click(); await p.locator(`main.task-frame[data-density="${name.toLowerCase()}"]`).waitFor(); await p.waitForTimeout(300);
    };
    for (const [style, least] of [['adult', 0.12], ['young', 0.06], ['exam', 0.06]]) {
      await seedDense(p, s.demo, { style, only });
      await p.goto(`${BASE}/class/${s.demo.classId}/lesson/dense-lesson`); await p.locator('.task-list .task-row').first().waitFor();
      const cozy = {}, dense = {};
      for (const id of only) { await open(id); cozy[id] = await look(); need(cozy[id].density === 'cozy' && !cozy[id].space, 'Cozy should set nothing'); }
      if (style === 'adult') {
        // The app's own spacing, as Cozy has always had it.
        const own = await p.evaluate(() => { const c = (q, k) => getComputedStyle(document.querySelector('.task-frame ' + q))[k]; return [c('.frame-head', 'padding'), c('.task-instr', 'lineHeight'), c('.rf', 'padding'), c('.rf', 'margin'), c('.pq-speak', 'padding')].join(' / '); });
        need(own === '14px 24px 12px / 24px / 18px 20px 16px / 18px 0px 22px / 18px 20px', 'Cozy has changed: ' + own);
      }
      await open('d1'); await choose('Dense');
      for (const id of only) {
        await open(id); dense[id] = await look();
        need(dense[id].height < cozy[id].height * (1 - least), `${style}, ${id}: Dense is ${Math.round(dense[id].height)}px and Cozy ${Math.round(cozy[id].height)}px`);
        need(dense[id].sizes === cozy[id].sizes, `${style}, ${id}: Dense changed the size of the text`);
      }
      // A click to edit a question changes nothing's place.
      await open('d3');
      const rest = p.locator('.frame-body .ar-rest').first(), was = await rest.boundingBox(), next = await p.locator('.frame-body .ProseMirror > *').filter({ visible: true }).last().boundingBox();
      await rest.click({ position: { x: 4, y: 4 } }); await p.waitForTimeout(400);
      const now = await p.locator('.frame-body .ar-rest').first().boundingBox(), after = await p.locator('.frame-body .ProseMirror > *').filter({ visible: true }).last().boundingBox();
      if (now) need(Math.abs(now.height - was.height) < 1 && Math.abs((after.y - now.y) - (next.y - was.y)) < 1, `${style}: a click moved the question (${was.height} to ${now.height})`);
      // It is the lesson's: still there after opening it again; and Cozy comes back exactly.
      await p.reload(); await p.locator('main.task-frame[data-density="dense"]').waitFor();
      await choose('Cozy');
      for (const id of only) { await open(id); need((await look()).sig === cozy[id].sig, `${style}, ${id}: Cozy isn’t the same after going to Dense and back`); }
    }
    // Pressed with a finger: nothing gets smaller than 30px because of Dense.
    await p.goto(`${BASE}/dev.html?as=Mia`); await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
    await p.setViewportSize({ width: 390, height: 844 });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    const pressed = ['d3', 'd6'];
    for (const style of ['adult', 'young', 'exam']) {
      const small = {};
      for (const density of ['cozy', 'dense']) {
        await seedDense(p, s.demo, { style, density, only: pressed });
        small[density] = {};
        for (const id of pressed) {
          await p.goto(`${BASE}/learn/dense-lesson?task=${id}`); await p.locator('.task-body').first().waitFor(); await p.waitForTimeout(300);
          need(await p.evaluate(() => matchMedia('(pointer: coarse)').matches), 'This check needs a touch screen');
          small[density][id] = await p.locator('.task-body :is(button, .opt, label, textarea, input:not([type=radio], [type=checkbox])):visible').evaluateAll((els) => els.map((e) => [String(e.className || e.tagName), Math.round(e.getBoundingClientRect().height)]));
          need(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${style}, ${id}: wider than the phone`);
        }
      }
      for (const id of pressed) small.dense[id].forEach(([what, h], i) => { const c = small.cozy[id][i]?.[1] ?? 0; need(h >= Math.min(30, c), `${style}, ${id}: ${what} is ${h}px in Dense (${c}px in Cozy)`); });
    }
    await axe(p, 'Dense on a phone', out);
    return s;
  },
  'Teaching a lesson again starts afresh, a late learner’s link follows the class, shown answers fit a phone, and Tell your class has its look': async (b) => {
    const s = await session(b), { p } = s, C = s.demo.classId, at = `${BASE}/class/${C}/lesson/${s.demo.itemId}`;
    const ids = await p.evaluate(async (d) => {
      const { addTask } = await import('/src/lib/tasks.ts');
      const gap = (id, ...answers) => ({ type: 'gap', attrs: { id, answers } }), t = (text) => ({ type: 'text', text });
      const add = (n, title, content) => addTask(d.classId, d.itemId, 300 + n, title, { title, instructions: '', content: { type: 'doc', content } });
      return [await add(0, 'Again gaps', [{ type: 'paragraph', content: [t('I '), gap('ag1', 'have never eaten', '’ve never eaten'), t(' snails.')] }]), await add(1, 'Again talk', [{ type: 'paragraph', content: [t('Talk.')] }])];
    }, s.demo);
    const state = () => p.evaluate((C) => JSON.parse(localStorage.mockfs)[`classes/${C}/live/state`], C);
    await p.goto(`${at}?task=${ids[0]}`); await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await p.locator('.live-panel').waitFor();
    await p.getByRole('button', { name: /^Show the answers/ }).click();
    await p.evaluate(async (C) => (await import('/src/lib/live.ts')).setLive(C, { timer: { endsAt: 0, total: 0, up: true, startedAt: Date.now() }, poll: { id: 'pold', q: { id: 'q', type: 'thumbs', prompt: 'Old poll?' }, anonymous: true, open: true, at: Date.now() } }), C);

    const m = await p.context().newPage(); await m.setViewportSize({ width: 390, height: 797 });
    await m.goto(`${BASE}/dev.html?as=Mia`); await m.waitForFunction(() => !!window.__mockDone && sessionStorage.getItem('mockuid') !== 'teacher1');
    await m.goto(`${BASE}/learn/${s.demo.itemId}?task=${ids[0]}`); const chip = m.locator('.reveal-ans'); await chip.waitFor();
    await m.locator('.gap-input').fill('HAVE NEVER EATEN');
    const past = await chip.evaluate((e) => e.getBoundingClientRect().right - e.closest('.task-body').getBoundingClientRect().right);
    need(past <= 0, `A shown answer is ${Math.round(past)}px past the edge on a phone`);
    await m.getByText('Old poll?').waitFor();

    // The end, and the same lesson once more.
    const end = async () => { await p.getByRole('button', { name: 'End the lesson', exact: true }).first().click(); const d = p.getByRole('alertdialog').or(p.getByRole('dialog')); await d.first().waitFor({ timeout: 4000 }).then(() => d.last().getByRole('button', { name: 'End the lesson' }).click(), () => {}); await p.locator('.live-panel').waitFor({ state: 'detached' }); };
    await end(); await p.getByRole('button', { name: 'Teach live', exact: true }).first().click(); await p.locator('.live-panel').waitFor(); await m.getByText(/^Live/).first().waitFor();
    const now = await state(); need(now.teaching && !now.revealed && !now.poll && !now.timer, 'The last lesson’s answers, poll or clock came back: ' + JSON.stringify(now));
    need(!(await chip.count()) && !(await m.getByText('Old poll?').count()), 'A learner still sees the last lesson’s answers or poll');

    // The class follows the teacher: a link to another task opens at the teacher's.
    await p.locator('.task-list').getByText('Again talk').first().click(); await p.getByRole('button', { name: 'Follow me', pressed: true }).waitFor();
    await m.locator('.task-title').filter({ hasText: 'Again talk' }).waitFor();
    await m.goto(`${BASE}/learn/${s.demo.itemId}?task=${ids[0]}`); await m.getByText('Your screen changes with the class.').waitFor(); await m.waitForTimeout(800);
    need(/Again talk/.test(await m.locator('.task-title').first().innerText()), 'A learner who came by a link is not where the class is');

    await p.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click(); await p.getByRole('button', { name: 'Tell your class', exact: true }).click();
    const more = p.locator('.nc-more'); await more.waitFor(); need(await more.evaluate((e) => getComputedStyle(e).borderTopWidth) === '0px', 'More choices has no style here');
    await p.getByRole('button', { name: 'Cancel', exact: true }).last().click(); await m.close();
    return s;
  },
});
