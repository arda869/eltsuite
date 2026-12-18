import { STUDIO_FORMS } from '../coach/studioForms';
import { Window } from '../components/Window';
import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { favAdds, onFavs, toggleFav } from '../lib/slashUse';
import { Chevron } from '../components/Chevron';
import { INLINE, inlineKind } from '../flash/deck';
import { PAIR_ABOUT, PAIR_GALLERY_KEYS, pairPreviews } from '../communicative/pairGallery';

// A window that shows every element you can put in a task, in groups, each with a short
// explanation and a picture of what learners see. The / menu stays for quick typing.

export type GalleryCmd = { key: string; label: string; hint: string };
export type Section = { title: string; blurb: string; keys: string[] };

const SECTIONS: Section[] = [
  { title: 'Communicative activities', blurb: 'Discuss, compare and play together, in class or in groups.', keys: ['activity-board','activity-bingo','activity-dominoes','activity-memory','activity-cue','activity-survey','activity-findSomeone','activity-ranking','activity-opinion','activity-spot','activity-taboo','activity-speaking','activity-guessChart','activity-languageMaze','activity-logicGrid','activity-formFill','activity-passWrite','activity-tiles','activity-snap','activity-counters',...PAIR_GALLERY_KEYS] },
  { title: 'Questions checked by the app', blurb: 'Learners answer, press Check, and see what was right. One point each unless you say otherwise.', keys: ['gap', 'lettergap', 'wordform', 'dropdown', 'radio', 'truefalse', 'notgiven', 'match', 'drop', 'bank', 'order', 'pq-fix', 'pq-transform', 'pq-highlight', 'pq-categorise', 'pq-sentences', 'pq-gapped', 'pq-matching', 'pq-label', 'pq-odd', 'clock'] },
  { title: 'Listening and pronunciation', blurb: 'Your own recordings and videos, with karaoke scripts, and tasks the browser reads aloud.', keys: ['media', 'inline-video', 'pq-dictation', 'pq-pairs', 'ipa', 'stress', 'phonchart', 'phoncard', 'phonhow'] },
  { title: 'Puzzles and games', blurb: 'For warmers, revision and a change of pace.', keys: ['pq-crossword', 'pq-wordsearch', 'pq-snake', 'drawcard', 'wheel', 'boxes'] },
  { title: 'Flashcards', blurb: 'One of your flashcard sets in the lesson: all the ways to study, or just one. Each learner’s answers go to their flashcard progress.', keys: INLINE.map((k) => k.key) },
  { title: 'Speaking, writing and reflection', blurb: 'Open answers you read or the class shares. The long answer is the one you mark.', keys: ['speaking', 'writing', 'upload', 'pq-speaking', 'survey', 'survey-scored', 'reflect', 'peer', 'board', 'postits', 'calendar-q', 'calendar-pair'] },
  { title: 'Collaboration tools', blurb: 'Live, together: a shared document or a drawing board, for the whole class, each group or each learner.', keys: ['collab', 'drawboard'] },
  { title: 'Diagrams', blurb: 'What you draw on the board: mind maps, Venn diagrams, clines, flow charts and more. Any box can hold a gap, a choice or any question.', keys: ['dg-mind', 'dg-venn', 'dg-compare', 'dg-cline', 'dg-flow', 'dg-steps', 'dg-cycle', 'dg-tree', 'dg-quad', 'dg-pyramid'] },
  { title: 'Text and layout', blurb: 'Reading texts, boxes, media and structure.', keys: ['subtask', 'dialogue', 'cuecards', 'panels', 'panels-bubbles', 'timeline', 'chart', 'map', 'calendar', 'clock-show', 'textbox', 'info', 'reveal', 'image', 'pdf', 'linkcard', 'dictcut', 'subst', 'table', 'heading', 'list', 'numbered', 'quote', 'column'] },
  { title: 'Teacher training', blurb: 'For teacher training courses: language analysis, lesson plans and loop input. Shown in teacher training classes.', keys: ['tt-analysis', 'tt-plan', 'tt-loop', 'tt-rehearsal', 'tt-exam', 'tt-reflection', 'tt-org'] },
  { title: 'Lesson boxes', blurb: 'Ready-made boxes for aims, rules, tips, useful language and more, with sample content to edit.', keys: ['b-aims', 'b-useful', 'b-dialogue', 'b-rule', 'b-notice', 'b-tip', 'b-watch', 'b-wordbox', 'b-glossary', 'b-pron', 'b-discuss', 'b-didyouknow', 'b-note', 'b-cando'] },
];

// The toolbar's Questions shortcut uses the same cards and previews as Add to the task,
// but shows only learner questions. Supporting elements and teaching tools stay in the full gallery.
export const QUESTION_SECTIONS: Section[] = [
  { title: 'Answer and check', blurb: 'Questions learners answer and check in the task.', keys: ['gap', 'lettergap', 'wordform', 'dropdown', 'radio', 'truefalse', 'notgiven', 'match', 'drop', 'order', 'pq-fix', 'pq-transform', 'pq-highlight', 'pq-categorise', 'pq-sentences', 'pq-gapped', 'pq-matching', 'pq-label', 'pq-odd', 'clock'] },
  { title: 'Listening and speaking', blurb: 'Questions learners answer by listening or speaking.', keys: ['pq-dictation', 'pq-pairs', 'pq-speaking'] },
  { title: 'Puzzles', blurb: 'Word questions with a puzzle format.', keys: ['pq-crossword', 'pq-wordsearch', 'pq-snake'] },
  { title: 'Writing and reflection', blurb: 'Open answers and responses for the teacher to review.', keys: ['writing', 'reflect', 'peer', 'survey', 'survey-scored', 'calendar-q', 'calendar-pair'] },
];

