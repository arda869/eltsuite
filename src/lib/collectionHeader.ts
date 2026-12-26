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
 * becomes talk). Decoding the Blur: Dissolve (a sound wave
 * that breaks up into the level colour, as words do in fast speech). Black and white uses one dark grey for the level. */
export type PackArt = 'tangle' | 'breakout' | 'dissolve';
export const packArtOf = (name = ''): PackArt | null => /uncontrolled practice/i.test(name) ? 'tangle' : /outside the gap/i.test(name) ? 'breakout' : /^\s*decoding\b/i.test(name) ? 'dissolve' : null;
/** A worksheet's one accent colour: its class's, or in a published pack the colour of its level, as in its header. Numbers, speech bubbles and the page number all take it. */
export const sheetAccent = (collection: { title?: string; accent?: string; paperAccent?: string } | undefined, level = '') => packArtOf(collection?.title) ? collectionLevelColour(level) : collection?.paperAccent || collection?.accent || '#a06b50';
export const packColour = (level = '', mono = false) => mono ? '#3b3833' : collectionLevelColour(level);
const G1 = '#ecebe7', G2 = '#dedbd5', G3 = '#c9c5be', G4 = '#a9a49d';
/** A number from 0 to 1 that is always the same for the same place, so the drawing never changes. */
const steady = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const between = (from: string, to: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
/** A sound wave that dissolves from left to right: whole bars, broken bars, dots, then almost nothing. */
function dissolve(c: string): string {
  let out = '';
  for (let n = 0, x = 144; x < 520; n++, x += 8.6) {
    const gone = x > 190 ? Math.min(1, ((x - 190) / 310) ** 1.15) : 0, loose = Math.max(0, gone - .3) / .7;
    const half = (28 + 11 * Math.cos((x - 186) / 47 * Math.PI)) * (.68 + .32 * steady(n + 5)), fill = between('#b9b4ac', c, Math.min(1, gone * 1.7));
    if (gone < .05) { out += `<rect x="${(x - 2.6).toFixed(1)}" y="${(50 - half).toFixed(1)}" width="5.2" height="${(2 * half).toFixed(1)}" rx="2.6" fill="${fill}"/>`; continue; }
    const wide = 5.2 * (1 - .62 * Math.max(0, gone - .25) / .75), long = Math.max(wide, Math.max(0, 1 - gone * 2.1) ** 1.3 * 2 * half), end = 50 + half + 3 * gone;
    for (let y = 50 - half - 3 * gone, k = n * 41; y < end; k++) {
      const piece = Math.min(Math.max(wide, long * (.55 + .75 * steady(k))), end - y + wide);
      if (steady(k + 7) > .62 * Math.max(0, gone - .35) / .65) out += piece <= wide * 1.25
        ? `<circle cx="${(x + (steady(k + 900) - .5) * 8 * loose).toFixed(1)}" cy="${(y + wide / 2 + (steady(k + 500) - .5) * 6 * loose).toFixed(1)}" r="${(wide * (1 - .35 * loose * steady(k + 70)) / 2).toFixed(2)}" fill="${fill}"/>`
        : `<rect x="${(x - wide / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${wide.toFixed(2)}" height="${piece.toFixed(1)}" rx="${(wide / 2).toFixed(2)}" fill="${fill}"/>`;
      y += piece + 1.6 + 5.2 * gone;
    }
  }
  return out;
}
export function packSvg(art: PackArt, level = 'B1', mono = false): string {
  const c = mono ? '#6e6a64' : collectionLevelColour(level);
  const inner = art === 'dissolve' ? dissolve(c) : art === 'tangle'
    ? `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M140 26 H312 C 344 26, 360 40, 372 62 C 386 88, 420 92, 428 64 C 436 36, 400 22, 392 46 C 384 72, 430 96, 462 70 C 486 50, 470 14, 500 12 C 530 10, 534 52, 512 58 C 494 62, 498 30, 540 26 C 566 24, 572 46, 600 40" stroke="${G4}" stroke-width="5.5"/><path d="M140 72 H300 C 334 72, 346 52, 360 34 C 378 10, 414 6, 420 30 C 426 54, 392 62, 396 40 C 400 14, 446 18, 452 44 C 458 72, 488 86, 504 66 C 520 46, 494 32, 486 52 C 476 78, 528 94, 560 70 C 580 56, 590 76, 600 84" stroke="${G3}" stroke-width="5.5"/><path d="M140 49 H322 C 352 49, 360 70, 382 76 C 410 84, 418 42, 398 30 C 376 16, 360 50, 390 58 C 424 68, 446 22, 476 28 C 506 34, 488 78, 462 74 C 438 70, 462 40, 500 44 C 536 48, 520 92, 548 90 C 572 88, 566 56, 590 50" stroke="${c}" stroke-width="6.5"/></g>`
    : `<g transform="translate(46 10) scale(.82)"><g stroke-linecap="round" fill="none"><path d="M150 30 H196 M210 30 H268 M282 30 H318 M332 30 H372" stroke="${G2}" stroke-width="9"/><path d="M150 70 H186 M200 70 H244 M344 70 H388" stroke="${G3}" stroke-width="9"/><path d="M258 76 H330" stroke="${G4}" stroke-width="4"/><path d="M294 74 C 298 52, 322 34, 344 42 C 368 52, 356 84, 334 74 C 312 64, 340 22, 392 24 C 422 26, 438 38, 458 40" stroke="${c}" stroke-width="6.5" stroke-linejoin="round"/></g><circle cx="294" cy="75" r="5" fill="${c}"/><path d="M472 10 h62 a14 14 0 0 1 14 14 v20 a14 14 0 0 1 -14 14 h-46 l-16 12 v-12 a14 14 0 0 1 -14 -14 v-20 a14 14 0 0 1 14 -14 z" fill="${c}"/><g fill="#fff"><circle cx="487" cy="34" r="4"/><circle cx="503" cy="34" r="4"/><circle cx="519" cy="34" r="4"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice"><rect width="600" height="200" fill="${G1}"/>${inner}</svg>`;
}
