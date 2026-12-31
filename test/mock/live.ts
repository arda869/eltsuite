// The stand-in for a job a teacher watches. It writes a reply bit by bit and sends it through the server’s own
// code (functions/ai/live-core.js), so the page gets exactly the kind of events the real server sends: the draft
// as far as it is written, the stages, what a check found, and the real difference a repair made.
// Set localStorage.mockLive to a scene’s name (or 'auto') to have it; without it a job answers at once, as before.
// localStorage.mockLiveSpeed: 1 is about as fast as a real reply; larger is quicker.
import { createLive } from '../../functions/ai/live-core.js';
import { readingNotes, reviewNotes } from '../../functions/ai/live-notes.js';
import { nativeTask } from '../../functions/ai/activities.js';
import { answersView, editView, ideasView, savedPart, tasksView } from '../../functions/ai/live-views.js';

type Send = (event: unknown) => void;
type Live = ReturnType<typeof createLive>;
const speed = () => Math.max(.1, Number(localStorage.getItem('mockLiveSpeed') || 1));
export const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((done, stop) => {
  const t = setTimeout(done, ms / speed());
  signal?.addEventListener('abort', () => { clearTimeout(t); stop(signal.reason); }, { once: true });
});
/** Types a reply out in small pieces, as a provider sends it. */
export async function write(live: Live, name: string, value: unknown, signal?: AbortSignal, each = 14, gap = 45) {
  const text = JSON.stringify(value), onText = live.writing(name);
  if (!onText) return pause(text.length / each * gap, signal);
  for (let at = 0; at < text.length; at += each) { onText(text.slice(0, at + each)); await pause(gap, signal); }
  onText(text);
  await pause(250, signal);
}
const q = (format: string, prompt: string, answer: string, options: string[] = [], explanation = 'See the text.') => ({ format, acceptedAnswers: [], prompt, options, answer, explanation });
const base = { stageId: 'tool', format: 'reading', mediaPlan: [], layout: 'single', imageLayout: 'inline', teacherOnlyInput: '', roles: [], minutes: 15 };
const empty = { input: '', structures: [], blocks: [], definitions: [], visuals: [], questions: [], inlineElements: [] };
const stall = { kind: 'reading', title: 'A stall of her own', items: [], text: 'Last Friday, Mina opened a small food stall at the night market in her town. She arrived at five o’clock and put twelve little lamps around the table. By eight, people were waiting in a long queue.\nHer grandmother’s noodles were gone before ten. “I cooked for six hours and sold everything in two,” she said. “Next week I’m going to make twice as many.”' };
const gaps = [
  q('gap', 'Mina ___ her stall last Friday.', 'opened'),
  q('gap', 'She ___ twelve lamps around the table.', 'put'),
  q('choice', 'People ___ in a long queue by eight o’clock.', 'were waiting', ['were waiting', 'waited', 'had waited']),
  q('gap', 'The noodles were gone ___ ten o’clock.', 'before')];
const sell = q('discussion', 'What food from your family would you sell? Tell your partner how to make it.', 'I would sell…');
/** One task with two parts: read and complete, then talk about it. */
export const firstTask = { ...base, ...empty, title: 'The night market', instructions: '', versions: [], teacherNotes: 'Ask learners to underline the past forms first. TEACHER ONLY.', support: 'Give the verbs in a box.', challenge: 'Write what Mina did next Friday.', subTasks: [
  { ...empty, instructions: 'Read about Mina’s first evening at the market. Then complete the sentences.', blocks: [stall], questions: gaps },
  { ...empty, instructions: 'Talk about the questions with a partner.', questions: [q('discussion', 'Would you like to work at a night market?', 'Yes, because…'), sell] }] };
export const repairedTask = { ...firstTask, subTasks: [
  { ...firstTask.subTasks[0], instructions: 'Read about Mina’s first evening at the market. Then complete each sentence with one word or phrase from the text.',
    questions: [gaps[0], gaps[1], q('choice', 'By eight, people ___ in a long queue.', 'were waiting', ['were waiting', 'are waiting', 'have waited']), gaps[3]] },
  { ...firstTask.subTasks[1], questions: [q('discussion', 'Would you like to have a stall at a night market? Why, or why not?', 'Yes, because…'), sell] }] };