// Longer explanations than the / menu hints: what learners do and how it is marked.
const ABOUT: Record<string, string> = {
  'activity-languageMaze': 'Follow a path through language choices. The app checks each move against the teacher’s route.',
  'activity-logicGrid': 'Use clues to match categories. Mark possible and impossible pairs, then check your solution.',
  'activity-formFill': 'Complete a practical form such as a booking or application. The teacher chooses the field types and checks.',
  'activity-passWrite': 'A story moves from learner to learner. Each reads only the last line and writes the next. You show the whole stories at the end.',
  'activity-tiles': 'Square tiles with a word on each edge. Learners move and turn them until every touching edge makes a pair.',
  'activity-snap': 'Cards turn over for everyone at once. The first learner to call Snap on a matching pair wins the pile. You group the cards and choose what a wrong call costs.',
  'activity-counters': 'Learners move counters along the lines of a board. A counter moves only when the group accepts the language. You choose the lines, what happens on a full space and how to win.',
  'activity-board': 'Learners take turns rolling a die, moving along the board and answering the prompt on their square. Add text or pictures and choose special squares.',
  'activity-bingo': 'Each learner gets a different card from your shared set of items. Draw calls, let learners mark their squares and check a winning claim.',
  'activity-dominoes': 'Learners arrange tiles into a chain by matching each word or picture to the next tile’s matching half.',
  'activity-memory': 'Learners take turns turning over two hidden cards to find matching pairs. Each half can use text, a picture or both.',
  'activity-strips': 'Add a story in its correct order. Learners see shuffled strips and move them into a sequence before checking.',
  'activity-cue': 'Give learners private roles, information or goals. They talk to their partners while keeping their own cards hidden until you reveal them.',
  'activity-survey': 'Learners choose answers to your questions, see the class results and write a short summary.',
  'activity-findSomeone': 'Learners ask classmates questions and record a name beside each prompt. You can ask for an extra detail and limit each name to one use.',
  'activity-ranking': 'Order and rank: choose a correct sequence for a strip story, or let the group agree on a ranking. Use a list or Diamond 9.',
  'activity-opinion': 'Learners choose a position between two views. Keep positions private until you reveal them, then compare reasons or pair opposite views.',
  'activity-spot': 'Give partners different private pictures. They describe what they can see and mark differences before you reveal the answer regions.',
  'activity-taboo': 'Learners describe a word while avoiding the words underneath. Use a timer and optional scoring for each turn.',
  'activity-guessChart': 'Learners write short answers in the numbered shapes of a chart. Then they swap charts, guess what each answer is about and ask “Why did you write…?”.',
  'activity-speaking': 'Give one learner a timed speaking prompt and their partner a listening task. Swap roles for another turn.',
  'dg-mind': 'A word or topic in the middle with ideas around it. Every box is text, so a branch can be a gap or a choice. Up to eight branches.',
  'dg-venn': 'Two circles: what belongs only to one, and what they share. Name each circle; learners can fill the parts with gaps or drag words.',
  'dg-compare': 'A T-chart: two to four columns with titles, for pros and cons, formal and informal, then and now.',
  'dg-cline': 'A scale between two ends, like always … never or certain … impossible, with points along it. Leave points as gaps for learners to place.',
  'dg-flow': 'Steps in order with arrows between them: a process, a story, instructions. Up to eight steps.',
  'dg-cycle': 'Three to six steps going round with arrows: life cycles, routines, the water cycle.',
  'dg-tree': 'One word or idea at the top with branches below: word families, categories, family trees.',
  'dg-quad': 'Two lines across each other with a label at each end, and a box in each square: formal or informal, spoken or written.',
  'dg-steps': 'A flow chart down the page, as in reading exams: sentences in boxes, an arrow between each one. Gaps in the boxes are numbered in order.',
  'dg-pyramid': 'Three to five levels from the top down: from word to paragraph, a ranking, most to least.',
  gap: 'A blank inside a sentence. Learners type the missing word. Accept several answers with |; case can matter if you want.',
  lettergap: 'A gap with one short line for each letter, so learners know how long the word is. Works for a single word or a whole sentence; you can show the first letters.',
  wordform: 'A gap with the stem word in capitals next to it, Cambridge style: "She is a famous ____ (WRITE)".',
  dropdown: 'Options inside the sentence, like go / goes / going. Learners circle one. Can have more than one right answer.',
  radio: 'A question with options listed underneath. Feedback per option and an explanation after checking.',
  truefalse: 'A statement with True / False after it.',
  notgiven: 'True, false or not given, for reading tasks.',
  match: 'Items on the left, matches on the right, shuffled for learners. Tap one, then tap its partner. One point per pair. You can add extra right-hand items as distractors.',
  drop: 'A gap learners fill by dragging a word from the word bank. Every drag gap in the task shares the bank.',
  bank: 'The box of words for drag-and-drop gaps. Add extra words that fit nowhere.',
  order: 'Write the correct sentence; learners see the words jumbled and put them in order.',
  'pq-fix': 'A sentence with one mistake. Learners tap the wrong word (1 point) and type the correction (1 point).',
  'pq-transform': 'Key word transformation: a first sentence, a word in capitals, and a second sentence with a gap to complete using that word, within a word limit.',
  'pq-highlight': 'A passage or dialogue script where learners highlight the words or phrases that match your instruction.',
  'pq-categorise': 'Words sorted into columns you name, for example countable and uncountable.',
  'pq-sentences': 'Sentences or paragraphs shown shuffled; learners drag them into order.',
  'pq-gapped': 'A text with sentences removed. Learners put each removed sentence back, with extra sentences as distractors.',
  'pq-matching': 'Multiple matching: statements matched to texts or people A, B, C, D.',
  'pq-label': 'A picture with numbered points. Learners drag labels onto the right points.',
  'pq-odd': 'A row of words; learners pick the one that doesn’t belong, and can say why.',
  'pq-dictation': 'Learners press Listen (you set how many times), type the sentence, and see it marked word by word.',
  'pq-pairs': 'Minimal pairs: learners hear one word and pick it from similar-sounding options, like ship / sheep.',
  ipa: 'A phonemic transcription with a chart to type it, British or American, and a listen button (computer voice or your recording).',
  stress: 'A word split into syllables with the stressed one marked.',
  'pq-crossword': 'A crossword built from your words and clues. Learners type the letters; one point per word.',
  'pq-wordsearch': 'A grid of letters. Learners read each clue and drag across the word.',
  'pq-snake': 'Words hidden in one long line of letters that winds across the page, among other words. Learners circle each word they find. Clues are optional; 1 point per word.',
  // The flashcards element is named here so the AI's catalogue (functions/ai/catalogue.js) keeps it;
  // the other flashcard kinds are the same element with other ways chosen.
  flashdeck: inlineKind('flashdeck')!.about,
  ...Object.fromEntries(INLINE.filter((k) => k.key !== 'flashdeck').map((k) => [k.key, k.about])),
  drawcard: 'A pile of cards with your content on each. Learners draw one at random. Good for speaking prompts.',
  wheel: 'The same cards on a wheel learners spin.',
  boxes: 'The same cards hidden behind boxes learners open.',
  writing: 'A long answer with a word count and an optional model answer. You mark it, with a Cambridge-style or custom rubric if you like, and correction codes.',
  collab: 'A shared document, written live like Google Docs: the whole class together, each group, or each learner and then their group. Learners edit, suggest changes or comment; you lock, accept and see who wrote what.',
  upload: 'Learners hand in files: a photo of their work, a Word or PowerPoint file, a recording or a short video. You choose which kinds, how large and how many, and open each one when you mark.',
  speaking: 'A private AI conversation for every learner, with a teacher-set time limit, live monitoring and feedback focused on your lesson.',
  'pq-speaking': 'A speaking card with photos, questions and a timer, for pairs or solo.',
  survey: 'Ratings, faces, choices, ranking or open answers. Anonymous if you want. Results as live charts you can share.',
  'survey-scored': 'A questionnaire about the learner: “Are you a planner?” You give points to each answer and a description to each score range. Learners see their result. No answer is marked wrong.',
  reflect: 'Learners rate how they did: stars, faces, scales or a can-do list. Answers come to you.',
  peer: 'Learners choose a classmate and rate how they did, with an optional message to them.',
  board: 'A message board inside the task where learners post and the class reads.',
  postits: 'A wall of sticky notes learners add to.',
  textbox: 'A styled box for a reading text, an email, a web page, a note, a speech bubble or paper.',
  info: 'An information box with a label and a symbol: grammar rules, tips, useful language.',
  reveal: 'Content hidden behind a button until a learner opens it: hints, answers, extra help.',
  media: 'A sound or video: record it in the app, upload a sound, or link to YouTube. Add a script that lights up word by word as it plays. Kept in your resources library, and on worksheets as a QR code.',
  linkcard: 'A card for a YouTube video, an audio file or a web page, played in place.',
  'tt-analysis': 'Meaning, form and pronunciation of the target language, concept-checking questions, and problems learners may have, with solutions. A model to read, or for trainees to complete.',
  'tt-plan': 'Main and subsidiary aims, assumptions, and the stages with aims, procedure, interaction and timing. Start from PPP, test-teach-test, task-based, ESA or a skills lesson.',
  'tt-observe': 'Criteria for planning, language, teaching and learners, rated with evidence, then strengths and action points.',
  'tt-rehearsal':'Plan a teaching move, rehearse it, record peer evidence and improve it in a second attempt.',
  'tt-exam':'Analyse task demands, pacing and answer evidence; distinguish a knowledge gap from an exam-technique issue.',
  'tt-reflection':'Investigate a focused classroom question, consider evidence and alternatives, and plan a measurable follow-up.',
  'tt-org': 'The forms your organisation made for its teacher training: observation, feedback, planning, with its own questions and ratings.',
  'tt-loop': 'After you model a technique, trainees open the box to see what you did and why, with questions to discuss.',
  dictcut: 'A standalone word or phrase with a teaching meaning, examples and useful language details. Draft with AI using the lesson context, then review and edit. Only filled fields are shown.',
  subst: 'The words that can go in one place of a sentence, stacked between two lines: I want to go to | Lisbon, Istanbul, Hong Kong | this summer.',
  image: 'Pictures from your computer, your resources library or a web address. Crop them, change the colour, or cover them for learners to reveal.',
  table: 'A table with a header row. Cells can be coloured and rows striped.',
  heading: 'A small heading inside the task.',
  list: 'A bulleted list.',
  numbered: 'A numbered list, with numbering styles.',
  quote: 'A passage set apart from the rest.',
  column: 'Starts the second column of a two-column layout, for example text on the left and questions on the right.',
  'b-aims': '"In this lesson you will…" with can-do lines.',
  'b-useful': 'Phrases grouped by function.',
  'b-dialogue': 'A model dialogue in speech bubbles with speaker names.',
  'b-rule': 'A short grammar rule with the form.',
  'b-notice': 'Guided discovery: a question about examples, with the answer in a reveal box.',
  'b-tip': 'A study, exam or learning tip.',
  'b-watch': 'A common mistake crossed out, and the correct form.',
  'b-wordbox': 'Words and phrases for the task in a box.',
  'b-glossary': 'Meanings of words in a reading text.',
  'b-pron': 'A pronunciation box with stress, IPA and listening.',
  'b-discuss': 'Discussion questions for pairs or groups.',
  'b-didyouknow': 'A culture or fact box.',
  'b-note': 'A sticky note for examples or a list.',
  'b-cando': 'An end-of-lesson self-assessment; answers go to you.',
  dialogue: 'A short conversation: A and B, or real names. One line under the other, or the speakers side by side. Put gaps and choices in the lines, and use it inside a numbered list.',
  chart: 'A bar chart, line graph, pie chart or table from your own figures. Start from a ready-made chart, then change the data. Sharp on screen and on paper.',
  map: 'A plan of a town, a building or a room: roads, rivers, places, symbols, compass and letter markers. Good for directions and describing places.',
  calendar: 'A day, a week or a month, with real dates or an undated practice week. Add events for learners to read, compare and talk about.',
  'calendar-q': 'Learners fill in times on a calendar, choose from a list, or add their own events. Mix locked examples with blanks; accept more than one answer, or review an open plan. A shared group calendar is optional.',
  'calendar-pair': 'Two learners each see only their own week. They ask and answer, suggest times and both confirm the one time they are free. Two cards print, one for each learner.',
  clock: 'Learners move the hands of a clock to show the time you ask for. The hour hand moves with the minutes, as on a real clock. Add the answer and the app checks it, or leave it out and read each learner’s time yourself.',
  'clock-show': 'An analogue clock set to any time, for telling the time and talking about routines. Numbers on the face and the digital time are up to you.',
  panels: 'Pictures in a row, each with a clock-style time badge and what is said under it. Put gaps or choices in the words, as in “What time is it?” tasks. Choose how many go across.',
  'panels-bubbles': 'Pictures with a speech bubble each (“Good morning!”) and a “You” line under them for the learner’s reply.',
  cuecards: 'Speaking prompts that look like real cards: a topic, a prompt, points to talk about and a last line. Lay them all out or deal them as a deck, one at a time. On paper they print in place or as cut-out cards.',
  timeline: 'A timeline for teaching tenses: NOW, single events, actions in progress, periods, repeated actions, arrows and “not sure”, each with a label. Start from a ready-made tense and change it.',
  drawboard: 'A drawing board, live: draw, write and add pictures. One for the whole class, each group or each learner; lock it, show everyone’s cursor, use the pointer.',
  grammarlink: 'A card that opens a grammar page in the class notebook.',
  vocablink: 'A card that opens a vocabulary page in the class notebook.',
};

