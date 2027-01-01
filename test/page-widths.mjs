import assert from 'node:assert/strict';

// One rule for how wide a page is (src/components/page-frame.css). Pages for browsing have 32 px clear at both
// sides (16 px on tablets and phones) and use all the width inside; pages to read or fill in stay in a middle
// column, 1080 px at most; screens to work in reach the edges. The top bar is in the same place on all of them.
const BROWSE = (d) => [['/', '.hm'], ['/classes', '.home'], [`/class/${d.classId}`, '.cw-page'], ['/lessons', '.af'], ['/collab', '.af'], ['/pdf', '.af'], ['/minigames', '.af'], ['/surveys', '.af'], ['/media', '.af'], ['/reading', '.af'],
  ['/my-files', '.lib-shell > .ma'], ['/resource-hub', '.hb-frame'], ['/resource-hub/admin', '.rhe-main'], ['/timetable', '.ttb-shell > main'], ['/timetable?history', '.ttc-shell > main'], ['/people', '.shell > .msg'], ['/people?show=colleagues', '.shell > .msg'], ['/admin', '.page-frame']];
const READ = [['/settings', '.page-frame']];
// On a phone the list of People is the page itself, from edge to edge: what lines up with the other pages is what is in it.
const PHONE_EDGE = { '/people': '.pp-find > .pp-search', '/people?show=colleagues': '.pp-find > .pp-search' };
// On a phone the calendar fills the screen, from edge to edge, as a screen to work in does.
const PHONE_FULL = ['/timetable'];

// The clear space at both sides of what the page shows. A frame without a panel has it as padding, inside its scroll bar.
const sides = ([sel, box]) => {
  const el = document.querySelector(box ?? sel), r = el.getBoundingClientRect(), c = getComputedStyle(el), w = innerWidth;
  const padded = !box && !el.matches('.is-panel, .msg');
  const left = r.left + (padded ? parseFloat(c.paddingLeft) : 0);
  const right = padded ? w - (r.left + el.clientLeft + el.clientWidth - parseFloat(c.paddingRight)) : w - r.right;
  const bar = document.querySelector('.topbar').getBoundingClientRect(), icon = document.querySelector('.topbar .app-logo, .topbar .suite-mark')?.getBoundingClientRect();
  return { left: Math.round(left), right: Math.round(right), bar: [bar.left, w - bar.right, bar.top, icon?.left ?? 0].map(Math.round).join(' '), wide: document.documentElement.scrollWidth - w };
};

export async function pageWidths(s, BASE) {
  const p = s.p, seen = [];
  // The practice app comes as 1,400 small files a page. The browser holds each one open until it next clears its
  // memory, and after some forty pages it can open no more. So it clears its memory before every page.
  const cdp = await p.context().newCDPSession(p), clear = () => cdp.send('HeapProfiler.collectGarbage');
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: 900 });
    const gutter = width > 1024 ? 32 : 16, bars = new Map();
    for (const [path, sel] of [...BROWSE(s.demo), ...READ]) {
      await clear(); await p.goto(BASE + path);
      await p.locator(sel).first().waitFor({ timeout: 60000 });
      // Let the page finish loading, so moving on doesn’t cut its parts short.
      await p.waitForLoadState('networkidle');
      const m = await p.evaluate(sides, [sel, width < 700 ? PHONE_EDGE[path] : undefined]), side = READ.some(([r]) => r === path) ? Math.max(gutter, (width - 1080) / 2) : width < 700 && PHONE_FULL.includes(path) ? 0 : gutter;
      seen.push(`${width} ${path}: ${m.left} and ${m.right}, bar ${m.bar}`);
      bars.set(m.bar, path);
      assert.ok(Math.abs(m.left - side) <= 1 && Math.abs(m.right - side) <= 1, `The sides of ${path} at ${width} should both be ${side} px.\n${seen.join('\n')}`);
      assert.ok(m.wide <= 0, `${path} is wider than the window at ${width}.`);
    }
    // A screen to work in keeps its panels where they are, under the same bar.
    await p.goto(`${BASE}/class/${s.demo.classId}/lesson/${s.demo.itemId}`); await p.locator('.task-frame').first().waitFor({ timeout: 60000 });
    const edge = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.shell')).paddingLeft));
    assert.equal(edge, width < 700 ? 8 : 12, 'The lesson editor keeps its own edges at ' + width);
    assert.equal(bars.size, 1, `The top bar should not move between pages at ${width}.\n${[...bars].map(([b, f]) => `${f}: ${b}`).join('\n')}`);
  }
  // A learner reads: a middle column too.
  await p.goto(`${BASE}/dev.html?as=Mia`);
  await p.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')));
  // Let this page finish loading, so moving on doesn’t cut its parts short.
  await p.waitForLoadState('networkidle');
  for (const width of [1440, 390]) for (const path of ['/', '/discuss']) {
    await p.setViewportSize({ width, height: 900 }); await clear(); await p.goto(BASE + path); await p.locator('.page-frame.is-read').waitFor({ timeout: 60000 });
    const m = await p.evaluate(sides, ['.page-frame']), side = Math.max(16, (width - 1080) / 2);
    assert.ok(Math.abs(m.left - side) <= 1 && Math.abs(m.right - side) <= 1 && m.wide <= 0, `The learner’s ${path} at ${width}: ${m.left} and ${m.right}, should be ${side}.`);
    if (process.env.WIDTH_SHOTS) await p.screenshot({ path: `${process.env.WIDTH_SHOTS}/learner${path.replace('/', '-')}-${width}.jpg`, type: 'jpeg' });
    // As above: the page finishes loading before the next one opens.
    await p.waitForLoadState('networkidle');
  }
  return s;
}
