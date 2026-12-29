// Short principles for making a task. They are written in our own words and
// stand alone: this file, and every prompt built from it, must never name or
// point to anything they were drawn from (no titles, authors, publishers,
// links, file IDs or reference codes). The model cannot repeat what it was
// never told. test/ai/creation-guidance.test.mjs enforces this.
//
// Keep it short. A long checklist made tasks longer and worse (6 December);
// these lines inform choices inside the teacher's request, they do not add work.

import { fixedText } from './cached-text.js';
export const creationGuidanceVersion = '2026-12-09';

export const taskCreationGuidance = `TASK DESIGN PRINCIPLES
Use these only where they fit. The teacher's request, the action and the output schema come first. Never add parts, stages, fields or questions just to apply a principle.
Purpose: give learners a reason to read, listen or speak, and something to do with what they find out: decide, choose, compare, solve or report back. Working in pairs is not a purpose by itself. Listeners need a job too.
Language: show form, meaning and use together, in a clear situation. One form can carry several meanings, so do not give it one fixed label. Treat useful phrases and patterns as units, not only single words.
Practice: recognising an item is not the same as using it. When the aim is use, include a step where learners recall the language and use it themselves.
Speaking: make turns respond to each other, with follow-up questions and room to check or clarify. Do not script every line or add fillers for effect, unless HOW PEOPLE SPEAK IN THE LISTENING asks for a messy script: then follow it. Planning time or doing a task a second time helps fluency.
Reading and listening: choose or write a text for what it says. Questions must need the text and be answerable from it. Judge difficulty from the words, ideas and background knowledge involved, not only the level label.
Feedback: match it to the aim. Note errors for later during fluency work; correct at the time during accuracy work.
Shortcuts: check that learners cannot finish by copying, guessing, reading out a frame or letting one partner do everything.
Teacher notes: choose a procedure because it serves the aim, not because a method is better in itself. Keep claims modest: say what an answer shows and no more, and make no learning-style or brain claims.`;

// Jobs that make or reshape a single task. Review and repair keep their own
// narrow contracts, so a checker does not turn principles into new demands.
export const creationGuidanceJobs = new Set(['activities', 'task_ideas', 'task_edit']);

// Teacher-training sessions have their own standard; these lines are about learners.
export function creationGuidanceFor(name, input) {
  return creationGuidanceJobs.has(name) && !input?.trainingProfile ? taskCreationGuidance : '';
}
// Our own words, that the provider may keep for a while (cached-text.js).
fixedText(taskCreationGuidance);
