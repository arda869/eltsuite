import { chromium } from 'playwright';
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
// Sentence train, Bug hunt and Echo cave, played on the page made for games (minigames.html): each in its world and
// plain, on the sizes that matter, one hunt shared by a computer and a phone, and what the teacher sets.
//   node test/minigames-words.mjs [port] [part of a journey's name]
const port = Number(process.argv[2]) || 5940, only = process.argv[3] ?? '';
const server = await createServer({ configFile: 'test/vite.config.ts', logLevel: 'error', server: { port, strictPort: true } });
await server.listen();
const base = `http://localhost:${port}`, axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const WAIT = 60000, failed = [];
let errors = [];
const open = async (query, { plain = false, size = [900, 700], ctx, calm = false } = {}) => {
  const c = ctx ?? await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: calm ? 'reduce' : 'no-preference' }), p = await c.newPage();
  p.setDefaultTimeout(WAIT); p.on('pageerror', (e) => errors.push(e.message)); if (ctx) await p.setViewportSize({ width: size[0], height: size[1] });
  // The plainest drawing: these are journeys, not pictures. A browser here has no voice of its own.
  await p.addInitScript((x) => { window.__miniQuality = 0; if (x) window.__miniPlain = true; const start = AudioBufferSourceNode.prototype.start; window.played = 0; AudioBufferSourceNode.prototype.start = function (...a) { if (Math.abs((this.buffer?.duration ?? 0) - 0.2) < 0.002) window.played++; return start.apply(this, a); }; }, plain);
  await p.goto(`${base}/test/minigames.html?${query}`); return p;
};
const play = async (p) => { await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.locator('.mini.is-on').waitFor(); };
const until = async (p, f, what, ms = WAIT) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw Error(`Waited for: ${what}. It last said “${await p.locator('p.mini-said').innerText().catch(() => '')}”.`); await p.waitForTimeout(60); } };
const lives = async (p) => Number((await p.locator('.mini-lives').getAttribute('aria-label')).split(' ')[0]);
const count = (p) => p.locator('.mini-facts').innerText();
const hit = (p, name) => p.locator('.mini-hits').getByRole('button', { name, exact: true });
const press = async (p, name) => { const b = hit(p, name).first(); await b.waitFor(); await b.dispatchEvent('click', { detail: 0 }); };
const says = (p, words) => until(p, async () => (await p.locator('p.mini-said').innerText()).includes(words), `it to say “${words}”`);
// How many times a recording was played: the test page's recordings last a fifth of a second (minigames-page.tsx).
const played = (p) => p.evaluate(() => window.played);
const log = (p) => p.evaluate(() => window.miniLog.filter((x) => 'ok' in x).map((x) => [x.word, x.said, x.ok]));
const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
const axe = async (p, where) => {
  await p.evaluate(axeSource);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
  if (r.violations.length) throw Error(`${where}: ${r.violations.map((v) => `${v.id} (${v.nodes.map((n) => n.target).join(', ')})`).join('; ')}`);
};
const q = (game, words, more = '') => `game=${game}&words=${encodeURIComponent(words)}${more}`;
const LONG = 'My younger sister often goes to the cinema with friends on Saturdays.';
const TRAIN = q('train', 'At home she often reads. / She often reads at home.:What does she do?|I like tea.:', '&rush=0');
const BUGS = q('bugs', 'My sister goes to school by bus.:My sister go school by the bus.|I am a boy.:I am boy.');
const ECHO = q('echo', 'She lives in Rome.:|I like tea.:', `&recorded=${encodeURIComponent('She lives in Rome.|I like tea.')}`);

