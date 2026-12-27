// Document tabs: older documents open as one tab, tabs keep separate text, duplicate copies the
// text, removing a tab removes its text, and the whole document lists every tab in order.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
// Written inside node_modules so it shares the one copy of yjs with this test.
await build({ entryPoints: ['src/collab/tabs.ts'], bundle: true, outfile: 'node_modules/.cache/collab-tabs-test.mjs', format: 'esm', platform: 'node', external: ['react', 'yjs'], logLevel: 'silent' });
const T = await import(new URL('../node_modules/.cache/collab-tabs-test.mjs', import.meta.url));
const Y = await import('yjs');
const para = (text) => { const p = new Y.XmlElement('paragraph'); p.insert(0, [new Y.XmlText(text)]); return p; };
const textOf = (f) => f.toArray().map((n) => n.toString().replace(/<[^>]+>/g, '')).join('|');
const doc = new Y.Doc();
doc.getXmlFragment('default').insert(0, [para('Aims')]);
assert.deepEqual(T.readTabs(doc), [T.FIRST_TAB], 'an older document is one tab');
const b = T.addTab(doc, 'Learner A');
doc.getXmlFragment(T.fieldOf(b)).insert(0, [para('Lisbon')]);
assert.equal(textOf(doc.getXmlFragment('default')), 'Aims');
assert.equal(textOf(doc.getXmlFragment(T.fieldOf(b))), 'Lisbon');
T.renameTab(doc, b, '  Learner B  ');
assert.equal(T.readTabs(doc)[1].title, 'Learner B');
const c = T.duplicateTab(doc, b);
assert.equal(textOf(doc.getXmlFragment(T.fieldOf(c))), 'Lisbon');
assert.deepEqual(T.readTabs(doc).map((t) => t.title), ['Tab 1', 'Learner B', 'Learner B (copy)']);
T.moveTab(doc, c, -2);
assert.equal(T.readTabs(doc)[0].id, c);
T.removeTab(doc, b);
assert.equal(doc.getXmlFragment(T.fieldOf(b)).length, 0);
assert.equal(T.readTabs(doc).length, 2);
// On paper and in downloads: only tabs somebody has named have a heading, and only when there are several of those.
const whole = () => T.allTabsJSON(doc, (f) => ({ content: f.toArray().map((n) => ({ type: 'p', text: textOf({ toArray: () => [n] }) })) })).content, headings = () => whole().filter((n) => n.type === 'heading').map((n) => n.content[0].text);
assert.deepEqual(headings(), [], 'one named tab and a “Tab 1”: no headings');
assert.deepEqual(whole().map((n) => n.type), ['p', 'docPageBreak', 'p'], 'every tab is there, each on its own page');
assert.equal(whole()[1].attrs.tabStart, true, 'its numbers start again, as on screen');
const plain = T.addTab(doc); T.renameTab(doc, 'default', 'Answer key');
assert.deepEqual(headings(), ['Learner B (copy)', 'Answer key'], 'several named tabs keep their names; “Tab 3” is never on the page');
T.removeTab(doc, plain); T.renameTab(doc, c, 'Tab 2'); T.renameTab(doc, 'default', 'Tab 1');
assert.deepEqual(headings(), [], 'only the names tabs are given when they are made: no headings');
T.removeTab(doc, c); assert.throws(() => assert.notEqual(T.readTabs(doc).length, 1));
T.removeTab(doc, 'default'); assert.equal(T.readTabs(doc).length, 1, 'the last tab stays');

// Two people changing the tabs at the same moment: nothing doubles and no text goes.
const pair = (f) => { const x = new Y.Doc(), y = new Y.Doc(); x.getXmlFragment('default').insert(0, [para('Aims')]); if (f) f(x); Y.applyUpdate(y, Y.encodeStateAsUpdate(x)); return [x, y, () => { const u = Y.encodeStateAsUpdate(x), v = Y.encodeStateAsUpdate(y); Y.applyUpdate(x, v); Y.applyUpdate(y, u); assert.deepEqual(T.readTabs(x), T.readTabs(y)); }]; };
const titles = (d) => T.readTabs(d).map((t) => t.title).sort();
{ const [x, y, meet] = pair(); T.addTab(x, 'Mine'); T.addTab(y, 'Theirs'); meet(); assert.deepEqual(titles(x), ['Mine', 'Tab 1', 'Theirs']); }
{ let one; const [x, y, meet] = pair((d) => { one = T.addTab(d, 'One'); }); T.renameTab(x, one, 'Renamed'); T.addTab(y, 'Two'); T.moveTab(y, 'default', 1); meet(); assert.deepEqual(titles(x), ['Renamed', 'Tab 1', 'Two']); assert.equal(textOf(x.getXmlFragment('default')), 'Aims'); }
{ let one; const [x, y, meet] = pair((d) => { one = T.addTab(d, 'One'); d.getXmlFragment(T.fieldOf(one)).insert(0, [para('Kept')]); }); T.removeTab(x, 'default'); T.renameTab(y, one, 'Still here'); meet(); assert.deepEqual(titles(x), ['Still here']); assert.equal(textOf(x.getXmlFragment(T.fieldOf(one))), 'Kept'); }
// A document doubled by an older version of the app: each tab shows once, with its text, and taking one away leaves the other.
{ const x = new Y.Doc(); x.getXmlFragment('default').insert(0, [para('Aims')]); x.getXmlFragment('tab-b').insert(0, [para('Lisbon')]);
  x.getArray('tabList').insert(0, [T.FIRST_TAB, { id: 'b', title: 'Tab 2' }, T.FIRST_TAB, { id: 'b', title: 'Learner B' }]);
  assert.deepEqual(T.readTabs(x).map((t) => t.title), ['Tab 1', 'Learner B']); assert.equal(textOf(x.getXmlFragment('default')) + textOf(x.getXmlFragment('tab-b')), 'AimsLisbon');
  T.moveTab(x, 'b', -1); assert.deepEqual(T.readTabs(x).map((t) => t.id), ['b', 'default']); T.removeTab(x, 'default'); assert.deepEqual(T.readTabs(x).map((t) => t.id), ['b']); assert.equal(textOf(x.getXmlFragment('tab-b')), 'Lisbon'); }
// Deleting a tab can be undone: it is back where it was, with its words, also after somebody else has written in another tab.
{ const [x, y, meet] = pair((d) => { const one = T.addTab(d, 'One'); d.getXmlFragment(T.fieldOf(one)).insert(0, [para('Kept')]); T.addTab(d, 'Two'); }), one = T.readTabs(x)[1].id;
  const back = T.removeTab(x, one); y.getXmlFragment('default').insert(1, [para('Theirs')]); meet(); assert.deepEqual(T.readTabs(y).map((t) => t.title), ['Tab 1', 'Two']);
  assert.equal(back(), true); meet(); assert.deepEqual(T.readTabs(y).map((t) => t.title), ['Tab 1', 'One', 'Two']); assert.equal(textOf(y.getXmlFragment(T.fieldOf(one))), 'Kept'); assert.equal(textOf(x.getXmlFragment('default')), 'Aims|Theirs'); }
console.log('PASS document tabs');