// Small schematic pictures. They use the same colours as the real elements.
const Line = ({ w = '100%', faint }: { w?: string; faint?: boolean }) => <span className={'gl-line' + (faint ? ' faint' : '')} style={{ width: w }} />;
const Gap = ({ w = 34, pen }: { w?: number; pen?: string }) => <span className="gl-gap" style={{ width: w }}>{pen}</span>;
const Chip = ({ children, on, pen }: { children: ReactNode; on?: boolean; pen?: boolean }) => <span className={'gl-chip' + (on ? ' on' : '') + (pen ? ' pen' : '')}>{children}</span>;
const Sent = ({ children }: { children: ReactNode }) => <span className="gl-sent">{children}</span>;
const Box = ({ label, tone = 'sand', children, sym }: { label?: string; tone?: string; children?: ReactNode; sym?: string }) => (
  <span className={'gl-box t-' + tone}>
    {label && (
      <span className="gl-box-label">
        {sym && <b>{sym}</b>}
        {label}
      </span>
    )}
    {children ?? (
      <>
        <Line w="90%" faint />
        <Line w="70%" faint />
      </>
    )}
  </span>
);
const Lines = ({ n = 3 }: { n?: number }) => (
  <span className="gl-lines">
    {Array.from({ length: n }, (_, i) => (
      <Line key={i} w={['92%', '80%', '60%', '85%'][i % 4]} faint />
    ))}
  </span>
);
const Radio = ({ on, children }: { on?: boolean; children: ReactNode }) => (
  <span className="gl-radio">
    <i className={on ? 'on' : ''} />
    {children}
  </span>
);
const Speaker = () => <span className="gl-speaker">▶</span>;
const Grid = ({ cells, cols, dark }: { cells: string[]; cols: number; dark?: boolean }) => (
  <span className="gl-grid" style={{ gridTemplateColumns: `repeat(${cols}, 14px)` }}>
    {cells.map((c, i) => (
      <i key={i} className={c === '#' ? 'blk' : c === '.' ? '' : 'on'} style={dark && c !== '#' ? { background: '#fff' } : undefined}>
        {c !== '#' && c !== '.' ? c : ''}
      </i>
    ))}
  </span>
);
const Cards = ({ kind }: { kind: 'cards' | 'wheel' | 'boxes' }) =>
  kind === 'wheel' ? (
    <span className="gl-wheel" />
  ) : (
    <span className="gl-cards">
      {[0, 1, 2].map((i) => (
        <i key={i} className={kind === 'boxes' ? 'box' : ''} style={{ transform: kind === 'cards' ? `rotate(${(i - 1) * 6}deg)` : undefined }}>
          {kind === 'boxes' ? '?' : ''}
        </i>
      ))}
    </span>
  );

function CalendarPreview({ blank = false }: { blank?: boolean }) {
  return <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <rect x="12" y="5" width="176" height="59" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
    <path d="M12 23h176M12 43h176M70 5v59M129 5v59" fill="none" stroke="currentColor" opacity=".45" />
    {['Mon','Tue','Wed'].map((day, i) => <text key={day} x={40 + 59 * i} y="18" textAnchor="middle" fill="currentColor" fontSize="10">{day}</text>)}
    <text x="21" y="38" fill="currentColor" fontSize="10">Class</text>
    {blank ? <path d="M78 38h41" stroke="currentColor" strokeDasharray="3 2" /> : <text x="77" y="38" fill="currentColor" fontSize="10">Lunch</text>}
  </svg>;
}

// Two small weeks, A and B, and the one hour they share.
function CalendarPairPreview() {
  return <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    {[0, 1].map(k => <g key={k} transform={`translate(${12 + k * 92} 8)`}>
      <rect width="84" height="54" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
      <text x="6" y="12" fill="currentColor" fontSize="9" fontWeight="700">{k ? 'B' : 'A'}</text>
      {[0, 1, 2].map(c => [0, 1].map(r => <rect key={`${c}${r}`} x={8 + c * 25} y={18 + r * 16} width="20" height="12" rx="2" fill={(c + r + k) % 2 || (c === 2 && r === 1) ? 'none' : 'currentColor'} opacity={(c + r + k) % 2 || (c === 2 && r === 1) ? 1 : .18} stroke="currentColor" strokeWidth={c === 2 && r === 1 ? 1.6 : .6} />))}
    </g>)}
  </svg>;
}

// A clock face at ten past ten; the question shows the hand being moved.
function ClockPreview({ ask = false }: { ask?: boolean }) {
  const face = <svg viewBox="0 0 64 64" width="58" height="58" aria-hidden="true">
    <circle cx="32" cy="32" r="29" fill="var(--paper)" stroke="currentColor" strokeWidth="2" />
    {Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return <line key={i} x1={32 + Math.sin(a) * 24} y1={32 - Math.cos(a) * 24} x2={32 + Math.sin(a) * 27} y2={32 - Math.cos(a) * 27} stroke="currentColor" strokeWidth={i % 3 ? 1 : 2} />; })}
    <line x1="32" y1="32" x2="19.2" y2="23.4" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    <line x1="32" y1="32" x2="50.2" y2="21.5" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
    {ask && <circle cx="47.6" cy="23" r="4" fill="var(--paper)" stroke="var(--accent)" strokeWidth="2" />}
    <circle cx="32" cy="32" r="2.6" fill="currentColor" />
  </svg>;
  return <span className="gl-two">{face}<span className="gl-col">{ask ? <><Sent>Show ten past ten.</Sent><Chip on>10:10</Chip></> : <><Sent>What time is it?</Sent><Sent><Gap w={60} /></Sent></>}</span></span>;
}

