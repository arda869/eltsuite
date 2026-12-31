// What each job shows in the stand-in when localStorage.mockLive is set. Each scene uses the server’s own views.
import { firstTask, pause, repairedTask, scene, taskNotes, taskScene, write } from './live';
import { forHelp, helpScene } from './task-help';
import { readingNotes, reviewNotes } from '../../functions/ai/live-notes.js';

scene('lessonAssistant:fileTaskAiDraft', async (live, d, signal) => {
  if (forHelp(d)) { await helpScene(live, d, signal); return undefined; }
  if (!['next', 'differentiate'].includes(d.mode)) return undefined;
  const result = await taskScene(live, signal, undefined, d.howMany);
  const error = localStorage.getItem('mockLive') === 'fail' ? 'We couldn’t finish this draft. Your lesson hasn’t changed. Try again.' : undefined;
  localStorage.setItem('fileAi.fixture', JSON.stringify({ result, error }));
  await pause(50, signal);
  return undefined; // the ordinary answer follows, from the fixture just written
});

// ---- Lessons, in Make a whole lesson
const stages = [
  ['Markets we know', 'Get learners talking about places they shop', 'Talk about a market you’ve been to', 6, 'Pairs'],
  ['Mina’s first night', 'Understand a short story about a new food stall', 'Read and put the evening in order', 12, 'On your own'],
  ['What happened, what was happening', 'Notice when we use the past simple and continuous', 'Sort six sentences into two groups', 10, 'Pairs'],
  ['My busiest evening', 'Use both forms to tell a true story', 'Plan and tell your own story', 14, 'Groups'],
  ['One thing I’ll keep', 'Look back on the language and the story', 'Write one sentence to remember', 3, 'On your own'],
].map(([title, aim, learnerAction, minutes, interaction], i) => ({ id: 's' + (i + 1), title, aim, learnerAction, minutes, interaction, activityType: 'Task', material: 'TEACHER ONLY material', outcome: 'An outcome' }));
const start = (live: any, level = 'B1') => { live.stage('read'); for (const line of readingNotes({ level })) live.note(line, 'read'); live.note('Your class recently did “Weekend stories”, so I’m building on that.', 'read'); };
scene('lessonAssistant:outline', async (live, d, signal) => {
  if (d.revision) return undefined;
  const { outlineView } = await import('../../functions/ai/live-lesson-views.js');
  start(live, d.brief.level); live.view('outline', outlineView); await pause(1300, signal);
  const outline = { title: 'A night at the market', outcomes: ['Tell a story with the past simple and continuous'], methodology: 'Task-based', rationale: 'SECRET rationale', stages };
  live.stage('write'); await write(live, 'outline', { title: outline.title, stages, rationale: outline.rationale }, signal, 9, 50);
  return { outline };
});
scene('lessonAssistant:plan', async (live, d, signal, answer) => {
  if (d.revision || !d.outline?.stages) return undefined;
  const { planView } = await import('../../functions/ai/live-lesson-views.js');
  const reply = await answer!(), base = reply.plan.stages[0];
  const plan = { ...reply.plan, title: d.outline.title, stages: d.outline.stages.map((s: any) => ({ ...base, ...s, procedures: `Set the scene, then give learners a minute to think. ${s.learnerAction}. Listen, and note two good sentences to share.`, instructions: s.learnerAction + '.' })) };
  start(live, d.brief.level); live.view('plan', planView(d.outline)); live.show(planView(d.outline)({})); await pause(1200, signal);
  live.stage('write'); await write(live, 'plan', { title: plan.title, stages: Object.fromEntries(plan.stages.map((s: any, i: number) => [`stage_${i + 1}`, { learnerAction: s.learnerAction, procedures: s.procedures, instructions: s.instructions }])) }, signal);
  return { ...reply, plan };
});
scene('lessonAssistant:activities', async (live, d, signal, answer) => {
  if (d.revision) return undefined;
  const { activitiesView } = await import('../../functions/ai/live-lesson-views.js');
  const reply = await answer!(), view = activitiesView(), tasks = [{ ...firstTask, versions: [] }, ...reply.activities.tasks];
  start(live, d.brief.level); live.view('activities', view); await pause(900, signal);
  live.stage('write'); await write(live, 'activities', { title: reply.activities.title, tasks }, signal, 24);
  live.stage('check'); await pause(4000, signal);
  const found = reviewNotes(taskNotes);
  live.stage('change'); for (const line of found) live.note(line, 'found'); await pause(1200, signal);
  live.change(view({ title: reply.activities.title, tasks: [repairedTask, ...reply.activities.tasks] }, null), found);
  live.stage('check'); await pause(2500, signal); live.note('Read through again. It’s ready.', 'good');
  return reply;
});

