import { P, S, O, flag, on, bar, badge, star, turnAt } from '../kit.mjs';

// The Union Flag's diagonals: a band along a line from the middle towards a corner, `a` to `b` px to its left.
const arm = (x, y, a, b, fill) => {
  const l = Math.hypot(x - 29, y - 20), ux = (x - 29) / l, uy = (y - 20) / l, far = l + 6;
  const at = (t, o) => [29 + ux * t + uy * o, 20 + uy * t - ux * o];
  return on([at(0, a), at(far, a), at(far, b), at(0, b)], fill);
};
const petal = P('M0-1.5c-4-2-6.5-6.5-5-11c1-3 4.5-4.5 8-3.5c-1.5 2.5-.5 4.5 1 6.5c2 3-.5 7-4 8z', 'cream') + S('M-.3-4c-1.7-2-2.2-4-1.7-6.5', 'red', 1);

export default {
  '1f1ec-1f1e7 United Kingdom': flag('blue.d',
    arm(0, 0, -3.8, 3.8, 'cream'), arm(58, 0, -3.8, 3.8, 'cream'), arm(0, 40, -3.8, 3.8, 'cream'), arm(58, 40, -3.8, 3.8, 'cream'),
    arm(0, 0, 0, 2.7, 'red'), arm(58, 0, 0, 2.7, 'red'), arm(0, 40, 0, 2.7, 'red'), arm(58, 40, 0, 2.7, 'red'),
    bar(22.5, 0, 13, 40, 'cream'), bar(0, 13.5, 58, 13, 'cream'), bar(25, 0, 8, 40, 'red'), bar(0, 16, 58, 8, 'red')),
  '1f1f9-1f1f7 Türkiye': flag('red', badge(21, 20, O(0, 0, 11, 'cream') + O(2.8, 0, 8.8, 'red')), badge(35.5, 20, star(0, 0, 6, 'cream', { inner: .4, soft: 0, from: 180 }))),
  '1f1ed-1f1f0 Hong Kong': flag('red', badge(29, 21, ...[0, 72, 144, 216, 288].map((a) => turnAt(a, 0, 0, petal)))),
  '1f1e7-1f1f7 Brazil': flag('green', on([[4.5, 20], [29, 4], [53.5, 20], [29, 36]], 'honey'), badge(29, 20, O(0, 0, 9.5, 'blue.d') + S('M-8.5-2.5q9.5-1 16.5 5.5', 'cream', 2.2) + S('M-3 4v.1M1.5 5.5v.1M-5 1.5v.1M3-5v.1', 'cream', 1.5))),
};
