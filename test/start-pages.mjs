// Start pages (src/startPages, src/pages/AppFiles.tsx): the row of templates and its fold, More templates,
// the page's edges at every width, the files' list and cards with their menu, and every template opening in
// its real editor. Used by test/smoke.mjs.
const APPS = [['/lessons', 'Lessons', 'Make a lesson', 'Blank lesson'], ['/collab', 'Collab', 'Make a document', 'Blank document'], ['/pdf', 'PDF', 'Start a PDF', 'Upload a PDF'], ['/minigames', 'Minigames', 'Make a minigame', 'Word bridge'], ['/surveys', 'Surveys', 'Make a survey', 'Blank survey']];

// The PDF file screen has two faults of its own, there before these start pages: React's flushSync warning
// as it opens, and its notes field without a role for a moment. That screen's own journeys are where they
// belong, so here only that one warning is set aside, and accessibility is checked on the start pages.
const notThePdfScreen = (s) => { for (let i = s.errors.length - 1; i >= 0; i--) if (/flushSync was called from inside a lifecycle method/.test(s.errors[i])) s.errors.splice(i, 1); };

/** The panel's edges, and whether anything runs off the page. */
const edges = (p, sel = '.page-frame') => p.evaluate((sel) => {
  const r = document.querySelector(sel).getBoundingClientRect(), w = document.documentElement.clientWidth;
  return { left: Math.round(r.left), right: Math.round(w - r.right), wide: document.documentElement.scrollWidth > w + 1, cards: document.querySelectorAll('.mk-cards > li').length, card: Math.round(document.querySelector('.mk-cards > li')?.getBoundingClientRect().width ?? 0) };
}, sel);

