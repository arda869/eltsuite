// A survey in several languages (src/surveys/Languages.tsx, SendLanguages.tsx, pageWords.tsx, Translated.tsx). Journeys of
// test/smoke.mjs, joined in surveys-ui.mjs. The server's own code runs behind them; AI is the stand-in in test/mock/survey-words.ts.
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';

const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const until = async (p, ok, what) => { for (let i = 0; i < 80; i++) { if (await ok()) return; await p.waitForTimeout(100); } throw Error(`Not so: ${what}`); };
const read = (p, path) => p.evaluate((k) => JSON.parse(localStorage.getItem('mockfs'))[k], path);
const pick = async (p, label, option) => { await p.getByLabel(label, { exact: true }).first().click(); await p.getByRole('option', { name: option }).click(); };
const FORM = (anonymous) => ({ v: 1, intro: 'It takes two minutes.', layout: 'one', anonymous, sections: [{ id: 's1', title: '', text: '', questions: [
  { id: 'q1', type: 'emoji', prompt: 'How do you feel about the lessons?' },
  { id: 'q2', type: 'multi', prompt: 'What do you want to do more?', options: ['Speaking', 'Listening', 'Reading', 'Writing'], other: true },
  { id: 'q3', type: 'grid', prompt: 'How much do you agree?', rows: ['I speak enough in class', 'The homework helps me'], options: ['Disagree', 'Not sure', 'Agree'] },
  { id: 'q4', type: 'text', prompt: 'What would make the lessons better?' },
] }], end: { title: 'Thank you', text: '' } });
/** A survey file of this teacher, who has said yes to AI, in an organisation that lets AI read survey answers. */
async function made(p, BASE, id, anonymous = false) {
  await p.evaluate(async ([id, form]) => {
    const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), all = JSON.parse(localStorage.getItem('mockfs'));
    await db.doc('aiAgreements/teacher1').set({ answer: 'yes' });
    for (const k of Object.keys(all).filter((k) => /^orgs\/[^/]+$/.test(k))) await db.doc(k).set({ ...all[k], policy: { ...all[k].policy, surveyThemes: true } });
    await db.doc(`sharedDocs/${id}`).set({ owner: 'teacher1', ownerName: 'Arda', kind: 'survey', title: 'What do you think of our lessons?', members: {}, memberIds: [], docKey: id, updatedAt: Date.now(), survey: form });
  }, [id, FORM(anonymous)]);
  await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').first().waitFor();
}
const mineClass = (p) => p.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).find(([k, v]) => /^classes\/[^/]+$/.test(k) && v.teacherId === 'teacher1')[0].split('/')[1]);
const desk = (p, id, data) => p.evaluate(async ([id, data]) => { const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'); return S.surveyDeskFor({ db, caller: { uid: 'teacher1', token: {} }, data: { id, ...data }, now: Date.now() }); }, [id, data]);
const draft = async (p, name) => { await pick(p, 'Add a language', new RegExp(`^${name}`)); const w = p.getByRole('dialog', { name }); await w.getByRole('button', { name: 'Translate with AI' }).click(); await w.locator('[data-state="draft"]').first().waitFor(); return w; };

async function several(s, BASE, axe) {
  const { p, errors } = s, id = 'inlanguages'; await p.goto(`${BASE}/surveys`); await made(p, BASE, id); const langs = async () => (await read(p, `sharedDocs/${id}`)).survey.langs ?? [];
  await p.getByRole('tab', { name: 'Survey', exact: true }).click();
  // AI's draft beside the original: any line can be changed, and one press says that all of it is checked.
  let w = await draft(p, 'Turkish'); await axe(p, 'A translation being checked');
  await w.getByLabel('Turkish for “Speaking”').fill('Konuşma pratiği'); await w.getByRole('button', { name: 'I’ve checked Turkish' }).click(); await w.waitFor({ state: 'detached' });
  await until(p, async () => (await langs())[0]?.checked, 'Turkish is kept'); assert.ok(Object.values((await langs())[0].words).every((x) => x.length === 2), 'no line is still AI’s own');
  w = await draft(p, 'Arabic'); await w.getByRole('button', { name: 'I’ve checked Arabic' }).click();
  // The original changes: only that line is looked at again, and nobody gets a language that isn't ready.
  await p.getByRole('textbox', { name: 'Question 4', exact: true }).fill('What would make our lessons better?'); await p.getByRole('tab', { name: 'Survey', exact: true }).click();
  await p.locator('.svl-langs li').filter({ hasText: 'Turkish' }).getByRole('button').click(); w = p.getByRole('dialog', { name: 'Turkish' }); assert.equal(await w.locator('[data-state="changed"]').count(), 1);
  await w.getByRole('button', { name: 'I’ve checked Turkish' }).click(); await w.getByText(/^The original of 1 line has changed/).waitFor(); await w.getByRole('button', { name: /^Still right/ }).click(); await w.getByText(/^Turkish is ready\./).waitFor(); await w.getByRole('button', { name: 'Close', exact: true }).last().click();
  await p.locator('.svl-langs li').filter({ hasText: 'Arabic' }).getByRole('button').click(); w = p.getByRole('dialog', { name: 'Arabic' }); await w.getByRole('button', { name: /^Still right/ }).click(); await w.getByText(/^Arabic is ready\./).waitFor(); await w.getByRole('button', { name: 'Close', exact: true }).last().click(); await w.waitFor({ state: 'detached' }); await axe(p, 'Languages in the settings');
  await until(p, async () => (await langs()).length === 2 && (await langs()).every((l) => l.checked), 'both are kept');
  // Sent: a language for the class, and a link in another.
  await p.getByRole('button', { name: 'Send', exact: true }).first().click(); const send = p.getByRole('dialog'); await send.locator('.svsh-people input').first().click(); await p.getByRole('option').first().click().catch(() => p.locator('.wpp-pop button').first().click());
  await pick(p, 'The language people see it in', /^English, with Turkish under it$/); await axe(p, 'Send, with languages'); await p.getByRole('button', { name: 'Send the survey' }).click(); await p.getByText(/^Sent to|can answer it now/).waitFor();
  await until(p, async () => (await read(p, `surveys/${id}`)).langs?.start === 'en+tr', 'how it starts');
  await p.getByRole('button', { name: 'A link or QR code' }).click(); await pick(p, 'Who can open it with the link', 'Anyone with the link'); await pick(p, 'The language this link opens in', /^Arabic$/);
  await until(p, async () => (await read(p, `surveys/${id}`)).link?.token, 'the link'); const token = (await read(p, `surveys/${id}`)).link.token;
  // Somebody with no account answers in Arabic, from the right, and changes to Turkish on the way without losing anything.
  const b = await s.ctx.newPage(); await b.setViewportSize({ width: 320, height: 640 }); await b.goto(`${BASE}/dev.html?as=signedout`); await b.waitForFunction(() => window.__mockDone, null, { timeout: 30000 }); await b.evaluate(() => sessionStorage.removeItem('mockuid'));
  await b.goto(`${BASE}/survey/${token}?lang=ar`); await b.locator('.svy-go').waitFor(); const page = () => b.locator('.svy').first().evaluate((e) => [e.closest('[lang]').lang, getComputedStyle(e).direction]);
  assert.deepEqual(await page(), ['ar', 'rtl']); assert.equal(await b.getByRole('radio', { name: 'العربية' }).isChecked(), true); assert.equal(await b.getByText('Start', { exact: true }).count(), 0); assert.ok(await wide(b) <= 0); await axe(b, 'The first page in Arabic, 320 px');
  await b.locator('.svy-name input').fill('Rania'); await b.locator('.svy-go').click(); await b.locator('.svq-opt').nth(3).click(); await b.waitForTimeout(200); await axe(b, 'A question in Arabic'); assert.ok(await wide(b) <= 0);
  await b.locator('.svy-lang select').selectOption('tr'); await b.getByRole('heading', { name: 'Dersler hakkında ne hissediyorsunuz?' }).waitFor(); assert.deepEqual(await page(), ['tr', 'ltr']); assert.equal(await b.getByRole('radio').nth(3).isChecked(), true, 'the answer is still there');
  await b.locator('.svy-nav .svy-go').click(); await b.getByRole('checkbox', { name: 'Konuşma pratiği' }).check({ force: true }); await b.locator('.svy-nav .svy-go').click(); await b.locator('.svq-row').first().getByRole('radio').nth(2).check({ force: true }); await b.locator('.svq-row').nth(1).getByRole('radio').nth(0).check({ force: true }); assert.ok(await wide(b) <= 0); await b.locator('.svy-nav .svy-go').click();
  await b.locator('textarea').fill('Daha çok konuşmak istiyorum.'); await b.getByRole('button', { name: 'Gönder', exact: true }).click(); await b.locator('.svy-nav').waitFor({ state: 'detached' }); await axe(b, 'Sent, in Turkish');
  const row = JSON.parse((await b.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k]) => k.startsWith(`surveys/${id}/packs/`)).map(([, v]) => v), id))[0].rows)[0]; assert.deepEqual([row.l, row.n, row.a.q1, row.a.q2, row.a.q3], ['tr', 'Rania', 3, [0], [2, 0]], 'kept by the place of a choice, whatever the language');
  // Two languages together, as the class has it.
  await b.setViewportSize({ width: 390, height: 844 }); await b.goto(`${BASE}/survey/${token}?lang=en.tr`); await b.getByRole('button', { name: /Start|Başla|Answer|again/ }).first().waitFor().catch(() => {}); assert.ok(await b.locator('.svy-two[lang="tr"]').count() > 0); await axe(b, 'Two languages together'); assert.ok(await wide(b) <= 0); await b.close();
  // A learner of the class has the two together without choosing anything, and can choose one.
  const c = await mineClass(p), l = await s.ctx.newPage(); await l.setViewportSize({ width: 390, height: 844 }); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 });
  await l.goto(`${BASE}/surveys/${id}/answer?c=${c}`); await l.locator('.svy-go').waitFor(); assert.ok(await l.locator('.svy-two[lang="tr"]').count() > 0); await l.locator('.svy-go').click(); await l.locator('.svy-lang select').selectOption('tr'); await l.getByRole('heading', { name: 'Dersler hakkında ne hissediyorsunuz?' }).waitFor(); assert.equal(await l.locator('.svy-two').count(), 0); await l.close();
  assert.equal(errors.length, 0, errors.join('; '));
}