const PREVIEW: Record<string, () => ReactNode> = {
  'activity-board': () => <span className="gl-two"><svg viewBox="0 0 120 62" width="100%" height="62" aria-hidden="true"><path d="M12 15H108V47H12" fill="none" stroke="var(--accent)" strokeWidth="3"/>{[0,1,2,3,4,5,6,7].map(n=><g key={n} transform={`translate(${n<4?12+n*32:108-(n-4)*32} ${n<4?15:47})`}><rect x="-10" y="-10" width="20" height="20" rx="4" fill="var(--paper)" stroke="var(--accent)"/><text textAnchor="middle" y="4" fontSize="10" fill="currentColor">{n+1}</text></g>)}<circle cx="44" cy="15" r="5" fill="var(--accent)"/></svg><span className="gl-col"><Chip on>Die · 3</Chip><Sent>Roll, move, speak.</Sent></span></span>,
  'activity-bingo': () => <span className="gl-two"><Grid cols={3} cells={['✓','.','.','.','✓','.','.','.','✓']}/><span className="gl-col"><Sent>Listen and mark.</Sent><Chip on>Bingo</Chip></span></span>,
  'activity-dominoes': () => <span className="gl-two"><Box tone="sky"><Sent>harbour │ tracks</Sent></Box><span>→</span><Box tone="sage"><Sent>tram │ stalls</Sent></Box></span>,
  'activity-memory': () => <span className="gl-two"><Box label="Matching pair"><Sent><Chip on>harbour</Chip></Sent><Sent><Chip pen>boats</Chip></Sent></Box><Cards kind="cards"/></span>,
  'activity-languageMaze': () => <span className="gl-col"><Sent><Chip on>Start</Chip> → went → <Chip>Finish</Chip></Sent><Sent>go · goes · went</Sent></span>,
  'activity-logicGrid': () => <span className="gl-col"><Sent>Clue: Alex takes the train.</Sent><Sent>Alex <Chip on>✓ Train</Chip><Chip>× Bus</Chip></Sent></span>,
  'activity-formFill': () => <Box label="Booking form"><Sent>Name <Gap w={60} /></Sent><Sent>Date <Gap w={55} /></Sent></Box>,
  'activity-passWrite': () => <Box label="Pass and write · 4 of 6"><Sent><Gap w={90} /></Sent><Sent>…and that’s when the lights went out.</Sent><Sent><Chip on>Pass it on</Chip></Sent></Box>,
  'activity-tiles': () => <span className="gl-col"><Sent><Chip>go | went</Chip><Chip>eat | ate</Chip></Sent><Sent><Chip on>see | saw</Chip><Chip>↻ Turn</Chip></Sent></span>,
  'activity-snap': () => <span className="gl-col"><Sent><Chip>big</Chip><Chip on>large</Chip></Sent><Sent><Chip on>Snap</Chip></Sent></span>,
  'activity-counters': () => <span className="gl-col"><Sent><Chip>Start</Chip> — <Chip on>I’d like…</Chip> — <Chip>Finish</Chip></Sent><Sent>Accept the move?</Sent></span>,
  'activity-strips': () => <span className="gl-col"><Sent><b>2</b> Buy a ticket. <span className="gl-arrows">↑</span></Sent><Sent><b>1</b> Choose a place. <span className="gl-arrows">↓</span></Sent><Sent><b>3</b> Enjoy the trip.</Sent></span>,
  'activity-cue': () => <span className="gl-two"><Box label="Learner A" tone="sky"><Sent>Budget £20</Sent><Sent>Private</Sent></Box><Box label="Learner B" tone="sage"><Sent>Price £15</Sent><Sent>Ask A.</Sent></Box></span>,
  'activity-survey': () => <Box label="How do you travel?"><Sent>Bus <span className="gl-gap" style={{width:60,background:'var(--accent)',height:7,border:0}}/> 4</Sent><Sent>Walk <span className="gl-gap" style={{width:30,background:'var(--accent)',height:7,border:0}}/> 2</Sent></Box>,
  'activity-findSomeone': () => <Box label="Find someone who…"><Sent>has a pet <Gap pen="Sam" w={45}/></Sent><Sent>can swim <Gap pen="Alex" w={45}/></Sent></Box>,
  'activity-ranking': () => <span className="gl-two"><span className="gl-col"><Sent><b>1</b> Park</Sent><Sent><b>2</b> Museum</Sent><Sent><b>3</b> Gallery</Sent></span><Chip on>We agree</Chip></span>,
  'activity-opinion': () => <span className="gl-col"><svg viewBox="0 0 200 35" height="35" width="100%" aria-hidden="true"><path d="M10 24H190M10 19v10M190 19v10" stroke="var(--accent)" strokeWidth="2"/>{[35,98,160].map((x,n)=><g key={x}><path d={`M${x} 14v10`} stroke="var(--accent)"/><circle cx={x} cy="10" r="8" fill="var(--accent)"/><text x={x} y="13" textAnchor="middle" fontSize="9" fill="var(--paper)">{n+1}</text></g>)}</svg><Sent>Disagree ← → Agree</Sent></span>,
  'activity-spot': () => <span className="gl-two">{[false,true].map(changed=><svg key={String(changed)} viewBox="0 0 90 65" width="100%" height="65" aria-hidden="true"><rect x="1" y="1" width="88" height="63" rx="5" fill="var(--paper)" stroke="var(--accent)"/><path d="M2 48H88V63H2z" fill="var(--gl-tint)"/><circle cx="19" cy="17" r="7" fill="var(--accent)"/><rect x="38" y="29" width="20" height="20" fill={changed?'var(--accent)':'currentColor'}/>{changed&&<circle cx="48" cy="39" r="17" fill="none" stroke="var(--accent)" strokeDasharray="3 2"/>}<text x="75" y="14" fontSize="10" fill="currentColor">{changed?'B':'A'}</text></svg>)}</span>,
  'activity-taboo': () => <Box label="Describe this word" tone="rose"><Sent><b>harbour</b></Sent><Sent><s>boats · water · port</s></Sent></Box>,
  'activity-speaking': () => <Box label="Your speaking turn" tone="sky"><Sent><b>0:45</b> · Describe a place.</Sent><Sent>Partner: ask one question.</Sent></Box>,
  'activity-guessChart': () => <span className="gl-two"><svg viewBox="0 0 120 64" width="100%" height="64" aria-hidden="true"><path d="M60 22l5 6 8-2-3 8 7 5-8 2 1 8-7-4-6 6-2-8-8 1 4-7-6-6 8-1-1-8z" fill="var(--gl-tint)" stroke="var(--accent)"/><circle cx="16" cy="14" r="11" fill="var(--paper)" stroke="var(--accent)"/><path d="M104 3l12 21H92z" fill="var(--paper)" stroke="var(--accent)"/><rect x="5" y="40" width="22" height="22" rx="2" fill="var(--paper)" stroke="var(--accent)"/><circle cx="104" cy="50" r="11" fill="var(--paper)" stroke="var(--accent)"/><text x="16" y="17" textAnchor="middle" fontSize="8" fill="currentColor">Rome</text><text x="104" y="20" textAnchor="middle" fontSize="8" fill="currentColor">7</text><text x="16" y="54" textAnchor="middle" fontSize="8" fill="currentColor">tea</text><text x="104" y="53" textAnchor="middle" fontSize="8" fill="currentColor">Ana</text></svg><Sent>Why did you write…?</Sent></span>,
  'dg-mind': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="78" y="25" width="44" height="20" rx="6" fill="var(--gl-tint)" stroke="var(--accent)"/><path d="M78 35H40M122 35h38M100 25V12M100 45v13" stroke="var(--accent)" stroke-width="1.6"/><rect x="8" y="27" width="32" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="160" y="27" width="32" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="84" y="0" width="32" height="12" rx="4" fill="#fff" stroke="var(--accent)"/><rect x="84" y="58" width="32" height="12" rx="4" fill="#fff" stroke="var(--accent)"/>' }} />,
  'dg-venn': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<ellipse cx="78" cy="35" rx="58" ry="31" fill="var(--gl-tint)" stroke="var(--accent)" stroke-width="1.6"/><ellipse cx="122" cy="35" rx="58" ry="31" fill="rgba(93,127,168,.1)" stroke="#5d7fa8" stroke-width="1.6"/>' }} />,
  'dg-compare': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M20 18H180M100 8V64" stroke="var(--accent)" stroke-width="2"/><rect x="30" y="4" width="40" height="6" rx="3" fill="currentColor" opacity=".5"/><rect x="130" y="4" width="40" height="6" rx="3" fill="currentColor" opacity=".5"/><rect x="30" y="30" width="50" height="5" rx="2.5" fill="currentColor" opacity=".25"/><rect x="120" y="30" width="50" height="5" rx="2.5" fill="currentColor" opacity=".25"/>' }} />,
  'dg-cline': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M14 20H186" stroke="var(--accent)" stroke-width="2"/><path d="M20 14l-7 6 7 6M180 14l7 6-7 6" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M45 14v12M80 14v12M115 14v12M150 14v12" stroke="var(--accent)" stroke-width="2"/><rect x="31" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="66" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="101" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/><rect x="136" y="40" width="28" height="14" rx="4" fill="var(--gl-tint)"/>' }} />,
  'dg-flow': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="6" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="80" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="154" y="25" width="40" height="20" rx="6" fill="#fff" stroke="var(--accent)"/><path d="M50 35h24M124 35h24M70 30l5 5-5 5M144 30l5 5-5 5" fill="none" stroke="var(--accent)" stroke-width="1.8"/>' }} />,
  'dg-steps': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="30" y="2" width="140" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><rect x="50" y="27" width="100" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><rect x="40" y="52" width="120" height="15" rx="2" fill="#fff" stroke="currentColor" opacity=".7"/><path d="M98 18h4v4h4l-6 5-6-5h4zM98 43h4v4h4l-6 5-6-5h4z" fill="var(--accent)"/><path d="M80 9.5h14M60 34.5h8M108 59.5h16" stroke="var(--accent)" stroke-width="1.6"/>' }} />,
  'dg-cycle': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="80" y="2" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="150" y="27" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="80" y="52" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><rect x="10" y="27" width="40" height="16" rx="5" fill="#fff" stroke="var(--accent)"/><path d="M124 10Q160 12 166 24M166 46Q160 58 124 60M76 60Q40 58 34 46M34 24Q40 12 76 10" fill="none" stroke="var(--accent)" stroke-width="1.6"/>' }} />,
  'dg-tree': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<rect x="78" y="2" width="44" height="18" rx="6" fill="var(--gl-tint)" stroke="var(--accent)"/><path d="M100 20v12M36 32H164M36 32v14M100 32v14M164 32v14" fill="none" stroke="var(--accent)" stroke-width="1.6"/><rect x="16" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="80" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/><rect x="144" y="46" width="40" height="18" rx="6" fill="#fff" stroke="var(--accent)"/>' }} />,
  'dg-quad': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M40 35H160M100 4V66" stroke="var(--accent)" stroke-width="2"/><rect x="55" y="14" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="115" y="14" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="55" y="50" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/><rect x="115" y="50" width="30" height="5" rx="2.5" fill="currentColor" opacity=".3"/>' }} />,
  'dg-pyramid': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path d="M84 4h32l14 20H70z" fill="var(--accent)" opacity=".45"/><path d="M68 27h64l14 20H54z" fill="var(--accent)" opacity=".3"/><path d="M52 50h96l14 18H38z" fill="var(--accent)" opacity=".18"/>' }} />,
  gap: () => (
    <Sent>
      She <Gap pen="has" /> never been to Japan.
    </Sent>
  ),
  wordform: () => (
    <Sent>
      a famous <Gap pen="writer" /> <b className="gl-stem">WRITE</b>
    </Sent>
  ),
  lettergap: () => (
    <Sent>
      I was <span className="gl-letters">r<i /><i /><i /><i /><i /><i /><i /><i /></span> to go.
    </Sent>
  ),
  dropdown: () => (
    <Sent>
      She <Chip>go</Chip>
      <Chip on>goes</Chip>
      <Chip>going</Chip> to work.
    </Sent>
  ),
  radio: () => (
    <span className="gl-col">
      <Sent>Which sentence is correct?</Sent>
      <Radio>He don't like tea.</Radio>
      <Radio on>He doesn't like tea.</Radio>
    </span>
  ),
  truefalse: () => (
    <Sent>
      London is in France. <Chip>True</Chip>
      <Chip on>False</Chip>
    </Sent>
  ),
  notgiven: () => (
    <Sent>
      <Chip>True</Chip>
      <Chip>False</Chip>
      <Chip on>Not given</Chip>
    </Sent>
  ),
  match: () => (
    <span className="gl-two">
      <span className="gl-col">
        <Chip>happy</Chip>
        <Chip>big</Chip>
      </span>
      <span className="gl-arrows">→</span>
      <span className="gl-col">
        <Chip pen>joyful</Chip>
        <Chip pen>large</Chip>
      </span>
    </span>
  ),
  drop: () => (
    <span className="gl-col">
      <Sent>
        Yesterday I <Gap pen="went" /> to the shop.
      </Sent>
      <span className="gl-bank">
        <Chip>bought</Chip>
        <Chip>go</Chip>
      </span>
    </span>
  ),
  bank: () => (
    <span className="gl-bank">
      <Chip>went</Chip>
      <Chip>bought</Chip>
      <Chip>go</Chip>
      <Chip>buy</Chip>
    </span>
  ),
  order: () => (
    <span className="gl-col">
      <span className="gl-bank">
        <Chip>been</Chip>
        <Chip>I</Chip>
        <Chip>have</Chip>
        <Chip>there</Chip>
      </span>
      <Sent>
        <Chip pen>I</Chip>
        <Chip pen>have</Chip>
        <Gap w={60} />
      </Sent>
    </span>
  ),
  'pq-fix': () => (
    <Sent>
      She <Chip on>have</Chip> never been there. → <Gap pen="has" />
    </Sent>
  ),
  'pq-transform': () => (
    <span className="gl-col">
      <Sent>I last saw him in May.</Sent>
      <b className="gl-stem">SINCE</b>
      <Sent>
        I <Gap pen="haven't seen him since" w={90} /> May.
      </Sent>
    </span>
  ),
  'pq-highlight': () => (
    <Sent>
      I have <Chip on>eaten</Chip> sushi and <Chip on>seen</Chip> Mount Fuji.
    </Sent>
  ),
  'pq-categorise': () => (
    <span className="gl-two">
      <Box label="Countable">
        <Chip pen>apple</Chip>
      </Box>
      <Box label="Uncountable">
        <Chip pen>rice</Chip>
      </Box>
    </span>
  ),
  'pq-sentences': () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>1</b>
        <Line w="80%" />
      </span>
      <span className="gl-row-num">
        <b>2</b>
        <Line w="65%" />
      </span>
      <span className="gl-row-num">
        <b>3</b>
        <Line w="75%" />
      </span>
    </span>
  ),
  'pq-gapped': () => (
    <span className="gl-col">
      <Lines n={2} />
      <Sent>
        <Gap pen="B" w={22} /> …and that was the end.
      </Sent>
      <span className="gl-bank">
        <Chip>A</Chip>
        <Chip on>B</Chip>
        <Chip>C</Chip>
      </span>
    </span>
  ),
  'pq-matching': () => (
    <span className="gl-col">
      <Sent>
        Who regrets a decision? <Chip>A</Chip>
        <Chip on>B</Chip>
        <Chip>C</Chip>
      </Sent>
      <Sent>
        Who moved abroad? <Chip>A</Chip>
        <Chip>B</Chip>
        <Chip on>C</Chip>
      </Sent>
    </span>
  ),
  'pq-label': () => (
    <span className="gl-pic">
      <i className="dot" style={{ left: '20%', top: '30%' }}>
        1
      </i>
      <i className="dot" style={{ left: '65%', top: '55%' }}>
        2
      </i>
      <span className="gl-bank" style={{ position: 'absolute', right: 4, bottom: 4 }}>
        <Chip>roof</Chip>
        <Chip>door</Chip>
      </span>
    </span>
  ),
  'pq-odd': () => (
    <Sent>
      <Chip>apple</Chip>
      <Chip>pear</Chip>
      <Chip on>carrot</Chip>
      <Chip>plum</Chip>
    </Sent>
  ),
  'pq-dictation': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Speaker /> <span className="gl-hint">2 plays left</span>
      </span>
      <Gap w={150} pen="She has never be to Japan" />
    </span>
  ),
  'pq-pairs': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Speaker /> <Chip on>ship</Chip>
        <Chip>sheep</Chip>
      </span>
      <span className="gl-row">
        <Speaker /> <Chip>live</Chip>
        <Chip on>leave</Chip>
      </span>
    </span>
  ),
  ipa: () => (
    <Sent>
      photograph <span className="gl-ipa">/ˈfəʊtəɡrɑːf/</span> <Speaker />
    </Sent>
  ),
  stress: () => (
    <Sent>
      <span className="gl-stress">
        <b>pho</b>to<span>graph</span>
      </span>
    </Sent>
  ),
  'pq-crossword': () => <Grid cols={5} cells={['#', '1', '.', '.', '#', '2', 'A', 'P', 'P', 'L', '#', 'T', '#', '.', '#', '#', '.', '#', '.', '#']} />,
  'pq-snake': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<path id="gl-snk-p" d="M8 44C38 16 62 18 92 36S152 60 192 26" fill="none" stroke="var(--gl-tint)" stroke-width="18" stroke-linecap="round"/><path d="M60 26C68 22 77 24 86 30" fill="none" stroke="var(--accent)" stroke-width="15" stroke-linecap="round" opacity=".3"/><text font-size="11" font-weight="700" letter-spacing="1.6" fill="currentColor" dy="4"><textPath href="#gl-snk-p">MYHELLOWHOAREWHENBOOKWHY</textPath></text>' }} />,
  'pq-wordsearch': () => <Grid cols={5} cells={['Q', 'B', 'R', 'E', 'A', 'A', 'P', 'K', 'T', 'U', 'C', 'H', 'E', 'E', 'S', 'J', 'M', 'I', 'L', 'K']} dark />,
  flashdeck: () => (
    <span className="gl-deck">
      <span className="gl-deck-card"><b>take off</b></span>
      <span className="gl-deck-row"><Chip>Still learning</Chip><Chip on>I know it</Chip></span>
    </span>
  ),
  'flash-flip': () => (
    <span className="gl-deck">
      <span className="gl-deck-card gl-deck-back">to put something off until later</span>
      <span className="gl-deck-row"><Chip>Turn over</Chip></span>
    </span>
  ),
  'flash-match': () => (
    <span className="gl-tiles">
      <i>delay</i><i className="on">late</i><i className="gone" /><i>aisle seat</i><i className="on">delay</i><i>by the walkway</i>
    </span>
  ),
  'flash-learn': () => (
    <span className="gl-col">
      <Sent>a plan of a journey</Sent>
      <span className="gl-deck-row"><Chip>luggage</Chip><Chip on>itinerary</Chip><Chip>customs</Chip></span>
    </span>
  ),
  'flash-write': () => (
    <span className="gl-col">
      <Sent>when something is late</Sent>
      <Sent><Gap w={70} pen="delay" /></Sent>
    </span>
  ),
  'flash-spell': () => (
    <span className="gl-col">
      <Sent><Speaker /> Listen</Sent>
      <Sent><Gap w={80} pen="customs" /></Sent>
    </span>
  ),
  'flash-test': () => (
    <span className="gl-col">
      <Sent>1 itinerary = a plan of a journey</Sent>
      <span className="gl-deck-row"><Chip on>True</Chip><Chip>False</Chip></span>
      <Sent>2 when something is late <Gap w={40} /></Sent>
    </span>
  ),
  'flash-race': () => (
    <span className="gl-race">
      <span><b style={{ width: '72%' }} /><em>Blue</em></span>
      <span><b style={{ width: '48%' }} /><em>Orange</em></span>
      <span><b style={{ width: '30%' }} /><em>Purple</em></span>
    </span>
  ),
  drawcard: () => <Cards kind="cards" />,
  wheel: () => <Cards kind="wheel" />,
  boxes: () => <Cards kind="boxes" />,
  writing: () => (
    <span className="gl-col">
      <Sent>Describe your last holiday.</Sent>
      <span className="gl-textarea">
        <span className="gl-pen">Last summer I went to…</span>
      </span>
      <span className="gl-hint">42 words · up to 150</span>
    </span>
  ),
  'pq-speaking': () => (
    <span className="gl-two">
      <span className="gl-photo" />
      <span className="gl-photo" />
      <span className="gl-timer">0:60</span>
    </span>
  ),
  survey: () => (
    <span className="gl-col">
      <Sent>How confident are you?</Sent>
      <span className="gl-row">
        <Chip>1</Chip>
        <Chip>2</Chip>
        <Chip on>3</Chip>
        <Chip>4</Chip>
        <Chip>5</Chip>
      </span>
    </span>
  ),
  'survey-scored': () => (
    <span className="gl-col">
      <span className="gl-row">
        <Chip>a</Chip>
        <Chip on>b</Chip>
        <Chip>c</Chip>
      </span>
      <Sent>
        You scored 14: <b>The planner</b>
      </Sent>
    </span>
  ),
  reflect: () => (
    <span className="gl-col">
      <Sent>How did it go?</Sent>
      <span className="gl-stars">★★★★☆</span>
    </span>
  ),
  peer: () => (
    <span className="gl-col">
      <Sent>
        Rate <Chip on>Mia</Chip>
      </Sent>
      <span className="gl-stars">★★★★★</span>
    </span>
  ),
  board: () => (
    <span className="gl-col">
      <span className="gl-post">
        <b>Mia</b> I think the second one is right.
      </span>
      <span className="gl-post">
        <b>Tom</b> Agree! Because of "ever".
      </span>
    </span>
  ),
  postits: () => (
    <span className="gl-row">
      <span className="gl-sticky y">travel</span>
      <span className="gl-sticky p">food</span>
      <span className="gl-sticky g">music</span>
    </span>
  ),
  textbox: () => (
    <Box tone="paper">
      <Lines n={4} />
    </Box>
  ),
  info: () => (
    <Box label="Grammar" sym="!" tone="sand">
      <Sent>have / has + past participle</Sent>
    </Box>
  ),
  reveal: () => (
    <span className="gl-reveal">
      <Chip on>Show the answer <Chevron /></Chip>
    </span>
  ),
  'tt-analysis': () => (
    <span className="gl-tt">
      <i className="m">Meaning</i>
      <i className="f">Form</i>
      <i className="p">Pron.</i>
    </span>
  ),
  'tt-plan': () => (
    <span className="gl-col">
      <Line w="60%" />
      <span className="gl-tt-rows">
        <i />
        <i />
        <i />
      </span>
    </span>
  ),
  'tt-observe': () => (
    <span className="gl-col">
      <span className="gl-tt-rate"><Line w="50%" faint /><b /><b className="on" /><b /></span>
      <span className="gl-tt-rate"><Line w="40%" faint /><b /><b /><b className="on" /></span>
      <span className="gl-tt-rate"><Line w="55%" faint /><b className="on" /><b /><b /></span>
    </span>
  ),
  'tt-loop': () => (
    <span className="gl-reveal">
      <Chip on>Step back +</Chip>
    </span>
  ),
  dictcut: () => (
    <span className="gl-dcut">
      <b>re·luc·tant</b> <i>adj.</i>
      <Line w="80%" faint />
      <Line w="60%" faint />
    </span>
  ),
  subst: () => (
    <span className="gl-kara">
      I want to go to{' '}
      <span className="subs" style={{ fontSize: 11 }}>
        <span className="subs-o">Lisbon</span>
        <span className="subs-o">Istanbul</span>
        <span className="subs-o">Hong Kong</span>
      </span>{' '}
      this summer.
    </span>
  ),
  linkcard: () => (
    <span className="gl-link">
      <i>▶</i>
      <span className="gl-col">
        <Line w="70%" />
        <Line w="40%" faint />
      </span>
    </span>
  ),
  image: () => <span className="gl-picture"><span className="gl-photo wide" /><small>A street market</small></span>,
  collab: () => (
    <span className="gl-col">
      <span className="gl-collab">
        <i style={{ background: '#3d6fb6' }} />
        <i style={{ background: '#b8508f' }} />
        <i style={{ background: '#c7772f' }} />
      </span>
      <span className="gl-kara">
        We went <b>to the beach</b> and <s>swam</s> swam.
      </span>
    </span>
  ),
  dialogue: () => (
    <span className="gl-dlg">
      <span><b>A</b> Do you <i /> tennis?</span>
      <span><b>B</b> Yes, I do.</span>
    </span>
  ),
  panels: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: [10, 72, 134].map((x) => `<rect x="${x}" y="4" width="56" height="62" rx="6" fill="#fff" stroke="rgba(0,0,0,.14)"/><rect x="${x + 5}" y="9" width="22" height="10" rx="3" fill="#262420"/><rect x="${x + 8}" y="22" width="40" height="22" rx="3" fill="var(--gl-tint)"/><path d="M${x + 6} 52h40M${x + 6} 59h30" stroke="currentColor" stroke-width="2" opacity=".45"/>`).join('') }} />,
  'panels-bubbles': () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: [10, 72, 134].map((x) => `<rect x="${x}" y="4" width="56" height="62" rx="6" fill="#fff" stroke="rgba(0,0,0,.14)"/><rect x="${x + 8}" y="20" width="40" height="22" rx="3" fill="var(--gl-tint)"/><rect x="${x + 22}" y="8" width="30" height="12" rx="6" fill="#fff" stroke="currentColor" stroke-width="1.2"/><rect x="${x + 6}" y="49" width="16" height="8" rx="4" fill="var(--accent)"/><path d="M${x + 26} 56h24" stroke="currentColor" stroke-width="1.4"/>`).join('') }} />,
  cuecards: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true" dangerouslySetInnerHTML={{ __html: '<g transform="rotate(-5 60 36)"><rect x="18" y="8" width="84" height="56" rx="5" fill="#fffdf7" stroke="rgba(0,0,0,.12)"/><rect x="18" y="8" width="84" height="4" rx="2" fill="var(--accent)"/><rect x="26" y="19" width="26" height="6" rx="3" fill="var(--gl-tint)"/><path d="M26 33h56M30 41h40M30 48h46M30 55h34" stroke="currentColor" stroke-width="2.2" opacity=".45"/></g><g transform="rotate(4 140 36)"><rect x="98" y="8" width="84" height="56" rx="5" fill="#fffdf7" stroke="rgba(0,0,0,.12)"/><rect x="98" y="8" width="84" height="4" rx="2" fill="var(--accent)"/><rect x="106" y="19" width="26" height="6" rx="3" fill="var(--gl-tint)"/><path d="M106 33h60M110 41h44M110 48h38M110 55h48" stroke="currentColor" stroke-width="2.2" opacity=".45"/></g>' }} />,
  calendar: () => <CalendarPreview />,
  'calendar-q': () => <CalendarPreview blank />,
  'calendar-pair': () => <CalendarPairPreview />,
  clock: () => <ClockPreview ask />,
  'clock-show': () => <ClockPreview />,
  chart: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <path d="M18 8v52h170" fill="none" stroke="currentColor" />
    {[22,37,29,46].map((h,i) => <rect key={i} x={30+i*40} y={59-h} width="24" height={h} fill="var(--gl-tint)" stroke="currentColor" />)}
  </svg>,
  map: () => <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
    <rect x="12" y="4" width="176" height="61" rx="3" fill="var(--gl-tint)" stroke="currentColor" />
    <path d="M14 41l56-19 52 22 65-16M76 4l-6 18 13 42" fill="none" stroke="currentColor" strokeWidth="2" />
    <g fill="currentColor"><rect x="30" y="13" width="17" height="11" /><rect x="97" y="12" width="23" height="15" /><circle cx="151" cy="49" r="8" /></g>
  </svg>,
  timeline: () => (
    <svg className="gl-tl" viewBox="0 0 200 70" aria-hidden="true">
      <line x1="8" y1="40" x2="192" y2="40" stroke="currentColor" strokeWidth="2" />
      <path d="M186 35l7 5-7 5" fill="none" stroke="currentColor" strokeWidth="2" />
      <line x1="125" y1="30" x2="125" y2="50" stroke="currentColor" strokeWidth="2" />
      <path d="M52 34l10 12M62 34l-10 12" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
      <path d="M57 30Q91 2 125 30" fill="none" stroke="var(--accent)" strokeWidth="2" />
      <text x="125" y="64" textAnchor="middle" fontSize="9" fill="currentColor">NOW</text>
    </svg>
  ),
  upload: () => (
    <span className="gl-files">
      <span className="gl-file pdf"><b>PDF</b><small>my-poster.pdf</small></span>
      <span className="gl-file img"><span className="gl-photo" /><small>photo.jpg</small></span>
      <span className="gl-file add" aria-hidden="true">↑</span>
    </span>
  ),
  media: () => (
    <span className="gl-col">
      <span className="gl-media">
        <i />
        <span className="gl-media-track">
          <span />
        </span>
      </span>
      <span className="gl-kara">
        <b>She has never</b> been to Japan.
      </span>
    </span>
  ),
  table: () => (
    <span className="gl-table">
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={i < 3 ? 'h' : ''} />
      ))}
    </span>
  ),
  heading: () => (
    <span className="gl-col">
      <b className="gl-h">Reading</b>
      <Lines n={2} />
    </span>
  ),
  list: () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>•</b>
        <Line w="70%" />
      </span>
      <span className="gl-row-num">
        <b>•</b>
        <Line w="55%" />
      </span>
    </span>
  ),
  numbered: () => (
    <span className="gl-col">
      <span className="gl-row-num">
        <b>1.</b>
        <Line w="70%" />
      </span>
      <span className="gl-row-num">
        <b>2.</b>
        <Line w="55%" />
      </span>
    </span>
  ),
  quote: () => (
    <span className="gl-quote">
      <Lines n={2} />
    </span>
  ),
  pagebreak: () => (
    <span className="gl-col" aria-label="The next content starts on a new page">
      <Line w="55%" />
      <span style={{ borderTop: '1px dashed var(--accent)', paddingTop: 5, fontSize: 11, color: 'var(--accent)' }}>Next page</span>
      <Line w="70%" />
    </span>
  ),
  column: () => (
    <span className="gl-two">
      <Lines n={4} />
      <span className="gl-col">
        <Sent>
          1 <Gap w={30} />
        </Sent>
        <Sent>
          2 <Gap w={30} />
        </Sent>
      </span>
    </span>
  ),
  'b-aims': () => (
    <Box label="In this lesson you will" sym="→" tone="sky">
      <Lines n={2} />
    </Box>
  ),
  'b-useful': () => (
    <Box label="Useful language" sym="✎" tone="sage">
      <Lines n={2} />
    </Box>
  ),
  'b-dialogue': () => (
    <span className="gl-col">
      <span className="gl-bubble l">Have you ever been to Japan?</span>
      <span className="gl-bubble r">Yes, I have.</span>
    </span>
  ),
  'b-rule': () => (
    <Box label="Remember" sym="!" tone="sand">
      <Sent>have / has + past participle</Sent>
    </Box>
  ),
  'b-notice': () => (
    <Box label="Notice" sym="?" tone="grey">
      <Lines n={1} />
      <Chip on>Show the answer <Chevron /></Chip>
    </Box>
  ),
  'b-tip': () => (
    <Box label="Exam tip" sym="★" tone="sage">
      <Lines n={2} />
    </Box>
  ),
  'b-watch': () => (
    <Box label="Watch out" sym="≠" tone="rose">
      <Sent>
        <s>I have seen him yesterday.</s>
      </Sent>
    </Box>
  ),
  'b-wordbox': () => (
    <Box label="Word box" tone="grey">
      <Sent>journey · luggage · passport</Sent>
    </Box>
  ),
  'b-glossary': () => (
    <Box label="Glossary" tone="grey">
      <Sent>
        <b>reluctant</b> (adj.) not wanting to
      </Sent>
    </Box>
  ),
  'b-pron': () => (
    <Box label="Pronunciation" sym="♪" tone="sky">
      <Sent>
        <span className="gl-ipa">/ˈfəʊtəɡrɑːf/</span> <Speaker />
      </Sent>
    </Box>
  ),
  'b-discuss': () => (
    <Box label="Talk about it" sym="✎" tone="sand">
      <Lines n={2} />
    </Box>
  ),
  'b-didyouknow': () => (
    <Box label="Did you know?" sym="i" tone="sky">
      <Lines n={2} />
    </Box>
  ),
  'b-note': () => (
    <span className="gl-sticky y big">
      milk
      <br />
      eggs
    </span>
  ),
  'b-cando': () => (
    <span className="gl-col">
      <Radio on>I can talk about experiences</Radio>
      <Radio>I can use ever and never</Radio>
    </span>
  ),
  drawboard: () => (
    <span className="gl-board">
      <svg viewBox="0 0 120 50" width="120" height="50" aria-hidden="true">
        <path d="M8 40 C 30 5, 50 45, 70 15 S 100 30, 112 12" fill="none" stroke="#b5683b" strokeWidth="3" strokeLinecap="round" />
        <rect x="80" y="28" width="28" height="16" rx="3" fill="none" stroke="#777" strokeWidth="2" />
      </svg>
    </span>
  ),
  grammarlink: () => (
    <span className="gl-link">
      <i>§</i>
      <span className="gl-col">
        <Sent>Present perfect</Sent>
        <span className="gl-hint">Grammar bank →</span>
      </span>
    </span>
  ),
  vocablink: () => (
    <span className="gl-link">
      <i>Aa</i>
      <span className="gl-col">
        <Sent>Travel words</Sent>
        <span className="gl-hint">Vocabulary bank →</span>
      </span>
    </span>
  ),
};

