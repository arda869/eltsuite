// Agreeing to AI is one shared place: no page calls an AI job on our server any other way, and every job that sends
// something to an AI company asks for the answer first.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiWaits, needAiYes, needsAsking, saidYes } from '../functions/ai/permission.js';

const files = (dir, ext) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => f.name === 'node_modules' ? [] : f.isDirectory() ? files(join(dir, f.name), ext) : ext.test(f.name) ? [join(dir, f.name)] : []);
// The jobs that send words, work or voices to an AI company.
const JOBS = ['lessonAssistant', 'surveyThemes', 'surveyTranslate', 'surveyAnswersNow', 'flashcardDrafts', 'teachingDefinition', 'briefImage', 'classroomGameDraft', 'speakingTask', 'writingFeedback', 'pronunciationSuggest', 'lessonPlanDraft', 'recordingSpeech', 'recordingDialogue', 'recordingSong', 'recordingLyrics', 'recordingTranscript', 'videoStudio', 'askSchwa', 'appliedLinguisticsAnalysis', 'voiceNoteWords'];
// Looks up what is already there and sends nothing: the saved script of a recording.
const LOOKUPS = [['src/media/Player.tsx', 'restoreAudioScript']];

test('pages call AI jobs only with aiCallable or liveCallable', () => {
  const found = [];
  for (const f of files('src', /\.tsx?$/)) for (const line of readFileSync(f, 'utf8').split('\n')) {
    if (!line.includes('httpsCallable') || line.startsWith('import ')) continue;
    if (JOBS.some((j) => new RegExp(`['"]${j}['"]`).test(line)) && !LOOKUPS.some(([p, w]) => f.endsWith(p) && line.includes(w))) found.push(f);
  }
  assert.deepEqual(found, []);
  // Both of them ask.
  assert.match(readFileSync('src/ai/live/run.ts', 'utf8'), /withAiYes\(\(\) => call\(\)\(data\)\)/);
  assert.match(readFileSync('src/lib/aiYes.ts', 'utf8'), /withAiYes\(\(\) => \(made/);
});

test('our server asks before anything is sent, and only a teacher’s yes counts, for them and for their class', async () => {
  const db = (docs) => ({ doc: (p) => ({ get: async () => ({ exists: !!docs[p], get: (k) => docs[p]?.[k], data: () => docs[p] }) }) });
  const world = (teacher, learner) => db({ 'users/ana': { role: 'teacher' }, 'users/u-mia': { role: 'learner', classId: 'c1' }, 'classes/c1': { teacherId: 'ana' }, ...(teacher ? { 'aiAgreements/ana': { answer: teacher } } : {}), ...(learner ? { 'aiAgreements/u-mia': { answer: learner } } : {}) });
  assert.equal(await saidYes(world('yes'), 'ana'), true);
  for (const a of ['later', undefined]) {
    assert.equal(await saidYes(world(a), 'ana'), false);
    await assert.rejects(needAiYes(world(a), 'ana'), (e) => e.code === 'failed-precondition' && e.details.reason === 'ai-permission' && e.details.who === 'ask');
  }
  // A learner: the teacher's answer counts, the learner is told first, and can turn AI off. A learner's own yes opens nothing.
  assert.equal(await aiWaits(world('yes', 'told'), 'u-mia'), ''); assert.equal(await aiWaits(world('yes'), 'u-mia'), 'tell'); assert.equal(await aiWaits(world('yes', 'later'), 'u-mia'), 'off');
  for (const a of ['later', undefined]) for (const l of ['yes', 'told', undefined]) assert.equal(await aiWaits(world(a, l), 'u-mia'), 'teacher');
  assert.equal(await aiWaits(db({}), undefined), 'ask'); assert.equal(await aiWaits(db({}), 'a/b'), 'ask');
  assert.equal(needsAsking('lessonDraft'), true);
  assert.equal(needsAsking('aiRoutingCheck'), false);
});

test('every provider request goes through the two places that ask', () => {
  assert.match(readFileSync('functions/ai/feature-usage.js', 'utf8'), /needAiYes\(/);
  assert.match(readFileSync('functions/costs/ledger.js', 'utf8'), /needAiYes\(/);
  assert.match(readFileSync('functions/messaging/voice-notes.js', 'utf8'), /saidYes\(/);
});

test('the window names each company the Trust pages name', () => {
  const ask = readFileSync('src/components/AiYes.tsx', 'utf8'), trust = readFileSync('src/public/Trust.tsx', 'utf8');
  for (const c of ['OpenAI', 'Google', 'Anthropic', 'ElevenLabs', 'Microsoft', 'Runway']) { assert.ok(ask.includes(c), c); assert.ok(trust.includes(c), c); }
});