const SAID = ['Daha çok konuşmak istiyorum.', 'Ödevler çok zor.', 'أريد أن أتحدث أكثر.', 'More speaking please', 'Oyunları seviyorum.', 'Dersler çok güzel.', 'More games xyzzy pour moi', 'The lessons are good', 'Más juegos, por favor.'];
async function translated({ p, errors }, BASE, axe) {
  await p.goto(`${BASE}/surveys`); const c = await mineClass(p);
  await p.evaluate(async (c) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); for (let i = 0; i < 9; i++) await db.doc(`classes/${c}/members/seat${i}`).set({ name: `Learner ${i}`, classId: c }, { merge: true }); }, c);
  const answer = (id, list) => p.evaluate(async ([id, list, c]) => { const S = await import('/functions/surveys/core.js'), { adminDb: db } = await import('/test/mock/quiz-admin.ts'), s = (await db.doc(`surveys/${id}`).get()).data(), r = s.rounds.at(-1); for (const [i, t] of list.entries()) await S.surveyDoorFor({ db, uid: `seat${i}`, data: { do: 'send', id, classId: c, answers: { q1: 1 + (i % 4), q2: [i % 4], q3: [i % 3, 1], q4: t }, anonymous: s.anonymous, round: r.n, form: r.form, once: `once-once-once-${i}` }, now: Date.now() }); }, [id, list, c]);
  for (const [id, anonymous] of [['namedwords', false], ['quietwords', true]]) { await made(p, BASE, id, anonymous); await desk(p, id, { do: 'start' }); await desk(p, id, { do: 'to', classes: [c], people: [], org: false }); await answer(id, SAID); }
  await desk(p, 'quietwords', { do: 'stop' });
  // With names: English first, marked as AI's, with what was written beside it, and a retry for one that failed.
  await p.goto(`${BASE}/doc/namedwords?tab=answers`); const q = p.locator('.sva-q').last(); await q.getByText('I want to speak more.').first().waitFor(); assert.equal(await q.getByText('Daha çok konuşmak istiyorum.').count(), 0);
  await q.getByRole('button', { name: 'Show the original' }).first().click(); assert.equal(await q.locator('.svd-was').count(), 1); await until(p, async () => (await q.getByText('We couldn’t translate this one.').count()) === 1, 'three tries, then it says so');
  assert.equal(await q.getByRole('button', { name: 'Try again' }).count(), 1); assert.equal(await q.locator('li, blockquote').filter({ hasText: 'More speaking please' }).getByText('Translated by AI').count(), 0); await axe(p, 'Translated answers');
  const [file] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download a spreadsheet' }).click()]); const book = new ExcelJS.Workbook(); await book.xlsx.readFile(await file.path()); let text = ''; book.eachSheet((x) => x.eachRow((r) => { text += r.values.join('|') + '\n'; }));
  assert.match(text, /\(in English, translated by AI\)\|.*\(as written\)/); assert.match(text, /I want to speak more\.\|Daha çok konuşmak istiyorum\./);
  await p.setViewportSize({ width: 390, height: 844 }); assert.ok(await wide(p) <= 0); await axe(p, 'Translated answers on a phone'); await p.setViewportSize({ width: 1280, height: 900 });
  // On the dashboard it is the same, and reading an original doesn't choose its block.
  await p.goto(`${BASE}/doc/namedwords?tab=dashboard`); const b = p.locator('.dsh-block').filter({ hasText: 'I want to speak more.' }); await b.getByRole('button', { name: 'Show the original' }).first().click(); assert.equal(await b.locator('.svd-was').count(), 1); assert.equal(await p.locator('.dsh-block[data-on]').count(), 0); await axe(p, 'Translated answers on a dashboard');
  // Anonymous: English only, and nothing that says which were translated.
  await p.goto(`${BASE}/doc/quietwords?tab=answers`); await p.getByText(/^If an answer wasn’t in English, AI translated it\./).waitFor(); await p.getByText('The originals are kept back', { exact: false }).waitFor(); const words = await p.locator('body').innerText();
  assert.match(words, /I want to speak more\./); assert.doesNotMatch(words, /istiyorum|juegos|أريد|xyzzy|Translated by AI|Show the original|Turkish|Arabic|Spanish/); await axe(p, 'Translated answers to an anonymous survey');
  await p.goto(`${BASE}/doc/quietwords?tab=dashboard`); await p.locator('.dsh-block').first().waitFor(); assert.doesNotMatch(await p.locator('body').innerText(), /istiyorum|juegos|أريد|xyzzy|Show the original/);
  // Only words left this place, each once, and never plain English.
  const sent = await p.evaluate(() => JSON.parse(localStorage.getItem('mockSurveySaid'))); assert.ok(!sent.some((t) => /More speaking please|The lessons are good|Learner/.test(t)));
  assert.equal(errors.length, 0, errors.join('; '));
}

