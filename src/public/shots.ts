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
} as const;
