// Windows keep their size. Opens windows, side panels and pickers, goes through every tab, choice and
// fold, searches (many, few and no results), clears the search, and measures the outer box each time.
// Used by the journey “Windows keep one size…” in smoke.mjs.
// By hand: node test/window-size.mjs <base url> [name…] prints a table of what moved (SHOTS=<folder> for pictures).
import { pathToFileURL } from 'node:url';

const SKIP = /^(close|minimi[sz]e|pop out|cancel|done|back|next|save|delete|remove|send|sign|copy|share$|download|print|upload|add |make |record|play|stop|open |start|teach|mark|turn off|import$|choose a file|full screen|today|undo)/i;
const box = (el) => el.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10); });
const rest = async (p, ms = 260) => p.waitForTimeout(ms);
// Past the 120 ms in which a window comes in.
const still = (win) => win.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {}))));

/** Everything in a window that changes what is on its page: returns [{ did, from, to }] for what moved it. */
export async function poke(p, win, { max = 40, opened } = {}) {
  // The same window all through, also when another opens over it.
  const mark = 'w' + Math.random().toString(36).slice(2, 8);
  await win.evaluate((e, m) => e.setAttribute('data-measured', m), mark);
  win = p.locator(`[data-measured="${mark}"]`);
  const moved = []; let steps = 0;
  await still(win);
  let from = opened ?? await box(win);
  const look = async (did) => {
    steps++;
    if (!(await win.isVisible().catch(() => false))) return false;
    const to = await box(win);
    if (to.some((n, i) => Math.abs(n - from[i]) > 1)) { moved.push({ did, from, to }); from = to; }
    return true;
  };
  await rest(p, 700); await look('it finished loading');
  // A search: many, few, none, cleared.
  const finds = win.locator('input[type="search"]:visible, [role="combobox"]:is(input):visible, [role="searchbox"]:visible, input[placeholder*="Search"]:visible, input[placeholder*="Find"]:visible');
  for (let i = 0, n = Math.min(await finds.count(), 2); i < n; i++) {
    const f = finds.nth(i); const name = (await f.getAttribute('aria-label')) || (await f.getAttribute('placeholder')) || 'search';
    for (const q of ['a', 'pre', 'zzqx', '']) {
      await f.fill(q, { timeout: 2000 }).catch(() => {}); await rest(p, 420);
      if (!(await look(q ? `search “${q}” (${name})` : `search cleared (${name})`))) return { moved, steps };
    }
  }
  // Tabs, choices, ticks, folds.
  const picks = win.locator(':is([role="tab"], [role="radio"], [aria-pressed], summary, [aria-expanded="false"]:not([aria-haspopup]), input[type="radio"], input[type="checkbox"], [role="switch"]):visible');
  const seen = new Set();
  for (let i = 0; i < max && i < await picks.count(); i++) {
    const el = picks.nth(i);
    const name = await el.evaluate((e) => (e.getAttribute('aria-label') || e.closest('label')?.textContent || e.textContent || e.value || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 40)).catch(() => null);
    if (name === null || seen.has(name) || SKIP.test(name)) continue;
    seen.add(name);
    if (await el.isDisabled().catch(() => true)) continue;
    await el.click({ timeout: 1500, force: false }).catch(() => el.evaluate((e) => e.click()).catch(() => {}));
    await rest(p);
    // A window that opened over it goes again.
    if (await win.evaluate((e) => [...document.querySelectorAll('.wn-back:not(.wn-hidden) .wn')].some((w) => w !== e && e.compareDocumentPosition(w) & 4)).catch(() => false)) { await p.keyboard.press('Escape'); await rest(p); }
    if (!(await look(name))) return { moved, steps, closedBy: name };
  }
  return { moved, steps };
}

