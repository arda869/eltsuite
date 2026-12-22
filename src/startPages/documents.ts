import type { JSONContent } from '@tiptap/react';
import { BUILDING_BLOCKS, checks, h, lab, p, table } from '../collab/buildingBlocks';
import type { DocTemplate } from './types';

// Collab templates. Four are the document's own building blocks (Lesson plan, Meeting notes, Observation
// notes, Lesson reflection); the rest are made of the same parts. The document's title is its name, so a
// template starts under it.

const list = (items: string[], ordered = false): JSONContent => ({ type: ordered ? 'orderedList' : 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [p(t)] })) });
/** A table with room to write in: its columns' widths in px, 700 in all, so empty ones don't close up. */
const sized = (t: JSONContent): JSONContent => {
  const heads = t.content?.[0]?.content ?? [];
  const small = (i: number) => /^(Week|Time|Day|Done|Date|Cost|By when|Interaction|Skill|Part|Who)$/.test(heads[i]?.content?.[0]?.content?.[0]?.text ?? '');
  const few = heads.filter((_, i) => small(i)).length, room = few === heads.length ? 700 / few : 100;
  const width = (i: number) => Math.round(small(i) ? room : (700 - few * room) / (heads.length - few));
  return { ...t, content: t.content?.map((r) => ({ ...r, content: r.content?.map((c, i) => ({ ...c, attrs: { ...c.attrs, colwidth: [width(i)] } })) })) };
};
const roomy = (make: () => JSONContent[]) => () => make().map((n) => (n.type === 'table' ? sized(n) : n));
/** A building block without the heading that would repeat the document's title. */
const block = (key: string) => () => (BUILDING_BLOCKS.find((b) => b.key === key)?.content() ?? []).filter((n, i) => i || n.type !== 'heading');

const scheme = () => [
  lab('Class'), lab('Level'), lab('Dates'), lab('Lessons a week'),
  h(2, 'Where we’re going'), p('By the end of the course, learners can …'), list(['', '', '']),
  h(2, 'Week by week'),
  table(['Week', 'Topic', 'Language', 'Skills', 'Materials'], [1, 2, 3, 4, 5, 6, 7, 8].map((n) => [String(n), '', '', '', n === 4 ? 'Review' : n === 8 ? 'Test and review' : ''])),
  h(2, 'How we’ll check progress'), checks(['A short test in week 4', 'A piece of writing in week 6', 'A talk with each learner in week 8']),
  h(2, 'Changes on the way'), p('What took longer, what to leave out, what learners asked for.'),
];
const week = () => [
  lab('Week starting'), lab('Classes'),
  h(2, 'This week'),
  table(['Day', 'Lesson', 'What to get ready', 'Practice at home'], ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((d) => [d, '', '', ''])),
  h(2, 'To do'), checks(['Copy worksheets', 'Give back marked work', 'Answer messages']),
  h(2, 'Learners to talk to'), p(),
  h(2, 'For next week'), p(),
];
const cover = () => [
  p('Thank you for taking this lesson. Everything you need is here.'),
  lab('Class'), lab('Level'), lab('Room and time'), lab('How many learners'),
  h(2, 'About the class'), p('What they enjoy, how they like to work, and anyone who needs extra help.'),
  h(2, 'What to do'),
  table(['Time', 'What to do', 'What you need'], [['10 min', '', ''], ['20 min', '', ''], ['20 min', '', ''], ['10 min', '', '']]),
  h(2, 'If you finish early'), p(),
  h(2, 'If something goes wrong'), lab('Call'), lab('Where to find things'),
  h(2, 'How did it go?'), p('Please leave me a line or two here after the lesson.'),
];
const event = () => [
  lab('What it is'), lab('Date and time'), lab('Place'), lab('Who it’s for'),
  h(2, 'Who does what'),
  table(['Job', 'Who', 'By when', 'Done'], [['Book the place', '', '', ''], ['Tell learners and families', '', '', ''], ['Get the materials ready', '', '', ''], ['Welcome people on the day', '', '', '']]),
  h(2, 'On the day'), table(['Time', 'What happens', 'Who leads'], [['', '', ''], ['', '', ''], ['', '', '']]),
  h(2, 'Check before you start'), checks(['Permission forms', 'First aid and phone numbers', 'A plan if the weather is bad', 'A list of everyone coming']),
  h(2, 'Costs'), table(['Item', 'Cost'], [['', ''], ['Total', '']]),
];
const comments = () => [
  lab('Class'), lab('Term'), lab('Comments ready by'),
  h(2, 'Comments'),
  table(['Learner', 'What’s going well', 'What to work on', 'Comment'], [['', '', '', ''], ['', '', '', ''], ['', '', '', ''], ['', '', '', ''], ['', '', '', '']]),
  h(2, 'Phrases to start from'),
  h(3, 'What’s going well'), list(['… takes part in every lesson and helps others.', '… has made clear progress in speaking this term.', '… writes with care and checks the work before handing it in.']),
  h(3, 'What to work on'), list(['To go further, … could read a little in English every day.', 'It would help … to ask when something isn’t clear.', '… is ready to use longer sentences when speaking.']),
  h(3, 'To finish'), list(['Well done on a good term.', 'I look forward to seeing …’s progress next term.']),
  h(2, 'Before you send them'), checks(['Every learner has a comment', 'Names are spelled correctly', 'A colleague has read them']),
];
const progress = () => [
  lab('Learner'), lab('Class'), lab('Started in'),
  h(2, 'What they want to do'), p('In the learner’s own words.'),
  h(2, 'Where they are now'),
  table(['Skill', 'Can do', 'Next step'], ['Speaking', 'Listening', 'Reading', 'Writing'].map((s) => [s, '', ''])),
  h(2, 'Notes after lessons'), table(['Date', 'What I noticed', 'What to do next'], [['', '', ''], ['', '', ''], ['', '', '']]),
  h(2, 'What we agreed'), checks(['', '']),
];
const letter = () => [
  lab('Date'),
  p('Dear families,'),
  p('I’m writing to tell you about …'),
  p('It takes place on … at …. We’ll meet at … and finish by ….'),
  h(3, 'What your child needs'), list(['', '', '']),
  h(3, 'What we need from you'), p('Please sign the slip below and send it back by ….'),
  p('If you have any questions, please send me a message or call ….'),
  p('With best wishes,'), p(), p('Teacher'),
  { type: 'horizontalRule' } as JSONContent,
  lab('Learner’s name'), lab('Class'), p('☐ My child can take part.   ☐ My child can’t take part.'), lab('Signed'), lab('Phone number on the day'),
];
const group = () => [
  p('Work on this together. Everyone can type at the same time.'),
  lab('Our group'), lab('Our topic'), lab('Who will read it'),
  h(2, '1. Share ideas'), p('Write everything you think of. Don’t choose yet.'), list(['', '', '', '']),
  h(2, '2. Make a plan'), table(['Part', 'Main idea', 'Who writes it'], [['Beginning', '', ''], ['Middle', '', ''], ['End', '', '']]),
  h(2, '3. Write'), p('Start here …'), p(),
  h(2, '4. Read it again'), checks(['It’s easy to follow', 'Each part has one main idea', 'We checked our spelling', 'Everyone wrote something']),
];

