// The home page's pictures: the real app, taken by test/home-shots.mjs from test/home-shots-lesson.js,
// with their alt text. Some have a short clip of the app at work, filmed by the same script.
// A part is x, y, width and height of the 1440 × 900 window (or the page's own size).
export type Part = readonly [x: number, y: number, w: number, h: number];
/** clip: a silent film of the same window, five seconds at most, that plays once over the picture. */
export type Picture = { src: string; alt: string; w: number; h: number; clip?: string };

const win = (name: string, alt: string): Picture => ({ src: `/shots/${name}.webp`, alt, w: 1440, h: 900 });
const film = (p: Picture): Picture => ({ ...p, clip: p.src.replace('.webp', '.mp4') });
const page = (name: string, alt: string): Picture => ({ src: `/shots/${name}.webp`, alt, w: 1000, h: 1415 });

export const HOME_SHOTS = {
  editor: win('home-editor', 'The lesson editor with a B1 lesson, “Have you ever…?”, open on a board game with a question on every square.'),
  live: film(win('home-live', 'Teaching the board game live: six learners’ counters on the winding path, the question for this turn, and how far each learner has got.')),
  paperView: win('home-paper-view', 'The Paper view: the lesson as a printed A4 page on the left, and the task’s editor on the right.'),
  language: film(win('home-language', 'A document in Collab called “Making plans”, with the menus and tools above it. In “It’s a good idea”, “good” is labelled Adj and “idea” N. A link joins “It’s” and “a”, a schwa sits over “a” and an arrow falls over “idea”.')),
  recording: film(win('home-recording', 'The Recording editor with two speakers, Flo and Dan, each on their own track, and the script beside them.')),
  path: win('home-path', 'The same board game on a learner’s screen, with everyone’s counters on the path and the question for this turn.'),
  phone: { src: '/shots/home-phone.webp', alt: 'A task on a learner’s phone: five questions with gaps, three of them filled in.', w: 390, h: 797, clip: '/shots/home-phone.mp4' } as Picture,
  page: page('home-page', 'The same lesson as a printed A4 worksheet, with the gap task and the board game under the class header.'),
  ladders: film(win('home-ladders', 'Snakes and ladders on a learner’s screen, with a question on each square and six counters on the board.')),
  taboo: film(win('home-taboo', 'A Taboo card only one learner can see: describe “passport” without saying travel, airport, photo, country or border.')),
  dominoes: film(win('home-dominoes', 'Dominoes with verbs and nouns, such as “a break” and “catch”: a line on the table, and the learner’s own tiles below it.')),
  cue: { src: '/shots/home-cue.webp', alt: 'A learner’s own cue card for a conversation in a hotel, with their part, what has happened and useful language.', w: 560, h: 420 } as Picture,
  timeline: win('home-timeline', 'A present perfect timeline in a lesson: “some time before now” is marked in the past, with an arrow to now.'),
  questions: win('home-questions', 'One task with gaps to complete, a question with three choices, and verbs to match with nouns.'),
  partners: win('home-partners', 'Learner A’s table, with gaps where only Learner B has the answer.'),
  ai: win('home-ai', 'A task drafted with AI. Its own second look has crossed out some words and put better ones beside them, with a note to say why.'),
  exam: { src: '/shots/home-exam.webp', alt: 'A lesson in the Exam Prep look: Part 1, with numbered questions and a choice of answers.', w: 582, h: 326 } as Picture,
  everyday: { src: '/shots/home-everyday.webp', alt: 'The same kind of task in the regular look.', w: 582, h: 326 } as Picture,
  young: { src: '/shots/home-young.webp', alt: 'The same kind of task in the Young learner look, with bigger words and a picture by the instruction.', w: 582, h: 326 } as Picture,
  sheet1: page('home-sheet1', 'The printed cards for “What would you do?”: a story with a decision to make on each card.'),
  sheet2: page('home-sheet2', 'The printed worksheet “Have you ever? Snakes and ladders”, with how to play and the board.'),
  sheet3: page('home-sheet3', 'The printed worksheet “When can we meet?”, with a calendar and useful language.'),
} satisfies Record<string, Picture>;
