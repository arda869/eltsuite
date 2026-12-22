/** Collection headers share the worksheet's 30 mm band in the Hub and PDF. */
export const COLLECTION_LEVEL_COLOURS: Record<string, string> = {
  A1: '#d77869', A2: '#d6a04b', 'A2/B1': '#83a47d', B1: '#529c9b', B2: '#738dc0', C1: '#a07bac',
};

export function collectionLevel(level = ''): string {
  const normal = level.toUpperCase().replace(/\s/g, '').replace(/[–—-]/g, '/');
  return normal in COLLECTION_LEVEL_COLOURS ? normal : normal.match(/[ABC][12]/)?.[0] || '';
}

export const collectionLevelColour = (level = '') => COLLECTION_LEVEL_COLOURS[collectionLevel(level)] || '#529c9b';
export const usesOpenFloor = (name = '') => /uncontrolled practice|outside the gap/i.test(name);

const tint = (colour: string) => '#' + [1, 3, 5].map(i => Math.round(parseInt(colour.slice(i, i + 2), 16) * .42 + 255 * .58).toString(16).padStart(2, '0')).join('');

/** The Open floor artwork from the approved December design handover. */
export function openFloorSvg(level = 'B1'): string {
  const colour = collectionLevelColour(level);
  const voices: [number, number, string][] = [[318, 82, colour], [470, 44, '#c9c5be'], [190, 158, '#c9c5be']];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="#ecebe7"/>${voices.map(([x, y, c], k) => [64, 46, 28, 12].map((r, i) => `<circle cx="${x}" cy="${y}" r="${r * (k ? .9 : 1.15)}" fill="${i === 3 ? c : 'none'}" stroke="${k || i % 2 === 0 ? c : tint(colour)}" stroke-width="${i === 3 ? 0 : 7}" opacity="${k ? .9 : 1}"/>`).join('')).join('')}<circle cx="470" cy="44" r="9" fill="#fff"/><circle cx="190" cy="158" r="9" fill="#fff"/></svg>`;
}

/* Published packs (board 21 D): no class name, the pack's name, “by ELT Suite” and the level on a white
 * chip, with the pack's own artwork in the level colour. Uncontrolled Practice: Tangle (three lines run
 * evenly, then break free and knot). Outside the gap: Breakout (the answer climbs out of its gap and
 * becomes talk). Unstressed: Beats (loud words are uneven sound waves in grey, each quiet syllable a dot in
 * the level colour). Black and white uses one dark grey for the level. */
export type PackArt = 'tangle' | 'breakout' | 'beats';
export const packArtOf = (name = ''): PackArt | null => /uncontrolled practice/i.test(name) ? 'tangle' : /outside the gap/i.test(name) ? 'breakout' : /^\s*unstressed\s*$/i.test(name) ? 'beats' : null;
export const packColour = (level = '', mono = false) => mono ? '#3b3833' : collectionLevelColour(level);
const G1 = '#ecebe7', G2 = '#dedbd5', G3 = '#c9c5be', G4 = '#a9a49d';
/** Loud words: where each wave starts, and how far each bar goes up and down. Uneven, like recorded speech. */
const WAVES: [number, [number, number][]][] = [
  [88, [[7, 9], [24, 17], [37, 30], [20, 35], [29, 22], [11, 14], [5, 7]]],
  [205, [[13, 8], [27, 21], [16, 25], [8, 6]]],
  [305, [[6, 5], [15, 21], [42, 33], [31, 41], [38, 24], [17, 27], [23, 12], [8, 9]]],
  [431, [[10, 14], [21, 29], [30, 18], [12, 10], [6, 8]]],
  [521, [[9, 6], [33, 26], [22, 37], [39, 29], [14, 19], [18, 9], [6, 5]]],
];
/** The quiet syllables, before, between and after the waves. */
const DOTS = [50, 67, 165.5, 182.5, 251.5, 268.5, 285.5, 391, 408, 494, 597];
const beats = (c: string) => `<g transform="translate(90 20) scale(.68)">${WAVES.map(([x, bars]) => bars.map(([up, down], i) => `<rect x="${+(x + i * 9 - 2.7).toFixed(1)}" y="${50 - up}" width="5.4" height="${up + down}" rx="2.7" fill="${G3}"/>`).join('')).join('')}${DOTS.map(x => `<circle cx="${x}" cy="50" r="6.2" fill="${c}"/>`).join('')}</g>`;
export function packSvg(art: PackArt, level = 'B1', mono = false): string {
  const c = mono ? '#6e6a64' : collectionLevelColour(level);
  const inner = art === 'beats' ? beats(c) : art === 'tangle'
    ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M140 26 H312 C 344 26, 360 40, 372 62 C 386 88, 420 92, 428 64 C 436 36, 400 22, 392 46 C 384 72, 430 96, 462 70 C 486 50, 470 14, 500 12 C 530 10, 534 52, 512 58 C 494 62, 498 30, 540 26 C 566 24, 572 46, 600 40" stroke="${G4}" stroke-width="5.5"/><path d="M140 72 H300 C 334 72, 346 52, 360 34 C 378 10, 414 6, 420 30 C 426 54, 392 62, 396 40 C 400 14, 446 18, 452 44 C 458 72, 488 86, 504 66 C 520 46, 494 32, 486 52 C 476 78, 528 94, 560 70 C 580 56, 590 76, 600 84" stroke="${G3}" stroke-width="5.5"/><path d="M140 49 H322 C 352 49, 360 70, 382 76 C 410 84, 418 42, 398 30 C 376 16, 360 50, 390 58 C 424 68, 446 22, 476 28 C 506 34, 488 78, 462 74 C 438 70, 462 40, 500 44 C 536 48, 520 92, 548 90 C 572 88, 566 56, 590 50" stroke="${c}" stroke-width="6.5"/></g>`
    : `<g transform="translate(46 10) scale(.82)"><g stroke-linecap="round" fill="none"><path d="M150 30 H196 M210 30 H268 M282 30 H318 M332 30 H372" stroke="${G2}" stroke-width="9"/><path d="M150 70 H186 M200 70 H244 M344 70 H388" stroke="${G3}" stroke-width="9"/><path d="M258 76 H330" stroke="${G4}" stroke-width="4"/><path d="M294 74 C 298 52, 322 34, 344 42 C 368 52, 356 84, 334 74 C 312 64, 340 22, 392 24 C 422 26, 438 38, 458 40" stroke="${c}" stroke-width="6.5" stroke-linejoin="round"/></g><circle cx="294" cy="75" r="5" fill="${c}"/><path d="M472 10 h62 a14 14 0 0 1 14 14 v20 a14 14 0 0 1 -14 14 h-46 l-16 12 v-12 a14 14 0 0 1 -14 -14 v-20 a14 14 0 0 1 14 -14 z" fill="${c}"/><g fill="#fff"><circle cx="487" cy="34" r="4"/><circle cx="503" cy="34" r="4"/><circle cx="519" cy="34" r="4"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="${G1}"/>${inner}</svg>`;
}
