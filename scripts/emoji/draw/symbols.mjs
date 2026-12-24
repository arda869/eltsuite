import { P, S, O, R, heart, lifted, star, sparkle, turn, put, move } from '../kit.mjs';

const big = (c) => lifted((k) => heart(32, 32, 58, k), [c, c + '.d'], 2.5);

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
  '2753 question mark': lifted((c) => S('M18.5 21c0-8.5 5.5-13.5 13.5-13.5s13.5 5 13.5 12.5c0 9-13 9.5-13 20', c, 9.5) + O(32.5, 53, 5.7, c), ['red', 'red.d'], 2),
};
