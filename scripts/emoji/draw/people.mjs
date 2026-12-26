import { P, S, R, O, E, PS, person, put, palm, lifted, move, flip, ring, turnAt, SKINS, marks, star, pebble, edged, ball, heart } from '../kit.mjs';
import { both, bust, shoulders, head, beard, hairOf, sleeve, fist, open, shutHand, job, signs, one, deep, WHO, figure, sideHead, smallHead, arm, leg, pair, fit } from './parts-people.mjs';

const board = R(3, 4, 58, 42, 5, 'brown') + R(6.5, 7.5, 51, 35, 2.5, 'green.d') + S('M12 24l4.5-11 4.5 11M13.5 20.5h6M12 31h9M12 36h6', 'cream', 2.4);
const shirt = P('M25 42.5l7 9 7-9 4 2-6.5 11.5-4.5-4.5-4.5 4.5-6.5-11.5z', 'cream');
const tee = (c) => S('M23 43q9 9.5 18 0', c, 2.4);

/* ---------- Ages and hair ---------- */
const child = (looks) => one((skin) => bust({ skin, cheek: skin === SKINS.honey ? 'blush' : 'pink', eyes: 'big', mouth: 'grin', size: 1.1, body: P('M17 61c0-10.5 5-16 15-16s15 5.5 15 16z', looks.top), low: 3.5, ...looks }));
const adult = (looks) => one((skin) => bust({ skin, ...looks }));
const bearded = (looks) => one((skin) => { const [c, d] = hairOf(looks.colour, skin); return bust({ skin, ...looks, face: beard(looks.colour === 'brown' ? (c === 'brown' ? d : c) : c), mouth: 'open' }); });
const glasses = (c) => ring(26, 26.5, 5, c, 2) + ring(38, 26.5, 5, c, 2) + S('M31 26h2', c, 2);
const earrings = both(O(18, 33, 2, 'honey.d'));
const ages = {
  '1f476 baby': one(([b, d]) => P('M14 61c0-8 6-13 18-13s18 5 18 13z', 'blue.l') + O(6.5, 30, 4.5, d) + O(57.5, 30, 4.5, d) + P('M7 27c0-14 10-22.5 25-22.5s25 8.5 25 22.5c0 15-10 24.5-25 24.5s-25-9.5-25-24.5z', b) + S('M31 13c-4-7 2.5-12 6.5-8c3 3.5-1 7-4 4.5', d === 'x' ? d : 'brown', 3.4) + E(15.5, 36, 4.2, 3, 'pink') + E(48.5, 36, 4.2, 3, 'pink') + E(22, 28, 3.3, 4.3, 'ink') + E(42, 28, 3.3, 4.3, 'ink') + S('M26.5 38.5q5.5 5 11 0', 'ink', 3)),
  '1f9d2 child': child({ hair: 'bob', colour: 'brown', top: 'green' }),
  '1f466 boy': child({ hair: 'swept', colour: 'brown', top: 'blue' }),
  '1f467 girl': child({ hair: 'bunches', colour: 'orange', top: 'pink' }),
  '1f9d1 person': adult({ hair: 'bob', colour: 'brown', top: 'teal', collar: tee('teal.d') }),
  '1f468 man': adult({ hair: 'short', colour: 'brown', top: 'blue', collar: shirt }),
  '1f469 woman': adult({ hair: 'long', colour: 'brown', top: 'purple', collar: tee('purple.d') }),
  ...signs('1f471', { p: 'person with blond hair', m: 'man with blond hair', w: 'woman with blond hair' }, (o) => bust({ ...o, colour: 'blond', collar: tee(deep(o.top)) })),
  '1f9d4 person with a beard': bearded({ hair: 'bob', colour: 'brown', top: 'green' }),
  '1f9d4-200d-2642 man with a beard': bearded({ hair: 'short', colour: 'brown', top: 'red' }),
  '1f9d4-200d-2640 woman with a beard': bearded({ hair: 'long', colour: 'brown', top: 'purple' }),
  '1f9d3 older person': adult({ hair: 'bob', colour: 'white', top: 'green', collar: tee('green.d'), face: S('M20.5 31.5l2.5 1.5M43.5 31.5l-2.5 1.5', 'grey.d', 1.8) }),
  '1f474 old man': adult({ hair: 'sides', colour: 'white', top: 'brown', collar: shirt, face: glasses('blue.d') + PS('M26 32.5q3-2 6 0q3-2 6 0l-1 1.5h-10z', 'grey.l', 2.5), mouth: S('M29.5 36.8q2.5 1.5 5 0', 'ink', 2) }),
  '1f475 old woman': adult({ hair: 'bun', colour: 'white', top: 'pink', face: glasses('purple'), collar: both(O(32, 48.5, 1.8, 'cream') + O(27.5, 47, 1.8, 'cream') + O(24, 44, 1.8, 'cream')) }),
};
const HAIRS = [['1f9b0', 'red', { m: 'swept' }], ['1f9b1', 'curly', { p: 'curlyBob', m: 'curls', w: 'cloud' }], ['1f9b3', 'white', {}], ['1f9b2', 'no', { p: 'none', m: 'none', w: 'none' }]];
for (const [code, name, cuts] of HAIRS) Object.assign(ages, job(code, { p: `person with ${name} hair`, m: `man with ${name} hair`, w: `woman with ${name} hair` }, (o) => bust({ ...o, hair: cuts[o.who] ?? o.hair, colour: { red: 'red', white: 'white' }[name] ?? 'brown', collar: o.who === 'm' ? shirt : tee(deep(o.top)), hat: name === 'no' && o.who === 'w' ? earrings : '' }), { p: { top: 'green' } }));

/* ---------- Gestures ---------- */
const no = (o) => move(0, -3, bust({ ...o, size: .88, brows: 'worried', mouth: 'flat' })) + P('M12 56h40v5h-40z', o.top) + sleeve('M11 55.5l27-7', o.top, 8) + shutHand(45.5, 45.5, 62, o.skin, .32) + sleeve('M53 55.5l-27-7', o.top, 8) + shutHand(18.5, 45.5, -62, o.skin, .32, flip);
const ok = (o) => put(32, 39, .76, 0, bust({ ...o, mouth: 'open' })) + both(S('M18 55c-11-10-13.5-24-8-35', deep(o.top), 9.5) + S('M18 55c-11-10-13.5-24-8-35', o.top, 7.5)) + both(S('M11.5 17c3-5 9-9 18-9.5', o.skin[1], 7.5) + S('M11.5 16.5c3-5 9-9 18-9.5', o.skin[0], 6));
const tip = (o) => bust({ ...o, size: .96, x: 26 }) + sleeve('M42 56l8.5-13', o.top, 7.5) + shutHand(54, 36, 68, o.skin, .38, flip);
const raise = (o) => put(31, 33.5, .95, 0, lifted((c) => put(53.5, 18.5, .42, 4, palm(c)), o.skin, 1.2) + move(-6, 0, bust(o)) + S('M52.8 34.5l-8.3 15.5', o.top, 9.5) + S('M43.5 45l-3 8', deep(o.top), 2));
const deaf = (o) => move(-3, 0, bust(o)) + sleeve('M55 55l-2.5-13', o.top, 8) + S('M52.5 36l-7.5-8', o.skin[1], 7.5) + O(53, 38, 6.2, o.skin[1]) + O(53, 37.5, 5, o.skin[0]) + S('M52.5 36l-7.5-8', o.skin[0], 5);
const bow = (o) => P('M10 58c0-26 8-40 22-40s22 14 22 40z', o.top) + both(S('M15 40l-5 15', deep(o.top), 10) + S('M14.5 39l-4.5 15', o.top, 7.5)) + put(32, 46, .9, 0, move(0, 7, head({ ...o, nod: 5, eyes: 'shut', mouth: '' }))) + both(E(9.5, 58, 6, 3.5, o.skin[1]) + E(9.5, 57.3, 6, 3, o.skin[0]));
const facepalm = (o) => bust({ ...o, mouth: 'flat', eyes: 'shut' }) + sleeve('M52 55.5l-4-15.5', o.top, 8) + shutHand(39, 24.5, -48, o.skin, .44);
const shrug = (o) => bust({ ...o, size: .92, brows: 'up', mouth: 'skew' }) + both(sleeve('M18 56l-6-7', o.top, 7) + shutHand(9.5, 41.5, -52, o.skin, .32));
const gestures = {
  ...signs('1f64d', 'frowning', (o) => bust({ ...o, brows: 'worried', mouth: 'sad', collar: tee(deep(o.top)) })),
  ...signs('1f64e', 'pouting', (o) => bust({ ...o, brows: 'cross', mouth: 'sad', cheek: 'red', collar: tee(deep(o.top)) }), { p: { top: 'green' }, m: { top: 'red' }, w: { top: 'pink' } }),
  ...signs('1f645', 'saying no', no, { p: { top: 'red' } }),
  ...signs('1f646', 'saying OK', ok, { p: { top: 'green' } }),
  ...signs('1f481', 'tipping a hand', tip),
  ...signs('1f64b', { p: 'person raising a hand', m: 'man raising a hand', w: 'woman raising a hand' }, raise, { p: { colour: 'brown', top: 'red' } }),
  ...signs('1f9cf', { p: 'deaf person', m: 'deaf man', w: 'deaf woman' }, deaf),
  ...signs('1f647', 'bowing', bow),
  ...signs('1f926', 'covering their face', facepalm),
  ...signs('1f937', 'shrugging', shrug),
};

/* ---------- Jobs: what they wear, and one thing they hold ---------- */
const lapels = (c) => P('M24 43l8 18h-4l-8-17zM40 43l-8 18h4l8-17z', c);
const vee = (c) => P('M24.5 42l7.5 13 7.5-13-3.5-1.5h-8z', c);
const tie = (c, end = 60) => PS(`M30.5 46h3l2 ${end - 49.5}-3.5 3.5-3.5-3.5z`, c, 1.5);
const buttons = (c, x = 32) => O(x, 52, 1.6, c) + O(x, 57.5, 1.6, c);
const peaked = (crown, band, badge, brim = 'coal') => move(0, -4, P('M12.5 9c5-4 12-5.5 19.5-5.5s14.5 1.5 19.5 5.5c1.5 1.5 0 3-1.5 4l-4 3.5h-28l-4-3.5c-1.5-1-3-2.5-1.5-4z', crown) + P('M17.5 15h29v6.5c-9-2.5-20-2.5-29 0z', band) + P('M17.5 21c9-2.5 20-2.5 29 0c-1.5 2.5-7 3.5-14.5 3.5s-13-1-14.5-3.5z', brim) + badge);
const hard = (c, badge = '') => P('M16 19c0-10 6-15 16-15s16 5 16 15z', c) + P('M28.5 3.5h7l1 15h-9z', deep(c)) + S('M14.5 19.5h35', deep(c), 4) + badge;
const cross = (x, y, s, c) => S(`M${x} ${y - s}v${2 * s}M${x - s} ${y}h${2 * s}`, c, 2.6);

const doctor = (o) => bust({ ...o, body: shoulders('grey.l') + vee(o.top), collar: S('M23.5 42c0 9 3.5 11 3.5 15M40.5 42c0 5-1 7-1 9', 'coal', 2.2) + O(27, 57, 2.8, 'blue') + O(39.5, 52.5, 2, 'coal') + R(44, 51, 8, 8, 2, 'red') + cross(48, 55, 1.6, 'cream') });
const learner = (o) => bust({ ...o, low: 1.5, collar: P('M20.5 42.5l11.5 15.5 11.5-15.5-4.5-1-7 9-7-9z', 'honey'),
  hat: P('M18 12.5h28v7c-8-3.5-20-3.5-28 0z', o.top) + PS('M32 4.5l24 7.5-24 7.5-24-7.5z', deep(o.top) === 'coal' ? 'blue' : deep(o.top), 2.5) + S('M32 12l19 4v10', 'honey', 2.4) + R(48.5, 24, 5, 7, 1.5, 'honey') });