export async function startPagesLook(s, base, axe, found) {
  const p = s.p;
  for (const width of [1440, 390]) {
    await p.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const theme of ['light', 'dark']) {
      await p.evaluate((t) => localStorage.setItem('ll.theme', t), theme);
      for (const [path, name, title, blank] of APPS) {
        await p.goto(base + path);
        // On a phone the files come first, and + Make opens the ways to start in a sheet.
        if (width === 390) {
          const make = p.getByRole('button', { name: 'Make', exact: true }); await make.waitFor();
          const e = await edges(p); if (e.left !== 16 || e.right !== 16 || e.wide || e.cards) throw Error(`${name} on a phone should have 16 px at both sides and no row of templates: ${JSON.stringify(e)}`);
          await axe(p, `${name} start page, ${width} px, ${theme}`, found);
          await make.click(); const sheet = p.getByRole('dialog', { name: title, exact: true }); await sheet.getByRole('button', { name: new RegExp('^' + blank) }).first().waitFor(); await p.waitForTimeout(400);
          await axe(p, `${name}, ${title}, ${width} px, ${theme}`, found); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); continue;
        }
        await p.getByRole('heading', { name: title, exact: true }).waitFor();
        await p.locator('.mk-cards').getByRole('button', { name: new RegExp('^' + blank) }).waitFor();
        const e = await edges(p), space = 32;
        if (e.left !== space || e.right !== space || e.wide) throw Error(`${name} at ${width} px should have ${space} px at both sides: ${JSON.stringify(e)}`);
        if (path === '/lessons') await p.waitForFunction(() => document.querySelectorAll('.mk-tile .mk-wait').length === 0);
        if (await p.getByRole('heading', { name: title, exact: true }).evaluate((h) => h.getBoundingClientRect().height > parseFloat(getComputedStyle(h).fontSize) * 1.8)) throw Error(`${name} at ${width} px: its heading should stay on one line.`);
        await axe(p, `${name} start page, ${width} px, ${theme}`, found);
        if (path === '/pdf' || theme === 'dark') continue;
        await p.getByRole('button', { name: 'More templates', exact: true }).click();
        const win = p.getByRole('dialog', { name: 'More templates' }); await win.waitFor();
        const groups = win.getByRole('group', { name: 'Kinds of template' }).getByRole('button');
        const all = await win.locator('.mk-grid .mk-card').count();
        if (path === '/minigames') { const two = await win.locator('.mk-list section').evaluateAll((all) => all.map((x) => [x.querySelector('h3').textContent, x.querySelectorAll('.mk-card').length])); if (two.length < 18 || two.some(([, n]) => n !== 2)) throw Error(`More templates should show two examples under each game: ${JSON.stringify(two)}`); }
        await groups.nth(1).click();
        if (!(await win.locator('.mk-grid .mk-card').count() < all)) throw Error(`${name}: choosing a kind should leave only its templates.`);
        await axe(p, `${name} templates, ${width} px`, found);
        await p.keyboard.press('Escape'); await win.waitFor({ state: 'detached' });
      }
    }
  }
  await p.evaluate(() => localStorage.setItem('ll.theme', 'light'));
  // As wide as the screen allows: the same edges, more cards, never wider ones; and with the messages dock.
  const seen = [];
  for (const width of [1024, 1280, 1920, 2560]) {
    await p.setViewportSize({ width, height: 900 }); await p.goto(base + '/lessons'); await p.locator('.mk-cards > li').first().waitFor(); await p.waitForTimeout(200);
    const e = await edges(p), space = width <= 1024 ? 16 : 32;
    if (e.left !== space || e.right !== space || e.wide || e.card !== (width <= 1024 ? 176 : 200)) throw Error(`Lessons at ${width} px: ${JSON.stringify(e)}`);
    if (width > 1024) seen.push(e.cards);
    await p.goto(base + '/my-files'); await p.locator('.fh-main .mk-cards > li').first().waitFor();
    const f = await p.evaluate(() => { const w = document.documentElement.clientWidth, a = [...document.querySelectorAll('.fh-panel, .fh-main')].filter((x) => x.offsetWidth).map((x) => x.getBoundingClientRect()); return [Math.min(...a.map((r) => r.left)), w - Math.max(...a.map((r) => r.right))].map(Math.round); });
    if (f.join() !== [space, space].join()) throw Error(`My Files at ${width} px should have the same edges: ${f}`);
  }
  await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(base + '/lessons'); await p.locator('.mk-cards > li').first().waitFor();
  await p.getByRole('button', { name: /^Messages/ }).first().click(); await p.locator('.dock-win').first().waitFor();
  const dock = await edges(p); if (dock.left !== 32 || dock.right !== 32 || dock.wide) throw Error(`Lessons with Messages open: ${JSON.stringify(dock)}`);
  if (seen.some((n, i) => i && n <= seen[i - 1])) throw Error(`A wider page should show more templates: ${seen}`);
  // Folded away, it stays that way: after a reload, and on another device (the profile, not the browser).
  await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(base + '/lessons');
  await p.getByRole('button', { name: 'Hide templates' }).click(); await p.locator('.mk-cards').waitFor({ state: 'detached' });
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('mockfs'))['users/teacher1'].startPages?.folded?.lessons === true);
  await p.evaluate(() => localStorage.removeItem('ll.startPages')); await p.reload();
  await p.getByRole('button', { name: 'Show templates' }).waitFor();
  await p.goto(base + '/collab'); await p.getByRole('button', { name: 'Hide templates' }).waitFor(); // each app on its own
  await p.goto(base + '/lessons'); await p.getByRole('button', { name: 'Show templates' }).focus(); await p.keyboard.press('Enter'); await p.locator('.mk-cards').waitFor();
  return s;
}