// ---- Tasks in a class lesson
scene('lessonAssistant:taskTools', async (live, d, signal, answer) => {
  if (forHelp(d)) { await helpScene(live, d, signal); return undefined; }
  if (localStorage.getItem('mockLive') === 'fail' || !['next', 'differentiate'].includes(d.mode) || d.step === 'ideas') return undefined;
  const made = await taskScene(live, signal, undefined, d.howMany), reply = await answer!();
  reply.result.activity = { ...reply.result.activity, title: made.title, instructions: made.instructions };
  reply.result.native = { content: made.content, key: made.key, notes: made.notes };
  if (made.more) reply.result.more = made.more.map((one: any) => ({ activity: { title: one.title, instructions: one.instructions }, native: { content: one.content, key: one.key, notes: one.notes } }));
  const all = JSON.parse(localStorage.getItem('mockLessonToolJobs') || '{}'); all[d.requestId] = reply; localStorage.setItem('mockLessonToolJobs', JSON.stringify(all));
  return reply;
});

// ---- Importing: the answer is written first with a slip in it, which the check puts right
scene('lessonAssistant:rebuild', async (live, d, signal, answer) => {
  const { importView } = await import('../../functions/ai/live-job-views.js');
  const reply = await answer!(), view = importView({ lesson: d.scope !== 'task' }), good = reply.rebuilt;
  live.stage('read'); live.note(`Reading your source: ${d.source.text.split(/\s+/).filter(Boolean).length} words.`, 'read'); live.view('rebuild', view); await pause(1000, signal);
  const slip = structuredClone(good), q = slip.tasks[0]?.questions?.[0]; if (q) q.prompt = 'What day?';
  live.stage('write'); await write(live, 'rebuild', slip, signal, 24);
  live.stage('check'); await pause(3000, signal);
  if (q) { const found = ['The question wasn’t worded as it is in your source.']; live.stage('change'); live.note(found[0], 'found'); await pause(900, signal); live.change(view(good, null), found); live.stage('check'); await pause(1500, signal); }
  return reply;
});

