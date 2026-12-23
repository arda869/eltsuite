// Mail merge without a browser: reading tables, a class's names within the organisation's rules, filling in.
// Run: node test/collab-merge.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const r = await build({ stdin: { contents: "export * from './src/collab/merge/table'; export * from './src/collab/merge/people'; export * from './src/collab/merge/fill';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm' });
const m = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));

// Tables.
assert.deepEqual(m.readTable('First name\tHours\nAna\t40\nBob\t\n\n'), { fields: ['First name', 'Hours'], rows: [{ 'First name': 'Ana', Hours: '40' }, { 'First name': 'Bob', Hours: '' }] });
assert.deepEqual(m.readTable('\uFEFFName,Note\r\n"Lee, Ann","She said ""yes""\nand left"\r\n').rows, [{ Name: 'Lee, Ann', Note: 'She said "yes"\nand left' }]);
assert.deepEqual(m.readTable('Ad;Not\nÇağrı;4,5').rows, [{ Ad: 'Çağrı', Not: '4,5' }]);
assert.deepEqual(m.readTable('Name,name,,\nA,B,C,').fields, ['Name', 'name 2', 'Column 3']);
assert.equal(m.readTable('just some words'), null); assert.equal(m.readTable(''), null);
const many = m.readTable('N\n' + Array.from({ length: 230 }, (_, i) => i + 1).join('\n')); assert.equal(many.rows.length, 200); assert.equal(many.cut, 30);
assert.equal(m.readBytes(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9])), 'José'); assert.equal(m.readBytes(new TextEncoder().encode('Çağrı')), 'Çağrı');
assert.equal(m.valueOf({ 'First name': 'Ana' }, 'first_name'), 'Ana'); assert.equal(m.valueOf({ A: '' }, 'a'), ''); assert.equal(m.valueOf({ A: '' }, 'b'), undefined);

// A class: only names the rules allow, and never an address.
const cls = { name: 'B1 Evening', level: 'B1', nicknames: {} }, two = [{ id: '2', displayName: 'Bob Stone', authUid: 'x', email: 'b@x.example' }, { id: '1', displayName: 'Ana Maria Lopez' }], all = ['first', 'initial', 'full', 'nick'];
const c = m.classPeople(cls, two, all, 'Ms K');
assert.deepEqual(c.rows[0], { 'First name': 'Ana', 'Full name': 'Ana Maria Lopez', 'First name and initial': 'Ana L.', Class: 'B1 Evening', Level: 'B1', Teacher: 'Ms K' });
assert.ok(!JSON.stringify(c).includes('@') && !JSON.stringify(c).includes('"x"'));
assert.deepEqual(m.classPeople(cls, two, ['first'], 'T').fields, ['First name', 'Class', 'Level', 'Teacher']);
assert.ok(!JSON.stringify(m.classPeople(cls, two, ['first'], 'T')).includes('Stone'));
const nick = m.classPeople({ ...cls, nicknames: { 2: 'Bobby' } }, two, ['nick'], 'T'); assert.deepEqual(nick.rows.map((x) => x.Nickname), ['Ana', 'Bobby']); assert.ok(!nick.fields.includes('First name'));

// Filling in.
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((x) => ({ type: x })) } : {}) }), f = (name, ...marks) => ({ type: 'mergeField', attrs: { name }, ...(marks.length ? { marks: marks.map((x) => ({ type: x })) } : {}) }), p = (...x) => ({ type: 'paragraph', content: x });
const words = (n) => (n.type === 'text' ? n.text : n.type === 'hardBreak' ? '/' : (n.content ?? []).map(words).join('')), one = (doc, row) => m.fillOne({ type: 'doc', content: doc }, row).map(words);
assert.deepEqual(one([p(t('Dear '), f('Title'), t(' '), f('Name'), t(','))], { Title: '', Name: 'Ana' }), ['Dear Ana,']);
assert.deepEqual(one([p(t('Dear '), f('Name'), t(', hello'))], { Name: '' }), ['Dear , hello']);
assert.deepEqual(one([p(f('Line 1')), p(f('Line 2')), p(f('Line 3'))], { 'Line 1': 'A', 'Line 2': '', 'Line 3': 'C' }), ['A', 'C']);
assert.deepEqual(one([p(f('Address'))], { Address: '1 High St\nLeeds' }), ['1 High St/Leeds']);
assert.deepEqual(one([p(f('Nope'))], { A: 'x' }), ['«Nope»']);
const cell = m.fillOne({ content: [{ type: 'tableCell', content: [p(f('A'))] }] }, { A: '' })[0]; assert.deepEqual(cell.content, [{ type: 'paragraph' }], 'a cell keeps a line');
assert.deepEqual(m.fillOne({ content: [p(f('A', 'bold', 'comment'))] }, { A: 'x' }), [p(t('x', 'bold'))]);
assert.deepEqual(one([p(t('keep'), t('gone', 'suggestDel'), t(' in', 'suggestIns'))], {}), ['keep in']);
const src = { type: 'doc', content: [p(f('A')), { type: 'paragraph' }] }, before = JSON.stringify(src), done = m.fillAll(src, [{ A: '1' }, { A: '2' }, { A: '3' }]);
assert.deepEqual(done.content.map((n) => (n.type === 'docPageBreak' ? '|' : words(n))), ['1', '|', '2', '|', '3']); assert.equal(JSON.stringify(src), before, 'the document itself stays as it is');
assert.deepEqual(m.fieldsIn(src), ['A']);
console.log('collab mail merge: OK');