/** How each window opens. Each returns the window. */
export function openers({ p, B, demo, menu }) {
  const cls = `${B}/class/${demo.classId}`, lesson = `${cls}/lesson/${demo.itemId}`;
  const wn = () => p.locator('.wn:visible').last();
  const go = async (to) => { await p.goto(to, { waitUntil: 'domcontentloaded' }); };
  const editor = async () => { await go(lesson); await p.locator('.task-list .task-row').first().waitFor({ timeout: 60000 }); await p.locator('.task-editor').first().waitFor(); };
  const doc = async () => { await go(B + '/doc/sd-plan'); await p.getByRole('button', { name: 'Share', exact: true }).waitFor(); await p.locator('.ProseMirror').first().waitFor(); };
  const add = async (what) => { await editor(); await p.getByRole('button', { name: 'Add to task', exact: true }).first().click(); await wn().waitFor(); if (what) { await wn().getByText(what, { exact: true }).first().click(); await rest(p, 1200); } return wn(); };
  // Found with the window's own search, so it is the same wherever the row is.
  const aiOn = () => p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'aiPilot/teacher1'), { enabled: true }); });
  const insert = async (what) => { await add(); await wn().getByRole('combobox').or(wn().getByRole('searchbox')).first().fill(what); await rest(p, 400); await p.keyboard.press('Enter'); await rest(p, 1200); };
  const classMenu = async (item) => { await go(cls); await p.getByRole('button', { name: 'Class actions' }).first().click(); await p.getByRole('menuitem', { name: item }).click(); await wn().waitFor(); return wn(); };
  const lessonMenu = async (item, then) => { await go(cls); await p.getByText('Present perfect: experiences').first().waitFor(); await p.getByRole('button', { name: /^(More|Lesson options|Options|Actions)/ }).last().click(); await p.getByRole('menuitem', { name: item }).first().click(); if (then) await p.getByRole('menuitem', { name: then }).first().click(); await wn().waitFor(); return wn(); };
  const speech = async (item) => { await go(B + '/test/speech/fixture.html?as=teacher'); await p.locator('.sx-menus').getByRole('menuitem', { name: 'Add', exact: true }).click(); await p.getByRole('menuitem', { name: item, exact: true }).click(); await wn().waitFor(); return wn(); };
  const people = async (item) => { await go(B + '/messages'); await p.getByRole('button', { name: /^New/ }).first().click(); await p.getByRole('menuitem', { name: item, exact: true }).click(); await wn().waitFor(); return wn(); };
  let activity, set;
  const hub = async (button) => {
    if (!activity) {
      await go(B + '/resource-hub'); await p.evaluate(async (c) => { const m = await import('/test/hub-fit-seed.ts'); await m.seedFitClasses(c); await m.seedFitHub({ pilot: true }); }, demo.classId);
      await go(B + '/resource-hub'); await p.getByText('Class habits survey').first().click(); await rest(p, 800); activity = new URL(p.url()).searchParams.get('activity');
    }
    await go(`${B}/resource-hub?activity=${activity}`); await p.locator('.hb-pv').waitFor();
    if (button) { await p.locator('.hb-pv').getByRole('button', { name: button }).click(); await rest(p, 900); }
    return wn();
  };
  const cards = async (top, item, sub) => {
    if (!set) set = await p.evaluate(async () => {
      const { doc, setDoc, serverTimestamp } = await import('/test/mock/firestore.ts');
      const flash = { fields: [{ id: 'word', name: 'Expression', type: 'text' }, { id: 'meaning', name: 'Meaning', type: 'text' }, { id: 'example', name: 'Example', type: 'text' }], front: ['word'], back: ['meaning', 'example'], look: { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' }, answers: 'whole' };
      await setDoc(doc({}, 'aiPilot/teacher1'), { enabled: true });
      await setDoc(doc({}, 'sharedDocs/setsize'), { kind: 'flash', owner: 'teacher1', ownerName: 'Elif', title: 'Travel words', path: '', docKey: 'ksetsize', members: {}, memberIds: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), flash });
      for (let i = 0; i < 14; i++) await setDoc(doc({}, `sharedDocs/setsize/cards/c${i}`), { order: i, f: { word: 'word ' + i, meaning: 'its meaning ' + i, example: '' } });
      return 'setsize';
    });
    await go(`${B}/doc/${set}`); await p.locator('.fl-tools').waitFor({ timeout: 30000 }); if (p.viewportSize().width < 700) { await p.getByRole('menuitem', { name: 'Menu', exact: true }).or(p.getByRole('button', { name: 'Menu', exact: true })).first().click(); await p.getByRole('menuitem', { name: top, exact: true }).last().click(); await p.getByRole('menuitem', { name: item }).last().click(); } else await menu(top, item); if (sub) await p.getByRole('menuitem', { name: sub }).last().click(); await wn().waitFor(); return wn();
  };
  return {
    'Add to task': () => add(),
    'Add pictures': () => add('Picture'),
    'Sound or video': async () => { await insert('Sound or video'); await wn().waitFor(); return wn(); },
    'Label': async () => { await editor(); await p.getByRole('button', { name: 'Add a label' }).first().click(); await wn().waitFor(); await rest(p, 700);
      // One press on a ready label puts it on and closes the window, so what can change its size is making one.
      const was = await box(wn()); await wn().getByRole('button', { name: '+ Make a label' }).click(); await rest(p, 500); const is = await box(wn());
      if (is.some((n, i) => Math.abs(n - was[i]) > 1)) throw Error('Make a label moves or resizes the window: ' + JSON.stringify({ was, is })); return wn(); },
    'Announcement': async () => { await go(cls); await p.getByRole('button', { name: 'Class actions' }).first().click(); await p.getByRole('menuitem', { name: 'Send an announcement' }).click(); await wn().waitFor(); return wn(); },
    'Chart': async () => { await insert('Chart'); await wn().waitFor(); return wn(); },
    'Import a task': async () => { await aiOn(); await editor(); await p.locator('.task-insert').last().locator('summary').click(); await wn().getByText('New task', { exact: true }).click(); await p.getByRole('button', { name: 'Import a task' }).last().click(); await rest(p, 500); return wn(); },
    'Keyboard shortcuts': async () => { await editor(); await menu('Help', /shortcuts/i); await wn().waitFor(); return wn(); },
    'Worksheet': async () => {
      const print = async () => { await editor(); await menu('File', /^Print/); await p.getByRole('menuitem', { name: /^Worksheet/ }).last().click(); await wn().waitFor(); };
      await print();
      return p.locator('.ws-dialog');
    },
    'Special characters (lesson)': async () => { await editor(); await p.locator('.task-editor .ProseMirror').first().click(); await menu('Insert', /^Special characters/); await wn().waitFor(); return wn(); },
    'Special characters (Collab)': async () => { await doc(); await menu('Insert', /^Special characters/); await wn().waitFor(); return wn(); },
    'Page setup': async () => { await doc(); await menu('File', /^Page setup/); await wn().waitFor(); return wn(); },
    'Version history (Collab)': async () => { await doc(); await menu('File', /^Version history/); const d = p.getByRole('dialog', { name: 'Version history' }); await d.waitFor(); return d; },
    'Find and replace': async () => { await doc(); await menu('Edit', /^Find and replace/); const d = p.getByRole('dialog', { name: 'Find and replace' }); await d.waitFor(); return d; },
    // Paragraph is a window only where the pane at the right doesn't fit.
    'Paragraph': async () => { const v = p.viewportSize(); await p.setViewportSize({ width: 1080, height: v.height }); await doc(); await p.locator('.ProseMirror').first().click(); await menu('Format', /^Paragraph…/); await wn().waitFor(); await p.setViewportSize(v); await rest(p); return wn(); },
    'Share (Collab)': async () => { await doc(); await p.getByRole('button', { name: 'Share', exact: true }).click(); await wn().waitFor(); return wn(); },
    'Search the menus': async () => { await doc(); await p.keyboard.press('Alt+/'); const d = p.locator('.ms-dialog'); await d.waitFor(); return d; },
    'Class settings': () => classMenu('Class settings'),
    'Invite learners': async () => { await go(cls); await p.locator('.cw-code').click(); await wn().waitFor(); return wn(); },
    'Copy to another class': () => lessonMenu(/^Copy…/, /^To another class/),
    'Lesson recap': () => lessonMenu(/^Lesson recap/),
    'Set a date': () => lessonMenu(/^Set a date/),
    'Share with colleagues (lesson)': () => lessonMenu(/^Share with c/),
    'Make a class': async () => { await go(B + '/classes'); await p.getByRole('button', { name: 'Make a class', exact: true }).first().click(); await wn().waitFor(); return wn(); },
    'Calendar: add': async () => { await go(B + '/timetable'); await p.getByRole('button', { name: /^(\+ )?New/ }).first().click(); await wn().waitFor(); return wn(); },
    'Calendar: time zone list': async () => { await go(B + '/timetable'); await p.getByRole('button', { name: /^(\+ )?New/ }).first().click(); await wn().waitFor(); await wn().getByRole('button', { name: /UTC|GMT|Time zone/i }).first().click(); const l = p.locator('.sel-list:visible').last(); await l.waitFor(); return l; },
    'New chat': () => people('New chat'),
    'New group': () => people('New group'),
    'Templates': async () => { await go(B + '/collab'); await p.getByRole('button', { name: 'More templates', exact: true }).click(); await wn().waitFor(); return wn(); },
    'Move to a folder': async () => { await go(B + '/my-files?show=files'); await p.getByText(/^Term plan/).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Move/ }).first().click(); await wn().waitFor(); return wn(); },
    'Share (My Files)': async () => { await go(B + '/my-files?show=files'); await p.getByText(/^Term plan/).first().click({ button: 'right' }); await p.getByRole('menuitem', { name: /^Share/ }).first().click(); await wn().waitFor(); return wn(); },
    'Search everything (Ctrl+K)': async () => { await go(B + '/classes'); await p.getByRole('button', { name: 'Make a class', exact: true }).first().waitFor(); await p.keyboard.press('Control+k'); const d = p.locator('.sp-back > .sp'); await d.waitFor(); return d; },
    'Make a song': () => speech('Song…'),
    'Make a dialogue': () => speech('Speech…'),
    'Discover': async () => { await go(B + '/classes'); await p.getByRole('button', { name: 'Help', exact: true }).click(); const d = p.getByRole('dialog', { name: 'Help', exact: true }); await d.waitFor(); await d.getByRole('navigation', { name: 'Help views' }).getByRole('button', { name: 'Feature tips', exact: true }).click(); await d.waitFor(); return d; },
    'Resource Hub: activity': () => hub(),
    'Resource Hub: add to a class': () => hub('Add to a class'),
    'Resource Hub: adapt': () => hub('Adapt for my class'),
    'Resource Hub: PDF': () => hub('Download PDF'),
    'Flashcards: import': () => cards('File', /^Import cards/),
    'Flashcards: ask AI': () => cards('Insert', /^Make cards with AI/),
    'Flashcards: fill with AI': () => cards('Insert', /^Fill what/),
    'Flashcards: share with a class': () => cards('File', 'Share', /^With a class/),
    'Link to': async () => { await editor(); await p.locator('.task-editor .ProseMirror li').first().dblclick({ position: { x: 12, y: 10 } }); await p.keyboard.press('Control+k'); const d = p.getByRole('dialog', { name: 'Link', exact: true }); await d.waitFor(); return d; },
    'GIFs': async () => { await p.evaluate(async () => { const { doc, setDoc } = await import('/test/mock/firestore.ts'); await setDoc(doc({}, 'admin', 'gif'), { giphyKey: 'test-giphy-web-sdk-key' }); });
      await p.route('https://api.giphy.com/**', (r) => { const none = /zzqx/.test(r.request().url()), few = /pre/.test(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: none ? [] : Array.from({ length: few ? 2 : 24 }, (_, i) => ({ id: 'cat' + i, title: 'Happy cat', alt_text: 'Happy cat', images: { downsized: { url: 'https://media.giphy.com/media/cat-one/giphy.gif' }, fixed_width_small: { url: 'https://media.giphy.com/media/cat-one/giphy.gif' } } })) }) }); });
      await p.route('https://media.giphy.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=', 'base64') }));
      await go(B + '/messages'); await p.getByRole('searchbox', { name: 'Find a person, group or message' }).fill('Mia'); await p.getByRole('option', { name: /Mia Chan/ }).click(); await p.getByRole('button', { name: 'GIF', exact: true }).click(); const d = p.getByRole('dialog', { name: 'GIFs' }); await d.waitFor(); return d; },
  };
}

