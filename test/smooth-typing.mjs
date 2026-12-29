// How writing feels (src/typing), in a lesson and in a Collab document: journeys of test/smoke.mjs.
import assert from 'node:assert/strict';

const until = async (p, what, f, ms = 15000) => { for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(100)) if (await f().catch(() => false)) return; assert.fail(what); };
const text = (t, ...marks) => ({ type: 'text', text: t, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) }), para = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? text(x) : x)) });
/** The two places a teacher writes: the task of a lesson and a document. */
async function openLesson(p, BASE, d) { await p.goto(`${BASE}/class/${d.classId}/lesson/${d.itemId}`); await p.locator('.task-row').first().waitFor(); await ready(p); }
async function openDoc(p, BASE, d, { paged = false } = {}) {
  await p.evaluate(([id]) => { const fs = JSON.parse(localStorage.mockfs); fs['sharedDocs/' + id] = { owner: 'teacher1', ownerName: 'Arda', title: 'Typing', kind: 'doc', docKey: id, members: {}, memberIds: [], createdAt: Date.now(), updatedAt: Date.now() }; localStorage.mockfs = JSON.stringify(fs); }, ['smooth-doc']);
  await p.goto(`${BASE}/doc/smooth-doc`); await p.locator('.cd-host .ProseMirror').waitFor(); await ready(p);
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
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_id, root) { look(root.current.child); }, checkDCE() {} };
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
  }
  return s;
}

export const smoothTypingJourneys = {
  'Smooth typing: letters draw only the text, and the bars, Undo and saving keep up': onlyTheText,
};
