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
    for (const t of ['Groups', 'Answers', 'People']) { await pane.getByRole('tab', { name: t, exact: true }).click(); await steady(t); }
    await fold.click(); need(await fold.getAttribute('aria-expanded') === 'false', 'The header doesn’t say it is folded');
    need(/\d+ here|is speaking/.test(await fold.innerText()), 'The folded header doesn’t say who is here');
    await steady('Folded', { folded: true });
    const mic = p.locator('.cv-head').getByRole('button', { name: /your microphone/ }), was = await mic.getAttribute('aria-pressed');
    need((await mic.boundingBox()).height >= 30, 'The microphone button is too small'); await mic.click();
    await p.waitForFunction((was) => document.querySelector('.cv-head .rm-ctl button').getAttribute('aria-pressed') !== was, was);
    for (const t of ['Groups', 'Answers']) { await pane.getByRole('tab', { name: t, exact: true }).click(); await steady(t + ', folded', { folded: true }); }
    await axe(p, 'Class video: folded', out);
    // Editing during the lesson: the settings' tabs come in under the same pictures.
    await fold.click();
    await p.locator('.task-frame').getByRole('button', { name: 'Edit', exact: true }).click();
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
});
