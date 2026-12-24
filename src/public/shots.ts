// The Tour's screenshots: the real app, captured by test/public-shots.mjs from one B1 adult lesson,
// "Expressing opinions". Each has its alt text here, in the voice of the site. The home page has its own
// pictures, in homeShots.ts.
export type Shot = { src: string; alt: string };

const shot = (name: string, alt: string): Shot => ({ src: `/shots/${name}.webp`, alt });
export const SHOTS = {
  t2: shot('t2', 'A board game in the lesson editor, with twelve opinion questions on its squares, such as “Should children have a mobile phone?”.'),
  t5: shot('t5', 'The Recording editor with two speakers, Flo and Dan, each on their own track, and the script lines underneath.'),
  d1After: shot('d1-after', 'The Resource Hub after searching for “opinions”: one match, “Expressing opinions”, B1.'),
  d3Screen: shot('d3-screen', 'Teaching “Expressing opinions” live: the task on screen, and each learner’s answers so far on the right.'),
  d4After: shot('d4-after', 'The same page filled in after a B1 opinions lesson: two people did most of the talking, so next time there’s a minute to plan with a partner first.'),
  r1: shot('r1', 'The B1 Adults class, with eight learners and the “Expressing opinions” lesson.'),
  r7: shot('r7', 'Calendar: a week with five lessons and a meeting, and a video room for each class.'),
  r8: shot('r8', 'One learner’s report: Maya Patel handed in “Expressing opinions” and scored 100%.'),
} as const;
