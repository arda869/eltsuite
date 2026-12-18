import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { writeFile, unlink } from 'node:fs/promises';

// “Use your own AI”: what is copied, and how the chat’s answer is read when it is pasted back.
const built = await build({ entryPoints: ['src/lib/suiteScriptOwnAi.ts'], bundle: true, packages: 'external', platform: 'node', format: 'esm', write: false });
const file = new URL('./.suite-script-own-ai-bundle.mjs', import.meta.url);
await writeFile(file, built.outputFiles[0].text);
const { ownAiCopy, ownAiCopyLabel, ownAiExpects, ownAiFixRequest, readOwnAiAnswer, ownAiFit, ownAiFoundText, OWN_AI_CHATS } = await import(file.href);
await unlink(file);

const GUIDE = 'ELT Suite is a toolkit for English language teachers.\nFORMAT\nStart with the exact line SuiteScript v1.';
const TASK = 'SuiteScript v1\n@task(\n  title: "Room problem",\n  kind: "task"\n)\n@content()\nYour room is too noisy.\n@endtask()';
const LESSON = 'SuiteScript v1\n@activity(\n  title: "At the hotel",\n  level: "B1"\n)\n@task(\n  title: "Check in",\n  kind: "task"\n)\n@content()\nSay your name.\n@endtask()\n@task(\n  title: "Room problem",\n  kind: "task"\n)\n@content()\nYour room is too noisy.\n@endtask()\n@endactivity()';

test('one copy: the request first, then the guide, then the task', () => {
  const copy = ownAiCopy({ request: 'Add six more prompts. B1 adults, 20 minutes.', guide: GUIDE, send: 'task', material: TASK, title: 'Room problem' });
  const request = copy.whole.indexOf('Add six more prompts'), guide = copy.whole.indexOf('ELT Suite is a toolkit'), task = copy.whole.indexOf('@task(');
  assert.ok(request >= 0 && guide > request && task > guide, 'request, guide, task in that order');
  assert.match(copy.whole, /THE TASK TO CHANGE \(“Room problem”\)/);
  assert.match(copy.whole, /Return the whole task as SuiteScript in one code block/);
  assert.equal(ownAiCopyLabel('task'), 'Your request, the guide and this task');
});

test('two parts: the guide first, then the request and the task', () => {
  const copy = ownAiCopy({ request: 'Make it easier.', guide: GUIDE, send: 'lesson', material: LESSON });
  assert.ok(copy.first.startsWith('ELT Suite is a toolkit'));
  assert.doesNotMatch(copy.first, /Make it easier|@activity/);
  assert.match(copy.first, /Wait for my next message\. It has my request and the lesson\. For now, reply only “Ready”\./);
  assert.ok(copy.second.startsWith('MY REQUEST\nMake it easier.'));
  assert.match(copy.second, /THE LESSON TO CHANGE[\s\S]*@activity\(/);
  assert.doesNotMatch(copy.second, /ELT Suite is a toolkit/);
});

test('no request, and nothing sent: the AI waits, then makes a new task', () => {
  const copy = ownAiCopy({ request: '  ', guide: GUIDE, send: 'nothing' });
  assert.match(copy.whole, /^MY REQUEST\nI’ll say what I want in my next message/);
  assert.match(copy.whole, /THERE IS NO TASK YET\nMake a new whole task/);
  assert.equal(ownAiCopyLabel('nothing'), 'Your request and the guide');
  assert.equal(ownAiExpects('nothing'), 'task');
  assert.equal(ownAiExpects('lesson'), 'activity');
  assert.equal(ownAiExpects('text'), 'text');
});

test('a whole chat answer: chatter, a fenced block and a question after it', () => {
  const pasted = `Here is the task with six more prompts.\n\n\`\`\`suitescript\n${TASK}\n\`\`\`\n\nWould you like an easier version?`;
  const answer = readOwnAiAnswer(pasted);
  assert.equal(answer.status, 'found');
  assert.equal(answer.kind, 'task');
  assert.equal(answer.source, TASK);
  assert.equal(answer.title, 'Room problem');
  assert.equal(answer.problems, 0);
  assert.equal(ownAiFoundText(answer), 'Found SuiteScript for one task: “Room problem”.');
  assert.equal(ownAiFit(answer, 'task'), '');
  assert.equal(ownAiFit(answer, 'nothing'), '');
});

test('a lesson answer is counted, and must match what was sent', () => {
  const answer = readOwnAiAnswer(`\`\`\`\n${LESSON}\n\`\`\``);
  assert.equal(answer.kind, 'activity');
  assert.equal(answer.tasks, 2);
  assert.equal(ownAiFoundText(answer), 'Found SuiteScript for a lesson with 2 tasks: “At the hotel”.');
  assert.equal(ownAiFit(answer, 'lesson'), '');
  assert.match(ownAiFit(answer, 'task'), /^This answer is a whole lesson, but you asked about this task\./);
});

test('text without @task is text; problems are counted, not hidden', () => {
  const text = readOwnAiAnswer('SuiteScript v1\nListen for the @bold("room number").');
  assert.equal(text.kind, 'text');
  assert.match(ownAiFit(text, 'task'), /text without @task/);
  const broken = readOwnAiAnswer('SuiteScript v1\n@task(\n  title: "Room problem",\n  kind: "task"\n)\n@content()\n@question(type: "Multiple choice, as a list", prompt: "Which room?", options: ["14", "40"]\n@endtask()');
  assert.equal(broken.status, 'found');
  assert.equal(broken.kind, 'task');
  assert.ok(broken.problems > 0, 'the editor will mark them');
});

test('no SuiteScript: say why, and tell questions apart', () => {
  assert.deepEqual(readOwnAiAnswer('   '), { status: 'empty' });
  const none = readOwnAiAnswer('I made the task easier. Let me know what you think.');
  assert.equal(none.status, 'none');
  assert.equal(none.asked, false);
  assert.match(none.reason, /We couldn’t find SuiteScript in this answer\. SuiteScript starts with the line “SuiteScript v1”\./);
  const asked = readOwnAiAnswer('Before I start:\n1. What level are your learners?\n2. How long is the lesson?');
  assert.equal(asked.asked, true);
  assert.match(asked.reason, /^That’s expected\. Answer them in the chat/);
  assert.match(ownAiFixRequest('task'), /^Return the whole task as SuiteScript in one code block/);
  assert.match(ownAiFixRequest('lesson'), /@endactivity\(\)/);
  assert.match(ownAiFixRequest('text'), /Don’t add @task/);
});

test('the chats are plain links to a new chat', () => {
  assert.deepEqual(OWN_AI_CHATS.map(chat => chat.name), ['ChatGPT', 'Claude', 'Gemini', 'Copilot']);
  for (const chat of OWN_AI_CHATS) assert.match(chat.href, /^https:\/\/[a-z.]+\/[a-z/]*$/);
});
