// The public pages' screenshots: the real app, captured by test/public-shots.mjs from one B1 adult
// lesson, "Expressing opinions". Each has its alt text here, in the voice of the site.
export type Shot = { src: string; alt: string };

const shot = (name: string, alt: string): Shot => ({ src: `/shots/${name}.webp`, alt });

export const SHOTS = {
  h1Laptop: shot('h1-laptop', 'The lesson editor with a B1 lesson, “Expressing opinions”, open on its first task: six phrases for giving an opinion, each with a gap.'),
  h1Phone: shot('h1-phone', 'The same task on a learner’s phone, with two of the gaps filled in.'),
  h1Paper: shot('h1-paper', 'The same task as a printed A4 worksheet page, with the class name and lesson title in the header.'),
  t1: shot('t1', 'A Collab document with the sentence “In my opinion, it’s a good idea.” marked up: stress dots over PIN, GOOD and DE, a schwa over both weak syllables of “opinion” and over “a”, a short pause at the comma, linking after “it’s” and “good”, and the IPA for “opinion” and “idea”.'),
  t2: shot('t2', 'A board game in the lesson editor, with twelve opinion questions on its squares, such as “Should children have a mobile phone?”.'),
  t3: shot('t3', 'Learner A’s and Learner B’s pages side by side. Each table has gaps where the other learner has the answer.'),
  t4: shot('t4', 'Paper view: the A4 worksheet page on the left and the task’s editor on the right.'),
  t5: shot('t5', 'The Recording editor with two speakers, Flo and Dan, each on their own track, and the script lines underneath.'),
  t6: shot('t6', 'The lesson assistant with the request “Adapt for my A2 class. Add a pre-teach vocabulary stage.” and its proposed changes, ready to preview before anything changes.'),
  // D1–D5, One connected teaching day: the same lesson, each step before and after.
  d1Before: shot('d1-before', 'The Resource Hub, with activities picked for a B1 class and the newest ones.'),
  d1After: shot('d1-after', 'The Resource Hub after searching for “opinions”: one match, “Expressing opinions”, B1.'),
  d2Before: shot('d2-before', 'The first task of “Expressing opinions” in the lesson editor, as written for B1.'),
  d2After: shot('d2-after', 'The lesson assistant’s simpler version of the same task, ready to preview before anything changes.'),
  d3Screen: shot('d3-screen', 'Teaching “Expressing opinions” live: the task on screen, and who has handed in on the right.'),
  d3Paper: shot('d3-paper', 'The same task as a printed A4 worksheet page.'),
  d4Before: shot('d4-before', 'Teacher’s Companion with a question typed in: the B1 class were quiet in the opinions board game. What could I try next time?'),
  d4After: shot('d4-after', 'Teacher’s Companion’s reply: it asks what the teacher noticed about the learners’ responses, and what else might explain it.'),
  d5Before: shot('d5-before', 'The B1 Adults class report before anyone has handed in “Expressing opinions”: every score is empty.'),
  d5After: shot('d5-after', 'The same report after the lesson, with each learner’s score, from 50% to 100%.'),
  // R1–R9, the Tour (others reuse the shots above).
  r1: shot('r1', 'The B1 Adults class, with its class code and the “Expressing opinions” lesson.'),
  r3: shot('r3', 'Designer, with templates for posters, flashcards, labelled pictures, bingo and role cards.'),
  r7: shot('r7', 'Rooms: people you can call, and a video room for each class.'),
  r8: shot('r8', 'One learner’s report: Maya Patel handed in “Expressing opinions” and scored 100%.'),
} as const;