const journeys = {
  'Sentence train: words in order, by hand and by key': async () => {
    const p = await open(TRAIN); await play(p); await p.locator('.mini-plate', { hasText: 'What does she do?' }).waitFor();
    // Nothing on the platform shows which word is first.
    await hit(p, 'at').waitFor(); await axe(p, 'Sentence train');
    await press(p, 'reads'); await until(p, async () => (await lives(p)) === 2, 'one try gone'); await says(p, 'reads is not next');
    // The other order the teacher gave.
    await press(p, 'she'); await until(p, async () => !(await hit(p, 'she').count()), 'the first carriage to be coupled'); await p.keyboard.press('o'); await until(p, async () => !(await hit(p, 'often').count()), 'the second to be coupled');
    // Dragged to the train, and let go beside it.
    const from = await hit(p, 'reads').boundingBox(), f = await p.locator('.mini-frame').boundingBox(), drag = async (x, y) => { const b = await hit(p, 'reads').boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2 + 24, b.y, { steps: 3 }); await p.mouse.move(x, y, { steps: 6 }); await p.mouse.up(); };
    await drag(f.x + f.width * 0.4, f.y + f.height * 0.95); await p.waitForTimeout(400); if (!(await hit(p, 'reads').count())) throw Error('A carriage let go beside the train goes back.');
    if (!from) throw Error('The carriage has no place.');
    await drag(f.x + f.width * 0.4, f.y + f.height * 0.3); await until(p, async () => !(await hit(p, 'reads').count()), 'the dragged carriage to be coupled');
    await press(p, 'at'); await press(p, 'home');
    await says(p, 'Right. At home she often reads.');
    if (!(await p.locator('.mini-facts').innerText()).includes('1 / 2')) throw Error('The next sentence came before the train had left.');
    await until(p, async () => (await count(p)).includes('2 / 2'), 'the second sentence'); if (await lives(p) !== 3) throw Error('Every sentence has its own tries.');
    for (const w of ['I', 'like', 'tea']) await press(p, w);
    await p.getByRole('dialog', { name: 'Your result' }).waitFor(); await p.locator('.mini-card').getByText('2 of 2 right').waitFor(); await axe(p, 'The result of Sentence train');
    same(await log(p), [['At home she often reads.', 'reads', false], ['At home she often reads.', 'At home she often reads.', true], ['I like tea.', 'I like tea.', true]], 'What the teacher reads');
  },
  'Sentence train: the train leaves without the sentence': async () => {
    const p = await open(q('train', 'She sings.:|I like tea.:') + '&capitals=1'); await play(p); await hit(p, 'She').waitFor(); await press(p, 'She');
    await says(p, 'The train leaves soon.'); await says(p, 'The answer is She sings.'); if (await p.locator('.mini-hit').count()) throw Error('Nothing can be coupled once it has left.');
    await until(p, async () => (await count(p)).includes('2 / 2'), 'the next sentence');
  },
  'Bug hunt: a wrong catch, a wrong choice, then every mistake mended': async () => {
    const p = await open(BUGS); await play(p); await p.locator('.mini-plate', { hasText: 'Find 3 mistakes and correct them.' }).waitFor(); await hit(p, 'go').waitFor(); await axe(p, 'Bug hunt');
    // Words without a mistake: one with a bug costs a try, one without costs nothing.
    let fine = ''; for (const w of ['My', 'sister', 'by', 'bus']) { await press(p, w); await p.waitForTimeout(250); if ((await lives(p)) === 2) { fine = w; break; } if (!(await p.locator('p.mini-said').innerText()).startsWith('No bug on ')) throw Error(`${w} says nothing.`); }
    if (!fine) throw Error('No bug sits on a word that is fine, so every bug gives a mistake away.');
    await press(p, 'go'); await hit(p, 'goes').waitFor(); if (await p.locator('.mini-hit[data-point^=o]').count() !== 4) throw Error('There are four choices.');
    const wrong = (await p.locator('.mini-hit[data-point^=o]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')))).find((w) => w !== 'goes');
    await press(p, wrong); await until(p, async () => (await lives(p)) === 1, 'another try gone'); await until(p, async () => !(await hit(p, wrong).count()), 'the choice that was tried to go');
    await press(p, 'goes'); await until(p, async () => !(await hit(p, 'go').count()), 'the text to change');
    await press(p, 'the'); await press(p, 'Take it out'); await until(p, async () => !(await hit(p, 'the').count()), 'the extra word to go');
    await press(p, 'school'); await press(p, 'to school'); await says(p, 'Right. My sister goes to school by bus.');
    await until(p, async () => (await count(p)).includes('2 / 2'), 'the second text'); await p.locator('.mini-plate', { hasText: 'Find the mistake and correct it.' }).waitFor();
    same(await log(p), [['My sister goes to school by bus.', fine, false], ['My sister goes to school by bus.', `go → ${wrong}`, false], ['My sister goes to school by bus.', 'My sister goes to school by bus.', true]], 'What the teacher reads');
  },
  'Echo cave: hear it once, then build it': async () => {
    const p = await open(ECHO); await play(p); await hit(p, 'Listen').waitFor(); await axe(p, 'Echo cave');
    if (await played(p)) throw Error('It is said before anybody asks.'); if (await p.locator('.mini-hit').count() !== 1) throw Error('The words are there before anybody has listened.');
    const read = await p.locator('.mini').innerText(); if (/lives|Rome/.test(read)) throw Error('The sentence is written before it is heard: ' + read);
    await p.keyboard.press(' '); await hit(p, 'Rome').waitFor(); await until(p, async () => (await played(p)) === 1, 'the recording to be played');
    if (await p.locator('.mini-hits [data-point=listen]').count()) throw Error('It can be heard once.');
    await press(p, 'Rome'); await until(p, async () => (await lives(p)) === 2, 'one try gone');
    for (const w of ['she', 'lives', 'in', 'Rome']) await press(p, w);
    await says(p, 'Right. She lives in Rome.'); await until(p, async () => (await played(p)) === 2, 'the finished sentence to be read aloud'); await until(p, async () => (await count(p)).includes('2 / 2'), 'the second sentence'); await hit(p, 'Listen').waitFor();
    same(await log(p), [['She lives in Rome.', 'Rome', false], ['She lives in Rome.', 'She lives in Rome.', true]], 'What the teacher reads');
    // Twice, when the teacher says so; and with no sound it is written on the wall for a moment instead.
    const t = await open(ECHO + '&plays=2&sound=0'); await play(t); await press(t, 'Listen'); await hit(t, 'Listen again, 1 left').waitFor(); await press(t, 'Listen again, 1 left'); await until(t, async () => !(await t.locator('.mini-hits [data-point=listen]').count()), 'the second time to be the last');
    await hit(t, 'she').waitFor(); if (await played(t)) throw Error('Sound is off, and a recording was played.');
  },
  'One hunt on a computer and a phone': async () => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } }), url = (me) => `${BUGS}&share=hunt&people=Mia,Ken,Ana&me=${me}`;
    const mia = await open(url('Mia'), { ctx }), ken = await open(url('Ken'), { ctx, size: [390, 844] }); await play(mia); await ken.locator('.mini.is-on').waitFor(); await hit(ken, 'go').waitFor();
    // The same things to press on both, by the same ids, so a pointer on one shows on the same thing on the other. A phone
    // held upright has them in other places; two wide screens have them in the same ones.
    const things = (p) => p.locator('.mini-hit').evaluateAll((all) => all.map((e) => e.dataset.point + ' ' + e.getAttribute('aria-label')).sort());
    const places = (p) => p.evaluate(() => { const f = document.querySelector('.mini-frame').getBoundingClientRect(); return [...document.querySelectorAll('.mini-hit')].map((e) => { const b = e.getBoundingClientRect(); return [e.dataset.point, e.getAttribute('aria-label'), ...[(b.x - f.x) / f.width, (b.y - f.y) / f.height, b.width / f.width].map((n) => Math.round(n * 50))].join(' '); }); });
    same(await things(ken), await things(mia), 'What there is on the phone');
    await press(mia, 'go'); await hit(ken, 'goes').waitFor(); same(await things(ken), await things(mia), 'The choices on the phone');
    // Ken chooses for the mistake Mia opened, and Mia mends another one.
    await press(ken, 'goes'); await until(mia, async () => !(await hit(mia, 'go').count()), 'Ken’s word on Mia’s screen');
    await press(mia, 'the'); await press(mia, 'Take it out'); await until(ken, async () => !(await hit(ken, 'the').count()), 'Mia’s change on the phone');
    // Somebody who comes late sees the text as it is now.
    const ana = await open(url('Ana'), { ctx, size: [844, 390] }); await ana.getByRole('button', { name: /^(Play|Carry on)$/ }).click().catch(() => {}); await hit(ana, 'goes').waitFor(); if (await hit(ana, 'the').count() || await hit(ana, 'go').count()) throw Error('A late screen shows an old text.');
    same(await places(ana), await places(mia), 'Where things are on the late screen');
    await press(ana, 'school'); await press(ken, 'to school');
    for (const p of [mia, ken, ana]) await until(p, async () => (await count(p)).includes('2 / 2'), 'the second text on every screen');
    const kept = await ana.evaluate(() => window.miniPlay().a[0]); same([kept.r, kept.d, kept.p, kept.n ?? 0], [1, 7, 3, 0], 'What came of it');
    await ctx.close();
  },
  'The plain versions': async () => {
    const t = await open(TRAIN, { plain: true, size: [320, 568] }); await play(t); await axe(t, 'Sentence train, plain'); const b = (p, name) => p.locator('.mini-choices').getByRole('button', { name, exact: true });
    await b(t, 'home').click(); await until(t, async () => (await lives(t)) === 2, 'one try gone'); for (const w of ['at', 'home', 'she', 'often', 'reads']) await b(t, w).click(); await t.locator('.mini-line', { hasText: 'At home she often reads.' }).waitFor(); await until(t, async () => (await count(t)).includes('2 / 2'), 'the next sentence');
    const h = await open(BUGS, { plain: true, size: [320, 568] }); await play(h); await axe(h, 'Bug hunt, plain'); const word = (w) => h.getByRole('group', { name: 'The sentence' }).getByRole('button', { name: new RegExp(`^${w}(, with a bug)?$`) });
    await word('go').click(); await axe(h, 'Bug hunt, plain, with its choices'); await b(h, 'goes').click(); await word('the').click(); await b(h, 'Take it out').click(); await word('school').click(); await b(h, 'to school').click(); await until(h, async () => (await count(h)).includes('2 / 2'), 'the next text');
    const e = await open(ECHO + '&sound=0', { plain: true, size: [320, 568] }); await play(e); await axe(e, 'Echo cave, plain'); if (await e.getByText('She lives').count()) throw Error('The sentence is written before anybody listens.');
    await e.getByRole('button', { name: 'Listen' }).click(); await e.getByText('She lives in Rome.').waitFor(); await e.getByText('She lives in Rome.').waitFor({ state: 'detached' }); for (const w of ['she', 'lives', 'in', 'Rome']) await b(e, w).click(); await until(e, async () => (await count(e)).includes('2 / 2'), 'the next sentence');
  },
  'Less motion holds still': async () => {
    for (const [query, name] of [[TRAIN, 'reads'], [BUGS, 'go']]) {
      const p = await open(query, { calm: true, size: [390, 844] }); await play(p); await hit(p, name).waitFor();
      const at = () => p.locator('.mini-hit').evaluateAll((l) => l.map((e) => JSON.stringify(e.getBoundingClientRect()))); const a = await at(); await p.waitForTimeout(1000); same(await at(), a, 'What can be pressed'); await press(p, name);
    }
  },
  'Three looks: the same words, places, tries and score': async () => {
    // Where everything to press is, as parts of the frame; bugs and bubbles move a little, so the looks a moment apart differ by less than that.
    const at = (p) => p.evaluate(() => { const f = document.querySelector('.mini-frame').getBoundingClientRect(); return [...document.querySelectorAll('.mini-hits [data-point]')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.point, e.getAttribute('aria-label') ?? e.innerText, (r.x + r.width / 2 - f.x) / f.width, (r.y + r.height / 2 - f.y) / f.height, r.width / f.width, r.height / f.height]; }).sort((a, b) => (a[0] < b[0] ? -1 : 1)); });
    for (const [name, query, first, wrong] of [['Sentence train', TRAIN, 'she', 'reads'], ['Bug hunt', BUGS, 'My', ''], ['Echo cave', ECHO, 'Listen', 'Rome']]) {
      const seen = [];
      for (const look of ['young', 'adult', 'simple']) {
        const p = await open(`${query}&look=${look}`); await play(p); await hit(p, first).first().waitFor();
        if (await p.locator('.mini').getAttribute('data-look') !== look) throw Error(`${name} is not in its ${look} look.`);
        if (first === 'Listen') { await press(p, 'Listen'); await hit(p, wrong).waitFor(); } await p.waitForTimeout(1500);
        const places = await at(p);
        // A word that is fine and has a bug costs a try; which ones have a bug is the same for everyone.
        if (wrong) await press(p, wrong); else for (const w of ['My', 'sister', 'by', 'bus']) { await press(p, w); await p.waitForTimeout(250); if ((await lives(p)) === 2) break; }
        await until(p, async () => (await lives(p)) === 2, 'one try gone');
        seen.push({ places, log: await log(p), fact: await count(p) }); await axe(p, `${name}, ${look}`); await p.context().close();
      }
      const [y, ...others] = seen; for (const [i, a] of others.entries()) { const look = ['adult', 'simple'][i]; same(a.places.map((x) => x.slice(0, 2)), y.places.map((x) => x.slice(0, 2)), name + ': what can be pressed'); same(a.log, y.log, name + ': what the teacher reads'); same(a.fact, look === 'simple' ? y.fact.slice(y.fact.indexOf('Score')) : y.fact, name + ': the score');
      a.places.forEach((x, i) => x.slice(2).forEach((v, k) => { if (Math.abs(v - y.places[i][k + 2]) > 0.03) throw Error(`${name}: “${x[1]}” is somewhere else in the ${look} look: ${x} and ${y.places[i]}`); })); }
    }
  },
  'Every size: in the frame, big enough, nothing scrolls': async () => {
    const long = [q('train', LONG + ':', '&rush=0'), q('bugs', `${LONG}:${LONG.replace('goes', 'go').replace(' the', '')}`), q('echo', LONG + ':')];
    for (const query of long) for (const size of [[320, 568], [390, 844], [667, 375], [844, 390], [768, 1024], [1440, 900]]) {
      const p = await open(query, { size, calm: true }), where = `${query.slice(5, 11)} at ${size.join(' by ')}`; await play(p); if (query.includes('=echo')) await press(p, 'Listen'); if (query.includes('=bugs')) await press(p, 'go');
      await until(p, async () => (await p.locator('.mini-hit').count()) >= 12, 'every word', 90000); await p.waitForTimeout(300);
      const seen = await p.evaluate(() => {
        const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, n: e.getAttribute('aria-label') }; }, d = document.documentElement;
        return { hits: [...document.querySelectorAll('.mini-hit')].map(r), frame: r(document.querySelector('.mini-frame')), hud: [...document.querySelectorAll('.mini-plate, .mini-pill')].map(r), box: r(document.querySelector('.mini')), across: d.scrollWidth - d.clientWidth };
      });
      if (seen.across > 0) throw Error(`${where} scrolls sideways.`);
      for (const h of seen.hits) {
        if (h.w < 43.5 || h.h < 43.5) throw Error(`${where}: ${h.n} is ${h.w} by ${h.h}.`);
        if (h.l < seen.frame.l - 1 || h.r > seen.frame.r + 1 || h.t < seen.frame.t - 1 || h.b > seen.frame.b + 1) throw Error(`${where}: ${h.n} leaves the frame.`);
        for (const o of seen.hits) if (o !== h && h.l < o.r - 2 && o.l < h.r - 2 && h.t < o.b - 2 && o.t < h.b - 2) throw Error(`${where}: ${h.n} and ${o.n} are on top of each other.`);
      }
      for (const h of seen.hud) {
        if (h.l < seen.box.l - 1 || h.r > seen.box.r + 1 || h.t < seen.box.t - 1 || h.b > seen.box.b + 1) throw Error(`${where}: part of the bar is cut off: ${JSON.stringify(h)}`);
        if (h.l < seen.frame.r - 1 && h.r > seen.frame.l + 1 && h.t < seen.frame.b - 1 && h.b > seen.frame.t + 1) throw Error(`${where}: the bar covers the frame.`);
      }
      if (Math.abs(seen.frame.w / seen.frame.h - (size[0] < 620 && size[1] > size[0] ? 3 / 4 : 4 / 3)) > 0.02) throw Error(`${where}: the frame is ${seen.frame.w} by ${seen.frame.h}.`);
      // (On a tablet held upright, the part of the page a game stands in is wider than it is high.)
      // Turned on its side, the game goes on with the same words, all of them in the frame. Turned back as well.
      if (size[0] === 390) for (const [width, height, how] of [[844, 390, 'side'], [390, 844, 'tall']]) {
        await p.setViewportSize({ width, height }); await p.locator(`.mini.is-${how}.is-on`).waitFor(); await p.waitForTimeout(400);
        const f = await p.locator('.mini-frame').boundingBox(), hits = await p.locator('.mini-hit').evaluateAll((all) => all.map((e) => { const b = e.getBoundingClientRect(); return { n: e.getAttribute('aria-label'), l: b.left, t: b.top, r: b.right, b: b.bottom }; }));
        same(hits.map((h) => h.n).sort(), seen.hits.map((h) => h.n).sort(), `${where}, turned: what there is to press`);
        for (const h of hits) if (h.l < f.x - 1.5 || h.r > f.x + f.width + 1.5 || h.t < f.y - 1.5 || h.b > f.y + f.height + 1.5) throw Error(`${where}: turned, ${h.n} has left the frame.`);
      }
      await p.context().close();
    }
  },
  'What the teacher sets': async () => {
    const p = await open(q('echo', 'She lives in Rome.:|Hello.:', '&fields=1'), { size: [360, 900] }), settings = () => p.evaluate(() => window.miniGame.settings);
    await p.getByText('Write a sentence of two words or more.').waitFor(); await axe(p, 'The settings of Echo cave');
    await p.getByLabel('Times it can be heard').first().click(); await p.getByRole('option', { name: 'Twice' }).click(); await p.getByRole('switch', { name: 'Keep the first capital' }).check(); const s = await settings(); same([s.plays, s.capitals], [2, true], 'The settings');
    const b = await open(q('bugs', 'I go home.:I go home.', '&fields=1'), { size: [360, 900] }); await b.getByText('The two sentences are the same. Put a mistake in one of them.').waitFor(); if (await b.getByRole('switch').count()) throw Error('Bug hunt has no capitals to keep.');
    // A game with nothing to play says why, not that it is empty.
    const n = await open(q('train', 'Hello.:')); await n.getByText('Write a sentence of two words or more.').waitFor();
  },
};
// The server gets the 3D parts ready the first time they are asked for, and loads the page again when they are.
{ const p = await browser.newPage(); for (let i = 0; i < 3; i++) { await p.goto(`${base}/test/minigames.html`); const ok = await p.evaluate(() => import('/src/minigames/three/engine.ts').then(() => true)).catch(() => false); await p.waitForTimeout(1500); if (ok) break; } await p.close(); }
for (const [name, run] of Object.entries(journeys)) {
  if (!name.toLowerCase().includes(only.toLowerCase())) continue;
  errors = []; const t = Date.now();
  try { await run(); if (errors.length) throw Error('The page had an error: ' + errors.join(' | ')); console.log(`ok   ${name} (${Math.round((Date.now() - t) / 1000)} s)`); }
  catch (e) { failed.push(name); console.log(`FAIL ${name}\n     ${e.message}`); }
  for (const c of browser.contexts()) await c.close();
}
await browser.close(); await server.close();
console.log(failed.length ? `${failed.length} failed.` : 'All passed.'); process.exit(failed.length ? 1 : 0);
