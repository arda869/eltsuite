// How writing feels (src/typing), in a lesson and in a Collab document: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) if (await f().catch(() => false)) return; assert.fail(what); };
const text = (t, ...marks) => ({ type: 'text', text: t, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) }), para = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? text(x) : x)) });
/** The two places a teacher writes: the task of a lesson and a document. */
async function openLesson(p, BASE, d) { await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.locator('.task-row').first().waitFor({ timeout: 90000 }); await ready(p); }
async function openDoc(p, BASE, d, { paged = false } = {}) {
  const id = 'smooth-doc-' + Date.now(); // a document of its own: nobody’s cursor from a moment ago is in it
  await p.evaluate(([id]) => { const fs = JSON.parse(localStorage.mockfs); fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title: 'Typing', kind: 'doc', docKey: id, members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() }; localStorage.mockfs = JSON.stringify(fs); }, [id]);
  await p.goto(`${BASE}/doc/${id}`); await p.locator('.cd-host .ProseMirror').waitFor({ timeout: 90000 }); await ready(p);
  if (paged) { await p.getByRole('menuitem', { name: 'View', exact: true }).click(); await p.getByRole('menuitem', { name: 'Page layout', exact: true }).click(); await p.getByRole('menuitemradio', { name: 'Pages', exact: true }).click(); await p.locator('.pg-paper').waitFor(); }
}
const ready = async (p) => { await p.evaluate(() => { window.__text = () => [...document.querySelectorAll('.ProseMirror')].find((e) => e.editor?.isEditable && e.offsetHeight && !e.closest('.instr-wrap')); }); await p.waitForFunction(() => !!window.__text()); await p.waitForTimeout(600); };
const put = async (p, content, at = 'end') => { await p.evaluate(([c, at]) => { const e = window.__text().editor; e.commands.setContent({ type: 'doc', content: c }); e.commands.focus(at); }, [content, at]); await p.waitForTimeout(500); };