const gavel = put(49, 45, .5, -35, S('M32 32v36', 'brown', 7) + R(14, 13, 36, 21, 4, 'brown') + R(10, 11, 9, 25, 3.5, 'brown.d') + R(45, 11, 9, 25, 3.5, 'brown.d'));
const judge = (o) => bust({ ...o, x: 28, top: 'coal', collar: P('M24 42.5l8 6 8-6 2 3-10 6.5-10-6.5z', o.top) + PS('M29.5 49l-2.5 9h4l1-7 1 7h4l-2.5-9z', 'cream', 1.5) }) + gavel + fist(54.5, 54, o.skin, 4.5);
const wheat = S('M53 60v-30', 'honey.d', 2.6) + [0, 1, 2].map((i) => E(49.3, 34 - i * 7, 2.8, 4.4, 'honey', -30) + E(56.7, 34 - i * 7, 2.8, 4.4, 'honey', 30)).join('') + E(53, 13, 2.8, 5, 'honey');
const farmer = (o) => bust({ ...o, x: 28, low: 2, body: shoulders(o.top, 2) + P('M20 50h24v11h-24z', 'blue.d') + S('M21 51l-1-7M43 51l1-7', 'blue.d', 4), collar: O(21.5, 51.5, 1.7, 'honey') + O(42.5, 51.5, 1.7, 'honey'),
  hat: P('M19 16c0-8 5-12 13-12s13 4 13 12z', 'honey.l') + S('M19.5 14.5h25', 'red', 4) + P('M7 18.5c0-2.5 11-4 25-4s25 1.5 25 4s-11 3.5-25 3.5s-25-1-25-3.5z', 'honey.d') + P('M7 18c0-2.5 11-3.5 25-3.5s25 1 25 3.5s-11 2-25 2s-25 .5-25-2z', 'honey.l') + S('M20.5 14h23', 'red', 3.5) }) + wheat + fist(53, 50, o.skin, 4.5);
const pan = O(49, 47.5, 11.5, 'coal') + O(49, 46.5, 9, 'grey.d') + P('M43 47c-1-4 3-6 6-5c4-1.5 8 1.5 7 5.5c-.5 4-4 5-7 4.5c-4 .5-6-1.5-6-5z', 'cream') + O(49, 46.5, 2.8, 'honey');
const cook = (o) => bust({ ...o, x: 28, low: 6, body: shoulders('grey.l', 6), collar: P('M22 42.5c6 5 14 5 20 0l1.5 3.5c-7 5.5-16 5.5-23 0z', o.top) + PS('M31 48l-3 6M33 48l3 6', o.top, 3),
  hat: P('M19 15.5c-7-2-7-12 1-12.5c3-5.5 9.5-6.5 12-3.5c2.5-3 9-2 12 3.5c8 .5 8 10.5 1 12.5v5c-8-2.5-18-2.5-26 0z', 'grey.l') + P('M19 15c8-2.5 18-2.5 26 0v5.5c-8-2.5-18-2.5-26 0z', 'grey') }) + pan + S('M42 55l-8 6', 'coal', 4) + fist(37.5, 57.5, o.skin, 4.2);
const spanner = (c) => put(51, 40, .52, 12, P('M27 24c-8-2-12-9-10-17l8 6 7-1 1-7 2-7c8 3 11 12 6 19l-3 4v42c0 5-10 5-10 0z', c));
const cap = (c) => P('M17.5 19c-1-10 5-15.5 14.5-15.5s15.5 5.5 14.5 15.5z', c) + PS('M20 18.5h24c4 0 6 1.5 8 3-7 1.5-26 1-32-.5z', deep(c), 2);
const mechanic = (o) => bust({ ...o, x: 28, low: 1, body: shoulders('grey', 1) + P('M19 47h26v14h-26z', o.top) + S('M20 48v-5M44 48v-5', o.top, 5), collar: R(26, 51, 12, 8, 2, deep(o.top)), hat: cap(o.top) }) + spanner('grey.d') + fist(52.5, 55, o.skin, 4.8);
const cog = (x, y, r, c, hole) => Array.from({ length: 4 }, (_, i) => R(x - r - 1, y - r * .28, 2 * r + 2, r * .56, 1.2, c, i * 45)).join('') + O(x, y, r * .8, c) + O(x, y, r * .35, hole);
const factory = (o) => bust({ ...o, low: 1.5, body: shoulders('grey.d', 1.5), collar: P('M24 42.5l8 9 8-9 3 1.5-11 13-11-13z', o.top), hat: S('M16 27c-2-16 6-23 16-23s18 7 16 23', 'red.d', 3.4) + E(16.5, 28, 4, 6, 'red') + E(47.5, 28, 4, 6, 'red') + R(20, 11, 11, 8, 3.5, 'coal') + R(33, 11, 11, 8, 3.5, 'coal') + R(22, 12.7, 7, 4.6, 2, 'blue.l') + R(35, 12.7, 7, 4.6, 2, 'blue.l') }) + cog(49, 50.5, 9, 'honey.d', 'grey.d');
const office = (o) => bust({ ...o, top: { p: 'grey.d', m: 'blue.d', w: 'purple.d' }[o.who], collar: P('M25 42l7 19 7-19-3-1.5h-8z', 'cream') + (o.who === 'w' ? '' : tie(o.who === 'm' ? 'red' : 'teal')) }) + S('M43 47v-2.5c0-2 1-2.5 2.5-2.5h5c1.5 0 2.5.5 2.5 2.5v2.5', 'brown.d', 2.6) + R(36, 46.5, 24, 14.5, 3, 'brown') + R(36, 51.5, 24, 3, 0, 'brown.d') + R(46, 50.5, 4, 5, 1, 'honey');
const flask = (c) => P('M46.5 36h7v9l6.5 12c1 2.5-.5 4-2.5 4h-15c-2 0-3.5-1.5-2.5-4l6.5-12z', 'blue.l') + P('M44.2 50h11.6l4.2 7c1 2.5-.5 4-2.5 4h-15c-2 0-3.5-1.5-2.5-4z', c) + S('M45 36h10', 'blue', 3) + O(48, 55, 1.6, 'cream') + O(52.5, 57, 1.3, 'cream') + O(50, 30, 1.8, c) + O(53.5, 26, 1.4, c);
const scientist = (o) => move(-3, 0, bust({ ...o, body: shoulders('grey.l') + vee(o.top), collar: S('M24.5 43l6 11M39.5 43l-6 11', 'grey', 2), face: S('M18 25h28', o.top, 3) + R(20, 21, 24, 11, 4.5, o.top) + R(21.8, 22.8, 20.4, 7.4, 3, 'blue.l') })) + flask('green');
const laptop = R(11, 39, 42, 22, 3.5, 'grey') + R(11, 39, 42, 20, 3.5, 'grey.l') + O(32, 49, 3, 'blue') + S('M8 60h48', 'grey.d', 3);
const coder = (o) => move(0, -1, bust({ ...o, face: ring(26, 26.5, 4.8, 'red.d', 1.9) + ring(38, 26.5, 4.8, 'red.d', 1.9) + S('M31 26h2', 'red.d', 1.9) })) + laptop;
const mic = S('M41 46l7 11', 'coal', 5) + O(39, 42, 5.5, 'grey.d') + S('M35.5 43.5l6-5', 'grey', 1.9);
const singer = (o) => { const top = { p: 'red', m: 'coal', w: 'purple' }[o.who]; return bust({ ...o, colour: { p: 'teal', m: 'blue', w: 'pink' }[o.who], top, mouth: 'sing', eyes: 'happy', collar: [[17, 53], [24, 57], [21, 48], [31, 55]].map(([x, y]) => O(x, y, 1.5, 'honey')).join('') }) + mic + sleeve('M54.5 55l-4 0', top, 7) + fist(45.5, 53.5, o.skin, 5) + S('M55 12v13M55 12l5 2.5', 'orange', 2.6) + E(52.7, 25.5, 3.2, 2.6, 'orange', -15); };
const palette = P('M46 36c9 0 15 5 15 12.5s-6 12.5-14 12.5c-4 0-4-3-3-5s0-3.5-3-3.5c-5 0-8.5-1.5-8.5-5.5c0-6 6-11 13.5-11z', 'brown.l') + O(42, 42.5, 2.5, 'red') + O(49.5, 41, 2.5, 'blue') + O(55, 46, 2.5, 'green') + O(54, 53.5, 2.5, 'honey');
const beret = P('M13 15c-1-7 8-11.5 20-11.5s20 5 18 11c-1 3.5-6 5-10 4c-7-1.5-13-1.5-19 .5c-4 1-8.5-.5-9-4z', 'red') + S('M20 18.5c8-2.5 15-2.5 22-.5', 'red.d', 2.6) + S('M33 4v-1', 'red.d', 2.6);
const artist = (o) => bust({ ...o, x: 28, hat: beret, body: shoulders(o.top), collar: tee('cream') }) + palette;
const pilot = (o) => bust({ ...o, low: 4.5, top: 'blue.d', collar: P('M25 42l7 14 7-14-3-1.5h-8z', 'cream') + tie(o.top === 'blue' ? 'coal' : o.top, 54) + S('M12.5 48l7-3.5M51.5 48l-7-3.5', 'honey', 2.6), hat: peaked('grey.l', 'blue.d', S('M27.5 16.5q4.5 3 9 0', 'honey', 2.4) + O(32, 17, 2.3, 'honey')) });
const astronaut = (o) => P('M6 61c0-13 8-17 26-17s26 4 26 17z', 'grey.l') + R(26, 52, 12, 7, 2, o.top) + O(29.5, 55.5, 1.3, 'cream') + O(34.5, 55.5, 1.3, 'cream') + S('M13.5 52v9M50.5 52v9', 'grey', 2) + O(32, 27, 24, 'grey') + O(32, 26, 24, 'grey.l') + O(32, 26.5, 19, 'blue.d') + put(32, 29.5, .78, 0, move(0, 7, head(o))) + S('M17.5 45.5q14.5 7 29 0', o.top, 4) + O(8.5, 27, 3.5, o.top) + O(55.5, 27, 3.5, o.top);
const fire = (o) => bust({ ...o, low: 3, body: shoulders('coal', 3), collar: S('M13.5 54.5h37', 'honey', 3.6) + P('M23 42l9 6 9-6 2.5 3-11.5 8-11.5-8z', o.top), hat: P('M17 18c0-10 6-14.5 15-14.5s15 4.5 15 14.5z', 'red') + S('M32 4v12', 'red.d', 3) + P('M9 20.5c4-4 13-5 23-5s19 1 23 5c-6 2-14 1-23 1s-17 1-23-1z', 'red.d') + P('M26.5 8.5h11v6c0 3-2.5 4.5-5.5 5.5c-3-1-5.5-2.5-5.5-5.5z', 'honey') });
const police = (o) => bust({ ...o, low: 4.5, top: 'blue', collar: P('M25 42l7 6 7-6 3.5 2-6 9-4.5-4-4.5 4-6-9z', 'blue.d') + tie('coal', 54) + PS('M44 47.5l3 1.2v3.3l-3 2.5-3-2.5v-3.3z', 'honey', 2) + S('M14 47.5l5-2.5M50 47.5l-5-2.5', 'blue.d', 2.6), hat: peaked('blue.d', 'blue', PS('M32 9l4 1.5v4l-4 3.5-4-3.5v-4z', 'honey', 2)) });
const lens = S('M51.5 48l5 9', 'brown.d', 5) + O(47, 39, 10.5, 'coal') + O(47, 39, 7.5, 'blue.l') + S('M43 38q.5-3 3.5-3.5', 'cream', 2);
const detective = (o) => bust({ ...o, x: 27, low: 2, top: 'brown', eyes: 'side', collar: P('M24 42l8 11 8-11 5 3-7 13-6-4-6 4-7-13z', 'brown.d') + tie(o.top, 58), hat: P('M18.5 17c0-9 3-13.5 7.5-13.5c2.5 0 4 1.5 6 1.5s3.5-1.5 6-1.5c4.5 0 7.5 4.5 7.5 13.5z', 'brown') + S('M19 14.5h26', o.top, 4) + P('M9 19.5c3-3 13-4 23-4s20 1 23 4c-6 3-14 2-23 2s-17 1-23-2z', 'brown.d') }) + lens + fist(54.5, 53.5, o.skin, 4.6);
const guard = (o) => bust({ ...o, low: 8, body: shoulders('red', 8) + S('M12.5 55l6-3.5M51.5 55l-6-3.5', 'honey', 3) + O(32, 58, 1.8, 'honey'), collar: S('M25 43.5q7 3.5 14 0', 'coal', 3.6), face: S('M19.5 26c.5 7.5 6 10.5 12.5 10.5s12-3 12.5-10.5', 'coal', 1.8), hat: P('M16.5 21.5c-3-16 1-26 15.5-26s18.5 10 15.5 26c-5-2.5-10-3.5-15.5-3.5s-10.5 1-15.5 3.5z', 'coal') });
const katana = S('M47 40l9-14', 'grey', 4) + S('M45 45l4-7', 'coal', 5) + S('M44 36.5l8 5', 'honey.d', 3);
const ninja = one(([b]) => move(-1, -21, katana) + P('M8 61c0-13 7-19.5 24-19.5s24 6.5 24 19.5z', 'coal') + S('M22 45l19 16M42 45l-19 16', 'grey.d', 2.4) + P('M14 26c0-13 6-21 18-21s18 8 18 21c0 12-6 19-18 19s-18-7-18-19z', 'coal') + P('M17 23.5c4-3 9-4 15-4s11 1 15 4c1 6-1 9.5-3 10.5c-8-2-16-2-24 0c-2-1-4-4.5-3-10.5z', b) + S('M16 17.5q16-5 32 0', 'red', 4.5) + S('M48 17.5l8-3M48 18.5l8 3.5', 'red', 3.4) + E(25.5, 26.5, 2.2, 2.8, 'ink') + E(38.5, 26.5, 2.2, 2.8, 'ink') + S('M21.5 21.5l6.5 1.5M42.5 21.5l-6.5 1.5', 'ink', 2.2));
const builder = (o) => bust({ ...o, low: 1, body: shoulders(o.top, 1) + P('M17 46l7-3.5 8 9.5 8-9.5 7 3.5v15h-30z', 'orange'), collar: S('M22.5 45v12.5M41.5 45v12.5', 'green.l', 3.4) + S('M18 56h28', 'green.l', 3.4), hat: hard('orange') });
const jobs = {
  ...job('1f3eb', { p: 'teacher' }, (o) => board + put(39.5, 34.3, .92, 0, bust({ ...o, collar: o.who === 'm' ? shirt : '' }))),
  ...job('2695', { p: 'health worker' }, doctor),
  ...job('1f393', { p: 'learner in a graduation cap', m: 'man learner in a graduation cap', w: 'woman learner in a graduation cap' }, learner),
  ...job('2696', { p: 'judge' }, judge),
  ...job('1f33e', { p: 'farmer' }, farmer, { p: { top: 'green' }, m: { top: 'red' } }),
  ...job('1f373', { p: 'cook' }, cook, { m: { top: 'red' } }),
  ...job('1f527', { p: 'mechanic' }, mechanic),
  ...job('1f3ed', { p: 'factory worker' }, factory),
  ...job('1f4bc', { p: 'office worker' }, office),
  ...job('1f52c', { p: 'scientist' }, scientist),
  ...job('1f4bb', { p: 'technologist' }, coder),
  ...job('1f3a4', { p: 'singer' }, singer),
  ...job('1f3a8', { p: 'artist' }, artist),
  ...job('2708', { p: 'pilot' }, pilot),
  ...job('1f680', { p: 'astronaut' }, astronaut),
  ...job('1f692', { p: 'firefighter' }, fire),
  ...signs('1f46e', { p: 'police officer', m: 'man police officer', w: 'woman police officer' }, police),
  ...signs('1f575', { p: 'detective', m: 'man detective', w: 'woman detective' }, detective),
  ...signs('1f482', { p: 'guard', m: 'man guard', w: 'woman guard' }, guard),
  '1f977 ninja': ninja,
  ...signs('1f477', { p: 'construction worker', m: 'man construction worker', w: 'woman construction worker' }, builder),
};

