import type { SurveyArt, SurveyForm, SurveyQ, SurveyRule } from '../../functions/surveys/model.js';
import { cleanSurvey } from '../../functions/surveys/model.js';

// Ready-made surveys: our own words, ready to send as they are, and every part of them can be changed.

export type ReadySurvey = { id: string; name: string; /** What it is for, on its card. */ about: string; group: string; colour: string; /** Its picture, in the looks that have one. */ art: SurveyArt; form: () => SurveyForm };

type Q = Partial<SurveyQ> & { type: SurveyQ['type']; prompt: string };
const AGREE = ['Disagree', 'Partly agree', 'Agree'], OFTEN = ['Never', 'Sometimes', 'Often', 'Always'];
const make = (intro: string, end: [string, string], sections: { title?: string; text?: string; qs: Q[] }[], more: Partial<SurveyForm> = {}) => (): SurveyForm => cleanSurvey({ intro, end: { title: end[0], text: end[1] }, layout: 'one', ...more, sections: sections.map((s, i) => ({ id: `part${i + 1}`, title: s.title ?? '', text: s.text ?? '', questions: s.qs.map((q, k) => ({ id: `p${i + 1}q${k + 1}`, ...q })) })) });
const when = (q: string, is: SurveyRule['is'], a?: number | 'other') => ({ any: false, rules: [{ q, is, ...(a === undefined ? {} : { a }) }] });
const five = (prompt: string, low: string, high: string, more: Partial<SurveyQ> = {}): Q => ({ type: 'scale', prompt, max: 5, low, high, ...more });