// ---- One request each: the ordinary answer, written out through the server’s own view
type Play = Parameters<typeof scene>[1];
const written = (job: string, view: (jobs: any, d: any) => any, notes: (d: any) => string[], out: (reply: any, d: any) => unknown = r => r, before?: Play) => scene(job, async (live, d, signal, answer) => {
  const jobs = await import('../../functions/ai/live-job-views.js'), reply = await answer!();
  if (reply?.status === 'failed') return reply;
  live.stage('read'); for (const line of notes(d)) live.note(line, 'read');
  const shown = view(jobs, d); live.view('job', shown);
  if (shown.edits) live.show(shown({}, null));
  await pause(900, signal); live.stage('write'); await write(live, 'job', out(reply, d), signal, 8, 45);
  if (before) await before(live, d, signal);
  return reply;
});
written('surveyThemes', j => j.surveyThemesView, () => ['Reading the answers, without names.'], () => JSON.parse(localStorage.getItem('mockSurveyThemesSaid') ?? '{}'));
written('surveyTranslate', j => j.surveyLinesView, () => ['Reading the survey’s words.'], () => JSON.parse(localStorage.getItem('mockSurveyLinesSaid') ?? '{"lines":[]}'));
written('flashcardDrafts', j => j.flashcardsView, d => [`Writing for ${d.level} learners.`]);
scene('classroomGameDraft', async (live, _d, signal) => {
  const { gameView } = await import('../../functions/ai/live-job-views.js');
  const rounds = [['Yesterday we ___ to the market.', 'went', ['go', 'gone', 'going']], ['She ___ noodles when I arrived.', 'was cooking', ['cooks', 'cooked', 'has cooked']], ['They ___ everything by ten.', 'had sold', ['sell', 'are selling', 'have sell']]].map(([prompt, answer, choices], i) => ({ id: 'r' + i, prompt, answer, choices }));
  live.stage('read'); live.note('Writing for B1 learners.', 'read'); live.view('job', gameView); await pause(800, signal);
  live.stage('write'); await write(live, 'job', { rounds }, signal, 8, 45);
  return { rounds };
});
written('teachingDefinition', (j, d) => j.definitionView(d.word), () => ['Reading the words around it.'], r => ({ data: r.data, translations: r.translations }), async (live, _d, signal) => { live.stage('pictures'); await pause(2500, signal); });
written('recordingLyrics', j => j.lyricsView, () => [], () => ({ lyrics: 'Every morning, here we go!\nTime to learn and time to grow!\n\nLamps are glowing, streets are bright,\nWe were cooking half the night!' }));
written('recordingDialogue', (j, d) => j.dialogueView(d.speakers), d => [`Writing for ${d.level} learners.`]);
written('videoStudio:plan', j => j.videoPlanView, d => [`Writing for ${d.brief?.level ?? d.level ?? 'A1'} learners.`], r => r.plan);
scene('lessonAssistant:resourceAdapt', async (live, d, signal, answer) => {
  const { adaptView } = await import('../../functions/ai/live-job-views.js'), { hubAdaptSections } = await import('../../functions/ai/hub-adapt.js');
  const { doc, getDoc } = await import('./firestore'), { db } = await import('../../src/lib/firebase');
  const reply = await answer!(), edition = d.editionId ? (await getDoc(doc(db, 'resourceHubPublished', d.editionId))).data() : null, view = adaptView(hubAdaptSections(edition as any, { nodeId: d.nodeId })) as any;
  live.stage('read'); live.note('Reading your class’s level and interests.', 'read'); live.view('job', view); live.show(view({}, null)); await pause(1500, signal);
  live.stage('write'); await write(live, 'job', reply.adaptation, signal, 8, 45);
  return reply;
});
for (const [job, stage] of [['briefImage', 'pictures'], ['recordingSong', 'write']]) scene(job, async (live, _d, signal) => { live.stage(stage); await pause(2500, signal); return undefined; });
scene('speakingTask:finish', async (live, _d, signal) => { live.stage('read'); await pause(1200, signal); live.stage('write'); await pause(2500, signal); return undefined; });
scene('appliedLinguisticsAnalysis', async (live, _d, signal) => {
  const { analysisView } = await import('../../functions/ai/live-job-views.js');
  const reply = { observations: 'The speaker asks for the words again, politely, with “could you”.', alternatives: 'It may show a mishearing, or a wish for more time to think.', limitations: 'One line on its own can’t show how often this happens.', annotations: [{ evidenceId: 'e1', start: 0, end: 5, span: 'Sorry', tag: 'Repair', note: 'Opens the request softly.', confidence: 'SECRET' }] };
  live.stage('read'); live.note('Reading 1 example you chose.', 'read'); live.view('job', analysisView); await pause(800, signal);
  live.stage('write'); await write(live, 'job', reply, signal, 8, 45);
  return reply;
});
