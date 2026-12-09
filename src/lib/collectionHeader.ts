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