/* ---------- Crowns, clothes for a day, care ---------- */
const crown = (c, d, gem, velvet = '') => velvet + PS('M19 17l-2.5-10 8 4.5 7.5-8 7.5 8 8-4.5-2.5 10z', c, 2.4) + R(18, 14.5, 28, 5, 2, d) + O(32, 12, 1.9, gem) + O(25, 13, 1.3, gem) + O(39, 13, 1.3, gem);
const jacket = (c, front, on) => shoulders(c) + P('M25 41.8l7 19 7-19z', 'cream') + S('M24.5 43l5.8 16M39.5 43l-5.8 16', deep(c), 2.6) + (front ?? '') + (on ?? '');
const bowTie = (c, y = 47) => PS(`M32 ${y}l-5-2.8v5.6zM32 ${y}l5-2.8v5.6z`, c, 1.8) + O(32, y, 1.7, deep(c));
const royal = {
  '1fac5 person with a crown': one((skin) => bust({ skin, hair: 'bob', colour: 'orange', low: 3, body: shoulders('red', 3) + P('M20 47c7 9 17 9 24 0l4 1.5c-7 14-25 14-32 0z', 'cream') + [[22, 53], [32, 57], [42, 53]].map(([x, y]) => O(x, y, 1.3, 'coal')).join(''), hat: crown('honey', 'honey.d', 'red', O(32, 9, 8, 'red.d')) })),
  '1f934 prince': one((skin) => bust({ skin, hair: 'swept', colour: 'brown', low: 3, body: shoulders('blue.d', 3) + S('M19 49l19 9.5', 'red', 5) + S('M11.5 51l8-3.5M52.5 51l-8-3.5', 'honey', 3), collar: S('M26 44.5q6 3 12 0', 'honey', 3), hat: move(0, -1, crown('honey', 'honey.d', 'blue')) })),
  '1f478 princess': one((skin) => bust({ skin, hair: 'long', colour: 'brown', low: 2, top: 'pink', collar: S('M22 44.5c3 9 17 9 20 0', 'pink.l', 3) + O(32, 50.5, 2.2, 'red'), hat: PS('M20 17c4-3 8-4 12-4s8 1 12 4l-1-7-5 3-6-8-6 8-5-3z', 'honey.d', 2) + O(32, 11, 2, 'pink') + O(24.5, 13.5, 1.3, 'pink') + O(39.5, 13.5, 1.3, 'pink') })),
};
const turban = (c) => P('M13.5 19c-2-10 7-16 18.5-16s20.5 6 18.5 16c-.5 3-2.5 4.5-5 5c-2-5-7-8-13.5-8s-11.5 3-13.5 8c-2.5-.5-4.5-2-5-5z', c) + S('M15 17c5-2 14-5 17-11M20 21.5c7-3 12-7 13.5-15M49 17c-5-2-9-4.5-12-8.5M43.5 20c-3.5-2-6-4-7.5-6.5', deep(c), 2);
const veil = (o) => bust({ ...o, colour: o.colour === 'orange' ? 'brown' : o.colour, behind: P('M12 58c-3-12 0-26 3-38c2-10 8-15.5 17-15.5s15 5.5 17 15.5c3 12 6 26 3 38z', 'purple.l'), body: o.who === 'm' ? jacket('grey', bowTie('coal')) : shoulders('grey.l') + S('M20 47c4 7 20 7 24 0', 'grey', 2), collar: o.who === 'w' ? S('M25 43.5q7 5 14 0', 'grey', 1.8) : '',
  hat: S('M17 18.5c2-9 7-13 15-13s13 4 15 13', 'purple.l', 3.5) + [[21.5, 11.5, 'pink'], [28, 7.5, 'cream'], [36, 7.5, 'pink'], [42.5, 11.5, 'cream']].map(([x, y, c]) => O(x, y, 3.3, c) + O(x, y, 1.2, 'honey')).join('') });
const waiting = (o) => put(32, 25, .8, 0, bust({ ...o, body: P('M15 76c1-8 1-16 0-22c0-9 7-12.5 17-12.5s17 3.5 17 12.5c-1 6-1 14 0 22z', o.top) })) + both(S('M21 40c-6 4-8 9-6.5 14.5', deep(o.top), 8.5) + S('M21 40c-6 4-8 9-6.5 14.5', o.top, 6.5)) + O(32, 48.5, 13.5, deep(o.top)) + O(32, 47.5, 12.3, o.top) + S('M15.5 55l6-1M48.5 55l-6-1', o.top, 6) + both(E(25, 53, 5.5, 3.5, o.skin[1], 12) + E(25, 52.4, 5.5, 2.9, o.skin[0], 12));
const swaddle = ([b, d], c, bottle = '') => S('M22 54l17-4', deep(c), 17) + S('M22 53.5l17-4', c, 14.5) + O(43, 47.5, 7.8, d) + O(43, 47, 6.8, b) + S('M41 47q1.3 1.3 2.6 0M45.7 46.5q1.3 1.3 2.6 0', 'ink', 1.8) + S('M38.5 42c3-3.5 7.5-3.5 10 0', c, 3.6) + bottle;
const feeding = (o, bottle) => put(30, 27.5, .9, 0, bust({ ...o, nod: 3, eyes: 'shut', tilt: 5, body: P('M8 65c0-17 7-23.5 24-23.5s24 6.5 24 23.5z', o.top) })) + swaddle(o.skin, o.top === 'blue' ? 'honey.l' : 'blue.l') + (bottle ? S('M46.5 52l4-2.5', 'pink', 3.6) + S('M56 45.5l5.5-3.7', 'grey', 9.5) + S('M56 45.5l5.5-3.7', 'grey.l', 7) + S('M56 45.5l1-.7', 'cream', 7) + S('M50 45.5l3.6 6', 'pink', 3.2) + sleeve('M52.5 57l3-2', o.top, 6) + fist(59, 50, o.skin, 4) : '') + S('M13 55.5c6 2 13 2 21 .5', deep(o.top), 9) + S('M13 55c6 2 13 2 21 .5', o.top, 6.5) + fist(37, 55, o.skin, 4.2);
const care = {
  ...signs('1f473', 'wearing a turban', (o) => bust({ ...o, low: 1, hat: turban(o.who === 'm' ? 'orange' : o.who === 'w' ? 'pink' : 'blue'), collar: tee(deep(o.top)), ...(o.who === 'm' ? { face: beard(hairOf('brown', o.skin)[o.skin === SKINS.honey ? 1 : 0]), mouth: 'open' } : {}) }), { p: { top: 'green' }, w: { top: 'purple' } }),
  '1f472 person with a skullcap': one((skin) => bust({ skin, hair: 'short', colour: 'black', top: 'red', collar: S('M26 43l6 5 6-5M32 48v12', 'honey', 2.4), hat: P('M16 19c0-10 6-14 16-14s16 4 16 14c-10-2.5-22-2.5-32 0z', 'coal') + S('M17.5 18.5c10-2.5 19-2.5 29 0', 'red', 3.4) + O(32, 5.5, 2.6, 'red') })),
  '1f9d5 woman with a headscarf': one((skin) => bust({ skin, hair: 'none', top: 'blue', behind: P('M13.5 28c-1-15 6-23.5 18.5-23.5s19.5 8.5 18.5 23.5c0 8 3 14 5 19h-47c2-5 5-11 5-19z', 'purple.d'), hat: P('M15 27c-1-14 6-21 17-21s18 7 17 21c-.5 7 1 12 5 17c-6 9-35 11-44 0c4-5 5.5-10 5-17zM20 25c0 8.5 4.5 14.5 12 14.5s12-6 12-14.5c0-7.5-4.5-12-12-12s-12 4.5-12 12z', 'purple').replace('/>', ' fill-rule="evenodd"/>') + S('M20 44c8 5 18 4 27-3M24 49.5c7 1.5 12 1 17-1', 'purple.d', 2.2) })),
  ...signs('1f935', { p: 'person in a dinner jacket', m: 'man in a dinner jacket', w: 'woman in a dinner jacket' }, (o) => bust({ ...o, body: jacket('coal', bowTie({ p: 'teal', m: 'coal', w: 'red' }[o.who]), O(44.5, 51, 2.6, { p: 'teal', m: 'red', w: 'red' }[o.who])) })),
  ...signs('1f470', { p: 'person with a veil', m: 'man with a veil', w: 'woman with a veil' }, veil),
  '1f930 pregnant woman': one((skin) => waiting({ ...WHO.w, skin })), '1fac3 pregnant man': one((skin) => waiting({ ...WHO.m, skin })), '1fac4 pregnant person': one((skin) => waiting({ ...WHO.p, skin })),
  '1f931 breast-feeding': one((skin) => feeding({ ...WHO.w, top: 'pink', skin, who: 'p' }, false)),
  ...job('1f37c', { p: 'person feeding a baby', m: 'man feeding a baby', w: 'woman feeding a baby' }, (o) => feeding(o, true)),
};

