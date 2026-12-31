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
  // Anonymous: English only, and nothing that says which were translated.
  await p.goto(`${BASE}/doc/quietwords?tab=answers`); await p.getByText(/^If an answer wasn’t in English, AI translated it\./).waitFor(); await p.getByText('The originals are kept back', { exact: false }).waitFor(); const words = await p.locator('body').innerText();
  assert.match(words, /I want to speak more\./); assert.doesNotMatch(words, /istiyorum|juegos|أريد|xyzzy|Translated by AI|Show the original|Turkish|Arabic|Spanish/); await axe(p, 'Translated answers to an anonymous survey');
  await p.goto(`${BASE}/doc/quietwords?tab=dashboard`); await p.locator('.dsh-block').first().waitFor(); assert.doesNotMatch(await p.locator('body').innerText(), /istiyorum|juegos|أريد|xyzzy|Show the original/);
  // Only words left this place, each once, and never plain English.
  const sent = await p.evaluate(() => JSON.parse(localStorage.getItem('mockSurveySaid'))); assert.ok(!sent.some((t) => /More speaking please|The lessons are good|Learner/.test(t)));
  assert.equal(errors.length, 0, errors.join('; '));
}

export const surveyLanguageJourneys = {
  'Surveys: in several languages, checked by the teacher, and answered in one of them': several,
  'Surveys: written answers are read in English, and nobody is shown by their language': translated,
};