// Which of the app’s own parts are drawn: React tells each time it has drawn, and a part that was has a new record.
const COUNT = () => {
  const now = new WeakSet(); let keys = 0; window.__drawn = {};
  const look = (f) => { for (; f; f = f.sibling) {
    const name = typeof f.type === 'function' ? f.type.name : '';
    if (/^(LessonEditor|TaskEditor|LessonMenus|CollabInner|DocumentMenuBar|TextPane)$/.test(name) && !now.has(f)) { if (f.alternate && now.has(f.alternate)) { now.delete(f.alternate); if (f.flags & 1 && window.__counting && keys > 12) window.__drawn[name] = (window.__drawn[name] ?? 0) + 1; } now.add(f); }
    look(f.child);
  } };
  addEventListener('keydown', () => { keys = window.__counting ? keys + 1 : 0; }, true);
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_id, root) { look(root.current.child); window.__drew?.(root.current); }, checkDCE() {} };
};
async function onlyTheText(s, BASE) {
  const { p, demo: d } = s, line = 'The weather was terrible, so we stayed at home.';
  await p.addInitScript(COUNT);
  for (const [where, parts, open] of [['lesson', ['LessonEditor', 'TaskEditor', 'LessonMenus'], openLesson], ['document', ['CollabInner', 'DocumentMenuBar', 'TextPane'], openDoc]]) {
    await open(p, BASE, d); await put(p, [para(line), para('It was ', text('very', 'bold'), ' cold.')]);
    const drawn = () => p.evaluate(() => ({ ...window.__drawn })), sum = (x) => parts.reduce((n, k) => n + (x[k] ?? 0), 0);
    // The first letters start a step to undo and say that it isn't saved yet. From there on, only the text changes.
    await p.keyboard.type(' We played', { delay: 50 }); await p.waitForTimeout(2500);
    await p.evaluate(() => { window.__drawn = {}; window.__counting = true; });
    await p.keyboard.type(' cards and cooked some soup until it was late in the evening', { delay: 50 });
    // A save that ends meanwhile may draw the page once or twice; letters, more than forty of them, never do.
    const typing = await drawn(); assert.ok(Object.values(typing).every((n) => n <= 3), `${where}: drawn again for letters: ${JSON.stringify(typing)}`);
    // Pausing brings everything up to date, and Bold shows at once where the cursor is.
    await until(p, `${where}: nothing was brought up to date`, async () => sum(await drawn()) > 0);
    await p.evaluate(() => { window.__counting = false; const v = window.__text().editor; let at = 0; v.state.doc.descendants((n, pos) => { if (n.marks?.some((m) => m.type.name === 'bold')) at = pos + 2; }); v.commands.setTextSelection(at); });
    const bold = p.getByRole('toolbar').getByRole('button', { name: 'Bold', exact: true }).first();
    await until(p, `${where}: Bold doesn’t follow the cursor`, async () => await bold.getAttribute('aria-pressed') === 'true' || /\bon\b/.test(await bold.getAttribute('class')), 1000);
    // A press in the same moment as the last letter finds a page that knows of it.
    await put(p, [para()]); await p.keyboard.type('Undo me', { delay: 40 });
    const undo = p.getByRole('button', { name: 'Undo', exact: true }).first(); assert.equal(await undo.isEnabled(), true); await undo.click();
    await until(p, `${where}: Undo didn’t take the words back`, async () => !(await p.evaluate(() => window.__text().editor.getText().includes('Undo me'))));
    if (where === 'lesson') {
      // The page is drawn just after a first letter. One that comes in that very moment stays: the instruction never goes back.
      const field = p.locator('.frame-head .instr-editor').first(); await field.click(); await p.waitForTimeout(400);
      await p.keyboard.press('Control+a'); await p.keyboard.press('Backspace'); await p.waitForTimeout(600);
      await field.evaluate((e) => { const { view } = e.editor; const drawnWith = (f) => { for (; f; f = f.sibling) { if (f.type?.name === 'InstrEditor') return f.memoizedProps.text; const t = drawnWith(f.child); if (t !== undefined) return t; } }; window.__drew = (top) => { if (view.state.doc.textContent === 'a' && drawnWith(top) === 'a') { window.__drew = null; view.dispatch(view.state.tr.insertText('b')); } }; });
      await p.keyboard.type('a'); await p.waitForTimeout(700); assert.equal(await field.evaluate((e) => (window.__drew ? 'never drawn' : e.textContent + ' ' + e.editor.state.selection.from)), 'ab 3', 'the instruction took a letter back');
    }
  }
  return s;
}