/* ---------- Stories ---------- */
const santa = P('M16.5 18c0-9 6-15 15.5-15c9 0 17 5 21.5 15l-4 4.5c-1.5-4-3-6-5.5-7l1 3z', 'red') + S('M18.5 18.5q13.5-4 27 0', 'grey.l', 6.5) + O(52.5, 22.5, 4.2, 'grey.l');
const claus = (o) => bust({ ...o, low: 1, top: 'red', collar: S('M32 45v11.5', 'grey.l', 6) + (o.who === 'm' ? '' : S('M24.5 43.5q7.5 6 15 0', 'grey.l', 5)), hat: santa, cheek: 'red' });
const mask = (c) => P('M19 22.5c5-2.5 9-1.5 13 .5c4-2 8-3 13-.5c.5 5-2 9-6 9c-3 0-5-2-7-3.5c-2 1.5-4 3.5-7 3.5c-4 0-6.5-4-6-9z', c) + both(E(26.5, 26.5, 2.9, 2.9, 'cream')) + E(26.5, 26.7, 1.7, 2.2, 'ink') + E(37.5, 26.7, 1.7, 2.2, 'ink');
const cape = (c) => P('M22 41c-9 1-15 8-17 20h54c-2-12-8-19-17-20z', c);
const hero = (o) => bust({ ...o, behind: cape('red'), body: P('M13 61c0-12 6-19.5 19-19.5s19 7.5 19 19.5z', o.top), collar: S('M23 43q9 7 18 0', 'red.d', 4) + O(32, 55, 5.5, 'honey') + P('M33 51l-4 4.8h2.5l-.8 3.5 4.3-5h-2.6z', 'red'), face: mask('red'), eyes: '' });
const villain = (o) => bust({ ...o, low: 2, behind: cape('purple.d'), top: 'coal', body: P('M13 61c0-11 6-17.5 19-17.5s19 6.5 19 17.5z', 'coal'), collar: P('M23 42l-9 0 4-9 14 14 14-14 4 9-9 0-9 10z', o.accent), face: mask(o.accent), eyes: '', brows: 'cross', mouth: 'smirk', hat: P('M18 21c0-9 5-14 14-14s14 5 14 14c-9-5-19-5-28 0z', o.accent) + PS('M20 13c-4-1-6-4-6-8c2 2.5 5 3 9 4zM44 13c4-1 6-4 6-8c-2 2.5-5 3-9 4z', 'honey', 1.6) });
const mage = (o) => bust({ ...o, x: 28, low: 5, colour: o.who === 'm' ? 'white' : o.colour, collar: o.who === 'm' ? '' : tee('honey'), face: o.who === 'm' ? beard('grey.l', 12) : '', hat: P('M18 17c3-3 6-10 8-16c2-6 8-7 13-4c-3 0-4.5 2-3 6c1.5 5 4 11 10 14z', deep(o.top)) + P('M10 19.5c0-2.5 10-4.5 22-4.5s22 2 22 4.5s-9 2.5-22 2.5s-22 0-22-2.5z', deep(o.top) ) + S('M19.5 15.5q12.5-2.5 25 0', 'honey', 3) + O(31, 8, 1.8, 'honey') }) + S('M53 61l0-26', 'brown', 3.4) + O(53, 30, 5.5, 'blue.l') + O(53, 30, 3, 'blue') + fist(53, 51, o.skin, 4.5);
const wing = (a, c) => both(E(12, 24, 9.5, 15, a, -28) + E(13, 25, 5, 9.5, c, -28) + E(12, 45, 8, 9, a, 25));
const fairy = (o) => wing('blue', 'blue.l') + put(32, 35, .8, 0, bust({ ...o, top: { p: 'green', m: 'teal', w: 'pink' }[o.who], collar: P('M20 61l3-12 5 6 4-7 4 7 5-6 3 12z', { p: 'green.l', m: 'green.l', w: 'pink.l' }[o.who]), hat: [[21, 13], [27, 8.5], [36, 8], [43, 12.5]].map(([x, y], i) => O(x, y, 3.4, i % 2 ? 'honey' : 'red')).join('') })) + S('M56 58l-4-14', 'brown', 2.6) + star(51, 39, 6.5, 'honey') + fist(54, 53, o.skin, 3.8);
const vampire = (o) => bust({ ...o, colour: o.who === 'p' ? 'grey' : 'black', behind: P('M9 30c6 3 9 7 10 12h26c1-5 4-9 10-12l5 31h-56z', 'coal') + P('M14 36c4 3 6 6 7 10h22c1-4 3-7 7-10l3 25h-42z', 'red'), body: P('M12 61c0-11 7-18 20-18s20 7 20 18z', 'coal') + P('M26 43l6 17 6-17z', 'cream') , collar: bowTie('red', 48), mouth: S('M27 32.5q5 3.5 10 0', 'ink', 2) + P('M28 33.5h2.8l-1.4 3.5zM33.2 33.5h2.8l-1.4 3.5z', 'cream'), brows: 'cross', hat: o.who === 'm' ? P('M19 20c2-9 6-12 13-12s11 3 13 12l-7-5-6 5-6-5z', hairOf('black', o.skin)[0]) : '' });
const ears = ([b, d]) => both(P('M20 24c-6-3-10-7-13-13c-1 9 3 18 12 20z', d) + P('M20 25.5c-5-2-8-5-10.5-9.5c1 6 4.5 11 10.5 13z', b));
const elf = (o) => bust({ ...o, behind: '', colour: { p: 'orange', m: 'blond', w: 'red' }[o.who], top: { p: 'teal', m: 'green', w: 'green.d' }[o.who], collar: P('M20 43l12 8 12-8 3 2-15 12-15-12z', 'honey.d') + O(32, 52, 2.4, 'red'), hat: put(32, 27.5, .86, 0, move(0, 5, ears(o.skin))) + S('M20 18.5q12 4 24 0', 'honey', 2.2) + O(32, 20.5, 1.9, 'green.l') });
const genie = (c, o) => P('M19 42h26c4 7 1 11-5 12.5c-6 1.5-10 1.5-13 4c-1.5 1.5-3.5 3-6 2.5c-4-1-2-5 1-7c2-1.3 2-1.5 1-2.5c-4-3-6-5-4-9.5z', c === 'teal' ? 'blue.l' : c + '.l') + both(S('M14 42c-6-2-8-8-6-12', c + '.d', 9) + S('M14 41.5c-6-2-8-8-6-12', c, 6.6)) + P('M11 44c0-6 8-10 21-10s21 4 21 10c-6 5-12 7-21 7s-15-2-21-7z', c) + S('M20 48q12 6 24 0', 'honey', 4) + put(32, 24, .8, 0, move(0, 7, head({ skin: [c, c + '.d'], hair: 'none', colour: 'black', cheek: '', ...o }))) + O(8, 28, 4.5, c) + O(56, 28, 4.5, c) + both(S('M4.5 33.5h7', 'honey', 3));
const topknot = S('M32 8v-3', 'coal', 5) + O(32, 4.5, 3.6, 'coal') + S('M29 9.5h6', 'honey', 2.6);
const zombie = (o) => bust({ ...o, x: 28, skin: ['green.l', 'green'], top: { p: 'grey.d', m: 'brown', w: 'purple.d' }[o.who], colour: { p: 'grey', m: 'brown', w: 'coal' }[o.who], collar: P('M16 61l3-6 4 3 4-5 4 4 3-5 4 6 4-3 3 6z', 'grey.l'), eyes: O(26, 26.5, 4, 'cream') + O(38.5, 26.5, 3, 'cream') + O(26, 26.5, 1.5, 'ink') + O(38.5, 26.5, 1.5, 'ink'), mouth: S('M26.5 34.5h11M29 32.8v3.4M33 32.8v3.4', 'ink', 1.9), hat: S('M38 15l5 4M42 14.5l-2.5 5', 'wine', 1.9) }) + S('M45 56l8-9', deep({ p: 'grey.d', m: 'brown', w: 'purple.d' }[o.who]), 9) + put(54.5, 38.5, .36, 25, edged((c, w) => palm(c, w / .36), ['green.l', 'green'], 1.2));
const tail = (c) => P('M12 41c0 13 8 20 20 20c12 0 20-6 22-18l-7-1c-1 5.5-4 8-7 6.5c-2.5-1.5-2-4.5-2-7.5z', c) + P('M50.5 47c-8-2-10.5-9.5-9.5-16c4 1 7.5 3.5 9.5 7.5c2-4 5-6.5 9.5-7.5c1 6.5-1.5 14-9.5 16z', deep(c));
const mer = (o) => { const c = { p: 'purple', m: 'blue', w: 'teal' }[o.who]; return tail(c) + S('M22 48q3 2.5 6 0M31 48q3 2.5 6 0M26.5 54q3 2.5 6 0', deep(c), 2) + put(25, 22, .72, 0, bust({ ...o, colour: { p: 'purple', m: 'brown', w: 'red' }[o.who], body: P('M14 61c0-14 5-19.5 18-19.5s18 5.5 18 19.5z', o.skin[0]) + S('M22 51v9M42 51v9', o.skin[1], 2.2) + (o.who === 'm' ? S('M25.5 52.5q3 2 6 0M32.5 52.5q3 2 6 0', o.skin[1], 2.2) : P('M23 53c3-3.5 7-3 9 0c2-3 6-3.5 9 0c-.5 4-2.5 5.5-5 5.5h-8c-2.5 0-4.5-1.5-5-5.5z', o.who === 'w' ? 'pink' : 'honey.d')), hat: o.who === 'm' ? '' : star(43, 13, 6, 'orange') })) + S('M14 42h22', 'honey', 3); };
const stories = {
  '1f47c baby angel': one(([b, d]) => both(P('M20 46c-6-8-14-9-18-5c1 3 3 5 5 5.5c0 3 2 5 4.5 5c.5 3 4 5 8.5 4z', 'blue.l')) + P('M18 61c0-8 5-13 14-13s14 5 14 13z', 'grey.l') + put(32, 32.5, .78, 0, O(6.5, 30, 4.5, d) + O(57.5, 30, 4.5, d) + P('M7 27c0-14 10-22.5 25-22.5s25 8.5 25 22.5c0 15-10 24.5-25 24.5s-25-9.5-25-24.5z', b) + S('M31 13c-4-7 2.5-12 6.5-8c3 3.5-1 7-4 4.5', 'brown', 3.4) + E(15.5, 37, 4.2, 3, 'pink') + E(48.5, 37, 4.2, 3, 'pink') + S('M18 29q4 4.5 8 0M38 29q4 4.5 8 0', 'ink', 3) + S('M26.5 38.5q5.5 5 11 0', 'ink', 3)) + S('M18 7c0-2.5 6-4 14-4s14 1.5 14 4s-6 4-14 4s-14-1.5-14-4z', 'honey.d', 3)),
  '1f385 Father Christmas': one((skin) => claus({ skin, who: 'm', hair: 'short', colour: 'white', face: beard('grey.l', 5), mouth: 'open' })),
  '1f936 Mother Christmas': one((skin) => claus({ skin, who: 'w', hair: 'long', colour: 'white', face: glasses('blue.d') })),
  '1f9d1-200d-1f384 person dressed for Christmas': one((skin) => claus({ skin, who: 'p', hair: 'bob', colour: 'brown' })),
  ...signs('1f9b8', { p: 'superhero', m: 'man superhero', w: 'woman superhero' }, hero),
  ...signs('1f9b9', { p: 'supervillain', m: 'man supervillain', w: 'woman supervillain' }, (o) => villain({ ...o, accent: { p: 'purple', m: 'green.d', w: 'red.d' }[o.who] })),
  ...signs('1f9d9', { p: 'mage', m: 'man mage', w: 'woman mage' }, mage),
  ...signs('1f9da', { p: 'fairy', m: 'man fairy', w: 'woman fairy' }, fairy),
  ...signs('1f9db', { p: 'vampire', m: 'man vampire', w: 'woman vampire' }, vampire),
  ...signs('1f9dc', { p: 'merperson', m: 'merman', w: 'mermaid' }, mer),
  ...signs('1f9dd', { p: 'elf', m: 'man elf', w: 'woman elf' }, elf),
  ...signs('1f9de', { p: 'genie', m: 'man genie', w: 'woman genie' }, (o) => genie({ p: 'purple', m: 'blue', w: 'teal' }[o.who], { p: { hat: topknot }, m: { hat: topknot, face: P('M27 38.5h10l-5 7z', 'coal') }, w: { hair: 'long', hat: S('M20 15q12 5 24 0', 'honey', 2.6) } }[o.who]), {}, false),
  ...signs('1f9df', { p: 'zombie', m: 'man zombie', w: 'woman zombie' }, zombie, {}, false),
  '1f9cc troll': both(P('M16 27c-6-4-10-4-13-2c1 7 6 11 13 11z', 'green.d')) + P('M6 61c0-12 9-19 26-19s26 7 26 19z', 'brown') + S('M17 46l20 12', 'brown.d', 5) + pebble(32, 27, 20, 'green', 'green.d', 3) + P('M20 11c2-5 5-7 7-7l1 3 4-4 3 4 4-3c2 2 4 4 5 8c-8-3-16-3-24-1z', 'coal') + S('M18.5 19.5l9 3.5M45.5 19.5l-9 3.5', 'green.d', 4) + E(24.5, 25.5, 2.4, 3, 'ink') + E(39.5, 25.5, 2.4, 3, 'ink') + E(32, 30.5, 6, 4.6, 'green.d') + S('M22 38q10 4 20 0', 'ink', 2.6) + P('M23.5 38.5l2-6 3 6.5zM40.5 38.5l-2-6-3 6.5z', 'cream'),
  '1fac8 hairy creature': S('M13 32c-6 8-7 15-4 21M51 32c6 8 7 15 4 21', 'brown.d', 10) + S('M24.5 50v5.5M39.5 50v5.5', 'brown.d', 11) + P('M32 3.5c10 0 15 6 15.5 15c6 6 7 14 5 24l-5-2 1 9-6-2-2 7-8-4-8 4-2-7-6 2 1-9-5 2c-2-10-1-18 5-24c.5-9 5.5-15 14.5-15z', 'brown') + P('M22 20c0-6 5-7 10-4.5c5-2.5 10-1.5 10 4.5c0 8-4 12.5-10 12.5s-10-4.5-10-12.5z', 'brown.l') + E(27.5, 20.5, 1.9, 2.7, 'ink') + E(36.5, 20.5, 1.9, 2.7, 'ink') + E(32, 25, 2.6, 1.8, 'brown.d') + S('M28.5 28.8q3.5 2 7 0', 'ink', 1.9) + S('M25 39l3 3 3-3M34 44l3 3 3-3', 'brown.d', 2.4),
};