// The words a survey has in each language here: long ones for German, and from the right for Arabic.
const IN = {
  de: { title: 'Was denkst du über unsere Unterrichtsstunden?', intro: 'Es dauert zwei Minuten.', 'q1.prompt': 'Wie zufrieden bist du mit dem Unterricht?', 'q2.prompt': 'Was möchtest du häufiger machen?', 'q2.o.0': 'Ausspracheübungen', 'q2.o.1': 'Hörverständnis', 'q2.o.2': 'Leseverständnis', 'q2.o.3': 'Rechtschreibung', 'q3.prompt': 'Wie sehr stimmst du zu?', 'q3.r.0': 'Ich spreche genug im Unterricht', 'q3.r.1': 'Die Hausaufgaben helfen mir', 'q3.o.0': 'Stimme nicht zu', 'q3.o.1': 'Unentschieden', 'q3.o.2': 'Stimme vollkommen zu', 'q4.prompt': 'Was würde den Unterricht verbessern?', 'end.title': 'Herzlichen Glückwunsch und Dankeschön' },
  ar: { title: 'ما رأيك في دروسنا؟', intro: 'يستغرق دقيقتين.', 'q1.prompt': 'ما شعورك تجاه الدروس؟', 'q2.prompt': 'ما الذي تريد أن تفعله أكثر؟', 'q2.o.0': 'التحدث', 'q2.o.1': 'الاستماع', 'q2.o.2': 'القراءة', 'q2.o.3': 'الكتابة', 'q3.prompt': 'إلى أي مدى توافق؟', 'q3.r.0': 'أتحدث بما يكفي في الصف', 'q3.r.1': 'الواجب المنزلي يساعدني', 'q3.o.0': 'لا أوافق', 'q3.o.1': 'لست متأكدًا', 'q3.o.2': 'أوافق', 'q4.prompt': 'ما الذي يجعل الدروس أفضل؟', 'end.title': 'شكرًا لك' },
  tr: { title: 'Derslerimiz hakkında ne düşünüyorsunuz?', intro: 'İki dakika sürer.', 'q1.prompt': 'Dersler hakkında ne hissediyorsunuz?', 'q2.prompt': 'Neyi daha çok yapmak istersiniz?', 'q2.o.0': 'Konuşma', 'q2.o.1': 'Dinleme', 'q2.o.2': 'Okuma', 'q2.o.3': 'Yazma', 'q3.prompt': 'Ne kadar katılıyorsunuz?', 'q3.r.0': 'Derste yeterince konuşuyorum', 'q3.r.1': 'Ödevler bana yardımcı oluyor', 'q3.o.0': 'Katılmıyorum', 'q3.o.1': 'Emin değilim', 'q3.o.2': 'Katılıyorum', 'q4.prompt': 'Dersleri ne daha iyi yapar?', 'end.title': 'Teşekkürler' },
};
/** Gives a survey file these languages, each line checked. */
const speaks = (p, id, codes) => p.evaluate(async ([id, all]) => {
  const { adminDb: db } = await import('/test/mock/quiz-admin.ts'), X = await import('/functions/surveys/translation.js'), r = db.doc(`sharedDocs/${id}`), d = (await r.get()).data(); let f = d.survey;
  for (const [code, lines] of Object.entries(all)) { f = X.checkedNow(X.withLines(f, d.title, code, lines), d.title, code); if (!f) throw Error(`${code} isn't finished`); }
  await r.update({ survey: f });
}, [id, Object.fromEntries(codes.map((c) => [c, IN[c]]))]);
/** Nothing is written past the page, past its own button, or under the language button; and no word of a title is broken in two. */
const misfits = (p) => p.evaluate(() => {
  const out = [], root = document.querySelector('.svy'); if (document.documentElement.scrollWidth > innerWidth) out.push('sideways');
  for (const h of root.querySelectorAll('h1, h2')) if (h.offsetParent) {
    const t = document.createTreeWalker(h, 4), r = document.createRange();
    while (t.nextNode()) for (const m of t.currentNode.data.matchAll(/\S+/g)) { r.setStart(t.currentNode, m.index); r.setEnd(t.currentNode, m.index + m[0].length); if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) out.push(`broken: ${m[0]}`); }
  }
  for (const b of root.querySelectorAll('.svq-opt, .svy-go, .svy-back, .svy-langs label')) { const o = b.getBoundingClientRect(); for (const w of b.querySelectorAll('span')) { const i = w.getBoundingClientRect(); if (i.width > 1 && o.width > 1 && (i.left < o.left - 1 || i.right > o.right + 1 || i.left < 0 || i.right > innerWidth)) out.push(`past its button: ${w.textContent}`); } }
  const lang = root.querySelector('.svy-lang')?.getBoundingClientRect(), h = root.querySelector('.svy-q h2')?.getBoundingClientRect(); if (lang && h && lang.bottom > h.top + 1) out.push('the language button is over the question');
  return out;
});
async function everyLook(s, BASE, axe) {
  const { p, errors } = s, id = 'lookslangs'; await p.goto(`${BASE}/surveys`); await made(p, BASE, id); await speaks(p, id, ['de', 'ar', 'tr']); await desk(p, id, { do: 'start' }); await desk(p, id, { do: 'link', on: true }); const token = (await read(p, `surveys/${id}`)).link.token;
  const b = await s.ctx.newPage(); await b.goto(`${BASE}/dev.html?as=signedout`); await b.waitForFunction(() => window.__mockDone, null, { timeout: 30000 }); await b.evaluate(() => sessionStorage.removeItem('mockuid'));
  const ok = async (what, check) => { await b.waitForTimeout(600); assert.deepEqual(await misfits(b), [], what); if (check) await axe(b, what); };
  for (const [n, look] of ['professional', 'paper', 'bold', 'letter'].entries()) {
    await p.evaluate(async ([id, look]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`sharedDocs/${id}`).update({ 'survey.look': look, 'survey.art': 'boat' }); }, [id, look]);
    // Every language in every look, and each look at all three sizes. The reading settings are on for one of them.
    for (const [k, view] of ['de', 'ar', 'en.tr', 'ar.en'].entries()) {
      const width = [320, 390, 1280][(n + k) % 3], reading = k === n; await b.setViewportSize({ width, height: width === 1280 ? 800 : 700 }); await b.goto(`${BASE}/survey/${token}?lang=${view}`); await b.locator(`[data-sv-look="${look}"] .svy-go`).waitFor();
      if (reading) await b.evaluate(() => { const e = document.documentElement; e.classList.add('rd-clear', 'rd-letters', 'rd-lines', 'rd-contrast', 'rd-sized'); e.style.setProperty('--rd-size', '1.25'); e.style.setProperty('--rd-letter', '.05em'); e.style.setProperty('--rd-line', '1.4'); dispatchEvent(new Event('resize')); });
      const what = `${look}, ${view}, ${width} px${reading ? ', reading settings' : ''}`; await ok(`${what}: first page`, true); if (view === 'ar.en') assert.equal(await b.locator('.svy-front .svy-two').evaluate((e) => getComputedStyle(e).textAlign), 'right', 'the second language stands under the first');
      await b.locator('.svy-name input').fill('Elif'); await b.locator('.svy-go').click(); await b.locator('.svq-faces').waitFor(); await b.locator('.svq-opt').nth(3).click(); await ok(`${what}: faces`, true);
      await b.locator('.svy-nav .svy-go').click(); await b.getByRole('checkbox').first().waitFor(); await b.locator('.svq-opt').nth(1).click(); await ok(`${what}: choices`, true);
      await b.locator('.svy-nav .svy-go').click(); await b.locator('.svq-row').first().waitFor(); await ok(`${what}: statements`); await b.locator('.svy-nav .svy-go').click(); await b.locator('textarea').waitFor(); await ok(`${what}: writing`); await b.locator('.svy-nav .svy-go').click(); await b.locator('.svy-end').waitFor(); await ok(`${what}: thank you`, true);
    }
  }
  await b.close(); assert.equal(errors.length, 0, errors.join('; '));
}

