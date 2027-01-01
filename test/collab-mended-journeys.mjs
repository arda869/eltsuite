// Collab as the people in it see it: who reads the comments, earlier versions, sections, writing together, handing in.
import { seedPdf } from './pdf-edit-journey.mjs';

const need = (ok, what) => { if (!ok) throw new Error(what); };

const ready = async (p) => { await p.waitForFunction(() => document.querySelector('.cd-host .ProseMirror')?.editor && document.querySelector('.save-state, .cd-view, .cd-bar'), null, { timeout: 60000 }); await p.waitForTimeout(700); };
const editor = (p, f, arg) => p.evaluate(`(${f})(document.querySelector('.cd-host .ProseMirror').editor, ${JSON.stringify(arg ?? null)})`);
const T = (text) => ({ type: 'text', text }), P = (text) => ({ type: 'paragraph', content: text ? [T(text)] : [] }), H = (text, level = 1) => ({ type: 'heading', attrs: { level }, content: [T(text)] });
const put = async (p, content) => { await editor(p, (e, c) => { e.commands.setContent({ type: 'doc', content: c }); }, content); await p.waitForTimeout(500); };
/** The cursor (or a selection) in the text, by its words. */
const at = (p, words, len = 0) => editor(p, (e, [w, n]) => { let to = -1; e.state.doc.descendants((x, pos) => { if (to < 0 && x.isText && x.text.includes(w)) to = pos + x.text.indexOf(w); }); if (to < 0) throw new Error('No “' + w + '” in the text'); e.commands.focus(); e.commands.setTextSelection({ from: to, to: to + n }); }, [words, len]);
const newDoc = async (p, BASE, title) => { const id = await p.evaluate(async (title) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Demo Teacher' }, 'doc', title), title); await p.goto(`${BASE}/doc/${id}`); await ready(p); return id; };
const saved = (p) => p.waitForFunction(() => document.querySelector('.save-state')?.dataset.state === 'saved', null, { timeout: 15000 });
const menu = async (p, top, ...path) => {
  await p.getByRole('menuitem', { name: top, exact: true }).click();
  for (const [i, name] of path.entries()) { const m = p.locator('.document-menu-popup').last(); await m.getByRole('menuitem', { name, exact: true }).or(m.getByRole('menuitemcheckbox', { name, exact: true })).or(m.getByRole('menuitemradio', { name, exact: true })).click(); if (i < path.length - 1) await p.locator('.document-submenu').nth(i).waitFor(); }
};
const share = (p, id, members) => p.evaluate(async ([id, members]) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'sharedDocs', id), { members, memberIds: Object.keys(members) }); }, [id, members]);
const picture = async (p, name) => { if (process.env.PICTURES) { await p.waitForTimeout(500); await p.screenshot({ path: `${process.env.PICTURES}${name}.png` }); } };
/** A learner of the demo class, in a tab of their own. */
const learner = async (s, BASE, who = 'Mia') => { const m = await s.ctx.newPage(); await m.goto(`${BASE}/dev.html?as=${who}`); await m.waitForFunction(() => !!window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 60000 }); return m; };
/** Mia in a document on its own, as somebody it is shared with. */
const mate = async (s, BASE, id, role) => { const m = await learner(s, BASE), uid = await m.evaluate(() => sessionStorage.getItem('mockuid')); await share(s.p, id, { [uid]: { role, name: 'Mia', kind: 'learner' } }); await m.goto(`${BASE}/doc/${id}`); await ready(m); return m; };
const SECRET = 'Ken may need more time. Ask Lena first.', OLDER = 'Settled last week';
const comment = async (p, words, text) => { await at(p, words, words.length); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Add a comment', exact: true }).click(); await p.locator('.cx-pop textarea').fill(text); await p.keyboard.press('Enter'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); };

export const collabMendedJourneys = ({ session, BASE }) => ({
  'Collab: somebody who can only view sees no comments, and a class is told when it can read them': async (b) => {
    const s = await session(b), { p, demo } = s, id = await newDoc(p, BASE, 'Spring plan');
    await put(p, [H('Aims'), P('Week one is for introductions.'), P('Week two is about travel.')]);
    await comment(p, 'introductions', SECRET); await comment(p, 'travel', OLDER);
    await p.evaluate(() => { const t = JSON.parse(localStorage.mockrtdb); for (const d of Object.values(t.collab)) for (const c of Object.values(d.c ?? {})) if (c.text === 'Settled last week') Object.assign(c, { resolved: true, resolvedBy: 'teacher1', resolvedAt: Date.now() }); localStorage.mockrtdb = JSON.stringify(t); });
    await saved(p); await p.reload(); await ready(p);
    await p.locator('.cx-dot').first().waitFor(); need(await p.locator('.cx-dot').count() === 1, 'The teacher doesn’t see the open comment');
    // Giving it to a class says so, only when learners could read them.
    await p.getByRole('button', { name: 'Add to a class' }).click(); const win = p.locator('.wn:visible, [role=dialog]:visible').last(); await win.getByText('What learners do').waitFor();
    const line = win.getByText('This document has comments, and learners can read them.'); need(await line.count() === 0, 'The line shows for “Only read it”');
    await win.getByLabel('What learners do').click(); await p.getByRole('option', { name: 'Write in it', exact: true }).click();
    await line.waitFor(); await picture(p, 'add-to-class-with-comments');
    await p.keyboard.press('Escape');
    // A learner who can only view: nothing beside the text, in the bar, in View or on the words.
    await p.evaluate(async ([id, classId]) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'sharedDocs', id), { [`classes.${classId}`]: { role: 'view', name: 'Demo class' } }); }, [id, demo.classId]);
    const m = await learner(s, BASE), uid = await m.evaluate(() => sessionStorage.getItem('mockuid'));
    const look = async (role) => { await share(p, id, { [uid]: { role, name: 'Mia', kind: 'learner' } }); await m.goto(`${BASE}/doc/${id}`); await ready(m); await m.waitForTimeout(600); };
    await look('view'); need((await m.locator('.cd-view').innerText()).includes('introductions'), 'The text isn’t there');
    need(!(await m.locator('body').innerText()).includes('Ken may need') && await m.locator('.cm-mark:visible, .cx-dot, .cd-side:visible, .cd-cmt').count() === 0, 'Somebody who can only view is shown something of the comments'); await picture(m, 'view-only-no-comments');
    await m.getByRole('menuitem', { name: 'View', exact: true }).click(); need(await m.getByText('Show comments and suggestions').count() === 0, 'View offers the comments'); await m.keyboard.press('Escape');
    // Somebody who may comment sees them as before, and stops seeing them the moment they may only view.
    await look('comment'); await m.locator('.cd-host .cm-mark').first().waitFor(); await m.locator('.cm-mark').first().click(); await m.locator('.cx-pop').getByText(SECRET).waitFor();
    await share(p, id, { [uid]: { role: 'view', name: 'Mia', kind: 'learner' } }); await m.locator('.cd-view').waitFor(); await m.waitForTimeout(500);
    need(!(await m.locator('body').innerText()).includes('Ken may need'), 'The comment stays on the page after they may only view');
    return s;
  },
  'Files: somebody who can only view a PDF, a lesson or flashcards opens it with none of its comments': async (b) => {
    const s = await session(b), { p } = s, m = await learner(s, BASE), uid = await m.evaluate(() => sessionStorage.getItem('mockuid'));
    await p.evaluate(async (u) => { const f = await import('/test/mock/firestore.ts'); await f.updateDoc(f.doc({}, 'users', u), { role: 'teacher' }); }, uid); // a colleague, for files only teachers have
    const make = (kind, title) => p.evaluate(async ([kind, title]) => (await import('/src/lib/sharedDocs.ts')).newSharedDoc({ uid: 'teacher1', name: 'Demo Teacher' }, kind, title), [kind, title]);
    for (const kind of ['pdf', 'lesson', 'flash']) {
      const id = kind === 'pdf' ? await seedPdf(p, 'coursebook', 'Market day') : await make(kind, 'Market day');
      await p.evaluate(async ([id, text]) => { const f = await import('/test/mock/firestore.ts'); await f.setDoc(f.doc({}, 'sharedDocs', id, 'comments', 'one'), { by: 'teacher1', name: 'Demo Teacher', text, at: 1 }); }, [id, SECRET]);
      const list = (pg) => (kind === 'pdf' ? pg.getByRole('tab', { name: /^Comments/ }).or(pg.getByRole('button', { name: /^Comments/ })) : pg.locator('.fcm-toggle'));
      const give = (role) => share(p, id, { [uid]: { role, name: 'Mia', kind: 'teacher' } }), shown = (pg) => pg.locator(kind === 'pdf' ? '.pdf-page[data-drawn="1"]' : kind === 'lesson' ? '.frame-inner' : '.fl').first().waitFor({ timeout: 60000 });
      // The owner, and somebody who can comment, read it.
      await give('view'); await p.goto(`${BASE}/doc/${id}`); await shown(p); await list(p).first().click(); await p.getByText(SECRET).first().waitFor();
      // Only viewing: the file is there, and its comments are not asked for, listed or offered.
      await m.goto(`${BASE}/doc/${id}`); await shown(m); await m.waitForTimeout(1200);
      need(await list(m).count() === 0, `${kind}: somebody who can only view is offered the comments`); need(!(await m.locator('body').innerText()).includes('Ken may need'), `${kind}: they read a comment`);
      need(!(await m.evaluate((id) => (globalThis.__listens ?? []).includes(`sharedDocs/${id}/comments`), id)), `${kind}: the page asks for comments it can’t have`); await picture(m, 'view-only-' + kind);
      // The page follows at once when that changes, both ways.
      await give('comment'); await list(m).first().click(); await m.getByText(SECRET).first().waitFor();
      await give('view'); await m.getByText(SECRET).first().waitFor({ state: 'detached' }); await m.waitForTimeout(300); need(await list(m).count() === 0, `${kind}: the comments stay after they may only view`);
    }
    return s;
  },
  'Collab: the document as it was last left is in Version history, and “Changed” is the day of the last change': async (b) => {
    const s = await session(b), { p } = s, id = await newDoc(p, BASE, 'Course notes');
    const versions = () => p.evaluate(() => Object.values(JSON.parse(localStorage.mockrtdb).collab).flatMap((d) => Object.values(d.versions ?? {})).sort((a, b) => a.at - b.at).map((v) => [v.name, v.content]));
    const changed = () => p.evaluate((id) => { const t = JSON.parse(localStorage.mockfs)['sharedDocs/' + id].updatedAt; return typeof t === 'number' ? t : t?.ms ?? t?.__ts ?? t?.seconds * 1000; }, id);
    const write = async (words) => { await p.locator('.cd-host .ProseMirror').click(); await p.keyboard.type(words, { delay: 5 }); await saved(p); };
    const leave = async () => { await p.locator('.app-mark a, .am-icon, .dp-bar a').first().click(); await p.waitForURL('**/collab'); await p.waitForTimeout(500); };
    // A minute's writing, and away: kept.
    await write('Yesterday we planned four weeks.'); await leave();
    let all = await versions(); need(all.length === 1 && all[0][1].includes('four weeks'), 'Leaving kept: ' + JSON.stringify(all));
    // Opened and read only: nothing is added, and the file isn't newer.
    const old = await changed(); await p.waitForTimeout(50);
    await p.goto(`${BASE}/doc/${id}`); await ready(p); await p.locator('.cd-host .ProseMirror').click(); await p.keyboard.press('End'); await p.waitForTimeout(2500); await leave();
    need((await versions()).length === 1, 'Reading the document added a version'); need(await changed() === old, 'Reading the document made the file newer');
    // The window went without a goodbye, and the next day everything is written over and the page opened again.
    await p.evaluate(() => { const t = JSON.parse(localStorage.mockrtdb); for (const d of Object.values(t.collab)) delete d.versions; localStorage.mockrtdb = JSON.stringify(t); });
    await p.goto(`${BASE}/doc/${id}`); await ready(p); await p.locator('.cd-host .ProseMirror').click(); await p.keyboard.press('Control+a'); await p.keyboard.type('Something else', { delay: 5 }); await saved(p); await p.waitForTimeout(2000);
    need(await changed() > old, 'The file doesn’t say it was changed');
    all = await versions(); need(all[0]?.[0] === 'Before new changes' && all[0][1].includes('four weeks'), 'The first change lost the text before it: ' + JSON.stringify(all));
    await p.reload(); await ready(p); await menu(p, 'File', 'Version history…');
    const row = p.locator('.dh-pick', { hasText: 'Before new changes' }); await row.click(); await p.locator('.cd-view').getByText('four weeks').first().waitFor(); await picture(p, 'version-before-new-changes');
    await p.getByRole('button', { name: 'Restore this version' }).click(); await p.getByRole('button', { name: 'Restore', exact: true }).click(); await p.locator('.cd-host .ProseMirror').getByText('Yesterday we planned four weeks.').waitFor();
    return s;
  },
  'Collab: a landscape page in the middle, and every heading stays in both lists': async (b) => {
    const s = await session(b), { p } = s; await newDoc(p, BASE, 'Course plan');
    const h = (t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t }] }), para = (t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
    await editor(p, (e, c) => e.commands.setContent(c), { type: 'doc', content: [{ type: 'toc', attrs: {} }, h('Aims'), para('Say what you did.'), h('Weeks'), para('A wide table.'), h('Materials'), para('Books.')] });
    const start = (words) => editor(p, (e, words) => { let at = 0; e.state.doc.descendants((n, pos) => { if (n.type.name === 'heading' && n.textContent === words) at = pos + 1; }); e.chain().focus().setTextSelection(at).run(); }, words);
    const shape = () => editor(p, (e) => e.getJSON().content.map((n) => n.type === 'docSection' ? [n.attrs.orientation, ...n.content.map((x) => x.content?.[0]?.text ?? '')] : n.content?.[0]?.text ?? n.type));
    await start('Weeks'); await menu(p, 'Insert', 'Break', 'Landscape section from here');
    // Pages come on by themselves, with Undo in the message; nothing is asked first.
    await p.locator('.undo-toast').getByText('Pages are on now').waitFor(); need(!(await p.getByRole('alertdialog').count()), 'Something was asked first');
    await start('Materials'); await menu(p, 'Insert', 'Break', 'Upright pages from here');
    need(JSON.stringify(await shape()) === JSON.stringify(['toc', 'Aims', 'Say what you did.', ['landscape', 'Weeks', 'A wide table.'], ['portrait', 'Materials', 'Books.']]), 'The sections are ' + JSON.stringify(await shape()));
    need(JSON.stringify(await p.locator('.dn-outline .dn-h').allInnerTexts()) === JSON.stringify(['Aims', 'Weeks', 'Materials']), 'The list at the left has ' + await p.locator('.dn-outline .dn-h').allInnerTexts());
    await picture(p, 'landscape-in-the-middle');
    for (let i = 0; i < 4; i++) await p.keyboard.press('Control+z');
    // In a table it says where the cursor can go.
    await editor(p, (e) => { e.chain().focus('end').insertTable({ rows: 2, cols: 2 }).run(); }); await menu(p, 'Insert', 'Break', 'Section break'); await p.getByText('A new section can’t start inside a list, a table or a box.').waitFor();
    return s;
  },
  'Collab: a heading somebody suggests taking out stays in the contents list': async (b) => {
    const s = await session(b), { p } = s; await newDoc(p, BASE, 'Course plan');
    await editor(p, (e, c) => e.commands.setContent(c), { type: 'doc', content: [{ type: 'toc', attrs: {} }, ...['Aims', 'Assessment'].map((t) => ({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: t, ...(t === 'Aims' ? {} : { marks: [{ type: 'suggestDel', attrs: { id: 's1', uid: 't2', name: 'Tomas', at: 1 } }] }) }] }))] });
    const list = p.locator('.cd-host .ProseMirror .toc, .cd-host .ProseMirror [data-toc], .cd-host .ProseMirror .doc-toc').first(); await list.getByText('Aims').waitFor();
    await list.getByText('Assessment').waitFor({ timeout: 4000 });
    return s;
  },
  'Collab: Undo after opening a Word file stops at the file, and its list goes on evenly': async (b) => {
    const s = await session(b), { p } = s;
    const file = await p.evaluate(async () => {
      const [{ docxBlob, EXPORT_DEFAULT }, { LAYOUT_DEFAULT }] = await Promise.all(['/src/collab/export.ts', '/src/collab/documentLayout.ts'].map((f) => import(f))), t = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
      const blob = await docxBlob({ type: 'doc', content: [t('At the market'), { type: 'orderedList', attrs: { listType: '1', start: 1 }, content: ['Who buys fruit?', 'What does it cost?'].map((x, i) => ({ type: 'listItem', content: [{ ...t(x), attrs: { spaceAfter: i ? 10 : 0 } }] })) }] }, 'Lesson', { ...EXPORT_DEFAULT, layout: LAYOUT_DEFAULT });
      return [...new Uint8Array(await blob.arrayBuffer())];
    });
    // Straight from Collab’s own start page.
    await p.goto(BASE + '/collab'); const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Open a Word file' }).click()]);
    await chooser.setFiles({ name: 'Lesson.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(file) });
    await p.getByRole('dialog', { name: 'A Word file' }).getByRole('button', { name: 'Make a Collab document' }).click(); await p.waitForURL('**/doc/**'); await ready(p);
    const text = p.locator('.cd-host .ProseMirror'); await text.getByText('At the market').waitFor();
    await p.keyboard.press('Control+z'); await at(p, 'cost?'); await p.keyboard.press('End');
    await p.keyboard.press('Enter'); await p.keyboard.type('Where is the map?'); await p.keyboard.press('Enter'); await p.keyboard.type('When does it close?'); await p.waitForTimeout(800);
    const gaps = await text.locator('ol > li').evaluateAll((l) => l.slice(1).map((x, i) => Math.round(x.getBoundingClientRect().top - l[i].getBoundingClientRect().bottom + parseFloat(getComputedStyle(x.firstElementChild).marginTop) + parseFloat(getComputedStyle(x).marginTop))));
    need(gaps.length === 3 && new Set(gaps).size === 1, 'The lines of the list are not evenly apart: ' + gaps); await picture(p, 'word-list-goes-on');
    for (let i = 0; i < 12; i++) await p.keyboard.press('Control+z');
    need((await text.innerText()).includes('At the market'), 'Undo emptied the document'); need(!(await text.innerText()).includes('Where is'), 'Undo did nothing');
    return s;
  },
  'Collab: a class writes together, hands in from the document, and the teacher opens what they wrote': async (b) => {
    const s = await session(b), { p, demo } = s, id = await newDoc(p, BASE, 'Group writing');
    const tick = (text) => ({ type: 'taskItem', attrs: { checked: false }, content: [P(text)] });
    await put(p, [H('Write', 2), P('Start here.'), { type: 'table', content: [{ type: 'tableRow', content: ['Part', 'Main idea'].map((t) => ({ type: 'tableHeader', content: [P(t)] })) }, { type: 'tableRow', content: ['Beginning', ''].map((t) => ({ type: 'tableCell', content: [P(t)] })) }] }, { type: 'taskList', content: [tick('We checked our spelling'), tick('Everyone wrote something')] }]); await saved(p);
    // A tick box and its words stand on one line; the lines of the table are the same for everybody.
    const look = (pg) => pg.evaluate(() => { const l = document.querySelector('.ProseMirror ul[data-type=taskList]'), b = l.querySelector('input').getBoundingClientRect(), w = l.querySelector('li > div p').getBoundingClientRect(), th = getComputedStyle(document.querySelector('.ProseMirror th')); return { bullet: getComputedStyle(l).listStyleType, side: w.left > b.right && w.top < b.bottom, head: th.backgroundColor, line: th.borderLeftWidth }; });
    const teachers = await look(p); need(teachers.side && teachers.bullet === 'none', 'The teacher’s own list: ' + JSON.stringify(teachers));
    const item = await p.evaluate(async ([c, id]) => { const [give, { doc, getDoc }] = await Promise.all(['/src/beside/give.ts', '/test/mock/firestore.ts'].map((f) => import(f))); return give.giveDoc({ ...(await getDoc(doc({}, 'sharedDocs', id))).data(), id }, { role: 'edit', scope: 'class' }, { classId: c, className: 'Demo class', topicId: null }); }, [demo.classId, id]);
    const m = await learner(s, BASE); await m.goto(`${BASE}/learn/${item}`); const paper = m.locator('.cd-overlay .ProseMirror'); await paper.getByText('Start here.').waitFor(); await m.waitForTimeout(800);
    need(JSON.stringify(await look(m)) === JSON.stringify(teachers), 'A learner’s view is not the teacher’s: ' + JSON.stringify([await look(m), teachers]));
    await paper.getByText('Start here.').click(); await m.keyboard.press('End'); await m.keyboard.type(' Last summer our class went to a festival.'); await m.waitForTimeout(1500); await picture(m, 'learner-hand-in-beside-the-text');
    await m.locator('.cd-overlay').getByRole('button', { name: 'Hand in', exact: true }).click(); await m.locator('.cd-overlay').waitFor({ state: 'detached' });
    await m.getByRole('dialog').getByRole('button', { name: /^Hand in/ }).click({ timeout: 2500 }).catch(() => {});
    await m.waitForFunction((id) => Object.entries(JSON.parse(localStorage.mockfs)).some(([k, v]) => k.includes('/answers/') && v.itemId === id && v.checked), item); await picture(m, 'learner-handed-in');
    // Opened to read again: the same list, with its boxes.
    await m.locator('.cd-open').click(); const again = m.locator('.cd-overlay :is(.cd-view, .ProseMirror):visible').first(); await again.getByText('We checked our spelling').waitFor(); need(await again.locator('li input[type=checkbox]').count() === 2, 'The tick boxes are gone once it is handed in');
    // Marking: one card, and it opens what they wrote.
    await p.goto(`${BASE}/class/${demo.classId}`); await p.getByText('Mark the answer', { exact: true }).click();
    const w = p.getByRole('dialog', { name: /Mia/ }); await w.waitFor(); await p.waitForTimeout(800); await picture(p, 'marking-one-card');
    const line = (await w.locator('.win-sub').first().innerText()).trim(); need(line === 'Group writing', 'The lesson and its document have one name, and the line says: ' + line);
    need(await w.getByRole('button', { name: 'Open the document', exact: false }).count() === 1, 'There is more than one card for the document');
    const [theirs] = await Promise.all([s.ctx.waitForEvent('page'), w.getByRole('button', { name: 'Open the document' }).click()]); await theirs.getByText('Last summer our class went to a festival.').first().waitFor({ timeout: 60000 }); await theirs.close();
    // A document of their own inside a task, with nothing handed in from it: the card opens the learner’s copy, never a practice one.
    await p.evaluate(async ([c, item]) => { const f = await import('/test/mock/firestore.ts'), list = await f.getDocs(f.collection({}, 'classes', c, 'items', item, 'tasks')), t = list.docs[0], content = t.data().content; for (const n of content.content) { if (n.type === 'collab') n.attrs = { ...n.attrs, scope: 'solo', docKey: 'own-copy' }; if (n.type === 'upload') n.attrs = { ...n.attrs, doc: false }; } await f.updateDoc(f.doc({}, 'classes', c, 'items', item, 'tasks', t.id), { content }); }, [demo.classId, item]);
    await p.reload(); await p.getByText('Mark the answer', { exact: true }).click(); await w.waitFor(); await p.waitForTimeout(800);
    const [own] = await Promise.all([s.ctx.waitForEvent('page'), w.getByRole('button', { name: 'Open the document' }).first().click()]); await own.waitForTimeout(500); need(/own-copy(~|%7E)l/.test(own.url()), 'It opens something else: ' + own.url()); await own.close();
    return s;
  },
  'Collab: somebody who suggests has the comments and no settings, and stays in the cell they were in': async (b) => {
    const s = await session(b), { p } = s, id = await newDoc(p, BASE, 'Plan');
    await put(p, [H('Weeks', 2), { type: 'table', content: [['Week', 'Topic'], ['One', 'Travel']].map((r) => ({ type: 'tableRow', content: r.map((t) => ({ type: 'tableCell', content: [P(t)] })) })) }, H('Assessment', 2), P('Two tests.')]); await saved(p);
    // “/contents” and “/toc” find the contents list.
    await p.locator('.cd-doc .ProseMirror p', { hasText: 'Two tests.' }).click(); await p.keyboard.press('End'); await p.keyboard.press('Enter');
    for (const word of ['toc', 'contents']) { await p.keyboard.type('/' + word); await p.getByText('Table of contents', { exact: true }).first().waitFor(); if (word === 'toc') for (let i = 0; i < 4; i++) await p.keyboard.press('Backspace'); }
    await picture(p, 'slash-contents'); await p.keyboard.press('Enter'); await p.locator('.cd-doc .ProseMirror').getByText('Contents', { exact: true }).first().waitFor(); await saved(p);
    // A new tab has its name ready; Enter goes to its text.
    await p.getByRole('button', { name: 'Add a tab', exact: true }).click(); const name = p.getByRole('textbox', { name: 'Tab name' }); await name.waitFor(); await p.waitForTimeout(700); await p.keyboard.type('Week 2'); await picture(p, 'new-tab-name'); await p.keyboard.press('Enter'); await p.keyboard.type('Plans.');
    await p.locator('.dn-tab.on', { hasText: 'Week 2' }).waitFor(); need(/Plans\./.test(await p.locator('.cd-doc .ProseMirror').first().innerText()), 'The words went somewhere else');
    await saved(p); const c = await mate(s, BASE, id, 'suggest'); await c.locator('.cd-doc .ProseMirror').getByText('Travel').click();
    need(await c.locator('.text-pane').count() === 0, 'Somebody who suggests has the text settings'); need(await c.getByRole('button', { name: 'Add a row' }).count() === 0, 'They have the buttons of the table');
    await picture(c, 'suggesting-in-a-table');
    // A change that isn't of words is left out, and the cursor stays where it was.
    const where = () => c.evaluate(() => { const n = getSelection().anchorNode; return (n.nodeType === 1 ? n : n.parentElement).closest('td, h2')?.textContent; });
    need(await where() === 'Travel', 'It starts in the cell: ' + await where());
    await c.evaluate(async () => { const t = await import('/src/editor/tableOps.ts'), e = document.querySelector('.cd-host .ProseMirror').editor; t.addLines(e, 'row', true); t.setTable(e, { striped: true }); }); await c.getByText(/you can only change the words/).waitFor(); await c.waitForTimeout(300);
    need(await where() === 'Travel', 'The cursor left the cell: ' + await where()); await c.keyboard.type('!'); need(/!/.test(await c.locator('.ProseMirror td').last().innerText()), 'The next letter went somewhere else'); need(await c.locator('.ProseMirror tr').count() === 2, 'A row came');
    return s;
  },
  'Collab: a name in Who wrote what marks their words, and nobody meets themselves after a reload': async (b) => {
    const s = await session(b), { p } = s, id = await newDoc(p, BASE, 'Together');
    await put(p, [P('The start of the story.')]); await saved(p); const c = await mate(s, BASE, id, 'edit'); await c.locator('.cd-doc .ProseMirror').getByText('The start of the story.').click(); await c.keyboard.press('End'); await c.keyboard.type(' Then it rained all day.'); await c.waitForTimeout(1500);
    await c.reload(); await c.getByText('Then it rained').waitFor(); await c.waitForTimeout(2500); need(!(await c.locator('.collaboration-cursor__label').allInnerTexts()).some((t) => /Mia/.test(t)), 'They see a flag of their own');
    // One left by a window that closed long ago is nobody.
    await p.evaluate((id) => { const all = JSON.parse(localStorage.mockrtdb), find = (o) => { for (const [k, v] of Object.entries(o ?? {})) { if (k === 'aw' && Object.keys(v).length > 1) return v; if (v && typeof v === 'object') { const f = find(v); if (f) return f; } } return null; }, aw = find(all.collab); const [k, v] = Object.entries(aw).find(([, x]) => atob(x.a).includes('Mia')); window.__gone = k; v.at -= 600000; localStorage.mockrtdb = JSON.stringify(all); }, id);
    await c.goto('about:blank'); await p.reload(); await p.getByText('Then it rained').waitFor(); await p.waitForTimeout(2000); need(!(await p.locator('.collaboration-cursor__label').allInnerTexts()).some((t) => /Mia/.test(t)), 'Somebody who left is still there');
    // Two people whose colour was the same when they wrote.
    await p.evaluate(() => { const t = JSON.parse(localStorage.mockrtdb); for (const d of Object.values(t.collab)) if (Object.keys(d.who ?? {}).length > 1) for (const w of Object.values(d.who)) w.color = '#9a5b2e'; localStorage.mockrtdb = JSON.stringify(t); }); await p.waitForTimeout(700);
    await p.getByRole('button', { name: /^Comments and suggestions/ }).first().click(); await p.getByRole('button', { name: 'Who wrote what', exact: true }).click();
    await p.locator('.cd-who').getByRole('button', { name: /Mia/ }).click(); await p.locator('.cd-wrote').first().waitFor();
    // Everybody has a colour of their own, in the list, on their words and on their cursor, and on both pages.
    const dots = async (pg) => Object.fromEntries(await pg.locator('.cd-who-row').evaluateAll((l) => l.map((r) => [/Mia/.test(r.textContent) ? 'mia' : 'teacher', getComputedStyle(r.querySelector('.cd-dot')).backgroundColor])));
    const inList = await dots(p); need(inList.mia && inList.teacher && inList.mia !== inList.teacher, 'Two people have one colour: ' + JSON.stringify(inList));
    await c.goto(`${BASE}/doc/${id}`); await c.getByText('Then it rained').click(); const flag = p.locator('.collaboration-cursor__label', { hasText: 'Mia' }); await flag.waitFor();
    need(await flag.evaluate((e) => getComputedStyle(e).backgroundColor) === inList.mia, 'Her cursor is another colour than her words'); need(await p.locator('.cd-avatar[aria-label^="Mia"]').first().evaluate((e) => getComputedStyle(e).backgroundColor) === inList.mia, 'Her circle is another colour');
    await p.getByText('The start of the story.').click(); const other = c.locator('.collaboration-cursor__label').first(); await other.waitFor(); need(await other.evaluate((e) => getComputedStyle(e).backgroundColor) === inList.teacher, 'The teacher’s cursor is another colour on her page');
    need((await p.locator('.cd-wrote').allInnerTexts()).join('').trim() === 'Then it rained all day.', 'Other words are marked: ' + await p.locator('.cd-wrote').allInnerTexts()); await picture(p, 'who-wrote-what'); await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await picture(p, 'who-wrote-what-dark'); await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await p.locator('.cd-who').getByRole('button', { name: /Mia/ }).click(); need(await p.locator('.cd-wrote').count() === 0, 'They stay marked');
    return s;
  },
});