/* ---------- Being cared for ---------- */
const scissors = S('M37.5 14.5l15 8.5', 'grey.d', 3.6) + S('M36 25.5l17-6', 'grey', 3.6) + ring(56, 25.5, 3.9, 'red', 3) + ring(56.5, 16.5, 3.9, 'red', 3);
const resting = {
  ...signs('1f486', 'having a massage', (o) => move(0, 0, bust({ ...o, size: .9, eyes: 'shut', cheek: 'pink' })) + both(sleeve('M7 8.5l2 2.5', 'green', 7) + shutHand(14.5, 18, 138, o.skin, .33))),
  ...signs('1f487', 'having a haircut', (o) => put(29, 32, 1, 0, bust({ ...o, body: P('M5 61c1-13 9-19.5 27-19.5s26 6.5 27 19.5z', 'grey.l') + S('M17 52l-2 9M47 52l2 9', 'grey', 2), collar: tee(o.top) })) + move(0, -6.5, scissors)),
};

/* ---------- Moving about ---------- */
/** Signs that also face right: the same drawing turned round. */
const TURNED = '-200d-27a1';
const ways = (list) => Object.fromEntries(Object.entries(list).flatMap(([k, v]) => { const [, code, name] = k.match(/^(\S+) (.+)$/); return [[k, v], [`${code}${TURNED} ${name} to the right`, { ...v, draw: (skin) => flip(v.draw(skin)) }]]; }));
const suit = { p: { legs: 'brown' }, m: { legs: 'grey.d' }, w: { legs: 'blue.d' } };
const walk = (o) => figure({ ...o, head: [31, 13], body: [33, 27, 33, 37], far: { arm: [[33, 26], [25.5, 32], [19.5, 37]], leg: [[33, 39], [40, 47], [47, 54], [44, 57.5]] }, near: { arm: [[34, 26.5], [41.5, 32.5], [41, 41]], leg: [[33, 39], [28, 48], [23, 57], [17.5, 57.5]] } });
const run = (o) => figure({ ...o, head: [23, 13.5, -4], body: [29, 26, 34, 35.5], far: { arm: [[29, 26], [22, 33], [13, 31]], leg: [[34, 37], [44, 44], [55, 41], [56.5, 45]] }, near: { arm: [[31, 26], [42, 30.5], [47, 22.5]], leg: [[33, 37], [21, 41.5], [22.5, 53], [16, 56]] } });
const stand = (o) => figure({ ...o, front: true, head: [32, 12.5], body: [32, 27, 32, 38], bw: 14, far: {}, near: {} , mid: both(S('M28.5 40v16', o.legs, 6.6) + S('M28 58h-3', 'coal', 5)) + S('M32 40v3', deep(o.legs), 2) + PS('M32 27v10', o.top, 14) + both(arm([[24.5, 26.5], [20.5, 33], [20, 41]], deep(o.top), o.skin[0])) });
const kneel = (o) => figure({ ...o, head: [31, 16], body: [33, 30, 34, 41], near: { arm: [[34, 30], [31.5, 38], [24, 43]], leg: [[34, 44], [20, 54], [39, 57], [48, 56.5]] }, mid: '' });
const cane = (o) => S('M22 38l-13.5 20', 'grey', 3) + S('M11 54.5l-2.5 3.5', 'red', 3.2) + figure({ ...o, head: [37, 13], body: [39, 27, 39, 37], far: { leg: [[39, 39], [46, 47], [52, 54.5], [49, 57.5]] }, near: { arm: [[39.5, 27], [33, 35], [23, 37.5]], leg: [[39, 39], [34, 48], [30, 57], [24.5, 57.5]] } });
const wheel = (x, y, r, spokes = true) => (spokes ? S(`M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}`, 'grey', 1.8) : '') + ring(x, y, r, 'coal', 3.4) + O(x, y, 2.4, 'grey.d');
const seated = (o, [hx, hy]) => figure({ ...o, head: [hx, hy], body: [hx + 2, hy + 14, hx + 2.5, hy + 23.5], near: { arm: o.reach, leg: [[hx + 2.5, hy + 26], [hx - 11.5, hy + 27], [hx - 14, hy + 39], [hx - 20, hy + 40]] }, mid: o.mid ?? '' });
const powered = (o) => S('M46 21v22', 'coal', 5) + S('M46 42h-18', 'coal', 5) + seated({ ...o, reach: [[37, 29], [36, 36.5], [25, 36]] }, [34.5, 14.5]) + R(25.5, 45, 25, 8, 3, 'red') + S('M25.5 48l-6 7h-5', 'grey.d', 2.6) + S('M24 40v-5', 'coal', 3) + wheel(44, 54, 6, false) + wheel(28, 56, 4, false);
const manual = (o) => S('M46 22v18M46 23h5', 'grey.d', 3.4) + S('M27 42l-7 13h-6', 'grey.d', 2.6) + seated({ ...o, reach: [[36, 29], [42, 37], [36.5, 42]] }, [33, 14.5]) + wheel(41, 47.5, 12) + wheel(23.5, 57, 3, false);
const moving = {
  ...ways(signs('1f6b6', 'walking', walk, suit)),
  ...signs('1f9cd', 'standing', stand, suit),
  ...ways(signs('1f9ce', 'kneeling', kneel, suit)),
  ...ways(job('1f9af', { p: 'person with a guide cane', m: 'man with a guide cane', w: 'woman with a guide cane' }, cane, suit)),
  ...ways(job('1f9bc', { p: 'person in a powered wheelchair', m: 'man in a powered wheelchair', w: 'woman in a powered wheelchair' }, powered, suit)),
  ...ways(job('1f9bd', { p: 'person in a manual wheelchair', m: 'man in a manual wheelchair', w: 'woman in a manual wheelchair' }, manual, suit)),
  ...ways(signs('1f3c3', 'running', (o) => run({ ...o, shorts: true, shoe: 'red' }), { p: { legs: 'purple' }, m: { legs: 'grey.d' }, w: { legs: 'blue.d', top: 'pink' } })),
};

/* ---------- Sport and free time ---------- */
const ballet = one((skin) => { const o = { ...WHO.p, skin, hair: 'bob', colour: 'brown' }, [b, d] = skin;
  return S('M32 38l-13 9-6-7', d, 5) + S('M13.5 41l-2.5-4', 'pink', 5) + S('M32 38v17', b, 5.6) + S('M32 51v7.5', 'pink', 5) + S('M26 24c-7-3-9-12-1-18M38 24c7-3 9-12 1-18', b, 4.6) + smallHead(32, 15.5, { ...o, size: .5, hair: 'bun' }) + PS('M29 27h6l-1 8h-4z', 'pink', 6) + P('M14 37.5c4-4 11-5.5 18-5.5s14 1.5 18 5.5c1.5 2-1 4-3 3c-3 2.5-6 1-7.5 .5c-2.5 2-5 1.5-7.5 .5c-2.5 1-5 1.5-7.5-.5c-1.5 .5-4.5 2-7.5-.5c-2 1-4.5-1-3-3z', 'pink.l') + S('M22 36q10-3.5 20 0', 'pink', 2); });
const dancing = one((skin) => { const [b, d] = skin; return S('M36 26l10-8 1-11', d, 5) + S('M29 46l-6 11', d, 5) + S('M23.5 57l-5 .5', 'red.d', 4.6) + S('M39 46l3 11', b, 5.5) + S('M42 57l-5 1.5', 'red.d', 4.6)
  + P('M27 34h11c2 5 8 9 18 11c-1 6-7 8-12 6.5c-3 2.5-7 2.5-10 .5c-4 2-9 1.5-11-2c-3-1-3-4-1-6c3-3 4.5-6 5-10z', 'red') + P('M56 45c-1 6-7 8-12 6.5c-3 2.5-7 2.5-10 .5c-4 2-9 1.5-11-2c5 1 8 0 10-2c4 2.5 8 2 10.5-.5c4 1.5 8 1 12.5-2.5z', 'red.d') + PS('M30 28l6-1 0 8-6 0z', 'red', 6) + sideHead(28, 14.5, { skin, hair: 'bun', colour: 'brown', size: .56, tip: -6, hat: O(46, 21, 4.5, 'red') }) + S('M30 28l-10 6-7-7', b, 5.2); });
