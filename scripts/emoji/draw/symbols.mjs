import { P, S, O, R, PS, ring, heart, ball, lifted, star, sparkle, turn, turnAt, put, move, flip } from '../kit.mjs';
import { tile, word, fit, bow, oval, man, woman, ban } from './parts-symbols.mjs';

const big = (c) => lifted((k) => heart(32, 32, 58, k), [c, c + '.d'], 2.5);

const c = 'cream';
const line = (d, w = 5, k = c) => S(d, k, w);
/** Turned about the middle of a tile's face. */
const about = (deg, ...parts) => turnAt(deg, 32, 30.5, ...parts);

// Things that appear on a sign and, crossed out, on the round one.
const bin = (k) => PS('M38 32h13l-1.5 15h-10z', k, 3) + S('M43 21l3-3', k, 4) + O(27, 14.5, 4.3, k) + S('M23 24l-1 9l-4 14M23 33l6 5v9M24 23l7 4l6-2', k, 4.2) + S('M23 23.5v9', k, 6.5);
const tap = (k) => S('M15 20h16c5 0 7 2.5 7 7M24 19v-6M18 12h12', k, 5) + PS('M31 36h14l-2 12h-10z', k, 3);

const arrow = line('M15.5 30.5h32M34.5 16.5l14 14l-14 14', 7);
const both = line('M14.5 30.5h35M24 19.5l-11 11l11 11M40 19.5l11 11l-11 11', 6.5);
const hook = line('M15 37.5h23.5c13 0 13-20 0-20h-12M26 26.5l-11.5 11l11.5 11', 6.5);
const climb = line('M13.5 44h10c12 0 16.5-5 16.5-16v-12M28.5 26.5l11.5-12l11.5 12', 6.5);
const left = (x, to) => `M${x + 1} 19h${to - 1}M${x + 8} 12l-7.5 7l7.5 7`;
const says = (text, d) => tile('green', line(d, 5), word(text, 32, 42.5, 13.5, c, 3.6, 48));
const loop = 'M13 29v-2c0-5 3-8 8-8h25M40 12l7.5 7l-7.5 7M51 32v2c0 5-3 8-8 8h-25M24 35l-7.5 7l7.5 7';
const em = 'M13 15c3.5 0 5 2 5 5.5v20M18 23c2-9 9-9 9 0v17.5M27 23c2-9 9-9 9 0v16.5';
const asks = (k) => lifted((q) => S('M18.5 21c0-8.5 5.5-13.5 13.5-13.5s13.5 5 13.5 12.5c0 9-13 9.5-13 20', q, 9.5) + O(32.5, 53, 5.7, q), k, 2);
const bang = (k) => lifted((q) => S('M32 9v27', q, 11) + O(32, 53, 6.3, q), k, 2);
const mark = (letter, h) => lifted((k) => ring(32, 31, 24.5, k, 6.5) + word(letter, 32, 31, h, k, 6), ['purple', 'purple.d']);
const gem = (r, k) => lifted((q) => PS(`M32 ${31.5 - r}l${r} ${r}l-${r} ${r}l-${r}-${r}z`, q, 6), [k, k + '.d'], 2.5);
const officer = (x) => PS(`M${x - 6} 14.5h12l2-4c-5-2-11-2-16 0z`, c, 1.5) + P(`M${x - 5.5} 17.5h11v2c0 4-2.5 6-5.5 6s-5.5-2-5.5-6z`, c) + PS(`M${x - 8} 47v-10c0-4 2.5-6.5 6-6.5h4c3.5 0 6 2.5 6 6.5v10z`, c, 3);
const walker = (x, y, s) => put(x, y + 8, s, 0, O(33.5, 15.5, 5, 'coal'), S('M31.5 34l6 5v8M30.5 34l-2.5 7l-6 5.5M32 26l-7 4l-1 4.5M33 26l4 4.5l5.5 0', 'coal', 3.8), S('M32 26l-.5 8', 'coal', 6.5));
const zodiac = (d, w = 4.6) => tile('purple', line(d, w));
const play = (...d) => tile('orange', ...d);
const tri = (x, w = 17, h = 13) => PS(`M${x} ${30.5 - h}v${2 * h}l${w}-${h}z`, c, 5);
const kana = (colour, d, w = 2.9) => tile(colour, line(fit(d, .95, 13, 11.3), w));
const seal = (colour, d, w = 2.9) => ball(32, 32, 28.5, colour, colour + '.d') + line(fit(d, .85, 15, 13.8), w);
const key = (inner) => R(4, 4, 56, 56, 13, 'grey') + R(4, 4, 56, 53, 13, 'grey.l') + R(10, 8, 44, 42, 9, c) + inner;
const spoke = (count, f) => Array.from({ length: count }, (_, i) => f((i * 360) / count)).join('');
const polar = (a, r, x = 32, y = 30.5) => [x + r * Math.cos(a * Math.PI / 180), y + r * Math.sin(a * Math.PI / 180)];
const xy = (p) => p.map((v) => +v.toFixed(2)).join(' ');
const rays = (from, to) => spoke(8, (a) => `M${xy(polar(a, from))}L${xy(polar(a, to))}`);