export const READY_SURVEYS: ReadySurvey[] = [
  {
    id: 'needs', name: 'What do you need?', about: 'Why they learn, and what helps', group: 'Learners', colour: 'teal', art: 'signpost',
    form: make('Your answers help your teacher plan the course for you. There are no right or wrong answers.', ['Thank you', 'Your teacher will use your answers to plan the lessons.'], [
      { title: 'You and English', qs: [
        { type: 'single', prompt: 'Why are you learning English?', needed: true, other: true, options: ['For work', 'For study or an exam', 'To travel', 'To talk to friends or family', 'Because I enjoy it'] },
        { type: 'short', prompt: 'Which exam?', showIf: when('p1q1', 'is', 1) },
        { type: 'short', prompt: 'When is your exam?', help: 'If you don’t have a date, leave this empty.', showIf: when('p1q1', 'is', 1) },
        { type: 'multi', prompt: 'Where do you use English now?', other: true, options: ['At work', 'At school or university', 'Online or in games', 'On holiday', 'Only in class'] },
      ] },
      { title: 'Your lessons', qs: [
        { type: 'grid', prompt: 'How easy are these for you?', rows: ['Speaking', 'Listening', 'Reading', 'Writing', 'Grammar', 'New words'], options: ['Very hard', 'Hard', 'OK', 'Easy'] },
        { type: 'rank', prompt: 'What do you want to do most in class?', options: ['Talk in pairs and groups', 'Learn new words', 'Practise grammar', 'Listen to real English', 'Write and get feedback'] },
        { type: 'number', prompt: 'How many hours can you study at home each week?', least: 0, most: 40, unit: 'hours' },
        { type: 'text', prompt: 'Is there anything else your teacher should know?' },
      ] },
    ]),
  },
  {
    id: 'end', name: 'End of course', about: 'What worked and what to change', group: 'Learners', colour: 'flame', art: 'mountain',
    form: make('The course is nearly over. Tell us what was good and what we can do better.', ['Thank you', 'Your answers help us plan the next course. Good luck with your English.'], [
      { title: 'The course', qs: [
        five('How useful was this course for you?', 'Not useful', 'Very useful', { needed: true }),
        { type: 'grid', prompt: 'What do you think about these?', rows: ['The lessons were clear', 'I wanted more time to speak', 'The work I did at home helped me', 'I felt comfortable in class'], options: AGREE },
        { type: 'single', prompt: 'How was the speed of the lessons?', options: ['Too slow', 'Just right', 'Too fast'] },
      ] },
      { title: 'You', qs: [
        { type: 'multi', prompt: 'What are you better at now?', options: ['Speaking', 'Listening', 'Reading', 'Writing', 'Grammar', 'New words', 'Nothing yet'] },
        { type: 'text', prompt: 'What was the best part of the course?' },
        { type: 'text', prompt: 'What should we change?' },
        { type: 'nps', prompt: 'How likely are you to tell a friend to take this course?', low: 'Not likely', high: 'Very likely' },
        { type: 'yesno', prompt: 'Would you like to study with us again?' },
        { type: 'short', prompt: 'What would you like to study next?', showIf: when('p2q5', 'is', 0) },
      ] },
    ], { anonymous: true }),
  },
  {
    id: 'lesson', name: 'After a lesson', about: 'Four quick questions, in one minute', group: 'Learners', colour: 'ochre', art: 'boat',
    form: make('A few quick questions about today’s lesson.', ['Thank you', 'See you in the next lesson.'], [
      { qs: [
        { type: 'emoji', prompt: 'How do you feel after today’s lesson?', needed: true },
        five('How much did you understand?', 'Very little', 'Everything'),
        { type: 'text', prompt: 'What was difficult?', showIf: when('p1q2', 'under', 4) },
        { type: 'short', prompt: 'Write one new word or phrase you want to remember.' },
      ] },
    ], { layout: 'all' }),
  },
  {
    id: 'parents', name: 'For parents', about: 'How things are at home', group: 'Families and colleagues', colour: 'slate', art: 'houses',
    form: make('We would like to hear how your child is getting on with English.', ['Thank you', 'Your answers help us help your child.'], [
      { title: 'Your child', qs: [
        five('How happy is your child to come to English lessons?', 'Not happy', 'Very happy', { needed: true }),
        { type: 'grid', prompt: 'How often does your child do these at home?', rows: ['Talk about the lessons', 'Practise English on their own', 'Read, watch or play in English'], options: OFTEN },
      ] },
      { title: 'You and us', qs: [
        { type: 'single', prompt: 'How much do we tell you about your child’s progress?', options: ['Not enough', 'About right', 'Too much'] },
        { type: 'multi', prompt: 'How would you like to hear from us?', options: ['A message', 'An email', 'A phone call', 'A meeting'] },
        { type: 'yesno', prompt: 'Would you like to talk to the teacher?' },
        { type: 'text', prompt: 'What would you like to talk about?', showIf: when('p2q3', 'is', 0) },
        { type: 'text', prompt: 'Is there anything we could do better?' },
      ] },
    ]),
  },
  {
    id: 'observation', name: 'After an observation', about: 'A lesson a colleague watched', group: 'Families and colleagues', colour: 'teal', art: 'birds',
    form: make('Notes on a lesson you watched. Write what you saw, and what helped the learners.', ['Thank you', 'Talk it through together while the lesson is still fresh.'], [
      { title: 'The lesson', qs: [
        { type: 'date', prompt: 'When was the lesson?' },
        { type: 'short', prompt: 'What was the lesson about?', needed: true },
        { type: 'grid', prompt: 'What did you see?', rows: ['The aim of the lesson was clear', 'Instructions were short and checked', 'Learners spoke more than the teacher', 'Everyone took part', 'Mistakes were used to help people learn'], options: ['Not yet', 'In part', 'Yes', 'I didn’t see this'] },
      ] },
      { title: 'To talk about', qs: [
        { type: 'text', prompt: 'What worked well, and how could you tell?', needed: true },
        { type: 'text', prompt: 'One thing to try in the next lesson' },
        { type: 'text', prompt: 'What will you take into your own lessons?' },
      ] },
    ], { layout: 'section' }),
  },
  {
    id: 'workshop', name: 'Workshop feedback', about: 'After a training session for teachers', group: 'Families and colleagues', colour: 'clay', art: 'tools',
    form: make('Thank you for coming. Your answers help us plan the next workshop.', ['Thank you', 'We hope to see you at the next one.'], [
      { qs: [
        five('How useful was this workshop for your teaching?', 'Not useful', 'Very useful', { needed: true }),
        { type: 'multi', prompt: 'What was most useful?', other: true, options: ['The ideas for class', 'Trying the activities ourselves', 'Talking to other teachers', 'The materials to take away'] },
        { type: 'single', prompt: 'How was the length?', options: ['Too short', 'Just right', 'Too long'] },
        { type: 'yesno', prompt: 'Will you try something from today in your next lessons?' },
        { type: 'text', prompt: 'What will you try first?', showIf: when('p1q4', 'is', 0) },
        { type: 'text', prompt: 'What got in the way?', help: 'For example: the level, the class size or the time you have.', showIf: when('p1q4', 'is', 1) },
        { type: 'nps', prompt: 'How likely are you to tell a colleague to come?', low: 'Not likely', high: 'Very likely' },
      ] },
    ]),
  },
];