const disco = one((skin) => figure({ skin, hair: 'short', colour: 'brown', top: 'purple', legs: 'purple.d', long: true, head: [30, 13.5, -5], body: [33, 27, 34, 37], far: { arm: [[33, 27], [22, 22], [13, 9]], leg: [[34, 39], [41, 47], [47, 56], [43, 58]] }, near: { arm: [[35, 27], [45, 33], [39, 40]], leg: [[33, 39], [27, 47], [26, 56], [20, 57.5]] }, mid: P('M29 23l5 7 4-7z', 'honey') }));
const levitate = one((skin) => E(32, 58.5, 14, 2.6, 'grey') + figure({ skin, front: true, hair: 'short', colour: 'brown', top: 'coal', legs: 'coal', head: [32, 14], body: [32, 28, 32, 34], bw: 15, hat: P('M20 16c-1-10 3-13 7-13c2 0 3 1.5 5 1.5s3-1.5 5-1.5c4 0 8 3 7 13z', 'grey.d') + S('M20 15.5h24', 'red', 3.5) + S('M13 18.5h38', 'grey.d', 4.5), mid: S('M28.5 38v11M35.5 38v11', 'coal', 7) + S('M27.5 52.5h-1M36.5 52.5h1', 'brown.d', 5) + P('M28 21.5l4 11 4-11z', 'cream') + S('M32 25v6', 'red', 2.6) + S('M32 36v13', 'grey.d', 1.8) + both(S('M22.5 27.5v11', 'grey.d', 6.6) + S('M22.5 27.5v10.5', 'coal', 5) + O(22.5, 41.5, 2.8, skin[0])) }));
const steam = (o) => bust({ ...o, size: .9, eyes: 'shut', cheek: 'pink', body: P('M8 61c0-13 7-19.5 24-19.5s24 6.5 24 19.5z', o.skin[0]) + S('M12 57h40', o.top, 9), collar: '', hat: o.who === 'm' ? '' : P('M17 18c-1-10 5-15.5 15-15.5s16 5.5 15 15.5c-9-4.5-21-4.5-30 0z', o.top) + S('M19 16q13-5 26 0', deep(o.top), 2.4) }) + S('M8 32q-4-4 0-8t0-8M56 32q-4-4 0-8t0-8', 'blue', 3.2);
const climb = (o) => P('M3 5.5a2.5 2.5 0 0 1 2.5-2.5h11.5c3 3 1 7 4 10s0 8 3 11s-1 9 2 12s-1 9 1 13s-1 9 0 12h-21.5a2.5 2.5 0 0 1-2.5-2.5z', 'grey') + S('M12 14l-4 5M17 34l-6 5M10 50l6 3', 'grey.d', 2.6) + S('M41 40c4 8 1 14 4 21', 'orange', 2.6) + figure({ ...o, head: [37, 16], body: [40, 29, 41, 39], far: { arm: [[39, 28], [29, 24], [24, 11]], leg: [[41, 41], [31, 40], [30, 49], [26, 50]] }, near: { arm: [[41, 29], [31, 33], [26, 27]], leg: [[42, 41], [40, 50], [35, 58], [30, 58]] }, hat: P('M18 19c0-10 6-15 14.5-15s14.5 5 14 15z', 'red') + S('M17.5 19h29', 'red.d', 3) }) + S('M36.5 39.5h9', 'honey', 3);
const fencer = S('M28 23l-23-9', 'grey', 2.2) + S('M26 20.5l-2 5', 'honey', 3.2) + figure({ top: 'grey.l', legs: 'grey.l', long: true, shoe: 'coal', head: [37, 14, 0, 'back'], body: [38, 28, 41, 38], far: { arm: [[39, 28], [49, 24], [53, 14]], leg: [[42, 40], [51, 47], [59, 56], [55, 58]] }, near: { arm: [[37, 28], [32, 27], [26, 23]], leg: [[40, 40], [25, 43], [22, 55], [16, 57]] } }) + pebble(36.5, 13.5, 9.5, 'coal', 'coal', 0) + P('M36 4c5.5 0 10 3.5 10 9.5s-3.5 9.5-8 9.5c3-6 2-13-2-19z', 'grey') + S('M30.5 9v9M34.5 8v11', 'grey', 1.8) + S('M28 13.5h8', 'grey', 1.8);
const horse = one((skin) => S('M54 32c5 1 6 5 5.5 11', 'brown.d', 5) + S('M27 41l-12 1-6 7M47 41l10 5 1 8', 'brown.d', 4.6) + S('M24 41l-8 7 2 8M46 41l3 8 8 8', 'brown', 5) + S('M9 49l-1.5 2M18 56l-2 2M57 57l2.5 .5M58 54l1 2', 'coal', 4.6) + PS('M27 33h21l1 5h-23z', 'brown', 11) + S('M26 34l-9-13', 'brown', 9.5) + S('M15 19.5l-7 6.5', 'brown', 7) + S('M17.5 15v-3', 'brown', 4) + S('M20.5 14.5l9 13', 'brown.d', 4) + O(13.5, 19.5, 1.5, 'ink')
  + S('M9 25.5l9 2 9-3', 'coal', 1.9) + S('M34 32h11', 'blue', 6) + figure({ skin, hair: 'short', colour: 'brown', top: 'red', legs: 'grey.l', long: true, head: [31, 11.5, -8], body: [36, 23, 42, 27], bw: 10, near: { arm: [[36, 23], [31, 28], [24, 25]], leg: [[43, 28], [33, 31], [38, 38.5], [34, 39.5]] }, size: .5, hat: P('M17 19c0-10 6-15.5 15-15.5s16 5.5 15 16z', 'honey') + S('M13 19.5h33', 'honey.d', 3.4) }));
