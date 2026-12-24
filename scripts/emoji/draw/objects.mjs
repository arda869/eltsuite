import { P, S, O, R, ball, turn, turnAt, star, marks, flip, put } from '../kit.mjs';

const both = (s) => s + flip(s);
const book = (x, y, w, h, c, d) => R(x, y, w, h, 5, c) + P(`M${x + w} ${y + 3.5}h-${w - 8}a2 2 0 0 0-2 2v${h - 11}a2 2 0 0 0 2 2h${w - 8}z`, 'cream') + R(x + w - 2, y + 3.5, 2, h - 7, 0, 'grey.l') + S(`M${x + 12} ${y + h / 2}h${w - 18}`, 'grey.l', 1.8) + R(x + 5, y + h - 3.5, w - 5, 3.5, 1.7, d);
// A pencil lying flat, its point to the left; turned to fit.
const pencil = (len, w, c, d) => {
  const x = 32 - len / 2, t = 32 - w / 2, tip = w * 1.15;
  return P(`M${x + tip} ${t}l-${tip - 1} ${w / 2 - 1}q-1.3 1 0 2l${tip - 1} ${w / 2 - 1}z`, 'brown.l') + P(`M${x + tip * .42} ${t + w * .29}l-${tip * .42 - 1} ${w * .21 - 1}q-1.3 1 0 2l${tip * .42 - 1} ${w * .21 - 1}z`, 'ink')
    + R(x + tip, t, len - tip - w * .9, w, 0, c) + R(x + tip, t + w * .66, len - tip - w * .9, w * .34, 0, d) + R(x + len - w * .85, t, w * .85, w, w * .35, 'pink') + R(x + len - w * 1.05, t, w * .5, w, 0, 'grey');
};

export default {
  '1f4da books': book(7, 5, 47, 18, 'red', 'red.d') + book(12, 23.5, 48, 18, 'honey.d', 'orange.d') + book(4, 42, 52, 18, 'blue', 'blue.d'),
  '270f pencil': turn(-45, pencil(71, 13, 'honey', 'honey.d')),
  '1f4dd memo': R(6, 6, 42, 54, 6, 'honey') + R(6, 6, 42, 51, 6, 'honey.l') + S('M15 18h24M15 27h24M15 36h15M15 45h11', 'honey.d', 3.2) + turnAt(-45, 32, 32, `<g transform="translate(-2 13)">${pencil(42, 9, 'red', 'red.d')}</g>`),
  '1f4c5 calendar': R(5, 9, 54, 51, 8, 'grey') + P('M5 24h54v26a8 8 0 0 1-8 8h-38a8 8 0 0 1-8-8z', 'grey.l') + P('M13 9h38a8 8 0 0 1 8 8v8.5h-54v-8.5a8 8 0 0 1 8-8z', 'red') + S('M19 5.5v8M45 5.5v8', 'red.d', 5) + both(R(12, 31, 9, 8, 2.5, 'cream') + R(12, 44, 9, 8, 2.5, 'cream')) + R(27.5, 31, 9, 8, 2.5, 'cream') + R(27.5, 44, 9, 8, 2.5, 'blue'),
  '1f4a1 light bulb': put(32, 32.3, .96, 0, marks('M32 3.5v4M11.5 11l3 3M52.5 11l-3 3M4 30h4M60 30h-4', 'orange', 3.2) + P('M32 11c11 0 18.5 7.5 18.5 18c0 6-3 10-6 13.5c-1.5 2-2.5 4-2.5 6.5h-20c0-2.5-1-4.5-2.5-6.5c-3-3.5-6-7.5-6-13.5c0-10.5 7.5-18 18.5-18z', 'honey') + S('M28 48v-13l-4-4.5M36 48v-13l4-4.5M28 35h8', 'orange.d', 2.5) + R(22, 46.5, 20, 10, 3, 'grey') + S('M22.5 51.5h19', 'grey.d', 2.4) + R(27, 55, 10, 6, 3, 'grey.d')),
  '1f4bb laptop': R(9, 8, 46, 36, 5, 'coal') + R(13, 12, 38, 28, 2, 'blue') + S('M19 20h15M19 26.5h20M19 33h9', 'cream', 3.2) + P('M7 44h50l4 8c1 3-1 5-4 5h-50c-3 0-5-2-4-5z', 'grey') + P('M7 44h50l3.6 7h-57.2z', 'grey.l') + R(26, 46.5, 12, 3, 1.5, 'grey'),
  '1f514 bell': put(32, 32, .97, 0, O(32, 53, 7, 'orange.d') + O(32, 8, 4.5, 'honey.d') + P('M32 8c11 0 17 8 17 18c0 9 2 14 6.5 18c2.5 2.5 1.5 7-2.5 7h-42c-4 0-5-4.5-2.5-7c4.5-4 6.5-9 6.5-18c0-10 6-18 17-18z', 'honey') + P('M10.5 42h43c.6.7 1.3 1.4 2 2c2.5 2.5 1.5 7-2.5 7h-42c-4 0-5-4.5-2.5-7c.7-.6 1.4-1.3 2-2z', 'honey.d') + marks('M8 13q-4 5-4 11M56 13q4 5 4 11', 'orange', 3.2)),
  '1f3c6 trophy': both(S('M16 13h-9.5c-1 10 4 17 13 18', 'honey.d', 5)) + P('M15 4.5h34c1.5 0 2.5 1 2.5 2.5c0 19-6 31-19.5 31s-19.5-12-19.5-31c0-1.5 1-2.5 2.5-2.5z', 'honey') + P('M28 36h8l1.5 12h-11z', 'honey.d') + R(17, 46, 30, 14.5, 4, 'brown') + R(17, 56, 30, 4.5, 2.2, 'brown.d') + R(25, 50, 14, 4, 1.5, 'honey') + star(32, 19.5, 9.5, 'cream'),
  '23f0 alarm clock': S('M17 53l-5 6M47 53l5 6', 'red.d', 5.5) + both(P('M7 23c-4-5-4-11 .5-15.5s11-4.5 15.5-.5z', 'honey.d')) + S('M32 8v6', 'red.d', 5) + ball(32, 35, 24.5, 'red', 'red.d', 3) + O(32, 34, 18, 'cream') + S('M32 23v11l7 5', 'ink', 3.6) + S('M32 19v.1M47 34v.1M32 49v.1M17 34v.1', 'grey', 3),
  '1f3a4 microphone': turn(38, P('M23 25h18l-3 34c-.2 1.5-1 2-2 2h-8c-1 0-1.8-.5-2-2z', 'purple') + P('M33 25h8l-3 34c-.2 1.5-1 2-2 2h-3z', 'purple.d') + R(29.5, 34, 5, 9, 2.5, 'cream') + ball(32, 12.5, 13.5, 'grey', 'grey.d', 2.5) + S('M23.5 8l13 13M29 3.5l12 12M40.5 8l-13 13M35 3.5l-12 12', 'grey.d', 1.6) + R(20, 22, 24, 6, 3, 'honey')),
  '1f3a7 headphones': S('M10 40v-8a22 22 0 0 1 44 0v8', 'purple', 6.5) + both(R(4, 34, 12, 23, 6, 'purple.d') + R(11, 32, 11, 27, 5.5, 'orange')),
  '1f50d magnifying glass': S('M39 39l15.5 15.5', 'brown.d', 11) + S('M43 43l11.5 11.5', 'brown', 7.5) + O(25.5, 25.5, 22.5, 'blue.d') + O(25.5, 25.5, 16.5, 'blue.l') + S('M15.5 25a10 10 0 0 1 9-9.5', 'cream', 3.4),
};
