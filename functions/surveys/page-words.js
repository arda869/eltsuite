// The words a survey's page has of its own, in English. The other languages are in src/surveys/words, one file each, with the
// same keys, so somebody who speaks one can put it right without looking at any code.
//
// {n}, {a} and {b} are numbers. {who} and {Who} are the person who made the survey: other languages say “the person who made
// this survey” in full, because a name changes its form in many of them. “one|many” is for a language that needs both.
// The lines about names are a promise (core.js, results.js). A translation has to promise exactly the same, no more and no less.
export const PAGE_EN = {
  start: 'Start', goOn: 'Go on with the survey', changeMine: 'Change my answers', next: 'Next', back: 'Back', send: 'Send', sending: 'Sending…',
  needed: 'You must answer this.', mustAnswer: 'You must answer this question.', chooseOne: 'Choose at least one answer.', everyRow: 'Choose an answer in every row.', pressAll: 'Press all of them.',
  writeNumber: 'Write a number, for example 3.', fromTo: 'Write a number from {a} to {b}.', orMore: 'Write {a} or more.', orLess: 'Write {b} or less.', chooseDay: 'Choose a day.', check: 'Check this answer.',
  many: 'You can choose more than one.', other: 'Other…', otherBox: 'Your other answer', writeHere: 'Write it here', write: 'Write your answer', noName: 'Don’t write your name.',
  rankHow: 'Press your first choice. Then press your second, and so on.', rankAgain: 'Start the order again', place: 'number {n}', picture: 'Picture {n}',
  yes: 'Yes', no: 'No', face1: 'Very unhappy', face2: 'Unhappy', face3: 'OK', face4: 'Happy', face5: 'Very happy', thumb1: 'Not good', thumb2: 'Not sure', thumb3: 'Good',
  anon: 'Your answers are anonymous.', anonWho: '{Who} can’t see who wrote them.', how: 'How this works',
  how1: 'Nobody sees any answers until the survey closes. Then {who} sees all the answers together, without names.',
  how2: 'If fewer than five people answer, nobody sees the answers.',
  how3: '{Who} reads what you write word for word. Don’t write your name, or anything that shows who you are.',
  how4: 'If everybody chooses the same answer, {who} knows that you chose it too.',
  named: '{Who} can see your name and your answers.',
  aiSort: 'AI may help to sort what people write. Names are taken out first.', aiSay: 'AI may translate what people write. Names are taken out first.', aiBoth: 'AI may translate and sort what people write. Names are taken out first.',
  yourName: 'Your name', nameFirst: 'Write your name first.', already: 'You’ve answered this survey. You can change your answers until it closes.',
  onDevice: 'The answers you haven’t sent are on this device only.', onDeviceDays: 'The answers you haven’t sent are on this device only, for {n} days. If other people use this device, press Start again when you finish.', notKept: 'You haven’t sent your answers yet. They go if you close this page.',
  again: 'Start again', againAsk: 'Delete the answers you haven’t sent, and start again?', del: 'Delete them', keep: 'Keep them', notNow: 'Not now',
  questions: '1 question|{n} questions', upTo: 'Up to {n} questions', minutes: 'about 1 minute|about {n} minutes', howFar: 'How far you are', of: '{a} of {b}', language: 'Language',
  answerOne: 'Answer at least one question. Then press Send.', failed: 'We couldn’t send your answers. Check your connection and try again. Your answers are still here.',
  changed: 'This survey has changed since you opened it. Reload the page before you send your answers.', shutNow: 'This survey is closed, so we couldn’t send your answers.', busy: 'Too many people are answering on this connection. Wait a few minutes, then try again.',
  thanks: 'Thank you', score: 'Your score: {n}', sentAnon: 'Your answers are sent. {Who} can’t see who wrote them, so you can’t change them now.', sentNamed: '{Who} has your answers.', canChange: 'You can change them until the survey closes.', closePage: 'You can close this page now.', done: 'Done', toLesson: 'Back to the lesson', toClass: 'Back to the class',
  passwords: 'Never give passwords in a survey.', madeWith: 'Made with ELT Suite.', privacy: 'Privacy', report: 'Report this survey',
  closed: 'This survey is closed', closedText: 'It isn’t taking answers now. Thank you for coming.', answered: 'You’ve answered this survey', answeredText: 'Thank you. There’s nothing more to do.', paused: 'This survey is closed for now', pausedText: 'You can answer it when your teacher opens it again.',
};
export const PAGE_KEYS = Object.keys(PAGE_EN);
/** Lines that are a promise or for safety: they stay in English underneath where nobody has checked our words. */
export const KEPT_ENGLISH = ['anon', 'anonWho', 'how1', 'how2', 'how3', 'how4', 'named', 'aiSort', 'aiSay', 'aiBoth', 'sentAnon', 'passwords', 'report', 'privacy'];
const MAKER = { who: 'the person who made this survey', Who: 'The person who made this survey' };
/** The English line somebody translates: with the maker in words, and only for many. */
export const pageLine = key => PAGE_EN[key].split('|').at(-1).replace(/\{(who|Who)\}/g, (_, w) => MAKER[w]);
/** A line with its numbers and its maker in it. */
export const fill = (line, more = {}) => { const l = line.split('|'), t = l.length > 1 && more.n === 1 ? l[0] : l.at(-1); return t.replace(/\{(\w+)\}/g, (all, k) => (more[k] !== undefined ? String(more[k]) : MAKER[k] ?? all)); };
/** The numbers in a line, which a translation has to keep. */
export const marksOf = line => [...new Set([...line.split('|').at(-1).matchAll(/\{(n|a|b)\}/g)].map(m => m[1]))].sort().join();
