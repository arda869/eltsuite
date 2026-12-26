import { P, S, R, O, E, PS, person, put, palm, lifted, move, flip, ring, turnAt, SKINS, marks } from '../kit.mjs';
import { both, bust, shoulders, head, beard, hairOf, sleeve, fist, open, shutHand, job, signs, one, deep, WHO } from './parts-people.mjs';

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
const pilot = (o) => bust({ ...o, low: 4.5, top: 'blue.d', collar: P('M25 42l7 19 7-19-3-1.5h-8z', 'cream') + tie(o.top === 'blue' ? 'coal' : o.top, 56) + S('M12.5 48l7-3.5M51.5 48l-7-3.5', 'honey', 2.6), hat: peaked('grey.l', 'blue.d', S('M27.5 16.5q4.5 3 9 0', 'honey', 2.4) + O(32, 17, 2.3, 'honey')) });
const astronaut = (o) => P('M6 61c0-13 8-17 26-17s26 4 26 17z', 'grey.l') + R(26, 52, 12, 7, 2, o.top) + O(29.5, 55.5, 1.3, 'cream') + O(34.5, 55.5, 1.3, 'cream') + S('M13.5 52v9M50.5 52v9', 'grey', 2) + O(32, 27, 24, 'grey') + O(32, 26, 24, 'grey.l') + O(32, 26.5, 19, 'blue.d') + put(32, 29.5, .78, 0, move(0, 7, head(o))) + S('M17.5 45.5q14.5 7 29 0', o.top, 4) + O(8.5, 27, 3.5, o.top) + O(55.5, 27, 3.5, o.top);
const fire = (o) => bust({ ...o, low: 3, body: shoulders('coal', 3), collar: S('M13.5 54.5h37', 'honey', 3.6) + P('M23 42l9 6 9-6 2.5 3-11.5 8-11.5-8z', o.top), hat: P('M17 18c0-10 6-14.5 15-14.5s15 4.5 15 14.5z', 'red') + S('M32 4v12', 'red.d', 3) + P('M9 20.5c4-4 13-5 23-5s19 1 23 5c-6 2-14 1-23 1s-17 1-23-1z', 'red.d') + P('M26.5 8.5h11v6c0 3-2.5 4.5-5.5 5.5c-3-1-5.5-2.5-5.5-5.5z', 'honey') });
const police = (o) => bust({ ...o, low: 4.5, top: 'blue', collar: P('M25 42l7 6 7-6 3.5 2-6 9-4.5-4-4.5 4-6-9z', 'blue.d') + tie('coal', 56) + PS('M44 50l3 1.2v3.3l-3 2.5-3-2.5v-3.3z', 'honey', 2) + S('M14 47.5l5-2.5M50 47.5l-5-2.5', 'blue.d', 2.6), hat: peaked('blue.d', 'blue', PS('M32 9l4 1.5v4l-4 3.5-4-3.5v-4z', 'honey', 2)) });
const lens = S('M51.5 48l5 9', 'brown.d', 5) + O(47, 39, 10.5, 'coal') + O(47, 39, 7.5, 'blue.l') + S('M43 38q.5-3 3.5-3.5', 'cream', 2);
const detective = (o) => bust({ ...o, x: 27, low: 2, top: 'brown', eyes: 'side', collar: P('M24 42l8 11 8-11 5 3-7 13-6-4-6 4-7-13z', 'brown.d') + tie(o.top, 58), hat: P('M18.5 17c0-9 3-13.5 7.5-13.5c2.5 0 4 1.5 6 1.5s3.5-1.5 6-1.5c4.5 0 7.5 4.5 7.5 13.5z', 'brown') + S('M19 14.5h26', o.top, 4) + P('M9 19.5c3-3 13-4 23-4s20 1 23 4c-6 3-14 2-23 2s-17 1-23-2z', 'brown.d') }) + lens + fist(54.5, 53.5, o.skin, 4.6);
const guard = (o) => bust({ ...o, low: 8, body: shoulders('red', 8) + S('M12.5 55l6-3.5M51.5 55l-6-3.5', 'honey', 3) + O(32, 58, 1.8, 'honey'), collar: S('M25 43.5q7 3.5 14 0', 'coal', 3.6), face: S('M19.5 26c.5 7.5 6 10.5 12.5 10.5s12-3 12.5-10.5', 'coal', 1.8), hat: P('M16.5 21.5c-3-16 1-26 15.5-26s18.5 10 15.5 26c-5-2.5-10-3.5-15.5-3.5s-10.5 1-15.5 3.5z', 'coal') });
const katana = S('M47 40l9-14', 'grey', 4) + S('M45 45l4-7', 'coal', 5) + S('M44 36.5l8 5', 'honey.d', 3);
const ninja = one(([b]) => move(-1, -21, katana) + P('M8 61c0-13 7-19.5 24-19.5s24 6.5 24 19.5z', 'coal') + S('M22 45l19 16M42 45l-19 16', 'grey.d', 2.4) + P('M14 26c0-13 6-21 18-21s18 8 18 21c0 12-6 19-18 19s-18-7-18-19z', 'coal') + P('M17 23.5c4-3 9-4 15-4s11 1 15 4c1 6-1 9.5-3 10.5c-8-2-16-2-24 0c-2-1-4-4.5-3-10.5z', b) + S('M16 17.5q16-5 32 0', 'red', 4.5) + S('M48 17.5l8-3M48 18.5l8 3.5', 'red', 3.4) + E(25.5, 26.5, 2.2, 2.8, 'ink') + E(38.5, 26.5, 2.2, 2.8, 'ink') + S('M21.5 21.5l6.5 1.5M42.5 21.5l-6.5 1.5', 'ink', 2.2));
const builder = (o) => bust({ ...o, low: 1, body: shoulders(o.top, 1) + P('M17 46l7-3.5 8 9.5 8-9.5 7 3.5v15h-30z', 'orange'), collar: S('M22.5 45v15M41.5 45v15', 'green.l', 3.4) + S('M18 56h28', 'green.l', 3.4), hat: hard('orange') });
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

export default {
  ...ages, ...gestures, ...jobs,
  '1f468-200d-1f469-200d-1f467 family': R(3, 52, 34.6, 9, 0, 'blue') + R(26.4, 52, 34.6, 9, 0, 'green') + put(20.3, 32.5, .72, 0, person({ hair: 'short', colour: 'brown', top: 'blue' })) + put(43.7, 33.5, .72, 0, person({ hair: 'long', colour: 'orange', top: 'green' })) + put(32, 45, .55, 0, person({ hair: 'bunches', colour: 'brown', top: 'pink' })),
};
