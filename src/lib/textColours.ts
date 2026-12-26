// The text colours of the whole app: the toolbar's Text colour, table cells, print and downloads.
export const TEXT_COLORS = [
  { key: 'grey', label: 'Grey', c: '#85847f' },
  { key: 'accent', label: 'Class colour', c: 'var(--accent-text)' },
  { key: 'blue', label: 'Blue', c: '#2f5fa8' },
  { key: 'green', label: 'Green', c: '#3f7a4f' },
  { key: 'plum', label: 'Plum', c: '#7a4a86' },
  { key: 'red', label: 'Red', c: '#a4473b' },
  { key: 'black', label: 'Black', c: '#111111' },
  { key: 'white', label: 'White', c: '#ffffff' },
  { key: 'teal', label: 'Teal', c: '#147d82' },
  { key: 'orange', label: 'Orange', c: '#b85c12' },
  { key: 'navy', label: 'Navy', c: '#253a72' },
  { key: 'rose', label: 'Rose', c: '#ac386a' },
];
// A Collab document has no class of its own, and the class colour is another colour for each person and on paper. There the
// second swatch is Collab's dark blue, kept as the colour itself. Words coloured before keep the class colour they were given.
export const COLLAB_TEXT_COLORS = TEXT_COLORS.map((t) => (t.key === 'accent' ? { key: '#365590', label: 'Dark blue', c: '#365590' } : t));
export const textColor = (k?: string) => k && /^#[0-9a-f]{6}$/i.test(k) ? k : TEXT_COLORS.find((t) => t.key === k)?.c;
