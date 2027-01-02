// Small rules of files: what a copy is called, and which files are never kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyName, freeCopyName } from '../src/lib/copyName.ts';
import { isProgram, programName } from '../src/lib/programFile.ts';

test('a copy of a copy is “(copy 2)”, then “(copy 3)”', () => {
  assert.equal(copyName('When can we meet?'), 'When can we meet? (copy)');
  assert.equal(copyName('When can we meet? (copy)'), 'When can we meet? (copy 2)');
  assert.equal(copyName('When can we meet? (copy 2)'), 'When can we meet? (copy 3)');
  assert.equal(copyName('Plan', ['plan', 'Plan (Copy)', 'Plan (copy 2)']), 'Plan (copy 3)', 'the first made twice too');
  assert.equal(copyName('The (copy) room'), 'The (copy) room (copy)');
  assert.equal(freeCopyName('Plan (copy)', ['Plan', 'Plan (copy)']), 'Plan (copy 2)');
  assert.equal(freeCopyName('Plan', ['Plan']), 'Plan', 'a name somebody chose is left alone');
});
test('programs and scripts are refused by name, and by how they start', async () => {
  for (const n of ['setup.exe', 'SETUP.EXE', 'run.bat', 'a.ps1', 'x.vbs', 'app.jar', 'get.sh', 'game.apk', 'Install.dmg', 'worksheet.pdf.exe', 'macro.js', 'a.scr ', 'a.cmd.']) assert.equal(programName(n), true, n);
  for (const n of ['worksheet.pdf', 'Unit 1.docx', 'dialogue.wav', 'notes', 'film.mp4', 'shell.txt', 'marks.xlsx', 'exe', 'The exe file']) assert.equal(programName(n), false, n);
  const file = (name, ...b) => new File([new Uint8Array(b)], name), text = (name, t) => new File([t], name);
  assert.equal(await isProgram(file('holiday photo', 0x4d, 0x5a, 0x90, 0, 3, 0)), true, 'a Windows program with no ending');
  assert.equal(await isProgram(file('notes.txt', 0x7f, 0x45, 0x4c, 0x46, 2)), true); assert.equal(await isProgram(file('a', 0xcf, 0xfa, 0xed, 0xfe)), true);
  assert.equal(await isProgram(text('read me', '#!/bin/sh\nrm')), true);
  assert.equal(await isProgram(text('read me', 'MZ is how this text begins, and it goes on for a while after that.')), false);
  assert.equal(await isProgram(text('read me', '#! not a script')), false); assert.equal(await isProgram(text('notes', 'Bring the worksheets.')), false); assert.equal(await isProgram(new File([], 'empty')), false);
});