/** The change has been drawn, and what moved because of it is there. */
const arrived = async (p) => { await p.waitForTimeout(60); await p.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise((go) => requestAnimationFrame(go)); await Promise.allSettled([...document.querySelectorAll('.tc-caret')].flatMap((c) => c.getAnimations()).map((a) => a.finished)); }); };
/** Our cursor and the browser’s own, each where it is drawn: with ours away, the browser’s is what comes and goes in pictures of the page. */
async function bothCarets(p) {
  await arrived(p);
  const ours = await p.evaluate(() => { const c = [...document.querySelectorAll('.tc-caret.is-here')].find((x) => x.closest('[data-caret="ours"]')); if (!c) return null; const r = c.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
  if (!ours) return { ours, own: null };
  await p.evaluate(() => { const st = document.createElement('style'); st.id = 'own-caret'; st.textContent = '.collaboration-cursor__caret, .ProseMirror-yjs-cursor, .tc-layer, .tc-layer * { visibility: hidden !important; } .ProseMirror, .ProseMirror * { caret-color: rgb(255, 0, 255) !important; -webkit-text-fill-color: transparent !important; }'; document.head.append(st); });
  const clip = { x: Math.max(0, Math.floor(ours.left) - 40), y: Math.max(0, Math.floor(ours.top) - 40), width: 80, height: Math.ceil(ours.bottom - ours.top) + 80 };
  let own = null; const shots = [], near = () => own && Math.abs(own.left - ours.left) < 4 && Math.abs(own.top - ours.top) < 4;
  // A picture can still have it where it was a moment ago: that counts only when it is never seen where ours is.
  for (let i = 0; i < 24 && !near(); i++) {
    const png = (await p.screenshot({ clip, caret: 'initial', scale: 'device' })).toString('base64');
    if (!shots.includes(png)) for (const was of [...shots]) { const seen = await p.evaluate(async ([shots, clip]) => {
      const [a, b] = await Promise.all(shots.map(async (png) => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = new OffscreenCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0); return c.getImageData(0, 0, im.width, im.height); }));
      const k = a.width / clip.width, other = (x, y) => { const i = (y * a.width + x) * 4; return Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 60; };
      let l = 1e9, r = -1, top = 1e9, end = -1;
      // One tall line (the letters themselves are not drawn meanwhile).
      for (let x = 0; x < a.width; x++) { let n = 0, t = 1e9, e = -1; for (let y = 0; y < a.height; y++) if (other(x, y)) { n++; t = Math.min(t, y); e = y + 1; } if (n > 9 * k && e - t > 12 * k) { l = Math.min(l, x); r = Math.max(r, x + 1); top = Math.min(top, t); end = Math.max(end, e); } }
      return r < 0 ? null : { left: clip.x + l / k, right: clip.x + r / k, top: clip.y + top / k, bottom: clip.y + end / k };
    }, [[was, png], clip]); if (seen) own = seen; if (near()) break; }
    if (!shots.includes(png)) shots.push(png);
    if (!near()) await p.waitForTimeout(110);
  }
  await p.evaluate(() => document.getElementById('own-caret').remove());
  return { ours, own };
}
const middle = (r) => (r.left + r.right) / 2;
async function samePlace(p, what, again = true) {
  const { ours, own } = await bothCarets(p);
  // The page may still have been settling between the two looks: a cursor that is really away is so the second time too.
  if (again && (!ours || !own || Math.abs(middle(ours) - middle(own)) > 1.01 || Math.abs(ours.top - own.top) > 1.01 || Math.abs(ours.bottom - own.bottom) > 1.01)) return samePlace(p, what, false); assert.ok(ours, `${what}: our cursor isn’t there`); assert.ok(own, `${what}: the browser’s own wasn’t found`);
  const off = { x: middle(ours) - middle(own), top: ours.top - own.top, bottom: ours.bottom - own.bottom };
  if (process.env.CARET_LOG) console.log(what, JSON.stringify(off));
  assert.ok(Math.abs(off.x) <= 1.01 && Math.abs(off.top) <= 1.01 && Math.abs(off.bottom) <= 1.01, `${what}: away from the browser’s own by ${JSON.stringify(off)}`);
}
/** Puts the cursor `at` letters into the first text with `words`. */
const into = (p, words, at) => p.evaluate(([words, at]) => { const e = window.__text().editor; let to = -1; e.state.doc.descendants((n, pos) => { if (to < 0 && n.isText && n.text.includes(words)) to = pos + n.text.indexOf(words) + at; }); e.chain().focus().setTextSelection(to).run(); }, [words, at]);
const ourCaret = (p) => p.evaluate(() => !!document.querySelector('[data-caret="ours"] .tc-caret.is-here'));
const caret = (where) => async (s, BASE) => {
  const { p, demo: d } = s, cell = (t) => ({ type: 'tableCell', content: [para(...(t ? [t] : []))] });
  const content = [
    { type: 'heading', attrs: { level: 1 }, content: [text('A big heading')] }, para('Some plain words, ', text('some bold', 'bold'), ' and ', text('italic ones', 'italic'), '.'), para(),
    { type: 'bulletList', content: [{ type: 'listItem', content: [para('An item')] }, { type: 'listItem', content: [para()] }] },
    { type: 'table', content: [{ type: 'tableRow', content: [cell('In a table'), cell('')] }] },
    para('مرحبا بكم في الدرس'), para('This line is long. '.repeat(14).trim()), para('The end'),
  ];
  {
    await (where === 'lesson' ? openLesson : openDoc)(p, BASE, d); await put(p, content);
    const at = async (what, words, n) => { await into(p, words, n); await samePlace(p, `${where}, ${what}`); };
    await at('in a big heading', 'big', 3); await at('in plain words', 'plain', 2); await at('beside bold', 'some bold', 0); await at('in bold', 'some bold', 6); await at('after bold', 'some bold', 9); await at('in italics', 'italic ones', 4); await at('after italics', 'italic ones', 11);
    await at('in a list', 'An item', 0); await p.keyboard.press('ArrowDown'); await samePlace(p, `${where}, in an empty item`);
    await at('in a table', 'In a table', 10); await p.keyboard.press('Tab'); await samePlace(p, `${where}, in an empty cell`);
    await at('from right to left', 'مرحبا', 3); 
    await into(p, 'مرحبا', 0); await arrived(p); assert.equal(await ourCaret(p), false, `${where}: where the two directions meet it is the browser’s own`);
    const rtl = await p.addStyleTag({ content: '.ProseMirror p { direction: rtl; }' }); await p.waitForTimeout(700); for (const n of [0, 3, 18]) await at('from right to left, ' + n, 'مرحبا', n); await rtl.evaluate((e) => e.remove());
    await at('in a long line', 'This line is long.', 150); await at('at the start of a line', 'The end', 0);
    await into(p, 'plain', 0); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Home'); await arrived(p);
    // At the end of a line that goes on below, a place is on two lines at once: ours is right, or it leaves it to the browser.
    await into(p, 'This line is long.', 100); await p.keyboard.press('End'); await arrived(p); if (await ourCaret(p)) await samePlace(p, `${where}, the end of a line that goes on`);
    await into(p, 'The end', 7); await p.keyboard.type(' '); await samePlace(p, `${where}, after a space`); await p.keyboard.type('x'); await samePlace(p, `${where}, after a letter`);
    await p.keyboard.press('Enter'); await samePlace(p, `${where}, a new line`);
    await p.setViewportSize({ width: 1080, height: 700 }); await p.waitForTimeout(400); await into(p, 'plain', 4); await samePlace(p, `${where}, a smaller window`); await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(400); await samePlace(p, `${where}, and a larger one`);
    await p.mouse.move(560, 420); await into(p, 'The end', 3); await p.mouse.wheel(0, 60); await p.waitForTimeout(300); await samePlace(p, `${where}, scrolled`);
    // The browser's own for words that are chosen, a word being composed and another field.
    await p.keyboard.press('Shift+Home'); await arrived(p); assert.equal(await p.evaluate(() => !!document.querySelector('.tc-caret.is-here')), false, `${where}: our cursor with words chosen`);
    await into(p, 'plain', 1); await arrived(p); assert.equal(await ourCaret(p), true);
    const ime = await p.context().newCDPSession(p); await ime.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 }); await arrived(p); assert.equal(await ourCaret(p), false, `${where}: our cursor while a word is composed`);
    await ime.send('Input.insertText', { text: '日' }); await arrived(p); assert.equal(await ourCaret(p), true, `${where}: our cursor after a word was composed`);
    await p.keyboard.press('Control+z'); await into(p, 'plain', 1); await arrived(p);
    // Solid while writing, soft at rest; never behind the letters.
    await p.keyboard.type('abcdefgh', { delay: 30 }); assert.equal(await p.locator('.tc-caret.is-off').count(), 0); await samePlace(p, `${where}, after fast letters`);
    await p.locator('.tc-caret.is-off').waitFor({ state: 'attached', timeout: 10000 });
    // It is in no document.
    assert.equal(await p.evaluate(() => /tc-/.test(window.__text().innerHTML)), false);
  }
  // Pages, and pages that are made larger.
  if (where === 'document') {
    await openDoc(p, BASE, d, { paged: true }); await put(p, content);
  for (const zoom of [null, 1.5]) { if (zoom) { await p.evaluate(() => 0); await p.locator('.pg-paper').evaluate((e, z) => { e.style.zoom = z; }, zoom); await p.waitForTimeout(400); } for (const [w, n] of [['big', 2], ['plain', 3], ['The end', 7]]) { await into(p, w, n); await arrived(p); await p.evaluate(() => document.querySelector('.tc-caret')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(250); await samePlace(p, `pages${zoom ? ' made larger' : ''}, ${w}`); } }
  }
  await p.emulateMedia({ reducedMotion: 'reduce' }); await into(p, 'plain', 1); await arrived(p); assert.equal(await ourCaret(p), false, 'our cursor with less motion');
  await p.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' }); await into(p, 'plain', 2); await arrived(p); assert.equal(await ourCaret(p), false, 'our cursor with forced colours');
  await p.emulateMedia({ forcedColors: 'none' });
  return s;
};

