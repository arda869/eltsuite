import type { WriteContent } from './model';

// “They get back”: a short text by nobody real, with the feedback a learner could get on it, for the kind of task it is.

type Area = { /** Words to tick. */ good: string[]; well: string; next: string };
export type WriteExample = { text: string; /** Good language, for general feedback. */ good: [string, string]; /** One for Agreement, one for Grammar. */ slips: [string, string]; well: string; tip: string; next: string; areas: Record<string, Area> };
/** For an area in the teacher's own words. */
const ownArea = (good: string): Area => ({ good: [good], well: 'You do this clearly in your text.', next: 'Do it again in your last paragraph.' });
const ARTICLES = { well: 'You choose “a” for something new and “the” for something we know.', next: 'Read your text again and look at the word before each noun.' };

const TRAFFIC = 'which is important in a city with a lot of traffic';
export const WRITE_EXAMPLES: Record<'essay' | 'email' | 'story' | 'review' | 'chart', WriteExample> = {
  essay: {
    text: 'On the one hand, a shopping centre bring jobs. In my city, for example, the last one gave work to three hundred people. However, we already have three shopping centres and two of them are half empty.\n\nOn the other hand, a park is free, so every family can to use it. In addition, trees make the air cleaner, which is important in a city with a lot of traffic.',
    good: ['On the one hand', TRAFFIC], slips: ['bring', 'to use'],
    well: 'You explain both sides, and it is easy to see where each one starts.', tip: 'Say which side you agree with, and why.', next: 'Look at the verb after one person or thing: “a shopping centre brings”.',
    areas: {
      '': ownArea(TRAFFIC),
      'Linking words': { good: ['On the one hand', 'However', 'On the other hand', 'In addition'], well: 'Your linking words show where each idea starts.', next: 'Start your last paragraph with “In my view”.' },
      Paragraphs: { good: [], well: 'Each side has a paragraph of its own.', next: 'Add a last paragraph with your own opinion.' },
      'Past tenses': { good: ['gave'], well: 'You use the past to tell us what happened in your city.', next: 'Tell us what happened after the shopping centre opened.' },
      Articles: { good: ['a park', 'the air'], ...ARTICLES },
      'Giving reasons': { good: [TRAFFIC], well: 'You say why trees matter in your city.', next: 'Say why you agree with one side.' },
    },
  },
  email: {
    text: 'Hi Sam,\n\nI’ve got some news. We moved to a new town last month, and I love it because the sea is five minutes away. My school is small, so everybody know each other.\n\nThere is a market every Saturday. Last week I bought you a present there. You must to come and see it. Are you free in July?',
    good: ['because the sea is five minutes away', 'Are you free in July?'], slips: ['know', 'to come'],
    well: 'Your news is clear, and you ask your friend a question.', tip: 'Say one more thing you like about the town.', next: 'Look at the verb after “everybody”: “everybody knows”.',
    areas: {
      '': ownArea('because the sea is five minutes away'),
      'Linking words': { good: ['because', 'so everybody'], well: 'You use “because” and “so” to join your ideas.', next: 'Use “also” or “but” to join two short sentences.' },
      Paragraphs: { good: [], well: 'You start a new paragraph to write about the market.', next: 'Put your question about July in a paragraph of its own.' },
      'Past tenses': { good: ['moved', 'bought'], well: 'You use the past for things that are finished.', next: 'Tell Sam one more thing you did last week.' },
      Articles: { good: ['a new town', 'the sea'], ...ARTICLES },
      'Giving reasons': { good: ['because the sea is five minutes away'], well: 'You say why you love your new town.', next: 'Say why Sam would like the market.' },
    },
  },
  story: {
    text: 'When I opened the door, nobody was there. Then I saw a small box on the step with my name on it. I looked up and down the street, but it was empty.\n\nI took the box inside. I opened it slowly, because my hands was cold. Inside there was an old key. Then the phone rang. It was my grandfather. “I want you find something,” he said.',
    good: ['When I opened the door', 'Then the phone rang'], slips: ['was cold', 'you find'],
    well: 'Your story is easy to follow, and we want to know what happens next.', tip: 'Tell us how the story ends.', next: 'Look at the verb after more than one thing: “my hands were cold”.',
    areas: {
      '': ownArea('Then the phone rang'),
      'Linking words': { good: ['When', 'Then I saw', 'but'], well: 'Your linking words show what happened first and what came next.', next: 'Use “while” to say that two things happened together.' },
      Paragraphs: { good: [], well: 'You start a new paragraph when you go inside.', next: 'Start a new paragraph when the phone rings.' },
      'Past tenses': { good: ['opened', 'saw', 'rang'], well: 'You use the past to tell us what happened.', next: 'Use “was” and “-ing” to say what was happening in the street.' },
      Articles: { good: ['a small box', 'the box'], ...ARTICLES },
      'Giving reasons': { good: ['because'], well: 'You say why you opened the box slowly.', next: 'Say why your grandfather phoned.' },
    },
  },
  review: {
    text: 'The Corner Café is near the station. I went there last Saturday with my sister. The soup was hot and fresh, and the waiter was friendly, so we stayed for two hours.\n\nHowever, the music were too loud, and the cakes are expensive. Go on a weekday, because it is less busy then. You should to try the soup.',
    good: ['so we stayed for two hours', 'because it is less busy then'], slips: ['were', 'to try'],
    well: 'You say what is good and what isn’t, and you give reasons.', tip: 'Say who would like this café.', next: 'Look at the verb after one thing: “the music was”.',
    areas: {
      '': ownArea('because it is less busy then'),
      'Linking words': { good: ['so we', 'However', 'because'], well: 'Your linking words show when you change from good points to bad ones.', next: 'Use “although” to put a good point and a bad one together.' },
      Paragraphs: { good: [], well: 'The good points come first, and the bad ones start a new paragraph.', next: 'Put your advice in a last paragraph of its own.' },
      'Past tenses': { good: ['went', 'stayed'], well: 'You use the past to tell us about your visit.', next: 'Tell us what your sister ate.' },
      Articles: { good: ['the station', 'a weekday'], ...ARTICLES },
      'Giving reasons': { good: ['because it is less busy then'], well: 'You say why a weekday is better.', next: 'Say why you would go again.' },
    },
  },
  chart: {
    text: 'The chart shows how people in three towns travel to work. In general, more people go by car than by bus. In Easton, most people drives, while in Norton only a few do.\n\nThe number of cyclists went up in Norton after a new path opened. This may be because cycling there is safer. Easton is more bigger than the other towns, so there is a lot of traffic.',
    good: ['In general, more people go by car than by bus', 'while'], slips: ['drives', 'more bigger'],
    well: 'You start with the main point, and then you compare the towns.', tip: 'Compare the highest number with the lowest.', next: 'Look at the verb after more than one person: “most people drive”.',
    areas: {
      '': ownArea('In general, more people go by car than by bus'),
      'Linking words': { good: ['In general', 'while', 'so there'], well: 'You use “while” to compare two towns.', next: 'Use “but” to compare two more numbers.' },
      Paragraphs: { good: [], well: 'The main point comes first, and the details have a paragraph of their own.', next: 'Add a short last paragraph with the main point again.' },
      'Past tenses': { good: ['went up', 'opened'], well: 'You use the past for changes that are finished.', next: 'Say what happened in the other two towns.' },
      Articles: { good: ['The chart', 'a new path'], ...ARTICLES },
      'Giving reasons': { good: ['because cycling there is safer'], well: 'You say why more people cycle in Norton.', next: 'Give a reason for the high number of cars.' },
    },
  },
};

/** The example for a task, from what learners are asked to write. An essay when nothing says. */
export function exampleFor(w: Pick<WriteContent, 'prompt' | 'figure'>): WriteExample {
  const asks = (words: RegExp) => words.test(w.prompt);
  if (asks(/\bessay\b/i)) return WRITE_EXAMPLES.essay;
  if (asks(/\b(e-?mail|letter|postcard|invitation|write to (a|an|your) (\w+ )?friend)\b/i)) return WRITE_EXAMPLES.email;
  if (asks(/\bstory\b/i)) return WRITE_EXAMPLES.story;
  if (asks(/\breview\b/i)) return WRITE_EXAMPLES.review;
  return w.figure?.kind === 'chart' || asks(/\b(chart|graph)\b/i) ? WRITE_EXAMPLES.chart : WRITE_EXAMPLES.essay;
}
