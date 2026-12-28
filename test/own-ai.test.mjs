import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPlain } from './plain-load.mjs';

// “Copy for your AI”: what is copied, and how the chat’s answer is read when it is pasted back.
const P = await loadPlain("export * from './src/lib/ownAi.ts';");
const { ownAiCopy, ownAiCopyLabel, ownAiFixRequest, ownAiFoundText, ownAiUseLabel, readOwnAiAnswer, OWN_AI_CHATS } = P;

const GUIDE = P.GUIDE ?? P.plainGuide();
const TASK = '# Room problem\nComplete the email.\n\nThere is a problem with my {gap: room}. It is {choose: very / a very; correct: very} noisy.';
const LESSON = `# At the hotel\nMatch the words.\n\n{match:\nkey = opens the door\nlift = goes up and down\n}\n\n${TASK}`;

test('one copy: the request first, then the guide, then the task', () => {
  const { whole } = ownAiCopy({ request: 'Add six more prompts. B1 adults, 20 minutes.', guide: GUIDE, send: 'task', material: TASK, title: 'Room problem' });
  const request = whole.indexOf('Add six more prompts'), guide = whole.indexOf(GUIDE.trim().slice(0, 60)), task = whole.indexOf('{gap: room}');
  assert.ok(request >= 0 && guide > request && task > guide, 'request, guide, task in that order');
  assert.match(whole, /THE TASK TO CHANGE \(“Room problem”\)/);
  assert.match(whole, /Then give me the whole task again, in the same form, in one code block\./);
  assert.equal(ownAiCopyLabel('task'), 'Your request, our instructions and this task');
});

test('two parts: the guide first, then the request and the lesson', () => {
  const copy = ownAiCopy({ request: 'Make it easier.', guide: GUIDE, send: 'lesson', material: LESSON });
  assert.ok(copy.first.startsWith(GUIDE.trim().slice(0, 60)));
  assert.doesNotMatch(copy.first, /Make it easier|# At the hotel/);
  assert.match(copy.first, /Wait for my next message\. It has my request and the lesson\. For now, reply only “Ready”\.$/);
  assert.ok(copy.second.startsWith('MY REQUEST\n\nMake it easier.'));
  assert.match(copy.second, /THE LESSON TO CHANGE[\s\S]*# At the hotel/);
  assert.ok(!copy.second.includes(GUIDE.trim().slice(0, 60)));
});

test('no request and nothing sent: the AI waits, then makes a new task', () => {
  const { whole } = ownAiCopy({ request: '  ', guide: GUIDE, send: 'nothing' });
  assert.match(whole, /^MY REQUEST\n\nI’ll say what I want in my next message/);
  assert.match(whole, /There is no task yet\. Make a new one, in the form in the guide\.$/);
  assert.equal(ownAiCopyLabel('nothing'), 'Your request and our instructions');
});

test('a whole chat answer: chatter, a code block and a question after it', () => {
  const answer = readOwnAiAnswer(`Here is the task with six more prompts.\n\n\`\`\`text\n${TASK}\n\`\`\`\n\nWould you like an easier version?`);
  assert.equal(answer.status, 'found');
  assert.equal(answer.tasks.length, 1);
  assert.equal(answer.tasks[0].title, 'Room problem');
  assert.equal(answer.made, 2);
  assert.deepEqual(answer.notes.map((n) => n.text), ['The words around the code block aren’t in the task.']);
  assert.equal(ownAiFoundText(answer, 'task'), 'Found one task: “Room problem”.');
  assert.equal(ownAiUseLabel(answer, 'task'), 'Change this task');
  assert.equal(ownAiUseLabel(answer, 'nothing'), 'Add this task');
  assert.doesNotMatch(JSON.stringify(answer.tasks), /Would you like|Here is the task/);
});

test('a lesson’s answer is counted and named', () => {
  const answer = readOwnAiAnswer(`\`\`\`\n${LESSON}\n\`\`\``);
  assert.equal(answer.tasks.length, 2);
  assert.equal(ownAiFoundText(answer, 'lesson'), 'Found 2 tasks: “At the hotel” and “Room problem”.');
  assert.equal(ownAiUseLabel(answer, 'lesson'), 'Use in this lesson');
  assert.equal(ownAiUseLabel(answer, 'nothing'), 'Add 2 tasks');
});

test('text for one field has no title, and an answer in the older form is still used', () => {
  const text = readOwnAiAnswer('Listen for the {gap: room number}.');
  assert.equal(text.status, 'found');
  assert.equal(ownAiFoundText(text, 'text'), 'We found something you can use.');
  assert.equal(ownAiUseLabel(text, 'text'), 'Use this text');
  const old = readOwnAiAnswer('SuiteScript v1\nListen for the @bold("room number").');
  assert.equal(old.old, true);
  assert.equal(ownAiFoundText(old, 'text'), 'We found something you can use.');
});

test('something in brackets we don’t know is noted with its line, and the rest still comes in', () => {
  const answer = readOwnAiAnswer('# Hotel words\nComplete.\n\nThe {gap: key} is here.\n{gapp: lift}');
  assert.equal(answer.status, 'found');
  assert.equal(answer.made, 1);
  assert.equal(answer.notes.length, 1);
  assert.equal(answer.notes[0].line, 5);
  assert.match(JSON.stringify(answer.tasks), /\{gapp: lift\}/);
});

test('nothing to use: say why, and tell questions apart', () => {
  assert.deepEqual(readOwnAiAnswer('   '), { status: 'empty' });
  const none = readOwnAiAnswer('I made the task easier. Let me know what you think.');
  assert.equal(none.status, 'none');
  assert.equal(none.asked, false);
  assert.match(none.reason, /^We couldn’t find a task in this answer\./);
  const asked = readOwnAiAnswer('Before I start:\n1. What level are your learners?\n2. How long is the lesson?');
  assert.equal(asked.asked, true);
  assert.match(asked.reason, /^This is normal\. Answer the questions in the chat/);
  assert.match(ownAiFixRequest('task'), /^Write the whole task again in one code block\. Start it with #/);
  assert.match(ownAiFixRequest('lesson'), /Start each task with #/);
  assert.doesNotMatch(ownAiFixRequest('text'), /#/);
});

test('nothing a teacher copies names the old form, a source, a publisher or a product', () => {
  for (const send of ['task', 'lesson', 'text', 'nothing']) {
    const { whole } = ownAiCopy({ request: 'Make it easier.', guide: GUIDE, send, material: TASK });
    assert.doesNotMatch(whole.replaceAll('https://www.example.com', ''), /SuiteScript|https?:|@\w+\(|Cambridge|Oxford|Pearson|Macmillan|National Geographic|ChatGPT|Claude|Gemini|Copilot|isbn/i);
  }
});

test('the chats are plain links to a new chat', () => {
  assert.deepEqual(OWN_AI_CHATS.map((chat) => chat.name), ['ChatGPT', 'Claude', 'Gemini', 'Copilot']);
  for (const chat of OWN_AI_CHATS) assert.match(chat.href, /^https:\/\/[a-z.]+\/[a-z/]*$/);
});