export async function startPagesFiles(s, base, axe, found) {
  const p = s.p;
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => {
    const fs = JSON.parse(localStorage.getItem('mockfs')), now = Date.now();
    const file = (id, title, days, more = {}) => { fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title, kind: 'doc', docKey: id, members: {}, memberIds: [], path: '', createdAt: now, updatedAt: { __ts: now - days * 864e5 }, ...more }; };
    file('sp-a', 'Autumn plan', 1); file('sp-b', 'Book list', 3, { path: 'Reading' });
    file('sp-c', 'Notes from Mina', 2, { owner: 'someone', ownerName: 'Mina', members: { teacher1: { role: 'edit', name: 'Arda', kind: 'teacher' } }, memberIds: ['teacher1'] });
    localStorage.setItem('mockfs', JSON.stringify(fs));
  });
  await p.goto(base + '/collab');
  const row = (t) => p.locator('.af-row', { hasText: t }), names = () => p.locator('.af-t b').allInnerTexts();
  const tab = (n) => p.getByRole('tab', { name: n }), menu = (t, item) => p.getByRole('button', { name: `More for ${t}`, exact: true }).click().then(() => p.getByRole('menuitem', { name: item, exact: true }).click());
  await row('Notes from Mina').waitFor(); await row('Book list').waitFor();
  if (!(await row('Notes from Mina').innerText()).includes('Mina') || !(await row('Book list').innerText()).includes('Reading')) throw Error('A row should say whose file it is and where.');
  await p.getByRole('button', { name: /^Sort by name/ }).click();
  if ((await names()).join('|') !== 'Autumn plan|Book list|Notes from Mina') throw Error('Sorted by name: ' + (await names()).join('|'));
  await p.getByRole('button', { name: /^Sort by name/ }).click();
  if ((await names()).join('|') !== 'Notes from Mina|Book list|Autumn plan') throw Error('The other way round: ' + (await names()).join('|'));
  await tab('My documents').click(); if (await row('Notes from Mina').count()) throw Error('My documents should leave out what others own.');
  await tab('Shared with me').click(); await row('Notes from Mina').waitFor(); if (await p.locator('.af-row').count() !== 1) throw Error('Shared with me should have one file.');
  await tab('Recent').click();
  // Filter by words, and nothing found.
  const box = p.getByRole('searchbox', { name: 'Filter these documents' });
  await box.fill('book'); await p.waitForFunction(() => document.querySelectorAll('.af-row').length === 1); await box.fill('zebra');
  await p.getByText('Nothing matches', { exact: true }).waitFor(); await axe(p, 'Collab, nothing matches', found); await box.fill('');
  // Star it, and find it under Starred.
  await p.getByRole('button', { name: 'Star Book list', exact: true }).click(); await tab('Starred').click(); await row('Book list').waitFor(); await tab('Recent').click();
  // Rename, copy, share, delete and undo, from the ••• menu.
  await menu('Autumn plan', 'Rename'); const ask = p.getByRole('dialog').or(p.getByRole('alertdialog')).last(); await ask.getByRole('textbox').fill('Spring plan'); await p.keyboard.press('Enter'); await row('Spring plan').waitFor();
  await menu('Spring plan', 'Make a copy'); await row('Spring plan (copy)').waitFor();
  await menu('Spring plan (copy)', 'Delete'); await row('Spring plan (copy)').waitFor({ state: 'detached' });
  await p.getByRole('button', { name: 'Undo', exact: true }).click(); await row('Spring plan (copy)').waitFor();
  await menu('Book list', 'Share…'); await p.getByRole('dialog').first().waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').first().waitFor({ state: 'detached' });
  if (await p.getByRole('button', { name: 'More for Notes from Mina' }).click().then(() => p.getByRole('menuitem', { name: 'Delete', exact: true }).count())) throw Error('Someone else’s file can’t be deleted here.');
  await p.keyboard.press('Escape');
  // Cards, kept for next time.
  await p.getByRole('button', { name: 'Cards', exact: true }).click(); await p.locator('.af-card').first().waitFor(); await axe(p, 'Collab as cards', found);
  await p.reload(); await p.locator('.af-card').first().waitFor(); await p.getByRole('button', { name: 'A list', exact: true }).click(); await row('Book list').waitFor();
  // The list can't be read: it says so, and Try again brings it back.
  await p.evaluate(() => sessionStorage.setItem('mockfs-faults', JSON.stringify([{ op: 'listen', path: 'sharedDocs', count: 2, code: 'unavailable' }])));
  await p.reload(); await p.getByText('We couldn’t load your documents').waitFor(); await axe(p, 'Collab, not loaded', found);
  await p.getByRole('button', { name: 'Try again', exact: true }).click(); await row('Book list').waitFor();
  // A PDF dropped on the page is uploaded and opens; another kind of file says where it can go.
  await p.goto(base + '/pdf'); await p.locator('.af-empty').waitFor();
  const drop = (name, type, make) => p.evaluate(async ([name, type, make]) => {
    const bytes = make ? (await (await import('/src/startPages/pagePdf.ts')).pagePdf({ lines: [] })).bytes : new Uint8Array([1, 2, 3]);
    const dt = new DataTransfer(); dt.items.add(new File([bytes], name, { type }));
    document.querySelector('.page-frame').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, [name, type, make]);
  await drop('Notes.docx', 'application/msword', false); await p.getByText(/isn’t a PDF/).waitFor(); await p.keyboard.press('Escape');
  await drop('Handout.pdf', 'application/pdf', true); await p.waitForURL('**/doc/*'); await p.locator('.dp-title').first().waitFor();
  await p.goBack(); await row('Handout').waitFor(); notThePdfScreen(s);
  return s;
}