export const DOC_TEMPLATES: DocTemplate[] = [
  { app: 'collab', id: 'plan', group: 'Planning', name: 'Lesson plan', about: 'Aims, stages and timings', content: roomy(block('plan')) },
  { app: 'collab', id: 'scheme', group: 'Planning', name: 'Scheme of work', about: 'Eight weeks on one page', content: roomy(scheme) },
  { app: 'collab', id: 'meeting', group: 'Working together', name: 'Meeting notes', about: 'Agenda, decisions and actions', content: roomy(block('meeting')) },
  { app: 'collab', id: 'comments', group: 'Learners and families', name: 'Report comments', about: 'With phrases to start from', content: roomy(comments) },
  { app: 'collab', id: 'letter', group: 'Learners and families', name: 'Letter home', about: 'With a slip to sign and send back', content: roomy(letter) },
  { app: 'collab', id: 'group', group: 'Learners and families', name: 'Group writing', about: 'Learners plan and write together', content: roomy(group) },
  { app: 'collab', id: 'week', group: 'Planning', name: 'Week plan', about: 'Five days and a to-do list', content: roomy(week) },
  { app: 'collab', id: 'cover', group: 'Planning', name: 'Cover lesson', about: 'Notes for whoever takes your class', content: roomy(cover) },
  { app: 'collab', id: 'observation', group: 'Working together', name: 'Observation notes', about: 'Timed notes and next steps', content: roomy(block('observation')) },
  { app: 'collab', id: 'progress', group: 'Learners and families', name: 'Progress notes', about: 'One learner, over time', content: roomy(progress) },
  { app: 'collab', id: 'event', group: 'Working together', name: 'Event or trip', about: 'Jobs, times, costs and checks', content: roomy(event) },
  { app: 'collab', id: 'reflection', group: 'Working together', name: 'Lesson reflection', about: 'What worked and what to change', content: roomy(block('reflection')) },
];
