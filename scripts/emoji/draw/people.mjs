import { P, S, R, PS, person, put, palm, lifted, move } from '../kit.mjs';

// Everyone here takes a skin tone: the drawing asks for it, so all five come from the same line.
const hand = (draw) => ({ draw, tones: false });
const board = R(3, 4, 58, 42, 5, 'brown') + R(6.5, 7.5, 51, 35, 2.5, 'green.d') + S('M12 24l4.5-11 4.5 11M13.5 20.5h6M12 31h9M12 36h6', 'cream', 2.4);
const teacher = (looks) => ({ draw: (skin) => board + put(39.5, 34.3, .92, 0, person({ skin, ...looks })) });
const shirt = P('M25 42.5l7 9 7-9 4 2-6.5 11.5-4.5-4.5-4.5 4.5-6.5-11.5z', 'cream');

export default {
  '1f469-200d-1f3eb woman teacher': teacher({ hair: 'long', colour: 'brown', top: 'purple' }),
  '1f468-200d-1f3eb man teacher': teacher({ hair: 'short', colour: 'brown', top: 'blue', collar: shirt }),
  '1f9d1-200d-1f3eb teacher': teacher({ hair: 'bob', colour: 'orange', top: 'teal' }),
  '1f9d1-200d-1f393 learner in a graduation cap': hand((skin) => person({ skin, hair: 'bob', colour: 'brown', top: 'blue.d', collar: P('M20.5 43l11.5 15.5 11.5-15.5-4.5-1-7 9-7-9z', 'honey'),
    over: P('M18 12.5h28v7c-8-3.5-20-3.5-28 0z', 'blue.d') + PS('M32 4.5l24 7.5-24 7.5-24-7.5z', 'blue', 2.5) + S('M32 12l19 4v10', 'honey', 2.4) + R(48.5, 24, 5, 7, 1.5, 'honey') })),
  '1f64b person raising a hand': hand((skin) => put(31, 33.5, .95, 0, lifted((c) => put(53.5, 18.5, .42, 4, palm(c)), skin, 1.2) + move(-6, 0, person({ skin, hair: 'bob', colour: 'brown', top: 'red' })) + S('M52.8 34.5l-8.3 15.5', 'red', 9.5) + S('M43.5 45l-3 8', 'red.d', 2))),
  '1f468-200d-1f469-200d-1f467 family': R(3, 52, 34.6, 9, 0, 'blue') + R(26.4, 52, 34.6, 9, 0, 'green') + put(20.3, 32.5, .72, 0, person({ hair: 'short', colour: 'brown', top: 'blue' })) + put(43.7, 33.5, .72, 0, person({ hair: 'long', colour: 'orange', top: 'green' })) + put(32, 45, .55, 0, person({ hair: 'bunches', colour: 'brown', top: 'pink' })),
};
