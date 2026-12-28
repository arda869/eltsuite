// Phrases from a class's flashcards, turned into a task for the next lesson: a quick quiz or a pair
// task. Only the phrases and their meanings go in: never a learner's name, answers or scores.
// Free of browser code, so test/flash-class.test.mjs can check exactly what a draft holds.

export type Phrase = { id: string; front: string; back: string };
export type ReuseKind = 'quiz' | 'pair';
type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string };
export type TaskDraft = { title: string; instructions: string; content: Node };

export const REUSE: { k: ReuseKind; label: string; about: string }[] = [
  { k: 'quiz', label: 'Quick quiz', about: 'One question for each phrase. Learners choose the phrase for its meaning, and it’s marked for them.' },
  { k: 'pair', label: 'Pair task', about: 'Partners explain their phrases to each other without saying them, then use them.' },
];

const text = (t: string): Node => ({ type: 'paragraph', content: t ? [{ type: 'text', text: t }] : [] });
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const same = (a: string, b: string) => clean(a).toLowerCase() === clean(b).toLowerCase();
function shuffled<T>(list: T[], rand: () => number): T[] {
  const b = [...list];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// Why a selection can't become this kind of task yet, in words for the teacher. Empty when it can.
export function reuseProblems(kind: ReuseKind, phrases: Phrase[]): string[] {
  const out: string[] = [];
  if (!phrases.length) return ['Choose at least one phrase.'];
  const noWords = phrases.filter((p) => !clean(p.front));
  if (noWords.length) out.push(`${noWords.length === 1 ? '1 card has' : `${noWords.length} cards have`} no words on the front, so ${noWords.length === 1 ? 'it' : 'they'} can’t be in a task. Untick ${noWords.length === 1 ? 'it' : 'them'}.`);
  if (kind === 'quiz') {
    const noMeaning = phrases.filter((p) => clean(p.front) && !clean(p.back));
    if (noMeaning.length) out.push(`${list(noMeaning.map((p) => `“${clean(p.front)}”`))} ${noMeaning.length === 1 ? 'has' : 'have'} no meaning on the card, so a quiz can’t ask about ${noMeaning.length === 1 ? 'it' : 'them'}. Untick ${noMeaning.length === 1 ? 'it' : 'them'}, or choose the pair task.`);
    if (phrases.length < 2) out.push('A quiz needs at least two phrases, so learners have a choice.');
    const twins = phrases.filter((p, i) => phrases.some((q, j) => j < i && same(q.front, p.front)));
    if (twins.length) out.push(`${list([...new Set(twins.map((p) => `“${clean(p.front)}”`))])} ${twins.length === 1 ? 'is' : 'are'} in the list twice. Untick one of each, so every question has one right answer.`);
  }
  return out;
}
const list = (n: string[]) => (n.length <= 1 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`);

// A quick quiz: for each phrase, its meaning and a choice between the chosen phrases (up to four).
// Every option is one of the chosen phrases, so the quiz holds exactly those and no others.
export function quizTask(phrases: Phrase[], setTitle: string, rand: () => number = Math.random, id: () => string = newId): TaskDraft {
  const content: Node[] = [];
  phrases.forEach((p) => {
    const others = shuffled(phrases.filter((q) => q.id !== p.id && !same(q.front, p.front)), rand).slice(0, 3);
    const options = shuffled([p, ...others], rand).map((q) => clean(q.front));
    content.push(text(clean(p.back))); // the task numbers its questions by itself
    content.push({ type: 'paragraph', content: [{ type: 'choice', attrs: { id: id(), options, correct: options.indexOf(clean(p.front)), multi: false, display: 'radio' } }] });
  });
  return { title: `Quick quiz: ${clean(setTitle) || 'flashcards'}`, instructions: 'Read each meaning. Choose the phrase.', content: { type: 'doc', content } };
}

// A pair task: the phrases shared between two cards. Each learner explains theirs without saying
// them; the partner says the phrase, then they use it. The meaning is on the card as help.
export function pairTask(phrases: Phrase[], setTitle: string, id: () => string = newId): TaskDraft {
  const line = (p: Phrase) => (clean(p.back) ? `${clean(p.front)}: ${clean(p.back)}` : clean(p.front));
  const a = phrases.filter((_, i) => i % 2 === 0), b = phrases.filter((_, i) => i % 2 === 1);
  const card = (kicker: string, mine: Phrase[]) => ({
    id: id(), kicker, title: 'Explain, don’t say', text: mine.length === 1 ? 'Explain this phrase to your partner. Don’t say the phrase.' : 'Explain these phrases to your partner, one at a time. Don’t say the phrase.',
    points: mine.map(line), close: 'Your partner says the phrase. Then make a sentence with it that is true for you.', note: 'Don’t show your card to your partner.',
  });
  const cards = b.length ? [card('Learner A', a), card('Learner B', b)] : [{ ...card('For both of you', a), title: 'Use the phrase', text: 'Take turns.', close: 'Make a sentence with the phrase that is true for you. Your partner asks one question about it.', note: '' }];
  return {
    title: `Pair task: ${clean(setTitle) || 'flashcards'}`,
    instructions: b.length ? 'Work with a partner. Take turns. Explain a phrase from your card, but don’t say it. Your partner says the phrase.' : 'Work with a partner. Take turns to use the phrase.',
    content: { type: 'doc', content: [{ type: 'cueCards', attrs: { id: id(), layout: 'cards', print: 'cutout', cards } }, text('')] },
  };
}

export const taskFrom = (kind: ReuseKind, phrases: Phrase[], setTitle: string): TaskDraft => (kind === 'quiz' ? quizTask(phrases, setTitle) : pairTask(phrases, setTitle));

// Every phrase a draft holds, for checking that it has exactly the chosen ones.
export function phrasesIn(draft: TaskDraft): string[] {
  const found = new Set<string>();
  const walk = (n: Node) => {
    if (n.type === 'choice') for (const o of (n.attrs?.options as string[]) ?? []) found.add(o);
    if (n.type === 'cueCards') for (const c of (n.attrs?.cards as { points: string[] }[]) ?? []) for (const p of c.points) found.add(p.split(': ')[0]);
    n.content?.forEach(walk);
  };
  walk(draft.content);
  return [...found];
}

function newId() { return Math.random().toString(36).slice(2, 10); }