/** Watches where the parts of the text are drawn, frame by frame, from the next key on. */
const watchLines = (p) => p.evaluate(() => {
  const home = window.__text(), frames = (window.__frames = []); window.__watching = true;
  // After the frame has been drawn: what is seen, not what is on the way to it.
  const look = () => { if (!window.__watching) return; const top = home.getBoundingClientRect().top; frames.push([...home.querySelectorAll('p, h1, li, table')].map((e) => ({ words: e.textContent, top: e.getBoundingClientRect().top - top, moving: e.getAnimations().some((a) => a.effect?.getKeyframes().some((k) => 'translate' in k)) }))); requestAnimationFrame(() => setTimeout(look)); };
  look();
});
const seenLines = async (p) => { await p.waitForTimeout(1100); await p.waitForFunction(() => window.__frames.length > 14); return p.evaluate(() => { window.__watching = false; return window.__frames; }); };
const moved = (frames, words) => frames.some((f) => f.some((x) => x.words === words && x.moving));
async function lines(s, BASE) {
  const { p, demo: d } = s, item = (t) => ({ type: 'listItem', content: [para(t)] });
  const content = [para('First line'), para('Second line'), { type: 'bulletList', content: [item('One item'), item('Another item')] }, { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [para('Cell')] }, { type: 'tableCell', content: [para('Next')] }] }] }, para('Last line')];
  for (const [where, open, how] of [['lesson', openLesson], ['document', openDoc], ['pages', openDoc, { paged: true }]]) {
    await open(p, BASE, d, how); await put(p, content);
    const press = async (words, at, key) => { await into(p, words, at); await p.waitForTimeout(500); await watchLines(p); await p.keyboard.press(key); return seenLines(p); };
    let f = await press('First line', 10, 'Enter');
    for (const w of ['Second line', 'Last line']) assert.ok(moved(f, w), `${where}: ${w} didn’t ease down after Enter`);
    assert.ok(!moved(f, 'First line'), `${where}: the line itself moved`);
    // Each one goes straight there: never further than its place, and there at the end.
    const tops = f.map((x) => x.find((y) => y.words === 'Second line')?.top).filter((x) => x != null), last = tops.at(-1), first = tops[0];
    assert.ok(last > first + 5, `${where}: it went down`); assert.ok(tops.every((t, i) => t >= first - 1 && t <= last + 1 && (!i || t >= tops[i - 1] - 1)), `${where}: on the way it was at ${tops}`);
    f = await press('One item', 8, 'Enter'); assert.ok(moved(f, 'Another item'), `${where}: the item below after Enter in a list`);
    await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.waitForTimeout(300);
    f = await press('Second line', 0, 'Backspace'); assert.ok(moved(f, 'Last line'), `${where}: lines come up when one is taken away`);
    // The same text put in again: the editor then writes the words into other lines than before.
    await put(p, content); await put(p, content); f = await press('First line', 10, 'Enter');
    for (const w of ['Second line', 'Last line']) assert.ok(moved(f, w), `${where}: ${w} didn’t ease down when the same text had been put in again`);
    await p.keyboard.press('Backspace'); await p.waitForTimeout(300);
    // The next key and a press end it at once, and what is pressed is where it looks.
    await into(p, 'First line', 10); await p.waitForTimeout(400);
    await p.keyboard.press('Enter'); await p.keyboard.press('a'); assert.equal(await p.evaluate(() => window.__text().getAnimations({ subtree: true }).filter((a) => a.effect?.getKeyframes().some((k) => 'translate' in k)).length), 0, `${where}: still moving after the next key`);
    await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await p.waitForTimeout(300);
    const at = await p.evaluate(() => { const e = [...window.__text().querySelectorAll('p')].find((x) => x.textContent === 'Last line'), r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { x: b.left + 4, y: b.top + b.height / 2 }; });
    await into(p, 'First line', 10); await p.keyboard.press('Enter'); await p.mouse.click(at.x, at.y); await p.waitForTimeout(150);
    assert.equal(await p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y), s = getSelection(); return !e?.closest('p') || e.closest('p').contains(s.focusNode) || !window.__text().contains(e); }, at), true, `${where}: the press landed somewhere else`);
    // Undo and a paste are simply there.
    await watchLines(p); await p.keyboard.press('Control+z'); assert.ok(!(await seenLines(p)).some((x) => x.some((y) => y.moving)), `${where}: undo moved lines`);
    await into(p, 'Second line', 0); await watchLines(p); await p.evaluate(() => { const t = new DataTransfer(); t.setData('text/html', '<p>Pasted one</p><p>Pasted two</p>'); t.setData('text/plain', 'Pasted one\nPasted two'); window.__text().dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true })); });
    assert.ok(!(await seenLines(p)).some((x) => x.some((y) => y.moving)), `${where}: a paste moved lines`); assert.ok(await p.evaluate(() => window.__text().textContent.includes('Pasted two')));
  }
  await p.emulateMedia({ reducedMotion: 'reduce' }); await into(p, 'First line', 3); await watchLines(p); await p.keyboard.press('Enter'); assert.ok(!(await seenLines(p)).some((x) => x.some((y) => y.moving)), 'lines moved with less motion');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  return s;
}