Object.assign(PREVIEW, pairPreviews({ Box, Sent, Chip }));
Object.assign(ABOUT, PAIR_ABOUT);

// Every insertable element has an illustrative preview, including document-only
// commands. These are schematic native UI previews, not decorative stock images.
Object.assign(PREVIEW, {
 'classroom-game':()=> <Box label="Classroom game" tone="sky"><Sent><Chip on>Team A · 120</Chip><Chip>Team B · 100</Chip></Sent><Sent>Choose your next challenge →</Sent></Box>,
 game:()=> <span className="gl-game"><b>Where do you borrow a book?</b><span className="gl-game-cards"><i style={{['--c' as string]:'#c8643c'}}><u>A</u>bakery</i><i className="on" style={{['--c' as string]:'#1f8a80'}}><u>B</u>library</i><i style={{['--c' as string]:'#c99a1e'}}><u>C</u>bank</i><i style={{['--c' as string]:'#7a4f9a'}}><u>D</u>garage</i></span></span>,
 h1:()=> <span className="gl-sample-heading" style={{fontSize:25}}>A new chapter</span>,
 h2:()=> <span className="gl-sample-heading" style={{fontSize:21}}>The big question</span>,
 h3:()=> <span className="gl-sample-heading" style={{fontSize:17}}>Look more closely</span>,
 text:()=> <span className="gl-col"><Sent>Every story begins with</Sent><Sent>something worth sharing.</Sent><Line w="65%" faint/></span>,
 checklist:()=> <span className="gl-col"><Sent>☑ Choose a topic</Sent><Sent>☐ Compare your ideas</Sent><Sent>☐ Make a decision</Sent></span>,
 divider:()=> <span className="gl-col"><Line w="75%" faint/><span style={{width:170,borderTop:'2px solid var(--accent)',margin:'12px 0'}}/><Line w="55%" faint/></span>,
 cite:()=> <span className="gl-col"><Sent>Language grows through use.</Sent><Chip pen>(Ellis, 2003, p. 42)</Chip></span>,
 reflist:()=> <Box label="References" tone="grey"><Sent>Ellis, R. (2003). <i>Task-based</i></Sent><Sent><i>language learning and teaching.</i></Sent><Line w="80%" faint/></Box>,
 subtask:()=> <span className="gl-col"><Sent><b>a</b> Read and compare.</Sent><Line w="80%" faint/><Sent><b>b</b> Share your opinion.</Sent><Line w="65%" faint/></span>,
 'inline-video':()=> <span className="gl-video-preview"><span>▶</span><small>0:32 ━━━━━━ 1:45</small></span>,
 pdf:()=> <Box label="PDF worksheet" tone="grey"><Sent><b>1</b> Read and choose.</Sent><Line w="80%" faint/><Sent><b>2</b> Tell your partner.</Sent></Box>,
 speaking:()=> <span className="gl-col"><Chip>What would you choose?</Chip><Sent>◖ ▂ ▅ ▇ ▃ ▆ ▂ ◗</Sent><Chip pen>Start speaking · 2:00</Chip></span>,
 phonchart:()=> <Grid cols={5} cells={['iː','ɪ','ʊ','uː','e','ə','ɜː','ɔː','æ','ʌ','ɑː','ɒ','p','b','t']} />,
 phoncard:()=> <Box label="Sound card" tone="sky"><Sent><b>/ʃ/</b> ship · shop · wish</Sent><Speaker/></Box>,
 phonhow:()=> <Box label="Make the sound" tone="sky"><Sent>/θ/ · thin</Sent><Sent>Tongue between your teeth.</Sent><Speaker/></Box>,
 'tt-org':()=> <Box label="Your organisation’s form"><Sent>Focus <Gap w={95}/></Sent><Sent>Evidence <Gap w={75}/></Sent><Sent>Next step <Gap w={72}/></Sent></Box>,
 'tt-rehearsal':()=> <Box label="Rehearse → notice → retry"><Sent>Teaching move <Gap w={70}/></Sent><Sent>Peer evidence <Gap w={75}/></Sent></Box>,
 'tt-exam':()=> <Box label="Exam strategy"><Sent>Task demand → approach</Sent><Sent>Time: 8 min · Evidence: ___</Sent></Box>,
 'tt-reflection':()=> <Box label="Reflect and investigate"><Sent>I noticed… <Gap w={85}/></Sent><Sent>Next time… <Gap w={75}/></Sent></Box>,
 corpus:()=> <span className="gl-col">{['we need to','would love to','are going to'].map(t=><Sent key={t}>{t} <Chip on>make</Chip> a change</Sent>)}</span>,
 discourse:()=> <Box label="Conversation analysis"><Sent>A: So, what do you think?</Sent><Sent>B: Well… [pause] maybe.</Sent></Box>,
 'language-awareness':()=> <Box label="Notice the language"><Sent>She <Chip on>has been</Chip> waiting.</Sent><Sent>Meaning · form · use</Sent></Box>,
 pragmatics:()=> <Box label="Context changes meaning"><Sent>“Could you open the window?”</Sent><Sent>Request · relationship · tone</Sent></Box>,
 'learner-development':()=> <Box label="Evidence over time"><Sent>First attempt → revision</Sent><Sent>What changed? <Gap w={60}/></Sent></Box>,
 research:()=> <Box label="A classroom inquiry"><Sent>Question → evidence → insight</Sent><Line w="85%" faint/></Box>,
});
for(const form of STUDIO_FORMS)PREVIEW['studio-'+form.kind]=()=> <Box label={form.name} tone="grey">{form.fields.slice(0,2).map(([key,label])=><Sent key={key}>{label}<Gap w={45}/></Sent>)}</Box>;
export const hasGalleryPreview = (key:string)=>typeof PREVIEW[key]==='function';