/** The journey: each of these windows, by name; throws with what moved it. A window that won't open fails too. */
export async function keepsSize({ p, B, demo, names, max = 14 }) {
  await p.goto(B + '/dev.html?colleagues&as=teacher'); await p.waitForFunction(() => localStorage.mockcolleagues === '1', null, { timeout: 60000 });
  const menu = async (top, item) => { await p.getByRole('menuitem', { name: top, exact: true }).click(); await p.locator('.document-menu-popup').getByRole('menuitem', { name: item }).first().click(); };
  const all = openers({ p, B, demo, menu }), wrong = [];
  for (const name of names) {
    if (!all[name]) throw Error('No such window: ' + name);
    const r = await poke(p, await all[name](), { max });
    if (r.closedBy) wrong.push(`${name} closed at “${r.closedBy}”`);
    for (const m of r.moved) wrong.push(`${name}, ${m.did}: ${m.from.join(' ')} to ${m.to.join(' ')}`);
  }
  if (wrong.length) throw Error('A window changed its size or place while it was open: ' + wrong.join('; '));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import('playwright');
  const [B, ...only] = process.argv.slice(2), [w, h] = (process.env.SIZE || '1280x800').split('x').map(Number);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR || 1) }), p = await c.newPage();
  p.setDefaultTimeout(9000);
  try {
    await p.goto(B + '/dev.html?seed&as=teacher', { timeout: 120000 });
    await p.waitForFunction(() => window.__mockDone && localStorage.mockdemo, null, { timeout: 180000 });
    await p.goto(B + '/dev.html?colleagues&as=teacher'); await p.waitForFunction(() => localStorage.mockcolleagues === '1', null, { timeout: 60000 });
    const demo = await p.evaluate(() => JSON.parse(localStorage.mockdemo));
    const menu = async (top, item) => { await p.getByRole('menuitem', { name: top, exact: true }).click(); await p.locator('.document-menu-popup').getByRole('menuitem', { name: item }).first().click(); };
    for (const [name, open] of Object.entries(openers({ p, B, demo, menu }))) {
      if (only.length && !only.some((o) => name.startsWith(o))) continue;
      try {
        const win = await open(); const r = await poke(p, win);
        console.log(`${r.moved.length ? 'MOVED' : 'steady'} | ${name} | ${r.steps} steps${r.closedBy ? ` (closed by ${r.closedBy})` : ''}`);
        for (const m of r.moved) console.log(`   ${m.did} | ${m.from.join(', ')} | ${m.to.join(', ')}`);
      } catch (e) { console.log(`COULD NOT OPEN | ${name} | ${e.message.split('\n').slice(0, 3).join(' ').slice(0, 220)}`); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/fail-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); }
    }
  } finally { await b.close(); }
}