const snow = P('M2.5 45c18 1 39 6 59 14.5q0 2-2 2h-55q-2 0-2-2z', 'blue.l');
const goggles = S('M18 25h28', 'coal', 3) + R(16.5, 20.5, 21, 10, 4.5, 'orange');
const ski = (o) => flip(snow) + turnAt(-17, 32, 48, S('M7 46l3 2.5h43', 'red', 3.6) + figure({ ...o, long: true, head: [26, 12], body: [31, 24, 38, 31], far: { arm: [[31, 25], [24, 32], [17, 31]] }, near: { arm: [[32, 25], [28, 34], [19, 36]], leg: [[38, 33], [27, 38], [33, 45], [28, 46]] }, eyes: 'open', hat: P('M17 19.5c0-10 6-15.5 15-15.5s16 5.5 15 16z', 'honey') + goggles }) + S('M19 36l24 7M17 31l24 6', 'grey.d', 2.2));
const board2 = one((skin) => flip(snow) + turnAt(-17, 32, 48, S('M9 46.5c3 3 5 3 8 3h29c3 0 5 0 8-3', 'purple', 4.4) + figure({ skin, hair: 'short', colour: 'brown', top: 'teal', legs: 'coal', long: true, shoe: 'orange', head: [29, 12, -4], body: [32, 25, 34, 32], far: { arm: [[32, 25], [22, 24], [14, 19]], leg: [[34, 34], [25, 38], [23, 45], [20, 45.5]] }, near: { arm: [[33, 25], [43, 27], [51, 22]], leg: [[34, 34], [42, 38], [40, 45], [37, 45.5]] }, hat: P('M17 19.5c0-10 6-15.5 15-15.5s16 5.5 15 16z', 'red') + goggles })));
const golf = (o) => P('M3 57c12-3 46-3 58 0v3q0 1-1 1h-56q-1 0-1-1z', 'green') + O(12, 53.5, 2.8, 'cream') + ring(12, 53.5, 2.8, 'grey', 1) + S('M47 13l10 19', 'grey.d', 2.6) + S('M57 32l-4 3', 'coal', 4.4) + figure({ ...o, front: false, head: [29, 14], body: [33, 27, 36, 36], far: { arm: [[33, 27], [41, 21], [47, 14]], leg: [[36, 38], [41, 47], [43, 55], [39, 56.5]] }, near: { arm: [[34, 27], [44, 25], [48, 15]], leg: [[35, 38], [29, 46], [28, 55], [22, 56.5]] }, hat: P('M17 19c0-9 6-14 15-14s15.5 5 15 14z', 'grey.l') + S('M10 18.5h20', 'grey', 3.6) });
const surf = (o) => P('M2.5 47c10-4 16 4 26 2s18-9 24-19c5-8 8-6 9 0v27q0 4-4 4h-51q-4 0-4-4z', 'blue') + P('M52.5 30c5-8 8-6 9 0c-4-1-5 4-9 9c-7 9-16 15-26 15c-9 0-14-6-24-2v-5c10-4 16 4 26 2s18-9 24-19z', 'blue.l') + turnAt(-8, 28, 46, S('M9 45c3 3 5 3.5 9 3.5h22c3 0 5-.5 8-2.5', 'orange', 5) + figure({ ...o, shorts: true, shoe: o.skin[0], head: [24, 13], body: [28, 25.5, 31, 33], far: { arm: [[28, 26], [19, 27], [11, 22]], leg: [[31, 35], [23, 38], [22, 45], [19, 45]] }, near: { arm: [[30, 26], [39, 28], [46, 23]], leg: [[32, 35], [39, 39], [36, 45], [33, 45]] } }));
const waves = (y, c = 'blue') => P(`M2.5 ${y}q5-4 10 0t10 0 10 0 10 0 10 0 9 0v${61 - y - 4}q0 4-4 4h-51q-4 0-4-4z`, c);
const row = (o) => figure({ ...o, head: [35, 16], body: [38, 29, 38, 40], near: { arm: [[38, 30], [31, 36], [22, 35]] }, legs: o.legs }) + P('M5 39h54c-1 9-6 15-13 15h-27c-8 0-13-6-14-15z', 'brown') + S('M5.5 40h53', 'brown.d', 4) + waves(53) + S('M27 31l-10 20', 'honey.d', 3.4) + PS('M17 50l-4.5 6 3 1.5 4-6z', 'honey.d', 3) + fist(24, 36.5, o.skin, 3.4);
const swim = (o) => S('M47.5 50c1.5-15 0-31-6-38c-8-1.5-17 0-28 4.5', o.skin[1], 9) + S('M47.5 50c1.5-15 0-31-6-38c-8-1.5-17 0-28 4.5', o.skin[0], 6.6) + sideHead(26, 38, { ...o, size: .7, hat: P('M17 21c0-11 6-17 15.5-17c9.5 0 15 6.5 14.5 17c-.2 3-1 5-2 7c-4-4-6-6-9-9c-5 2.5-12 3-19 2z', o.top) }) + waves(47, 'blue.l') + waves(51.5);
const bounce = (o) => figure({ ...o, shorts: true, shoe: 'red', head: [34, 13], body: [37, 27, 40, 36], far: { arm: [[37, 27], [44, 32], [51, 27]], leg: [[40, 38], [47, 46], [54, 52], [52, 56]] }, near: { arm: [[37, 27], [28, 30], [19, 34]], leg: [[39, 38], [31, 44], [33, 56], [27, 57.5]] } }) + ball(14, 46.5, 8.5, 'orange', 'orange.d', 2) + S('M6.5 45q7.5 3 15 0M14 38v16', 'brown.d', 1.9) + S('M6 59h15', 'grey', 2.6);
const lift_ = (o) => S('M6 9h52', 'grey.d', 3.2) + both(R(3, 1.5, 5, 15, 2, 'coal') + R(9, 3.5, 4.5, 11, 2, 'red')) + both(S('M25.5 29l-8-7 3-12', o.skin[0], 5.2) + O(20.5, 9, 3.4, o.skin[0]) + S('M28.5 45l-7 5 1 8', o.skin[0], 5.8) + S('M22.5 58.5h-4', 'coal', 5)) + figure({ ...o, front: true, mouth: 'flat', head: [32, 20.5], body: [32, 33, 32, 40], bw: 14, size: .55, mid: S('M27.5 45h9M27.5 45l-3 2.3M36.5 45l3 2.3', o.legs, 7) + S('M26 40.5h12', 'honey.d', 3) });
const bikeFrame = (c) => wheel(14.5, 49, 10.5, false) + wheel(49.5, 49, 10.5, false) + S('M14.5 49l5-14.5M19 37h19.5M19.5 37.5l13.5 11.5h16.5l-11-12M33 49l6-14.5', c, 3) + S('M36 33.5h7', 'coal', 3.6) + S('M19.5 34.5l-5-2', 'coal', 3);
const rider = (o) => figure({ ...o, shorts: true, head: [25, 11.5], body: [32, 23, 39, 30], bw: 11, size: .55, near: { arm: [[32, 23], [25, 29.5], [15.5, 31.5]], leg: [[39, 32], [28, 38], [33.5, 50], [29, 51.5]] }, hat: P('M17 19c0-10 6-15.5 15.5-15.5s16.5 6 15.5 16c-9-2-22-2-31-.5z', o.cap ?? 'red') + S('M26 5.5l-2 12M35 5l1 12', deep(o.cap ?? 'red'), 2.6) });
const bike = (o) => bikeFrame(o.top === 'teal' ? 'red' : 'teal') + rider(o);
const mountain = (o) => P('M20 3l12 12 8-9 22 28v23q0 4-4 4h-40z', 'green.l') + P('M2.5 61v-3l59-20v19q0 4-4 4z', 'brown.d') + turnAt(-19, 32, 32, put(31, 27, .82, 0, bikeFrame('orange') + rider({ ...o, cap: 'honey' })));
const cart = (o) => { const [b, d] = o.skin; return turnAt(180, 32, 32, turnAt(-14, 32, 32, S('M33 24l10-7 6-11', d, 5.4) + S('M32 24l-9-8-8-9', b, 5.6) + S('M34 38l9 8 11 5', deep(o.legs), 7) + S('M32 38l-8 9-10 8', o.legs, 7) + S('M54 51l2.5-3.5M14 55l-3.5-2.5', 'coal', 5.2) + smallHead(32, 12.5, { ...o, size: .55 }) + PS('M32.5 26v10', o.top, 12))); };
const polo = (o) => S('M42 44c8-6 10-15 9-25', o.skin[1], 8.5) + S('M42 44c8-6 10-15 9-25', o.skin[0], 6.6) + ball(50, 12.5, 8.5, 'red', 'red.d', 2) + S('M43 11q7 4 14 0', 'cream', 2.2) + smallHead(25, 32, { ...o, size: .84, hat: P('M17 20c-1-10 5-16 15-16s16 6 15 16c-9-3.5-21-3.5-30 0z', o.top) + both(O(18.5, 27, 4.5, deep(o.top))) }) + waves(47, 'blue.l') + waves(52);
const hand_ = (o) => figure({ ...o, shorts: true, shoe: 'red', head: [27, 15, -6], body: [32, 28, 35, 36.5], far: { arm: [[32, 28], [22, 30], [14, 24]], leg: [[35, 38], [44, 43], [53, 38], [56, 41]] }, near: { arm: [[33, 28], [44, 24], [45, 14]], leg: [[34, 38], [26, 45], [30, 55], [25, 57.5]] } }) + ball(47, 9.5, 6.8, 'purple', 'purple.d', 1.8) + S('M42 8q4 4 10 2', 'cream', 1.9);
const juggle = (o) => put(32, 36.5, .84, 0, bust({ ...o, mouth: 'open' })) + both(sleeve('M16.5 56.5l-6-7', o.top, 7) + shutHand(9, 43.5, -40, o.skin, .28)) + [[8, 31, 'red'], [17, 14, 'green'], [32, 6.5, 'honey'], [47, 14, 'purple'], [56, 31, 'blue']].map(([x, y, c]) => ball(x, y, 4.7, c, deep(c), 1.4)).join('');
const lotus = (o) => figure({ ...o, front: true, eyes: 'shut', head: [32, 14.5], body: [32, 28, 32, 40], bw: 13, mid: S('M32 46l-20 7 22 3', o.legs, 7.5) + S('M34 46.5l18 6.5-20 3.5', deep(o.legs), 9.5) + S('M34 46.5l18 6.5-20 3.5', o.legs, 7.5) + both(E(28.5, 57.5, 4.5, 2.8, o.skin[0])) + both(S('M25 28l-7 10-5 8', o.skin[0], 5) + S('M25 28l-3.5 5', o.top, 6.6) + O(13, 46.5, 3.3, o.skin[0])) });
const bath = one((skin) => S('M53 32v-16c0-5 6-6 7-1', 'grey', 3.6) + smallHead(22, 23, { skin, hair: 'bun', colour: 'brown', size: .74 }) + curl([[33, 34, 5], [40, 31.5, 6], [47, 34, 5], [10, 34, 4.5], [24, 35.5, 4]]) + P('M4 36h56c0 12-5 20-13 20h-30c-8 0-13-8-13-20z', 'blue') + S('M4.5 36.5h55', 'blue.d', 4.6) + S('M17 57l-2.5 2.5M47 57l2.5 2.5', 'grey.d', 4.4) + O(47, 17, 3, 'blue.l') + O(41, 9.5, 4, 'blue.l'));
const curl = (l) => l.map(([x, y, r]) => O(x, y + .8, r + .8, 'blue.l') + O(x, y, r - .3, 'cream')).join('');
const sleepbed = one((skin) => R(3, 18, 5.5, 41, 2.5, 'brown.d') + R(55.5, 30, 5.5, 29, 2.5, 'brown.d') + R(5, 46, 54, 9, 2, 'brown') + PS('M10 36l14-1v10h-14z', 'grey.l', 6) + turnAt(-90, 22, 34, smallHead(22, 34, { skin, hair: 'short', colour: 'brown', size: .62, eyes: 'shut' })) + P('M29 47v-12c5-7 13-7 19-3c5 0 8 3 8 8v7z', 'teal') + P('M29 47v-12c1.5-2.5 4-4 6-4.7v16.7z', 'cream') + S('M36 40c6-2 12-2 19 1', 'teal.d', 2.2) + S('M35 6.5h7l-7 8h7M46 14h5l-5 6h5', 'blue', 2.8));
const active = {
  '1f9d1-200d-1fa70 ballet dancer': ballet, '1f483 woman dancing': dancing, '1f57a man dancing': disco, '1f574 person in a suit in the air': levitate,
  ...signs('1f9d6', 'in a steamy room', steam),
  ...signs('1f9d7', 'climbing', climb, suit),
  '1f93a person fencing': fencer,
  '1f3c7 horse racing': horse, '26f7 skier': ski({ skin: SKINS.honey, hair: 'long', colour: 'brown', top: 'red', legs: 'blue.d' }), '1f3c2 snowboarder': board2,
  ...signs('1f3cc', 'golfing', golf, suit), ...signs('1f3c4', 'surfing', surf, suit), ...signs('1f6a3', 'rowing a boat', row, { m: { top: 'red' } }), ...signs('1f3ca', 'swimming', swim, { p: { top: 'red' }, m: { top: 'green' } }),
  ...signs('26f9', 'bouncing a ball', bounce, suit), ...signs('1f3cb', 'lifting weights', lift_, suit), ...signs('1f6b4', 'cycling', bike, suit), ...signs('1f6b5', 'mountain biking', mountain, suit),
  ...signs('1f938', 'cartwheeling', cart, suit), ...signs('1f93d', 'playing water polo', polo), ...signs('1f93e', 'playing handball', hand_, suit), ...signs('1f939', 'juggling', juggle), ...signs('1f9d8', 'in the lotus position', lotus, suit),
  '1f6c0 person taking a bath': bath, '1f6cc person in bed': sleepbed,
};

/* ---------- Two together, and families ---------- */
const LOVE = { p: { ...WHO.p, top: 'teal' }, m: WHO.m, w: { ...WHO.w, colour: 'orange' } };
/** The second of two of the same kind has other hair and another top. */
const OTHER = { p: { hair: 'short', colour: 'brown', top: 'honey.d' }, m: { hair: 'swept', colour: 'black', top: 'green' }, w: { hair: 'long', colour: 'brown', top: 'red' } };
const two = (a, b) => [LOVE[a], a === b ? OTHER[b] : LOVE[b]];
const upright = (o, x) => put(x, 32, 1, 0, both(S('M28.5 40v15.5', o.legs, 6.4) + S('M28 57.5h-2', 'coal', 5)) + S('M32 41v2', deep(o.legs), 2) + PS('M32 28v9', o.top, 13) + smallHead(32, 13.5, { ...o, size: .58 }));
const holding = (a, b) => (s, t) => { const o = { ...a, skin: s, legs: 'blue.d' }, u = { ...b, skin: t, legs: 'grey.d' };
  return upright(o, 17.5) + upright(u, 46.5) + arm([[11.5, 27.5], [7, 34], [7.5, 41]], a.top, s[0]) + arm([[52.5, 27.5], [57, 34], [56.5, 41]], b.top, t[0]) + arm([[23, 27.5], [27.5, 34], [32, 40]], a.top, s[0]) + arm([[41, 27.5], [36.5, 34], [32, 40]], b.top, t[0]) + O(31, 40.5, 3, s[0]) + O(33.5, 40, 2.7, t[0]); };
const heartTwo = (a, b) => (s, t) => flip(put(17, 40.7, .7, 0, bust({ ...b, skin: t, eyes: 'happy' }))) + put(17, 40.7, .7, 0, bust({ ...a, skin: s, eyes: 'happy' })) + heart(32, 11.5, 17, 'red');
const kisser = (o, skin) => flip(P('M34 61c0-10 5-15 15-15s12.5 5 12.5 15z', o.top) + S('M47 46l-1-6', skin[1], 8) + sideHead(43.5, 33.5, { ...o, skin, size: .82, eyes: 'shut', mouth: 'kiss' }));
const kissing = (a, b) => (s, t) => flip(kisser(b, t)) + kisser(a, s) + heart(32, 9.5, 13, 'red');
const wrestler = (o, skin) => S('M24 29l11 2 7 5', skin[1], 5.2) + figure({ ...o, skin, head: [22, 18, 0, 'back'], body: [20, 29, 13, 38], bw: 11, shorts: true, legs: deep(o.top), far: { leg: [[13, 41], [22, 47], [21, 56.5], [26, 57.5]] }, near: { leg: [[13, 41], [10, 49], [5, 56.5], [10, 57.5]] } }) + flip(sideHead(41.5, 17.5, { ...o, skin, size: .58, mouth: 'flat' })) + S('M20 28.5l8 9 9-2', skin[0], 5.4);
const wrestling = (a, b) => (s, t) => flip(wrestler(b, t)) + wrestler(a, s);
const rabbit = (o, skin) => both(S('M28 9l-3-9.5', 'coal', 6) + S('M27.8 8l-2.5-7', 'pink', 2.2)) + S('M26 28l-9-3-2-9', skin[1], 5) + S('M30 42l-7 6 5 9', skin[1], 5.6) + S('M28 57.5h-4', 'coal', 4.6) + S('M34 42l1 15', skin[0], 5.8) + S('M35.5 57.5h-4', 'coal', 4.6) + PS('M32 28v10', o.top, 12) + S('M28.5 26.5l3.5 2 3.5-2', 'cream', 2.4) + smallHead(32, 15.5, { ...o, skin, size: .55 }) + S('M37 28l7 6-6 6', skin[0], 5);
const rabbits = (a, b) => (s, t) => put(46.5, 34, .92, 0, rabbit({ ...b, top: 'coal' }, t)) + put(18, 34, .92, 0, rabbit({ ...a, top: a.top === 'honey.d' ? 'red' : a.top }, s));
const of = { p: '1f9d1', m: '1f468', w: '1f469' };
const together = {};
for (const [a, b, sign, name] of [['p', 'p', null, 'people holding hands'], ['w', 'w', '1f46d', 'women holding hands'], ['w', 'm', '1f46b', 'woman and man holding hands'], ['m', 'm', '1f46c', 'men holding hands']])
  Object.assign(together, pair(name, { first: of[a], second: of[b], join: '1f91d', sign: sign ?? undefined }, holding(...two(a, b))));
