// A task has one instruction now, but a paper instruction saved before that (by hand, with “Write it
// for paper”, on a sub-task, in the Resource Hub or by SuiteScript's @paperInstructions) still prints in
// its place, and the editor shows it with one button that takes it away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { writeFile, unlink } from 'node:fs/promises';

const load = async (entry, name) => {
  const built = await build({ entryPoints: [entry], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
  const file = new URL(`./.${name}-test-bundle.mjs`, import.meta.url);
  await writeFile(file, built.outputFiles[0].text);
  try { return await import(file.href); } finally { await unlink(file); }
};
const { taskInstructionOnPaper, subTaskPaperInstruction, hubInstructionOnPaper, savedPaperInstruction, withoutPaperInstruction } = await load('src/lib/paperInstruction.ts', 'paper-instruction');
const { projectSuiteScriptClassTask } = await load('src/lib/suiteScriptApply.ts', 'paper-instruction-suite');

const doc = (text, bold = false) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text, ...(bold ? { marks: [{ type: 'bold' }] } : {}) }] }] });
const emptyDocs = [{ type: 'doc', content: [] }, { type: 'doc', content: [{ type: 'paragraph' }] }, { type: 'doc' }];

test('a saved paper instruction prints in place of the task’s instruction', () => {
  // Plain words for both, as most teachers wrote them.
  assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', print: { instr: 'Circle the right word.' } }), { instructions: 'Circle the right word.', instrDoc: null });
  // Plain paper words drop the screen instruction's formatting: the paper words print, nothing else.
  assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', instrDoc: doc('Tap the right word.', true), print: { instr: ' Circle the right word. ', instrDoc: null } }), { instructions: 'Circle the right word.', instrDoc: null });
  // A formatted paper instruction prints with its formatting.
  const paper = doc('Circle the right word.', true);
  assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', instrDoc: doc('Tap the right word.', true), print: { instr: 'Circle the right word.', instrDoc: paper } }), { instructions: 'Circle the right word.', instrDoc: paper });
  // Formatted paper words saved without the plain copy still win.
  assert.equal(taskInstructionOnPaper({ instructions: 'Tap.', instrDoc: doc('Tap.'), print: { instr: '', instrDoc: paper } }).instrDoc, paper);
  // Words written only for paper print when the task has no other instruction.
  assert.deepEqual(taskInstructionOnPaper({ instructions: '', print: { instr: 'Circle the right word.' } }), { instructions: 'Circle the right word.', instrDoc: null });
});

test('a task with no paper instruction prints its one instruction, with its formatting', () => {
  const screen = doc('Tap the right word.', true);
  for (const print of [undefined, null, {}, { gap: 'medium', lines: 3 }, { instr: '', instrDoc: null }, { instr: '   ' }])
    assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', instrDoc: screen, print }), { instructions: 'Tap the right word.', instrDoc: screen }, JSON.stringify(print));
  // SuiteScript stores a paper document for every task, empty when the script has none: that is not one.
  for (const empty of emptyDocs) {
    assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', instrDoc: screen, print: { instr: '', instrDoc: empty } }), { instructions: 'Tap the right word.', instrDoc: screen });
    assert.equal(savedPaperInstruction({ instr: '', instrDoc: empty }), null);
  }
});

test('SuiteScript @paperInstructions() prints on paper, with or without a screen instruction', async () => {
  const task = (instructions, paperInstructions) => projectSuiteScriptClassTask({ title: 'Welcome', kind: 'task', paper: { gap: 'medium' }, instructions, content: doc('Where do you live?'), notes: doc(''), paperInstructions }, 'sample-class');
  const both = (await task(doc('Ask your partner.'), doc('Write the answer.'))).publicTask;
  assert.equal(taskInstructionOnPaper(both).instructions, 'Write the answer.');
  assert.match(JSON.stringify(taskInstructionOnPaper(both).instrDoc), /Write the answer\./);
  assert.equal(savedPaperInstruction(both.print), 'Write the answer.');
  // No screen instruction: SuiteScript still stores an (empty) instruction document beside it.
  const paperOnly = (await task({ type: 'doc', content: [] }, doc('Write the answer.'))).publicTask;
  assert.equal(taskInstructionOnPaper(paperOnly).instructions, 'Write the answer.');
  assert.match(JSON.stringify(taskInstructionOnPaper(paperOnly).instrDoc), /Write the answer\./);
  // No @paperInstructions(): the one instruction prints, and the editor shows no paper line.
  const one = (await task(doc('Ask your partner.'), { type: 'doc', content: [] })).publicTask;
  assert.equal(taskInstructionOnPaper(one).instructions, 'Ask your partner.');
  assert.match(JSON.stringify(taskInstructionOnPaper(one).instrDoc), /Ask your partner\./);
  assert.equal(savedPaperInstruction(one.print), null);
  assert.equal(one.print.gap, 'medium');
});

