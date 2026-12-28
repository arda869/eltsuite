import type { JSONContent } from '@tiptap/react';

// Ready-made parts for a Collab document: added to one from its Add window (docExtras.tsx), and what several
// of Collab's templates are made of (startPages/documents.ts).
export const h = (level: number, text: string): JSONContent => ({ type: 'heading', attrs: { level }, content: [{ type: 'text', text }] });
export const p = (text = ''): JSONContent => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' });
export const lab = (label: string, text = ''): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: label + ': ', marks: [{ type: 'bold' }] }, ...(text ? [{ type: 'text', text }] : [])] });
export const cell = (text: string, header = false): JSONContent => ({ type: header ? 'tableHeader' : 'tableCell', content: [p(text)] });
// As wide as the page and in the house look, like a table added by hand (editor/tableOps.ts), so it prints as it looks.
export const table = (head: string[], rows: string[][]): JSONContent => ({ type: 'table', attrs: { fit: 'page', look: 'simple' }, content: [{ type: 'tableRow', content: head.map((t) => cell(t, true)) }, ...rows.map((r) => ({ type: 'tableRow', content: r.map((t) => cell(t)) }))] });
export const checks = (items: string[]): JSONContent => ({ type: 'taskList', content: items.map((t) => ({ type: 'taskItem', attrs: { checked: false }, content: [p(t)] })) });

export const BUILDING_BLOCKS: { key: string; label: string; about: string; content: () => JSONContent[] }[] = [
  { key: 'plan', label: 'Lesson plan', about: 'Aims, stages with timings, materials and next steps', content: () => [
    h(2, 'Lesson plan'), lab('Class'), lab('Level'), lab('Date', ''), lab('Length', '60 minutes'),
    h(3, 'Aims'), p('By the end of the lesson, learners can …'),
    h(3, 'Stages'), table(['Time', 'Stage', 'What happens', 'Interaction'], [['5 min', 'Warmer', '', 'Whole class'], ['10 min', 'Lead-in', '', 'Pairs'], ['15 min', 'Presentation', '', 'Whole class'], ['15 min', 'Practice', '', 'Pairs'], ['10 min', 'Production', '', 'Groups'], ['5 min', 'Review', '', 'Whole class']]),
    h(3, 'Materials'), checks(['Worksheet', 'Recording', 'Pictures']),
    h(3, 'Possible problems and solutions'), p(),
    h(3, 'After the lesson'), p('What worked, what to change and what to teach again.'),
  ] },
  { key: 'observation', label: 'Observation notes', about: 'Focus, timed notes, strengths and next steps', content: () => [
    h(2, 'Observation notes'), lab('Teacher'), lab('Observer'), lab('Date', ''), lab('Focus'),
    table(['Time', 'What happened', 'Comment'], [['', '', ''], ['', '', ''], ['', '', '']]),
    h(3, 'Strengths'), p(), h(3, 'Things to try'), p(), h(3, 'Agreed next steps'), checks(['', '']),
  ] },
  { key: 'meeting', label: 'Meeting notes', about: 'Who came, the agenda, decisions and actions', content: () => [
    h(2, 'Meeting notes'), lab('Date', ''), lab('Attending'),
    h(3, 'Agenda'), { type: 'bulletList', content: [{ type: 'listItem', content: [p()] }, { type: 'listItem', content: [p()] }] },
    h(3, 'Decisions'), p(),
    h(3, 'Actions'), table(['Action', 'Who', 'By when'], [['', '', ''], ['', '', '']]),
  ] },
  { key: 'reading', label: 'Reading log', about: 'A source, its main ideas and what it means for your teaching', content: () => [
    h(2, 'Reading log'), lab('Title'), lab('Author'), lab('Year'),
    h(3, 'Main ideas'), { type: 'bulletList', content: [{ type: 'listItem', content: [p()] }, { type: 'listItem', content: [p()] }] },
    h(3, 'Quotes worth keeping'), p(),
    h(3, 'What this means for my teaching'), p(),
  ] },
  { key: 'reflection', label: 'Lesson reflection', about: 'What went well, what to change and evidence from learners', content: () => [
    h(2, 'Lesson reflection'), lab('Lesson'), lab('Date', ''),
    h(3, 'What went well'), p(), h(3, 'What I would change'), p(), h(3, 'Evidence from learners'), p(), h(3, 'Next time I will …'), p(),
  ] },
];
