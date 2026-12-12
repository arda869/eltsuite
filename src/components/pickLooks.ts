// The looks for Draw a card, Spin the wheel and Open a box: a colour and a motif. The same pair dresses
// the card backs, the wheel's rim and the boxes' wrapping paper (board 23).

export type PickLook = 'graphite' | 'ivory' | 'theme' | 'midnight' | 'sage' | 'terracotta' | 'ocean' | 'plum';
export type PickMotif = 'dots' | 'stripes' | 'waves' | 'lattice' | 'confetti' | 'leaves' | 'stars' | 'checks' | 'sunburst' | 'rings';

// bg is the card; fg is its print (motif, frame, ribbon). "Class colour" follows the class's accent.
export const PICK_COLOURS: { key: PickLook; label: string; bg: string; fg: string; soft: string }[] = [
  { key: 'graphite', label: 'Graphite', bg: '#2f2e2d', fg: '#d98f63', soft: '#3d3b39' },
  { key: 'ivory', label: 'Ivory', bg: '#f3f1ec', fg: '#3a3936', soft: '#e6e2da' },
  { key: 'theme', label: 'Class colour', bg: 'var(--accent)', fg: '#ffffff', soft: 'color-mix(in srgb, var(--accent) 80%, #fff)' },
  { key: 'midnight', label: 'Midnight', bg: '#1f2b44', fg: '#c9a45c', soft: '#2a3858' },
  { key: 'sage', label: 'Sage', bg: '#5d7560', fg: '#e9efe3', soft: '#6d8770' },
  { key: 'terracotta', label: 'Terracotta', bg: '#a9553a', fg: '#f6e3d3', soft: '#bb6748' },
  { key: 'ocean', label: 'Ocean', bg: '#2f5f7a', fg: '#cfe6ee', soft: '#3c7190' },
  { key: 'plum', label: 'Plum', bg: '#57405e', fg: '#efd9e6', soft: '#6a4f72' },
];
export const pickColour = (k?: string) => PICK_COLOURS.find((c) => c.key === k) ?? PICK_COLOURS[0];

type Tile = { w: number; h: number; d: (f: string) => string };
const TILES: Record<Exclude<PickMotif, 'sunburst' | 'rings'>, Tile> = {
  dots: { w: 16, h: 16, d: (f) => `<circle cx="4" cy="4" r="2" fill="${f}"/><circle cx="12" cy="12" r="2" fill="${f}"/>` },
  stripes: { w: 10, h: 10, d: (f) => `<path d="M-2 12L12 -2M3 17L17 3" stroke="${f}" stroke-width="2.2"/>` },
  waves: { w: 24, h: 12, d: (f) => `<path d="M0 9q6-8 12 0t12 0" fill="none" stroke="${f}" stroke-width="1.8"/>` },
  lattice: { w: 18, h: 18, d: (f) => `<path d="M9 0L18 9L9 18L0 9Z" fill="none" stroke="${f}" stroke-width="1.4"/><circle cx="9" cy="9" r="1.6" fill="${f}"/>` },
  confetti: { w: 40, h: 40, d: (f) => `<path d="M6 8l5-3M28 6l3 5M20 22l5 2M4 30l4 4M33 30l-4 4" stroke="${f}" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="12" r="1.8" fill="${f}"/><circle cx="34" cy="18" r="1.8" fill="${f}"/><circle cx="12" cy="24" r="1.4" fill="${f}"/><circle cx="24" cy="35" r="1.8" fill="${f}"/>` },
  leaves: { w: 32, h: 32, d: (f) => `<g fill="${f}"><path d="M8 18c0-6 4-10 10-10 0 6-4 10-10 10z"/><path d="M24 30c0-4 3-7 7-7 0 4-3 7-7 7z"/><path d="M-1 7c0-4 3-7 7-7 0 4-3 7-7 7z"/></g>` },
  stars: { w: 30, h: 30, d: (f) => `<g fill="${f}"><path d="M8 3l1.4 3.6L13 8l-3.6 1.4L8 13 6.6 9.4 3 8l3.6-1.4z"/><path d="M23 17l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z"/><circle cx="22" cy="6" r="1"/><circle cx="7" cy="24" r="1"/></g>` },
  checks: { w: 16, h: 16, d: (f) => `<rect width="8" height="16" fill="${f}" opacity=".55"/><rect width="16" height="8" fill="${f}" opacity=".55"/>` },
};

export const PICK_MOTIFS: { key: PickMotif; label: string }[] = [
  { key: 'dots', label: 'Dots' }, { key: 'stripes', label: 'Stripes' }, { key: 'waves', label: 'Waves' }, { key: 'lattice', label: 'Lattice' },
  { key: 'confetti', label: 'Confetti' }, { key: 'leaves', label: 'Leaves' }, { key: 'stars', label: 'Stars' }, { key: 'checks', label: 'Gingham' },
  { key: 'sunburst', label: 'Sunburst' }, { key: 'rings', label: 'Rings' },
];
export const pickMotif = (k?: string): PickMotif => (PICK_MOTIFS.some((m) => m.key === k) ? (k as PickMotif) : 'lattice');

// CSS colours that are variables can't go inside a data URL, so the motif is drawn in a fixed colour.
const plain = (c: string) => (c.startsWith('#') ? c : '#ffffff');
const url = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** The motif as a CSS background: { image, size } (a repeating tile, or one drawing that covers). */
export function motifBackground(motif: PickMotif, colour: string): { image: string; size: string; repeat: string } {
  const f = plain(colour);
  if (motif === 'sunburst') {
    let rays = '';
    for (let i = 0; i < 36; i++) { const a = (i * Math.PI) / 18, b = a + Math.PI / 36; rays += `<path d="M100 140L${(100 + 260 * Math.cos(a)).toFixed(1)} ${(140 + 260 * Math.sin(a)).toFixed(1)}L${(100 + 260 * Math.cos(b)).toFixed(1)} ${(140 + 260 * Math.sin(b)).toFixed(1)}Z"/>`; }
    return { image: url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" preserveAspectRatio="xMidYMid slice"><g fill="${f}">${rays}</g></svg>`), size: 'cover', repeat: 'no-repeat' };
  }
  if (motif === 'rings') {
    let r = '';
    for (let i = 1; i < 14; i++) r += `<circle cx="100" cy="140" r="${i * 16}" fill="none" stroke="${f}" stroke-width="1.6"/>`;
    return { image: url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" preserveAspectRatio="xMidYMid slice">${r}</svg>`), size: 'cover', repeat: 'no-repeat' };
  }
  const t = TILES[motif];
  return { image: url(`<svg xmlns="http://www.w3.org/2000/svg" width="${t.w}" height="${t.h}">${t.d(f)}</svg>`), size: `${t.w}px ${t.h}px`, repeat: 'repeat' };
}

/** The CSS variables a stage needs for its look. */
export function pickVars(look?: string, motif?: string): Record<string, string> {
  const c = pickColour(look), m = motifBackground(pickMotif(motif), c.fg);
  return { '--pk-bg': c.bg, '--pk-fg': c.fg, '--pk-soft': c.soft, '--pk-motif': m.image, '--pk-motif-size': m.size, '--pk-motif-repeat': m.repeat };
}