test('a sub-task’s saved paper instruction prints in place of its own', () => {
  assert.equal(subTaskPaperInstruction({ instr: 'Tap the answer.', paperInstr: ' Circle the answer. ' }), 'Circle the answer.');
  for (const attrs of [{ instr: 'Tap the answer.', paperInstr: '' }, { instr: 'Tap the answer.', paperInstr: '   ' }, { instr: 'Tap the answer.' }, { paperInstr: 3 }, null, undefined])
    assert.equal(subTaskPaperInstruction(attrs), '', JSON.stringify(attrs));
});

test('a Resource Hub section’s saved print instruction prints in the Hub’s Paper view', () => {
  const screen = doc('Bold online directions', true), paper = doc('Bold paper directions', true);
  const section = { instructions: 'Online directions', instrDoc: screen };
  assert.deepEqual(hubInstructionOnPaper({ ...section, printInstructions: 'Paper directions', printInstrDoc: paper }), { instructions: 'Paper directions', instrDoc: paper });
  assert.deepEqual(hubInstructionOnPaper({ ...section, printInstructions: 'Paper directions' }), { instructions: 'Paper directions', instrDoc: null });
  assert.deepEqual(hubInstructionOnPaper({ ...section, printInstructions: '', printInstrDoc: paper }), { instructions: 'Online directions', instrDoc: paper });
  // None saved (or an empty one carried from a SuiteScript lesson): the section's one instruction.
  for (const none of [{}, { printInstructions: '', printInstrDoc: null }, ...emptyDocs.map((printInstrDoc) => ({ printInstructions: '', printInstrDoc }))])
    assert.deepEqual(hubInstructionOnPaper({ ...section, ...none }), { instructions: 'Online directions', instrDoc: screen }, JSON.stringify(none));
  assert.deepEqual(hubInstructionOnPaper({ instructions: 'Online directions' }), { instructions: 'Online directions', instrDoc: null });
});

test('the editor shows a saved paper instruction, and “Use the same on paper” leaves one instruction', () => {
  assert.equal(savedPaperInstruction({ instr: ' Circle the right word. ' }), 'Circle the right word.');
  assert.equal(savedPaperInstruction({ instr: '', instrDoc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Circle the ' }, { type: 'text', text: 'right', marks: [{ type: 'bold' }] }, { type: 'hardBreak' }, { type: 'text', text: 'word.' }] }] } }), 'Circle the right word.');
  // A paper instruction with no words (a picture alone) is still one: it prints, so the line shows.
  assert.equal(savedPaperInstruction({ instrDoc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src: 'x' } }] }] } }), '');
  for (const none of [undefined, null, {}, { gap: 'long' }, { instr: '', instrDoc: null }, { instr: '  ' }]) assert.equal(savedPaperInstruction(none), null, JSON.stringify(none));

  const print = { gap: 'medium', lines: 3, show: 'both', breakBefore: 'page', instr: 'Circle the right word.', instrDoc: doc('Circle the right word.', true) };
  const cleared = withoutPaperInstruction(print);
  assert.deepEqual(cleared, { gap: 'medium', lines: 3, show: 'both', breakBefore: 'page', instr: '', instrDoc: null }, 'the other paper settings stay');
  assert.equal(print.instr, 'Circle the right word.', 'the saved settings are not changed in place');
  assert.equal(savedPaperInstruction(cleared), null);
  const screen = doc('Tap the right word.', true);
  assert.deepEqual(taskInstructionOnPaper({ instructions: 'Tap the right word.', instrDoc: screen, print: cleared }), { instructions: 'Tap the right word.', instrDoc: screen });
  assert.deepEqual(withoutPaperInstruction(null), { instr: '', instrDoc: null });
});

test('print, Word and the Paper view take the instruction from the one place, and nothing adds a paper instruction', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const worksheet = read('src/lib/worksheet.ts');
  assert.match(worksheet, /= taskInstructionOnPaper\(t\)/);
  assert.match(worksheet, /const paperOwn = subTaskPaperInstruction\(a\);/);
  assert.match(read('src/resourceHub/HubSheet.tsx'), /= hubInstructionOnPaper\(s\)/);
  // The Hub's own copies of a sub-task for paper keep the saved paper instruction first.
  for (const path of ['src/resourceHub/HubSheet.tsx', 'src/resourceHub/ResourceDetail.tsx']) assert.ok(read(path).includes("instr: node.attrs?.paperInstr?.trim() || node.attrs?.instr || ''"), path);
  assert.ok(read('src/resourceHub/ResourceRichPdf.ts').includes("String(node.attrs?.paperInstr || node.attrs?.instr || '').trim()"));
  // The editor only ever takes one away: a sub-task's is set to '', a task's goes through withoutPaperInstruction.
  const subTask = read('src/editor/SubTask.tsx'), editor = read('src/pages/LessonEditor.tsx');
  assert.deepEqual(subTask.match(/paperInstr:(?! \{ default)[^,})]*/g).map((set) => set.trim()), ["paperInstr: ''"]);
  assert.match(editor, /print: withoutPaperInstruction\(task\.print\)/);
  assert.doesNotMatch(editor + subTask, /instrDoc, instr \}|Instruction on paper|Write it for paper/);
});
