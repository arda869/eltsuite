// The line pictures of Secret picture: our own, each drawn in one line on the crossings of a small grid. Pure.
//
// line: the points in the order they are said, “across,up” from the bottom left. A point may be passed twice.
// more: small finishing touches (an eye, a window) that nobody has to say: they appear when the picture is finished.
// names: what a guess may call it, the first one being its name.
export type LinePicture = { id: string; level: 1 | 2 | 3; names: string[]; line: string; more?: string[] };
export type Point = [number, number];
export const pointsOf = (line: string): Point[] => line.trim().split(/\s+/).filter(Boolean).map((p) => p.split(',').map(Number) as Point);
export const lineOfPoints = (points: readonly Point[]) => points.map((p) => p.join(',')).join(' ');
export const sizeOfLine = (line: string): Point => { const p = pointsOf(line); return [Math.max(0, ...p.map((x) => x[0])) + 1, Math.max(0, ...p.map((x) => x[1])) + 1]; };

const P = (level: 1 | 2 | 3, names: string, line: string, more?: string): LinePicture => ({ id: names.split('|')[0].replace(/\W+/g, '-').toLowerCase(), level, names: names.split('|'), line, ...(more ? { more: more.split(' / ') } : {}) });
export const LINE_PICTURES: LinePicture[] = [
  // Numbers, letters and shapes: five to eight points.
  P(1, 'the number seven|seven|7|a seven', '0,4 3,4 2,2 2,1 1,0'), P(1, 'the number four|four|4|a four', '3,0 3,4 1,2 0,1 4,1'), P(1, 'the number two|two|2|a two', '0,3 1,4 2,4 3,3 0,0 3,0'),
  P(1, 'the number three|three|3|a three', '0,4 3,4 1,2 3,2 3,1 2,0 0,0'), P(1, 'the number five|five|5|a five', '3,4 0,4 0,2 2,2 3,1 2,0 0,0'),
  P(1, 'the letter N|N|an N', '0,0 0,4 1,3 3,1 4,0 4,4'), P(1, 'the letter W|W|a W', '0,4 1,0 2,2 3,0 4,4'), P(1, 'the letter E|E|an E', '3,4 0,4 0,2 2,2 0,2 0,0 3,0'),
  P(1, 'the letter A|A|an A', '0,0 1,2 2,4 3,2 1,2 3,2 4,0'), P(1, 'the letter K|K|a K', '0,4 0,0 0,2 3,4 0,2 3,0'), P(1, 'the letter S|S|an S', '3,4 1,4 0,3 3,1 2,0 0,0'),
  P(1, 'a diamond|diamond', '2,0 0,3 1,4 3,4 4,3 2,0', '0,3 4,3 / 1,4 2,3 3,4'), P(1, 'a flag|flag', '0,0 0,4 4,4 3,3 4,2 0,2'), P(1, 'an envelope|envelope|a letter|letter|mail', '0,3 2,1 4,3 4,0 0,0 0,3 4,3'),
  // Things: nine to twelve points.
  P(2, 'a house|house|home', '1,0 1,3 0,3 3,6 6,3 5,3 5,0 4,0 4,2 3,2 3,0 1,0', '1.6,2 1.6,2.7 2.4,2.7 2.4,2 1.6,2'),
  P(2, 'a boat|boat|a sailing boat|sailing boat|a ship|ship|a yacht|yacht', '3,2 3,6 0,3 3,3 3,2 0,2 1,0 5,0 6,2 3,2', '3.4,2.6 3.4,5 5.4,2.6 3.4,2.6'),
  P(2, 'a fish|fish', '6,1 4,3 2,4 0,2 2,0 4,1 6,3 6,1', '1.4,2.5 1.6,2.5 1.6,2.3 1.4,2.3 1.4,2.5 / 2.8,3 2.4,2 2.8,1'), P(2, 'a star|star', '1,0 3,6 5,0 0,4 6,4 1,0'),
  P(2, 'a cup|cup|a cup of tea|a mug|mug|a cup of coffee', '1,0 0,5 5,5 4,0 1,0 4,0 5,1 6,3 5,4', '1.5,5.6 1.8,6.1 1.4,6.6 1.8,7 / 3,5.6 3.3,6.1 2.9,6.6 3.3,7'), P(2, 'a key|key', '3,2 2,1 1,1 0,2 1,3 2,3 3,2 7,2 7,1 6,1 6,2', '1.3,2 1.6,2'),
  P(2, 'a heart|heart', '3,0 0,3 0,5 1,6 2,6 3,5 4,6 5,6 6,5 6,3 3,0'), P(2, 'a kite|kite', '3,2 1,5 3,7 5,5 3,2 4,1 3,0', '1,5 5,5 / 3,7 3,2'), P(2, 'a tree|tree|a Christmas tree', '3,0 3,1 0,1 2,3 1,3 3,6 5,3 4,3 6,1 3,1'),
  P(2, 'a crown|crown|a king|a queen', '1,0 0,4 2,2 3,5 4,2 6,4 5,0 1,0', '1.4,0.9 4.6,0.9'), P(2, 'a T-shirt|T-shirt|a shirt|shirt|a t shirt|t shirt|tee shirt', '1,0 1,3 0,3 0,5 2,6 3,5 4,6 6,5 6,3 5,3 5,0 1,0'), P(2, 'an arrow|arrow', '0,2 4,2 4,0 7,3 4,6 4,4 0,4 0,2'),
  P(2, 'a tent|tent', '0,0 3,5 4,5 7,0 4,0 3,2 2,0 0,0', '3,5 2.7,5.6 / 4,5 4.3,5.6'), P(2, 'a hat|hat', '0,1 1,1 2,5 5,5 6,1 7,1 6,0 1,0 0,1', '1.25,2 5.75,2'), P(2, 'a bell|bell', '1,1 2,2 2,4 3,6 4,6 5,4 5,2 6,1 4,1 3,0 3,1 1,1'),
  // Animals and bigger things: thirteen points and more.
  P(3, 'a cat|cat|a kitten', '1,0 0,4 0,8 2,6 5,6 7,8 7,4 6,0 1,0', '2,4 2.4,4 / 4.6,4 5,4 / 3.2,2.9 3.8,2.9 3.5,2.4 3.2,2.9 / 3.5,2.4 2.8,1.8 / 3.5,2.4 4.2,1.8 / 0.6,2.6 2,2.6 / 5,2.6 6.4,2.6'),
  P(3, 'an umbrella|umbrella', '2,1 2,0 4,0 4,4 0,4 1,6 3,8 5,8 7,6 8,4 4,4', '4,8 4,8.7'), P(3, 'a rocket|rocket|a spaceship', '2,1 0,0 0,2 2,4 2,7 3,9 4,7 4,4 6,2 6,0 4,1 2,1', '2.6,6 3.4,6 3.4,5.2 2.6,5.2 2.6,6 / 2.6,0.6 3,-0.4 3.4,0.6'),
  P(3, 'a dog|dog|a puppy', '1,0 1,3 0,5 1,4 5,4 6,6 6,7 7,6 8,6 8,5 7,4 6,0 5,0 5,2 2,2 2,0 1,0', '6.8,5.5 7,5.5'), P(3, 'a duck|duck|a bird|bird', '3,0 1,1 0,4 2,3 5,3 5,5 6,6 7,6 8,5 9,5 8,4 7,3 7,1 5,0 3,0', '6.7,5.3 6.9,5.3 / 2.4,2.2 4.4,2.4 5.2,1.4 3.4,1.1'),
  P(3, 'a teapot|teapot|a pot of tea', '3,0 2,2 2,4 0,4 0,1 2,1 2,4 3,6 5,6 6,4 8,6 9,6 6,2 5,0 3,0', '4,6 4,6.8'), P(3, 'a whale|whale', '1,1 0,3 1,5 4,5 7,2 7,4 6,5 8,4 9,5 8,2 6,0 2,0 1,1', '1.6,3.2 1.9,3.2 / 2.5,5.6 2.5,6.4 1.9,7 / 2.5,6.4 3.1,7'),
  P(3, 'a rabbit|rabbit|a bunny', '2,0 1,2 2,4 1,8 2,8 3,5 4,5 5,8 6,8 5,4 6,2 5,0 2,0', '2.6,3 2.9,3 / 4.1,3 4.4,3 / 3.3,2.2 3.7,2.2 3.5,1.9 3.3,2.2'), P(3, 'a car|car', '0,1 0,3 2,3 3,5 6,5 7,3 9,3 9,1 8,1 7,0 6,1 3,1 2,0 1,1 0,1', '3.6,4.4 4.4,4.4 4.4,3.4 3,3.4 3.6,4.4 / 4.9,4.4 5.7,4.4 6.2,3.4 4.9,3.4 4.9,4.4'),
  P(3, 'a castle|castle', '0,0 0,7 1,7 1,6 2,6 2,7 3,7 3,4 5,4 5,7 6,7 6,6 7,6 7,7 8,7 8,0 5,0 5,2 3,2 3,0 0,0', '1.2,4.8 1.8,4.8 1.8,3.8 1.2,3.8 1.2,4.8 / 6.2,4.8 6.8,4.8 6.8,3.8 6.2,3.8 6.2,4.8'), P(3, 'an apple|apple', '4,6 3,7 1,7 0,5 1,1 3,0 5,0 7,1 8,5 7,7 5,7 4,6 5,8', '1.4,5.6 1.4,4 2,2.6'),
];
/** Pictures that fit a grid this wide and high, as large as they go: a small one is drawn twice the size where there is room. */
export function fitted(line: string, w: number, h: number): Point[] | null {
  const [a, b] = sizeOfLine(line); if (a > w || b > h || !pointsOf(line).length) return null;
  const by = Math.max(1, Math.min(Math.floor((w - 1) / Math.max(1, a - 1)), Math.floor((h - 1) / Math.max(1, b - 1))));
  const dx = Math.floor((w - 1 - (a - 1) * by) / 2), dy = Math.floor((h - 1 - (b - 1) * by) / 2);
  return pointsOf(line).map(([x, y]) => [x * by + dx, y * by + dy]);
}
/** The finishing touches, moved and made larger with the picture. */
export function fittedMore(p: LinePicture, w: number, h: number): Point[][] {
  const line = pointsOf(p.line), now = fitted(p.line, w, h); if (!now || !p.more) return [];
  const far = line.reduce((m, x, i) => (x[0] !== line[0][0] && !m ? i : m), 0), by = (now[far][0] - now[0][0]) / (line[far][0] - line[0][0] || 1) || 1;
  return p.more.map((m) => pointsOf(m).map(([x, y]) => [now[0][0] + (x - line[0][0]) * by, now[0][1] + (y - line[0][1]) * by]));
}