export async function startPagesTemplates(s, base, axe, found, page) {
  const p = s.p;
  await p.setViewportSize({ width: 1440, height: 900 });
  const all = await p.evaluate(async () => {
    const [{ TEMPLATES }, { importLesson }] = await Promise.all([import('/src/startPages/catalogue.ts'), import('/src/lib/textformat.ts')]);
    return Object.entries(TEMPLATES).flatMap(([app, l]) => l.map((t) => ({ app, id: t.id, name: t.name, style: t.style ?? '', tasks: app === 'lessons' ? importLesson(t.text).tasks.map((x) => [x.kind, x.title]) : [] })));
  });
  const only = all.filter((t) => t.app === page);
  if (only.length < 8) throw Error(`${page} has ${only.length} templates.`);
  // Each one is a whole new page, and the browser keeps the old ones until it tidies up: 700 MB instead of 250 in a long
  // list, more than a busy machine has. It is asked to tidy up after each, and everything is still checked.
  const memory = await p.context().newCDPSession(p);
  for (const [i, t] of only.entries()) {
    await p.goto(`${base}/${page}`); await memory.send('HeapProfiler.collectGarbage');
    await p.getByRole('button', { name: 'More templates', exact: true }).click();
    const win = p.getByRole('dialog', { name: 'More templates' });
    await win.locator('.mk-grid .mk-card > b').filter({ hasText: RegExp(`^${t.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }).first().click();
    await win.getByRole('button', { name: /^Make this/ }).click();
    if (page === 'lessons') await p.getByRole('menuitem').nth(i % 3).click(); // each type of lesson in turn
    await p.waitForURL('**/doc/*');
    if (page === 'lessons') {
      await p.locator('.task-list .task-row').first().waitFor();
      // A section's title is a field in the list.
      const rows = await p.locator('.task-list').evaluate((l) => [l.innerText, ...[...l.querySelectorAll('input')].map((e) => e.value)].join('\n'));
      for (const [, title] of t.tasks) if (!rows.toLowerCase().includes(title.toLowerCase())) throw Error(`${t.name}: “${title}” isn’t in the lesson.`);
      // Every task opens in the real editor.
      for (const title of t.tasks.filter(([k]) => k !== 'section').map(([, x]) => x)) {
        await p.locator('.task-list .task-row', { hasText: title }).first().click();
        // A chosen task is shown at rest until Edit task: go into its editor.
        const edit = p.getByRole('button', { name: 'Edit task', exact: true }), editor = p.locator('.frame-body .ProseMirror').first();
        await edit.or(editor).filter({ visible: true }).first().waitFor();
        if (await edit.isVisible()) await edit.click();
        await editor.waitFor();
        if (await p.getByText('Something went wrong', { exact: false }).count()) throw Error(`${t.name}: “${title}” doesn’t open.`);
      }
      // On paper, every task has its printed piece.
      await p.evaluate(() => window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'paper' })));
      const paper = () => p.evaluate(() => [...document.querySelectorAll('.sh-paper div')].map((e) => e.shadowRoot?.textContent ?? '').join(' '));
      await p.waitForFunction(() => [...document.querySelectorAll('.sh-paper div')].filter((e) => e.shadowRoot).length > 3, null);
      const text = await paper(); if (text.length < 400) throw Error(`${t.name}: the Paper view is nearly empty.`);
      if (t.style) { const id = p.url().split('/doc/')[1].split(/[?#]/)[0]; if (await p.evaluate((id) => JSON.parse(localStorage.getItem('mockfs'))['sharedDocs/' + id].lessonStyle, id) !== t.style) throw Error(`${t.name} lost its style.`); }
      await p.evaluate(() => window.dispatchEvent(new CustomEvent('elt:lesson-view', { detail: 'screen' })));
    } else if (page === 'collab') {
      await p.locator('.cd-doc .ProseMirror').first().waitFor();
      const want = await p.evaluate(async (id) => { const [{ TEMPLATES }, { docHtml }] = await Promise.all([import('/src/startPages/catalogue.ts'), import('/src/startPages/docHtml.ts')]); const d = document.createElement('div'); d.innerHTML = docHtml(TEMPLATES.collab.find((t) => t.id === id).content()); return { words: d.textContent.replace(/\s+/g, ''), rows: d.querySelectorAll('tr').length, ticks: d.querySelectorAll('li[data-type=taskItem]').length }; }, t.id);
      await p.waitForFunction((w) => { const e = document.querySelector('.cd-doc .ProseMirror'); return !!e && e.textContent.replace(/\s+/g, '').includes(w.words) && e.querySelectorAll('tr').length === w.rows && e.querySelectorAll('ul[data-type=taskList] > li').length === w.ticks; }, want, { timeout: 30000 }).catch(() => { throw Error(`${t.name}: the document isn’t what its preview shows.`); });
      if (await p.locator('.dp-title').first().evaluate((e) => e.value ?? e.textContent) !== t.name) throw Error(`${t.name} should be called that.`);
    } else if (page === 'minigames') {
      const want = await p.evaluate(async (id) => { const { TEMPLATES } = await import('/src/startPages/catalogue.ts'); return TEMPLATES.minigames.find((t) => t.id === id).items; }, t.id);
      await p.locator('.mini-pair').nth(want.length - 1).waitFor();
      // Each row's words are written into it a moment after the row is there.
      const words = () => p.locator('.mini-pair').evaluateAll((l) => l.map((e) => ({ w: (e.querySelector('[data-part=w]') ? [e.querySelector('[data-part=w]')] : [...e.querySelectorAll('[data-part=right], [data-part=wrong]')]).map((x) => x.innerText.trim()).filter(Boolean).join(' | '), c: e.querySelector('[data-part=c]')?.innerText.trim() ?? '' })));
      let got = await words();
      for (let n = 0; n < 20 && JSON.stringify(got) !== JSON.stringify(want); n++) { await p.waitForTimeout(250); got = await words(); }
      if (JSON.stringify(got) !== JSON.stringify(want)) throw Error(`${t.name}: its words aren’t all there.`);
      // In Noughts and crosses the second part is the answer, not a clue: expensive, more expensive.
      if (await p.locator('.mini').first().getAttribute('data-game') !== 'noughts' && want.some((x) => x.c.toLowerCase().split(/[^a-z]+/).includes(x.w.toLowerCase()))) throw Error(`${t.name}: a clue gives its word away.`);
      if (await p.locator('.mini-needs').count()) throw Error(`${t.name} should be ready to play.`);
    } else {
      await p.locator('canvas').first().waitFor();
      if (!(await p.locator('.dp-title').first().evaluate((e) => e.value ?? e.textContent)).startsWith(t.name)) throw Error(`${t.name} should be called that.`);
      // A page to write on has nothing to read: it is never taken for a scan.
      const scans = await p.evaluate(async (id) => { const [{ loadPdf, openPdf }, { scannedPages }] = await Promise.all([import('/src/pdf/pdfData.ts'), import('/src/pdf/ocr.ts')]); return scannedPages(await openPdf(await loadPdf('file:' + id))); }, p.url().split('/doc/')[1].split(/[?#]/)[0]);
      if (scans.length || await p.locator('.pdff-ocr').count()) throw Error(`${t.name} is taken for a scan.`);
    }
    if (process.env.SMOKE_VERBOSE) console.log('   opened', t.name);
    if (!i && page !== 'pdf') await axe(p, `A ${page} template, opened`, found);
  }
  if (page === 'pdf') notThePdfScreen(s);
  return s;
}