/** Notes every short movement of a mark: what it was on, and which part of it. */
const watchMarks = (p) => p.evaluate(() => { window.__marks = []; if (window.__plain) return; const plain = (window.__plain = Element.prototype.animate); Element.prototype.animate = function (k, t) { window.__marks.push(this.tagName.toLowerCase() + (t?.pseudoElement ?? '')); return plain.call(this, k, t); }; });
async function touches(s, BASE) {
  const { p, demo: d } = s, marks = () => p.evaluate(() => window.__marks.filter((x) => /^(li::|input)/.test(x))), item = (t) => ({ type: 'listItem', content: [para(t)] });
  for (const [where, open] of [['lesson', openLesson], ['document', openDoc]]) {
    await open(p, BASE, d); await watchMarks(p);
    await put(p, [para('Words'), { type: 'bulletList', content: [item('One')] }]); assert.deepEqual(await marks(), [], `${where}: a list that was put in`);
    await into(p, 'One', 3); await p.keyboard.press('Enter'); await until(p, `${where}: a new bullet`, async () => (await marks()).length === 1);
    await p.keyboard.type('Two'); assert.equal((await marks()).length, 1, `${where}: letters in an item`); await p.keyboard.press('Control+z'); await p.waitForTimeout(200);
    await put(p, [para()]); await watchMarks(p); await p.keyboard.type('1. '); await until(p, `${where}: a new number`, async () => (await marks()).length === 1); assert.match((await marks())[0], /^li::(marker|before)$/);
    // Words put in for the teacher ease in, and leave the text as it is.
    await put(p, [para('A word that was taken')]);
    const eased = () => p.evaluate(async () => { const { easeWordsIn } = await import('/src/typing/marks.ts'), e = window.__text().editor, was = JSON.stringify(e.getJSON()); easeWordsIn(e.view, 3, 7); const on = window.__text().querySelector('.words-in')?.textContent ?? null; await new Promise((go) => setTimeout(go, 500)); return { on, after: window.__text().querySelectorAll('.words-in').length, same: was === JSON.stringify(e.getJSON()) }; });
    assert.deepEqual(await eased(), { on: 'word', after: 0, same: true });
    if (where === 'document') {
      await put(p, [para()]); await watchMarks(p); await p.keyboard.press('Control+Shift+9'); await until(p, 'a new tick box', async () => (await marks()).length === 1); assert.deepEqual(await marks(), ['input']);
      await p.keyboard.type('Bring a book'); await p.keyboard.press('Enter'); await until(p, 'the next tick box', async () => (await marks()).length === 2);
      await watchMarks(p); const box = p.locator('.cd-host ul[data-type="taskList"] input').first(); await box.click(); assert.equal(await box.isChecked(), true); await until(p, 'ticking answers', async () => (await marks()).length === 1);
      assert.equal(await p.evaluate(() => window.__text().editor.getJSON().content[0].content[0].attrs.checked), true);
    }
    await p.emulateMedia({ reducedMotion: 'reduce' }); await put(p, [{ type: 'bulletList', content: [item('One')] }]); await into(p, 'One', 3); await watchMarks(p); await p.keyboard.press('Enter'); await p.waitForTimeout(300); assert.deepEqual(await marks(), [], `${where}: with less motion`); assert.equal((await eased()).on, null); await p.emulateMedia({ reducedMotion: 'no-preference' });
  }
  return s;
}