export default {
  '2764 red heart': big('red'),
  '1f499 blue heart': big('blue'),
  '1f49a green heart': big('green'),
  '2705 tick': R(4, 4, 56, 56, 13, 'green.d') + R(4, 4, 56, 53, 13, 'green') + S('M18 32l10 10 18-21', 'cream', 7.5),
  '274c cross': lifted((c) => S('M12 12l40 40M52 12l-40 40', c, 12), ['red', 'red.d'], 2),
  '2b50 star': lifted((c) => star(32, 34, 30.5, c, { inner: 0.52 }), ['honey', 'honey.d'], 2.4),
  '1f525 fire': P('M34 3.5c1.5 9 8 12 13 19c4 5.5 6.5 10.5 6.5 17c0 12-9 21-21.5 21s-21.5-9-21.5-21c0-7.5 3.5-12.5 6.5-17.5c1.5 3.5 3 5.5 5.5 6.5c-1.5-9.5 3-19 11.5-25z', 'red') + P('M35 21c.5 6.5 4.5 9 7.5 13c2.5 3.5 4 6.5 4 10.5c0 8.5-6 14.5-14.5 14.5s-14.5-5.5-14.5-14c0-4.5 2-7.5 4-10.5c1.5 2 2.5 3 4.5 3.5c0-7 3.5-13 9-17z', 'orange') + P('M33.5 38c.5 4 6.5 6 6.5 12.5c0 5-3 8.5-8 8.5s-8-3.5-8-8c0-5.5 6-7.5 9.5-13z', 'honey.l'),
  '2728 sparkles': put(32.5, 32.5, .97, 0, sparkle(26, 34, 25, 'honey') + sparkle(50, 15, 11.5, 'orange') + sparkle(51, 50, 9.5, 'orange')),
  '1f4af hundred': move(-.7, -2.5, turn(-9, S('M8 19l7-6v26', 'red', 6.5) + S('M30 13c5 0 8 5 8 13s-3 13-8 13s-8-5-8-13s3-13 8-13zM52 13c5 0 8 5 8 13s-3 13-8 13s-8-5-8-13s3-13 8-13z', 'red', 6.2) + S('M10 50.5c15-3 32-3.5 48-2M22 59c9-1.8 18-2 27-1.5', 'red', 4.5))),
  '2753 question mark': asks(['red', 'red.d']),
  // Public signs
  '1f3e7 cash machine': tile('blue', word('ATM', 32, 30.5, 20, c, 4.6, 48)),
  '1f6ae litter in bin': tile('blue', bin(c)),
  '1f6b0 drinking water': tile('blue', tap(c)),
  '267f wheelchair': tile('blue', O(27, 13, 4.5, c), line('M27.5 21v13h12l5.5 12.5l3.5-1.5M28 27h10', 5), line(bow(28, 38, 10.5, 0, 235, 0), 4)),
  '1f6b9 men’s room': tile('blue', put(32, 30.5, 1.14, 0, man(32, 32))),
  '1f6ba women’s room': tile('purple', put(32, 30.5, 1.14, 0, woman(32, 32))),
  '1f6bb toilets': tile('blue', line('M32 12v37', 2.4), man(19, 31), woman(45.5, 31)),
  '1f6bc baby': tile('orange', O(32, 17, 7.5, c), line('M21 28.5l5 3h12l5-3', 5), PS('M27 31h10v7h-10z', c, 5), line('M27 40l-4 7h5M37 40l4 7h-5', 5)),
  '1f6be water closet': tile('blue', word('WC', 32, 30.5, 21, c, 5.2)),
  '1f6c2 passport control': tile('blue', officer(23, 0), R(35, 27, 15, 20, 2.5, c), ring(42.5, 34.5, 3.4, 'blue', 2), S('M39.5 42.5h6', 'blue', 2)),
  '1f6c3 customs': tile('blue', officer(23, 0), R(33.5, 33, 18, 14, 2.5, c), line('M39 32v-3.5h7v3.5', 2.6), S('M38.5 34v12M46.5 34v12', 'blue', 1.8)),
  '1f6c4 baggage claim': tile('blue', R(13, 23, 38, 24, 4, c), line('M25 22v-7h14v7', 4), S('M21 23.5v23M43 23.5v23', 'blue', 2.8)),
  '1f6c5 left luggage': tile('blue', R(13, 28, 38, 20, 4, c), line('M27 27v-4h10v4', 3.2), S('M21 28.5v19M43 28.5v19', 'blue', 2.5), ring(20, 14, 3.6, c, 3), line('M24 14h23v4M40.5 14v3.5', 3)),
  '26a0 warning': PS('M32 9l24 45h-48z', 'honey.d', 9) + PS('M32 9l22.5 42.5h-45z', 'honey', 9) + S('M32 20v16', 'coal', 6.5) + O(32, 46, 3.8, 'coal'),
  '1f6b8 children crossing': PS('M32 8.5l25 24.5l-25 25l-25-25z', 'honey.d', 7) + PS('M32 7l24.5 24l-24.5 24l-24.5-24z', 'honey', 7) + walker(24, 23, .95) + walker(41, 27.5, .78),
  '26d4 no entry': ball(32, 32, 28.5, 'red', 'red.d') + R(15, 25, 34, 11, 3, c),
  '1f6ab prohibited': lifted((k) => ring(32, 31, 23.5, k, 8.5) + S('M16 15l32 32', k, 8.5), ['red', 'red.d'], 2),
  '1f6b3 no bicycles': ban(put(32, 32, 1.22, 0, S('M23 37l5.5-11.5h11l3 11.5M28.5 25.5l6 11.5h-11.5M34.5 37l6-10.5M26 23h5M38 22h4', 'coal', 2.3), ring(22.5, 37, 5.2, 'coal', 2.4), ring(42, 37, 5.2, 'coal', 2.4))),
  '1f6ad no smoking': ban(R(16, 32, 23, 6, 1, 'coal'), R(41, 32, 5, 6, 1, 'orange'), S('M43.5 27c0-4-5-3-5-7', 'grey', 2.6)),
  '1f6af no littering': ban(put(31.5, 32, .82, 0, bin('coal'))),
  '1f6b1 not drinking water': ban(put(33, 33.5, .85, 0, tap('coal'))),
  '1f6b7 no pedestrians': ban(put(32, 33, 1.05, 0, O(33, 17, 4.3, 'coal'), S('M32 26l-1 9l5 5v8M31 35l-3 7l-4 5M32 25.5l-6 4v5M33 26l3 5l5 1.5', 'coal', 3.8), S('M32 26v8', 'coal', 6))),
  '1f4f5 no mobile phones': ban(R(23.5, 15.5, 17, 32, 3.5, 'coal'), R(26, 19.5, 12, 21, 1, 'blue.l'), O(32, 44, 1.6, c)),
  '1f51e under eighteens not allowed': O(32, 33.5, 27.5, 'red.d') + O(32, 31.5, 27.5, 'red') + O(32, 31.5, 21.5, c) + S('M17 16.5l30 30', 'red', 5) + word('18', 31.5, 31.5, 17, c, 9, 60, 7.5) + word('18', 31.5, 31.5, 17, 'coal', 5, 60, 7.5),
  '2622 radioactive': ball(32, 32, 28.5, 'honey', 'honey.d') + O(32, 31, 4.8, 'coal') + [90, 210, 330].map((a) => { const p = [polar(a - 30, 8.5, 32, 31), polar(a - 30, 21.5, 32, 31), polar(a + 30, 21.5, 32, 31), polar(a + 30, 8.5, 32, 31)].map(xy); return P(`M${p[0]}L${p[1]}A21.5 21.5 0 0 1 ${p[2]}L${p[3]}A8.5 8.5 0 0 0 ${p[0]}z`, 'coal'); }).join(''),
  '2623 biohazard': ball(32, 32, 28.5, 'orange', 'orange.d') + S([-90, 30, 150].map((a) => bow(...polar(a, 10.5, 32, 32.5), 8.8, a + 38, a + 322, 0)).join(''), 'coal', 4.2) + ring(32, 32.5, 10.5, 'coal', 2.4) + O(32, 32.5, 3.2, 'orange'),

  // Letters on tiles, and the words
  '1f520 capital letters': tile('blue', word('AB', 32, 19.5, 15, c, 4), word('CD', 32, 42, 15, c, 4)),
  '1f521 small letters': tile('blue', word('ab', 32, 18.5, 16, c, 4), word('cd', 32, 40, 16, c, 4)),
  '1f522 numbers': tile('blue', word('12', 32, 19.5, 15, c, 4), word('34', 32, 42, 15, c, 4)),
  '1f523 symbols': tile('blue', word('&', 21, 19.5, 15, c, 3.8), word('%', 43.5, 19.5, 15, c, 3.8), word('#', 20.5, 42, 14, c, 3.6), O(39.5, 46, 3.6, c), line('M42 46v-12l7 3', 3.2)),
  '1f524 letters': tile('blue', word('abc', 32, 29, 19, c, 4.6)),
  '1f170 blood type A': tile('red', word('A', 32, 30.5, 28, c, 7)),
  '1f171 blood type B': tile('red', word('B', 32, 30.5, 28, c, 7)),
  '1f18e blood type AB': tile('red', word('AB', 32, 30.5, 21, c, 5.5)),
  '1f17e blood type O': tile('red', word('O', 32, 30.5, 28, c, 7)),
  '1f17f parking': tile('blue', word('P', 33, 30.5, 28, c, 7)),
  '1f191 CL': tile('red', word('CL', 32, 30.5, 21, c, 5.5)),
  '1f192 cool': tile('blue', word('COOL', 32, 30.5, 17, c, 3.7, 48)),
  '1f193 free': tile('teal', word('FREE', 32, 30.5, 18, c, 4, 48)),
  '2139 information': tile('blue', O(32, 16, 4.5, c), line('M27 27h6v18M26 45.5h13', 6)),
  '1f194 ID': tile('purple', word('ID', 32, 30.5, 21, c, 5.5)),
  '24c2 circled M': ball(32, 32, 28.5, 'blue', 'blue.d') + word('M', 32, 31, 23, c, 6),
  '1f195 new': tile('orange', word('NEW', 32, 30.5, 19, c, 4.4, 48)),
  '1f196 no good': tile('red', word('NG', 32, 30.5, 21, c, 5.5)),
  '1f197 OK': tile('green', word('OK', 32, 30.5, 21, c, 5.5)),
  '1f198 SOS': tile('red', word('SOS', 32, 30.5, 20, c, 4.8, 48)),
  '1f199 up': tile('blue', word('UP!', 32, 30.5, 20, c, 5)),
  '1f19a versus': tile('orange', word('VS', 32, 30.5, 21, c, 5.5)),

  // Arrows
  '2b06 up arrow': tile('blue', about(-90, arrow)),
  '2197 up-right arrow': tile('blue', about(-45, arrow)),
  '27a1 right arrow': tile('blue', arrow),
  '2198 down-right arrow': tile('blue', about(45, arrow)),
  '2b07 down arrow': tile('blue', about(90, arrow)),
  '2199 down-left arrow': tile('blue', about(135, arrow)),
  '2b05 left arrow': tile('blue', about(180, arrow)),
  '2196 up-left arrow': tile('blue', about(-135, arrow)),
  '2195 up-down arrow': tile('blue', about(90, both)),
  '2194 left-right arrow': tile('blue', both),
  '21a9 right arrow curving left': tile('blue', hook),
  '21aa left arrow curving right': tile('blue', flip(hook)),
  '2934 right arrow curving up': tile('blue', climb),
  '2935 right arrow curving down': tile('blue', `<g transform="matrix(1 0 0 -1 0 61)">${climb}</g>`),
  '1f503 clockwise vertical arrows': tile('blue', line('M22 47v-31M13.5 24.5l8.5-9l8.5 9M42 14v31M33.5 36.5l8.5 9l8.5-9', 5.5)),
  '1f504 anticlockwise arrows': tile('blue', line(bow(32, 30.5, 15, -15, -160, 9.5) + bow(32, 30.5, 15, 165, 20, 9.5), 5.3)),
  '1f519 back arrow': says('BACK', left(12, 40)),
  '1f51a end arrow': says('END', left(12, 40)),
  '1f51b on arrow': says('ON!', 'M14 19h36M21 12l-8 7l8 7M43 12l8 7l-8 7'),
  '1f51c soon arrow': says('SOON', 'M12 19h38M43 12l8 7l-8 7'),
  '1f51d top arrow': says('TOP', 'M32 28v-15M23.5 20l8.5-8.5l8.5 8.5'),

  // Beliefs
  '1f6d0 place of worship': tile('teal', line('M11.5 25.5l20.5-13.5l20.5 13.5', 4.6), O(27.5, 28, 4.3, c), PS('M25.5 36c3-1.5 6 0 6.5 2.5l1 5.5l9.5 1.5v3h-21c-1-5 .5-10 4-12.5z', c, 2.6), line('M29.5 38.5l8 .5l5-7', 3.4)),
  '269b atom': tile('teal', [0, 60, 120].map((a) => about(a, line(oval(32, 30.5, 20, 8), 3))), O(32, 30.5, 4, c)),
  '1f549 om': tile('teal', line('M14 23c2-7 14-8 14.5 0c0 5-4 7-7.5 7c5 0 9 2.5 9 8c0 10.5-14.5 11.5-17.5 1.5M30 34c5 1 6-6.5 11-7c5-.5 9 3.5 8 10c-1 6-7 7-9 3', 4.3), line('M33 16.5c3 5.5 11 5.5 14-1', 3.6), O(40, 12, 2.7, c)),
  '2721 Star of David': tile('teal', line('M32 11.5l16.5 28.5h-33zM32 49.5l-16.5-28.5h33z', 4)),
  '2638 wheel of dharma': tile('teal', ring(32, 30.5, 14.5, c, 4), S(spoke(8, (a) => `M32 30.5L${xy(polar(a, 20))}`), c, 2.8), O(32, 30.5, 4.5, c)),
  '262f yin yang': tile('teal', O(32, 30.5, 20, c), P('M32 12.5a18 18 0 0 1 0 36a9 9 0 0 1 0-18a9 9 0 0 0 0-18z', 'teal.d'), O(32, 21.5, 3, 'teal.d'), O(32, 39.5, 3, c)),
  '271d Latin cross': tile('teal', line('M32 12v37M20 23.5h24', 7)),
  '2626 Orthodox cross': tile('teal', line('M32 11v39M25 17.5h14M19 26.5h26M24.5 37l15 6.5', 5)),
  '262a star and crescent': tile('teal', P('M36 13.5a18 18 0 1 0 0 34a15 15 0 1 1 0-34z', c), star(42.5, 30.5, 9.5, c, { inner: .45, from: -108, soft: .1 })),
  '262e peace': tile('teal', ring(32, 30.5, 17.5, c, 4.5), line('M32 13v35M32 30.5l-12.5 12.5M32 30.5l12.5 12.5', 4.5)),
  '1f54e menorah': tile('teal', line('M32 17v30M23 48.5h18' + [5, 10, 15, 20].map((r) => `M${32 - r} 20v1.5a${r} ${r} 0 0 0 ${2 * r} 0v-1.5`).join(''), 2.5), [-20, -15, -10, -5, 5, 10, 15, 20].map((x) => O(32 + x, 15.5, 1.9, 'honey')), O(32, 11.5, 2.2, 'honey')),
  '1f52f dotted six-pointed star': tile('purple', line('M32 11.5l16.5 28.5h-33zM32 49.5l-16.5-28.5h33z', 3.6), O(32, 30.5, 3.6, c)),
  '1faaf khanda': tile('teal', ring(32, 27.5, 8.6, c, 3), PS('M32 9l2.8 4.5l-1.3 25h-3l-1.3-25z', c, 1), P('M19.5 12c-9 11-8 24.5 3 31.5c4 2.5 8.5 3 12.5 7.5l2.5-2.5c-4-6-9.5-6.5-13-9.5c-7-6-8.5-15.5-5-27zM44.5 12c9 11 8 24.5-3 31.5c-4 2.5-8.5 3-12.5 7.5l-2.5-2.5c4-6 9.5-6.5 13-9.5c7-6 8.5-15.5 5-27z', c), line('M32 38v5', 2.6)),

  // The zodiac
  '2648 Aries': zodiac('M32 48v-19c0-10-4-15-9.5-15c-6.5 0-8.5 7-4.5 11.5M32 29c0-10 4-15 9.5-15c6.5 0 8.5 7 4.5 11.5'),
  '2649 Taurus': zodiac(oval(32, 38, 10.5, 10.5) + 'M17 12.5c3 10 8 14.5 15 14.5s12-4.5 15-14.5'),
  '264a Gemini': zodiac('M17.5 13c9 5 20 5 29 0M17.5 48c9-5 20-5 29 0M25.5 17v27M38.5 17v27'),
  '264b Cancer': zodiac(oval(21, 25, 5.5, 5.5) + oval(43, 36, 5.5, 5.5) + 'M15.5 23c4-10 20-12 32.5-5M48.5 38c-4 10-20 12-32.5 5'),
  '264c Leo': zodiac(oval(20.5, 34, 5.5, 5.5) + 'M25 31c-4-6-6.5-18 6-18.5c12-.5 12 10 8.5 17.5c-3.5 7.5-6 17.5 1 18c3.5.3 5.5-1.5 6.5-4'),
  '264d Virgo': zodiac(em + 'c0 5 4 8.5 9.5 10M36 25c5-7.5 12-4 10.5 3.5c-1.5 7.5-8 13-15 18', 4.3),
  '264e Libra': zodiac('M14 47h36M14 37.5h11.5c-11-7-6.5-23 6.5-23s17.5 16 6.5 23h11.5'),
  '264f Scorpio': zodiac(em + 'c0 5 3 7 13 7M43.5 41l5.5 5.5l-5.5 5.5', 4.3),
  '2650 Sagittarius': zodiac('M15.5 47l32-32M30.5 14h18v18M20 28l14 14', 5),
  '2651 Capricorn': zodiac('M13 15c5 0 7 3.5 7 9v14M20 24c1-10 12-12 12 0v16c0 5.5-3 8.5-8 8.5M32 36.5c1-8.5 16.5-10 16.5 1c0 10-13 9-16.5 0', 4.3),
  '2652 Aquarius': zodiac('M13 25l7.5-6.5l7.5 6.5l7.5-6.5l7.5 6.5l7.5-6.5M13 41.5l7.5-6.5l7.5 6.5l7.5-6.5l7.5 6.5l7.5-6.5', 5),
  '2653 Pisces': zodiac('M17 13c9 11 9 24 0 35M47 13c-9 11-9 24 0 35M17 30.5h30'),
  '26ce Ophiuchus': zodiac('M20.5 13v17c0 10 4.5 17 11.5 17s11.5-7 11.5-17v-17M13 32c4-7 9-7.5 19-2.5s15 4 19-2.5'),

  // Playing
  '1f500 shuffle': play(line('M12 20h6c9 0 15 21 24 21h8M12 41h6c3.5 0 6.5-3 9.5-7M35 25c2.5-3 4.5-5 7.5-5h7M43.5 13l7 7l-7 7M43.5 34l7 7l-7 7', 4.5)),
  '1f501 repeat': play(line(loop, 4.5)),
  '1f502 repeat once': play(line(loop, 4.5), line('M30 28l3-2.5v10.5', 3.6)),
  '25b6 play': play(tri(24, 21, 13.5)),
  '23e9 fast forward': play(tri(16), tri(33.5)),
  '23ed next track': play(tri(13, 15, 12), tri(28.5, 15, 12), line('M50 19v23', 5)),
  '23ef play or pause': play(tri(13.5, 18, 12.5), line('M41 18.5v24M50 18.5v24', 5.5)),
  '25c0 play backwards': play(flip(tri(24, 21, 13.5))),
  '23ea rewind': play(flip(tri(16), tri(33.5))),
  '23ee last track': play(flip(tri(13, 15, 12), tri(28.5, 15, 12), line('M50 19v23', 5))),
  '1f53c up button': play(about(-90, tri(24, 18, 15))),
  '23eb fast up': play(about(-90, tri(16), tri(33.5))),
  '1f53d down button': play(about(90, tri(24, 18, 15))),
  '23ec fast down': play(about(90, tri(16), tri(33.5))),
  '23f8 pause': play(line('M24 19v23M40 19v23', 8.5)),
  '23f9 stop': play(R(18, 16.5, 28, 28, 4, c)),
  '23fa record': play(O(32, 30.5, 15, c)),
  '23cf eject': play(PS('M32 15.5l14 15h-28z', c, 5), line('M18 43.5h28', 6)),
  '1f3a6 cinema': tile('blue', O(21.5, 19.5, 6.5, c) + O(36, 18.5, 7.5, c) + R(13, 27.5, 27, 20, 4, c) + PS('M44 36l7-4.5v12.5l-7-4.5z', c, 3)),
  '1f505 dim': play(O(32, 30.5, 8, c), S(rays(15, 15.1), c, 4)),
  '1f506 bright': play(O(32, 30.5, 9.5, c), S(rays(16, 20.5), c, 4.5)),
  '1f4f6 signal bars': tile('blue', line('M16 44.5v1M26.7 36v9.5M37.3 26.5v19M48 16v29.5', 6.5)),
  '1f6dc wireless': tile('blue', O(32, 44, 4.5, c), line('M23.5 34.5a12 12 0 0 1 17 0M16.5 26.5a22 22 0 0 1 31 0', 5.5)),
  '1f4f3 vibration mode': play(R(23, 12, 18, 37, 4, c), R(26.5, 17, 11, 23, 1, 'orange'), line('M16.5 22v17M10.5 26v9M47.5 22v17M53.5 26v9', 3.6)),
  '1f4f4 phone off': play(R(23, 12, 18, 37, 4, c), R(26.5, 17, 11, 23, 1, 'orange'), S('M15 14l34 33', 'orange', 10), line('M15 14l34 33', 4.6)),

  // Signs of all kinds
  '2640 female': lifted((k) => ring(32, 21, 14, k, 7) + S('M32 36v20M22.5 46.5h19', k, 7), ['teal', 'teal.d']),
  '2642 male': lifted((k) => ring(25, 38, 15, k, 7) + S('M36 27l18-18M40 8.5h14.5v14.5', k, 7), ['teal', 'teal.d']),
  '26a7 transgender': lifted((k) => ring(32, 32, 10, k, 5.5) + S('M32 43v14M25.5 50.5h13M39.5 24.5l14-14M46 9.5h9v9M24.5 24.5l-15-15M18 9.5h-9v9M14 24l9.5-9.5', k, 4.6), ['teal', 'teal.d']),
  '2716 multiply': lifted((k) => S('M13 13l38 38M51 13l-38 38', k, 12), ['blue', 'blue.d']),
  '2795 plus': lifted((k) => S('M32 9v44M10 31h44', k, 12), ['blue', 'blue.d']),
  '2796 minus': lifted((k) => S('M9 31h46', k, 12), ['blue', 'blue.d']),
  '2797 divide': lifted((k) => S('M9 31h46', k, 11) + O(32, 12.5, 7.5, k) + O(32, 49.5, 7.5, k), ['blue', 'blue.d']),
  '1f7f0 equals': lifted((k) => S('M9 21h46M9 42h46', k, 12), ['blue', 'blue.d']),
  '267e infinity': lifted((k) => S('M32 31c-5-7.5-9-11-14-11c-6 0-10.5 5-10.5 11s4.5 11 10.5 11c5 0 9-3.5 14-11s9-11 14-11c6 0 10.5 5 10.5 11s-4.5 11-10.5 11c-5 0-9-3.5-14-11z', k, 8), ['purple', 'purple.d']),
  '203c double exclamation mark': lifted((k) => S('M20 9v27M44 9v27', k, 10) + O(20, 52.5, 6, k) + O(44, 52.5, 6, k), ['red', 'red.d'], 2),
  '2049 exclamation and question mark': lifted((k) => S('M12 9.5v26.5', k, 9) + O(12, 52.5, 5.5, k) + S('M28 21c0-7.5 5-11.5 12.5-11.5s13 4.5 13 11.5c0 8.5-12.5 8.5-12.5 18', k, 8.5) + O(41, 53, 5.3, k), ['red', 'red.d'], 2),
  '2754 white question mark': asks(['grey', 'grey.d']),
  '2755 white exclamation mark': bang(['grey', 'grey.d']),
  '2757 red exclamation mark': bang(['red', 'red.d']),
  '3030 wavy dash': lifted((k) => S('M8 34c5-12 11-12 16-2s11 10 16 0s11-10 16-1', k, 8), ['purple', 'purple.d']),
  '27b0 curly loop': lifted((k) => S('M7.5 46c14 1 32-12 32-24c0-6-3-9.5-7.5-9.5s-7.5 3.5-7.5 9.5c0 12 18 25 32 24', k, 7.5), ['purple', 'purple.d']),
  '27bf double curly loop': lifted((k) => S('M6.5 42c9 1 21-8 21-17c0-4.5-2-7-5-7s-5 2.5-5 7c0 9 9 16 14.5 16s14.5-7 14.5-16c0-4.5-2-7-5-7s-5 2.5-5 7c0 9 12 18 21 17', k, 5.5), ['purple', 'purple.d']),
  '1f4b1 currency exchange': tile('green', word('$', 20, 21, 17, c, 3.7), word('¥', 44.5, 41, 16, c, 3.7), line('M33 14h9c4 0 6 2 6 6v5M43 21l5 5l5-5M31 47h-9c-4 0-6-2-6-6v-5M11 40l5-5l5 5', 3.6)),
  '1f4b2 dollar sign': lifted((k) => word('$', 32, 31, 44, k, 8.5), ['green', 'green.d']),
  '2695 medical symbol': tile('blue', S('M32 11v41', 'brown.l', 5), S('M41 15.5c-5-4-17-2.5-17 4c0 7 16 5.5 16 12.5c0 6.5-13 5-13 10.5c0 3.5 4 4.5 8.5 3', c, 4.4), O(41.5, 16, 3.9, c), O(42.5, 15.3, 1, 'ink')),
  '267b recycling': [0, 120, 240].map((a) => turnAt(a, 32, 36, PS('M18.5 24l7.5-13q6-7 12 0l3.5 6l3.7-2.2l-2 14.5l-13.5-5.5l3.6-2.1l-1.3-2.7l-7 12z', 'green', 1.8))).join(''),
  '269c fleur-de-lis': lifted((k) => { const side = P('M30 43c-1.5-9-1-15-5-19c-4.5-4.5-12.5-4-15.5 2.5c-2.5 6 1 12.5 7.5 13.5c-2-3-1.5-7 1.5-8c4-1 5.5 4 6 11z', k); return P('M32 4c5 6.5 8.5 12 8.5 18.5c0 8-4 12-4.5 20.5h-8c-.5-8.5-4.5-12.5-4.5-20.5c0-6.5 3.5-12 8.5-18.5z', k) + side + flip(side) + R(19, 41, 26, 6, 3, k) + P('M28 47h8c.5 5 3 8 7 8.5c-4 3-8 1.5-11 4.5c-3-3-7-1.5-11-4.5c4-.5 6.5-3.5 7-8.5z', k); }, ['honey', 'honey.d'], 2),
  '1f531 trident': lifted((k) => S('M32 13v43M12.5 15v9c0 10 8 15 19.5 15s19.5-5 19.5-15v-9M24.5 47.5h15', k, 6) + PS('M32 6l5 8h-10zM12.5 8l5 8h-10zM51.5 8l5 8h-10z', k, 3), ['honey', 'honey.d']),
  '1f4db name badge': R(7, 12, 50, 47, 9, 'red.d') + R(7, 12, 50, 44.5, 9, 'red') + R(24, 5, 16, 13, 4, 'grey') + R(29, 9.5, 6, 3, 1.5, 'grey.d') + R(12.5, 26, 39, 23, 4, c) + S('M19 34h26M19 41.5h16', 'coal', 3.5),
  '1f530 beginner': PS('M13 8l19 10v39l-19-13z', 'honey', 6) + PS('M51 8l-19 10v39l19-13z', 'green', 6) + P('M29 14.5l3 1.5v44q-1.5 0-3-1.2z', 'honey'),
  '2b55 hollow red circle': lifted((k) => ring(32, 31, 23, k, 10), ['red', 'red.d']),
  '2611 tick box': R(4, 4, 56, 56, 13, 'blue.d') + R(4, 4, 56, 53, 13, 'blue') + R(11.5, 11, 41, 39, 7, c) + S('M21 31.5l8 8l15-17', 'blue', 7),
  '2714 tick': lifted((k) => S('M10 33l15 16l29-35', k, 11), ['green', 'green.d']),
  '274e cross button': tile('green', line('M20 18.5l24 24M44 18.5l-24 24', 7.5)),
  '303d part alternation mark': lifted((k) => S('M8 30l9-13l15 28l15-35l9 13', k, 7.5), ['honey', 'honey.d']),
  '2733 eight-spoked asterisk': tile('green', line(spoke(4, (a) => `M${xy(polar(a / 2, 18))}L${xy(polar(a / 2 + 180, 18))}`), 5.5)),
  '2734 eight-pointed star': tile('orange', star(32, 30.5, 21, c, { points: 8, inner: .55, soft: .12 })),
  '2747 sparkle': tile('green', put(32, 30.5, 1, 45, star(32, 32, 14, c, { points: 4, inner: .4, soft: .1 })), sparkle(32, 30.5, 22, c)),
  'a9 copyright': mark('C', 21), 'ae registered': mark('R', 20),
  '2122 trade mark': lifted((k) => word('TM', 32, 31, 28, k, 7, 54), ['purple', 'purple.d']),
  '1fadf splatter': lifted((k) => P('M30 13c5-1 6 5 11 5c6 0 6-7 11.5-5c5 2 2 8-1 11c-3.5 3.5-2 6 2 8.5c5 3 5 9-1 9c-5 0-8 0-9 4c-1 5-1 12-7 12s-5-7-8-10c-3-2.5-6 1-10 0.5c-5-.5-6-6-2-9c3-2 4-4 1-7.5c-4-4-8-7-5-11c3-3.5 7 0 10 0s4-6.5 7.5-7.5z', k) + O(9.5, 12, 4, k) + O(54.5, 53, 4, k) + O(12, 53.5, 5, k) + O(40, 7.5, 3, k), ['purple', 'purple.d']),

  // Keys
  '1f51f keycap 10': key(word('10', 32, 29, 23, 'coal', 6)),
  ...Object.fromEntries([...'#*0123456789'].map((k) => [`${k.charCodeAt(0).toString(16)}-20e3 keycap ${k}`, key(word(k, 32, 29, k === '*' ? 30 : 26, 'coal', k === '#' ? 5 : 6.5))])),

  // Japanese signs
  '1f201 Japanese “here”': tile('blue', line('M13 20h13.5v21.5h-13.5M37 20h13.5v21.5h-13.5', 4.6)),
  '1f202 Japanese “service charge”': tile('blue', line('M14 22.5h36M24 13v18M41 13v11c0 13-5 19-15 23.5', 5)),
  '1f237 Japanese “monthly amount”': kana('orange', 'M12 4v18c0 7-2 11-6 14M12 4h20v29c0 3-1.5 4-5 4M12 14h20M12 24h20', 4),
  '1f236 Japanese “not free of charge”': kana('orange', 'M4 9h32M19 3c-3 10-8 17-15 23M14 19v18M14 18h18v15c0 3-1 4-4 4M14 24.5h18M14 31h18', 3.5),
  '1f22f Japanese “reserved”': kana('green', 'M2 11h13M9.5 3v30c0 3-1.5 4-4.5 4M2 26l13-5M21 3v9c0 3.5 1 4.5 4 4.5h8c3 0 4-1 4-4.5M35.5 5l-14 6M21 22.5h15v14.5h-15zM21 29.5h15', 3.2),
  '1f250 Japanese “bargain”': seal('orange', 'M9.5 3l-7 8M10.5 12l-8.5 9M7 18v20M18 3.5h17v12h-17zM18 9.5h17M15 21h23M14 27.5h24M31 22v12c0 3-1 4-4 4M19 31l3.5 3.5'),
  '1f239 Japanese “discount”': kana('red', 'M14 2v14M3 9.5v-4h22v4M7 11.5h14M7 16.8h14M2 23h24M14 11v12M7 28.5h14v8.5h-14zM30 8v18M37 3v30c0 3-1 4-4 4', 2.7),
  '1f21a Japanese “free of charge”': kana('purple', 'M10 2l-6 8M8 7.5h28M2 17h36M4 26.5h32M11 8v18M17.5 8v18M24 8v18M30.5 8v18M7 32l-2 5M15 32l1 4.5M24 32l1.5 4.5M32 32l3 5'),
  '1f232 Japanese “prohibited”': kana('red', 'M3 7.5h15M10.5 2v15.5M10 9l-7.5 7.5M11 9.5l6 5.5M22 7.5h15M29.5 2v15.5M29 9l-6.5 7M30 9.5l7.5 7M10 22h20M3 28h34M20 28v6c0 3-1 4-4 4M12 32l-5 5M28 32l5 5'),
  '1f251 Japanese “acceptable”': seal('orange', 'M3 6h34M30 6v27c0 3-1.5 4-6 4M8 14h13.5v13h-13.5z', 4),
  '1f238 Japanese “application”': kana('orange', 'M6 9h28v19.5h-28zM6 18.5h28M20 2v36', 4),
  '1f234 Japanese “passing grade”': kana('red', 'M20 3c-4 7-10 12-17 16M20 3c4 7 10 12 17 16M12.5 18.5h15M9 25h22v12h-22z', 3.8),
  '1f233 Japanese “vacancy”': kana('blue', 'M20 2v5M4 13v-6h32v6M15 11c0 6-4 9-11 11M25 11v5c0 3 1 4 4 4h7M9 26h22M20 26v11M4 37h32', 3.4),
  '3297 Japanese “congratulations”': seal('red', 'M10 2v5M3 9h13c-3 7-8 12-13 15M10 19v19M11 20l5 5M21 5h15v13h-15zM25 18.5c0 9-3 14.5-8 18.5M32 18.5v14.5c0 3 1 4 3 4c2.5 0 3.5-1 3.5-5', 3.1),
  '3299 Japanese “secret”': seal('red', 'M15 4c-3 2-7 3-12 3M2 14h15M9.5 6v32M9 15c-2 6-4 10-7.5 13M10.5 18l5 6M26 3l5 4M36 9c-3 12-9 21-18 28M25 14v18c0 4 1 5 5 5c5 0 6-2 6-6M20 19l-1.5 8M35.5 19l3 7', 3.1),
  '1f23a Japanese “open for business”': kana('orange', 'M8.5 2l2.5 5M18.5 2l2 5M31.5 2l-3 5M4 16v-6h32v6M12 15.5h16v7.5h-16zM8 28.5h24v9h-24zM20 23l-2 5'),
  '1f235 Japanese “no vacancy”': kana('red', 'M4 4l5 4M3 14l5 4M3 37l6-12M14 7.5h24M21 2.5v11h10v-11M13 18.5h25M15 37v-12h21v9c0 2.5-1 3.5-3.5 3.5M25.5 18.5v13M20 28.5v4h11v-4', 2.7),

  // Circles, squares and other plain shapes
  ...Object.fromEntries(Object.entries({ red: '1f534 1f7e5', orange: '1f7e0 1f7e7', yellow: '1f7e1 1f7e8', green: '1f7e2 1f7e9', blue: '1f535 1f7e6', purple: '1f7e3 1f7ea', brown: '1f7e4 1f7eb' }).flatMap(([name, codes]) => {
    const [round, square] = codes.split(' '), k = name === 'yellow' ? 'honey' : name;
    return [[`${round} ${name} circle`, ball(32, 32, 28, k, k + '.d')], [`${square} ${name} square`, R(5, 5, 54, 54, 7, k + '.d') + R(5, 5, 54, 51, 7, k)]];
  })),
  '26ab black circle': O(32, 32, 28, 'coal'),
  '26aa white circle': O(32, 32, 28, 'grey') + O(32, 31.5, 25, c),
  ...Object.fromEntries([['2b1b black large square', 54, 1], ['2b1c white large square', 54], ['25fc black medium square', 44, 1], ['25fb white medium square', 44], ['25fe black medium-small square', 34, 1], ['25fd white medium-small square', 34], ['25aa black small square', 24, 1], ['25ab white small square', 24]]
    .map(([k, w, black]) => { const a = 32 - w / 2, r = 2 + w / 11; return [k, R(a, a, w, w, r, black ? 'coal' : 'grey') + (black ? '' : R(a + 3, a + 3, w - 6, w - 6, r - 2, c))]; })),
  '1f536 large orange diamond': gem(25, 'orange'), '1f537 large blue diamond': gem(25, 'blue'),
  '1f538 small orange diamond': gem(14, 'orange'), '1f539 small blue diamond': gem(14, 'blue'),
  '1f53a triangle pointing up': lifted((k) => PS('M32 11l22 38h-44z', k, 8), ['red', 'red.d'], 2.5),
  '1f53b triangle pointing down': lifted((k) => PS('M32 51l22-38h-44z', k, 8), ['red', 'red.d'], 2.5),
  '1f4a0 diamond with a dot': gem(25, 'blue') + PS('M32 15l16.5 16.5l-16.5 16.5l-16.5-16.5z', 'blue.l', 3) + ball(32, 31.5, 7.5, 'blue', 'blue.d', 2),
  '1f518 radio button': ball(32, 32, 28.5, 'blue', 'blue.d') + O(32, 31, 20, c) + O(32, 31, 11.5, 'blue'),
  '1f533 white square button': R(5, 5, 54, 54, 9, 'grey') + R(5, 5, 54, 51, 9, 'grey.l') + R(15, 14.5, 34, 32, 4, 'coal'),
  '1f532 black square button': R(5, 5, 54, 54, 9, 'coal') + R(15, 15, 34, 34, 4, c),
};
