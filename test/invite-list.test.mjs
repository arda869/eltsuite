// A list of teachers pasted into Invite teachers.   node --test test/invite-list.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const { outputFiles } = await build({ entryPoints: ['src/pages/admin/inviteList.ts'], bundle: true, write: false, format: 'esm' });
const { fromText } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const read = (text) => fromText(text, false).map((r) => [r.name, r.email, r.title].join('|'));

test('a spreadsheet: commas, semicolons or tabs, in any order, with or without a first line of names', () => {
  assert.deepEqual(read('Name,Email,Job title\nSofia Rossi,sofia@school.example,Senior teacher\n"Tariq Aziz";tariq@school.example\nlena@school.example\tLena Park\tTeacher'), [
    'Sofia Rossi|sofia@school.example|Senior teacher', 'Tariq Aziz|tariq@school.example|', 'Lena Park|lena@school.example|Teacher']);
});
test('an email program or a document: “Name <email>”, “Name email” and only an email', () => {
  assert.deepEqual(read('Ayşe Kaya <Ayse@school.example>\nTom O’Neil tom.oneil@school.example\nmailto:mia@school.example\n“Leo Park” (leo@school.example).'), [
    'Ayşe Kaya|ayse@school.example|', 'Tom O’Neil|tom.oneil@school.example|', '|mia@school.example|', 'Leo Park|leo@school.example|']);
});
test('several people on one line, the name before or after the email', () => {
  assert.deepEqual(read('Ayşe Kaya <ayse@school.example>, Tom Reed <tom@school.example>; lena@school.example'), ['Ayşe Kaya|ayse@school.example|', 'Tom Reed|tom@school.example|', '|lena@school.example|']);
  assert.deepEqual(read('ayse@school.example Ayşe, tom@school.example Tom'), ['Ayşe|ayse@school.example|', 'Tom|tom@school.example|']);
});
test('a line with no email keeps its name, so the window can say what is wrong', () => {
  assert.deepEqual(read('Tariq Aziz\n\n   \nSofia, sofia at school'), ['Tariq Aziz||', 'Sofia||sofia at school']);
});