async function calm(s, BASE) {
  const { p, demo: d } = s, on = () => p.evaluate(() => document.documentElement.dataset.calm === ''), write = async (words = ' and more and more words here and there') => { await p.keyboard.type(words, { delay: 45 }); await p.waitForTimeout(700); };
  const opacity = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetHeight).map((e) => +getComputedStyle(e).opacity), sel), settled = () => p.waitForTimeout(450);
  for (const [where, open, bar] of [['lesson', openLesson, '.lesson-tools-row > *'], ['document', openDoc, '.cd-bar > *']]) {
    await open(p, BASE, d); await put(p, [para('Some words')]); await into(p, 'Some words', 10); await p.mouse.move(600, 500); await p.mouse.move(610, 480);
    await p.keyboard.type('ab'); await p.waitForTimeout(1700); assert.equal(await on(), false, `${where}: two letters put right`); await p.waitForTimeout(1200);
    // While the letters come, not at the first pause.
    await p.keyboard.type(' and more and more words here and there', { delay: 60 }); assert.equal(await on(), true, `${where}: it didn’t calm`); await settled();
    // The bars soften and can still be read and found; the handles at the sides go.
    const bars = await opacity(bar); assert.ok(bars.length && bars.every((o) => o >= .45 && o < .7), `${where}: the bar is at ${bars}`); assert.ok((await opacity('.suite-menus')).every((o) => o >= .45));
    assert.ok((await opacity('.panel-toggle')).every((o) => o === 0), `${where}: the handles`); const sides = await opacity('.task-list, .task-side, .dn'); assert.ok(sides.length >= 2 && sides.every((o) => o >= .25 && o <= .4), `${where}: the lists and settings are at ${sides}`);
    assert.ok((await opacity('.mode-menu, .dp-share, .dp-add')).every((o) => o >= .3 && o <= .5), `${where}: the buttons`); assert.ok((await opacity('.suite-title, .task-frame, .cd-host')).every((o) => o === 1), `${where}: the name and the writing stay`);
    const bold = p.getByRole('toolbar', { name: 'Formatting' }).getByRole('button', { name: 'Bold', exact: true }); assert.ok(await bold.isEnabled());
    // As it is drawn: something laid out as though it weren’t there fades nothing in it.
    const drawn = await bold.evaluate((e) => { let o = 1; for (let x = e; x; x = x.parentElement) if (getComputedStyle(x).display !== 'contents') o *= +getComputedStyle(x).opacity; return o; }); assert.ok(drawn >= .45 && drawn < 1, `${where}: Bold is drawn at ${drawn}`);
    // Back with the pointer, Escape, a key for the menus and when a key goes somewhere else.
    await p.mouse.move(640, 470); await p.mouse.move(660, 460); await until(p, `${where}: back with the pointer`, async () => !(await on()), 1000); await settled(); assert.ok((await opacity('.panel-toggle, ' + bar)).every((o) => o === 1));
    assert.equal(await p.evaluate(() => document.documentElement.hasAttribute('data-calm')), false);
    for (const key of ['Escape', 'F10', 'Alt+F10']) { await into(p, 'Some words', 4); await write(); await until(p, `${where}: calm before ${key}`, on); await p.keyboard.press(key); assert.equal(await on(), false, `${where}: back with ${key}`); await into(p, 'Some', 2); }
    await write(); await until(p, `${where}: calm before moving on`, on); await p.evaluate(() => document.querySelector('.file-name').focus()); assert.equal(await on(), false, `${where}: back when the focus is somewhere else`);
    // Words written somewhere else calm nothing, and nothing fades while something isn’t saved.
    await p.keyboard.press('End'); await p.keyboard.type(' again and again', { delay: 60 }); await p.waitForTimeout(700); assert.equal(await on(), false, `${where}: writing the title`);
    await into(p, 'Some', 2); await p.evaluate(() => { const e = document.createElement('span'); e.className = 'save-state problem'; e.id = 'not-saved'; document.body.append(e); }); await write(); await write(); assert.equal(await on(), false, `${where}: faded while it isn’t saved`); await p.evaluate(() => document.getElementById('not-saved').remove());
  }
  // The notes of a lesson calm the page as the task does, and stay as they are themselves.
  await openLesson(p, BASE, d); const notes = p.locator('.pn-editor .ProseMirror'); await notes.click(); await p.mouse.move(600, 300); await write(' Ask them about their last holiday and write it on the board'); await write();
  assert.equal(await on(), true, 'the notes don’t calm the page'); await settled(); assert.deepEqual(await opacity('.pn'), [1]); assert.ok((await opacity('.task-list, .task-side')).every((o) => o < .5)); await p.keyboard.press('Escape');
  await openDoc(p, BASE, d); await put(p, [para('Some words')]);
  // A comment being written is not the page to fade.
  await into(p, 'Some', 2); await p.keyboard.press('Shift+End'); await p.getByRole('button', { name: 'Comment on the selection', exact: true }).first().click(); 
  await until(p, 'the comment’s own box', () => p.evaluate(() => !!document.activeElement?.matches('textarea, input, [contenteditable="true"]') && !document.activeElement.closest('.cd-host .ProseMirror'))); await p.keyboard.type('This comment is being written', { delay: 45 }); await p.waitForTimeout(700); assert.equal(await on(), false, 'a comment being written');
  // While a lesson is taught everything stays.
  await openLesson(p, BASE, d); await p.getByRole('button', { name: 'Teach live', exact: true }).click(); await p.locator('.live-panel').getByRole('tab', { name: 'Tools', exact: true }).click(); await p.locator('.live-panel').getByRole('button', { name: /^Edit the lesson/ }).click();
  await p.waitForFunction(() => !!window.__text()); await p.waitForTimeout(600); await p.evaluate(() => window.__text().editor.commands.focus('end')); await write(); await write(); assert.equal(await on(), false, 'faded while teaching');
  return s;
}

export const smoothTypingJourneys = {
  'Smooth typing: letters draw only the text, and the bars, Undo and saving keep up': onlyTheText,
  'Smooth typing: the cursor glides, and is where the browser’s own would be, in a lesson': caret('lesson'),
  'Smooth typing: the cursor glides, and is where the browser’s own would be, in a document': caret('document'),
  'Smooth typing: lines below ease into place after a teacher’s own key, and never while something else is going on': lines,
  'Smooth typing: a new bullet, number or tick box comes in softly, and ticking answers': touches,
  'Smooth typing: the page calms while somebody writes, and is back with the pointer or a key': calm,
};