for (const [a, b, name] of [['p', 'p', ''], ['w', 'm', ': woman, man'], ['m', 'm', ': man, man'], ['w', 'w', ': woman, woman']]) {
  Object.assign(together, pair('kiss' + name, { first: of[a], second: of[b], join: '2764-200d-1f48b', sign: name ? undefined : '1f48f' }, kissing(...two(a, b))));
  Object.assign(together, pair('couple with a heart' + name, { first: of[a], second: of[b], join: '2764', sign: name ? undefined : '1f491' }, heartTwo(...two(a, b))));
}
for (const [a, end, name] of [['p', '', 'people'], ['m', '-200d-2642', 'men'], ['w', '-200d-2640', 'women']]) {
  Object.assign(together, pair(name + ' with rabbit ears', { first: of[a], second: of[a], join: '1f430', sign: '1f46f' + end }, rabbits(...two(a, a))));
  Object.assign(together, pair(name + ' wrestling', { first: of[a], second: of[a], join: '1faef', sign: '1f93c' + end }, wrestling({ ...LOVE[a], top: 'red' }, { ...OTHER[a], top: 'blue' })));
}

const tall = (c, end) => P(`M8 ${end}v${61 - end}c0-13 7-19.5 24-19.5s24 6.5 24 19.5v${end - 61}z`, c);
const member = (o, x, y, size) => put(x, y, size, 0, bust({ ...o, body: tall(o.top, 32 + (61 - y) / size) }));
const FOLK = { m: { hair: 'short', colour: 'brown', top: 'blue' }, w: { hair: 'long', colour: 'orange', top: 'green' }, M: { hair: 'swept', colour: 'black', top: 'red' }, W: { hair: 'long', colour: 'brown', top: 'purple' },
  b: { hair: 'swept', colour: 'brown', top: 'honey.d' }, g: { hair: 'bunches', colour: 'brown', top: 'pink' }, B: { hair: 'short', colour: 'orange', top: 'teal' }, G: { hair: 'bunches', colour: 'orange', top: 'purple.l' }, p: { hair: 'bob', colour: 'orange', top: 'teal' }, P: { hair: 'short', colour: 'black', top: 'purple' }, c: { hair: 'bob', colour: 'brown', top: 'honey.d' } };
/** Who is in it, as letters: grown-ups first. */
const family = (big, small) => {
  const [a, b] = big, [c, d] = small;
  const back = b ? member(FOLK[a], 20, 23.5, .7) + member(FOLK[b], 44, 23.5, .7) : member(FOLK[a], d ? 32 : 24, 26.5, .84);
  return back + (d ? member(FOLK[c], b ? 20 : 16, 46, .5) + member(FOLK[d], b ? 44 : 48, 46, .5) : member(FOLK[c], b ? 32 : 47, 45, .55));
};
const families = {}, KIN = { m: ['1f468', 'man'], w: ['1f469', 'woman'], b: ['1f466', 'boy'], g: ['1f467', 'girl'] };
for (const big of ['mw', 'mm', 'ww', 'm', 'w']) for (const small of ['b', 'g', 'gb', 'bb', 'gg']) {
  const all = [...big, ...small], again = (s) => (s[0] === s[1] ? s[0] + s[0].toUpperCase() : s);
  families[`${all.map((k) => KIN[k][0]).join('-200d-')} family: ${all.map((k) => KIN[k][1]).join(', ')}`] = family(again(big), again(small));
}
/** The plain signs: a person as two shapes. */
const plain = (x, h, c, w = 13) => O(x, 61 - h + w * .46, w * .46, c) + P(`M${x - w / 2} ${61 - h + w * 1.55}a${w / 2} ${w / 2} 0 0 1 ${w} 0v${h * .3}h-${w * .16}v${h * .7 - w * 1.55 - 2}a2 2 0 0 1-2 2h-${w * .68 - 4}a2 2 0 0 1-2-2v-${h * .7 - w * 1.55 - 2}h-${w * .16}z`, c);
const shadow = (c) => P('M32 5c8.5 0 13.5 6 13.5 14.5s-5.5 16-13.5 16s-13.5-7.5-13.5-16s5-14.5 13.5-14.5zM7 61c0-14 8-21.5 25-21.5s25 7.5 25 21.5z', c);
const foot = (c) => P('M31 20c7 0 11 5 10.5 12c-.4 5-3.5 8-3.5 13c.3 4 1.5 6 1 10c-.5 4-3.5 6-7 6c-4.5 0-7-3.5-7-8c0-5 1.5-9-.5-14c-2.5-7-1.5-19 6.5-19z', c) + E(25, 12, 4, 5.2, c, -10) + O(32.5, 12.3, 2.9, c) + O(38.3, 14.3, 2.6, c) + O(42.8, 18, 2.3, c) + O(45.5, 22.7, 2, c);
const others = {
  '1f5e3 speaking head': P('M24 4.5c12 0 20 7 21 17l5.5 8.5c.8 1.3 0 2.5-1.5 2.7l-2.5 .3-.5 3.5-9 2 9 2.5c-.2 5-1.5 8.5-6 8.5h-5c-1.5 0-2 1-2 2.5v5c0 2.5-1 4-3.5 4h-19c-3 0-4.5-2-4-5c1-5 .5-9-2-13c-2.5-4.5-4-9-4-15c0-14 10-23.5 23.5-23.5z', 'grey.d') + marks('M53 36l6.5-2.5M53 41.5h7.5M52 47l6 3', 'orange', 3.2),
  '1f464 bust in silhouette': shadow('grey.d'),
  '1f465 busts in silhouette': put(42, 31, .74, 0, shadow('grey')) + put(24.5, 34, .93, 0, shadow('grey.d')),
  '1fac2 people hugging': O(41, 14, 9.5, 'purple') + P('M20 61v-18c0-9 6-16 16-16h9c9 0 14.5 6 14.5 15v19z', 'purple') + O(23, 20, 9.5, 'blue') + P('M4.5 61v-15c0-8 5-13 13-13h11c8 0 13 5 13 13v15z', 'blue') + S('M57 41l-19 8.5h-21', 'purple.d', 9.5) + S('M56 40.5l-18 8h-21', 'purple', 7) ,
  '1f46a family': family('pP', 'c'),
  '1f9d1-200d-1f9d1-200d-1f9d2 family: adult, adult, child': plain(14, 56, 'teal', 17) + plain(50, 56, 'purple', 17) + plain(32, 36, 'orange', 13),
  '1f9d1-200d-1f9d1-200d-1f9d2-200d-1f9d2 family: adult, adult, child, child': plain(9, 54, 'teal', 13) + plain(24.5, 36, 'orange', 11.5) + plain(39.5, 36, 'red', 11.5) + plain(55, 54, 'purple', 13),
  '1f9d1-200d-1f9d2 family: adult, child': plain(20, 57, 'teal', 20) + plain(45.5, 38, 'orange', 15),
  '1f9d1-200d-1f9d2-200d-1f9d2 family: adult, child, child': plain(32, 57, 'teal', 19) + plain(12, 37, 'orange', 14) + plain(52, 37, 'red', 14),
  '1f463 footprints': put(17.5, 36.5, .9, -4, move(3, 0, flip(foot('brown')))) + put(46.5, 27.5, .9, 4, move(-3, 0, foot('brown'))),
  '1fac6 fingerprint': S('M9 27c2-13 11-22 23-22s22 8 23.5 22M8.5 38c0 5 1 8 2.5 11.5M55.5 35c.5 7-.5 13-3.5 19M17 52c-2-6-2.5-12-2-20c1-11 7.5-18.5 17-18.5s16.5 7.5 17 18.5c.4 9-.5 17-4 26M24.5 58.5c-2.5-9-3.5-16-2.5-26c.8-7 4.5-11 10-11s9.5 4 10 11c.6 10-.5 18-4.5 28M31.5 60c-2.5-9-3.5-16-3-26c.4-7 6.5-7 7 0c.4 6 0 10-1 15', 'purple', 3.4),
};

// Drawings whose hands, hats or things reach past the edge, with the box they fill (look.mjs says what it is). They
// are made to fit, and stand in the middle.
const FITS = [
  ['1f466', 8, 1.7, 56, 61], ['1f475', 8, 1.5, 56, 61], ['1f481', 3, 7, 64.8, 61], ['1f647-200d-2640', 3.5, 18, 60.5, 64.5], ['1f937', .7, 9, 63.3, 61], ['1f373', 4, 3.7, 60.5, 63], ['1f3a4', 8, 4.5, 61.3, 61], ['1f977', 7, 3, 57.8, 62.3],
  ['1f931', 8.2, 2.7, 51.8, 62.5], ['1f37c', 8.2, 2.5, 66, 62.5], ['1f9d9', 4, .2, 58.5, 62.8], ['1f9da', 1, 10, 63, 60], ['1f9dc', 11, 2, 60.3, 61], ['1f9df', 4, 4.5, 65.3, 61],
  ['1f6b6', 14.7, 0, 50.5, 60.5], ['1f9cd', 17.5, 0, 46.5, 60.5], ['1f9af', 6.7, 0, 55.5, 60.5], ['1f9bc', 11.7, 1.5, 51.8, 61.8], ['1f9bd', 10.2, 1.5, 54.8, 61.8], ['1f3c3', 10.5, .5, 59.3, 59], ['1f57a', 9.7, 1, 50.5, 60.8], ['1f574', 18, .7, 46, 61.3],
  ['1f9d7', 3, 3, 49.5, 62.3], ['1f93a', 3.7, 4, 62.5, 60.8], ['1f3c7', 4.5, .7, 62.3, 60.5], ['1f3cc', 3, 1, 61, 61], ['1f3c4', 2.5, .7, 61.5, 61], ['26f9', 4.7, 0, 56.8, 60.5], ['1f3cb', 3, 1.5, 61, 61], ['1f6b4', 2.2, -.5, 61.8, 61.3],
  ['1f938', 1.7, 1.7, 57.3, 64], ['1f93e', 11.5, 2, 58.8, 60.3], ['1f939', 1.2, 1.7, 62.8, 61.5], ['1f91d', 4.5, 1, 59.5, 60], ['1f46d', 4.5, 1, 59.5, 60], ['1f46b', 4.5, 1, 59.5, 60], ['1f46c', 4.5, 1, 59.5, 60], ['1f430', 0, 1.2, 59.8, 59.8], ['1f46f', 0, 1.2, 59.8, 59.8],
  ['2764', 0, 3.5, 64, 61], ['1f491', 0, 3.5, 64, 61], ['1f48f', 0, 3.5, 64, 61], ['1f5e3', .5, 4.5, 62.3, 61], ['1f465', 1, 8.7, 60.5, 61], ['1f463', 5.5, 4, 58.5, 62.5], ['1fac6', 6.7, 3.2, 57.5, 62.3],
];
const everyone = { ...ages, ...gestures, ...jobs, ...royal, ...care, ...stories, ...resting, ...moving, ...active, ...together, ...families, ...others };
for (const [key, v] of Object.entries(everyone)) {
  const parts = key.split(' ')[0].split('-'), code = parts.filter((x) => !/^1f3f[b-f]$/.test(x)).join('-');
  const box = FITS.find(([c]) => code === c) ?? FITS.find(([c]) => c !== '1f466' && !c.includes('-') && parts.includes(c));
  if (!box) continue;
  let [, l, t, r, b] = box;
  if (parts.at(-1) === '27a1') [l, r] = [64 - r, 64 - l];
  const make = (s) => fit(s, l, t, r, b);
  everyone[key] = typeof v === 'string' ? make(v) : { ...v, draw: (skin) => make(v.draw(skin)) };
}
export default everyone;