export const taskNotes = ['Question 3 had two right answers.', 'The first speaking question could be answered with just yes or no.', 'The instructions didn’t say where the words come from.'];
export const nativeResult = (task: typeof firstTask) => { const native = nativeTask(task as never, 0) as { content: any; key: any; notes: string }; return { title: task.title, instructions: task.instructions, content: native.content, key: native.key, notes: native.notes }; };

/** What follows it when several are asked for: a new aim, with sentences of its own. */
export const nextTask = { ...firstTask, title: 'What happened, what was happening', format: 'grammar', minutes: 10, subTasks: [], instructions: 'Choose the correct form.',
  questions: [q('choice', 'When we got there, a band ___.', 'was playing', ['was playing', 'played']), q('choice', 'She dropped her phone while she ___ the noodles.', 'was serving', ['was serving', 'served']), q('choice', 'It ___ to rain, so everyone ran under the roof.', 'started', ['started', 'was starting'])], teacherNotes: 'The longer action is the one in the continuous.', support: '', challenge: '' };
/** One task or more: written, checked, three things put right, checked again. */
export async function taskScene(live: Live, signal?: AbortSignal, facts: Parameters<typeof readingNotes>[0] = { level: 'B1', tasks: ['Weekend stories', 'Past simple or continuous?'] }, howMany = 1) {
  const rest = howMany > 1 ? [nextTask as unknown as typeof firstTask] : [];
  live.stage('read'); for (const line of readingNotes(facts)) live.note(line, 'read');
  live.view('activities', tasksView()); await pause(1400, signal);
  live.stage('write'); await write(live, 'activities', { tasks: [firstTask, ...rest] }, signal);
  live.stage('check'); await pause(6500, signal);
  const found = reviewNotes(taskNotes);
  live.stage('change'); for (const line of found) live.note(line, 'found');
  await pause(1600, signal);
  live.change(tasksView()({ tasks: [repairedTask, ...rest] }, null), found);
  live.stage('check'); await pause(4200, signal);
  live.note('Checked again. It’s ready.', 'good');
  return { ...nativeResult(repairedTask), more: rest.length ? rest.map(nativeResult) : undefined };
}
export { answersView, editView, ideasView, savedPart, tasksView };

const SCENES: Record<string, (live: Live, d: any, signal?: AbortSignal, answer?: () => Promise<any>) => Promise<unknown>> = {};
export const scene = (job: string, play: (live: Live, d: any, signal?: AbortSignal, answer?: () => Promise<any>) => Promise<unknown>) => { SCENES[job] = play; };

/** The stand-in’s `.stream`: the ordinary answer, with a scene played before it when one is asked for. */
export const streamOf = (name: string, call: (d: any) => Promise<{ data: unknown }>) => async (d: any, options?: { signal?: AbortSignal }) => {
  const queue: unknown[] = []; let wake = () => {}, over = false;
  const send: Send = event => { queue.push(JSON.parse(JSON.stringify(event))); wake(); };
  const log = (window as any).__liveCalls ??= []; log.push({ name, action: d?.action ?? '', requestId: d?.requestId, streamed: true });
  const mode = localStorage.getItem('mockLive');
  // A scene may need the ordinary answer to write it out: the job still runs once.
  let once: Promise<{ data: unknown }> | undefined;
  const answer = async () => (await (once ??= call(d))).data;
  const data = (async () => {
    try {
      if (mode) {
        await import('./live-scenes');
        const play = SCENES[`${name}:${d?.action ?? ''}`] ?? SCENES[name];
        if (play) { const live = createLive(send as never); try { const reply = await play(live, d, options?.signal, answer); if (reply !== undefined) return reply; } finally { live.close(); } }
      }
      if (mode === 'cut') { over = true; wake(); return await new Promise(() => {}); }
      return await answer();
    } finally { over = true; wake(); }
  })();
  data.catch(() => {});
  const stream = { async *[Symbol.asyncIterator]() { for (;;) { if (queue.length) { yield queue.shift(); continue; } if (over) return; await new Promise<void>(done => { wake = done; }); } } };
  return { stream, data };
};