const Star = ({ on }: { on?: boolean }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);

function questionPosition(anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect();
  const width = Math.min(500, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left - 10, window.innerWidth - width - 12));
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - 12;
  const showAbove = below < 300 && above > below;
  const height = Math.min(640, Math.max(180, showAbove ? above - 6 : below - 6));
  return { position: 'fixed' as const, left, top: showAbove ? Math.max(12, rect.top - height - 6) : rect.bottom + 6, width, maxHeight: height };
}

// Anchored to the Questions toolbar button: a compact dropdown, using the exact previews
// from the full Add to the task gallery. The full gallery remains available from + Add.
export function QuestionDropdown({ anchor, commands, onPick, onClose }: { anchor: HTMLElement; commands: GalleryCmd[]; onPick: (key: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState(() => questionPosition(anchor));
  const byKey = useMemo(() => Object.fromEntries(commands.map(c => [c.key, c])), [commands]);
  useEffect(() => {
    const place = () => setPosition(questionPosition(anchor));
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!anchor.contains(target) && !(target instanceof Element && target.closest('.question-pop'))) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); anchor.focus(); }
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [anchor, onClose]);
  const q = query.trim().toLowerCase();
  const sections = QUESTION_SECTIONS.map(section => ({ ...section, items: section.keys.map(key => byKey[key]).filter(Boolean).filter(item => !q || `${item.label} ${item.hint} ${ABOUT[item.key] ?? ''}`.toLowerCase().includes(q)) })).filter(section => section.items.length);
  return createPortal(
    <div className="question-pop" role="dialog" aria-label="Add a question" style={position}>
      <div className="question-pop-head">
        <strong>Questions</strong>
        <button type="button" className="icon-btn" aria-label="Close questions" onClick={onClose}>×</button>
      </div>
      <input aria-label="Search questions" value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a question…" autoFocus />
      <div className="question-pop-list">
        {!sections.length && <p className="hint">No questions match.</p>}
        {sections.map(section => <section key={section.title}>
          <h3>{section.title}</h3>
          <div className="question-pop-grid">
          {section.items.map(item => <button type="button" key={item.key} className="question-pop-item" onClick={() => onPick(item.key)}>
            <span className="gallery-pic" data-preview={item.key} aria-hidden="true">{PREVIEW[item.key]?.() ?? <Box label={item.label}><Sent>{item.hint}</Sent></Box>}</span>
            <span className="question-pop-copy"><strong>{item.label}</strong><small>{item.hint}</small></span>
          </button>)}
          </div>
        </section>)}
      </div>
    </div>, document.body,
  );
}

