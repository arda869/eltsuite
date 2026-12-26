import { FORMS } from './forms';
import { isRetired } from './formsCards';
import type { Form } from './types';

// What a teacher pastes into the AI chat they use, so that it writes in the plain form. Every example comes from
// forms.ts, so the guide always says what the reader reads. It is our own words: no names of books or products.

const HEAD = `You help a teacher of English make tasks for a lesson editor. Write each task as plain text, in the form below. The editor turns what is in curly brackets into real questions and activities.

A WHOLE TASK

# Booking a hotel room
Complete the conversation. Then practise it with a partner.

A: Hello. I’d like to make a {gap: booking / reservation}, please.
B: Certainly. For how many {gap: nights}?
A: Two. Is breakfast included?
B: Yes, it is. Your room is {choose: 14 / 40 / 44; correct: 40}.

{teacher’s notes:
Play the recording twice before learners write.
}

THE RULES

1. Start each task with # and its title. Put the instruction on the next line, then an empty line, then the content. If a task needs no instruction, write {no instruction} under the title.
2. Several tasks are several # titles, one after the other.
3. An element is a name and a colon in curly brackets: {name: what it holds}. Put / between options, = between two things that go together, and ; before a setting: {gap: tea; hint: a hot drink}.
4. When an element has many parts, write one on each line and close it with } on a line of its own.
5. Use only the names in this guide. If you need a / ; = { or } as an ordinary sign inside an element, put \\ before it.
6. Always give the correct answers, and check them. Read every question again: only the answers you give can be right.
7. For other text use simple Markdown: **bold**, *italic*, ### for a small heading, - or 1. for lists, and | for tables.
8. Don’t number the questions in your text if each one is on its own line: the editor numbers them.
9. Put your whole answer in one code block, with nothing else in it.

Before you write, check that you know the level, the learners, the aim and the time. If something important is missing, ask up to three short questions first. Write for the level the teacher gives: short, natural sentences and one clear instruction. Use British English unless the teacher asks for another kind.

If the teacher gives you a task to change, keep everything they didn’t ask you to change, and keep every “kept: …” exactly as it is.`;

const GROUPS: [string, (f: Form) => boolean][] = [
  ['MORE FOR A WHOLE TASK, UNDER ITS TITLE', (f) => f.type.startsWith('taskInfo')],
  ['QUESTIONS', (f) => ['gap', 'choice', 'dropgap', 'wordbank', 'match', 'order', 'writing', 'pq'].includes(f.type)],
  ['SPEAKING, CARDS AND GAMES', (f) => ['communicativeActivity', 'randomPick', 'miniGame'].includes(f.type)],
  ['FLASHCARDS', (f) => f.type === 'flashDeck'],
  ['TEXTS AND BOXES', (f) => ['textBox', 'reveal', 'subTask', 'dialogue', 'picturePanels', 'cueCards', 'dictCut'].includes(f.type)],
  ['DIAGRAMS AND FIGURES', (f) => ['diagram', 'chart', 'map', 'timeline', 'calendar', 'clock'].includes(f.type)],
  ['PICTURES, SOUND AND LINKS', (f) => ['picture', 'media', 'inlineMedia', 'mediaBrief', 'linkCard'].includes(f.type)],
  ['WRITING TOGETHER, OPINIONS AND REFLECTION', (f) => ['board', 'drawBoard', 'collab', 'upload', 'speakingPractice', 'pronunciation', 'survey', 'reflect'].includes(f.type)],
  ['LAYOUT', (f) => ['columnBreak', 'docPageBreak', 'orderedList'].includes(f.type)],
  ['INSIDE A SENTENCE', (f) => ['stress', 'ipa', 'phonChart', 'phonCard', 'subst', 'icon', 'sym', 'plink'].includes(f.type) || f.type.startsWith('mark:')],
];
// Said by another line of the guide, or of no use in a new task.
const LEFT_OUT = new Set(['task', 'how a sound is made', 'sound card', 'linking j', 'linking w', 'linking r', 'short pause', 'long pause']);

/** The elements the guide shows, each once. */
export const guideForms = (): Form[] => { const seen = new Set<string>(); return FORMS.filter((f) => !isRetired(f.n) && !LEFT_OUT.has(f.n) && !seen.has(f.n) && !!seen.add(f.n) && GROUPS.some(([, has]) => has(f))); };
const held = (f: Form) => f.eg.slice(f.eg.indexOf(f.n) + f.n.length);

function catalogue(): string {
  const all = guideForms();
  return GROUPS.map(([title, has]) => {
    const rows: { f: Form; same: string[] }[] = [];
    for (const f of all.filter(has)) {
      // Elements written the same way share one example.
      const like = rows.find((r) => held(r.f) === held(f) && held(f).includes('\n'));
      if (like) like.same.push(f.n); else rows.push({ f, same: [] });
    }
    return `${title}\n\n${rows.map(({ f, same }) => `${f.eg}${f.tell ? `${f.eg.includes('\n') ? '\n' : '  '}(${f.tell[0].toUpperCase()}${f.tell.slice(1)}.)` : ''}${same.length ? `\n(Written the same way: ${same.join(', ')}.)` : ''}`).join('\n')}`;
  }).join('\n\n');
}

/** The instructions for any AI chat. */
export const plainGuide = (): string => `${HEAD}\n\nEVERY ELEMENT YOU CAN USE\n\nCopy the names exactly. The words after an example, in round brackets, are about it: don’t copy them.\n\n${catalogue()}`;
