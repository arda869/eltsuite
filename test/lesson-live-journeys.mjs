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
});