export function InsertGallery({ commands, onPick, onClose, onQuestions, sections: secs = SECTIONS, title = 'Add to the task' }: { commands: GalleryCmd[]; onPick: (key: string) => void; onClose: () => void; onQuestions?: () => void; sections?: Section[]; title?: string }) {
  const [q, setQ] = useState('');
  const byKey = useMemo(() => Object.fromEntries(commands.map((c) => [c.key, c])), [commands]);
  const [favs, setFavs] = useState<string[]>(() => favAdds());
  useEffect(() => onFavs(setFavs), []);
  // Favourites first, when there are any.
  const [section, setSection] = useState(() => (favAdds().some((k) => byKey[k]) ? -1 : 0));
  const query = q.trim().toLowerCase();
  const favSec: Section = { title: 'Favourites', blurb: 'The elements you starred. Star any element to keep it here.', keys: favs };
  const sections = [favSec, ...secs].map((s) => ({ ...s, items: s.keys.map((k) => byKey[k]).filter(Boolean).map(c => c.key === 'activity-ranking' ? { ...c, label: 'Order and rank' } : c).filter((c) => !query || `${c.label} ${c.hint} ${ABOUT[c.key] ?? ''}`.toLowerCase().includes(query)) })).filter((s) => s.items.length);
  // Some editors expose only a subset of the gallery. If the first group has no
  // available commands, open the first populated group instead of an empty panel.
  const selectedTitle = section === -1 ? 'Favourites' : secs[section]?.title;
  const activeTitle = section === -1 || sections.some((s) => s.title === selectedTitle)
    ? selectedTitle
    : sections.find((s) => s.title !== 'Favourites')?.title;
  const shown = query ? sections.filter((s) => s.title !== 'Favourites') : sections.filter((s) => s.title === activeTitle);
  const closeOrSwitch = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (onQuestions) {
      // A click on the Questions toolbar button lands on the gallery scrim.
      // Look through the scrim so that this one click opens the intended menu.
      e.currentTarget.style.pointerEvents = 'none';
      const underneath = document.elementFromPoint(e.clientX, e.clientY);
      e.currentTarget.style.pointerEvents = '';
      if (underneath?.closest('button[aria-label="Questions"]')) {
        onQuestions();
        return;
      }
    }
    onClose();
  };
  return (
    <Window
      title={title} label={title} kicker="Add" size="xl" steady className="gallery" onClose={onClose} onOutsideClick={closeOrSwitch}
      head={<div className="gallery-head">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, for example “match” or “listen”" aria-label="Search" autoFocus />
        {onQuestions && <button type="button" className="btn small-btn" onClick={onQuestions}>Questions</button>}
      </div>}>
        <div className="gallery-body">
          {query ? (
            <nav className="gallery-nav" aria-label="Matches by group">
              <span className="hint gallery-found">{shown.reduce((n, sec) => n + sec.items.length, 0) || 'No'} {shown.reduce((n, sec) => n + sec.items.length, 0) === 1 ? 'match' : 'matches'}</span>
              {shown.map((sec) => (
                <button key={sec.title} type="button" onClick={() => document.getElementById('gallery-sec-' + sec.title.replace(/\W+/g, '-'))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  {sec.title}
                  <span className="hint">{sec.items.length}</span>
                </button>
              ))}
              <button type="button" className="gallery-clear" onClick={() => setQ('')}>
                Clear the search
              </button>
            </nav>
          ) : (
            <nav className="gallery-nav" aria-label="Groups">
              <button type="button" className={'gallery-fav-nav' + (activeTitle === 'Favourites' ? ' on' : '')} onClick={() => setSection(-1)}>
                <Star on />
                Favourites
                <span className="hint">{favs.filter((k) => byKey[k]).length}</span>
              </button>
              {secs.map((s, i) => !s.keys.some((k) => byKey[k]) ? null : (
                <button key={s.title} type="button" className={activeTitle === s.title ? 'on' : ''} onClick={() => setSection(i)}>
                  {s.title}
                  <span className="hint">{s.keys.filter((k) => byKey[k]).length}</span>
                </button>
              ))}
              <span className="hint gallery-tip">Tip: type / in the text for the quick menu.</span>
            </nav>
          )}
          <div className="gallery-main">
            {!shown.length && (section === -1 && !query ? <p className="hint gallery-nofav">Star the elements you use most, with the star on each card, and they appear here and first in the / menu.</p> : <p className="hint">Nothing matches “{q.trim()}”. Try another word, such as “gap”, “picture” or “speak”.</p>)}
            {shown.map((s) => (
              <section key={s.title} className="gallery-sec" id={'gallery-sec-' + s.title.replace(/\W+/g, '-')}>
                <h3>{s.title}</h3>
                <p className="hint">{s.blurb}</p>
                <div className="gallery-grid">
                  {s.items.map((c) => (
                    <span key={c.key} className="gallery-cell">
                      <button type="button" className="gallery-card" onClick={() => onPick(c.key)} title="Add this">
                        <span className="gallery-pic" data-preview={c.key} aria-hidden="true">
                          {PREVIEW[c.key]?.() ?? <Box label={c.label}><Sent>{c.hint}</Sent></Box>}
                        </span>
                        <span className="gallery-title">{c.label}</span>
                        <span className="gallery-about">{ABOUT[c.key] ?? c.hint}</span>
                      </button>
                      <button type="button" className={'gallery-star' + (favs.includes(c.key) ? ' on' : '')} aria-pressed={favs.includes(c.key)} aria-label={favs.includes(c.key) ? `Remove ${c.label} from favourites` : `Add ${c.label} to favourites`} title={favs.includes(c.key) ? 'In your favourites' : 'Add to favourites'} onClick={() => toggleFav(c.key)}>
                        <Star on={favs.includes(c.key)} />
                      </button>
                    </span>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
    </Window>
  );
}
