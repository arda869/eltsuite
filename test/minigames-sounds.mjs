import { chromium } from 'playwright';
import { createServer } from 'vite';
import { HEARD } from './heard.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
// Sound safari, Stress drums and Hot potato, played on the page made for it (minigames.html): each in its world and
// plain, on the sizes that matter, a potato passed between two screens, and what the teacher sets.
//   node test/minigames-sounds.mjs [port] [part of a journey's name]
const port = Number(process.argv[2]) || 5950, only = process.argv[3] ?? '';
const server = await createServer({ configFile: 'test/vite.config.ts', logLevel: 'error', server: { port, strictPort: true } });
await server.listen();
const base = `http://localhost:${port}`, axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const WAIT = 60000, failed = [];
let errors = [];
const open = async (query, { plain = false, size = [900, 700], ctx, calm = false } = {}) => {
  const c = ctx ?? await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: calm ? 'reduce' : 'no-preference' }), p = await c.newPage();
  p.setDefaultTimeout(WAIT); p.on('pageerror', (e) => errors.push(e.message));
  // The plainest drawing: these are journeys, not pictures.
  await p.addInitScript((x) => { window.__miniQuality = 0; if (x) window.__miniPlain = true; }, plain);
  await p.goto(`${base}/test/minigames.html?${query}`); return p;
};
const play = async (p) => { await p.getByRole('button', { name: 'Play', exact: true }).click(); await p.locator('.mini.is-on').waitFor(); };
const plate = (p) => p.locator('.mini-plate > span').innerText();
const until = async (p, f, what, ms = WAIT) => { const end = Date.now() + ms; for (;;) { if (await f()) return; if (Date.now() > end) throw Error(`Waited for: ${what}. The plate says “${await plate(p).catch(() => '')}”.`); await p.waitForTimeout(60); } };
const plateIs = (p, words) => until(p, async () => (await plate(p)) === words, `the plate to say “${words}”`);
const lives = async (p) => Number((await p.locator('.mini-lives').getAttribute('aria-label')).split(' ')[0]);
const press = async (p, name) => { const b = p.locator('.mini-hits').getByRole('button', { name, exact: true }); await b.waitFor(); await b.dispatchEvent('click', { detail: 0 }); };
const log = (p) => p.evaluate(() => window.miniLog);
const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw Error(`${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); };
const axe = async (p, where) => {
  await p.evaluate(axeSource);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }));
  if (r.violations.length) throw Error(`${where}: ${r.violations.map((v) => `${v.id} (${v.nodes.map((n) => n.target).join(', ')})`).join('; ')}`);
};
const SAFARI = 'game=safari&look=young&words=ship:sheep|cup:cap|bed:bad,bird&recorded=ship|sheep|cup|bed', DRUMS = 'game=drums&look=young&words=banana:ba-NA-na|cat:cat|photographer:pho-TO-gra-pher&recorded=banana|cat|photographer', POTATO = 'game=potato&look=young&words=Things in a kitchen:a spoon|Jobs:';
const SMALL = 'Small drum: a light beat', LARGE = 'Big drum: the strong beat';

const journeys = {
  'Sound safari: hear, photograph, hear again': async () => {
    const p = await open(SAFARI); await play(p); await plateIs(p, 'Which word do you hear?');
    if (!(await p.evaluate(() => window.miniAsked)).includes('ship')) throw Error('The first word’s recording was not asked for.');
    // Before it is answered the word stands only on a sign.
    const read = await p.locator('.mini').evaluate((e) => { const c = e.cloneNode(true); c.querySelector('.mini-hits')?.remove(); return c.textContent; });
    if (/\bship\b/i.test(read)) throw Error('The word is written outside the signs: ' + read);
    await press(p, 'sheep'); await until(p, async () => (await lives(p)) === 2, 'one try gone');
    if (await p.locator('.mini-hits').getByRole('button', { name: 'sheep', exact: true }).count()) throw Error('An animal that was wrong can’t be photographed again.');
    await p.getByRole('button', { name: 'Listen again' }).click();
    await press(p, 'ship'); await plateIs(p, 'ship');
    await until(p, async () => (await p.locator('.mini-facts').innerText()).includes('2 / 3'), 'the second word');
    const got = await log(p); same(got.map((x) => [x.word, x.said, x.ok]), [['ship', 'sheep', false], ['ship', 'ship', true]], 'What was answered');
    // Nobody is photographed: the walk ends, and it counts once.
    if (await lives(p) !== 3) throw Error('A new word has its own tries.');
    await until(p, async () => (await lives(p)) === 2, 'the animals to have gone by', 90000);
    await p.waitForTimeout(1500); if (await lives(p) !== 2) throw Error('A walk was counted twice.');
  },
  'Sound safari: without sound': async () => {
    const p = await open(SAFARI + '&sound=0'); await p.getByText('This game needs sound. Turn your sound on.').waitFor(); await axe(p, 'The start of Sound safari');
    await play(p); await plateIs(p, 'This game needs sound.');
    await p.getByRole('button', { name: 'Read it instead' }).click(); await plateIs(p, 'ship'); await plateIs(p, 'Find the word you saw.');
    await p.getByRole('button', { name: 'Show the word again' }).click(); await plateIs(p, 'ship');
    await p.getByRole('button', { name: 'Turn sound on' }).click(); await plateIs(p, 'Which word do you hear?');
    await p.getByRole('button', { name: 'Turn sound off' }).click(); await plateIs(p, 'This game needs sound.');
    // No recording: the AI voice says it, told what it mustn't be taken for.
    const q = await open('game=safari&words=ship:sheep|cup:cap'); await q.evaluate(HEARD); await play(q); await plateIs(q, 'Which word do you hear?');
    await until(q, async () => (await q.evaluate(() => window.__spoken[0]?.[0])) === 'ship', 'the AI voice to say it');
    same(await q.evaluate(() => window.__spokenWords.find((x) => x.text === 'ship').against), ['sheep'], 'What it is heard beside');
    // The sound can't be had: the word is shown for a moment, by itself, so nobody loses a try for it.
    await q.evaluate(() => localStorage.setItem('mockSpoken', 'down')); const r = await open('game=safari&words=ship:sheep|cup:cap', { ctx: q.context() }); await play(r); await plateIs(r, 'ship'); await plateIs(r, 'Find the word you saw.');
  },
  'Stress drums: tap the beats': async () => {
    const p = await open(DRUMS); await play(p); await plateIs(p, 'banana');
    // Hearing it first would give the answer away.
    if (await p.getByRole('button', { name: 'Listen again' }).count()) throw Error('The word can be heard before the first try.');
    await press(p, LARGE); await press(p, SMALL); await press(p, SMALL);
    await until(p, async () => (await lives(p)) === 2, 'one try gone'); await p.getByRole('button', { name: 'Listen again' }).waitFor();
    if (!(await p.evaluate(() => window.miniAsked)).includes('banana')) throw Error('The word is said after a wrong try.');
    await p.keyboard.press('1'); await p.keyboard.press('2');
    await until(p, async () => (await lives(p)) === 1, 'too few taps to count, after a pause');
    await p.keyboard.press('1'); await p.keyboard.press('2'); await p.keyboard.press('1');
    await plateIs(p, 'cat'); await press(p, LARGE); await plateIs(p, 'photographer');
    for (const b of [SMALL, LARGE, SMALL, SMALL]) await press(p, b);
    // The word that went wrong comes back, with its sign.
    await p.locator('.mini-return').waitFor(); await plateIs(p, 'banana'); for (const b of [SMALL, LARGE, SMALL]) await press(p, b);
    await p.getByRole('dialog', { name: 'Your result' }).waitFor(); await p.locator('.mini-card').getByText('3 of 3 right').waitFor(); await axe(p, 'The result of Stress drums');
    same((await log(p)).filter((x) => 'ok' in x).map((x) => [x.word, x.said, x.ok]).slice(0, 2), [['banana', 'BIG small small', false], ['banana', 'small BIG', false]], 'What the teacher reads');
  },
  'Hot potato: one screen for everybody': async () => {
    const p = await open(POTATO); await play(p); await plateIs(p, 'Things in a kitchen (a spoon…)');
    if (await p.locator('.mini-lives').count() || /Score/.test(await p.locator('.mini-facts').innerText())) throw Error('Nothing is scored here.');
    for (let n = 1; n <= 3; n++) { await until(p, async () => { await press(p, 'Pass the potato'); return (await p.locator('.mini-facts').innerText()).includes(n === 1 ? '1 pass' : `${n} passes`); }, `pass ${n}`); }
    await plateIs(p, 'Jobs'); await p.getByText('Round 2 / 2').waitFor(); await p.getByText('0 passes').waitFor();
    await p.getByRole('dialog', { name: 'Your result' }).waitFor({ timeout: 90000 }); await p.getByRole('heading', { name: '2 rounds' }).waitFor();
    const words = await p.locator('.mini-card').innerText(); if (/right|wrong|star|lost|look at these/i.test(words) || !/passes/.test(words)) throw Error('The end names nobody and marks nothing: ' + words);
    await axe(p, 'The result of Hot potato');
  },
  'Hot potato: passed between two screens': async () => {
    const ctx = await browser.newContext({ viewport: { width: 700, height: 560 } }), url = (me) => `${POTATO}&share=two&people=Mia,Ken&me=${me}`;
    const mia = await open(url('Mia'), { ctx }), ken = await open(url('Ken'), { ctx }), pages = { Mia: mia, Ken: ken };
    // One of them begins, and the other is in it too.
    await play(mia); await ken.locator('.mini.is-on').waitFor();
    // Both watches are held, and moved on by hand until it has landed: on a slow machine it doesn't go off in the middle.
    let held = await mia.evaluate(() => Date.now()); const lands = async () => { for (let i = 0; i < 10; i++) { held += 100; for (const p of [mia, ken]) await p.evaluate((t) => new Promise((done) => { window.miniClock = t; requestAnimationFrame(() => requestAnimationFrame(done)); }), held); } };
    const who = async (p, me) => { const t = await p.locator('.mini-facts').innerText(); return /You have it/.test(t) ? me : /(\w+) has it/.exec(t)?.[1]; };
    let has = await who(mia, 'Mia');
    for (let n = 1; n <= 4; n++) {
      const other = has === 'Mia' ? 'Ken' : 'Mia';
      await until(pages[other], async () => (await who(pages[other], other)) === has && (await who(pages[has], has)) === has, `both screens to say ${has} has it`);
      if (await pages[other].locator('.mini-hit').count()) throw Error(`${other} can’t pass a potato that ${has} has.`);
      await lands();
      await until(pages[has], async () => { if ((await who(pages[has], has)) === has) await press(pages[has], 'Pass the potato').catch(() => {}); return (await who(pages[has], has)) === other; }, `${has} to pass it`);
      await until(pages[other], async () => (await pages[other].locator('.mini-facts').innerText()).includes(n === 1 ? '1 pass' : `${n} passes`), `${n} passes on the other screen`);
      has = other;
    }
    // Whoever has it leaves: it goes on to somebody who is there.
    const stays = has === 'Mia' ? 'Ken' : 'Mia'; await pages[has].close(); await pages[stays].evaluate((n) => window.miniPeople([n, 'Leo']), stays);
    await until(pages[stays], async () => ['Leo', stays].includes(await who(pages[stays], stays)), 'the potato to be with somebody who is there');
    const seen = await pages[stays].evaluate(() => JSON.stringify(window.miniPlay())); if (JSON.parse(seen).a[0]?.p !== 4) throw Error('The passes are kept: ' + seen);
    await pages[stays].evaluate(() => { delete window.miniClock; });
    await plateIs(pages[stays], 'Jobs');
    await ctx.close();
  },
  'Stress drums: one person taps at a time': async () => {
    const ctx = await browser.newContext({ viewport: { width: 700, height: 560 } }), url = (me) => `${DRUMS}&share=drums&people=Mia,Ken&me=${me}`;
    // The watch is held from the first beat, so nothing counts in.
    await ctx.addInitScript(() => { window.__miniIntro = false; });
    const mia = await open(url('Mia'), { ctx }), ken = await open(url('Ken'), { ctx }); await play(mia); await ken.locator('.mini.is-on').waitFor();
    // Both watches are held, and moved on by hand: a slow machine is not somebody who stopped tapping.
    const start = await mia.evaluate(() => Date.now()), at = async (s) => { for (const p of [mia, ken]) await p.evaluate((t) => new Promise((done) => { window.miniClock = t; requestAnimationFrame(() => requestAnimationFrame(done)); }), start + s * 1000); };
    const taps = (p) => p.evaluate(() => window.miniPlay()?.m?.v?.taps?.length ?? 0), tapped = async (n) => { for (const p of [mia, ken]) await until(p, async () => (await taps(p)) === n, `${n} beats to arrive`); };
    await at(0.2); await press(mia, SMALL); await tapped(1);
    await at(0.4); await press(ken, SMALL); await at(0.6); await tapped(1);
    await press(mia, LARGE); await tapped(2); await at(1); await press(mia, SMALL); await tapped(3); await at(2);
    for (const p of [mia, ken]) await p.evaluate(() => { delete window.miniClock; });
    for (const p of [mia, ken]) await plateIs(p, 'cat');
    const kept = await ken.evaluate(() => window.miniPlay().a[0]); same([kept.r, kept.u, kept.n ?? 0], [1, 'Mia', 0], 'What came of it');
    if ((await log(ken)).length) throw Error('Ken’s tap should have been let go.');
    await ctx.close();
  },
  'The plain versions': async () => {
    const p = await open(SAFARI, { plain: true }); await play(p); await plateIs(p, 'Which word do you hear?'); await axe(p, 'Sound safari, plain');
    same((await p.locator('.mini-choices button').allInnerTexts()).filter((w) => /^(ship|sheep)$/.test(w)).sort(), ['sheep', 'ship'], 'What there is to choose from');
    await p.getByRole('button', { name: 'ship', exact: true }).click(); await until(p, async () => (await p.locator('.mini-facts').innerText()).includes('2 / 3'), 'the next word');
    const d = await open(DRUMS, { plain: true, size: [320, 568] }); await play(d); await axe(d, 'Stress drums, plain');
    for (const b of [/^Small/, /^Big/, /^Small/]) await d.getByRole('button', { name: b }).click();
    await d.locator('.mini-beats b.is-strong', { hasText: 'na' }).waitFor(); await plateIs(d, 'cat');
    await d.getByRole('button', { name: /^Small/ }).click(); await until(d, async () => (await lives(d)) === 2, 'one try gone');
    const h = await open(POTATO, { plain: true }); await play(h); await axe(h, 'Hot potato, plain'); await h.getByRole('button', { name: 'Pass it on' }).click(); await h.getByText('1 pass', { exact: true }).waitFor(); await plateIs(h, 'Jobs');
  },
  'Every size: in the frame, big enough, nothing scrolls': async () => {
    for (const [query, name] of [[SAFARI, 'ship'], [DRUMS, SMALL], [POTATO, 'Pass the potato']]) for (const size of [[320, 568], [390, 844], [667, 375], [844, 390], [768, 1024], [1440, 900]]) {
      const p = await open(query, { size, calm: true }), where = `${query.slice(5, 11)} at ${size.join(' by ')}`; await play(p); await p.locator('.mini-hits').getByRole('button', { name, exact: true }).waitFor(); await p.waitForTimeout(300);
      const seen = await p.evaluate(() => {
        const r = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; }, d = document.documentElement;
        return { hits: [...document.querySelectorAll('.mini-hit')].map(r), frame: r(document.querySelector('.mini-frame')), hud: [...document.querySelectorAll('.mini-plate, .mini-pill')].map(r), box: r(document.querySelector('.mini')), w: innerWidth, h: innerHeight, across: d.scrollWidth - d.clientWidth };
      });
      if (seen.across > 0) throw Error(`${where} scrolls sideways.`);
      for (const h of seen.hits) if (h.w < 43.5 || h.h < 43.5) throw Error(`${where}: something to press is ${h.w} by ${h.h}.`);
      for (const h of seen.hud) {
        if (h.l < seen.box.l - 1 || h.r > seen.box.r + 1 || h.t < seen.box.t - 1 || h.b > seen.box.b + 1) throw Error(`${where}: part of the bar is cut off: ${JSON.stringify(h)}`);
        if (h.l < seen.frame.r - 1 && h.r > seen.frame.l + 1 && h.t < seen.frame.b - 1 && h.b > seen.frame.t + 1) throw Error(`${where}: the bar covers the frame: ${JSON.stringify([h, seen.frame])}`);
      }
      // A phone held upright has the upright frame. In a page a tablet shows the game wider than it is high.
      const upright = size[0] < 620; if (upright !== seen.box.h > seen.box.w) throw Error(`${where}: the game stands ${seen.box.w} by ${seen.box.h}.`);
      if (Math.abs(seen.frame.w / seen.frame.h - (upright ? 3 / 4 : 4 / 3)) > 0.02) throw Error(`${where}: the frame is ${seen.frame.w} by ${seen.frame.h}.`);
      // Nothing that can be pressed is under the clue, the score or the buttons.
      for (const h of seen.hits) for (const b of seen.hud) if (h.l < b.r - 1 && h.r > b.l + 1 && h.t < b.b - 1 && h.b > b.t + 1) throw Error(`${where}: the bar covers something to press: ${JSON.stringify([h, b])}`);
      // Turned on its side, the game goes on.
      if (size[0] === 390) {
        await p.setViewportSize({ width: 844, height: 390 }); await p.locator('.mini.is-side.is-on').waitFor(); await p.waitForTimeout(400);
        const f = await p.locator('.mini-frame').boundingBox(), hits = await p.locator('.mini-hit').evaluateAll((all) => all.map((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }));
        if (!hits.length) throw Error(`${where}: turned, there is nothing to press.`);
        for (const h of hits) if (h.l < f.x - 1.5 || h.r > f.x + f.width + 1.5 || h.t < f.y - 1.5 || h.b > f.y + f.height + 1.5) throw Error(`${where}: turned, something to press has left the frame: ${JSON.stringify([h, f])}`);
      }
      await p.context().close();
    }
  },
  'The grown-up look and the simple one: the same game': async () => {
    for (const [query, name] of [[SAFARI, 'ship'], [DRUMS, SMALL], [POTATO, 'Pass the potato']]) for (const size of [[390, 844], [1200, 800]]) {
      const where = `${query.slice(5, 11)} at ${size.join(' by ')}`, seen = {};
      for (const look of ['young', 'adult', 'simple']) {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: 'reduce' }); await ctx.addInitScript(() => { window.miniClock = 1.8e12; window.__miniIntro = false; });
        const p = await open(query.replace('look=young', 'look=' + look), { ctx });
        if (await p.locator('.mini').getAttribute('data-look') !== look) throw Error(`${where}: it doesn’t look ${look}.`);
        if ((/-(adult|simple)/.exec(await p.locator('.mini-back img').getAttribute('src'))?.[1] ?? 'young') !== look) throw Error(`${where}: another look’s picture is behind the start.`);
        await play(p); await p.evaluate(() => { window.miniClock = 1.8e12 + 9000; }); await p.locator('.mini-hits').getByRole('button', { name, exact: true }).waitFor(); await p.waitForTimeout(400);
        seen[look] = await p.evaluate(() => ({ plate: document.querySelector('.mini-plate > span').textContent, facts: document.querySelector('.mini-facts').textContent, hits: [...document.querySelectorAll('.mini-hit')].map((e) => { const b = e.getBoundingClientRect(); return [e.getAttribute('aria-label') ?? e.textContent, ...[b.left, b.top, b.width, b.height].map(Math.round)]; }), in: [...document.querySelectorAll('.mini-hit')].map((e) => { const b = e.getBoundingClientRect(), f = document.querySelector('.mini-frame').getBoundingClientRect(); return [(b.left - f.left) / f.width, (b.top - f.top) / f.height, b.width / f.width, b.height / f.height]; }) }));
        if (look !== 'young') {
          if (size[0] > 900) await axe(p, `${where}, ${look}`);
          await press(p, name);
          if (name === 'ship') await until(p, async () => (await log(p)).some((x) => x.ok), 'the photo to count');
          if (name === 'Pass the potato') await until(p, async () => (await p.locator('.mini-facts').innerText()).includes('1 pass'), 'the pass to count');
        }
        await ctx.close();
      }
      same(seen.adult, seen.young, `${where}: what is asked and where it is pressed`);
      // The simple look says how far they are in dots, and its picture may stand larger: the same places in it.
      const { young, simple } = seen; same([simple.plate, simple.hits.map((x) => x[0])], [young.plate, young.hits.map((x) => x[0])], `${where}, simple: what is asked and what can be pressed`);
      simple.in.forEach((x, i) => x.forEach((v, k) => { if (Math.abs(v - young.in[i][k]) > 0.02) throw Error(`${where}, simple: “${simple.hits[i][0]}” is somewhere else: ${x} and ${young.in[i]}`); }));
    }
  },
  'What the teacher sets': async () => {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 900 } }), first = await ctx.newPage(); await first.goto(`${base}/dev.html?seed&as=teacher`); await first.waitForFunction(() => window.__mockDone && localStorage.mockdemo); await first.close();
    const p = await open('game=drums&fields=1&words=banana:|photographer:|zzyzx:|cat:cat|water:wa-ter', { ctx }), items = () => p.evaluate(() => window.miniGame.items.map((i) => i.c));
    await p.getByText('Put the strong syllable in capitals.').waitFor();
    await p.getByRole('button', { name: 'Fill in the syllables of 3 words' }).click(); await p.getByText('We don’t know “zzyzx”').waitFor();
    same(await items(), ['ba-NA-na', 'pho-TO-gra-pher', '', 'cat', 'wa-ter'], 'The syllables');
    await p.getByText('Our AI voice says each word.', { exact: false }).waitFor(); await axe(p, 'The settings of Stress drums');
    const calls = () => p.evaluate(() => Number(localStorage.mockVoiceCallCount ?? 0)), before = await calls();
    await p.getByRole('button', { name: 'Choose another voice' }).click(); await p.getByRole('combobox', { name: 'Voice' }).or(p.getByLabel('Voice', { exact: true })).first().waitFor();
    if (await calls() !== before) throw Error('Nothing is made before the teacher asks.');
    await p.getByRole('button', { name: /Make 5 recordings/ }).click(); await p.getByText('All 5 words have a recording.').waitFor();
    const sounds = await p.evaluate(() => window.miniGame.sounds); same(sounds.map((s) => s.say), ['banana', 'photographer', 'zzyzx', 'cat', 'water'], 'The recordings'); if (await calls() !== before + 5) throw Error('Each word is made once.');
    // Hearing one makes nothing new.
    await p.getByRole('button', { name: 'Play “cat”' }).click(); await p.waitForTimeout(1500); if (await calls() !== before + 5) throw Error('Playing a recording made another one.');
    await p.getByRole('button', { name: 'Delete the recording of “cat”' }).click(); await p.getByText('4 of 5 words have a recording.').waitFor(); await axe(p, 'The recordings');
    await ctx.close();
  },
  'In a lesson: the teacher’s settings, a learner’s play, and what is kept': async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), t = await ctx.newPage(); t.setDefaultTimeout(WAIT * 2); t.on('pageerror', (e) => errors.push(e.message));
    await ctx.addInitScript(() => { window.__miniQuality = 0; });
    await t.goto(base + '/dev.html?seed&as=teacher'); await t.waitForFunction(() => window.__mockDone && !!localStorage.getItem('mockdemo'), null, { timeout: 180000 }); await t.waitForLoadState('networkidle');
    const mini = (id, game, items) => ({ type: 'miniGame', attrs: { id, board: false, mini: { game, title: '', items: items.map(([w, c]) => ({ w, c })), settings: { time: 0, lives: 3, shuffle: false, sound: true } } } });
    const d = await t.evaluate(async (content) => {
      const d = JSON.parse(localStorage.getItem('mockdemo')), fs = await import('/test/mock/firestore.ts'), { addTask } = await import('/src/lib/tasks.ts');
      const prefix = `classes/${d.classId}/items/${d.itemId}/tasks/`;
      for (const k of Object.keys(JSON.parse(localStorage.getItem('mockfs')))) if (k.startsWith(prefix)) await fs.deleteDoc(fs.doc({}, k));
      d.taskId = await addTask(d.classId, d.itemId, 0, 'task', { title: 'Sound games', instructions: 'Play the games.', content: { type: 'doc', content } }); return d;
    }, [mini('m-drums', 'drums', [['banana', 'ba-NA-na'], ['photographer', '']]), mini('m-potato', 'potato', [['Things in a kitchen', ''], ['Animals', 'a cat']]), { type: 'paragraph' }]);
    const kept = (id) => t.evaluate(({ d, id }) => { const s = JSON.parse(localStorage.getItem('mockfs')); return JSON.stringify(s[`classes/${d.classId}/items/${d.itemId}/tasks/${d.taskId}`].content.content.find((n) => n.attrs?.id === id)?.attrs.mini); }, { d, id });
    await t.goto(`${base}/class/${d.classId}/lesson/${d.itemId}?as=teacher`);
    await t.getByRole('button', { name: /Sound games(?:$|\s)/ }).first().click(); await t.getByRole('button', { name: 'Edit task', exact: true }).click();
    await t.locator('.mini-node, .task-mini, .ar-rest').first().click();
    const win = t.locator('.el-win'), button = t.locator('.el-quick').getByRole('button', { name: 'Settings', exact: true }); await win.or(button).first().waitFor(); if (!await win.count()) await button.click();
    await win.getByText('Write the syllables with hyphens', { exact: false }).waitFor();
    if (process.env.SHOTS) await t.screenshot({ path: process.env.SHOTS + '/lesson-drums.png' });
    await win.getByRole('button', { name: 'Fill in the syllables of 1 word' }).click();
    await until(t, async () => /pho-TO-gra-pher/i.test(await kept('m-drums') ?? ''), 'the syllables to be kept with the task');
    await win.getByRole('button', { name: 'Record 2 words' }).or(win.getByText('Our AI voice says each word.', { exact: false })).first().waitFor();
    // A learner plays Hot potato alone; the round and its passes are kept with their answers, with no score.
    const a = await ctx.newPage(); a.setDefaultTimeout(WAIT * 2); a.on('pageerror', (e) => errors.push(e.message));
    await a.goto(`${base}/learn/${d.itemId}?as=Mia`);
    const game = a.locator('[data-qid="m-potato"]'); await game.getByRole('button', { name: 'Play', exact: true }).click(); await game.locator('.mini.is-on').waitFor();
    if (process.env.SHOTS) await a.screenshot({ path: process.env.SHOTS + '/lesson-potato.png' });
    const pass = game.locator('.mini-hits button').first(); await pass.waitFor(); await pass.dispatchEvent('click', { detail: 0 });
    await until(a, async () => (await game.locator('.mini-facts').innerText()).includes('1 pass'), 'one pass');
    // The teacher's pane reads rounds and passes in it, and says of nobody that the potato went off with them.
    same(await a.evaluate(async () => { const { miniProgress } = await import('/src/minigames/MiniAnswers.tsx'), game = { game: 'potato', title: '', items: [{ w: 'Animals', c: '' }, { w: 'Jobs', c: '' }], settings: { time: 0, lives: 3, shuffle: false, sound: true } }; return miniProgress(game, { k: '', go: 1, b: 1, s: 1, e: 30, a: { 0: { r: 1, t: 20, p: 5 }, 1: { p: 1 } } }); }), '1 of 2 rounds · 6 passes', 'What the teacher reads');
    if (/score/i.test(await game.locator('.mini-facts').innerText())) throw Error('Hot potato has no score.');
    await until(a, () => a.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('mockfs'))).includes('m-potato') && Object.entries(JSON.parse(localStorage.getItem('mockfs'))).some(([k, v]) => !k.includes('/tasks/') && JSON.stringify(v).includes('"m-potato":{"mini"'))), 'the play to be kept with the learner’s answers');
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
