// Our own emoji for lessons and the staffroom. They have no place in Unicode: each has a code of ours from
// functions/emoji/teaching.js, where its name and words are.
import { SKINS, P, S, PS, O, E, R, ball, pebble, turnAt, star, drop, marks, flip, move, put, lifted, edged, face, EYES, MOUTHS, flat, palm, flatLines } from '../kit.mjs';
import hands from './hands.mjs';
import objects from './objects.mjs';
import { both, ear } from './parts-hands.mjs';
import { EAR, again, bubble, bulb, eyes, hush, knot, lips, shoe, small, spy, tick, well } from './parts-teaching.mjs';

const sets = { ...hands, ...objects };
/** Another of our emoji, to use in one of these. */
const D = (code) => { const e = Object.entries(sets).find(([key]) => key.startsWith(code + ' '))[1]; return typeof e === 'string' ? e : e.draw(SKINS.honey); };

export default {
  // Teachers to learners
  'ee10 good try': put(31.5, 31.3, 0.98, 0, face({ eyes: 'happy', mouth: 'smile', cheek: true, shift: [-3, -5] }) + well(48, 46)),
  'ee11 nearly there': P('M2 60C14 54 24 24 38 19q5-2 9 3C54 32 58 50 62 60q0 1-1 1H3q-1 0-1-1z', 'green.d') + P('M2 58C14 52 24 22 38 17q5-2 9 3C54 30 58 48 62 58z', 'green') + S('M10 55q5-2.5 8-7M33 53h.1', 'green.l', 3) + S('M43 19V4', 'grey.d', 3) + PS('M44.5 4.5l13 4.5-13 4.5z', 'red', 2.5)
      + S('M21 38l5 5M15 36l-1 8M29 24l7-4', 'honey.d', 4.6) + pebble(21, 28, 12, 'honey', 'honey.d', 1.6) + eyes(23, 26, 4, 1.9) + S('M19.5 31q4 3.5 7.5-.5', 'ink', 2.2) + drop(8, 17, 7, 'blue', 20),
  'ee12 say it again': again(32, 32, 25, 'blue', 6) + put(31, 33, .56, 0, P(lips, 'red') + P('M10 31.5c8-5 15-3 22-1c7-2 14-4 22 1c-6 8-13 11-22 11s-16-3-22-11z', 'wine') + P('M14 30.5q9-3 18 .5q9-3.5 18-.5q-3 5-18 5t-18-5z', 'cream')),
  'ee13 louder, please': put(32, 30, 0.92, 0, lifted((c) => put(45, 31, .82, 24, flat(c)), SKINS.honey) + put(45, 31, .82, 24, flatLines('honey.d')) + put(30, 34, .8, 0, PS(EAR, 'honey.d', 5) + ear(SKINS.honey)) + marks('M12 24q-3 9 0 18M5 17q-5 16 0 32', 'orange', 4)),
  'ee14 think first': face({ eyes: EYES.wide(2.5, -3), mouth: 'soft', brows: 'up', shift: [-3, -3] }) + O(47, 47.5, 14.5, 'blue.d') + O(47, 46.5, 13.5, 'blue') + S('M42.5 41.5v10M51.5 41.5v10', 'cream', 5),
  'ee15 your turn': bubble(18, 3, 40, 24, 'blue', 'M27 24l-3 9 11-8z') + S('M28 12h20M28 19h12', 'cream', 3.6) + put(31, 44, .9, 0, D('1faf4')),
  'ee16 work in pairs': bubble(4, 4, 24, 16, 'blue', 'M13 17l1 8 6-7z') + bubble(36, 7, 24, 16, 'purple', 'M50 20l-1 8-7-7z') + S('M11 12h.1M16 12h.1M21 12h.1', 'cream', 3.6) + S('M42 15h12', 'cream', 3.2)
      + small(17, 45, 14.5, 'honey', 'honey.d', move(5, 0, EYES.oval() + MOUTHS.laugh())) + small(47, 46, 14.5, '#9d6843', '#7a4b2f', move(-5, 0, EYES.happy() + MOUTHS.smile())),
  // Learners to teachers
  'ee17 got it': put(28, 38, .8, 0, face({ eyes: 'happy', mouth: 'grin', cheek: true })) + bulb(46.5, 18.5),
  'ee18 i’m lost': put(32, 31.2, 0.97, 0, face({ eyes: S('M15.5 21c0-7 12-7.5 12 0c0 5-6 4-6 8.5M36.5 21c0-7 12-7.5 12 0c0 5-6 4-6 8.5', 'ink', 3.8) + O(21.5, 36, 2.3, 'ink') + O(42.5, 36, 2.3, 'ink') }) + S('M25 43q3.5-4 7 0t7 0', 'ink', 3.2)
      + PS('M10 50l14-3 16 4 14-3v12l-14 2-16-3-14 2z', 'green.d', 3) + PS('M10 49l14-3v11l-14 2z', 'green.l', 2.5) + PS('M24 46l16 4v11l-16-4z', 'blue.l', 2.5) + PS('M40 50l14-3v11l-14 3z', 'green.l', 2.5) + S('M45 53l5 4M50 53l-5 4', 'red', 2.6)),
  'ee19 still thinking': put(27, 37, .81, 0, face({ eyes: EYES.wide(3, -3), mouth: S('M26 43h12', 'ink', 3.8), brows: 'up' })) + O(51.5, 27, 2.8, 'purple.d') + bubble(31, 3, 31, 18, 'purple.d', 'M50 18h6l-3 3z') + S('M38.5 12h.1M46.5 12h.1M54.5 12h.1', 'cream', 5.6),
  'ee1a one more time': D('1f3a7') + again(32, 40, 9.5, 'blue', 4.5),
  'ee1b my hand is up': S('M52 44L50 27', 'teal', 9) + put(49, 15, .47, 6, lifted((c) => palm(c), SKINS.honey, 3)) + P('M6 61c0-9 8-14 20-14h22c6 0 8 5 8 14z', 'teal') + S('M52 48v-18', 'teal', 9.5) + put(26, 32, .75, 0, face({ eyes: 'big', mouth: 'laugh', brows: 'up', cheek: true })),
  'ee1c tongue-tied': put(32, 31.2, 0.97, 0, face({ eyes: EYES.squint(), cheek: 'red', shift: [0, -8] }) + P('M19 28h26q3 0 2.5 3c-1 7-7 10-15.5 10s-14.5-3-15.5-10q-.5-3 2.5-3z', 'wine') + knot),
  'ee1d finished': put(32.3, 31.2, 0.97, 0, face({ eyes: 'happy', mouth: 'smile', cheek: true, shift: [1, -6] }) + put(15, 50, .5, 0, D('270f')) + tick(48, 48, 11)),
  // Language
  'ee1e schwa': R(4, 4, 56, 56, 12, 'purple.d') + R(4, 4, 56, 52.5, 12, 'purple') + S('M19.5 19.5C22.5 15 27 12.5 32.5 12.5C41 12.5 46.5 19 46.5 29.5C46.5 41 41 47.5 32 47.5C23 47.5 18 41 17.5 31H46', 'cream', 7),
  'ee1f silent letter': S('M27 40L48 25M35 37L50 55', 'teal.d', 13) + move(0, 2, R(8, 4, 20, 56, 9, 'teal.d')) + S('M27 38L48 23M35 35L50 53', 'teal', 13) + R(8, 4, 20, 55, 9, 'teal') + eyes(18, 17, 4.7, 2.5) + E(18, 27, 3, 2.6, 'wine') + hush(20, 42),
  'ee20 word stress': put(32, 37, 1, 0, ball(10.5, 41, 7.5, 'blue', 'blue.d', 1.6) + ball(53.5, 41, 7.5, 'blue', 'blue.d', 1.6) + ball(32, 34, 13.8, 'red', 'red.d', 2.2) + eyes(32, 29.5, 5, 2.2) + E(32, 38.5, 4.6, 5, 'wine') + marks('M20 12l4 5M32 7v7M44 12l-4 5', 'orange', 4)),
  'ee21 gap': R(3, 12, 17, 41, 5, 'blue.d') + R(3, 12, 17, 38, 5, 'blue') + R(44, 12, 17, 41, 5, 'blue.d') + R(44, 12, 17, 38, 5, 'blue') + S('M25.5 21v-5.5h4M34.5 15.5h4v5.5M25.5 43v5.5h4M34.5 48.5h4v-5.5M25.5 29v6M38.5 29v6', 'orange', 4),
  'ee22 word order': [[3, 'red'], [23, 'honey'], [43, 'blue']].map(([x, c]) => R(x, 35, 18, 23, 4.5, c + '.d') + R(x, 35, 18, 20.5, 4.5, c) + S(`M${x + 6} 45h6`, c === 'honey' ? 'brown.d' : 'cream', 3.8)).join('') + S('M13 25C17 9 47 9 51 25', 'purple', 5) + PS('M6.5 21l5.5 8 7-6.5zM57.5 21l-5.5 8-7-6.5z', 'purple', 3),
  'ee23 false friends': PS('M8 40l-3 14 13-8z', 'orange.d', 3) + PS('M56 42l3 14-13-8z', 'blue.d', 3) + spy(18, 31, 'orange', 'orange.d', .8) + spy(46, 33, 'blue', 'blue.d', -.8),
  'ee24 irregular verb': put(31.2, 33.5, 0.97, 0, [[4, 6], [4, 34], [32, 34]].map(([x, y]) => R(x, y, 24, 25, 5.5, 'blue.d') + R(x, y, 24, 22.5, 5.5, 'blue')).join('') + turnAt(10, 45, 18, lifted((c) => star(45, 18, 17, c, { inner: .66, soft: .3 }), ['orange', 'orange.d'], 2) + eyes(45, 15.5, 4.3, 2.3) + S('M40.5 22q4.5 4.5 9 0', 'ink', 2.8))),
  // The staffroom
  'ee25 marking': [[8, 52], [5, 45], [9, 38], [6, 31], [8, 24]].map(([x, y]) => R(x, y, 40, 8.5, 2.5, 'grey') + R(x + 1.8, y + 1.5, 36.4, 4.8, 1.5, 'cream')).join('') + PS('M14 11h30l5 13h-40z', 'grey', 3) + PS('M15 12h28l4 10.5h-36z', 'cream', 1) + S('M22 17l4 3.5 8-7', 'red', 3.6) + put(49, 37, .72, 12, R(26, 4, 13, 44, 5, 'red') + R(34, 6, 5, 42, 2, 'red.d') + P('M26 48h13l-5 11q-1.5 2-3 0z', 'grey.d') + R(26, 40, 13, 5, 0, 'cream') + R(25, 2, 15, 9, 4, 'coal')),
  'ee26 photocopier jam': PS('M18 33l-6-8 8-6-7-7 8-6h21l8 6-7 7 8 6-6 8z', 'grey', 4) + PS('M18 33l-6-8 8-6-7-7 8-6h21l8 6-7 7 8 6-6 8z', 'cream', 1) + S('M22 18.5h20M15 25.5h34M16 12.5h32', 'grey', 2.6) + R(3, 31, 58, 29, 7, 'coal') + R(3, 31, 58, 26, 7, 'grey.d') + R(12, 35, 32, 5.5, 2.5, 'ink') + O(52, 38, 5, 'red') + R(12, 46, 40, 6, 3, 'grey'),
  'ee27 dry board pen': put(27, 33, 0.97, 0, turnAt(24, 32, 32, R(21, 2, 22, 11, 4, 'blue.d') + R(19, 10, 26, 35, 5, 'blue') + R(38, 11, 7, 34, 3, 'blue.d') + eyes(30, 24, 5, 2.5) + S('M25.5 35q4.5-5 9 0', 'ink', 3.2) + R(24, 45, 16, 6, 2, 'grey') + PS('M29 51h6v4l-6 3z', 'coal', 2)) + drop(48.5, 28, 8.5, 'blue.l', 20) + S('M31 59h7M45 59h4M56 59h.1', 'grey', 4)),
  'ee28 lesson plan': R(5, 8, 48, 53, 6, 'brown.d') + R(5, 8, 48, 50, 6, 'brown') + R(10.5, 14, 37, 39.5, 2.5, 'cream') + R(17, 4, 24, 13, 4, 'grey') + R(17, 13.5, 24, 3.5, 1.5, 'grey.d') + S('M17 25h.1', 'red', 6) + S('M17 35h.1', 'orange', 6) + S('M17 45h.1', 'green', 6) + S('M25 25h16M25 35h7M25 45h4', 'grey', 3.8) + O(48, 47, 13, 'blue.d') + O(48, 46, 12.5, 'blue') + O(48, 46, 8.6, 'cream') + S('M48 41v5.5h4', 'ink', 3.2),
  'ee29 flashcards': put(33, 32, .92, 0, turnAt(-20, 32, 58, R(14, 9, 32, 44, 5, 'blue.d') + R(14, 9, 32, 41.5, 5, 'blue')) + turnAt(-2, 32, 58, R(17, 8, 32, 44, 5, 'honey.d') + R(17, 8, 32, 41.5, 5, 'honey')) + turnAt(14, 32, 58, R(17, 12, 33, 45, 5, 'grey') + R(19, 14, 29, 40, 3.5, 'cream') + S('M33.5 26q0-4 3-6', 'brown.d', 2.8) + P('M33.5 27c5-4 11-1 11 5.5c0 6.5-5 11-8 11q-1.5 0-3-1q-1.5 1-3 1c-3 0-8-4.5-8-11c0-6.5 6-9.5 11-5.5z', 'red') + S('M27.5 49h12', 'grey', 3.6))),
  'ee2a coffee first': put(29, 28, .86, 0, face({ eyes: 'lids', mouth: '', under: '' }) + S('M14 35q7 3.5 14 .5M36 35.5q7 3 14-.5', 'honey.d', 2.8)) + S('M47 47h6a4.5 4.5 0 0 1 0 9h-6', 'teal.d', 4.5) + P('M16 38h33v16a7 7 0 0 1-7 7h-19a7 7 0 0 1-7-7z', 'teal.d') + P('M16 38h33v13.5a7 7 0 0 1-7 7h-19a7 7 0 0 1-7-7z', 'teal') + S('M26 54c-3-3 3-5 0-8M33 54c-3-3 3-5 0-8M40 54c-3-3 3-5 0-8', 'cream', 3),
  'ee2b bell’s gone': put(34, 31.8, 0.97, 0, S('M25 43l-4 9M38 43l5 7', 'brown.d', 4.5) + shoe(18, 51, -8) + shoe(46.5, 48, -22) + put(35, 24, .74, 12, O(32, 53, 7, 'orange.d') + O(32, 8, 4.5, 'honey.d') + P('M32 8c11 0 17 8 17 18c0 9 2 14 6.5 18c2.5 2.5 1.5 7-2.5 7h-42c-4 0-5-4.5-2.5-7c4.5-4 6.5-9 6.5-18c0-10 6-18 17-18z', 'honey') + P('M10.5 42h43c.6.7 1.3 1.4 2 2c2.5 2.5 1.5 7-2.5 7h-42c-4 0-5-4.5-2.5-7c.7-.6 1.4-1.3 2-2z', 'honey.d') + eyes(35, 25, 6, 3) + E(35, 35, 4, 3.6, 'wine')) + marks('M3 20h9M2 30h8M4 40h7', 'blue', 3.8)),
};