/** In a lesson, on paper, as a copy, and from a ready-made survey. */
async function elsewhere(s, BASE, axe) {
  const { p, errors } = s, id = 'langlesson', NAME = 'What do you think of our lessons?'; await p.goto(`${BASE}/surveys`); await made(p, BASE, id); await speaks(p, id, ['tr', 'ar']); await p.reload(); await p.locator('.svc-card').first().waitFor();
  await p.getByRole('button', { name: 'Send', exact: true }).click(); await p.getByRole('dialog', { name: /^Send “/ }).getByRole('button', { name: 'In a lesson' }).click(); await p.getByRole('button', { name: 'Choose a lesson…' }).click();
  const add = p.getByRole('dialog', { name: 'Add to a lesson' }); await add.getByRole('radio', { name: /^New lesson/ }).click(); await add.getByRole('button', { name: 'Add to lesson' }).click(); await p.getByRole('button', { name: 'Open the lesson' }).click(); await p.waitForURL(/\/lesson\//);
  const [, , classId, , itemId] = new URL(p.url()).pathname.split('/'); await p.evaluate(async ([c, i]) => { const { adminDb: db } = await import('/test/mock/quiz-admin.ts'); await db.doc(`classes/${c}/items/${i}`).update({ hidden: false }); }, [classId, itemId]);
  await p.locator('.svl').first().getByText('With names · 4 questions').waitFor(); await until(p, async () => { await p.locator('.svl').first().click(); await p.waitForTimeout(300); return !!(await p.locator('.svl-set').count()); }, 'the survey is chosen'); await p.locator('.svl-set').getByRole('button', { name: 'Ask this class' }).click(); await p.getByRole('button', { name: 'Ask the class', exact: true }).click(); await p.locator('.svl-set').getByText(/^Open\. 0 answers/).waitFor();
  // A learner chooses Turkish over the lesson, leaves it, and comes back to the same language and answer.
  const l = await s.ctx.newPage(); await l.setViewportSize({ width: 390, height: 844 }); await l.goto(`${BASE}/dev.html?as=Mia`); await l.waitForFunction(() => window.__mockDone && !['teacher1', null, ''].includes(sessionStorage.getItem('mockuid')), null, { timeout: 30000 }); await l.goto(`${BASE}/learn/${itemId}`);
  await l.getByRole('button', { name: 'Answer the survey' }).click(); const over = l.getByRole('dialog', { name: NAME }); await over.locator('.svy-langs label').filter({ hasText: /^Türkçe$/ }).click(); await over.getByRole('heading', { name: IN.tr.title }).waitFor(); await axe(l, 'A survey in Turkish over a lesson');
  await over.locator('.svy-go').click(); await over.locator('.svq-opt').nth(3).click(); assert.ok(await wide(l) <= 0); await axe(l, 'A question in Turkish over a lesson'); await over.locator('.svy-nav .svy-back').click(); await over.locator('.svy-leave').click(); await over.waitFor({ state: 'detached' });
  await l.getByRole('button', { name: 'Go on with the survey' }).click(); await over.getByRole('heading', { name: IN.tr.title }).waitFor(); await over.locator('.svy-open .svy-go').click(); assert.ok(await over.getByRole('radio').nth(3).isChecked());
  await over.locator('.svy-nav .svy-go').click(); await over.getByRole('checkbox', { name: 'Konuşma' }).check({ force: true }); await over.locator('.svy-nav .svy-go').click(); for (const r of await over.locator('.svq-row').all()) await r.getByRole('radio').first().check({ force: true }); await over.locator('.svy-nav .svy-go').click(); await over.locator('textarea').fill('Daha çok oyun.'); await over.locator('.svy-nav .svy-go').click();
  await over.locator('.svy-end').waitFor(); await over.locator('.svy-end .svy-go').click(); await over.waitFor({ state: 'detached' }); await l.getByRole('button', { name: 'Change my answers' }).waitFor(); await l.close();
  const row = JSON.parse(Object.entries(await p.evaluate(() => JSON.parse(localStorage.getItem('mockfs')))).find(([k]) => k.startsWith(`surveys/${id}/packs/`))[1].rows)[0]; assert.deepEqual([row.l, row.a.q1, row.a.q2, row.a.q3], ['tr', 3, [0], [0, 0]]);
  // The lesson's worksheet has the survey once, in its own language.
  await p.bringToFront(); await p.getByRole('menubar', { name: 'Lesson menus' }).getByRole('menuitem', { name: 'File', exact: true }).click(); await p.getByRole('menu', { name: 'File', exact: true }).getByRole('menuitem', { name: 'Print', exact: true }).click(); await p.getByRole('menu', { name: 'Print', exact: true }).getByRole('menuitem', { name: /^Worksheet/ }).click(); await p.getByRole('dialog', { name: 'Worksheet' }).waitFor();
  let paper = ''; await until(p, async () => { for (const f of p.frames().slice(1)) { const t = await f.locator('body').innerText().catch(() => ''); if (t.includes('How do you feel about the lessons?')) paper = t; } return !!paper; }, 'the survey is on the worksheet'); assert.match(paper, /Speaking/); assert.doesNotMatch(paper, /Konuşma|التحدث/); await p.keyboard.press('Escape');
  // The dashboard prints with an answer given in Turkish counted beside the rest.
  await p.goto(`${BASE}/doc/${id}?tab=dashboard`); await p.locator('.dsh-block').first().waitFor(); await p.getByRole('button', { name: 'Print and more' }).click(); const [sheet] = await Promise.all([p.waitForEvent('popup'), p.getByRole('menuitem', { name: 'Print', exact: true }).click()]);
  await sheet.locator('.page').first().waitFor(); const printed = await sheet.locator('#pages').innerText(); assert.match(printed, /How do you feel about the lessons\?/); assert.match(printed, /Speaking/); assert.doesNotMatch(printed, /Konuşma|undefined/); await sheet.close();
  // A copy has every language, checked, and nobody's answers.
  await p.goto(`${BASE}/surveys`); const open = p.getByRole('button', { name: /^(More|Actions).*What do you think of our lessons/ }).first(); await open.click(); await p.getByRole('menuitem', { name: 'Make a copy' }).click();
  const copies = () => p.evaluate((id) => Object.entries(JSON.parse(localStorage.getItem('mockfs'))).filter(([k, v]) => /^sharedDocs\/[^/]+$/.test(k) && !k.endsWith('/' + id) && v.kind === 'survey' && v.survey?.langs?.length === 2).map(([k, v]) => ({ id: k.split('/')[1], title: v.title, langs: v.survey.langs })), id);
  await until(p, async () => (await copies()).length === 1, 'the copy'); const [copy] = await copies(), was = (await read(p, `sharedDocs/${id}`)).survey.langs; for (const [i, x] of copy.langs.entries()) { assert.equal(x.code, was[i].code); assert.equal(x.words['q1.prompt'][0], was[i].words['q1.prompt'][0]); } assert.equal(await read(p, `surveys/${copy.id}`), undefined);
  // Its name is new, so only that line is looked at again.
  await p.goto(`${BASE}/doc/${copy.id}`); await p.locator('.svc-card').first().waitFor(); await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.locator('.svl-langs li').filter({ hasText: 'Turkish' }).getByRole('button').click(); const w = p.getByRole('dialog', { name: 'Turkish' }); await w.locator('.svl-check li').first().waitFor(); assert.ok(await w.locator('[data-state="changed"]').count() <= 1); await w.getByRole('button', { name: 'Close', exact: true }).last().click();
  // A ready-made survey is given a language like any other, in its own look.
  await p.goto(`${BASE}/surveys`); await p.getByRole('button', { name: /^End of course/ }).first().click(); await p.waitForURL(/\/doc\//); await p.locator('.svc-card').first().waitFor(); const made2 = new URL(p.url()).pathname.split('/')[2]; await p.getByRole('tab', { name: 'Survey', exact: true }).click();
  const d = await draft(p, 'Turkish'); await d.getByRole('button', { name: 'I’ve checked Turkish' }).click(); await d.waitFor({ state: 'detached' }); await until(p, async () => (await read(p, `sharedDocs/${made2}`)).survey.langs?.[0]?.checked, 'the ready-made survey in Turkish');
  await p.getByRole('button', { name: 'Preview' }).click(); await p.locator('.svy-langs label').filter({ hasText: /^Türkçe$/ }).click(); await p.locator('.svy[lang="tr"]').first().waitFor(); assert.deepEqual(await misfits(p), []); await axe(p, 'The preview of a ready-made survey in Turkish');
  assert.equal(errors.length, 0, errors.join('; '));
}

/** What teachers have now: languages nobody has checked aren't offered, and one that is in a survey already isn't sent. */
async function unchecked(s, BASE, axe) {
  const { p, errors } = s, id = 'onlyenglish'; await p.goto(`${BASE}/surveys`); await made(p, BASE, id); await speaks(p, id, ['tr']);
  await p.evaluate(() => localStorage.setItem('surveyLanguages', 'checked')); await p.goto(`${BASE}/doc/${id}`); await p.locator('.svc-card').first().waitFor();
  await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.locator('.svl-langs li').filter({ hasText: 'Not checked yet' }).waitFor(); assert.equal(await p.getByLabel('Add a language', { exact: true }).count(), 0);
  await p.getByRole('button', { name: 'Preview' }).click(); await p.locator('.svy').first().waitFor(); assert.equal(await p.locator('.svy-langs, .svy-lang').count(), 0);
  // An ordinary survey: what its written answers are read in is still there, and nothing about other languages.
  await p.goto(`${BASE}/surveys`); await made(p, BASE, 'plainone'); await p.getByRole('tab', { name: 'Survey', exact: true }).click(); await p.getByLabel('You read written answers in', { exact: true }).first().waitFor();
  for (const l of ['Written in', 'Add a language']) assert.equal(await p.getByLabel(l, { exact: true }).count(), 0, l);
  assert.equal(await p.getByText('Ask people in more than one language', { exact: false }).count(), 0); await axe(p, 'A survey’s settings with English alone');
  await p.getByRole('button', { name: 'Send', exact: true }).first().click(); await p.getByRole('dialog').waitFor(); assert.equal(await p.getByLabel('The language people see it in', { exact: true }).count(), 0);
  await p.evaluate(() => localStorage.removeItem('surveyLanguages')); assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyLanguageJourneys = {
  'Surveys: a language nobody has checked is not offered and not sent': unchecked,
  'Surveys: other languages in every look, on phones and a computer': everyLook,
  'Surveys: a translated survey in a lesson, on paper, copied and from a ready-made one': elsewhere,
  'Surveys: in several languages, checked by the teacher, and answered in one of them': several,
  'Surveys: written answers are read in English, and nobody is shown by their language': translated,
};
