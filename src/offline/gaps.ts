import type { JSONContent } from '@tiptap/react';

// The few things a lesson can hold that need the internet. In a downloaded lesson each becomes a small card
// in its place: what it is, its own words, and one sentence that says what to do without it.

export type OfflineNoteAttrs = {
  /** What it is, in the words of the Add window. */
  name: string;
  /** Its own title or prompt. */
  title?: string;
  /** What it asks, where that is useful without the internet too (the questions of a questionnaire). */
  lines?: string[];
  say: string;
  /** A page or a video that opens in the browser, for when there is internet. */
  url?: string;
};

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const words = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? ('text' in v ? String((v as { text: unknown }).text ?? '') : '') + ((v as JSONContent).content ?? []).map(words).join(' ') : '').trim();

const KINDS: Record<string, (a: Record<string, any>) => OfflineNoteAttrs | null> = {
  collab: (a) => ({ name: a.kind === 'slides' ? 'Shared slides' : 'Shared document', title: text(a.title), say: a.kind === 'slides' ? 'Learners make these in ELT Suite. Here, they can plan them on paper.' : 'Learners write this in ELT Suite. Here, they can write it on paper.' }),
  upload: (a) => ({ name: 'File upload', title: text(a.note), say: 'Learners add their files in ELT Suite. Here, they can show you their work.' }),
  speakingPractice: (a) => ({
    name: 'AI conversation', title: text(a.title),
    lines: [text(a.scenario), a.learnerRole ? `Learner A: ${text(a.learnerRole)}` : '', a.partnerRole ? `Learner B: ${text(a.partnerRole)}` : ''].filter(Boolean),
    say: 'The AI partner needs the internet. Here, two learners can play the parts.',
  }),
  pronunciation: (a) => ({
    name: 'Pronunciation', title: text(a.title),
    lines: [(Array.isArray(a.pairs) ? a.pairs : []).map((p: any) => [text(p?.a), text(p?.b)].filter(Boolean).join(' / ')).filter(Boolean).join('  ·  '), text(a.text), ...(Array.isArray(a.questions) ? a.questions : []).map(text)].filter(Boolean),
    say: 'The examples and recording need the internet. Here, learners can say the words and the sentence to a partner.',
  }),
  // A reflection works as it is; feedback for a classmate needs the class list.
  reflect: (a) => (a.about !== 'peer' ? null : {
    name: 'Feedback for a classmate', title: words(a.title), lines: (Array.isArray(a.items) ? a.items : []).map((q: any) => words(q?.prompt)).filter(Boolean),
    say: 'Learners choose a classmate and write to them in ELT Suite. Here, they can tell each other.',
  }),
  investigation: () => ({ name: 'Language investigation', say: 'Its examples come from the internet. Open the lesson in ELT Suite to use it.' }),
  survey: (a) => ({
    name: a.mode === 'scored' ? 'Scored questionnaire' : 'Survey', title: words(a.title),
    lines: (Array.isArray(a.questions) ? a.questions : []).map((q: any) => [words(q?.prompt), (Array.isArray(q?.options) ? q.options : []).map(words).filter(Boolean).join(' / ')].filter(Boolean).join(' · ')).filter(Boolean),
    say: 'Learners answer this in ELT Suite and see the results there. Here, you can ask the questions aloud.',
  }),
  bankLink: (a) => ({ name: a.bank === 'vocab' ? 'Vocabulary bank link' : 'Grammar bank link', title: text(a.label) || text(a.title), say: 'This page opens in ELT Suite.' }),
  pdfBlock: (a) => ({ name: 'PDF', title: text(a.title), say: 'We couldn’t add the PDF’s pages to the file. You can still see them in ELT Suite.' }),
  board: (a) => ({ name: a.mode === 'postits' ? 'Post-it wall' : 'Message board', title: words(a.prompt), say: 'Learners post their ideas in ELT Suite. Here, you can collect them on the board.' }),
  drawBoard: (a) => ({ name: 'Board', title: words(a.prompt), say: 'Learners draw on this in ELT Suite. Here, they can draw on paper.' }),
  classroomGame: (a) => ({ name: 'Game', title: text(a.title), say: 'Learners play this game in ELT Suite, on their own devices.' }),
};

/** The card for something that needs the internet; null for everything that works without it. */
export const gapFor = (n: JSONContent): OfflineNoteAttrs | null => (n.type && Object.hasOwn(KINDS, n.type) ? KINDS[n.type](n.attrs ?? {}) : null);
export const videoGap = (title: string, url: string): OfflineNoteAttrs => ({ name: 'Video from the internet', title, say: 'This video plays on its own website. Open the video when you’re online.', url });
export const lostSound = (title: string): OfflineNoteAttrs => ({ name: 'Recording', title, say: 'We couldn’t add this recording to the file. You can still play it in ELT Suite.' });
export const noteNode = (attrs: OfflineNoteAttrs): JSONContent => ({ type: 'offlineNote', attrs });
